using System;
using Windows.Media;
using Windows.Storage.Streams;

namespace Deezerto.App;

// Panneau média de Windows et touches multimédia du clavier
public sealed class MediaControls
{
    private readonly SystemMediaTransportControls _smtc;
    private string _trackId = "";
    private bool? _playing;

    public event Action<string>? Command;

    public MediaControls(IntPtr hwnd)
    {
        _smtc = SystemMediaTransportControlsInterop.GetForWindow(hwnd);
        _smtc.IsEnabled = true;
        _smtc.IsPlayEnabled = true;
        _smtc.IsPauseEnabled = true;
        _smtc.IsNextEnabled = true;
        _smtc.IsPreviousEnabled = true;
        _smtc.PlaybackStatus = MediaPlaybackStatus.Closed;
        _smtc.ButtonPressed += (_, e) =>
        {
            var cmd = e.Button switch
            {
                SystemMediaTransportControlsButton.Play => "player:play",
                SystemMediaTransportControlsButton.Pause => "player:pause",
                SystemMediaTransportControlsButton.Next => "player:next",
                SystemMediaTransportControlsButton.Previous => "player:prev",
                _ => null,
            };
            if (cmd is not null) Command?.Invoke(cmd);
        };
    }

    public void Update(bool playing, string id, string title, string artist, string album, string cover)
    {
        if (_playing != playing)
        {
            _playing = playing;
            _smtc.PlaybackStatus = playing ? MediaPlaybackStatus.Playing : MediaPlaybackStatus.Paused;
        }
        if (id == _trackId) return;
        _trackId = id;

        var u = _smtc.DisplayUpdater;
        u.Type = MediaPlaybackType.Music;
        u.MusicProperties.Title = title;
        u.MusicProperties.Artist = artist;
        u.MusicProperties.AlbumTitle = album;
        u.Thumbnail = Uri.TryCreate(cover, UriKind.Absolute, out var uri)
            ? RandomAccessStreamReference.CreateFromUri(uri)
            : null;
        u.Update();
    }
}
