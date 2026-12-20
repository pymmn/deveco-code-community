# Upstream follow policy

## Requirement

The DevEco Code Workbench wrapper must not lock future upstream updates.

A recorded upstream commit exists for reproducibility:

- it identifies the source tested for one release;
- it lets a clean build reproduce that release;
- it does not prevent maintainers from advancing to a newer `develop` commit.

## Current reference

| Item | Value |
| --- | --- |
| Repository | <https://gitcode.com/openharmony-sig/deveco-code> |
| Branch | `develop` |
| Release-tested commit | `e00a7e22f03bc476cb05bbecb4741e2a47c9b978` |
| Runtime | `@deveco/deveco-code-windows-x64@0.0.0-develop-202612141503` |
| Upstream license | Apache-2.0 |

The machine-readable record is [upstream.lock.json](../upstream.lock.json).

## Patch strategy

The wrapper does not copy the upstream UI into this repository. Instead,
`app/scripts/sync-upstream.ps1`:

- copies wrapper-owned desktop entry and platform files that do not exist
  upstream;
- switches Vite to the desktop entry;
- applies a small set of anchor-based edits;
- merges theme additions while retaining upstream keys;
- builds the UI;
- restores every edited upstream file and deletes temporary files in `finally`.

This reduces merge cost and makes upstream changes visible.

## Anchor policy

- Optional anchors may disappear without failing the build; the feature is
  skipped and reported.
- Required anchors fail loudly. Do not bypass a required-anchor failure with a
  broad replacement that could silently edit the wrong code.
- After an upstream update, re-run the visual matrix. A build that compiles but
  loses the extension entry or discovery page is not acceptable.
- Keep wrapper behavior in `app/patches/` or wrapper-owned code. Upstream
  business behavior belongs upstream.

## Upgrade checklist

```powershell
git -C upstream status --short
git -C upstream fetch
git -C upstream switch develop
git -C upstream pull --ff-only
pwsh -NoProfile -File app/scripts/sync-upstream.ps1
git -C upstream status --short
```

Then:

- inspect optional-anchor warnings;
- run unit tests;
- run Desktop smoke;
- run the extension visual matrix;
- run WebUI smoke;
- verify login and model refresh if account or provider code changed;
- update the release manifest only after verification.

## When the runtime changes

The npm runtime package and UI commit may not advance at the same time.

1. Record both versions independently.
2. Verify `deveco.exe` starts and the health endpoint becomes ready.
3. Recheck the OAuth routes used by the account bridge.
4. Recheck MCP, Skill, and Plugin endpoints.
5. Re-archive the runtime and update its hash.
6. Re-run packaged smoke.

## Rollback

If a new upstream commit breaks the wrapper:

- keep the public repository's last verified release available;
- fix forward when practical;
- if the breakage is severe, record the last known-good commit in the issue and
  release notes;
- do not rewrite the upstream repository or use destructive reset commands.

