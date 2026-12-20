# Governance

## Model

The project uses a maintainer-led, community-reviewed model. It is intentionally
lightweight because it is an independent integration project, not a standards
body or a company-owned product.

## Roles

### Maintainer

The maintainer:

- sets release scope and version numbers;
- reviews changes that affect security boundaries;
- publishes releases and verifies assets;
- manages repository settings and security advisories;
- approves catalog trust labels;
- resolves disputes and enforces the Code of Conduct.

The initial maintainer is [@pymmn](https://github.com/pymmn).

### Contributor

Anyone may propose issues, documentation, tests, or code through the normal
GitHub workflow. Contributors are expected to follow
[CONTRIBUTING.md](CONTRIBUTING.md) and the
[Code of Conduct](CODE_OF_CONDUCT.md).

### Reviewer

Regular contributors may be invited to review areas they have demonstrated
expertise in. Review is advisory unless the maintainer delegates merge rights.

## Decisions

- Routine changes use pull-request review and lazy consensus.
- Security-boundary changes require explicit maintainer approval.
- Naming, trademark, licensing, and release-signing changes require a documented
  rationale in the PR.
- If consensus is unclear, the maintainer decides and records the reason.
- Changes to upstream business logic should be proposed upstream, not hidden in
  the Tessera Workbench wrapper.

## Upstream relationship

The project follows upstream rather than maintaining a permanent fork:

- upstream source stays in an independent checkout;
- wrapper changes are kept in dedicated files and temporary build anchors;
- release manifests record the tested upstream commit;
- future upstream updates are expected and tested.

## Releases

The maintainer may publish a release when:

- tests and required smoke checks pass;
- legal notices and third-party attribution are present;
- the runtime archive hash is verified;
- release notes and version history are updated;
- no known critical security issue is unaddressed.

## Security decisions

Security reports are handled privately. The maintainer may:

- remove a catalog entry immediately;
- disable a distribution channel;
- revoke a release asset;
- publish a security advisory after a fix is available.

## Becoming a maintainer

There is no fixed quota. A contributor may be invited after sustained,
high-quality contributions, sound security judgment, and reliable release
review. Maintainer access is limited to the minimum permissions required.

## Project assets and trademarks

The project name, repository, release channel, and mosaic logo are managed
by the maintainer for the benefit of the community. They may not be used to
imply official Huawei or DevEco Code status. See
[TRADEMARKS.md](TRADEMARKS.md).

## Changes to governance

Governance changes are proposed as a pull request and remain open for community
comment. Material changes require maintainer approval and a changelog entry.

