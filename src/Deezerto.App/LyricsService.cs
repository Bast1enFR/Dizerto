using System;
using System.Collections.Generic;
using System.Globalization;
using System.Net.Http;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading.Tasks;

namespace Deezerto.App;

public sealed record LyricLineDto(int TimeMs, int DurationMs, string Text);

public sealed record LyricsDataDto(string TrackId, bool Synced, List<LyricLineDto> Lines, string Source);

public sealed class LyricsService
{
    private static readonly Regex LrcLineRegex = new(
        @"\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)",
        RegexOptions.Compiled);

    private readonly HttpClient _http;

    public LyricsService()
    {
        _http = new HttpClient { Timeout = TimeSpan.FromSeconds(8) };
        _http.DefaultRequestHeaders.UserAgent.ParseAdd("Dizertoo/1.0 (Windows Desktop)");
    }

    // "(feat. X)", "[Remastered]", "- Radio Edit"… gênent la recherche
    private static readonly Regex TitleNoiseRegex = new(
        @"\s*[\(\[][^\)\]]*[\)\]]|\s+-\s+.*$",
        RegexOptions.Compiled);

    public static string CleanTitle(string title)
    {
        var clean = TitleNoiseRegex.Replace(title, "").Trim();
        return clean.Length > 0 ? clean : title;
    }

    // Ordre : version synchronisée LRCLIB, puis texte brut (Deezer, puis LRCLIB)
    public async Task<LyricsDataDto> FetchLrcLibAsync(
        string trackId,
        string title,
        string artist,
        string album,
        double durationSec,
        string deezerPlain = "")
    {
        LyricsDataDto? plain = null;
        try
        {
            var got = await GetStringAsync(
                $"https://lrclib.net/api/get?track_name={Uri.EscapeDataString(title)}" +
                $"&artist_name={Uri.EscapeDataString(artist)}" +
                $"&album_name={Uri.EscapeDataString(album)}" +
                $"&duration={(int)Math.Round(durationSec)}").ConfigureAwait(false);
            if (got is not null)
            {
                var parsed = ParseLrcLibItem(trackId, got);
                if (parsed?.Synced == true) return parsed;
                plain ??= parsed;
            }

            var clean = CleanTitle(title);
            foreach (var url in new[]
            {
                $"https://lrclib.net/api/search?track_name={Uri.EscapeDataString(clean)}&artist_name={Uri.EscapeDataString(artist)}",
                $"https://lrclib.net/api/search?q={Uri.EscapeDataString(clean + " " + artist)}",
            })
            {
                var json = await GetStringAsync(url).ConfigureAwait(false);
                if (json is null) continue;
                var best = PickBest(trackId, json, durationSec);
                if (best?.Synced == true) return best;
                plain ??= best;
            }
        }
        catch
        {
            // Réseau ou réponse illisible : on garde ce qu'on a
        }

        if (!string.IsNullOrWhiteSpace(deezerPlain))
        {
            var lines = deezerPlain.Split('\n')
                .Select(l => l.Trim())
                .Where(l => l.Length > 0)
                .Select(l => new LyricLineDto(-1, 0, l))
                .ToList();
            if (lines.Count > 0) return new LyricsDataDto(trackId, false, lines, "Deezer");
        }
        return plain ?? new LyricsDataDto(trackId, false, [], "none");
    }

    private async Task<string?> GetStringAsync(string url)
    {
        using var resp = await _http.GetAsync(url).ConfigureAwait(false);
        return resp.IsSuccessStatusCode ? await resp.Content.ReadAsStringAsync().ConfigureAwait(false) : null;
    }

