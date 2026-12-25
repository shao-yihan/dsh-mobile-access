# Changelog

## 0.1.2 (2026-12-25)

- Removed the last third-party plugin names from comments, docs and tests, and documented how
  other users' own DSH plugins are delivered to their phones by their own DSH host through the tunnel.
- Added a selector allowlist test so `client.js` can only target core DSH UI classes.

## 0.1.1 (2026-12-25)

- Decoupled the bundled mobile styles from optional third-party plugins: removed all third-party
  plugin-specific CSS. The stylesheet now only targets core DSH 0.3 UI classes and works on a vanilla
  install.
- Updated docs to state the plugin boundary explicitly.

## 0.1.0 (2026-12-24)

Initial public version.

- `mobile_access` DSH tool: enable / status / disable / login.
- Cloudflare Tunnel automation: binary discovery/auto-download (Windows x64, Linux x64/arm64),
  one-time browser login, tunnel create/reuse, DNS route, ingress config, process supervision.
- DSH profile integration through the config editor: `connection.trustedHosts` + `web-runtime.publicUrl`.
- Auto-start the tunnel with DSH using the current web port.
- Initial phone/tablet UI polish with a namespaced PWA status-bar meta script.
- Unit tests for URL validation, tunnel config generation, output parsing, config editing, state round-trip,
  meta injection, and plugin registration.
