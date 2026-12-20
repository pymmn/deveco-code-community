[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$BundlePath,
  [string]$RepositoryRoot = ""
)

$ErrorActionPreference = "Stop"
if (-not $RepositoryRoot) {
  $RepositoryRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..")).Path
} else {
  $RepositoryRoot = (Resolve-Path -LiteralPath $RepositoryRoot).Path
}
$bundleFull = (Resolve-Path -LiteralPath $BundlePath).Path

$expected = [ordered]@{
  "LICENSE" = "LICENSE"
  "LICENSING.md" = "LICENSING.md"
  "NOTICE" = "NOTICE"
  "THIRD_PARTY_NOTICES.md" = "THIRD_PARTY_NOTICES.md"
  "TRADEMARKS.md" = "TRADEMARKS.md"
  "third_party/deveco-code/LICENSES/MIT.txt" = "third_party/deveco-code/LICENSES/MIT.txt"
  "third_party/deveco-code/LICENSING.md" = "third_party/deveco-code/LICENSING.md"
  "third_party/deveco-code/NOTICE" = "third_party/deveco-code/NOTICE"
}

function Get-EntryHash([IO.Compression.ZipArchiveEntry]$entry) {
  $stream = $entry.Open()
  $sha = [Security.Cryptography.SHA256]::Create()
  try {
    return ([BitConverter]::ToString($sha.ComputeHash($stream))).Replace("-", "")
  } finally {
    $sha.Dispose()
    $stream.Dispose()
  }
}

function Get-EntryText([IO.Compression.ZipArchiveEntry]$entry) {
  $stream = $entry.Open()
  $reader = New-Object System.IO.StreamReader($stream, [Text.Encoding]::UTF8, $true)
  try {
    return $reader.ReadToEnd()
  } finally {
    $reader.Dispose()
    $stream.Dispose()
  }
}

function Resolve-BundleLink([string]$Directory, [string]$Target) {
  $combined = if ($Directory) { "$Directory/$Target" } else { $Target }
  $parts = New-Object System.Collections.Generic.List[string]
  foreach ($part in ($combined -split "/")) {
    if (-not $part -or $part -eq ".") {
      continue
    }
    if ($part -eq "..") {
      if ($parts.Count -eq 0) {
        throw "Link escapes the legal bundle root: $Target"
      }
      $parts.RemoveAt($parts.Count - 1)
      continue
    }
    $parts.Add($part)
  }
  return ($parts -join "/")
}

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$zip = [IO.Compression.ZipFile]::OpenRead($bundleFull)
try {
  $actualNames = @($zip.Entries | ForEach-Object { $_.FullName })
  $missing = @($expected.Keys | Where-Object { $actualNames -notcontains $_ })
  $extra = @($actualNames | Where-Object { $expected.Keys -notcontains $_ })
  if ($missing.Count -gt 0) {
    throw "Legal bundle is missing: $($missing -join ', ')"
  }
  if ($extra.Count -gt 0) {
    throw "Legal bundle contains unexpected entries: $($extra -join ', ')"
  }

  foreach ($entryPath in $expected.Keys) {
    $entry = $zip.GetEntry($entryPath)
    $sourcePath = Join-Path $RepositoryRoot $expected[$entryPath]
    if (-not (Test-Path -LiteralPath $sourcePath -PathType Leaf)) {
      throw "Missing repository legal source: $($expected[$entryPath])"
    }
    $sourceHash = (Get-FileHash -LiteralPath $sourcePath -Algorithm SHA256).Hash.ToUpperInvariant()
    $entryHash = Get-EntryHash $entry
    if ($entryHash -ne $sourceHash) {
      throw "Legal bundle entry does not match repository source: $entryPath"
    }

    if ($entryPath.EndsWith(".md", [StringComparison]::OrdinalIgnoreCase)) {
      $directory = [IO.Path]::GetDirectoryName($entryPath)
      if ($directory) {
        $directory = $directory.Replace("\", "/")
      } else {
        $directory = ""
      }
      $text = Get-EntryText $entry
      foreach ($match in [regex]::Matches($text, '!?\[[^\]]*\]\(([^)]+)\)')) {
        $target = $match.Groups[1].Value.Trim()
        if (-not $target -or $target.StartsWith("#") -or $target -match "^[a-zA-Z][a-zA-Z0-9+.-]*:") {
          continue
        }
        if ($target.StartsWith("/")) {
          throw "Absolute legal bundle link is not portable: $entryPath -> $target"
        }
        $target = $target.Split("#")[0].Trim()
        if (-not $target) {
          continue
        }
        $resolved = Resolve-BundleLink $directory $target
        $resolvedIsDirectory = $actualNames -contains $resolved
        $resolvedIsPrefix = @($actualNames | Where-Object { $_.StartsWith("$resolved/", [StringComparison]::OrdinalIgnoreCase) }).Count -gt 0
        if (-not $resolvedIsDirectory -and -not $resolvedIsPrefix) {
          throw "Broken legal bundle link: $entryPath -> $target"
        }
      }
    }
  }
} finally {
  $zip.Dispose()
}

Write-Host "Verified legal bundle: $bundleFull ($($expected.Count) files, links resolved)." -ForegroundColor Green
