# Support

## Before asking

1. Check the [README](README.md) and [FAQ](docs/FAQ.md).
2. Verify that you are using a supported release.
3. Search existing GitHub issues.
4. Try the same operation with a clean packaged build.
5. Remove secrets and personal paths from logs and screenshots.

## Where to ask

| Topic | Channel |
| --- | --- |
| Usage questions and ideas | GitHub Discussions |
| Reproducible bug | GitHub issue using the bug template |
| Feature request | GitHub issue using the feature template |
| Security vulnerability | Private security advisory, never a public issue |
| Upstream runtime/agent behavior | Upstream DevEco Code project |
| Third-party MCP/Skill/Plugin behavior | The extension author |

## Supported versions

Only the latest public release is supported. Historical builds are documented
for auditability but are not patched in place.

## What to include

- wrapper version (`0.1.5`);
- whether the issue occurs in Desktop, WebUI, extension center, installer, or
  portable build;
- Windows version and architecture;
- Node.js and DevEco Studio versions when building from source;
- exact reproduction steps;
- expected and actual behavior;
- sanitized logs or error text;
- whether the issue also occurs in the upstream CLI/WebUI without the wrapper.

## What not to include

- HUAWEI ID credentials or OAuth tokens;
- model-provider API keys;
- `.env` or `auth.json` files;
- private project source;
- unredacted local paths, customer names, or repository remotes;
- other people's personal data.

## Response expectations

This is a volunteer project. Support is best-effort and has no guaranteed
response time or commercial SLA. Good reproductions, focused reports, and
patches are the fastest way to improve the project.

## Commercial and official support

No commercial support or official Huawei support is offered. Do not represent
this independent project as an official support channel.

