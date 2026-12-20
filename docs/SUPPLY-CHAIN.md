# Supply-chain and dependency notes

## Release inputs

The 0.1.5 release is tied to:

- upstream commit `e00a7e22f03bc476cb05bbecb4741e2a47c9b978`;
- runtime package `@deveco/deveco-code-windows-x64@0.0.0-develop-202612141503`;
- runtime archive SHA-256:
  `DC99A5044BDF9A54A465AB829B27401D4D7A4A7F10040965A56BA726A46C61A2`;
- Electron `45.7.0`;
- Electron Builder `26.18.0`;
- Node.js 22+ for source builds.

Machine-readable records:

- [upstream.lock.json](../upstream.lock.json)
- [runtime.lock.json](../runtime.lock.json)

## Runtime bytes

The official runtime is distributed as a release archive, not as a Git blob.
The archive is 66,579,248 bytes and expands to 195,915,007 bytes.

`scripts/bootstrap.ps1`:

1. downloads the release URL from `runtime.lock.json`;
2. computes SHA-256;
3. refuses to extract on mismatch;
4. checks for the required executable and legal files;
5. extracts into `app/vendor/runtime/`.

## Browser and Node dependencies

The wrapper's Electron lockfile is committed. Production-only audit at release
time:

```text
npm audit --omit=dev --registry=https://registry.npmjs.org
found 0 vulnerabilities
```

Full dependency audit contains 12 moderate advisories in the
`electron-builder` development/packaging chain. They are build-tool findings,
not runtime dependencies. The previously reported high-severity `tar`
advisories are mitigated with an explicit `tar` `^8.1.10` override; packaging
must be smoke-tested after any Electron Builder or `tar` update.

GitHub Dependabot currently reports three open moderate alerts in that
development chain:

- `GHSA-c6wh-w8c3-cv3g` through `glob`;
- `GHSA-c859-jr93-m5j4` through `minimatch`;
- `GHSA-g3hv-75wg-m249` through `minimatch`.

They are transitive dependencies of the pinned `electron-builder@26.18.0`
packaging toolchain. The current audit suggests a breaking downgrade to
`electron-builder@25.1.0`, not a compatible patch. Do not apply that downgrade
without a full packaging smoke test. Keep the high/critical CI gate, track the
upstream toolchain update, and keep the vulnerability count visible instead of
claiming a zero-vulnerability build.

CI fails on high or critical advisories:

```powershell
npm audit --registry=https://registry.npmjs.org --audit-level=high
```

Do not treat a registry that does not implement the audit API as evidence of
zero vulnerabilities.

## SBOM

The release includes `sbom.spdx.json` generated with:

```powershell
cd app
npm sbom --sbom-format spdx --sbom-type application |
  Out-File ..\outputs\release-v0.1.5\sbom.spdx.json -Encoding utf8
```

The 0.1.5 SBOM is SPDX 2.3 and contains 266 package entries for the Electron
wrapper dependency graph. The runtime is documented separately through
`runtime.lock.json` and the upstream NOTICE.

## What is not yet present

- Windows Authenticode signing.
- Signed update metadata.
- SLSA provenance or GitHub artifact attestations.
- Hermetic/bit-for-bit reproducible builds.
- Vendor security review of third-party extensions.

These are roadmap items. Their absence is documented rather than hidden behind
an "official" or "verified" claim.

