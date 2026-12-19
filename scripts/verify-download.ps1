[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$Directory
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
Write-Host "Verified $checked file(s)." -ForegroundColor Green

