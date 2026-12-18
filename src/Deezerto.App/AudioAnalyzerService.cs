using System;
using System.Threading;
using NAudio.CoreAudioApi;
using NAudio.Dsp;
using NAudio.Wave;

namespace Deezerto.App;

public sealed record AudioFramePayload(
    float Sub,
    float Bass,
    float Mid,
    float High,
    float Kick,
    float Rms,
    float[] Bands);

public sealed class AudioAnalyzerService : IDisposable
{
    private const int FftSize = 2048;
    private const int FftLog2 = 11;
    private const int BandCount = 48;

    private readonly object _lock = new();
    private readonly float[] _ringBuffer = new float[FftSize];
    private readonly float[] _hannWindow = new float[FftSize];
    private readonly Complex[] _fftBuffer = new Complex[FftSize];
    private readonly float[] _bandValues = new float[BandCount];

    private int _ringWritePos;
    private int _sampleRate = 48000;
    private DateTime _lastPacketUtc = DateTime.MinValue;
    private float _agcPeak = 0.10f;
    private float _prevLow;
    private float _fluxAvg;
    private float _subFloor;
    private float _bassFloor;
    private float _midFloor;
    private float _highFloor;
    private float _kickEnv;

    private WasapiLoopbackCapture? _capture;
    private System.Threading.Timer? _emitTimer;
    private bool _disposed;

    public event Action<AudioFramePayload>? OnFrame;

    public AudioAnalyzerService()
    {
        for (int i = 0; i < FftSize; i++)
        {
            _hannWindow[i] = 0.5f * (1f - MathF.Cos(2f * MathF.PI * i / (FftSize - 1)));
        }
    }

    public void Start()
    {
        TryStartCapture();
        _emitTimer = new System.Threading.Timer(EmitTick, null, 16, 16);
    }

    private void TryStartCapture()
    {
        try
        {
            _capture?.Dispose();
            _capture = new WasapiLoopbackCapture();
            _sampleRate = Math.Max(8000, _capture.WaveFormat.SampleRate);
            _capture.DataAvailable += OnDataAvailable;
            _capture.RecordingStopped += OnRecordingStopped;
            _capture.StartRecording();
        }
        catch
        {
            // Keep running gracefully even if no audio endpoint is active
        }
    }

    private void OnRecordingStopped(object? sender, StoppedEventArgs e)
    {
        if (_disposed) return;
        // Reconnect shortly if device changed (e.g. Bluetooth headphones)
        ThreadPool.QueueUserWorkItem(_ =>
        {
            Thread.Sleep(800);
            if (!_disposed)
            {
                TryStartCapture();
            }
        });
    }

    private void OnDataAvailable(object? sender, WaveInEventArgs e)
    {
        if (e.BytesRecorded <= 0 || _capture is null) return;

        var format = _capture.WaveFormat;
        int channels = Math.Max(1, format.Channels);

        lock (_lock)
        {
            _lastPacketUtc = DateTime.UtcNow;

            if (format.Encoding == WaveFormatEncoding.IeeeFloat && format.BitsPerSample == 32)
            {
                int totalFloats = e.BytesRecorded / 4;
                int frames = totalFloats / channels;
                for (int f = 0; f < frames; f++)
                {
                    float sum = 0f;
                    int baseIdx = f * channels * 4;
                    for (int ch = 0; ch < channels; ch++)
                    {
                        sum += BitConverter.ToSingle(e.Buffer, baseIdx + ch * 4);
                    }
                    PushSample(sum / channels);
                }
            }
            else if (format.BitsPerSample == 16)
            {
                int totalSamples = e.BytesRecorded / 2;
                int frames = totalSamples / channels;
                for (int f = 0; f < frames; f++)
                {
                    float sum = 0f;
                    int baseIdx = f * channels * 2;
                    for (int ch = 0; ch < channels; ch++)
                    {
                        short sample = BitConverter.ToInt16(e.Buffer, baseIdx + ch * 2);
                        sum += sample / 32768f;
                    }
                    PushSample(sum / channels);
                }
            }
        }
    }

    private void PushSample(float sample)
    {
        _ringBuffer[_ringWritePos] = Math.Clamp(sample, -1f, 1f);
        _ringWritePos = (_ringWritePos + 1) & (FftSize - 1);
    }

