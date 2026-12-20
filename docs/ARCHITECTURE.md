# Architecture

## Goals

DevEco Code Workbench adds a secure desktop shell, a local browser mode, and a
runtime extension center around the upstream DevEco Code runtime and SolidJS
UI. It was formerly published as DevEco Code Community Desktop through `v0.1.5`.

The design deliberately:

- reuses the upstream runtime and UI instead of reimplementing agent behavior;
- keeps upstream code in an independent checkout;
- applies desktop-only integration during the build and restores the upstream
  tree afterward;
- does not lock future upstream updates;
- keeps third-party extension execution visible and user-confirmed;
- separates the source repository from large runtime and installer assets.

## Runtime topology

```mermaid
flowchart LR
  subgraph Desktop["Electron desktop"]
    Main["Main process<br/>window, IPC, security, backend lifecycle"]
    Preload["Sandboxed preload<br/>narrow window.deveco API"]
    Renderer["Official SolidJS UI<br/>oc://renderer"]
    Ext["Extension center<br/>oc://extensions<br/>separate CSP"]
  end

  Backend["Official deveco serve<br/>127.0.0.1, random port<br/>Desktop auth / WebUI loopback-only"]
  Runtime["Bundled runtime<br/>deveco.exe"]
  Config["Official global/project config<br/>MCP, Skills, Plugins, auth state"]
  External["External MCP / Skill / Plugin sources"]
  Browser["System browser<br/>WebUI mode or OAuth"]

  Main --> Backend
  Runtime --> Backend
  Main --> Preload
  Preload --> Renderer
  Preload --> Ext
  Renderer --> Backend
  Ext --> Main
  Backend --> Config
  Ext --> External
  Browser --> Backend
```

## Processes and trust boundaries

### Electron main process

Owns:

- application lifecycle and windows;
- backend child-process startup and shutdown;
- IPC handlers;
- CSP and navigation policy;
- extension registry, Skill validation, and Plugin installation;
- account status/login bridge;
- filesystem and shell operations.

The main process treats renderer input, extension metadata, remote files, and
configuration files as untrusted.

### Preload bridge

The preload exposes a frozen `window.deveco` object through
`contextBridge`. It does not expose Node.js, `ipcRenderer`, arbitrary module
loading, or arbitrary command execution.

The upstream renderer receives only the operations required by the official
platform interface. The extension center receives a narrower extension API.

### Official SolidJS renderer

The renderer loads local upstream UI assets through a custom protocol. Its
network access is restricted to the local backend. External navigation is
prevented; approved links open in the system browser.

Desktop-only UI additions:

- titlebar extension-center entry;
- account status/login control;
- DevEco Code Workbench branding;
- window and theme integration.

Business routing, state management, agent behavior, and upstream components
are not reimplemented.

### Extension center

The extension center is a separate BrowserWindow with:

- local assets only;
- its own stricter CSP;
- no `webview` or `iframe`;
- no `innerHTML` rendering of backend or registry data;
- IPC-only access to main-process services.

It manages runtime extensions but never becomes a second runtime:

- MCP entries are written to official configuration.
- Skill directories are copied into official Skill locations after validation.
- Plugins are installed through the official `deveco plugin` command.

### Official backend

`deveco serve` is started by the Electron main process and binds to
`127.0.0.1` on a random port.

In Desktop mode, the backend receives a random per-launch Basic Auth credential.
The credential exists only in process memory and is injected into requests for
the trusted local backend origin.

WebUI mode starts the same backend, opens the system browser, and deliberately
disables Basic Auth. It must remain loopback-only. Do not expose it through a
port forward, LAN/public reverse proxy, or an untrusted local process.

## Startup flow

1. Electron checks the new `DevEco Code Workbench` profile. If it is empty, the
   wrapper first copies safe entries from the interim `Tessera Workbench`
   profile, then fills missing entries from the original `DevEco Code` profile.
   Settings are then loaded from the application user-data directory.
2. The real main window is created and displays a local startup surface.
3. Desktop mode generates a random Basic Auth secret; WebUI mode uses a
   loopback port without Basic Auth.
4. The bundled runtime starts with `deveco serve`.
5. `/global/health` is polled until healthy.
6. The main window loads the official UI in place.
7. Metadata warm-up and extension services run after first paint.

The design avoids a separate splash window and avoids blocking the renderer on
non-critical provider or extension scans.

## Upstream follow model

The upstream repository is an independent Git checkout. It is not committed to
the public wrapper repository.

`app/scripts/sync-upstream.ps1`:

1. copies desktop-only files into `upstream/packages/app`;
2. applies anchor-based edits to existing upstream files;
3. merges project themes while retaining upstream additions;
4. builds the upstream SolidJS app with the desktop entry point;
5. verifies branding and link contracts;
6. restores edited files and removes temporary files in `finally`.

The public release records the tested upstream commit, but the next build can
advance to a newer upstream commit. `upstream.lock.json` is a reproducibility
record, not an update freeze.

## Extension discovery and installation

The discovery catalog combines:

- a read-only built-in catalog;
- optional local registry files;
- user-supplied registry files from `DEVECO_REGISTRY_FILES`.

Trust levels:

- `curated`: selected by the built-in DevEco Code Workbench catalog;
- `community`: third-party source not fully reviewed;
- `local`: user-maintained registry.

Remote Skills are locked to a full Git commit and a directory SHA-256. The
archive is downloaded into a cache only after preview, validated, and installed
after explicit confirmation. A hash mismatch aborts installation.

The discovery page never silently installs or updates extensions.

## Account flow

The login control calls a main-process account service. That service:

1. queries the official runtime for available OAuth methods;
2. asks the runtime to create the official authorization flow;
3. opens the authorization URL in the system browser;
4. waits for the runtime's OAuth callback to settle;
5. reads only high-level account state, such as provider ID, credential type,
   and real-name indicator;
6. triggers provider/model refresh.

Passwords, cookies, and OAuth tokens are not exposed to the renderer or written
to DevEco Code Workbench logs.

## Source and release split

Committed to Git:

- Electron shell, preload, tests, scripts;
- extension center and metadata catalogs;
- desktop integration patches;
- documentation, governance, CI, and legal notices.

Excluded from Git and published as release assets:

- official runtime archive;
- NSIS installer;
- portable executable;
- checksums, SBOM, and legal bundle.

This keeps the source tree reviewable and avoids GitHub's 100 MB per-file
source limit.

## Non-goals

- Replacing the upstream SolidJS UI with React or shadcn.
- Running the backend on a LAN or public interface.
- Providing an unsupervised marketplace that installs extensions silently.
- Guaranteeing that third-party MCP servers, Skills, or Plugins are safe.
- Maintaining a permanent fork or a frozen upstream snapshot.

