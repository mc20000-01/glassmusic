# Install or update glassmusic on Windows from the latest GitHub release.
#
# Usage (PowerShell):
#   irm https://raw.githubusercontent.com/mc20000-01/glassmusic/main/scripts/install-windows.ps1 | iex
#   .\scripts\install-windows.ps1 [-Version VERSION] [-InstallDir PATH] [-Force]
#
# Downloads the Tauri NSIS setup, verifies its SHA-256 against SHA256SUMS, then
# runs it silently. Re-run the script to update; it skips when already current.
[CmdletBinding()]
param(
    [string]$Version = $env:GLASSMUSIC_VERSION,
    [string]$InstallDir = $env:GLASSMUSIC_INSTALL_DIR,
    [switch]$Force
)

$ErrorActionPreference = 'Stop'
$Repo = if ($env:GLASSMUSIC_REPO) { $env:GLASSMUSIC_REPO } else { 'mc20000-01/glassmusic' }
$ProgressPreference = 'SilentlyContinue'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}

function Get-Release {
    param([string]$ApiUrl)
    $headers = @{
        'User-Agent' = 'glassmusic-installer'
        'Accept'     = 'application/vnd.github+json'
    }
    Invoke-RestMethod -Uri $ApiUrl -Headers $headers
}

function Get-InstalledVersion {
    $keys = @(
        'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
        'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
        'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
    )
    try {
        $entry = Get-ItemProperty -Path $keys -ErrorAction SilentlyContinue |
            Where-Object { $_.DisplayName -match '^glassmusic(\s|$)' } |
            Select-Object -First 1
        if ($entry -and $entry.DisplayVersion) { return [string]$entry.DisplayVersion }
    } catch {}
    $candidates = @(
        (Join-Path $env:LOCALAPPDATA 'Programs\glassmusic\glassmusic.exe'),
        (Join-Path $env:LOCALAPPDATA 'glassmusic\glassmusic.exe'),
        (Join-Path $env:ProgramFiles 'glassmusic\glassmusic.exe')
    )
    foreach ($candidate in $candidates) {
        if ($candidate -and (Test-Path -LiteralPath $candidate)) {
            try {
                $v = (Get-Item -LiteralPath $candidate).VersionInfo.ProductVersion
                if ($v) { return [string]$v }
            } catch {}
        }
    }
    return $null
}

function Get-ExpectedHash {
    param([string]$SumsPath, [string]$AssetName)
    $line = Get-Content -LiteralPath $SumsPath |
        Where-Object { $_ -match ('^([0-9a-fA-F]{64})\s+' + [regex]::Escape($AssetName) + '\s*$') } |
        Select-Object -First 1
    if (-not $line) { throw "SHA256SUMS has no entry for $AssetName" }
    return (($line -split '\s+')[0]).ToLowerInvariant()
}

$api = if ($Version) {
    "https://api.github.com/repos/$Repo/releases/tags/$Version"
} else {
    "https://api.github.com/repos/$Repo/releases/latest"
}
$release = Get-Release -ApiUrl $api
$asset = $release.assets |
    Where-Object { $_.name -match '^glassmusic-tauri-windows-(.+)-setup\.exe$' } |
    Select-Object -First 1
if (-not $asset) { throw 'No glassmusic Windows setup asset found in that release.' }
$latest = [regex]::Match($asset.name, '^glassmusic-tauri-windows-(.+)-setup\.exe$').Groups[1].Value

$current = Get-InstalledVersion
if (-not $Force -and $current -and $current.Trim() -eq $latest) {
    Write-Host "glassmusic $latest is already installed."
    exit 0
}

$tmp = Join-Path ([IO.Path]::GetTempPath()) ('glassmusic-install-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp | Out-Null
try {
    $installer = Join-Path $tmp $asset.name
    Invoke-WebRequest -Uri $asset.browser_download_url -Headers @{ 'User-Agent' = 'glassmusic-installer' } -OutFile $installer -UseBasicParsing

    $sumsAsset = $release.assets | Where-Object { $_.name -eq 'SHA256SUMS' } | Select-Object -First 1
    $sumsUrl = if ($sumsAsset) {
        $sumsAsset.browser_download_url
    } elseif ($Version) {
        "https://github.com/$Repo/releases/download/$Version/SHA256SUMS"
    } else {
        "https://github.com/$Repo/releases/latest/download/SHA256SUMS"
    }
    $sumsFile = Join-Path $tmp 'SHA256SUMS'
    try {
        Invoke-WebRequest -Uri $sumsUrl -Headers @{ 'User-Agent' = 'glassmusic-installer' } -OutFile $sumsFile -UseBasicParsing
    } catch {
        throw "Could not download SHA256SUMS from $sumsUrl"
    }
    $expected = Get-ExpectedHash -SumsPath $sumsFile -AssetName $asset.name
    $actual = (Get-FileHash -LiteralPath $installer -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actual -ne $expected) {
        throw "Checksum mismatch for $($asset.name) (expected $expected, got $actual)"
    }

    $arguments = @('/S')
    if ($InstallDir) { $arguments += "/D=$InstallDir" }
    $process = Start-Process -FilePath $installer -ArgumentList $arguments -Wait -PassThru
    if ($process.ExitCode -ne 0) {
        throw "glassmusic installer exited with code $($process.ExitCode)"
    }
    Write-Host "Installed glassmusic $latest."
} finally {
    Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
}
