import { manualDshConfigSnippet } from './core.js';
import { errorMessage } from './state.js';

function findEntry(entries, packageName, patchSuffix) {
  return entries.find((entry) => entry && (
    entry.name === packageName ||
    String(entry.id || '').endsWith(`:${patchSuffix}`) ||
    String(entry.id || '') === patchSuffix
  ));
}

/**
 * Make the new public hostname acceptable to DSH's own gateway and advertised URL.
 * Uses the official config editor service when present. Returns human-readable warnings on failure;
 * the tunnel can still be started, but the caller must pass those warnings to the user.
 */
export async function ensureDshHostConfig({ ctx, hostname, publicUrl }) {
  const warnings = [];
  let editor;
  try { editor = typeof ctx.get === 'function' ? ctx.get('configEditor') : undefined; } catch { editor = undefined; }
  if (!editor || typeof editor.entries !== 'function' || typeof editor.edit !== 'function') {
    warnings.push(`没有找到 DSH 配置编辑器，未能自动信任新域名。请手动添加：\n${manualDshConfigSnippet(hostname, publicUrl)}`);
    return warnings;
  }
  let entries = [];
  try { entries = editor.entries() || []; } catch (error) {
    warnings.push(`读取 DSH 配置失败：${errorMessage(error)}\n${manualDshConfigSnippet(hostname, publicUrl)}`);
    return warnings;
  }

  const connection = findEntry(entries, '@deepseek-ai/dsh-client-connection', 'connection');
  if (!connection) {
    warnings.push(`没有找到 connection 配置行，未能自动添加 trustedHosts。请手动添加：\n${manualDshConfigSnippet(hostname, publicUrl)}`);
  } else {
    try {
      await editor.edit(connection, (current) => {
        const existing = current.trustedHosts;
        if (existing !== undefined && existing !== null && !Array.isArray(existing)) {
          throw new Error('trustedHosts 不是数组，未自动修改');
        }
        const list = Array.isArray(existing) ? existing : [];
        if (list.includes(hostname)) return current;
        return { ...current, trustedHosts: [...list, hostname] };
      });
    } catch (error) {
      warnings.push(`未能把 ${hostname} 加入 DSH trustedHosts：${errorMessage(error)}\n${manualDshConfigSnippet(hostname, publicUrl)}`);
    }
  }

  const webRuntime = findEntry(entries, '@deepseek-ai/dsh-web-app', 'web-runtime');
  if (webRuntime) {
    try {
      await editor.edit(webRuntime, (current) => {
        if (current.publicUrl === publicUrl) return current;
        return { ...current, publicUrl };
      });
    } catch (error) {
      warnings.push(`未能设置 DSH 的 publicUrl：${errorMessage(error)}\n${manualDshConfigSnippet(hostname, publicUrl)}`);
    }
  } else {
    warnings.push(`没有找到 web-runtime 配置行，未能设置 publicUrl（${publicUrl}）。`);
  }

  return warnings;
}

/** Message for the "already configured" case, useful in docs and tool results. */
export function manualConfigHint(hostname, publicUrl) {
  return manualDshConfigSnippet(hostname, publicUrl);
}
