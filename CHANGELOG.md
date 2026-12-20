# Changelog

All notable changes to DevEco Code Workbench are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and the project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html)
for the wrapper. The wrapper version is independent from the
upstream DevEco Code runtime version.

> The project was published as **DevEco Code Community Desktop** through
> `v0.1.5`. It is now **DevEco Code Workbench**. An interim name, **Tessera
> Workbench**, was used briefly in the repository but never shipped as a
> release. Historical versions, tags, asset names, and hashes remain unchanged
> for auditability.

## [Unreleased]

### Added

- Reproducible legal-bundle generation and verification for release assets.

### Changed

- Renamed the project and product identity to **DevEco Code Workbench**. The
  name keeps the upstream product name for discoverability while the README,
  UI, and NOTICE keep the unofficial status prominent.
- Added one-time migration for safe legacy settings, Skill cache, local storage,
  and IndexedDB data from the interim `Tessera Workbench` profile and the
  original `DevEco Code` profile. Existing profiles and the official
  `~/.config/deveco` authentication data are never overwritten.

### Fixed

- Clarified Desktop random Basic Auth versus WebUI loopback-only no-auth mode.
- Corrected the 0.1.3 historical-build statement and the Node.js 22+ source
  build requirement.
- Documented the remaining moderate Dependabot advisories in the Electron
  Builder development chain and why a breaking downgrade is not applied.

### Planned

- Signed Windows builds and a signed update manifest.
- Automated release SBOM and provenance attestations.
- Additional packaged smoke coverage for upgrade and uninstall paths.
- Optional macOS/Linux evaluation if upstream support and demand justify it.

## [0.1.5] - 2026-12-19

### Added

- In-app HUAWEI ID login entry in the desktop titlebar.
- Native login status dialog with account state, real-name indicator, refresh,
  cancel, and sign-in actions.
- OAuth bridge that reuses the upstream runtime flow and never exposes account
  passwords or OAuth tokens to the Electron renderer.
- Automatic provider and model refresh after a successful login.
- Unit coverage for login, cancellation, callback failure, and status refresh.

### Changed

- Login state is read through a narrow main-process API instead of exposing
  authentication internals to the upstream SolidJS renderer.
- Release verification now includes packaged `win-unpacked` and portable smoke
  runs in addition to development smoke tests.

### Fixed

- Authentication state no longer requires opening a terminal or manually
  copying an authorization code for the normal desktop flow.
- Login cancellation leaves the existing local account state intact.

## [0.1.4] - 2026-12-18

### Changed

- Reduced cold-start and page-transition latency by keeping the real main
  window as the startup surface and switching it in place when the backend is
  ready.
- Improved extension-center first paint by loading the discovery page first and
  warming MCP, Skill, and Plugin data in the background.
- Expanded and reorganized the curated MCP, Skill, and Plugin catalog.
- Added and stabilized the simple/standard/developer information-density modes.
- Improved keyboard accessibility and reduced-motion behavior.
- Stabilized model management, model-list loading, and provider batching.

### Fixed

- Repeated clicks on navigation and extension entries no longer fail to open
  the intended page.
- The Manage Models action now opens a usable dialog and no longer appears
  inert.
- Long extension names and narrow windows no longer create horizontal overflow
  in the verified viewport matrix.

## [0.1.3] - Unpublished

No build or installer was produced for this version number. The version gap is
preserved here for an accurate history rather than being assigned invented
features.

## [0.1.2] - 2026-12-17

### Added

- Discovery-first extension-center landing page.
- Expanded curated Skill and MCP catalog entries with source and trust labels.
- Cached metadata requests for frequently accessed local startup data.

### Changed

- Improved model and provider loading so the main model selector no longer
  blocks on a full provider scan.
- Added a bulk provider toggle path in model management.
- Improved extension-center navigation, filtering, and empty states.

### Fixed

- Reduced repeated requests during startup and route changes.
- Corrected model-selection and extension-action edge cases found during smoke
  testing.

## [0.1.1] - 2026-12-16

### Added

- Persistent extension-center entry in the desktop titlebar.
- Community visual language and theme tokens for the wrapper-owned surfaces.

### Changed

- Refined the community theme, icon treatment, and titlebar integration.
- Improved model-management interactions and selection feedback.

### Fixed

- Corrected initial theme persistence and several desktop layout regressions.

## [0.1.0] - 2026-12-15

### Added

- Initial unofficial community Electron shell for the official DevEco Code
  SolidJS UI.
- Local WebUI mode backed by the official `deveco serve` process.
- Hardened preload bridge with context isolation, sandboxing, navigation
  restrictions, and loopback-only backend communication.
- Independent extension center for MCP servers, Skills, and Plugins.
- Curated extension discovery catalog with trust levels and local registry
  extension support.
- Upstream-following build workflow: temporary desktop patches, UI build,
  verification, and cleanup without committing changes into the upstream
  repository.
- Initial Windows x64 NSIS installer and portable build.

[Unreleased]: https://github.com/pymmn/deveco-code-workbench/compare/v0.1.5...HEAD
[0.1.5]: https://github.com/pymmn/deveco-code-workbench/releases/tag/v0.1.5

