using System.Drawing;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace Deezerto.App;

// Menu de l'icône de notification, sombre et arrondi comme l'interface
internal sealed class GlassTrayMenu : ContextMenuStrip
{
    private static readonly Color Back = Color.FromArgb(28, 24, 40);
    private static readonly Color Hover = Color.FromArgb(70, 255, 95, 133);
    private static readonly Color Ink = Color.FromArgb(240, 240, 245);
    private static readonly Color Muted = Color.FromArgb(150, 150, 165);

    public GlassTrayMenu()
    {
        Renderer = new GlassRenderer();
        BackColor = Back;
        ForeColor = Ink;
        ShowImageMargin = false;
        Padding = new Padding(4, 6, 4, 6);
        Font = new Font("Segoe UI", 10f);
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        // Coins arrondis et bordure sombre (Windows 11, ignoré ailleurs)
        int round = 2, dark = 1;
        DwmSetWindowAttribute(Handle, 33, ref round, sizeof(int));
        DwmSetWindowAttribute(Handle, 20, ref dark, sizeof(int));
    }

    protected override void OnItemAdded(ToolStripItemEventArgs e)
    {
        base.OnItemAdded(e);
        if (e.Item != null) e.Item.Padding = new Padding(6, 5, 18, 5);
    }

    private sealed class GlassRenderer : ToolStripProfessionalRenderer
    {
        protected override void OnRenderToolStripBackground(ToolStripRenderEventArgs e)
        {
            using var b = new LinearGradientBrush(e.AffectedBounds,
                Color.FromArgb(40, 30, 58), Back, LinearGradientMode.Vertical);
            e.Graphics.FillRectangle(b, e.AffectedBounds);
        }

        protected override void OnRenderToolStripBorder(ToolStripRenderEventArgs e) { }

        protected override void OnRenderMenuItemBackground(ToolStripItemRenderEventArgs e)
        {
            if (!e.Item.Selected || !e.Item.Enabled) return;
            var r = new Rectangle(2, 0, e.Item.Width - 4, e.Item.Height);
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            using var path = RoundRect(r, 8);
            using var b = new SolidBrush(Hover);
            e.Graphics.FillPath(b, path);
        }

        protected override void OnRenderItemText(ToolStripItemTextRenderEventArgs e)
        {
            e.TextColor = e.Item.Enabled ? Ink : Muted;
            base.OnRenderItemText(e);
        }

        protected override void OnRenderSeparator(ToolStripSeparatorRenderEventArgs e)
        {
            int y = e.Item.Height / 2;
            using var p = new Pen(Color.FromArgb(40, 255, 255, 255));
            e.Graphics.DrawLine(p, 10, y, e.Item.Width - 10, y);
        }

        private static GraphicsPath RoundRect(Rectangle r, int radius)
        {
            var path = new GraphicsPath();
            int d = radius * 2;
            path.AddArc(r.X, r.Y, d, d, 180, 90);
            path.AddArc(r.Right - d, r.Y, d, d, 270, 90);
            path.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
            path.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
            path.CloseFigure();
            return path;
        }
    }

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int attrValue, int attrSize);
}
