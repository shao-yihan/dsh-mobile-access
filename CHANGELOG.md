# Changelog

## 0.1.0 (2026-12-24)

Initial public version.

- `mobile_access` DSH tool: enable / status / disable / login.
- Cloudflare Tunnel automation: binary discovery/auto-download (Windows x64, Linux x64/arm64),
  one-time browser login, tunnel create/reuse, DNS route, ingress config, process supervision.
- DSH profile integration through the config editor: `connection.trustedHosts` + `web-runtime.publicUrl`.
- Auto-start the tunnel with DSH using the current web port.
- Phone/tablet UI polish bundled from the dsh-mobile-compact work, with a namespaced PWA status-bar meta script.
- Unit tests for URL validation, tunnel config generation, output parsing, config editing, state round-trip,
  meta injection, and plugin registration.
