# With the taskbar set to hide itself, does VYRON leave the bottom edge of the screen free for it?
# A build machine cannot bring a hidden taskbar up with a scripted pointer, so only the window is measured.
param([string]$Exe)
Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class Bar {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct DATA { public int cbSize; public IntPtr hWnd; public uint msg; public uint edge; public RECT rc; public IntPtr lParam; }
  [DllImport("shell32.dll")] public static extern IntPtr SHAppBarMessage(uint msg, ref DATA data);
  [DllImport("user32.dll")] public static extern IntPtr FindWindow(string c, string w);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  public static void AutoHide(bool on) {
    DATA d = new DATA(); d.cbSize = Marshal.SizeOf(typeof(DATA)); d.hWnd = FindWindow("Shell_TrayWnd", null); d.lParam = (IntPtr)(on ? 1 : 0);
    SHAppBarMessage(10, ref d);
  }
}
"@
$screen = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
[Bar]::AutoHide($true)
try {
  Start-Sleep -Seconds 3
  Start-Process $Exe
  Start-Sleep -Seconds 15
  $window = Get-Process VYRON | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
  $r = New-Object Bar+RECT
  [void][Bar]::GetWindowRect($window.MainWindowHandle, [ref]$r)
  Write-Host "taskbar hidden: screen height $($screen.Height), VYRON ends at $($r.B), bottom edge free=$($r.B -lt $screen.Height)"
} finally {
  Get-Process VYRON -ErrorAction SilentlyContinue | Stop-Process -Force
  [Bar]::AutoHide($false)
}
