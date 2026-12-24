<#
Signs files with SHA-256 and an RFC 3161 timestamp. One way of naming the key:
  -PfxFile cert.pfx            password in the VYRON_PFX_PASSWORD environment variable
  -Thumbprint <sha1>           certificate in the Windows store (hardware token, HSM, test cert)
  -DlibPath <Azure.CodeSigning.Dlib.dll> -MetadataFile metadata.json     Azure Trusted Signing
Only a certificate from a trusted authority affects SmartScreen; a test
certificate is for checking this pipeline on your own machine.
#>
param(
    [Parameter(Mandatory)][string[]]$Path,
    [string]$PfxFile,
    [string]$Thumbprint,
    [string]$DlibPath,
    [string]$MetadataFile,
    [string]$TimestampUrl = 'http://timestamp.digicert.com',
    # For test certificates, which Windows does not trust.
    [switch]$AllowUntrusted
)
$ErrorActionPreference = 'Stop'

function Find-SignTool {
    $found = Get-Command signtool.exe -ErrorAction SilentlyContinue
    if ($found) { return $found.Source }
    $kits = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin'
    $tool = Get-ChildItem $kits -Recurse -Filter signtool.exe -ErrorAction SilentlyContinue |
        Where-Object { $_.FullName -match '\\x64\\' } | Sort-Object FullName -Descending | Select-Object -First 1
    if (-not $tool) { throw 'signtool.exe not found. Install the Windows SDK.' }
    return $tool.FullName
}

$signtool = Find-SignTool
$key = if ($DlibPath -and $MetadataFile) {
    @('/dlib', $DlibPath, '/dmdf', $MetadataFile)
} elseif ($PfxFile) {
    if (-not $env:VYRON_PFX_PASSWORD) { throw 'Set VYRON_PFX_PASSWORD.' }
    @('/f', $PfxFile, '/p', $env:VYRON_PFX_PASSWORD)
} elseif ($Thumbprint) {
    @('/sha1', $Thumbprint)
} else {
    throw 'Name a key: -PfxFile, -Thumbprint, or -DlibPath with -MetadataFile.'
}

foreach ($file in $Path) {
    & $signtool sign /fd SHA256 /td SHA256 /tr $TimestampUrl /d VYRON @key $file
    if ($LASTEXITCODE -ne 0) { throw "Signing failed: $file" }
    if ($AllowUntrusted) {
        $status = (Get-AuthenticodeSignature $file).Status
        if ($status -eq 'NotSigned' -or $status -eq 'HashMismatch') { throw "Bad signature ($status): $file" }
        Write-Host "$file signed; Windows reports: $status"
    } else {
        & $signtool verify /pa /tw $file
        if ($LASTEXITCODE -ne 0) { throw "Verification failed: $file" }
    }
}
