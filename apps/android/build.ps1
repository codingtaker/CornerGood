<#
Builds CornerGood for Android (a Trusted Web Activity, ADR-092): the Android
project is generated from twa-manifest.json by Bubblewrap, compiled, then
signed with the upload key. See deploy/README.md, "Android".

  .\build.ps1                            builds and signs build\cornergood.aab
  .\build.ps1 -SkipSigning               builds only, to check that it compiles
  .\build.ps1 -Keystore E:\key.keystore  a key kept somewhere else

Android Studio provides Java and the Android SDK. The key and its password
stay out of the repository: jarsigner asks for the password itself.
#>
param(
  [string]$Keystore = "$HOME\cornergood-android\upload.keystore",
  [string]$Alias = 'cornergood',
  [switch]$SkipSigning
)
$ErrorActionPreference = 'Stop'

$bubblewrap = '@bubblewrap/cli@1.28.1'
$jdk = "$env:ProgramFiles\Android\Android Studio\jbr"
$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { "$env:LOCALAPPDATA\Android\Sdk" }
$build = Join-Path $PSScriptRoot 'build'
$project = Join-Path $build 'project'
$aab = Join-Path $build 'cornergood.aab'

foreach ($needed in "$jdk\bin\java.exe", $sdk) {
  if (-not (Test-Path $needed)) { throw "Not found: $needed. Install Android Studio and open it once." }
}
# Checked first: compiling takes several minutes.
if (-not $SkipSigning -and -not (Test-Path $Keystore)) {
  throw "No signing key at $Keystore. Create it first (deploy/README.md, Android), or add -SkipSigning."
}

$env:JAVA_HOME = $jdk
$env:ANDROID_HOME = $sdk
New-Item -ItemType Directory -Force $project | Out-Null
if (Test-Path $aab) { Remove-Item $aab }

Write-Host '== Android project'
# Bubblewrap would otherwise download its own Java and SDK. Written without a
# byte order mark, which it could not read.
$config = Join-Path $build 'bubblewrap.json'
$json = @{ jdkPath = $jdk; androidSdkPath = $sdk } | ConvertTo-Json
[IO.File]::WriteAllText($config, $json)
npx --yes $bubblewrap update --skipVersionUpgrade --config $config `
  --manifest (Join-Path $PSScriptRoot 'twa-manifest.json') --directory $project
if ($LASTEXITCODE) { throw 'Bubblewrap failed.' }

Write-Host '== Compilation'
& "$project\gradlew.bat" --project-dir $project --no-daemon bundleRelease
if ($LASTEXITCODE) { throw 'Gradle failed.' }
$unsigned = "$project\app\build\outputs\bundle\release\app-release.aab"

if ($SkipSigning) {
  Write-Host "Not signed, Google Play would refuse it: $unsigned"
  exit 0
}

Write-Host '== Signature'
& "$jdk\bin\jarsigner.exe" -keystore $Keystore -sigalg SHA256withRSA -digestalg SHA-256 `
  -signedjar $aab $unsigned $Alias
if ($LASTEXITCODE) { throw 'Signing failed: wrong password or alias?' }
Write-Host "Ready for Google Play: $aab"
