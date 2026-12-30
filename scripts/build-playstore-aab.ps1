# Builds the signed AAB for Google Play. It always uses the prod server.
#   scripts\build-playstore-aab.cmd
#
# -BumpVersion yes|no  raises versionCode and versionName first. Google Play refuses a versionCode it has seen before.
# -Clean               builds everything again. Best for a real upload.
# -SkipPull            does not run git pull first
param([ValidateSet("", "yes", "no")][string]$BumpVersion = "", [switch]$Clean, [switch]$SkipPull)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "lib\build.ps1")

# Checked before the version is raised, so a build that cannot work changes nothing.
$url = Set-AppEnv "prod"
$shared = Join-Path $(if ($env:GRADLE_USER_HOME) { $env:GRADLE_USER_HOME } else { Join-Path $HOME ".gradle" }) "gradle.properties"
if (-not (Test-Path $shared) -or -not (Select-String -Path $shared -Pattern '^\s*EXPENSE_UPLOAD_STORE_FILE\s*=' -Quiet)) { Stop-Script "The upload key is not set up. See 'Upload key' in README.md." }
if (-not $BumpVersion) {
    if ([Console]::IsInputRedirected) { Stop-Script "Pass -BumpVersion yes or no." }
    $BumpVersion = if ((Read-Host "Raise the version first? y/n (default: y)") -eq "n") { "no" } else { "yes" }
}
Update-Code -Skip:$SkipPull
Assert-NoStrayBundle

if ($BumpVersion -eq "yes") {
    $old = Get-AppVersion
    $parts = $old.Name -split '\.'
    if ($parts[-1] -notmatch '^\d+$') { Stop-Script "versionName '$($old.Name)' does not end in a number. Raise it by hand." }
    $parts[-1] = "$([int]$parts[-1] + 1)"
    $name = $parts -join '.'
    $path = Join-Path $root "android\app\build.gradle"
    $text = [System.IO.File]::ReadAllText($path) -replace 'versionCode\s+\d+', "versionCode $($old.Code + 1)" -replace 'versionName\s+"[^"]+"', "versionName `"$name`""
    [System.IO.File]::WriteAllText($path, $text, (New-Object System.Text.UTF8Encoding($false))) # Gradle cannot read a file with a BOM
    Write-Host "Version $($old.Name) ($($old.Code)) -> $name ($($old.Code + 1)). Remember to commit build.gradle." -ForegroundColor Cyan
}

Write-Host "Building the Google Play AAB, using $url ..." -ForegroundColor Cyan
$start = Get-Date
$tasks = @(if ($Clean) { "clean" }) + "bundleRelease"
$exit = Invoke-Gradle $tasks "armeabi-v7a,arm64-v8a"
if ($exit -ne 0) { Write-BuildLog $start "AAB | prod | FAILED"; Stop-Script "The build failed. Read the messages above." }

$aab = Join-Path $root "android\app\build\outputs\bundle\release\app-release.aab"
Assert-Artifact $aab $url "prod"
$v = Get-AppVersion
$file = Save-Build $aab "expense-prod-$($v.Name)-$($v.Code).aab"
# Turns the positions in a crash report back into file names and lines.
$map = Get-ChildItem (Join-Path $root "android\app\build\generated\sourcemaps") -Recurse -Filter "*.map" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if ($map) { Save-Build $map.FullName "expense-prod-$($v.Name)-$($v.Code).map" | Out-Null }
$size = [math]::Round((Get-Item $file).Length / 1MB, 1)
Write-BuildLog $start "AAB | prod | OK | $size MB"
Write-Host "`nDone ($size MB): $file`nUpload this file in the Google Play Console." -ForegroundColor Green
exit 0
