# Security policy

## Supported versions

| Version | Supported | Notes |
| --- | --- | --- |
| 0.1.5 | Yes | First public release |
| 0.1.4 and earlier | No | Historical unsigned development builds |

Security fixes are developed on `main` and released in a new patch version.
Historical binaries are kept for auditability but are not patched in place.

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting:

<https://github.com/pymmn/deveco-code-workbench/security/advisories/new>

If the private advisory form is unavailable, open a minimal public issue that
asks the maintainer to provide a private channel. **Do not include exploit
details, credentials, tokens, personal data, or a working proof of concept in a
public issue.**

Include, when possible:

- affected wrapper version and upstream commit;
- whether the issue occurs in Desktop, WebUI, the extension center, or a
  packaged build;
- Windows version and relevant runtime prerequisites;
- a concise impact statement;
- reproduction steps using synthetic data;
- sanitized logs or a minimal proof of concept;
- suggested mitigation, if known.

## Coordination

This is a volunteer open-source project. The maintainer will make a best effort
to:

- acknowledge a report within 3 business days;
- complete initial triage within 7 business days;
- coordinate a fix and disclosure date based on severity and reproducibility.

These are targets, not a commercial service-level agreement. No bug bounty is
offered.

## In scope

- Electron main-process and preload bridge security.
- IPC authorization and validation.
- Renderer navigation, CSP, permission, and protocol handling.
- Local backend authentication, loopback binding, and process lifecycle.
- Path traversal, command injection, URL validation, and archive/hash checks in
  the extension center.
- Account-status and OAuth bridge behavior in the DevEco Code Workbench wrapper.
- Secret leakage in logs, screenshots, build output, or release artifacts.
- Supply-chain weaknesses in the wrapper's build and release process.
- Packaging mistakes that expose local files or omit legal notices.

## Out of scope for this repository

- Vulnerabilities in the upstream DevEco Code runtime or official SolidJS UI
  that are reproducible without the DevEco Code Workbench wrapper. Report those through the
  upstream project's security process:
  <https://gitcode.com/openharmony-sig/deveco-code/blob/develop/SECURITY.md>
- Malicious behavior in a third-party MCP server, Skill, or Plugin after the
  user deliberately installs it. Report it to the extension author and, if the
  discovery catalog should remove it, also notify this project.
- Windows SmartScreen warnings caused solely by the documented absence of a
  code-signing certificate.
- Issues that require disabling `contextIsolation`, sandboxing, CSP, navigation
  restrictions, or local-only binding.
- Social engineering, physical access, or a fully compromised local account.

## Safe research

Good-faith research is welcome when it:

- uses your own test account and synthetic project data;
- does not access, modify, or exfiltrate another person's data;
- does not degrade the service for others;
- does not test against third-party infrastructure without authorization;
- stops after establishing the minimum impact needed to demonstrate the issue.

This project will not pursue legal action solely for good-faith research that
follows these rules, to the extent permitted by applicable law. This statement
does not bind third parties or override their rights.

## Security design

Key controls are described in:

- [docs/THREAT-MODEL.md](docs/THREAT-MODEL.md)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [docs/COMPLIANCE.md](docs/COMPLIANCE.md)
- [docs/CODE-SIGNING.md](docs/CODE-SIGNING.md)

## WebUI authentication boundary

WebUI mode is a loopback-only local interface. Unlike Desktop mode, it does not
enable Basic Auth. Any local process that can connect to the loopback port can
reach the local API without an application-level credential. Do not port-forward
or reverse-proxy WebUI, and do not expose it to a LAN, the internet, or
untrusted local processes.

## Credentials and personal data

- Do not send HUAWEI ID passwords, OAuth tokens, cookies, private keys, project
  source, or personal access tokens.
- Redact user names, local paths, project names, repository remotes, and
  account identifiers from screenshots and logs.
- The project does not require a GitHub token to run. Build and release tokens
  must never be committed.

## Unsigned builds

Public Windows binaries are currently unsigned. The release page publishes
SHA-256 values. A valid hash proves that the downloaded bytes match the
published checksum; it does not prove publisher identity. Users who require
publisher identity should wait for a signed release or build from source.

