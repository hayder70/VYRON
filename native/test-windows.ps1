# Build machine only: install, start, measure, take a picture of the screen, uninstall.
param([string]$Setup, [string]$Out)
$ErrorActionPreference = 'Stop'
$home_ = "$env:LOCALAPPDATA\Programs\VYRON Native"
$data = "$env:LOCALAPPDATA\URUK ARC-7\VYRON Native"
Start-Process $Setup -ArgumentList '/S' -Wait
$exe = "$home_\VYRON-Native.exe"
if (-not (Test-Path $exe)) { throw 'not installed' }
if (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name VYRONNative -ErrorAction SilentlyContinue) { throw 'start-up registered without being asked' }

# Only the install folder and Windows on PATH, so a missing DLL cannot be hidden by the build tools.
$env:PATH = "$env:SystemRoot\System32;$env:SystemRoot"
$starts = @()
foreach ($i in 1..5) {
  $mark = Join-Path $env:TEMP "vyron-ready-$i"
  $watch = [Diagnostics.Stopwatch]::StartNew()
  $app = Start-Process $exe -ArgumentList '--ready', "`"$mark`"" -PassThru
  while (-not (Test-Path $mark)) {
    if ($app.HasExited -or $watch.ElapsedMilliseconds -gt 20000) { throw "the clock was not drawn (exit $($app.ExitCode))" }
    Start-Sleep -Milliseconds 10
  }
  $starts += $watch.ElapsedMilliseconds
  if ($i -lt 5) { $app.Kill(); $app.WaitForExit() }
}
Start-Sleep -Seconds 20
$second = Start-Process $exe -PassThru
if (-not $second.WaitForExit(10000)) { throw 'a second copy stayed running' }
$app.Refresh(); $cpu = $app.TotalProcessorTime
Start-Sleep -Seconds 120
$app.Refresh()
if ($app.HasExited) { throw 'VYRON closed by itself' }
$idle = ($app.TotalProcessorTime - $cpu).TotalMilliseconds / 1200
$private = (Get-CimInstance Win32_PerfRawData_PerfProc_Process -Filter "IDProcess=$($app.Id)").WorkingSetPrivate

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$area = [Windows.Forms.Screen]::PrimaryScreen.Bounds
$picture = New-Object Drawing.Bitmap $area.Width, $area.Height
[Drawing.Graphics]::FromImage($picture).CopyFromScreen($area.Location, [Drawing.Point]::Empty, $area.Size)
$picture.Save("$Out\windows-screen.png")
# "Show desktop" (Win+D): what the person sees with every program out of the way.
Add-Type -Namespace V -Name W -MemberDefinition @'
[DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(System.Drawing.Point p);
[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, System.Text.StringBuilder name, int size);
[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint id);
'@ -ReferencedAssemblies System.Drawing.Primitives
function Top {
  # Whose window is on top where the clock starts (middle of the screen, upper part)?
  $owner = 0
  $h = [V.W]::WindowFromPoint((New-Object Drawing.Point ([int]($area.Width / 2)), ([int]($area.Height / 6) + 95)))
  [void][V.W]::GetWindowThreadProcessId($h, [ref]$owner)
  (Get-Process -Id $owner -ErrorAction SilentlyContinue).ProcessName
}
Write-Host "RESULT before show desktop: $(Top)"
(New-Object -ComObject Shell.Application).ToggleDesktop()
Start-Sleep -Seconds 4
[Drawing.Graphics]::FromImage($picture).CopyFromScreen($area.Location, [Drawing.Point]::Empty, $area.Size)
$picture.Save("$Out\windows-desktop.png")
$name = New-Object Text.StringBuilder 64
[void][V.W]::GetClassName([V.W]::GetForegroundWindow(), $name, 64)
Write-Host "RESULT foreground window: $name"
$shown = Top
Write-Host "RESULT after show desktop: $shown"
if ($shown -ne 'VYRON-Native') { throw "the clock is hidden by Show desktop ($shown is over it)" }
(New-Object -ComObject Shell.Application).ToggleDesktop() # the programs come back
Start-Sleep -Seconds 4
$back = Top
Write-Host "RESULT programs back: $back"
if ($back -eq 'VYRON-Native') { throw 'the clock stayed over the programs' }

$size = (Get-ChildItem $home_ -Recurse -File | Measure-Object Length -Sum).Sum
$report = @(
  "installer: {0:N1} MB" -f ((Get-Item $Setup).Length / 1MB)
  "installed: {0:N1} MB" -f ($size / 1MB)
  "memory, private working set: {0:N1} MB" -f ($private / 1MB)
  "memory, working set: {0:N1} MB" -f ($app.WorkingSet64 / 1MB)
  "idle CPU over 120 s: {0:N2} % of one core" -f $idle
  "start to clock drawn, 5 runs (ms): $($starts -join ', ')"
  "screen: $($area.Width)x$($area.Height), $([Environment]::OSVersion.VersionString)"
)
$report | Tee-Object "$Out\measurements.txt"
"### Native preview, build machine" , '```', $report, '```' | Add-Content $env:GITHUB_STEP_SUMMARY

# Left running on purpose: uninstalling must close it.
Start-Process "$home_\Uninstall.exe" -ArgumentList '/S' -Wait
Start-Sleep -Seconds 10
if (Test-Path $exe) { throw 'still installed after uninstalling' }
if (Get-Process VYRON-Native -ErrorAction SilentlyContinue) { throw 'still running after uninstalling' }
