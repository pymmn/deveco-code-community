# Roadmap

This roadmap describes intended direction, not a delivery commitment. Priorities
may change based on security, upstream compatibility, and community demand.

## Near term

- Publish a signed Windows build and document the certificate chain.
- Add a signed update manifest and user-visible signature verification.
- Automate release SBOM generation and provenance attestation.
- Expand packaged smoke coverage to upgrade, uninstall, and clean-machine
  scenarios.
- Add more tests around path canonicalization, registry parsing, and IPC sender
  validation.
- Improve extension catalog review notes and license metadata.
- Add an accessibility audit for the extension center and titlebar controls.

## Mid term

- Evaluate a macOS wrapper if the upstream runtime and UI support are stable.
- Evaluate Linux only if upstream support and a maintainable distribution model
  exist.
- Add optional organization policy controls for approved catalog sources.
- Improve diagnostic export redaction and user preview.
- Provide reproducible build instructions and comparison tooling.

## Ongoing maintenance

- Track upstream `develop` without freezing the wrapper.
- Update Electron and build dependencies.
- Reverify MCP, Skill, and Plugin APIs after upstream changes.
- Review community catalog entries and remove abandoned or unsafe sources.
- Preserve complete notices with every release.

## Non-goals

- Reimplementing the upstream agent in React or another UI framework.
- Making the local backend reachable from a LAN or the internet by default.
- Silent installation or auto-update of third-party extensions.
- Claiming official Huawei status, certification, or partnership.
- Hiding unsigned status or bypassing Windows security warnings.
- Bundling proprietary Huawei assets that are not licensed for redistribution.

## How to influence the roadmap

Open a feature request with:

- the user problem;
- why the wrapper layer is the right place to solve it;
- security and upstream-compatibility impact;
- a proposed test or acceptance criterion.

