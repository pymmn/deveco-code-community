# Compliance and redistribution assessment

## Executive summary

This repository is the **DevEco Code Workbench**, an independent open-source
wrapper. The upstream DevEco Code repository is distributed under Apache-2.0
and permits modification and redistribution when its license and notice
obligations are met.

The project was formerly published as **DevEco Code Community Desktop** through
`v0.1.5`. The current name, **DevEco Code Workbench**, deliberately retains the
upstream product name for discoverability. It is used descriptively only, and
every prominent surface states that the project is unofficial. This leaves
residual trademark risk, which is managed by the controls below rather than
claimed away.

No explicit license term prohibiting this open-source publication was found in
the reviewed upstream files. The project can proceed with:

- the Apache-2.0 license text;
- full upstream attribution and NOTICE;
- upstream MIT notice preservation;
- a clear unofficial-status disclaimer;
- no official Huawei or DevEco logo;
- a separate runtime release asset containing its own legal files.

This is not a legal guarantee. Apache-2.0 does not grant trademark rights, so
the project name and compatibility references retain residual trademark risk.
The mitigations below are designed to keep the use descriptive and
non-confusing.

## Reviewed sources

- Upstream repository:
  <https://gitcode.com/openharmony-sig/deveco-code>
- Reviewed commit:
  `e00a7e22f03bc476cb05bbecb4741e2a47c9b978`
- Upstream `LICENSE`: Apache License 2.0
- Upstream `LICENSING.md`: Apache-2.0 with preserved historical MIT notice
- Upstream `NOTICE`: attribution to DevEco Code, OpenCode, and third-party
  components
- Upstream `LICENSES/MIT.txt`: MIT notice for OpenCode and DevEco Code
  Contributors
- Runtime package metadata:
  `@deveco/deveco-code-windows-x64`,
  `0.0.0-develop-202612141503`, license `Apache-2.0`

## Redistribution obligations

Apache-2.0 Section 4 requires, in substance:

1. provide recipients a copy of the license;
2. mark modified files prominently;
3. retain copyright, patent, trademark, and attribution notices;
4. reproduce applicable NOTICE attribution;
5. do not use the license to imply trademark permission.

Project response:

- Root `LICENSE` contains Apache-2.0.
- Root `NOTICE` records project copyright, unofficial status, upstream
  attribution, generated-UI modification categories, and runtime separation.
- `third_party/deveco-code/NOTICE` reproduces the upstream NOTICE in full.
- `third_party/deveco-code/LICENSING.md` preserves the upstream licensing
  policy and includes a repository note that points to the root license.
- `third_party/deveco-code/LICENSES/MIT.txt` preserves the historical MIT
  notice.
- `app/patches/README.md`, the patch sources, and public commit history document
  desktop-specific changes.
- Distributed builds use the upstream runtime's own legal files.
- The release includes a legal-notices bundle for the wrapper.

The legal bundle is generated from these repository copies by
`scripts/build-legal-bundle.ps1`. `scripts/verify-legal-bundle.ps1` checks all
eight files against their source hashes and verifies relative Markdown links
inside the archive.

The published 0.1.5 bundle predates that pipeline and contains the upstream
1,351-byte copy of `third_party/deveco-code/LICENSING.md`; its relative
`LICENSE` link is broken. The root Apache-2.0 license is present in that bundle.
The source and future release pipeline are corrected, and the next release will
regenerate the bundle without replacing the published 0.1.5 asset.

## Surprising license or brand clauses

No clause was found that prohibits:

- forking the upstream code;
- creating a desktop wrapper;
- redistributing an unmodified official runtime under Apache-2.0;
- publishing community documentation and tests;
- using the names in factual compatibility statements.

The important limitation is **not** a prohibition on redistribution; it is the
absence of a trademark grant. Apache-2.0 Section 6 allows reasonable and
customary descriptive use but does not authorize project branding that implies
official origin or endorsement.

## Trademark risk controls

- Repository name: `deveco-code-workbench`.
- Product label: `DevEco Code Workbench`.
- The name is nominative: “DevEco Code” identifies the upstream runtime, and
  “Workbench” identifies this independent wrapper.
- Every prominent description states that the project is independent and
  unofficial.
- No Huawei, DevEco Code, or DevEco Studio official logo is used as project
  identity.
- The in-app W mark and repository artwork are original.
- Release notes state that compatibility references are descriptive only.
- `TRADEMARKS.md` defines naming rules for forks.
- The project does not claim certification, partnership, employment, or official
  support.
- The maintainer will revise naming or compatibility references if the
  trademark owner raises a reasonable concern.

## Runtime redistribution

The runtime is not committed to Git because of its size and source-repository
hygiene. It is distributed as a GitHub Release asset that retains:

- `LICENSE`;
- `LICENSING.md`;
- `NOTICE`;
- `LICENSES/MIT.txt`.

`runtime.lock.json` records the package name, version, release URL, archive
SHA-256, and required legal files. `scripts/bootstrap.ps1` verifies the archive
before extraction.

## Security and compliance boundary

The wrapper can enforce local-only binding, IPC validation, and hash checks, but
it cannot make third-party MCP servers, Skills, or Plugins safe. Those
components are external code under their own licenses. The UI must show trust
level, source, and risk before installation.

## Publication decision

**Proceed**, provided the following are true at release time:

- upstream still distributes the relevant code/runtime under Apache-2.0;
- the full NOTICE and MIT notice are present;
- the release identifies the exact upstream commit and runtime hash;
- no official logo or endorsement claim is introduced;
- binary assets are unsigned-labelled and hash-verified;
- third-party extension trust labels remain honest.

## Stop conditions

Stop and seek legal review before publishing if:

- the upstream license or NOTICE changes to prohibit this use;
- the runtime is distributed under a conflicting proprietary agreement;
- a trademark owner requests that the project stop using a name or mark;
- the project would need to redistribute Huawei proprietary assets not covered
  by the upstream license;
- a release would need to omit attribution to fit packaging constraints.

## Not legal advice

This document is a technical compliance assessment based on the reviewed public
files. It is not legal advice. The maintainer and downstream distributors are
responsible for confirming the current upstream terms before each release.

