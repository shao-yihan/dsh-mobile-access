/**
 * dsh-mobile-access — Host half.
 *
 * Exposes one DSH tool (`mobile_access`) that turns a Cloudflare-hosted domain into a working
 * remote address for this running DSH:
 *   cloudflared login -> tunnel create/reuse -> DNS route -> DSH trustedHosts/publicUrl -> tunnel run.
 *
 * It also injects the small early <head> script used by client.js for edge-to-edge mobile PWA
 * status bars. Nothing here modifies the bundled DSH installation.
 */
import path from 'node:path';
import {
  normalizeSite,
  normalizeTunnelName,
  DEFAULT_TUNNEL_NAME,
  manualDshConfigSnippet,
} from './src/core.js';
import { TunnelManager } from './src/cloudflared.js';
import { loadState, saveState, resolveDataDir, errorMessage } from './src/state.js';
import { ensureDshHostConfig } from './src/dsh-config.js';
import { injectMobileMeta } from './src/mobile-meta.js';

export const name = 'dsh-mobile-access';
export const inject = ['webServer', 'tools'];

const TOOL_NAME = 'mobile_access';
const nowIso = () => new Date().toISOString();

function getLocalOrigin(ctx) {
  const origin = ctx.webServer.getOrigin();
  if (typeof origin !== 'string' || !origin) throw new Error('无法取得 DSH 本地 Web 地址');
  return origin;
}

function stateUpdate(file, state, patch) {
  const next = { ...state, ...patch, updatedAt: nowIso() };
  return saveState(file, next).then(() => next);
}

async function handleEnable({ ctx, manager, stateFile, args }) {
  const current = await loadState(stateFile);
  let site;
  try {
    site = normalizeSite(typeof args.site === 'string' && args.site.trim() ? args.site : current.hostname);
  } catch (error) {
    return { ok: false, status: 'error', message: errorMessage(error) };
  }
  let tunnelName;
  try {
    tunnelName = normalizeTunnelName(args.tunnelName || current.tunnelName || DEFAULT_TUNNEL_NAME);
  } catch (error) {
    return { ok: false, status: 'error', message: errorMessage(error) };
  }

  let state = { ...current, hostname: site.hostname, tunnelName, lastError: null };
  // Reconfiguring (possibly a different hostname): stop any tunnel from the previous setup first.
  try { await manager.stop(); } catch { /* ignore */ }
  state = await stateUpdate(stateFile, state, { pending: true, enabled: false });

  try {
    await manager.ensureBinary();
  } catch (error) {
    const message = errorMessage(error);
    state = await stateUpdate(stateFile, state, { lastError: message });
    return { ok: false, status: 'error', message };
  }

  // `cloudflared tunnel login` needs one browser confirmation. Keep it as a resumable step.
  if (!(await manager.certExists())) {
    try {
      const { authUrl } = await manager.beginLogin();
      await stateUpdate(stateFile, state, { lastError: null });
      return {
        ok: true,
        status: 'login_required',
        hostname: site.hostname,
        authUrl,
        message: '请在浏览器打开 authUrl，用拥有该域名的 Cloudflare 账号登录并选择域名授权；完成后再次调用 mobile_access，action 用 enable，site 可省略。',
      };
    } catch (error) {
      const message = errorMessage(error);
      await stateUpdate(stateFile, state, { lastError: message });
      return { ok: false, status: 'error', message };
    }
  }
  manager.killLogin();

  try {
    const warnings = await ensureDshHostConfig({ ctx, hostname: site.hostname, publicUrl: site.publicUrl });
    const localOrigin = getLocalOrigin(ctx);
    const tunnel = await manager.ensureTunnel(tunnelName);
    const sameRoute = current.hostname === site.hostname && current.tunnelId === tunnel.id && current.dnsRouted === true;
    // Re-running enable for the same setup is idempotent: don't hit Cloudflare's "record already exists".
    if (!sameRoute || args.overwriteDns === true) {
      await manager.routeDns(tunnel.id, tunnelName, site.hostname, { overwriteDns: args.overwriteDns === true });
    }
    const started = await manager.start({ tunnelId: tunnel.id, hostname: site.hostname, localOrigin });
    state = await stateUpdate(stateFile, state, {
      tunnelId: tunnel.id,
      dnsRouted: true,
      enabled: true,
      pending: false,
      lastError: null,
    });
    return {
      ok: true,
      status: 'running',
      hostname: site.hostname,
      publicUrl: site.publicUrl,
      tunnelName,
      tunnelId: tunnel.id,
      localOrigin,
      pid: started.pid,
      warnings,
      nextSteps: [
        `手机/平板访问 ${site.publicUrl}，按 DSH 自带的登录流程登录。`,
        '也可以先在已登录的 DSH 网页里打开「设置 → 远程连接 → 生成二维码」，再用移动设备扫码。',
        '在移动浏览器里“添加到主屏幕”后可像 App 一样使用，手机/平板布局会自动生效。',
      ],
    };
  } catch (error) {
    const message = errorMessage(error);
    try { await manager.stop(); } catch { /* ignore */ }
    await stateUpdate(stateFile, state, { lastError: message, enabled: false });
    return {
      ok: false,
      status: 'error',
      hostname: site.hostname,
      message,
      hint: /DNS 记录/.test(message) ? '确认要覆盖已有 DNS 记录时，请带 overwriteDns:true 再调用 enable。' : undefined,
    };
  }
}

