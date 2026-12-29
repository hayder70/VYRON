# Does a hidden (auto-hide) taskbar still come up over VYRON? Reports what a real Windows does.
param([string]$Exe)
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class Bar {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct DATA { public int cbSize; public IntPtr hWnd; public uint msg; public uint edge; public RECT rc; public IntPtr lParam; }
  [DllImport("shell32.dll")] public static extern IntPtr SHAppBarMessage(uint msg, ref DATA data);
  [DllImport("user32.dll")] public static extern IntPtr FindWindow(string c, string w);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, int dx, int dy, uint d, UIntPtr e);
  public static void AutoHide() {
    DATA d = new DATA(); d.cbSize = Marshal.SizeOf(typeof(DATA)); d.hWnd = FindWindow("Shell_TrayWnd", null); d.lParam = (IntPtr)1;
    SHAppBarMessage(10, ref d);
  }
}
"@
$screen = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
function TaskbarTop {
  $r = New-Object Bar+RECT
  [void][Bar]::GetWindowRect([Bar]::FindWindow('Shell_TrayWnd', $null), [ref]$r)
  $r.T
}
function Touch-Bottom {
  [void][Bar]::SetCursorPos($screen.Width / 2, $screen.Height / 2)
  Start-Sleep -Seconds 2
  [void][Bar]::SetCursorPos($screen.Width / 2, $screen.Height - 8)
  foreach ($i in 1..8) { [Bar]::mouse_event(1, 0, 1, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 100 }
  Start-Sleep -Seconds 2
}
function Shot($name) {
  $full = New-Object System.Drawing.Bitmap $screen.Width, $screen.Height
  [System.Drawing.Graphics]::FromImage($full).CopyFromScreen(0, 0, 0, 0, $full.Size)
  $small = New-Object System.Drawing.Bitmap $full, 640, ([int](640 * $screen.Height / $screen.Width))
  $bytes = New-Object System.IO.MemoryStream
  $small.Save($bytes, [System.Drawing.Imaging.ImageFormat]::Jpeg)
  Write-Host "SHOT $name $([Convert]::ToBase64String($bytes.ToArray()))"
}
[Bar]::AutoHide()
Start-Sleep -Seconds 3
[void][Bar]::SetCursorPos($screen.Width / 2, $screen.Height / 2); Start-Sleep -Seconds 2
Write-Host "taskbar: screen $($screen.Width)x$($screen.Height), hidden at top=$(TaskbarTop)"
Touch-Bottom
Write-Host "taskbar: without VYRON, pointer at the bottom: top=$(TaskbarTop)"
$app = Start-Process $Exe -PassThru
Start-Sleep -Seconds 15
[void][Bar]::SetCursorPos($screen.Width / 2, $screen.Height / 2); Start-Sleep -Seconds 2
Write-Host "taskbar: VYRON open, pointer in the middle: top=$(TaskbarTop)"
Shot 'taskbar-middle'
Touch-Bottom
$top = TaskbarTop
Write-Host "taskbar: VYRON open, pointer at the bottom: top=$top shown=$($top -lt $screen.Height - 10)"
Shot 'taskbar-bottom'
Get-Process VYRON -ErrorAction SilentlyContinue | Stop-Process -Force
