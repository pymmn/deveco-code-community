[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$Directory,
  [switch]$RequireLegalBundle
)

$ErrorActionPreference = "Stop"
$root = (Resolve-Path -LiteralPath $Directory).Path
$sumsPath = Join-Path $root "SHA256SUMS.txt"
if (-not (Test-Path -LiteralPath $sumsPath)) {
  throw "SHA256SUMS.txt not found in $root"
}

$failed = @()
$checked = 0
foreach ($line in Get-Content -LiteralPath $sumsPath) {
  if ($line -notmatch "^([A-Fa-f0-9]{64})\s{2}(.+)$") {
    continue
  }
  $expected = $matches[1].ToUpperInvariant()
  $name = $matches[2].Trim()
  $file = Join-Path $root $name
  if (-not (Test-Path -LiteralPath $file)) {
    Write-Warning "Missing file: $name"
    $failed += $name
    continue
  }
  $actual = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToUpperInvariant()
  if ($actual -ne $expected) {
    Write-Warning "Hash mismatch: $name"
    $failed += $name
  } else {
    Write-Host "OK  $name"
  }
  $checked++
}

if ($failed.Count -gt 0) {
  throw "Verification failed for: $($failed -join ', ')"
}
if ($checked -eq 0) {
  throw "No checksum entries were found."
}

$legalBundles = @(
  Get-ChildItem -LiteralPath $root -File -Filter "*-legal.zip" |
    Where-Object {
      $_.Name -match "^(?:deveco-code-workbench|tessera-workbench|deveco-code-community)-"
    }
)
if ($legalBundles.Count -gt 1) {
  throw "Expected at most one legal bundle in $root"
}
if ($legalBundles.Count -eq 1) {
  & (Join-Path $PSScriptRoot "verify-legal-bundle.ps1") `
    -BundlePath $legalBundles[0].FullName `
    -RepositoryRoot (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..")).Path
} elseif ($RequireLegalBundle) {
  throw "Legal bundle not found in $root"
} else {
  Write-Warning "No legal bundle was found; skipping bundle-level validation."
}

Write-Host "Verified $checked file(s)." -ForegroundColor Green

