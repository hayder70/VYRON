# Copies VYRON.exe into its own per-user folder (no administrator rights needed).
# Running it from its own folder rather than Downloads avoids DLL planting.
$ErrorActionPreference = 'Stop'
$source = Join-Path $PSScriptRoot 'VYRON.exe'
$target = Join-Path $env:LOCALAPPDATA 'Programs\VYRON'
New-Item -ItemType Directory -Force $target | Out-Null
Copy-Item $source $target -Force
$shell = New-Object -ComObject WScript.Shell
$link = $shell.CreateShortcut((Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\VYRON.lnk'))
$link.TargetPath = Join-Path $target 'VYRON.exe'
$link.Save()
Write-Host "Installed to $target"
