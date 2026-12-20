# Licensing policy

## Scope

This repository contains the DevEco Code Workbench, an independent open-source
wrapper made of original Electron main-process code, a preload bridge, an
independent extension center, documentation, tests, build scripts, and
incremental integration patches for the upstream DevEco Code UI.

Original DevEco Code Workbench code in this repository is licensed under the
[Apache License 2.0](LICENSE).

Upstream DevEco Code code and the official Windows runtime are also distributed
under Apache-2.0 by their respective copyright holders. Their notices are
preserved under [third_party/deveco-code](third_party/deveco-code/). The
upstream runtime is not stored in this Git repository; it is distributed as a
separate release asset with all required upstream notices.

Third-party components retain their own licenses. See
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and
[third_party/deveco-code/NOTICE](third_party/deveco-code/NOTICE).

## Contributions

Unless explicitly stated otherwise, contributions intentionally submitted for
inclusion in this project are licensed under Apache-2.0 on an
inbound-equals-outbound basis. Contributors must have the right to submit their
work under those terms.

Do not contribute code, assets, screenshots, test data, or documentation that
you do not have permission to redistribute. Do not copy Huawei proprietary
material, internal documentation, customer data, access tokens, or assets from
an installation of DevEco Studio that are not licensed for redistribution.

## Modified upstream material

This project does not commit a copy of the upstream repository. The
desktop-specific changes are maintained as small integration files in
`app/patches/` and temporary build-time anchors applied by
`app/scripts/sync-upstream.ps1`. The public Git history and the patch directory
serve as the change record. Generated UI bundles are excluded from the source
repository.

Distributed desktop builds contain an adapted build of the upstream UI. The
root [NOTICE](NOTICE) records the modification categories and preserves the
upstream attribution.

## Trademarks

Apache-2.0 does not grant trademark rights. See
[TRADEMARKS.md](TRADEMARKS.md) before reusing project names, logos, or
compatibility claims.

## No legal advice

This policy describes the project's own licensing approach. It is not legal
advice. Distributors are responsible for verifying the current upstream
licenses, notices, and trademark requirements for their own release.

