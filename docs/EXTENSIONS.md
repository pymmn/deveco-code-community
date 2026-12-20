# Extension model

## What "modular" means

Modularity is achieved through the official runtime:

- **MCP servers** add tools and resources.
- **Skills** add instruction packs and supporting files.
- **Plugins** add runtime packages through the official plugin mechanism.

The wrapper adds discovery, validation, and management surfaces. It is not a
second extension runtime, and it does not inject arbitrary web components into
the upstream SolidJS UI.

## MCP

The extension center uses the official local backend API and writes to official
configuration.

Supported operations include:

- global and project scope;
- add, edit, enable, disable, connect, and disconnect;
- tool discovery;
- OAuth authorization and authorization removal;
- duplicate-name warnings;
- `ide` reserved-name protection;
- path-encoded server names.

Discovery previews the command, arguments, environment, and scope. Saving is
still a separate user action.

### Security warning

An MCP server is normally a local process. It can read files accessible to your
user, make network requests, and expose dangerous tools. The trust badge is not
a sandbox. Use a container or VM for untrusted servers.

## Skills

The wrapper scans:

- built-in read-only Skills;
- global user Skills;
- project Skills.

Local Skill installation requires:

- a `SKILL.md`;
- a valid name and description;
- a bounded file tree;
- safe destination paths;
- no traversal or unsafe symlink escape;
- explicit user confirmation.

Remote curated Skills add:

- a full Git commit lock;
- repository-relative path;
- directory SHA-256;
- download-to-cache before installation;
- hash mismatch rejection.

### Integrity versus trust

`commit + SHA-256` proves that the downloaded snapshot matches the catalog. It
does not prove that the Skill is safe, correct, or licensed for every use.
Read the Skill instructions before enabling it.

## Plugins

Plugins are installed through the official `deveco plugin` command. The wrapper
does not run `npm install` directly and does not maintain a second plugin list.

Deleting a Plugin removes only the official JSONC configuration entry. It does
not run `npm uninstall` and does not delete a global package. This makes the
action reversible and avoids destructive package-manager behavior.

Plugin health events are surfaced when the runtime reports load or compatibility
errors. Absence of an error is not proof of correct behavior; restart the
runtime and test the feature.

### Security warning

npm packages may execute install scripts. Review the package, maintainer,
version, dependency tree, and license. Pin versions where practical.

## Discovery catalog

The built-in catalog is read-only source data in:

- `app/extensions/registry/catalog.json`;
- `app/extensions/registry/skills.json`.

Local registries may be placed at:

- `%USERPROFILE%\.config\deveco\registry.jsonc`;
- `<project>\.deveco\registry.jsonc`;
- files listed in `DEVECO_REGISTRY_FILES`.

Built-in entries take priority. Duplicate IDs from a local registry are
rejected with a warning.

## Trust levels

| Level | Meaning |
| --- | --- |
| `curated` | Selected by the built-in DevEco Code Workbench catalog |
| `community` | Third-party source not fully reviewed |
| `local` | User-maintained source |

`curated` does **not** mean audited, certified, or endorsed by Huawei.
`sourceVerified` means the pinned snapshot hash matches; it is not a security
audit.

## No silent install

Discovery can:

- search and filter;
- show source, license notes, scope, and risk;
- preview install fields;
- download and verify a remote Skill snapshot.

It cannot silently install, update, or execute an extension. Installation always
requires a user action after preview.

## Catalog maintenance

Before adding an entry:

- use the official upstream source;
- state the publisher accurately;
- include a license or explicitly say no license was declared;
- pin remote Skills to a full commit and directory hash;
- mark unreviewed sources as `community`;
- avoid abandoned or lookalike packages;
- remove entries that become malicious, unavailable, or misleading.

## Verifying an installed extension

1. Confirm the source URL and publisher.
2. Read the license.
3. Inspect the MCP command or Plugin package.
4. Check the installed scope and configuration path.
5. Review the Skill files before use.
6. Test with a non-sensitive project.
7. For high-risk extensions, run inside an isolated environment.

