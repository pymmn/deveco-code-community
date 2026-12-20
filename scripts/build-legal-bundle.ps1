[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$OutputPath
)

$ErrorActionPreference = "Stop"
$repositoryRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..")).Path
$outputFull = if ([IO.Path]::IsPathRooted($OutputPath)) {
  [IO.Path]::GetFullPath($OutputPath)
} else {
  [IO.Path]::GetFullPath((Join-Path (Get-Location) $OutputPath))
}
$outputDirectory = [IO.Path]::GetDirectoryName($outputFull)
if (-not $outputDirectory) {
  throw "Invalid output path: $OutputPath"
}
if (-not (Test-Path -LiteralPath $outputDirectory)) {
  New-Item -ItemType Directory -Path $outputDirectory -Force | Out-Null
}
if (Test-Path -LiteralPath $outputFull) {
  throw "Refusing to overwrite an existing legal bundle: $outputFull"
}

$sources = [ordered]@{
  "LICENSE" = "LICENSE"
  "LICENSING.md" = "LICENSING.md"
  "NOTICE" = "NOTICE"
  "THIRD_PARTY_NOTICES.md" = "THIRD_PARTY_NOTICES.md"
  "TRADEMARKS.md" = "TRADEMARKS.md"
  "third_party/deveco-code/LICENSES/MIT.txt" = "third_party/deveco-code/LICENSES/MIT.txt"
  "third_party/deveco-code/LICENSING.md" = "third_party/deveco-code/LICENSING.md"
  "third_party/deveco-code/NOTICE" = "third_party/deveco-code/NOTICE"
}

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$completed = $false
$zip = [IO.Compression.ZipFile]::Open($outputFull, [IO.Compression.ZipArchiveMode]::Create)
try {
  foreach ($entryPath in $sources.Keys) {
    $sourcePath = Join-Path $repositoryRoot $sources[$entryPath]
    if (-not (Test-Path -LiteralPath $sourcePath -PathType Leaf)) {
      throw "Missing legal source file: $($sources[$entryPath])"
    }

    $entry = $zip.CreateEntry($entryPath, [IO.Compression.CompressionLevel]::Optimal)
    $entry.LastWriteTime = [DateTimeOffset]::Parse("2000-01-01T00:00:00+00:00")
    $input = [IO.File]::OpenRead($sourcePath)
    try {
      $output = $entry.Open()
      try {
        $input.CopyTo($output)
      } finally {
        $output.Dispose()
      }
    } finally {
      $input.Dispose()
    }
  }
  $completed = $true
} finally {
  $zip.Dispose()
  if (-not $completed -and (Test-Path -LiteralPath $outputFull)) {
    Remove-Item -LiteralPath $outputFull -Force
  }
}

& (Join-Path $PSScriptRoot "verify-legal-bundle.ps1") `
  -BundlePath $outputFull `
  -RepositoryRoot $repositoryRoot

Write-Host "Created legal bundle: $outputFull" -ForegroundColor Green
