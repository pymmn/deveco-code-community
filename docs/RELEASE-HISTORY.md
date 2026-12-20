# Release history

This page records the wrapper's published iterations, historical
artifact sizes, and SHA-256 values. It is intentionally independent from the
upstream DevEco Code changelog.

## Current release

| Version | Date | Status | Windows installer | Windows portable |
| --- | --- | --- | ---: | ---: |
| 0.1.5 | 2026-12-19 | Current | 178,849,899 bytes | 155,770,712 bytes |

The first public GitHub release is `v0.1.5`. Historical binaries below were
created before the public repository existed. Their hashes and sizes are kept
for auditability, but the original private development snapshots are not
rewritten into synthetic Git history.

> **Project rename:** the project was published as **DevEco Code Community
> Desktop** through `v0.1.5`. It is now **DevEco Code Workbench**; an interim
> name, **Tessera Workbench**, was never shipped as a release. Existing tags,
> asset filenames, hashes, and release binaries remain unchanged.

> **v0.1.5 erratum (2026-12-20):** the published legal bundle contains an older
> 1,351-byte copy of `third_party/deveco-code/LICENSING.md` with a broken
> relative link. The root Apache-2.0 `LICENSE` is present. The repository copy
> and legal-bundle pipeline are corrected; the next release will regenerate the
> bundle. The published binaries, hashes, and tag remain unchanged.

## Version table

| Version | Date | Status | Installer | Portable | Notes |
| --- | --- | --- | ---: | ---: | --- |
| 0.1.5 | 2026-12-19 | Published | 178,849,899 | 155,770,712 | In-app HUAWEI ID login |
| 0.1.4 | 2026-12-18 | Historical | 178,844,560 | 155,759,204 | Startup, model, extension-center fixes |
| 0.1.3 | - | Not released | - | - | Version number not shipped |
| 0.1.2 | 2026-12-17 | Historical | 178,741,316 | 155,617,900 | Discovery page and catalog expansion |
| 0.1.1 | 2026-12-16 | Historical | 178,740,128 | 155,616,620 | Community visual refresh |
| 0.1.0 | 2026-12-15 | Historical | 178,738,010 | 155,613,206 | Initial desktop/WebUI wrapper |

All sizes are exact byte counts of the Windows x64 artifacts produced during
the original development cycle.

## SHA-256 values

GitHub normalizes spaces in uploaded release asset names to dots. The public
0.1.5 assets therefore use `DevEco.Code-...`; local build outputs may retain the
`DevEco Code-...` name. The hashes are unaffected by filename normalization.

### 0.1.5

```text
E66BEC2D292AFB828716C58078EB5D1A15206A4FA85525191F259546A1712A8D  DevEco.Code-0.1.5-x64.exe
9A52D97B2A3761C116DE62FE9E63EBAC7FC94C0308617F5AFBD1F07808BF179F  DevEco.Code-0.1.5-portable.exe
```

### 0.1.4

```text
9E73CE22A450AC4C884E478602ADD966041906D0F254FAD7C3C5CD2522572AD3  DevEco Code-0.1.4-x64.exe
2BAAA302A1272089C7ABEEAC8DAF3B674549EC6CAC6D6DC14937107DC0FD2509  DevEco Code-0.1.4-portable.exe
```

### 0.1.2

```text
36c80dbf787fa20b17792bec9fd50e884326635ff0b0dad4d9a25f92df8a7cfc  DevEco Code-0.1.2-x64.exe
95fdf4aaaa17971704b19e99a8dd9a31c15877add9fb555cfd1d3d21e9a17a66  DevEco Code-0.1.2-portable.exe
```

### 0.1.1

```text
4C21FC36E8C6394F5ACA82E6010B321CB86269E0EAB40A070EFB4E4B9ECA77DA  DevEco Code-0.1.1-x64.exe
7A7D7797F936285CF12DB2CB617BC0EDA9767E440C1915574E5A4A66117A007B  DevEco Code-0.1.1-portable.exe
```

### 0.1.0

```text
0574a151fd06bd225bcf19b3d204bdb02c1229ce0d4c63c6b034e06a00caab68  DevEco Code-0.1.0-x64.exe
1d53663b20a062eefecabafac47ac05934f9272cc0e5848f22f056ad09f6b717  DevEco Code-0.1.0-portable.exe
```

## Artifact policy

- GitHub Releases contain the current installer, portable executable, official
  runtime archive, legal notices bundle, SBOM, and checksums.
- The source repository excludes installers, generated UI, `node_modules`,
  upstream checkout, and the 195 MB runtime.
- Historical hashes are documentary. They do not imply that every binary is
  re-uploaded or that an unsigned historical build is still supported.
- The binaries are not code-signed. Always verify SHA-256 before running them
  and expect a Windows SmartScreen "unknown publisher" warning.

## Upstream mapping

The 0.1.5 release was verified against upstream `develop` commit
`e00a7e22f03bc476cb05bbecb4741e2a47c9b978`. This is a reproducibility record for
that build, not a permanent freeze on future upstream updates. See
[UPSTREAM.md](UPSTREAM.md).

