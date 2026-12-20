# FAQ

## Is this an official Huawei or DevEco Code product?

No. It is an independent open-source wrapper. It is not affiliated with or
endorsed by Huawei or the upstream maintainers. See
[TRADEMARKS.md](../TRADEMARKS.md).

## Why does the name include DevEco Code?

The name is descriptive: **DevEco Code Workbench** wraps the upstream DevEco
Code runtime, and “Workbench” covers the desktop entry point, WebUI mode, and
extension center. It is not an official Huawei product or an upstream
distribution. Every public surface keeps the unofficial disclaimer visible.

The project was previously published as **DevEco Code Community Desktop**; the
historical `v0.1.5` tag, assets, and binaries retain that name. An interim name,
**Tessera Workbench**, was never shipped as a release.

## Do I need to install DevEco Code separately?

No for the desktop wrapper's core chat, UI, MCP, Skill, and Plugin management
features. The installer and portable build include the official runtime.

If you build from source, run `scripts/bootstrap.ps1` to download the runtime.

## Do I need DevEco Studio?

Not for chat and code editing. DevEco Studio 6.1+ and `DEVECO_HOME` are required
for HarmonyOS build, Hvigor, HDC, emulator, and device workflows.

## Can I sign in without opening a terminal?

Yes in 0.1.5. Use the titlebar login control. It opens the official OAuth page
in your browser and uses the official runtime callback. The terminal CLI
remains a fallback.

## Does the app see my HUAWEI ID credentials?

No. Credentials are entered on the official authorization page in your browser.
The runtime owns OAuth state and token storage. The wrapper reads only
high-level status such as provider, credential type, and real-name indicator.

## Why is WebUI local-only?

The backend can execute tools and access agent context. It binds to
`127.0.0.1` with a random port and is not intended for LAN or internet access.
Do not port-forward it.

## Why does Windows warn about an unknown publisher?

The current release is not code-signed. Verify the SHA-256 from the release page
or build from source. See [CODE-SIGNING.md](CODE-SIGNING.md).

## Why is the source repository missing `upstream/` and `app/vendor/runtime/`?

`upstream/` is an independent third-party Git repository. The runtime contains a
large executable that exceeds GitHub's normal source-file limit and would make
the repository unwieldy. Both are reproduced by the bootstrap script and the
runtime is published as a release asset.

## Does the project lock upstream updates?

No. A release records the tested commit for reproducibility, but maintainers
update upstream and rebuild. See [UPSTREAM.md](UPSTREAM.md).

## Why doesn't the extension center use React or shadcn?

The upstream UI is SolidJS. Replacing it would break upstream updates and create
a non-upstream product. The extension center uses an independent window with
plain DOM so it can be maintained without touching the official UI framework.

## Are catalog extensions safe?

No catalog listing is a safety guarantee. MCP servers and Plugins can execute
code with your privileges. Skills can direct agent behavior. Review the source
and license, and isolate high-risk extensions.

## Can I add my own extension source?

Yes. Use a local registry file or `DEVECO_REGISTRY_FILES`. Built-in entries take
priority, and duplicate IDs are rejected. See
[EXTENSIONS.md](EXTENSIONS.md).

## Does uninstalling delete my settings or project?

The NSIS configuration preserves application data on uninstall. Project files
are never removed by the wrapper. Extension deletion behavior is described in
[EXTENSIONS.md](EXTENSIONS.md).

## Can I redistribute a fork?

Apache-2.0 permits it if you comply with its license and notice obligations.
You must preserve attribution and avoid implying official status. See
[LICENSING.md](../LICENSING.md) and [TRADEMARKS.md](../TRADEMARKS.md).