    // Résultat synchronisé dont la durée colle le mieux (à 5 s près), sinon le premier texte brut
    private static LyricsDataDto? PickBest(string trackId, string json, double durationSec)
    {
        using var doc = JsonDocument.Parse(json);
        if (doc.RootElement.ValueKind != JsonValueKind.Array) return null;

        JsonElement? bestSynced = null;
        double bestGap = double.MaxValue;
        JsonElement? firstPlain = null;
        foreach (var item in doc.RootElement.EnumerateArray())
        {
            bool hasSynced = item.TryGetProperty("syncedLyrics", out var s) &&
                             s.ValueKind == JsonValueKind.String && !string.IsNullOrWhiteSpace(s.GetString());
            if (hasSynced)
            {
                double d = item.TryGetProperty("duration", out var du) && du.ValueKind == JsonValueKind.Number ? du.GetDouble() : 0;
                double gap = durationSec > 0 && d > 0 ? Math.Abs(d - durationSec) : 0;
                if (gap <= 5 && gap < bestGap)
                {
                    bestGap = gap;
                    bestSynced = item;
                }
            }
            else if (firstPlain is null)
            {
                firstPlain = item;
            }
        }

        var pick = bestSynced ?? firstPlain;
        return pick is null ? null : ParseLrcLibItem(trackId, pick.Value.GetRawText());
    }

    private static LyricsDataDto? ParseLrcLibItem(string trackId, string json)
    {
        using var doc = JsonDocument.Parse(json);
        var root = doc.RootElement;

        if (root.TryGetProperty("syncedLyrics", out var syncedProp) &&
            syncedProp.ValueKind == JsonValueKind.String)
        {
            var lrc = syncedProp.GetString();
            if (!string.IsNullOrWhiteSpace(lrc))
            {
                var lines = ParseLrc(lrc);
                if (lines.Count > 0)
                {
                    return new LyricsDataDto(trackId, true, lines, "LRCLIB");
                }
            }
        }

        if (root.TryGetProperty("plainLyrics", out var plainProp) &&
            plainProp.ValueKind == JsonValueKind.String)
        {
            var plain = plainProp.GetString();
            if (!string.IsNullOrWhiteSpace(plain))
            {
                var lines = new List<LyricLineDto>();
                foreach (var raw in plain.Split('\n'))
                {
                    var trimmed = raw.Trim();
                    if (!string.IsNullOrEmpty(trimmed))
                    {
                        lines.Add(new LyricLineDto(-1, 0, trimmed));
                    }
                }
                if (lines.Count > 0)
                {
                    return new LyricsDataDto(trackId, false, lines, "LRCLIB");
                }
            }
        }

        return null;
    }

    private static List<LyricLineDto> ParseLrc(string lrc)
    {
        var result = new List<LyricLineDto>();
        foreach (var rawLine in lrc.Split('\n'))
        {
            var m = LrcLineRegex.Match(rawLine.Trim());
            if (!m.Success) continue;

            int min = int.Parse(m.Groups[1].Value, CultureInfo.InvariantCulture);
            int sec = int.Parse(m.Groups[2].Value, CultureInfo.InvariantCulture);
            string fracStr = m.Groups[3].Value;
            int ms = 0;
            if (!string.IsNullOrEmpty(fracStr))
            {
                ms = fracStr.Length == 2
                    ? int.Parse(fracStr, CultureInfo.InvariantCulture) * 10
                    : int.Parse(fracStr.PadRight(3, '0')[..3], CultureInfo.InvariantCulture);
            }

            int totalMs = (min * 60 + sec) * 1000 + ms;
            string text = m.Groups[4].Value.Trim();
            result.Add(new LyricLineDto(totalMs, 3000, text));
        }

        for (int i = 0; i < result.Count - 1; i++)
        {
            int dur = Math.Max(400, result[i + 1].TimeMs - result[i].TimeMs);
            result[i] = result[i] with { DurationMs = dur };
        }
        return result;
    }

    public async Task<string?> SearchPublicDeezerRawAsync(string query)
    {
        try
        {
            var url = $"https://api.deezer.com/search?q={Uri.EscapeDataString(query)}&limit=25";
            using var resp = await _http.GetAsync(url).ConfigureAwait(false);
            if (!resp.IsSuccessStatusCode) return null;
            return await resp.Content.ReadAsStringAsync().ConfigureAwait(false);
        }
        catch
        {
            return null;
        }
    }
}
