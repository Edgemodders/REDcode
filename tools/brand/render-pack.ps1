# Draws an app pack's Nexus brand images from its brand/source.html with headless Chrome:
# the same images REDnode's packs draw with tools/brand/render.cjs and Electron, which fails
# to capture on this PC (UnknownVizError, 2026-11-30).
#
#   .\tools\brand\render-pack.ps1 packs\animation-tools\nexus\brand
#
# Writes banner.png (2560 x 640), social.png and nexus.png (1280 x 640) and icon.png
# (256 x 256) beside source.html. The fonts come from Google Fonts,
# so drawing needs the internet. Drawing nexus.png again clears the EDGEmodders header the owner
# adds by hand: add it again after.
param([Parameter(Mandatory = $true)][string]$BrandDir)

$ErrorActionPreference = 'Stop'

$dir = (Resolve-Path $BrandDir).Path
$src = Join-Path $dir 'source.html'
if (-not (Test-Path $src)) { throw "No source.html in $dir" }

$chrome = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $chrome) { throw 'Chrome or Edge not found.' }

$url = 'file:///' + ($src -replace '\\', '/')
$profileDir = Join-Path $env:TEMP 'edgemodders-pack-brand-chrome'

function Render($kind, $width, $height) {
    $target = Join-Path $dir "$kind.png"
    if (Test-Path $target) { Remove-Item $target }
    # Chrome logs harmless errors to stderr. Windows PowerShell 5.1 would treat them as fatal under 'Stop'.
    $ErrorActionPreference = 'Continue'
    # The virtual time budget gives the web fonts time to load before the screenshot.
    $chromeArgs = @('--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', "--user-data-dir=$profileDir",
        "--window-size=$width,$height", '--force-device-scale-factor=1', '--virtual-time-budget=8000',
        "--screenshot=$target", "$url`?kind=$kind")
    & $chrome @chromeArgs 2>$null | Out-Null
    $ErrorActionPreference = 'Stop'
    if (-not (Test-Path $target)) { throw "Render failed: $kind.png" }
    Write-Output "Rendered $target"
}

Render 'banner' 2560 640
Render 'social' 1280 640
Render 'nexus' 1280 640
Render 'icon' 256 256
