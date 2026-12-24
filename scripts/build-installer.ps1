<#
Builds dist\VYRON-Setup-<version>.exe and dist\SHA256SUMS.txt. With a key (see
sign.ps1) the program, the installer and the uninstaller are signed.
#>
param(
    [string]$PfxFile,
    [string]$Thumbprint,
    [string]$DlibPath,
    [string]$MetadataFile,
    [switch]$AllowUntrusted,
    [switch]$SkipBuild
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
Set-Location $root
$version = (Select-String -Path Cargo.toml -Pattern '^version = "([0-9.]+)"').Matches[0].Groups[1].Value

if (-not $SkipBuild) {
    # Static C runtime: nothing else has to be installed on the user's PC.
    $env:RUSTFLAGS = '-C target-feature=+crt-static'
    cargo build --release --locked
    if ($LASTEXITCODE -ne 0) { throw 'cargo build failed' }
}
$exe = Join-Path $root 'target\release\vyron.exe'
$info = (Get-Item $exe).VersionInfo
if ($info.CompanyName -ne 'URUK ARC-7' -or $info.ProductName -ne 'VYRON' -or $info.FileVersion -ne $version) {
    throw "The program has no valid version information (is windres on the PATH?): $($info | Out-String)"
}

$sign = @{}
foreach ($name in 'PfxFile', 'Thumbprint', 'DlibPath', 'MetadataFile') {
    $value = Get-Variable $name -ValueOnly
    if ($value) { $sign[$name] = if ($name -eq 'Thumbprint') { $value } else { (Resolve-Path $value).Path } }
}

$iscc = @(
    (Get-Command iscc.exe -ErrorAction SilentlyContinue).Source
    "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe"
    "$env:ProgramFiles\Inno Setup 7\ISCC.exe"
    "$env:ProgramFiles\Inno Setup 6\ISCC.exe"
    "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe"
) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $iscc) { throw 'Inno Setup not found: https://jrsoftware.org/isdl.php' }

$arguments = @("/DVersion=$version")
if ($sign.Count) {
    if ($AllowUntrusted) { $sign['AllowUntrusted'] = $true }
    & "$PSScriptRoot\sign.ps1" -Path $exe @sign
    $options = ($sign.GetEnumerator() | ForEach-Object {
        if ($_.Value -is [bool]) { "-$($_.Key)" } else { "-$($_.Key) `$q$($_.Value)`$q" }
    }) -join ' '
    # $q and $f are placeholders Inno Setup replaces with a quote and the file.
    $command = "powershell -NoProfile -ExecutionPolicy Bypass -File `$q$PSScriptRoot\sign.ps1`$q $options -Path `$f"
    $arguments += '/DSign', "/Svyron=$command"
}
New-Item -ItemType Directory -Force dist | Out-Null
& $iscc @arguments packaging\vyron.iss
if ($LASTEXITCODE -ne 0) { throw 'Inno Setup failed' }

$setup = "dist\VYRON-Setup-$version.exe"
$hash = (Get-FileHash $setup -Algorithm SHA256).Hash.ToLower()
"$hash  VYRON-Setup-$version.exe" | Set-Content -Encoding ascii dist\SHA256SUMS.txt
Get-Content dist\SHA256SUMS.txt
