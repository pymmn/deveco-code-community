# Versioning policy

## Community wrapper version

The Electron wrapper, extension center, scripts, and documentation use
Semantic Versioning:

- `MAJOR`: incompatible wrapper API, configuration, or supported-platform
  change;
- `MINOR`: new user-visible capability that remains backwards compatible;
- `PATCH`: backwards-compatible fixes, security patches, and packaging updates.

While the project is in the `0.x` series, minor releases may still require
documented migration work. Breaking changes must be called out in
[CHANGELOG.md](CHANGELOG.md).

## Upstream version

The wrapper version is independent from:

- the official `@deveco/deveco-code` npm version;
- the Windows runtime package version;
- the upstream UI build commit.

Every release records the tested upstream commit and runtime package version in
`upstream.lock.json` and `runtime.lock.json`.

## No permanent upstream lock

Recording a commit is a reproducibility measure for one release. It does **not**
mean the project rejects future upstream updates.

Maintainers are expected to:

1. fetch upstream;
2. rebuild through `app/scripts/sync-upstream.ps1`;
3. fix optional anchor drift;
4. review required-anchor failures;
5. run Desktop, extension-center, and WebUI smoke tests;
6. update the release manifest.

## Compatibility

The supported baseline is documented in the README:

- Windows 10/11 x64;
- Electron runtime pinned by the wrapper lockfile;
- Node.js 22+ for source builds;
- DevEco Studio 6.1+ for full HarmonyOS build/device workflows.

Upstream may change its minimum requirements. The next wrapper release should
adopt and document the new requirement rather than silently bypassing an
upstream guard.

## Pre-releases

Release candidates use `-rc.N`. They may omit long-term support or a signed
installer. Stable releases use `vX.Y.Z` tags and are published from `main`.

## Version gaps

A version number may be skipped when no artifact was produced. The gap is
recorded in the changelog and release history; features are never invented to
fill it. Version 0.1.3 is such a gap.

## Security releases

Security fixes may be released as a patch version with limited details in the
public changelog until users have had a reasonable opportunity to update. The
GitHub Security Advisory is the authoritative disclosure record.