async function handleStatus({ ctx, manager, stateFile }) {
  const state = await loadState(stateFile);
  let localOrigin = null;
  try { localOrigin = getLocalOrigin(ctx); } catch { /* web server may still be starting */ }
  const result = {
    ok: true,
    status: manager.isRunning() ? 'running' : 'stopped',
    enabled: Boolean(state.enabled),
    running: manager.isRunning(),
    hostname: state.hostname || null,
    publicUrl: state.hostname ? `https://${state.hostname}` : null,
    tunnelName: state.tunnelName || DEFAULT_TUNNEL_NAME,
    tunnelId: state.tunnelId || null,
    localOrigin,
    loggedIn: await manager.certExists(),
    binary: manager.binPath || null,
    pid: manager.isRunning() ? manager.procPid : null,
    configPath: manager.configPath,
    logPath: manager.logPath,
    lastError: state.lastError || null,
  };
  if (!result.running && state.hostname) {
    const tail = await manager.tailLog(6);
    if (tail) result.logTail = tail;
  }
  return result;
}

async function handleDisable({ manager, stateFile }) {
  const state = await loadState(stateFile);
  const stopped = await manager.stop();
  const next = await stateUpdate(stateFile, state, { enabled: false, pending: false, lastError: null });
  return {
    ok: true,
    status: 'stopped',
    stopped,
    hostname: next.hostname || null,
    note: '隧道已停止；DSH 的 trustedHosts/publicUrl、Cloudflare DNS 记录和 tunnel 不会被删除。',
  };
}

