# Third-party notices

This project is an unofficial community wrapper. It does not claim ownership of
upstream DevEco Code, OpenCode, Huawei tooling, or any third-party extension
listed in the discovery catalog.

## DevEco Code upstream

- Project: DevEco Code
- Copyright: 2025-present DevEco Code Contributors
- Upstream: <https://gitcode.com/openharmony-sig/deveco-code>
- License: Apache-2.0
- Basis: derived from OpenCode, Copyright (c) 2025 opencode
- Required notices:
  - [third_party/deveco-code/NOTICE](third_party/deveco-code/NOTICE)
  - [third_party/deveco-code/LICENSING.md](third_party/deveco-code/LICENSING.md)
  - [third_party/deveco-code/LICENSES/MIT.txt](third_party/deveco-code/LICENSES/MIT.txt)
  - [LICENSE](LICENSE)

The complete upstream NOTICE is reproduced verbatim in
`third_party/deveco-code/NOTICE`. A single Apache-2.0 license text at the
repository root applies to the community wrapper and to the Apache-2.0 upstream
work included in distributed builds.

## Official Windows runtime

The runtime archive distributed through GitHub Releases contains:

- `@deveco/deveco-code-windows-x64`
- version `0.0.0-develop-202612141503`
- license: Apache-2.0
- the upstream `LICENSE`, `LICENSING.md`, `NOTICE`, and `LICENSES/MIT.txt`

The runtime is intentionally excluded from Git. Its release archive includes
the upstream legal files unchanged. See `runtime.lock.json` for the exact
archive name, hash, source, and release URL.

## Direct build dependencies

The Electron shell has the following direct production dependencies:

| Component | License | Use |
| --- | --- | --- |
| `js-yaml` | MIT | Parse local YAML-based configuration |
| `jsonc-parser` | MIT | Parse and edit JSON-with-comments configuration |

Development and packaging dependencies include Electron, Electron Builder, and
their transitive dependencies. Their licenses are available in
`app/node_modules/` after installation and in the generated SBOM/release
metadata. They are not relicensed by this project.

## Extension catalog entries

MCP servers, Skills, and Plugins shown in the discovery center are external
projects. The repository stores only metadata, source URLs, pinned revisions,
and hashes needed for discovery and verification. It does not bundle their
code, and the license of each external project applies to that project.

`curated` means "selected by this community catalog", not "audited, certified,
or endorsed by Huawei or by this project". `community` means the source was not
fully reviewed. Users must review the source and license before installation.

## Screenshots and artwork

The screenshots under `docs/assets/` were produced from this project's own
build. The community logo is original to this project. No Huawei or DevEco
official logo is included as project branding.

If you believe a notice is missing or incorrect, open an issue without
including confidential material so it can be corrected.

