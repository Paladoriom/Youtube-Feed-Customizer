$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$manifestPath = Join-Path $root "manifest.json"
$manifest = Get-Content $manifestPath -Raw | ConvertFrom-Json
$version = $manifest.version
$releaseDir = Join-Path $root "releases"
$stagingDir = Join-Path $releaseDir "youtube-feed-customiser-$version"
$zipPath = Join-Path $releaseDir "youtube-feed-customiser-v$version.zip"

$runtimeFiles = @(
  "manifest.json",
  "content.js",
  "popup.html",
  "popup.css",
  "popup.js"
)

$runtimeDirs = @(
  "icons"
)

if (Test-Path $stagingDir) {
  Remove-Item -LiteralPath $stagingDir -Recurse -Force
}

if (Test-Path $zipPath) {
  Remove-Item -LiteralPath $zipPath -Force
}

New-Item -ItemType Directory -Path $stagingDir | Out-Null

foreach ($file in $runtimeFiles) {
  Copy-Item -LiteralPath (Join-Path $root $file) -Destination (Join-Path $stagingDir $file)
}

foreach ($dir in $runtimeDirs) {
  Copy-Item -LiteralPath (Join-Path $root $dir) -Destination (Join-Path $stagingDir $dir) -Recurse
}

Compress-Archive -Path (Join-Path $stagingDir "*") -DestinationPath $zipPath -Force

Write-Output "Created $zipPath"
