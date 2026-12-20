# Threat model

## Scope

This threat model covers the community wrapper: Electron main process, preload
bridge, desktop renderer integration, extension center, local backend
lifecycle, account bridge, build scripts, and release packaging.

It does not replace the upstream project's threat model for the agent runtime,
model providers, HarmonyOS toolchain, or third-party extensions.

## Protected assets

- User source code and project files.
- HUAWEI ID authentication state stored by the official runtime.
- Model-provider keys and OAuth tokens managed by the runtime.
- Per-launch Desktop backend Basic Auth secret.
- MCP, Skill, and Plugin configuration.
- Local filesystem paths and recent-project metadata.
- Extension catalog integrity and pinned Skill snapshots.
- Release binaries, checksums, SBOM, and signing identity.

## Trust zones

| Zone | Trust level | Examples |
| --- | --- | --- |
| Electron main process | High | IPC validation, process spawning, filesystem |
| Sandboxed preload | High but minimal | Frozen bridge API |
| Upstream renderer | Medium | Upstream UI code served locally |
| Extension center | Medium | Local HTML/CSS/JS with strict CSP |
| Official backend | Medium-high | Desktop: loopback + random auth. WebUI: loopback-only, no auth |
| Local configuration | Untrusted input | JSONC, MCP commands, registry files |
| Remote registry/skills | Untrusted | HTTP, Git repositories, archives |
| Third-party extensions | Untrusted code | MCP processes, Skills, Plugins |
| System browser | External | OAuth pages and WebUI |

## Key threats and mitigations

### 1. Renderer compromise through hosted content

**Threat:** An attacker injects script into the UI, reaches privileged APIs, or
navigates the app to a hostile origin.

**Controls:**

- local-only renderer and extension origins;
- navigation and redirect allowlists;
- external navigation opens only `http`, `https`, or `mailto` in the system
  browser;
