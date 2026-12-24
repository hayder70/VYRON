# Starts VYRON and inspects its real windows: a caption or frame style would be
# painted by Windows as a title bar over the dock.
param([Parameter(Mandatory)][string]$Exe)
$ErrorActionPreference = 'Stop'
Add-Type @"
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class Win {
  public delegate bool Cb(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] public static extern bool EnumWindows(Cb cb, IntPtr p);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int i);
  public static List<string[]> Of(uint pid) {
    var list = new List<string[]>();
    EnumWindows((h, p) => { uint q; GetWindowThreadProcessId(h, out q);
      if (q == pid && IsWindowVisible(h)) { var s = new StringBuilder(128); GetWindowTextW(h, s, 128);
        list.Add(new[] { s.ToString(), ((uint)GetWindowLong(h, -16)).ToString() }); }
      return true; }, IntPtr.Zero);
    return list;
  }
}
"@
$env:VYRON_DATA_DIR = Join-Path ([IO.Path]::GetTempPath()) 'vyron-check'
$app = Start-Process $Exe -PassThru
try {
  Start-Sleep -Seconds 20
  if ($app.HasExited) { throw "VYRON exited with code $($app.ExitCode)" }
  $windows = [Win]::Of([uint32]$app.Id)
  $dock = @($windows | Where-Object { $_[0] -eq 'VYRON' })
  if (-not $dock) { throw 'The dock window is not visible' }
  $style = [uint32]$dock[0][1]
  Write-Host ("::notice::dock window style 0x{0:X8}" -f $style)
  if ($style -band 0x00C40000) { throw 'The dock still has a caption or frame' }
} finally {
  Stop-Process -Id $app.Id -Force -ErrorAction SilentlyContinue
}
