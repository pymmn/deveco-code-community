[CmdletBinding()]
param(
  [string]$RuntimeUrl = "",
  [string]$UpstreamRef = "",
  [switch]$SkipInstall,
  [switch]$SkipUiBuild,
  [switch]$Force
)

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

function Write-Step([string]$Message) {
  Write-Host "==> $Message" -ForegroundColor Cyan
}

function Invoke-Checked([string]$Label, [scriptblock]$Command) {
  & $Command
  if ($LASTEXITCODE -ne 0) {
    throw "$Label failed with exit code $LASTEXITCODE."
  }
}

function Assert-UnderPath([string]$Path, [string]$Parent) {
  $resolvedParent = [System.IO.Path]::GetFullPath($Parent).TrimEnd(
    [System.IO.Path]::DirectorySeparatorChar,
    [System.IO.Path]::AltDirectorySeparatorChar
  )
  $resolvedPath = [System.IO.Path]::GetFullPath($Path)
  $prefix = $resolvedParent + [System.IO.Path]::DirectorySeparatorChar
  if (-not $resolvedPath.StartsWith($prefix, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Refusing unsafe path operation outside $resolvedParent`: $resolvedPath"
  }
}

$root = Split-Path -Parent $PSScriptRoot
$appDir = Join-Path $root "app"
$upstreamDir = Join-Path $root "upstream"
$runtimeRoot = Join-Path $appDir "vendor"
$runtimeDir = Join-Path $runtimeRoot "runtime"
$runtimeExe = Join-Path $runtimeDir "bin\deveco.exe"

$upstreamLock = Get-Content -Raw -LiteralPath (Join-Path $root "upstream.lock.json") |
  ConvertFrom-Json
$runtimeLockPath = Join-Path $root "runtime.lock.json"
if (-not (Test-Path -LiteralPath $runtimeLockPath)) {
  throw "runtime.lock.json is missing. A source build requires the verified runtime manifest."
}
$runtimeLock = Get-Content -Raw -LiteralPath $runtimeLockPath | ConvertFrom-Json

if (-not $UpstreamRef) {
  $UpstreamRef = [string]$upstreamLock.commit
}
if (-not $RuntimeUrl) {
  $RuntimeUrl = [string]$runtimeLock.releaseUrl
}

foreach ($command in @("node", "npm", "git")) {
  if (-not (Get-Command $command -ErrorAction SilentlyContinue)) {
    throw "Missing required command: $command"
  }
}

$nodeVersion = (& node --version).Trim()
$nodeMajor = [int]($nodeVersion.TrimStart("v").Split(".")[0])
if ($nodeMajor -lt 22) {
  throw "Node.js 22 or newer is required; found $nodeVersion."
}

Write-Step "Preparing upstream checkout"
if (-not (Test-Path -LiteralPath (Join-Path $upstreamDir ".git"))) {
  if (Test-Path -LiteralPath $upstreamDir) {
    throw "upstream exists but is not a Git checkout: $upstreamDir"
  }
  Invoke-Checked "git clone" {
    & git clone --branch $upstreamLock.branch $upstreamLock.repository $upstreamDir
  }
}

$dirty = & git -C $upstreamDir status --porcelain
if ($LASTEXITCODE -ne 0) {
  throw "Unable to inspect the upstream checkout."
}
if ($dirty) {
  throw "The upstream checkout has local changes. Clean it before bootstrapping."
}

$head = (& git -C $upstreamDir rev-parse HEAD).Trim()
if ($head -ne $UpstreamRef) {
  Invoke-Checked "git fetch" {
    & git -C $upstreamDir fetch --prune origin
  }
  Invoke-Checked "git checkout $UpstreamRef" {
    & git -C $upstreamDir checkout --detach $UpstreamRef
  }
}

Write-Step "Installing the verified runtime"
$requiredRuntimeFiles = @(
  "bin\deveco.exe",
  "LICENSE",
  "LICENSING.md",
  "NOTICE",
  "LICENSES\MIT.txt"
)
$runtimeComplete = $true
foreach ($relative in $requiredRuntimeFiles) {
  if (-not (Test-Path -LiteralPath (Join-Path $runtimeDir $relative))) {
    $runtimeComplete = $false
    break
  }
}

if ($runtimeComplete -and -not $Force) {
  Write-Host "Runtime already present and complete; skipping download."
} else {
  if ((Test-Path -LiteralPath $runtimeDir) -and -not $Force) {
    throw "Runtime directory is incomplete. Re-run with -Force to replace it."
  }
  if (-not $RuntimeUrl) {
    throw "No runtime release URL is configured in runtime.lock.json."
  }

  $tempRoot = Join-Path ([System.IO.Path]::GetTempPath()) (
    "deveco-bootstrap-" + [System.Guid]::NewGuid().ToString("N")
  )
  $zipPath = Join-Path $tempRoot "runtime.zip"
  $extractDir = Join-Path $tempRoot "extract"

  try {
    New-Item -ItemType Directory -Path $tempRoot -Force | Out-Null
    Write-Step "Downloading runtime archive"
    Invoke-WebRequest -Uri $RuntimeUrl -OutFile $zipPath -UseBasicParsing

    $expected = ([string]$runtimeLock.archiveSha256).ToUpperInvariant()
    $actual = (Get-FileHash -LiteralPath $zipPath -Algorithm SHA256).Hash.ToUpperInvariant()
    if ($expected -notmatch "^[A-F0-9]{64}$") {
      throw "runtime.lock.json does not contain a valid archiveSha256."
    }
    if ($actual -ne $expected) {
      throw "Runtime archive hash mismatch. Expected $expected; got $actual."
    }

    Expand-Archive -LiteralPath $zipPath -DestinationPath $extractDir -Force
    $payloadRoot = $extractDir
    if (-not (Test-Path -LiteralPath (Join-Path $payloadRoot "bin\deveco.exe"))) {
      $candidates = Get-ChildItem -LiteralPath $extractDir -Directory |
        Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName "bin\deveco.exe") }
      if ($candidates.Count -ne 1) {
        throw "The runtime archive does not contain a single bin\deveco.exe payload root."
      }
      $payloadRoot = $candidates[0].FullName
    }

    foreach ($relative in $requiredRuntimeFiles) {
      if (-not (Test-Path -LiteralPath (Join-Path $payloadRoot $relative))) {
        throw "Runtime archive is missing required file: $relative"
      }
    }

    New-Item -ItemType Directory -Path $runtimeRoot -Force | Out-Null
    if (Test-Path -LiteralPath $runtimeDir) {
      Assert-UnderPath -Path $runtimeDir -Parent $runtimeRoot
      Remove-Item -LiteralPath $runtimeDir -Recurse -Force
    }
    Move-Item -LiteralPath $payloadRoot -Destination $runtimeDir
  } finally {
    if (Test-Path -LiteralPath $tempRoot) {
      Assert-UnderPath -Path $tempRoot -Parent ([System.IO.Path]::GetTempPath())
      Remove-Item -LiteralPath $tempRoot -Recurse -Force -ErrorAction SilentlyContinue
    }
  }
}

if (-not (Test-Path -LiteralPath $runtimeExe)) {
  throw "Runtime executable is missing after bootstrap: $runtimeExe"
}

if (-not $SkipInstall) {
  Write-Step "Installing Electron wrapper dependencies"
  Push-Location $appDir
  try {
    Invoke-Checked "npm ci" { & npm ci }
  } finally {
    Pop-Location
  }
}

if (-not $SkipUiBuild) {
  if (-not (Get-Command bun -ErrorAction SilentlyContinue)) {
    throw "Bun is required to build the upstream UI. Install Bun 1.4.2+ or use -SkipUiBuild with an existing app\ui build."
  }
  Write-Step "Installing upstream workspace dependencies"
  Push-Location $upstreamDir
  try {
    Invoke-Checked "bun install" { & bun install --frozen-lockfile }
  } finally {
    Pop-Location
  }

  Write-Step "Building the official UI with desktop patches"
  $syncScript = Join-Path $appDir "scripts\sync-upstream.ps1"
  $shell = Get-Command pwsh -ErrorAction SilentlyContinue
  if ($shell) {
    Invoke-Checked "sync-upstream.ps1" {
      & $shell.Source -NoProfile -File $syncScript
    }
  } else {
    Invoke-Checked "sync-upstream.ps1" {
      & powershell -NoProfile -ExecutionPolicy Bypass -File $syncScript
    }
  }
}

Write-Host ""
Write-Host "Bootstrap complete." -ForegroundColor Green
Write-Host "Start the desktop app:  cd app; npm start"
Write-Host "Start WebUI mode:      cd app; npm run webui"

