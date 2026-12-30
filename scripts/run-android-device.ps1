# Runs the app on a connected phone while you work: changes in the code show up on the phone straight away.
#   scripts\run-android-device.cmd                  the dev server, or this computer while dev has no address
#   scripts\run-android-device.cmd -Local           the API on this computer
#   scripts\run-android-device.cmd -ConnectAddress 192.168.0.107:38951   over Wi-Fi debugging
param([string]$AppEnv = "dev", [string]$ApiUrl, [switch]$Local, [string]$ConnectAddress)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "lib\build.ps1")
. (Join-Path $PSScriptRoot "lib\adb-device.ps1")
$port = 8084

# Through adb the phone reaches this computer as "localhost", so this needs no Wi-Fi address.
if ($AppEnv -eq "dev" -and -not $ApiUrl -and ($Local -or -not (Get-EnvironmentUrl "dev"))) { $ApiUrl = "http://localhost:4003" }
$url = Set-AppEnv $AppEnv $ApiUrl -Local:$Local
if ($AppEnv -eq "prod") { Write-Host "WARNING: this uses the REAL server and real people's data." -ForegroundColor Red }
$serial = Get-ReadyAdbDevice -ConnectAddress $ConnectAddress
Write-Host "Phone: $serial. Server: $url" -ForegroundColor Cyan

function Test-Port { [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) }
# A server that is already running may have been started for another address.
if (Test-Port) { Stop-Script "Port $port is in use, probably by an earlier run. Close that window, then run this again." }

$abi = (& $adb -s $serial shell getprop ro.product.cpu.abi).Trim()
$exit = Invoke-Gradle @("assembleDebug", "-PreactNativeDevServerPort=$port") $abi
if ($exit -ne 0) { Stop-Script "The build failed. Read the messages above." }

Start-Process powershell -WorkingDirectory $root -ArgumentList "-NoExit", "-Command", "npx react-native start --port $port"
for ($i = 0; $i -lt 60 -and -not (Test-Port); $i++) { Start-Sleep -Seconds 1 }
if (-not (Test-Port)) { Stop-Script "The code server did not start. Look at its window." }

& $adb -s $serial reverse "tcp:$port" "tcp:$port" | Out-Null
if ($env:LOCAL_API_URL) { & $adb -s $serial reverse tcp:4003 tcp:4003 | Out-Null }
& $adb -s $serial install -r (Join-Path $root "android\app\build\outputs\apk\debug\app-debug.apk")
if ($LASTEXITCODE -ne 0) { Stop-Script "The phone refused the app. An app signed with another key has to be removed first, which deletes its data." }
$id = "com.codeimplants.expensemanager" + $(if ($AppEnv -ne "prod") { ".$AppEnv" })
& $adb -s $serial shell am start -n "$id/com.codeimplants.expensemanager.MainActivity" | Out-Null
Write-Host "`nRunning on $serial ($AppEnv)." -ForegroundColor Green
exit 0
