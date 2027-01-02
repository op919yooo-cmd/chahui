// 茶繪間電腦版：安裝檔、啟動程式、解除安裝都是這一支。
// 畫面用 Windows 內建的 Edge 核心開成獨立視窗，直接載入線上版，所以永遠是最新版，不必重裝。
using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("茶繪間")]
[assembly: AssemblyProduct("茶繪間")]
[assembly: AssemblyVersion("1.0.0.0")]

static class Program {
  const string Url = "https://op919yooo-cmd.github.io/chahui/", Key = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\Chahui", Name = "茶繪間";
  static string Local { get { return Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData); } }
  static string Dir { get { return Path.Combine(Local, @"Programs\Chahui"); } }
  static string Data { get { return Path.Combine(Local, "ChahuiData"); } } // 作品存在這裡，解除安裝時不會刪
  static string Exe { get { return Path.Combine(Dir, "Chahui.exe"); } }
  static string Link(Environment.SpecialFolder f) { return Path.Combine(Environment.GetFolderPath(f), Name + ".lnk"); }

  [STAThread]
  static int Main(string[] a) {
    Application.EnableVisualStyles();
    bool quiet = Array.IndexOf(a, "/quiet") >= 0;
    try {
      if (Array.IndexOf(a, "/uninstall") >= 0) return Uninstall(quiet);
      string me = Assembly.GetExecutingAssembly().Location;
      if (string.Equals(me, Exe, StringComparison.OrdinalIgnoreCase)) return Run(a);
      return Install(me, quiet);
    } catch (Exception e) {
      if (quiet) Console.Error.WriteLine(e); else MessageBox.Show(e.Message, Name, MessageBoxButtons.OK, MessageBoxIcon.Error);
      return 1;
    }
  }

  static string Browser() {
    foreach (string exe in new[] { "msedge.exe", "chrome.exe" })
      foreach (RegistryKey root in new[] { Registry.CurrentUser, Registry.LocalMachine })
        using (RegistryKey k = root.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + exe)) {
          string p = k == null ? null : k.GetValue(null) as string;
          if (p != null && File.Exists(p = p.Trim('"'))) return p;
        }
    throw new Exception("找不到 Microsoft Edge 或 Chrome，請先安裝其中一個。");
  }

  static int Run(string[] a) {
    string url = Url;
    foreach (string s in a) if (s.StartsWith(Url, StringComparison.Ordinal) && s.IndexOf('"') < 0) url = s; // 可以帶房間連結，只接受茶繪間的網址
    Process.Start(new ProcessStartInfo(Browser(), "--app=\"" + url + "\" --user-data-dir=\"" + Data + "\" --no-first-run --no-default-browser-check --start-maximized") { UseShellExecute = false });
    return 0;
  }

  static int Install(string me, bool quiet) {
    Browser();
    if (!quiet && MessageBox.Show("要安裝「茶繪間」嗎？\n\n會在桌面和開始功能表放上圖示，不需要系統管理員權限。", Name, MessageBoxButtons.OKCancel, MessageBoxIcon.Question) != DialogResult.OK) return 2;
    Directory.CreateDirectory(Dir);
    File.Copy(me, Exe, true);
    Shortcut(Link(Environment.SpecialFolder.DesktopDirectory));
    Shortcut(Link(Environment.SpecialFolder.Programs));
    using (RegistryKey k = Registry.CurrentUser.CreateSubKey(Key)) {
      k.SetValue("DisplayName", Name); k.SetValue("DisplayVersion", "1.0"); k.SetValue("Publisher", Name); k.SetValue("DisplayIcon", Exe);
      k.SetValue("InstallLocation", Dir); k.SetValue("UninstallString", "\"" + Exe + "\" /uninstall"); k.SetValue("QuietUninstallString", "\"" + Exe + "\" /uninstall /quiet");
      k.SetValue("NoModify", 1); k.SetValue("NoRepair", 1); k.SetValue("EstimatedSize", 100);
    }
    if (!quiet) Process.Start(Exe);
    return 0;
  }

  static int Uninstall(bool quiet) {
    if (!quiet && MessageBox.Show("要解除安裝「茶繪間」嗎？\n\n存在這台電腦的作品會留著，重新安裝後還在。", Name, MessageBoxButtons.OKCancel, MessageBoxIcon.Question) != DialogResult.OK) return 2;
    File.Delete(Link(Environment.SpecialFolder.DesktopDirectory));
    File.Delete(Link(Environment.SpecialFolder.Programs));
    Registry.CurrentUser.DeleteSubKeyTree(Key, false);
    // 執行中的檔案刪不掉自己：等這支結束後再由命令列刪掉這一個檔案和空資料夾
    Process.Start(new ProcessStartInfo("cmd.exe", "/c ping -n 3 127.0.0.1 >nul & del \"" + Exe + "\" & rmdir \"" + Dir + "\"") { CreateNoWindow = true, UseShellExecute = false, WorkingDirectory = Path.GetTempPath() });
    return 0;
  }

  static void Shortcut(string file) {
    IShellLinkW l = (IShellLinkW)new ShellLink();
    l.SetPath(Exe); l.SetWorkingDirectory(Dir); l.SetIconLocation(Exe, 0); l.SetDescription("線上多人繪圖");
    ((IPersistFile)l).Save(file, true);
  }
  [ComImport, Guid("00021401-0000-0000-C000-000000000046")] class ShellLink { }
  [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("000214F9-0000-0000-C000-000000000046")]
  interface IShellLinkW { // 順序要和系統定義相同
    void GetPath(IntPtr f, int n, IntPtr d, uint g); void GetIDList(out IntPtr p); void SetIDList(IntPtr p); void GetDescription(IntPtr s, int n);
    void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string s); void GetWorkingDirectory(IntPtr s, int n); void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string s);
    void GetArguments(IntPtr s, int n); void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string s); void GetHotkey(out short k); void SetHotkey(short k);
    void GetShowCmd(out int c); void SetShowCmd(int c); void GetIconLocation(IntPtr s, int n, out int i); void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string s, int i);
    void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)] string s, uint r); void Resolve(IntPtr h, uint f); void SetPath([MarshalAs(UnmanagedType.LPWStr)] string s);
  }
  [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("0000010b-0000-0000-C000-000000000046")]
  interface IPersistFile { void GetClassID(out Guid g); [PreserveSig] int IsDirty(); void Load([MarshalAs(UnmanagedType.LPWStr)] string f, uint m); void Save([MarshalAs(UnmanagedType.LPWStr)] string f, [MarshalAs(UnmanagedType.Bool)] bool r); void SaveCompleted([MarshalAs(UnmanagedType.LPWStr)] string f); void GetCurFile(out IntPtr f); }
}