    private void EmitTick(object? state)
    {
        if (_disposed) return;

        AudioFramePayload payload;
        lock (_lock)
        {
            bool isSilent = (DateTime.UtcNow - _lastPacketUtc).TotalMilliseconds > 85.0;
            if (isSilent)
            {
                // Decay smoothly to zero when no audio is playing
                for (int i = 0; i < BandCount; i++)
                {
                    _bandValues[i] *= 0.80f;
                    if (_bandValues[i] < 0.002f) _bandValues[i] = 0f;
                }
                _kickEnv *= 0.78f;
                _prevLow = 0f;
                _fluxAvg *= 0.85f;
                _subFloor *= 0.90f;
                _bassFloor *= 0.90f;
                _midFloor *= 0.90f;
                _highFloor *= 0.90f;
                payload = new AudioFramePayload(0f, 0f, 0f, 0f, _kickEnv, 0f, (float[])_bandValues.Clone());
            }
            else
            {
                float rmsSum = 0f;
                int readIdx = _ringWritePos;
                for (int i = 0; i < FftSize; i++)
                {
                    float s = _ringBuffer[readIdx];
                    rmsSum += s * s;
                    _fftBuffer[i].X = s * _hannWindow[i];
                    _fftBuffer[i].Y = 0f;
                    readIdx = (readIdx + 1) & (FftSize - 1);
                }

                FastFourierTransform.FFT(true, FftLog2, _fftBuffer);

                float rawRms = MathF.Sqrt(rmsSum / FftSize);
                if (rawRms > _agcPeak)
                    _agcPeak = _agcPeak * 0.55f + rawRms * 0.45f;
                else
                    _agcPeak = MathF.Max(0.022f, _agcPeak * 0.995f);

                float agcGain = Math.Clamp(0.30f / _agcPeak, 0.75f, 18.0f);
                float rms = Math.Clamp(rawRms * agcGain * 2.5f, 0f, 1f);

                float binHz = (float)_sampleRate / FftSize;
                int halfBins = FftSize / 2;

                const float minFreq = 28f;
                const float maxFreq = 15500f;
                float logMin = MathF.Log(minFreq);
                float logMax = MathF.Log(maxFreq);

                for (int b = 0; b < BandCount; b++)
                {
                    float f0 = MathF.Exp(logMin + (logMax - logMin) * b / BandCount);
                    float f1 = MathF.Exp(logMin + (logMax - logMin) * (b + 1) / BandCount);
                    int bin0 = Math.Clamp((int)MathF.Floor(f0 / binHz), 1, halfBins - 1);
                    int bin1 = Math.Clamp((int)MathF.Ceiling(f1 / binHz), bin0, halfBins - 1);

                    float peak = 0f;
                    for (int k = bin0; k <= bin1; k++)
                    {
                        float re = _fftBuffer[k].X;
                        float im = _fftBuffer[k].Y;
                        // NAudio FFT(true) already divides by N; *2 single-sided *2 Hann gain
                        float mag = MathF.Sqrt(re * re + im * im) * 4.0f;
                        if (mag > peak) peak = mag;
                    }

                    float tilt = 1.0f + MathF.Pow(b / (float)BandCount, 0.82f) * 3.2f;
                    float scaled = Math.Clamp(
                        MathF.Pow(Math.Clamp(peak * agcGain * tilt * 2.35f, 0f, 1.3f), 0.82f),
                        0f,
                        1f);
                    _bandValues[b] = scaled > _bandValues[b]
                        ? _bandValues[b] * 0.15f + scaled * 0.85f
                        : _bandValues[b] * 0.58f + scaled * 0.42f;
                }

                float subRaw = AvgBands(0, 5);
                float bassRaw = AvgBands(5, 13);
                float midRaw = AvgBands(13, 31);
                float highRaw = AvgBands(31, BandCount);

                _subFloor = _subFloor * 0.94f + subRaw * 0.06f;
                _bassFloor = _bassFloor * 0.94f + bassRaw * 0.06f;
                _midFloor = _midFloor * 0.94f + midRaw * 0.06f;
                _highFloor = _highFloor * 0.94f + highRaw * 0.06f;

                float lowNow = subRaw * 0.65f + bassRaw * 0.35f;
                float lowFlux = MathF.Max(0f, lowNow - _prevLow);
                _prevLow = lowNow;
                _fluxAvg = _fluxAvg * 0.90f + lowFlux * 0.10f;

                if (lowFlux > Math.Max(0.028f, _fluxAvg * 1.30f) && lowNow > 0.10f)
                {
                    float hit = 0.50f + lowFlux * 4.5f +
                                MathF.Max(0f, lowNow - (_subFloor * 0.65f + _bassFloor * 0.35f)) * 2.0f;
                    _kickEnv = Math.Clamp(MathF.Max(_kickEnv, hit), 0f, 1f);
                }
                else
                {
                    _kickEnv *= 0.79f;
                    if (_kickEnv < 0.005f) _kickEnv = 0f;
                }

                float sub = Math.Clamp(subRaw * 0.50f + MathF.Max(0f, subRaw - _subFloor) * 1.95f, 0f, 1f);
                float bass = Math.Clamp(bassRaw * 0.50f + MathF.Max(0f, bassRaw - _bassFloor) * 1.95f, 0f, 1f);
                float mid = Math.Clamp(midRaw * 0.52f + MathF.Max(0f, midRaw - _midFloor) * 1.80f, 0f, 1f);
                float high = Math.Clamp(highRaw * 0.50f + MathF.Max(0f, highRaw - _highFloor) * 1.95f, 0f, 1f);

                payload = new AudioFramePayload(
                    sub,
                    bass,
                    mid,
                    high,
                    _kickEnv,
                    rms,
                    (float[])_bandValues.Clone());
            }
        }

        OnFrame?.Invoke(payload);
    }

    private float AvgBands(int start, int endExclusive)
    {
        float sum = 0f;
        int count = Math.Max(1, endExclusive - start);
        for (int i = start; i < endExclusive; i++)
        {
            sum += _bandValues[i];
        }
        return sum / count;
    }

    public void Dispose()
    {
        if (_disposed) return;
        _disposed = true;
        _emitTimer?.Dispose();
        try
        {
            _capture?.StopRecording();
        }
        catch
        {
            // Ignore shutdown errors
        }
        _capture?.Dispose();
    }
}
