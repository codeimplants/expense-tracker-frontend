# Shared by the Android build scripts:
#   . (Join-Path $PSScriptRoot "lib\build.ps1")
# Keep these files plain ASCII: Windows PowerShell 5.1 misreads anything else.

$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$logFile = Join-Path $root "build-times.log"

function Stop-Script([string]$Message) {
    Write-Host "ERROR: $Message" -ForegroundColor Red
    exit 1
}

# Gets the newest code first. Does nothing until the project is in git and has a remote.
function Update-Code([switch]$Skip) {
    if ($Skip) { Write-Host "Skipping git pull - building what is on disk." -ForegroundColor Yellow; return }
    $ErrorActionPreference = "Continue"
    $upstream = & cmd /c "git -C `"$root`" rev-parse --abbrev-ref @{u} 2>nul"
    if ($LASTEXITCODE -ne 0 -or -not $upstream) { Write-Host "No git remote here - building what is on disk." -ForegroundColor Yellow; return }
    & git -C $root pull --ff-only
    if ($LASTEXITCODE -ne 0) { Stop-Script "git pull failed. Commit or stash your changes, or use -SkipPull." }
}

# This computer's address on the Wi-Fi, for a phone on the same network.
function Get-LanAddress {
    $route = Get-NetRoute -DestinationPrefix "0.0.0.0/0" -ErrorAction SilentlyContinue | Sort-Object { $_.RouteMetric + $_.InterfaceMetric } | Select-Object -First 1
    if (-not $route) { return $null }
    (Get-NetIPAddress -InterfaceIndex $route.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue | Select-Object -First 1).IPAddress
}

function Get-EnvironmentUrl([string]$AppEnv) {
    & node (Join-Path $PSScriptRoot "app-env.cjs") $AppEnv
    if ($LASTEXITCODE -ne 0) { Stop-Script "The address in src\config\environments could not be read." }
}

# Sets what Babel and Gradle read, and returns the address the app will use.
# dev uses the API on this computer when -Local or -ApiUrl is given, or while the dev server has no address yet.
function Set-AppEnv([string]$AppEnv, [string]$ApiUrl, [switch]$Local) {
    if (@("dev", "prod") -notcontains $AppEnv) { Stop-Script "-AppEnv must be dev or prod (got '$AppEnv')." }
    if ($AppEnv -eq "prod" -and ($ApiUrl -or $Local)) { Stop-Script "-Local and -ApiUrl only work with dev." }
    $env:APP_ENV = $AppEnv
    $env:LOCAL_API_URL = $null
    $url = Get-EnvironmentUrl $AppEnv
    if ($AppEnv -eq "prod" -and -not $url) { Stop-Script "The prod server has no address yet. Set API_BASE_URL in src\config\environments\production.ts." }
    if ($AppEnv -eq "dev" -and ($ApiUrl -or $Local -or -not $url)) {
        $url = $ApiUrl
        if (-not $url) {
            $ip = Get-LanAddress
            if (-not $ip) { Stop-Script "This computer is not on a network. Connect to Wi-Fi, or pass -ApiUrl http://<address>:4003." }
            $url = "http://${ip}:4003"
        }
        $url = $url.TrimEnd("/")
        $env:LOCAL_API_URL = $url
    } elseif ($url -notmatch "^https://") { Stop-Script "The $AppEnv address must start with https:// (got '$url')." }
    return $url
}

# Runs Gradle and returns its exit code. Gradle writes ordinary notices to stderr, which "Stop" would treat as a failure.
function Invoke-Gradle([string[]]$Tasks, [string]$Abis) {
    $ErrorActionPreference = "Continue"
    Push-Location (Join-Path $root "android")
    try {
        & .\gradlew.bat --no-daemon "-Dkotlin.compiler.execution.strategy=in-process" @Tasks "-PreactNativeArchitectures=$Abis" | Out-Host
        return $LASTEXITCODE
    } finally { Pop-Location }
}

# A bundle in src/main/assets would replace the one Gradle makes, and ship old code without any error.
function Assert-NoStrayBundle {
    $stray = Join-Path $root "android\app\src\main\assets\index.android.bundle"
    if (Test-Path $stray) { Stop-Script "Delete $stray first. It would ship instead of your current code." }
}

# Reads the JavaScript inside the finished file: it must be this build's, with the right address in it.
function Assert-Artifact([string]$Path, [string]$ApiUrl, [string]$AppEnv) {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [System.IO.Compression.ZipFile]::OpenRead($Path)
    try {
        $entry = $zip.Entries | Where-Object { $_.FullName -like "*assets/index.android.bundle" } | Select-Object -First 1
        if (-not $entry) { Stop-Script "There is no JavaScript in $Path. Do not use it." }
        $memory = New-Object System.IO.MemoryStream
        $stream = $entry.Open()
        $stream.CopyTo($memory)
        $stream.Dispose()
    } finally { $zip.Dispose() }
    $made = [System.IO.File]::ReadAllBytes((Join-Path $root "android\app\build\generated\assets\react\release\index.android.bundle"))
    $shipped = $memory.ToArray()
    $sha = [System.Security.Cryptography.SHA256]::Create()
    if ([BitConverter]::ToString($sha.ComputeHash($made)) -ne [BitConverter]::ToString($sha.ComputeHash($shipped))) { Stop-Script "$Path holds older JavaScript than this build made. Do not use it. Build again with -Clean." }
    $text = [System.Text.Encoding]::ASCII.GetString($shipped)
    if (-not $text.Contains("app-env:$AppEnv;") -or -not $text.Contains($ApiUrl)) { Stop-Script "$Path is not a $AppEnv build using $ApiUrl. Do not use it. Build again with -Clean." }
    Write-Host "Checked: this build's code, for $AppEnv, using $ApiUrl" -ForegroundColor Green
}

function Get-AppVersion {
    $gradle = Get-Content (Join-Path $root "android\app\build.gradle") -Raw
    [pscustomobject]@{ Code = [int][regex]::Match($gradle, 'versionCode\s+(\d+)').Groups[1].Value; Name = [regex]::Match($gradle, 'versionName\s+"([^"]+)"').Groups[1].Value }
}

function Write-BuildLog([datetime]$Start, [string]$Text) {
    Add-Content $logFile ("{0} | {1} | {2} min" -f $Start.ToString("yyyy-MM-dd HH:mm:ss"), $Text, [math]::Round(((Get-Date) - $Start).TotalMinutes, 1)) -Encoding utf8
}

# Keeps the finished file in builds\, under a name that says what it is.
function Save-Build([string]$Path, [string]$Name) {
    $folder = Join-Path $root "builds"
    New-Item -ItemType Directory -Force $folder | Out-Null
    $target = Join-Path $folder $Name
    Copy-Item $Path $target -Force
    return $target
}