- `window.open` denied and routed through controlled external opening;
- `webview` attachment blocked;
- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`;
- frozen, narrow preload API;
- no arbitrary IPC channel to the renderer.

**Residual risk:** The upstream UI requires an inline-script-permissive CSP for
its generated assets. A vulnerability in an upstream dependency could still
execute script inside the local renderer. The blast radius is reduced by the
preload boundary and IPC validation, but not eliminated.

### 2. IPC abuse or confused deputy

**Threat:** Renderer code invokes privileged operations with paths, URLs, or
extension names crafted to escape allowed directories or execute unintended
commands.

**Controls:**

- sender-origin checks;
- per-operation schemas and normalization;
- path encoding and traversal checks;
- URL and npm-spec validation;
- project/global scope checks;
- no generic shell or file-read IPC;
- external links restricted by protocol.

**Residual risk:** Any IPC validation bug could expose a privileged operation.
Changes to IPC handlers require security-focused tests and review.

### 3. Local backend exposure

**Threat:** Another process or a remote attacker reaches the agent backend and
executes tools or reads conversation data.

**Desktop controls:**

- bind to `127.0.0.1`;
- random port per launch;
- random 256-bit Basic Auth secret (Desktop only);
- credential retained in memory and not exposed to the renderer;
- no LAN or public bind option in the wrapper;
- backend process stopped with the app.

**WebUI controls:**

- bind to `127.0.0.1`;
- random or explicitly requested loopback port;
- no Basic Auth by design;
- no LAN or public bind option in the wrapper;
- no port forwarding, reverse proxy, or remote exposure;
- backend process stopped with the app.

**Residual risk:** A local process with access to the same user session may
inspect process memory or network traffic. In WebUI mode, a local process that
can connect to the loopback port can reach the API without an application-level
credential. Loopback binding is not a substitute for OS account isolation.
WebUI must not be exposed through a reverse proxy or port forward, and must not
be made reachable by untrusted local processes.

### 4. OAuth and account compromise

**Threat:** The wrapper captures passwords or tokens, leaks authorization codes
through logs, or serves a fake login page.

**Controls:**

- passwords are entered only in the system browser's official authorization
  page;
- the runtime owns OAuth state and token storage;
- wrapper account APIs return only provider ID, credential type, and real-name
  status;
- renderer never receives tokens;
- cancellation calls the official cancellation endpoint;
- logs omit authorization headers.

**Residual risk:** The user's browser, official provider pages, and the upstream
runtime are in the trust path. A compromised browser or upstream runtime can
still compromise the account outside the wrapper's control.

### 5. Malicious MCP server

**Threat:** A configured MCP server executes arbitrary local code, exfiltrates
files, or exposes a malicious tool.

**Controls:**

- preview command, arguments, environment, and scope before save;
- trust badge and community-risk warning;
- no silent installation from discovery;
- explicit user confirmation;
- official runtime loads the server, so it appears in the normal configuration.

**Residual risk:** MCP servers are not sandboxed by this wrapper. A malicious
server runs with the user's privileges. Users must review source and
permissions or use a container/VM.

### 6. Malicious Skill

**Threat:** A Skill archive contains path traversal, symlinks, oversized
content, misleading instructions, or a mismatch between preview and installed
content.

**Controls:**

- require `SKILL.md`;
- validate name, description, file tree, and destination;
- reject path traversal and unsafe links;
- remote Skill installation requires a full commit and directory SHA-256;
- download to cache and verify before enabling install;
- trust label and source URL shown before confirmation;
- built-in Skills are read-only.

**Residual risk:** A hash proves snapshot integrity, not safety. Skill
instructions can influence agent behavior; review content before use.

### 7. Malicious Plugin

**Threat:** An npm package or Plugin runs install scripts or loads malicious
code in the runtime.

**Controls:**

- installation goes through the official `deveco plugin` command;
- no silent install;
- package name and scope visible in preview;
- plugin health events surface load failures;
- delete removes configuration only and does not hide package presence.

**Residual risk:** npm packages can execute install-time code. The wrapper does
not sandbox them. Users must trust the package source and lockfile policy.

### 8. Path traversal and unsafe file operations

**Threat:** A registry-controlled name or archive path escapes the Skill or
configuration directory.

**Controls:**

- resolve and compare canonical paths;
- reject `..` and absolute names where a relative name is required;
- encode project paths in custom-protocol URLs;
- restrict open-path and registration operations to expected roots;
- avoid extracting untrusted archives directly into a privileged location.

**Residual risk:** Windows path aliases, junctions, and case-insensitive
semantics can create edge cases; tests should use synthetic dangerous names.

### 9. Command and argument injection

**Threat:** A Plugin spec, MCP command, or path breaks out of an intended
argument and executes a second command.

**Controls:**

- child processes use argument arrays rather than shell strings;
- npm specs are validated;
- MCP commands are structured fields;
- no `shell: true` for untrusted input;
- environment is explicitly constructed.

**Residual risk:** A malicious executable is still a malicious executable;
argument safety does not make third-party code trustworthy.

### 10. Supply-chain and release tampering

**Threat:** An attacker modifies dependencies, the runtime archive, installers,
or checksums.

**Controls:**

- lockfile and exact runtime version/hash recorded;
- runtime archive hash verified by bootstrap;
- release checksums published;
- SBOM generated;
- source and large binaries separated;
- GitHub release history provides immutable asset references for a tag.

**Residual risk:** The project does not yet sign Windows binaries or publish
SLSA provenance. The GitHub repository owner account is a single point of
compromise.

### 11. Privacy leakage in logs and screenshots

**Threat:** Diagnostics capture tokens, account identifiers, local paths, or
source code.

**Controls:**

- do not expose auth headers;
- sanitize errors before returning them to the renderer;
- keep diagnostic export user-initiated;
- review screenshots and reports before publishing;
- exclude smoke output from Git.

**Residual risk:** Upstream runtime logs may include local context. Users
should review a diagnostic archive before sharing it.

### 12. Unsigned executable substitution

**Threat:** A user downloads a modified installer from a lookalike site.

**Controls:**

- prominent unofficial branding;
- source repository and canonical release link;
- SHA-256 checksums;
- documented unsigned status;
- no promises of official certification.

**Residual risk:** Checksums do not authenticate the publisher if the download
page is compromised. Code signing is the planned mitigation.

## Security invariants

Contributions must preserve all of the following:

- `contextIsolation: true`;
- `sandbox: true`;
- `nodeIntegration: false`;
- `webviewTag: false`;
- no remote content in the privileged renderer;
- no arbitrary shell/file IPC;
- backend loopback-only binding;
- random per-launch Desktop backend credential;
- WebUI loopback-only mode with no Basic Auth and no proxy/public exposure;
- extension center without `innerHTML`, `webview`, or `iframe`;
- no silent extension installation or update;
- no secrets in Git, logs, screenshots, or release assets;
- complete upstream and third-party notices in releases.

Any change that weakens an invariant requires an explicit threat-model update
and maintainer review.

## User guidance

- Install extensions only from sources you trust.
- Treat MCP servers and Plugins as local programs with your user privileges.
- Use a container or VM for untrusted extensions or untrusted repositories.
- Do not expose WebUI ports to a LAN, the internet, or an untrusted reverse
  proxy.
- Verify installer hashes and keep Windows and Electron dependencies current.

