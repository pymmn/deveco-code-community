# Code signing status

## Current status

The 0.1.5 Windows installer and portable executable are **not signed**.

Consequences:

- Windows SmartScreen may show "Unknown publisher" or "Windows protected your
  PC".
- SHA-256 proves file integrity relative to the published checksum, but does not
  authenticate the publisher.
- Enterprises may block unsigned executables.

The project must not claim that a build is signed unless the signature is
present, valid, and verified after packaging.

## Why signing is not included yet

- A trusted Windows signing identity has issuance, identity-verification, and
  recurring cost requirements.
- Signing keys are production secrets and must not be stored in a normal CI
  secret or on a maintainer workstation without hardware-backed protection.
- Adding a signature changes the binary and therefore every release hash; it
  must be introduced as a documented release-process change.

## Acceptable future options

Any of the following may be evaluated:

- a hardware-token or HSM-backed code-signing certificate;
- Microsoft Trusted Signing or an equivalent cloud signing service;
- an open-source signing service with auditable policy and hardware-backed keys;
- an organization-issued certificate with a documented release authorization
  process.

Selection criteria:

- private-key protection;
- audit logs;
- reproducible signer identity;
- timestamping;
- revocation and incident process;
- reasonable compatibility with GitHub Actions;
- no requirement to reveal a private key to contributors.

Do not use a self-signed certificate as a substitute for a trusted signature in
public releases. A self-signed certificate may be useful only for internal
testing and must be labelled as such.

## Signing checklist

Before publishing a signed release:

1. sign the installer and portable executable after final packaging;
2. timestamp the signature;
3. verify the signature with the Windows SDK or PowerShell;
4. verify the certificate chain and publisher name;
5. compute hashes after signing, not before;
6. publish the signing identity and verification command;
7. keep the private key outside the repository and normal CI logs;
8. document key rotation and revocation.

## User verification today

```powershell
Get-AuthenticodeSignature '.\DevEco.Code-0.1.5-x64.exe'
Get-FileHash '.\DevEco.Code-0.1.5-x64.exe' -Algorithm SHA256
```

For 0.1.5, expect `Status` to be `NotSigned` and compare the hash with
`SHA256SUMS.txt`.

## Future updater implications

An automatic updater must not be added before a signed manifest and signature
verification are designed. Unsigned auto-update would convert a temporary
consent warning into a persistent remote-code-execution path.

