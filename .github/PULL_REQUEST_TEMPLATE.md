# Pull request

## Summary

Describe the user-visible result and why it belongs in the community wrapper.

## Trust boundary

- [ ] This does not change a security boundary.
- [ ] This changes a security boundary and the threat model was updated.

Describe any network, filesystem, command execution, IPC, CSP, extension, or
credential impact.

## Tests

List exact commands and results.

```text
npm test
node --check ...
smoke ...
```

## Checklist

- [ ] The change is focused and does not include generated caches or artifacts.
- [ ] No secret, token, local account state, private path, or private key is
  included.
- [ ] Documentation, changelog, notices, and version references are updated when
  needed.
- [ ] The upstream frontend remains SolidJS and upstream business logic was not
  copied into the wrapper.
- [ ] Backend binding remains loopback-only.
- [ ] Extension installation remains explicit and user-confirmed.
- [ ] Third-party code and assets are properly licensed and attributed.
- [ ] I agree to license this contribution under Apache-2.0.

## Screenshots

Attach only when useful and redact local paths, account details, and source.

