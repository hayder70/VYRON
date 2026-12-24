<# Installs, inspects and uninstalls the setup file. Used by CI on a clean machine. #>
param([Parameter(Mandatory)][string]$Setup)
$ErrorActionPreference = 'Stop'
$app = Join-Path $env:LOCALAPPDATA 'Programs\VYRON'
$menu = Join-Path ([Environment]::GetFolderPath('Programs')) 'VYRON.lnk'
$desktop = Join-Path ([Environment]::GetFolderPath('Desktop')) 'VYRON.lnk'
$entry = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\{7B0F4C1E-6E0B-4C53-9E55-2B0D3B7A9A17}_is1'

$p = Start-Process $Setup -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART' -Wait -PassThru
if ($p.ExitCode -ne 0) { throw "Setup exited with $($p.ExitCode)" }
foreach ($f in "$app\VYRON.exe", "$app\unins000.exe", $menu, $desktop, $entry) {
    if (-not (Test-Path -LiteralPath $f)) { throw "Missing after install: $f" }
}
$installed = Get-ItemProperty $entry
if ($installed.Publisher -ne 'URUK ARC-7') { throw "Publisher is '$($installed.Publisher)'" }
$info = (Get-Item "$app\VYRON.exe").VersionInfo
Write-Host "::notice::installed $($info.ProductName) $($info.FileVersion) by $($info.CompanyName)"
& "$PSScriptRoot\check-windows.ps1" "$app\VYRON.exe"

$p = Start-Process "$app\unins000.exe" -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART' -Wait -PassThru
if ($p.ExitCode -ne 0) { throw "Uninstall exited with $($p.ExitCode)" }
# The uninstaller finishes from a copy of itself.
foreach ($i in 1..40) { if (-not (Test-Path $entry) -and -not (Test-Path $app)) { break }; Start-Sleep -Milliseconds 500 }
foreach ($f in "$app\VYRON.exe", $menu, $desktop, $entry) {
    if (Test-Path -LiteralPath $f) { throw "Left after uninstall: $f" }
}
Write-Host '::notice::installer: install, start and uninstall passed'