function buildTool({ ctx, manager, stateFile }) {
  const parameters = {
    type: 'object',
    additionalProperties: false,
    properties: {
      action: {
        type: 'string',
        enum: ['enable', 'status', 'disable', 'login'],
        description: 'enable: 用 site 建立并启动远程访问（首次可能返回 login_required 和 authUrl）；status: 查看状态；disable: 停止当前隧道；login: 重新发起 Cloudflare 浏览器授权。',
      },
      site: {
        type: 'string',
        description: '用户自己的公网域名或 HTTPS 网址，例如 https://dsh.example.com。enable 时可省略，沿用上次保存的域名。必须是已接入 Cloudflare 的域名。',
      },
      tunnelName: {
        type: 'string',
        description: 'Cloudflare Tunnel 名称，默认 dsh-mobile-access。一般不用传。',
      },
      overwriteDns: {
        type: 'boolean',
        description: '只有用户确认要覆盖已存在的 DNS 记录时才传 true。默认 false。',
      },
    },
    required: ['action'],
  };
  return {
    name: TOOL_NAME,
    description:
      '为当前 DSH 配置手机/平板远程访问。用户想用手机或平板打开自己的 DSH 公网域名时使用：调用 enable 并传 site（如 https://dsh.example.com）。' +
      '会自动准备 cloudflared、创建/复用 Cloudflare Tunnel、绑定 DNS、把域名加入 DSH trustedHosts 并设置 publicUrl，然后启动隧道。' +
      '首次调用通常会返回 status=login_required 和 authUrl：把 authUrl 给用户在浏览器完成一次 Cloudflare 授权（让用户自己登录并选域名，不要代填凭据），之后再次调用 enable（site 可省略）即可继续。' +
      '用户问状态用 status；要求关掉远程访问用 disable；需要换 Cloudflare 授权用 login。域名必须在 Cloudflare 托管。',
    parameters,
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        properties: {
          ok: { type: 'boolean' },
          status: { type: 'string' },
          message: { type: 'string' },
          publicUrl: { type: 'string' },
          authUrl: { type: 'string' },
          running: { type: 'boolean' },
          warnings: { type: 'array', items: { type: 'string' } },
        },
        required: ['ok', 'status'],
      },
      render(_args, value) {
        if (value === null || value === undefined) return [{ type: 'text', text: '(no output)' }];
        return [{ type: 'text', text: JSON.stringify(value, null, 2) }];
      },
    },
    async execute(args) {
      const input = args && typeof args === 'object' ? args : {};
      const action = input.action;
      try {
        if (action === 'enable') return await handleEnable({ ctx, manager, stateFile, args: input });
        if (action === 'status') return await handleStatus({ ctx, manager, stateFile });
        if (action === 'disable') return await handleDisable({ manager, stateFile });
        if (action === 'login') {
          try {
            await manager.ensureBinary();
            manager.killLogin();
            const { authUrl } = await manager.beginLogin();
            return { ok: true, status: 'login_required', authUrl };
          } catch (error) {
            return { ok: false, status: 'error', message: errorMessage(error) };
          }
        }
        return { ok: false, status: 'error', message: '未知 action；可用: enable, status, disable, login' };
      } catch (error) {
        return { ok: false, status: 'error', message: errorMessage(error) };
      }
    },
    timeoutMs: 180000,
  };
}

async function autoStart({ ctx, manager, stateFile }) {
  const state = await loadState(stateFile);
  if (!state.enabled || !state.hostname) return;
  try {
    if (!(await manager.certExists())) return;
    await manager.ensureBinary();
    const tunnelId = state.tunnelId || (await manager.ensureTunnel(state.tunnelName || DEFAULT_TUNNEL_NAME)).id;
    const localOrigin = getLocalOrigin(ctx);
    await manager.start({ tunnelId, hostname: state.hostname, localOrigin });
    if (state.lastError) await stateUpdate(stateFile, state, { lastError: null });
  } catch (error) {
    await stateUpdate(stateFile, state, { lastError: errorMessage(error) }).catch(() => {});
  }
}

export function apply(ctx) {
  const dataDir = resolveDataDir();
  const stateFile = path.join(dataDir, 'state.json');
  const manager = new TunnelManager({ dataDir });

  ctx.effect(() => ctx.webServer.tapIndex(injectMobileMeta), 'dsh-mobile-access: mobile status-bar meta');

  const tool = buildTool({ ctx, manager, stateFile });
  ctx.effect(() => ctx.tools.register(tool), 'dsh-mobile-access: mobile_access tool');

  ctx.effect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      if (!cancelled) autoStart({ ctx, manager, stateFile }).catch(() => {});
    }, 1500);
    if (typeof timer.unref === 'function') timer.unref();
    return async () => {
      cancelled = true;
      clearTimeout(timer);
      await manager.dispose();
    };
  }, 'dsh-mobile-access: tunnel lifecycle');
}

/** Exported for unit tests and for docs that want the manual fallback text. */
export const __testing = { buildTool, manualDshConfigSnippet };
