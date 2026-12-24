import path from 'node:path';
import os from 'node:os';
import { promises as fs } from 'node:fs';
import { DEFAULT_TUNNEL_NAME } from './core.js';

/** State lives in our own folder under DSH_HOME, never in the user's cordis.patch.yml. */
export function resolveDataDir(env = process.env) {
  const base = env.DSH_HOME || path.join(env.USERPROFILE || env.HOME || os.homedir(), '.dsh');
  return path.join(path.resolve(base), 'mobile-access');
}

export function emptyState() {
  return {
    version: 1,
    hostname: null,
    tunnelName: DEFAULT_TUNNEL_NAME,
    tunnelId: null,
    enabled: false,
    dnsRouted: false,
    updatedAt: null,
    lastError: null,
  };
}

export async function loadState(file) {
  try {
    const raw = await fs.readFile(file, 'utf8');
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return emptyState();
    return { ...emptyState(), ...data };
  } catch {
    return emptyState();
  }
}

export async function saveState(file, state) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  await fs.rename(tmp, file);
}

/** Small helper so a thrown error never loses its nested cause. */
export function errorMessage(error) {
  if (!error) return '未知错误';
  if (typeof error === 'string') return error;
  if (error instanceof Error) {
    const cause = error.cause instanceof Error ? `: ${error.cause.message}` : '';
    return `${error.message}${cause}`;
  }
  try { return JSON.stringify(error); } catch { return String(error); }
}
