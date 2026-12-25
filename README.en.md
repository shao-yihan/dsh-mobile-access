# dsh-mobile-access

One-click phone/tablet remote access for DeepSeek Harness (DSH), packaged as a DSH plugin. The bundled small-screen styles target the core DSH UI only and do not require any third-party plugin.

The phone opens **the user's own running DSH host** through a Cloudflare Tunnel. Therefore the plugins the user has installed in their own DSH profile are delivered to the phone by DSH's normal plugin system — this project does not bundle, copy or enable anyone else's plugins. Host-side plugins keep running on the computer; Web client plugins appear in the phone browser automatically. The bundled CSS only touches core DSH layout classes, never third-party plugin UI.

Give the agent your own Cloudflare-hosted domain (for example `https://dsh.example.com`). The plugin prepares `cloudflared`, walks you through one browser authorization, creates or reuses a Cloudflare Tunnel, routes DNS, adds the hostname to DSH's trusted hosts / public URL, and starts the tunnel. The tunnel follows the current DSH web port on every DSH start. A phone/tablet layout and PWA polish layer is bundled as well.

## Requirements

- DSH 0.3.x with the web UI.
- A domain or subdomain already using Cloudflare DNS.
- A browser on the DSH machine for the one-time Cloudflare login.
- Windows x64 / Linux x64 / Linux arm64 can auto-download `cloudflared`; other platforms need `cloudflared` on `PATH` or `CLOUDFLARED_BIN`.

### Where to register a domain

You need your own domain (the plugin does not buy domains or change nameservers):

- **Cloudflare Registrar** (<https://www.cloudflare.com/products/registrar/>) — buy directly inside Cloudflare so the domain is already on Cloudflare DNS; available TLDs/prices follow Cloudflare's page.
- **Another registrar** (Porkbun, Namecheap, GoDaddy, Alibaba Cloud, Tencent Cloud, etc.) — buy the domain, then replace its nameservers with the two Cloudflare nameservers shown for your zone. NS changes can take minutes to 24 hours.

An existing subdomain such as `dsh.example.com` works too, as long as the domain is on Cloudflare.

## Install

```powershell
dsh plugin --profile desktop add "github:shao-yihan/dsh-mobile-access"
```

Repository: <https://github.com/shao-yihan/dsh-mobile-access>

## Use in a DSH conversation

Ask:

> Set up mobile access for `dsh.example.com` with the `mobile_access` tool.

The agent calls `mobile_access { "action": "enable", "site": "https://dsh.example.com" }`. On the first call it returns `status: "login_required"` plus `authUrl`. Open that URL in your browser, sign in to Cloudflare yourself, pick the zone, then tell the agent it is authorized. The agent calls `enable` again (site optional) and gets `status: "running"` with `publicUrl`.

Open `publicUrl` on your phone/tablet and log in through DSH's normal flow (or generate a QR under **Settings → Remote connection** on the already logged-in web UI). Use **Add to Home Screen** for an app-like experience.

Other actions: `status`, `disable`, `login`; optional `tunnelName`, `overwriteDns`.

## What changes

- `~/.cloudflared/cert.pem` and `~/.cloudflared/<tunnel-id>.json` (owned by cloudflared; no secret is copied into plugin state).
- Cloudflare: a tunnel named `dsh-mobile-access` (reused/created) and a DNS route for your hostname.
- DSH profile via the official config editor: adds the hostname to `connection.trustedHosts`, sets `web-runtime.publicUrl`; warnings with a manual snippet are returned if that is not possible.
- `<DSH_HOME>/mobile-access/`: `state.json`, generated `cloudflared.yml`, log.
- Injects one early `<head>` script for iOS PWA metas and one `<style>` in the client for small-screen layout (no root replacement, no bundled DSH files changed).

## Limits

- Only your own DSH instance — not an arbitrary-website mobile-wrapper.
- Cloudflare account/domain and one browser authorization are required.
- The iPad transparent status bar only works from a home-screen standalone web app; iPadOS 26.1 may render `black-translucent` opaque regardless of web code.
- The mobile CSS depends on DSH 0.3 DOM class names and may need updates after a major DSH UI change.

Full notes (Chinese): [README.md](./README.md). License: MIT.
