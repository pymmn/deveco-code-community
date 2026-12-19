# Contributing

Thanks for helping improve DevEco Code Community Desktop. This is an
unofficial community project and all participation is expected to follow the
[Code of Conduct](CODE_OF_CONDUCT.md).

## Good first contributions

- Reproduce and document a Windows-specific bug.
- Add a focused regression test for registry or IPC validation.
- Improve accessibility, reduced-motion behavior, or keyboard navigation.
- Improve documentation for a verified workflow.
- Verify a release on a clean Windows VM.
- Review a catalog source or license entry.

Security issues must not be filed as normal public issues. Follow
[SECURITY.md](SECURITY.md).

## Development setup

### Requirements

- Windows 10/11 x64.
- Node.js 22 or newer.
- Bun 1.4.2 or newer for rebuilding the upstream UI.
- Git.
- PowerShell 5.1 or PowerShell 7.
- Optional: DevEco Studio 6.1+ for complete HarmonyOS build and device testing.

### Build from a clean checkout

```powershell
git clone https://github.com/pymmn/deveco-code-community.git
cd deveco-code-community
pwsh -NoProfile -File scripts/bootstrap.ps1
cd app
npm start
```

The bootstrap script:

- checks out the upstream commit recorded for the release;
- downloads the official runtime and verifies its SHA-256;
- installs Electron wrapper dependencies;
- rebuilds the upstream SolidJS UI with the desktop patches.

Published installers already contain the runtime.

### Update the upstream checkout

```powershell
git -C upstream status --short
git -C upstream fetch
git -C upstream switch develop
git -C upstream pull --ff-only
pwsh -NoProfile -File app/scripts/sync-upstream.ps1
git -C upstream status --short
```

The final command must produce no output. The wrapper intentionally follows
future upstream updates; do not add a permanent upstream freeze.

## Required checks

Run from `app/`:

```powershell
npm test
Get-ChildItem src -Recurse -Filter *.js |
  ForEach-Object { node --check $_.FullName }
node --check extensions\app.js
```

For UI or bridge changes, also run:

```powershell
npm run smoke
npm run smoke:extensions -- --visual-matrix
```

For WebUI changes:

```powershell
npm run smoke:webui
```

For packaging changes, build and launch the packaged directory and portable
artifact with `--smoke`. Do not claim a package works based only on file
existence.

## Engineering constraints

- The upstream frontend is **SolidJS**, not React. Do not replace it or inject
  React/shadcn into the official UI.
- Keep desktop integration in `app/patches/` or wrapper-owned code.
- Do not commit changes to `upstream/`.
- Keep the backend loopback-only.
- Preserve `contextIsolation`, sandboxing, CSP, navigation restrictions, and IPC
  validation.
- Do not use `innerHTML` for backend, registry, or extension data.
- Do not add silent installation or unattended remote updates.
- Use argument arrays for child processes; never interpolate untrusted input
  into a shell command.
- Treat registry entries, Skill archives, URLs, paths, and npm specs as
  untrusted.
- Keep the simple information-density mode and the discovery-first landing page.
- Preserve `prefers-reduced-motion` behavior.

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and
[docs/THREAT-MODEL.md](docs/THREAT-MODEL.md) before changing a trust boundary.

## Generated and private files

Do not commit:

- `upstream/`;
- `app/vendor/runtime/`;
- `app/node_modules/`;
- `app/ui/` or `app/dist/`;
- `outputs/`;
- smoke reports, screenshots, cache profiles, or logs;
- `.env`, credentials, tokens, certificates, or private keys;
- local-only agent instructions and audit notes.

Review screenshots and logs for local paths, repository names, account details,
and project source before attaching them to a public issue.

## Extension catalog changes

For a new MCP or Plugin entry:

- include an official source URL;
- state whether the source was reviewed;
- use `community` unless the maintainer has checked the source and license;
- never imply Huawei certification;
- do not add a shell command string when structured command arguments are
  supported.

For a remote Skill:

- pin a full 40-character commit;
- include the repository-relative path;
- include the directory SHA-256;
- verify the source license or state that no license was declared;
- regenerate the lock data with `node scripts/pin-skill.js` when applicable.

## Pull requests

Keep changes focused. A good PR:

- explains user-visible impact;
- identifies the trust boundary affected;
- includes tests or a clear reason why a test is not practical;
- lists commands run and their results;
- updates documentation and notices when behavior or attribution changes;
- avoids unrelated formatting churn.

Use the repository PR template and confirm that you have not included secrets
or unlicensed material.

## Contribution licensing

By submitting a contribution, you agree that it is licensed under
Apache-2.0, matching the project's inbound-equals-outbound policy, and that you
have the right to submit it. Do not contribute code or assets under a
conflicting license.

## Releases

Only maintainers publish official releases. See
[docs/RELEASE.md](docs/RELEASE.md) and [GOVERNANCE.md](GOVERNANCE.md).

