<#
Creates a self-signed code signing certificate in your own certificate store,
to try the signing pipeline locally. It is not trusted by anyone, and must never
be used for a release. Remove it afterwards with:
  Remove-Item Cert:\CurrentUser\My\<thumbprint>
#>
$ErrorActionPreference = 'Stop'
$cert = New-SelfSignedCertificate -Type CodeSigningCert -Subject 'CN=VYRON local test (not for release)' `
    -CertStoreLocation Cert:\CurrentUser\My -KeyExportPolicy NonExportable -HashAlgorithm SHA256 `
    -NotAfter (Get-Date).AddDays(30)
Write-Host "Thumbprint: $($cert.Thumbprint)"
Write-Host ".\scripts\build-installer.ps1 -Thumbprint $($cert.Thumbprint) -AllowUntrusted"
return $cert.Thumbprint
