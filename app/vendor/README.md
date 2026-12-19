# Vendored runtime

The official Windows x64 runtime is intentionally **not stored in Git**. Its
single executable is larger than GitHub's normal source-file limit, and
shipping it as a source blob would make the repository slow and difficult to
audit.

Use the repository bootstrap script from the project root:

```powershell
pwsh -NoProfile -File scripts/bootstrap.ps1
```

The script downloads the runtime archive recorded in `runtime.lock.json`,
verifies its SHA-256, and extracts it into `app/vendor/runtime/`. Published
installers already contain the runtime and do not need this step.

Runtime attribution and licensing files are preserved inside the archive:

- `LICENSE`
- `LICENSING.md`
- `NOTICE`
- `LICENSES/MIT.txt`

Do not replace the runtime with an arbitrary local build unless you understand
the compatibility and supply-chain implications.
