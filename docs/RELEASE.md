# Release process

## Principles

- Source and large binaries are separate.
- Every release is reproducible from a recorded upstream commit and runtime
  hash.
- Upstream updates are followed; the release lock is not a permanent freeze.
- Binaries are never described as signed unless a verified signature exists.
- Legal notices and checksums are release assets, not optional extras.
- A failed smoke test blocks the release.

## Version inputs

Before building:

1. choose the next wrapper version using [VERSIONING.md](../VERSIONING.md);
2. update `app/package.json`;
3. update `CHANGELOG.md`;
4. add `docs/releases/vX.Y.Z.md`;
5. update `docs/RELEASE-HISTORY.md`;
6. update `upstream.lock.json` with the tested upstream commit;
7. update `runtime.lock.json` with the runtime package version and archive hash.

## Clean build

From the repository root:

```powershell
git -C upstream status --short
git -C upstream fetch
git -C upstream switch develop
git -C upstream pull --ff-only
pwsh -NoProfile -File app/scripts/sync-upstream.ps1
git -C upstream status --short
```

The final command must be empty. If it is not empty, stop and inspect the
temporary patch cleanup before continuing.

## Verification

From `app/`:

```powershell
npm ci
npm test
Get-ChildItem src -Recurse -Filter *.js |
  ForEach-Object { node --check $_.FullName }
node --check extensions\app.js
npm run smoke
npm run smoke:extensions -- --visual-matrix
npm run smoke:webui
```

Required results:

- unit tests pass;
- desktop report has `ok: true`, non-zero root content, visible extension entry,
  discovery as the default extension page, and no renderer errors;
- the visual matrix has no horizontal overflow and all action controls remain
  visible;
- WebUI health is true and the page contains the expected root element;
- screenshots and reports contain no personal paths or account secrets.

Packaging:

```powershell
npx electron-builder --dir
```

Launch the unpacked executable with an absolute `--report` path and verify the
report before building the final installer:

```powershell
$exe = (Resolve-Path 'dist\win-unpacked\DevEco Code.exe').Path
$report = Join-Path (Get-Location) 'packaged-smoke.json'
$process = Start-Process -FilePath $exe `
  -ArgumentList @('--smoke', '--report', $report) -Wait -PassThru
$process.ExitCode
Get-Content -Raw $report
```

Then:

```powershell
npx electron-builder --win nsis portable
```

## Runtime archive

The runtime is not committed. Create a release archive from
`app/vendor/runtime/` that contains the runtime contents at the archive root:

```text
bin/
vendor/
LICENSE
LICENSING.md
NOTICE
LICENSES/MIT.txt
package.json
README.md
CHANGELOG.md
```

Compute its SHA-256 and update `runtime.lock.json` and the bootstrap default
release URL. The archive name should include:

- package name;
- runtime version;
- platform;
- architecture.

Example:

```text
deveco-runtime-0.0.0-develop-202612141503-win32-x64.zip
```

## Release assets

Upload:

- `DevEco.Code-X.Y.Z-x64.exe`;
- `DevEco.Code-X.Y.Z-portable.exe`;
- runtime archive;
- `deveco-code-community-X.Y.Z-legal.zip`;
- `SHA256SUMS.txt`;
- `sbom.spdx.json`.

GitHub normalizes spaces in uploaded release asset names to dots. Use the
published `DevEco.Code-...` names in links, checksums, and verification
instructions; the local build output may retain `DevEco Code-...`.

The legal bundle contains:

- `LICENSE`;
- `NOTICE`;
- `LICENSING.md`;
- `THIRD_PARTY_NOTICES.md`;
- `TRADEMARKS.md`;
- `third_party/deveco-code/NOTICE`;
- `third_party/deveco-code/LICENSING.md`;
- `third_party/deveco-code/LICENSES/MIT.txt`.

## Checksums

Generate from the release directory:

```powershell
Get-ChildItem -File |
  Where-Object { $_.Name -notin @('SHA256SUMS.txt') } |
  ForEach-Object {
    $hash = (Get-FileHash $_.FullName -Algorithm SHA256).Hash
    "$hash  $($_.Name)"
  } | Set-Content -Encoding ascii SHA256SUMS.txt
```

Do not include checksum lines for files that are not uploaded.

## Pre-release review

- [ ] Version is consistent in package metadata, docs, and tag.
- [ ] Upstream checkout is clean.
- [ ] Runtime archive contains all required legal files.
- [ ] No token, `.env`, account state, private path, or private key is staged.
- [ ] `.gitignore` excludes runtime, upstream, installers, smoke output, and
  node_modules.
- [ ] `npm audit --registry=https://registry.npmjs.org` was reviewed; a mirror
  that does not implement audit must not be reported as "no vulnerabilities".
- [ ] SBOM and checksums match the uploaded bytes.
- [ ] Release notes state that the build is unsigned.
- [ ] Unofficial-status and trademark disclaimers are visible.
- [ ] Private vulnerability reporting is available.

## Publish

```powershell
git add <explicit source and documentation paths>
git commit -m "release: vX.Y.Z"
git tag vX.Y.Z
git push origin main
git push origin vX.Y.Z
```

Create the GitHub release from `docs/releases/vX.Y.Z.md`, upload assets, and
publish.

## Post-release verification

- Download each public asset once and verify SHA-256.
- Confirm the source tree does not contain the runtime or installers.
- Confirm the release page shows the unofficial disclaimer, upstream commit,
  runtime hash, known limitations, and legal links.
- Verify the bootstrap script can download and hash-check the runtime.
- Verify the Security tab exposes private vulnerability reporting.
- Record the release URL and asset hashes in the release history if not already
  present.

## Failure handling

Do not delete evidence of a failed release silently. If an asset is bad:

1. remove the release or mark it clearly as withdrawn;
2. publish a corrected patch version;
3. document what changed in the changelog;
4. if the failure is security-sensitive, use a private advisory and coordinated
   disclosure.

Never replace a published binary under the same version and tag.

