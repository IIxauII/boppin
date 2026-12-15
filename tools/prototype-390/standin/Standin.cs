// PROTOTYPE for #390, never merged. The Saved music app installed on a Windows computer: takes standin-music: links.
using System; using System.Drawing; using System.Net; using System.Reflection; using System.Windows.Forms;
[assembly: AssemblyTitle("Stand-in music")]
[assembly: AssemblyProduct("Stand-in music")]
[assembly: AssemblyDescription("Stand-in music")]
static class Standin {
    [STAThread] static void Main(string[] with) {
        string link = with.Length > 0 ? with[0] : "nothing";
        try { new WebClient().DownloadString("http://127.0.0.1:8787/note?who=stand-in+music+app&what=opened&link=" + Uri.EscapeDataString(link)); } catch { }
        var window = new Form { Text = "Stand-in music", Size = new Size(560, 260), StartPosition = FormStartPosition.CenterScreen, BackColor = Color.FromArgb(27, 94, 59), TopMost = true };
        window.Controls.Add(new Label { Text = "Stand-in music app\n\nopened " + link, ForeColor = Color.White, Font = new Font("Segoe UI", 14), Dock = DockStyle.Fill, TextAlign = ContentAlignment.MiddleCenter });
        Application.Run(window);
    }
}
