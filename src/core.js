/**
 * Pure helpers for dsh-mobile-access. No I/O — easy to unit-test.
 */

export const DEFAULT_TUNNEL_NAME = 'dsh-mobile-access';

/** Turn user input ("dsh.example.com" or "https://dsh.example.com") into a safe Cloudflare hostname. */
export function normalizeSite(input) {
  if (typeof input !== 'string' || input.trim() === '') {
    throw new Error('请提供公网域名或网址，例如 https://dsh.example.com');
  }
  let text = input.trim();
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = `https://${text}`;
  let url;
  try {
    url = new URL(text);
  } catch {
    throw new Error('网址格式不正确，请使用例如 https://dsh.example.com 的形式');
  }
  if (url.protocol !== 'https:') {
    throw new Error('公网地址必须使用 https://（Cloudflare Tunnel 会为域名提供 HTTPS）');
  }
  if (url.username || url.password || url.port) {
    throw new Error('只需填写域名，不要带用户名、密码或端口');
  }
  if (url.pathname && url.pathname !== '/' || url.search || url.hash) {
    throw new Error('请填写域名本身，不要带路径、查询参数或 # 片段');
  }
  const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!isValidHostname(hostname)) {
    throw new Error('域名不合法，请填写类似 dsh.example.com 的公网域名');
  }
  if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local')) {
    throw new Error('不能使用 localhost / .local 作为公网域名');
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) || hostname.includes(':')) {
    throw new Error('请填写域名而不是 IP 地址');
  }
  return { hostname, publicUrl: `https://${hostname}` };
}

export function isValidHostname(hostname) {
  if (typeof hostname !== 'string' || hostname.length > 253 || !hostname.includes('.')) return false;
  const labels = hostname.split('.');
  const label = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
  if (!labels.every((part) => label.test(part))) return false;
  return /^[a-z]{2,63}$/.test(labels[labels.length - 1]);
}

/** Validate the optional tunnel name (Cloudflare accepts fairly free-form names; keep it simple). */
export function normalizeTunnelName(input) {
  if (input === undefined || input === null || input === '') return DEFAULT_TUNNEL_NAME;
  const name = String(input).trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(name)) {
    throw new Error('tunnelName 只能包含字母、数字、点、下划线和连字符（1–64 个字符）');
  }
  return name;
}

/** local http origin -> port for the ingress `service` URL. */
export function portFromOrigin(origin) {
  let url;
  try {
    url = new URL(origin);
  } catch {
    throw new Error('无法解析 DSH 本地 Web 地址');
  }
  const port = Number(url.port || (url.protocol === 'https:' ? 443 : 80));
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('DSH 本地 Web 端口无效');
  return port;
}

/** Cloudflare Tunnel config. Only the ingress is written; credentials stay in cloudflared's own file. */
export function buildTunnelConfig({ tunnelId, credentialsFile, localOrigin, hostname }) {
  const port = portFromOrigin(localOrigin);
  const q = JSON.stringify;
  return [
    `tunnel: ${q(String(tunnelId))}`,
    `credentials-file: ${q(String(credentialsFile))}`,
    'ingress:',
    `  - hostname: ${q(hostname)}`,
    `    service: ${q(`http://127.0.0.1:${port}`)}`,
    '    originRequest:',
    `      httpHostHeader: ${q(hostname)}`,
    '  - service: "http_status:404"',
    '',
  ].join('\n');
}

/** Parse `cloudflared tunnel list --output json`. Tolerates logs around the JSON document. */
export function parseTunnelList(stdout) {
  if (typeof stdout !== 'string') return [];
  let text = stdout.trim();
  if (!text) return [];
  const parse = (candidate) => {
    try { return JSON.parse(candidate); } catch { return undefined; }
  };
  let data = parse(text);
  if (data === undefined) {
    const starts = [text.indexOf('['), text.indexOf('{')].filter((n) => n >= 0);
    if (starts.length) {
      const start = Math.min(...starts);
      const end = text.endsWith(']') || text.endsWith('}') ? text.length : Math.max(text.lastIndexOf(']'), text.lastIndexOf('}')) + 1;
      data = parse(text.slice(start, end));
    }
  }
  if (data === undefined || data === null) return [];
  const list = Array.isArray(data) ? data : (Array.isArray(data.tunnels) ? data.tunnels : [data]);
  return list
    .map((t) => ({ id: String(t?.id ?? t?.ID ?? t?.TunnelID ?? ''), name: String(t?.name ?? t?.Name ?? ''), raw: t }))
    .filter((t) => t.id && t.name);
}

/** Pull the browser authorization URL printed by `cloudflared tunnel login`. */
export function extractLoginUrl(output) {
  if (typeof output !== 'string') return null;
  const urls = output.match(/https:\/\/[^\s"'<>]+/g) || [];
  const primary = urls.find((u) => u.includes('dash.cloudflare.com') && (u.includes('argotunnel') || u.includes('login')));
  if (primary) return primary.replace(/[),.;]+$/, '');
  const fallback = urls.find((u) => !u.includes('login.cloudflareaccess.org') && !u.includes('cloudflare.com/terms'));
  return fallback ? fallback.replace(/[),.;]+$/, '') : null;
}

/** Snippet shown when automatic DSH config editing is unavailable. */
export function manualDshConfigSnippet(hostname, publicUrl) {
  return [
    `# 在 DSH profile 的 cordis.patch.yml 中加入（或合并到已有 row 的 config）：`,
    `- id: connection`,
    `  name: "@deepseek-ai/dsh-client-connection"`,
    `  config:`,
    `    trustedHosts:`,
    `      - ${JSON.stringify(hostname)}`,
    `- id: web-runtime`,
    `  name: "@deepseek-ai/dsh-web-app"`,
    `  config:`,
    `    publicUrl: ${JSON.stringify(publicUrl)}`,
  ].join('\n');
}
