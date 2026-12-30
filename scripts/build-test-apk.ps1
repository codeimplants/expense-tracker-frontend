# Builds an APK to install on a phone and test.
#   scripts\build-test-apk.cmd                      asks which server
#   scripts\build-test-apk.cmd -AppEnv dev          the dev server, or this computer while dev has no address
#   scripts\build-test-apk.cmd -AppEnv dev -Local   the API on this computer, over Wi-Fi
#   scripts\build-test-apk.cmd -AppEnv prod         the real server
#
# -ApiUrl http://...  another address for dev
# -Abi x86_64         for a virtual phone on this computer (real phones are arm64-v8a)
# -Install            also installs it on the connected phone
# -Clean              builds everything again
# -SkipPull           does not run git pull first
param([string]$AppEnv, [string]$ApiUrl, [switch]$Local, [ValidateSet("arm64-v8a", "armeabi-v7a", "x86_64")][string]$Abi = "arm64-v8a", [switch]$Install, [switch]$Clean, [switch]$SkipPull)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "lib\build.ps1")
. (Join-Path $PSScriptRoot "lib\adb-device.ps1")

if (-not $AppEnv) {
    if ([Console]::IsInputRedirected) { Stop-Script "Pass -AppEnv dev or prod." }
    $dev = Get-EnvironmentUrl "dev"
    $prod = Get-EnvironmentUrl "prod"
    Write-Host "Which server should this APK use?" -ForegroundColor Yellow
    Write-Host "  1) dev  - $(if ($dev -and -not $Local -and -not $ApiUrl) { $dev } else { 'the API running on this computer' })"
    Write-Host "  2) prod - $(if ($prod) { "$prod (REAL people's data)" } else { 'no address in src/config yet' })"
    $AppEnv = switch (Read-Host "Enter 1 or 2 (default: 1)") { "2" { "prod" } "prod" { "prod" } default { "dev" } }
}
$url = Set-AppEnv $AppEnv $ApiUrl -Local:$Local
if ($AppEnv -eq "prod") { Write-Host "WARNING: this APK uses the REAL server and real people's data." -ForegroundColor Red }
Update-Code -Skip:$SkipPull
Assert-NoStrayBundle

Write-Host "Building the $AppEnv APK for $Abi, using $url ..." -ForegroundColor Cyan
$start = Get-Date
$tasks = @(if ($Clean) { "clean" }) + "assembleRelease"
$exit = Invoke-Gradle $tasks $Abi
if ($exit -ne 0) { Write-BuildLog $start "APK | $AppEnv | $Abi | FAILED"; Stop-Script "The build failed. Read the messages above." }

$apk = Join-Path $root "android\app\build\outputs\apk\release\app-release.apk"
Assert-Artifact $apk $url $AppEnv
$v = Get-AppVersion
$file = Save-Build $apk "expense-$AppEnv-$($v.Name)-$($v.Code)-$Abi.apk"
$size = [math]::Round((Get-Item $file).Length / 1MB, 1)
Write-BuildLog $start "APK | $AppEnv | $Abi | OK | $size MB"
Write-Host "`nDone ($size MB): $file" -ForegroundColor Green
if ($env:LOCAL_API_URL) { Write-Host "This APK uses the API on this computer. The phone must be on the same Wi-Fi, and the API must be running (npm run dev in expense-backend). If this computer's address changes, build again." -ForegroundColor Yellow }

if ($Install) {
    $serial = Get-ReadyAdbDevice
    & $adb -s $serial install -r $file
    if ($LASTEXITCODE -ne 0) { Stop-Script "The phone refused the APK. An app signed with another key has to be removed first, which deletes its data." }
    Write-Host "Installed on $serial." -ForegroundColor Green
}
exit 0
