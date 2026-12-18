using System;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Deezerto.App;

public sealed class MainForm : Form
{
    private const int DWMWA_USE_IMMERSIVE_DARK_MODE = 20;
    private const int DWMWA_WINDOW_CORNER_PREFERENCE = 33;
    private const int DWMWCP_ROUND = 2;

    private const int WM_NCLBUTTONDOWN = 0x00A1;
    private const int WM_NCHITTEST = 0x0084;
    private const int HTCAPTION = 2;
    private const int HTLEFT = 10;
    private const int HTRIGHT = 11;
    private const int HTTOP = 12;
    private const int HTTOPLEFT = 13;
    private const int HTTOPRIGHT = 14;
    private const int HTBOTTOM = 15;
    private const int HTBOTTOMLEFT = 16;
    private const int HTBOTTOMRIGHT = 17;

    private readonly WebView2 _uiWebView = new();
    private readonly WebView2 _deezerWebView = new();
    private readonly Panel _deezerReturnBar = new();
    private readonly Label _deezerBarTitle = new();
    private readonly Button _deezerReturnBtn = new();

    private readonly AudioAnalyzerService _audio = new();
    private readonly LyricsService _lyricsService = new();
    private readonly JsonSerializerOptions _jsonOpts = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };

    private bool _uiReady;
    private bool _deezerReady;
    private bool _deezerOverlayVisible;
    private bool _wasLoggedIn;
    private bool _isFullscreen;
    private Rectangle _restoreBounds;
    private FormWindowState _restoreState;

    private MediaControls? _media;
    private readonly NotifyIcon _tray = new();
    private readonly ToolStripMenuItem _trayTrack = new() { Enabled = false };
    private readonly ToolStripMenuItem _trayPlay = new("Lecture / Pause");
    private bool _closeToTray = true;
    private bool _en = System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName != "fr";
    private readonly ToolStripMenuItem _trayNext = new();
    private readonly ToolStripMenuItem _trayPrev = new();
    private readonly ToolStripMenuItem _trayMini = new();
    private readonly ToolStripMenuItem _trayShow = new();
    private readonly ToolStripMenuItem _trayQuit = new();
    private bool _quitting;
    private bool _trayHintShown;
    private bool _isMini;
    private Rectangle _miniRestoreBounds;
    private FormWindowState _miniRestoreState;
    private bool _miniRestorePinned;

    public MainForm()
    {
        Text = "Dizertoo";
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.CenterScreen;
        Size = new Size(1340, 840);
        MinimumSize = new Size(900, 580);
        BackColor = Color.FromArgb(10, 11, 16);
        DoubleBuffered = true;

        BuildLayout();
        BuildTray();
        RestoreWindow();
        Load += OnFormLoad;
        Resize += (_, _) => LayoutViews();
        FormClosing += OnFormClosing;
    }

    private void BuildLayout()
    {
        _deezerReturnBar.Height = 44;
        _deezerReturnBar.BackColor = Color.FromArgb(14, 16, 24);
        _deezerReturnBar.Visible = false;

        _deezerReturnBtn.FlatStyle = FlatStyle.Flat;
        _deezerReturnBtn.FlatAppearance.BorderColor = Color.FromArgb(80, 255, 255, 255);
        _deezerReturnBtn.FlatAppearance.BorderSize = 1;
        _deezerReturnBtn.BackColor = Color.FromArgb(36, 40, 58);
        _deezerReturnBtn.ForeColor = Color.White;
        _deezerReturnBtn.Font = new Font("Segoe UI", 9.5f, FontStyle.Bold);
        _deezerReturnBtn.Size = new Size(270, 30);
        _deezerReturnBtn.Location = new Point(12, 7);
        _deezerReturnBtn.Cursor = Cursors.Hand;
        _deezerReturnBtn.Click += (_, _) => SetDeezerOverlay(false);

        _deezerBarTitle.ForeColor = Color.FromArgb(185, 195, 215);
        _deezerBarTitle.Font = new Font("Segoe UI", 9.5f, FontStyle.Regular);
        _deezerBarTitle.AutoSize = true;
        _deezerBarTitle.Location = new Point(296, 13);

        _deezerReturnBar.Controls.Add(_deezerReturnBtn);
        _deezerReturnBar.Controls.Add(_deezerBarTitle);

        _deezerWebView.DefaultBackgroundColor = Color.FromArgb(10, 11, 16);
        _uiWebView.DefaultBackgroundColor = Color.FromArgb(10, 11, 16);

        Controls.Add(_deezerWebView);
        Controls.Add(_uiWebView);
        Controls.Add(_deezerReturnBar);

        LayoutViews();
    }

    // Icône de l'app : rond dégradé rose-violet et note de musique
    private static Icon CreateAppIcon()
    {
        using var bmp = new Bitmap(64, 64);
        using (var g = Graphics.FromImage(bmp))
        {
            g.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
            using var grad = new System.Drawing.Drawing2D.LinearGradientBrush(
                new Rectangle(0, 0, 64, 64), Color.FromArgb(255, 95, 133), Color.FromArgb(124, 58, 237), 45f);
            g.FillEllipse(grad, 2, 2, 60, 60);
            using var white = new SolidBrush(Color.White);
            g.FillEllipse(white, 17, 38, 14, 11);
            g.FillEllipse(white, 35, 34, 14, 11);
            g.FillRectangle(white, 28, 18, 3, 26);
            g.FillRectangle(white, 46, 14, 3, 26);
            g.FillPolygon(white, new[] { new Point(28, 18), new Point(49, 13), new Point(49, 20), new Point(28, 25) });
        }
        return Icon.FromHandle(bmp.GetHicon());
    }

    private void BuildTray()
    {
        Icon = CreateAppIcon();
        _tray.Icon = Icon;
        _tray.Text = "Dizertoo";
        _tray.Visible = true;

        var menu = new GlassTrayMenu();
        menu.Items.Add(_trayTrack);
        menu.Items.Add(new ToolStripSeparator());
        _trayPlay.Click += (_, _) => ForwardCommandToDeezer("{\"type\":\"player:toggle\"}");
        menu.Items.Add(_trayPlay);
        _trayNext.Click += (_, _) => ForwardCommandToDeezer("{\"type\":\"player:next\"}");
        _trayPrev.Click += (_, _) => ForwardCommandToDeezer("{\"type\":\"player:prev\"}");
        _trayMini.Click += (_, _) => { ShowFromTray(); SetMini(!_isMini); };
        _trayShow.Click += (_, _) => ShowFromTray();
        _trayQuit.Click += (_, _) => { _quitting = true; Close(); };
        menu.Items.AddRange(new ToolStripItem[] { _trayNext, _trayPrev, new ToolStripSeparator(), _trayMini, _trayShow, _trayQuit });
        ApplyLanguage();
        _tray.ContextMenuStrip = menu;
        _tray.DoubleClick += (_, _) => ShowFromTray();
        // Clic gauche : ouvre le même menu que le clic droit
        _tray.MouseUp += (_, e) =>
        {
            if (e.Button == MouseButtons.Left)
                typeof(NotifyIcon).GetMethod("ShowContextMenu",
                    System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic)?.Invoke(_tray, null);
        };
    }

    private string L(string fr, string en) => _en ? en : fr;

    // Textes Windows dans la langue choisie
    private void ApplyLanguage()
    {
        _deezerReturnBtn.Text = L("← Retour à Dizertoo", "← Back to Dizertoo");
        _deezerBarTitle.Text = L("Connecte-toi à ton compte Deezer — l'app basculera automatiquement ensuite.",
            "Sign in to your Deezer account — the app switches back by itself afterwards.");
        _trayPlay.Text = L("Lecture / Pause", "Play / Pause");
        _trayNext.Text = L("Suivant", "Next");
        _trayPrev.Text = L("Précédent", "Previous");
        _trayMini.Text = L("Mini-lecteur", "Mini player");
        _trayShow.Text = L("Afficher Dizertoo", "Show Dizertoo");
        _trayQuit.Text = L("Quitter", "Quit");
        if (string.IsNullOrEmpty(_trayTrack.Text) || _trayTrack.Text is "Aucun morceau" or "Nothing playing")
            _trayTrack.Text = L("Aucun morceau", "Nothing playing");
    }

    private void ShowFromTray()
    {
        Show();
        if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
        Activate();
    }

    // Petite fenêtre toujours au premier plan, en bas à droite
    private void SetMini(bool on)
    {
        if (on == _isMini) return;
        if (on)
        {
            if (_isFullscreen) ToggleFullscreen();
            _miniRestoreState = WindowState;
            _miniRestoreBounds = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
            _miniRestorePinned = TopMost;
            _isMini = true;
            WindowState = FormWindowState.Normal;
            MinimumSize = new Size(380, 120);
            var area = Screen.FromHandle(Handle).WorkingArea;
            Bounds = new Rectangle(area.Right - 460, area.Bottom - 156, 440, 140);
            TopMost = true;
        }
        else
        {
            _isMini = false;
            MinimumSize = new Size(900, 580);
            Bounds = _miniRestoreBounds;
            WindowState = _miniRestoreState;
            TopMost = _miniRestorePinned;
        }
        EmitWindowState();
    }

    private void LayoutViews()
    {
        int w = ClientSize.Width;
        int h = ClientSize.Height;

        _uiWebView.Bounds = new Rectangle(0, 0, w, h);

        if (_deezerOverlayVisible)
        {
            _deezerReturnBar.Bounds = new Rectangle(0, 0, w, 44);
            _deezerReturnBar.Visible = true;
            _deezerWebView.Bounds = new Rectangle(0, 44, w, Math.Max(100, h - 44));
            _deezerWebView.BringToFront();
            _deezerReturnBar.BringToFront();
        }
        else
        {
            _deezerReturnBar.Visible = false;
            // Keep full desktop layout behind UI so Chromium never suspends audio or timers
            _deezerWebView.Bounds = new Rectangle(0, 0, Math.Max(1280, w), Math.Max(800, h));
            _deezerWebView.SendToBack();
            _uiWebView.BringToFront();
        }
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        ApplyDwmStyling();
    }

    private void ApplyDwmStyling()
    {
        try
        {
            int dark = 1;
            DwmSetWindowAttribute(Handle, DWMWA_USE_IMMERSIVE_DARK_MODE, ref dark, sizeof(int));
            int round = _isFullscreen ? 1 : DWMWCP_ROUND;
            DwmSetWindowAttribute(Handle, DWMWA_WINDOW_CORNER_PREFERENCE, ref round, sizeof(int));
        }
        catch
        {
            // Ignore on older Windows builds
        }
    }

    private async void OnFormLoad(object? sender, EventArgs e)
    {
        try
        {
            var userDataFolder = ResolveUserDataFolder();
            var options = new CoreWebView2EnvironmentOptions(
                "--autoplay-policy=no-user-gesture-required " +
                "--disable-background-timer-throttling " +
                "--disable-renderer-backgrounding " +
                "--disable-backgrounding-occluded-windows " +
                "--disable-features=HardwareMediaKeyHandling");

            var env = await CoreWebView2Environment.CreateAsync(null, userDataFolder, options);

            await _deezerWebView.EnsureCoreWebView2Async(env);
            await _uiWebView.EnsureCoreWebView2Async(env);

            ConfigureDeezerWebView();
            ConfigureUiWebView();

            _audio.OnFrame += AudioOnFrame;
            _audio.Start();

            try
            {
                _media = new MediaControls(Handle);
                _media.Command += cmd => BeginInvoke(() => ForwardCommandToDeezer($"{{\"type\":\"{cmd}\"}}"));
            }
            catch
            {
                // Panneau média indisponible : l'app marche sans
            }
        }
        catch (Exception ex)
        {
            MessageBox.Show(
                L($"Impossible d'initialiser WebView2 : {ex.Message}\n\nVérifie que Microsoft Edge WebView2 Runtime est installé.",
                  $"Couldn't start WebView2: {ex.Message}\n\nCheck that the Microsoft Edge WebView2 Runtime is installed."),
                "Dizertoo",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error);
        }
    }

    private static readonly Lazy<string> _appDataDir = new(() =>
    {
        var root = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        var dir = Path.Combine(root, "Dizertoo");
        // Reprend le dossier d'un ancien nom ; s'il est verrouillé, on le garde tel quel
        foreach (var name in new[] { "Dizerto", "Deezerto" })
        {
            var old = Path.Combine(root, name);
            if (Directory.Exists(dir) || !Directory.Exists(old)) continue;
            try { Directory.Move(old, dir); }
            catch { return old; }
        }
        return dir;
    });

    private static string AppDataDir => _appDataDir.Value;

    private static string ResolveUserDataFolder()
    {
        try
        {
            if (!string.IsNullOrWhiteSpace(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData)))
            {
                var path = Path.Combine(AppDataDir, "WebView2Data");
                Directory.CreateDirectory(path);
                return path;
            }
        }
        catch
        {
            // Fallback below
        }

        var localFallback = Path.Combine(AppContext.BaseDirectory, "WebView2Data");
        Directory.CreateDirectory(localFallback);
        return localFallback;
    }

    private async void ConfigureDeezerWebView()
    {
        var core = _deezerWebView.CoreWebView2;
        core.Settings.AreDefaultContextMenusEnabled = true;
        core.Settings.IsStatusBarEnabled = false;
        core.WebMessageReceived += OnDeezerWebMessage;

        await core.AddScriptToExecuteOnDocumentCreatedAsync(DeezerBridgeScript.Script);
        _deezerReady = true;
        core.Navigate("https://www.deezer.com");
    }

    private void ConfigureUiWebView()
    {
        var core = _uiWebView.CoreWebView2;
        core.Settings.AreDefaultContextMenusEnabled = false;
        core.Settings.IsStatusBarEnabled = false;

        var wwwroot = Path.Combine(AppContext.BaseDirectory, "wwwroot");
        if (!Directory.Exists(wwwroot))
        {
            wwwroot = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "wwwroot"));
        }

        core.SetVirtualHostNameToFolderMapping(
            "deezerto.local",
            wwwroot,
            CoreWebView2HostResourceAccessKind.Allow);

        core.WebMessageReceived += OnUiWebMessage;
        _uiReady = true;
        core.Navigate("https://deezerto.local/index.html");
    }

    private void AudioOnFrame(AudioFramePayload frame)
    {
        if (!_uiReady || IsDisposed || _deezerOverlayVisible || !Visible || WindowState == FormWindowState.Minimized) return;
        try
        {
            BeginInvoke(() =>
            {
                if (!_uiReady || IsDisposed) return;
                var json = JsonSerializer.Serialize(new { type = "audio:frame", frame }, _jsonOpts);
                _uiWebView.CoreWebView2?.PostWebMessageAsJson(json);
            });
        }
        catch
        {
            // Ignore shutdown races
        }
    }

    private void PostToUiJson(string rawJson)
    {
        if (!_uiReady || IsDisposed) return;
        try
        {
            if (InvokeRequired)
            {
                BeginInvoke(() => _uiWebView.CoreWebView2?.PostWebMessageAsJson(rawJson));
            }
            else
            {
                _uiWebView.CoreWebView2?.PostWebMessageAsJson(rawJson);
            }
        }
        catch
        {
            // Ignore
        }
    }

    private void PostToUiObject(object obj)
    {
        var json = JsonSerializer.Serialize(obj, _jsonOpts);
        PostToUiJson(json);
    }

    private void ForwardCommandToDeezer(string jsonPayload)
    {
        if (!_deezerReady || _deezerWebView.CoreWebView2 is null) return;
        var js = $"window.__deezertoHandleCommand && window.__deezertoHandleCommand({jsonPayload});";
        _ = _deezerWebView.CoreWebView2.ExecuteScriptAsync(js);
    }

    private async void OnDeezerWebMessage(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        string raw;
        try
        {
            raw = e.TryGetWebMessageAsString();
        }
        catch
        {
            raw = e.WebMessageAsJson;
        }
        if (string.IsNullOrWhiteSpace(raw)) return;

        try
        {
            using var doc = JsonDocument.Parse(raw);
            var root = doc.RootElement;
            if (!root.TryGetProperty("type", out var typeProp)) return;
            var msgType = typeProp.GetString();

            if (msgType == "auth:status")
            {
                bool loggedIn = root.TryGetProperty("loggedIn", out var lp) && lp.GetBoolean();
                if (loggedIn && !_wasLoggedIn && _deezerOverlayVisible)
                {
                    SetDeezerOverlay(false);
                }
                _wasLoggedIn = loggedIn;
            }
            else if (msgType == "player:state")
            {
                UpdateNowPlaying(root.GetProperty("state"));
            }
            else if (msgType == "lyrics:fallbackRequest")
            {
                string trackId = root.GetProperty("trackId").GetString() ?? "";
                string title = root.TryGetProperty("title", out var t) ? t.GetString() ?? "" : "";
                string artist = root.TryGetProperty("artist", out var a) ? a.GetString() ?? "" : "";
                string album = root.TryGetProperty("album", out var al) ? al.GetString() ?? "" : "";
                double dur = root.TryGetProperty("duration", out var d) ? d.GetDouble() : 0;
                string plainText = root.TryGetProperty("plainText", out var pt) ? pt.GetString() ?? "" : "";

                var lrc = await _lyricsService.FetchLrcLibAsync(trackId, title, artist, album, dur, plainText);
                PostToUiObject(new { type = "lyrics:data", lyrics = lrc });
                return;
            }

            PostToUiJson(raw);
        }
        catch
        {
            // Ignore malformed bridge messages
        }
    }

    private string _nowPlayingKey = "";

    // Morceau en cours vers le panneau média et l'icône de la barre des tâches
    private void UpdateNowPlaying(JsonElement state)
    {
        bool playing = state.TryGetProperty("isPlaying", out var ip) && ip.ValueKind == JsonValueKind.True;
        string id = "", title = "", artist = "", album = "", cover = "";
        if (state.TryGetProperty("currentTrack", out var t) && t.ValueKind == JsonValueKind.Object)
        {
            string Str(string name) => t.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() ?? "" : "";
            id = Str("id");
            title = Str("title");
            artist = Str("artist");
            album = Str("album");
            cover = Str("coverLarge");
        }

        try
        {
            if (id.Length > 0) _media?.Update(playing, id, title, artist, album, cover);
        }
        catch
        {
            // Panneau média non bloquant
        }

        var key = $"{id}|{playing}";
        if (key == _nowPlayingKey) return;
        _nowPlayingKey = key;
        var label = id.Length > 0 ? $"{title} — {artist}" : L("Aucun morceau", "Nothing playing");
        _trayTrack.Text = label.Length > 60 ? label[..57] + "…" : label;
        // Le texte de l'icône est limité à 63 caractères
        var tip = id.Length > 0 ? $"{(playing ? "▶" : "⏸")} {label}" : "Dizertoo";
        _tray.Text = tip.Length > 63 ? tip[..62] : tip;
        _trayPlay.Text = playing ? "Pause" : L("Lecture", "Play");
    }

    private void OnUiWebMessage(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        var raw = e.WebMessageAsJson;
        if (string.IsNullOrWhiteSpace(raw)) return;

        try
        {
            using var doc = JsonDocument.Parse(raw);
            var root = doc.RootElement;
            if (!root.TryGetProperty("type", out var typeProp)) return;
            var msgType = typeProp.GetString();

            switch (msgType)
            {
                case "ui:ready":
                    EmitWindowState();
                    ForwardCommandToDeezer("{\"type\":\"deezer:refreshLibrary\"}");
                    break;

                case "window:drag":
                    ReleaseCapture();
                    SendMessage(Handle, WM_NCLBUTTONDOWN, HTCAPTION, 0);
                    break;

                case "window:mini":
                    SetMini(root.TryGetProperty("on", out var mo) ? mo.GetBoolean() : !_isMini);
                    break;

                case "settings:language":
                    _en = root.TryGetProperty("language", out var lg) && lg.GetString() == "en";
                    ApplyLanguage();
                    break;

                case "settings:closeToTray":
                    _closeToTray = root.TryGetProperty("enabled", out var ct) && ct.GetBoolean();
                    break;

                case "window:resize":
                    int hit = (root.TryGetProperty("edge", out var ep) ? ep.GetString() : null) switch
                    {
                        "n" => HTTOP, "s" => HTBOTTOM, "e" => HTRIGHT, "w" => HTLEFT,
                        "ne" => HTTOPRIGHT, "nw" => HTTOPLEFT, "se" => HTBOTTOMRIGHT, "sw" => HTBOTTOMLEFT,
                        _ => 0,
                    };
                    if (hit != 0 && WindowState == FormWindowState.Normal && !_isFullscreen)
                    {
                        ReleaseCapture();
                        SendMessage(Handle, WM_NCLBUTTONDOWN, hit, 0);
                    }
                    break;

                case "window:minimize":
                    WindowState = FormWindowState.Minimized;
                    break;

                case "window:maximize":
                    ToggleMaximize();
                    break;

                case "window:fullscreen":
                    ToggleFullscreen();
                    break;

                case "window:pin":
                    TopMost = !TopMost;
                    EmitWindowState();
                    break;

                case "window:close":
                    Close();
                    break;

                case "window:showDeezer":
                    bool show = !root.TryGetProperty("show", out var sp) || sp.GetBoolean();
                    SetDeezerOverlay(show);
                    break;

                default:
                    if (msgType is not null &&
                        (msgType.StartsWith("player:", StringComparison.Ordinal) ||
                         msgType.StartsWith("deezer:", StringComparison.Ordinal)))
                    {
                        ForwardCommandToDeezer(raw);
                    }
                    break;
            }
        }
        catch
        {
            // Ignore invalid UI message
        }
    }

    private void SetDeezerOverlay(bool show)
    {
        _deezerOverlayVisible = show;
        LayoutViews();
        EmitWindowState();
    }

    private void ToggleMaximize()
    {
        if (_isFullscreen)
        {
            ToggleFullscreen();
            return;
        }
        WindowState = WindowState == FormWindowState.Maximized
            ? FormWindowState.Normal
            : FormWindowState.Maximized;
        EmitWindowState();
    }

    private void ToggleFullscreen()
    {
        if (!_isFullscreen)
        {
            _restoreState = WindowState;
            _restoreBounds = Bounds;
            _isFullscreen = true;
            WindowState = FormWindowState.Normal;
            var screen = Screen.FromHandle(Handle);
            Bounds = screen.Bounds;
        }
        else
        {
            _isFullscreen = false;
            Bounds = _restoreBounds;
            WindowState = _restoreState;
        }
        ApplyDwmStyling();
        EmitWindowState();
    }

    private void EmitWindowState()
    {
        PostToUiObject(new
        {
            type = "window:state",
            isMaximized = WindowState == FormWindowState.Maximized,
            isFullscreen = _isFullscreen,
            isPinned = TopMost,
            isMini = _isMini,
            deezerVisible = _deezerOverlayVisible,
        });
    }

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == WM_NCHITTEST && WindowState == FormWindowState.Normal && !_isFullscreen)
        {
            base.WndProc(ref m);
            // Coordonnées signées : négatives sur un écran à gauche ou au-dessus du principal
            int lp = unchecked((int)m.LParam.ToInt64());
            var pt = PointToClient(new Point((short)(lp & 0xFFFF), (short)((lp >> 16) & 0xFFFF)));
            const int grip = 6;
            bool left = pt.X <= grip;
            bool right = pt.X >= ClientSize.Width - grip;
            bool top = pt.Y <= grip;
            bool bottom = pt.Y >= ClientSize.Height - grip;

            if (top && left) { m.Result = (IntPtr)HTTOPLEFT; return; }
            if (top && right) { m.Result = (IntPtr)HTTOPRIGHT; return; }
            if (bottom && left) { m.Result = (IntPtr)HTBOTTOMLEFT; return; }
            if (bottom && right) { m.Result = (IntPtr)HTBOTTOMRIGHT; return; }
            if (left) { m.Result = (IntPtr)HTLEFT; return; }
            if (right) { m.Result = (IntPtr)HTRIGHT; return; }
            if (top) { m.Result = (IntPtr)HTTOP; return; }
            if (bottom) { m.Result = (IntPtr)HTBOTTOM; return; }
            return;
        }
        base.WndProc(ref m);
    }

    private static string WindowFile => Path.Combine(AppDataDir, "window.json");

    private sealed record SavedWindow(int X, int Y, int W, int H, bool Maximized);

    // Remet la fenêtre à sa dernière place, si elle est encore sur un écran
    private void RestoreWindow()
    {
        try
        {
            if (!File.Exists(WindowFile)) return;
            var s = JsonSerializer.Deserialize<SavedWindow>(File.ReadAllText(WindowFile));
            if (s is null || s.W < MinimumSize.Width || s.H < MinimumSize.Height) return;
            var rect = new Rectangle(s.X, s.Y, s.W, s.H);
            if (!Screen.AllScreens.Any(sc => sc.WorkingArea.IntersectsWith(rect))) return;
            StartPosition = FormStartPosition.Manual;
            Bounds = rect;
            if (s.Maximized) WindowState = FormWindowState.Maximized;
        }
        catch
        {
            // Fichier illisible : position par défaut
        }
    }

    private void SaveWindow()
    {
        try
        {
            var b = _isMini ? _miniRestoreBounds
                : _isFullscreen ? _restoreBounds
                : (WindowState == FormWindowState.Normal ? Bounds : RestoreBounds);
            bool max = _isMini ? _miniRestoreState == FormWindowState.Maximized
                : _isFullscreen ? _restoreState == FormWindowState.Maximized
                : WindowState == FormWindowState.Maximized;
            Directory.CreateDirectory(Path.GetDirectoryName(WindowFile)!);
            File.WriteAllText(WindowFile, JsonSerializer.Serialize(new SavedWindow(b.X, b.Y, b.Width, b.Height, max)));
        }
        catch
        {
            // Pas bloquant à la fermeture
        }
    }

    private void OnFormClosing(object? sender, FormClosingEventArgs e)
    {
        // Fermer = continuer en fond, sauf Quitter depuis l'icône
        if (_closeToTray && !_quitting && e.CloseReason == CloseReason.UserClosing)
        {
            e.Cancel = true;
            Hide();
            if (!_trayHintShown)
            {
                _trayHintShown = true;
                _tray.ShowBalloonTip(3000, L("Dizertoo continue en fond", "Dizertoo keeps playing"),
                    L("La musique continue. Clic droit sur l'icône pour Quitter.", "The music keeps going. Right-click the icon to quit."), ToolTipIcon.Info);
            }
            return;
        }

        SaveWindow();
        _tray.Visible = false;
        _tray.Dispose();
        _audio.OnFrame -= AudioOnFrame;
        _audio.Dispose();
    }

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int attrValue, int attrSize);

    [DllImport("user32.dll")]
    private static extern bool ReleaseCapture();

    [DllImport("user32.dll")]
    private static extern IntPtr SendMessage(IntPtr hWnd, int msg, int wParam, int lParam);
}
