import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { promises as fs, createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import os from 'node:os';
import path from 'node:path';
import {
  buildTunnelConfig,
  extractLoginUrl,
  parseTunnelList,
} from './core.js';

const execFileP = promisify(execFile);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function executableName() {
  return process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared';
}

export function cloudflaredHome() {
  return path.join(os.homedir(), '.cloudflared');
}

export function cloudflaredCertPath() {
  return path.join(cloudflaredHome(), 'cert.pem');
}

export function cloudflaredCredentialsPath(tunnelId) {
  return path.join(cloudflaredHome(), `${tunnelId}.json`);
}

/** Direct binary downloads (official Cloudflare GitHub release assets). */
export function cloudflaredDownloadUrl(platform = process.platform, arch = process.arch) {
  const key = `${platform}-${arch}`;
  const base = 'https://github.com/cloudflare/cloudflared/releases/latest/download/';
  switch (key) {
    case 'win32-x64': return `${base}cloudflared-windows-amd64.exe`;
    case 'linux-x64': return `${base}cloudflared-linux-amd64`;
    case 'linux-arm64': return `${base}cloudflared-linux-arm64`;
    default: return null;
  }
}

function parseVersionOutput(text) {
  return /cloudflared version/i.test(text || '');
}

/** Try to run a binary from PATH. Returns true when it answers `--version`. */
async function onPath(name) {
  try {
    const { stdout } = await execFileP(name, ['--version'], { timeout: 8000, windowsHide: true, maxBuffer: 1024 * 1024 });
    return parseVersionOutput(stdout);
  } catch {
    return false;
  }
}

/**
 * One manager per plugin activation. It owns at most one `cloudflared tunnel run` child and one
 * pending `cloudflared tunnel login` child. No secrets are ever written to plugin state.
 */
export class TunnelManager {
  constructor({ dataDir }) {
    this.dataDir = dataDir;
    this.binPath = null;
    this.proc = null;
    this.procPid = null;
    this.loginProc = null;
    this.loginUrl = null;
    this.loginOutput = '';
    this.loginError = null;
    this.configPath = null;
    this.logPath = path.join(dataDir, 'cloudflared.log');
    this.configError = null;
  }

  /** Locate an existing cloudflared, or download the official binary for Windows x64 / Linux. */
  async ensureBinary() {
    if (this.binPath) return this.binPath;
    const exe = executableName();
    const candidates = [
      process.env.CLOUDFLARED_BIN,
      path.join(cloudflaredHome(), exe),
      path.join(this.dataDir, 'bin', exe),
    ].filter(Boolean);
    for (const candidate of candidates) {
      try {
        await fs.access(candidate);
        if (await onPath(candidate)) { this.binPath = candidate; return candidate; }
      } catch { /* next */ }
    }
    if (await onPath(exe)) { this.binPath = exe; return exe; }

    const url = cloudflaredDownloadUrl();
    if (!url) {
      throw new Error(
        '未找到 cloudflared。请先安装 Cloudflare 的 cloudflared 并确保它在 PATH 中，' +
        '或设置环境变量 CLOUDFLARED_BIN 指向可执行文件。Windows x64 / Linux 也可以让本插件自动下载。'
      );
    }
    const dir = path.join(this.dataDir, 'bin');
    await fs.mkdir(dir, { recursive: true });
    const target = path.join(dir, exe);
    if (await onPath(target)) { this.binPath = target; return target; }
    const tmp = `${target}.download`;
    let response;
    try {
      response = await fetch(url, { redirect: 'follow' });
    } catch (error) {
      throw new Error(`下载 cloudflared 失败（${url}）：${error?.message || error}`);
    }
    if (!response.ok || !response.body) {
      throw new Error(`下载 cloudflared 失败：HTTP ${response.status}（${url}）`);
    }
    try {
      await pipeline(Readable.fromWeb(response.body), createWriteStream(tmp));
      if (process.platform !== 'win32') await fs.chmod(tmp, 0o755);
      await fs.rename(tmp, target);
    } catch (error) {
      await fs.rm(tmp, { force: true }).catch(() => {});
      throw new Error(`保存 cloudflared 失败：${error?.message || error}`);
    }
    if (!(await onPath(target))) {
      throw new Error('下载的 cloudflared 无法运行。请手动安装 cloudflared 后重试。');
    }
    this.binPath = target;
    return target;
  }

  async run(args, { timeout = 30000, binary } = {}) {
    const bin = binary || await this.ensureBinary();
    try {
      const { stdout, stderr } = await execFileP(bin, args, {
        timeout,
        windowsHide: true,
        maxBuffer: 8 * 1024 * 1024,
      });
      return { stdout: String(stdout || ''), stderr: String(stderr || '') };
    } catch (error) {
      const stdout = String(error?.stdout || '');
      const stderr = String(error?.stderr || '');
      const detail = (stderr || stdout || error?.message || String(error)).trim().split(/\r?\n/).slice(-4).join(' | ');
      throw new Error(`cloudflared ${args[0] || ''} 失败：${detail.slice(0, 500)}`);
    }
  }

  async certExists() {
    try {
      const stat = await fs.stat(cloudflaredCertPath());
      return stat.size > 0;
    } catch {
      return false;
    }
  }

  /** Start `cloudflared tunnel login` in the background and return the URL cloudflared printed. */
  async beginLogin({ timeout = 10000 } = {}) {
    if (this.loginProc && this.loginUrl) return { authUrl: this.loginUrl, reused: true };
    const bin = await this.ensureBinary();
    this.loginProc = null;
    this.loginUrl = null;
    this.loginOutput = '';
    this.loginError = null;
    const child = spawn(bin, ['tunnel', 'login'], {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      env: process.env,
    });
    this.loginProc = child;
    const onData = (chunk) => {
      if (this.loginProc !== child) return;
      this.loginOutput += String(chunk);
      if (this.loginOutput.length > 30000) this.loginOutput = this.loginOutput.slice(-30000);
      if (!this.loginUrl) {
        const url = extractLoginUrl(this.loginOutput);
        if (url) this.loginUrl = url;
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('error', (error) => { if (this.loginProc === child) this.loginError = error; });
    child.on('exit', () => { if (this.loginProc === child) this.loginProc = null; });
    const started = Date.now();
    while (Date.now() - started < timeout) {
      if (this.loginUrl) break;
      if (this.loginProc === null) break;
      await sleep(150);
    }
    if (!this.loginUrl) {
      const detail = (this.loginError?.message || this.loginOutput || '').trim().split(/\r?\n/).slice(-3).join(' | ');
      this.killLogin();
      throw new Error(`cloudflared 没有返回授权链接${detail ? `：${detail.slice(0, 400)}` : ''}`);
    }
    return { authUrl: this.loginUrl };
  }

  killLogin() {
    const p = this.loginProc;
    this.loginProc = null;
    this.loginUrl = null;
    if (p && p.exitCode === null) {
      try { p.kill(); } catch { /* ignore */ }
    }
  }

  async ensureTunnel(name) {
    const list = async () => {
      const { stdout } = await this.run(['tunnel', 'list', '--name', name, '--output', 'json'], { timeout: 30000 });
      return parseTunnelList(stdout).filter((tunnel) => tunnel.name === name);
    };
    let matches = await list();
    if (!matches.length) {
      // Create may print JSON too, but listing again is the authoritative source for the id.
      await this.run(['tunnel', 'create', '--output', 'json', name], { timeout: 45000 });
      matches = await list();
    }
    if (!matches.length) throw new Error(`已创建 tunnel，但列表里找不到 ${name}`);
    const tunnel = matches[0];
    try {
      await fs.access(cloudflaredCredentialsPath(tunnel.id));
    } catch {
      throw new Error(`找不到 tunnel 凭据文件：${cloudflaredCredentialsPath(tunnel.id)}。请确认 cloudflared 登录的账号与创建 tunnel 的账号一致。`);
    }
    return tunnel;
  }

  async routeDns(tunnelId, tunnelName, hostname, { overwriteDns = false } = {}) {
    const args = ['tunnel', 'route', 'dns'];
    if (overwriteDns) args.push('--overwrite-dns');
    args.push(tunnelId || tunnelName, hostname);
    try {
      await this.run(args, { timeout: 45000 });
    } catch (error) {
      if (/exists|already|conflict/i.test(error.message)) {
        throw new Error(`DNS 记录 ${hostname} 已存在。确认要覆盖时请让工具以 overwriteDns=true 重试。原始错误：${error.message}`);
      }
      throw error;
    }
  }

  async writeConfig({ tunnelId, hostname, localOrigin, credentialsFile }) {
    await fs.mkdir(this.dataDir, { recursive: true });
    const text = buildTunnelConfig({
      tunnelId,
      credentialsFile: credentialsFile || cloudflaredCredentialsPath(tunnelId),
      localOrigin,
      hostname,
    });
    this.configPath = path.join(this.dataDir, 'cloudflared.yml');
    await fs.writeFile(this.configPath, text, 'utf8');
    return this.configPath;
  }

  isRunning() {
    return Boolean(this.proc && this.proc.exitCode === null);
  }

  async tailLog(lines = 12, maxChars = 12000) {
    try {
      const text = await fs.readFile(this.logPath, 'utf8');
      return text.slice(-maxChars).trimEnd().split(/\r?\n/).slice(-lines).join('\n');
    } catch {
      return '';
    }
  }

  /** Start cloudflared for a prepared tunnel/config. Returns pid + paths. */
  async start({ tunnelId, hostname, localOrigin, credentialsFile }) {
    await this.stop();
    await this.writeConfig({ tunnelId, hostname, localOrigin, credentialsFile });
    const bin = await this.ensureBinary();
    await fs.mkdir(this.dataDir, { recursive: true });
    const args = ['tunnel', '--config', this.configPath, '--logfile', this.logPath, '--loglevel', 'info', 'run', tunnelId];
    const child = spawn(bin, args, {
      stdio: ['ignore', 'ignore', 'ignore'],
      windowsHide: true,
      env: process.env,
    });
    this.proc = child;
    this.procPid = child.pid;
    let spawnError = null;
    child.on('error', (error) => { spawnError = error; });
    child.on('exit', () => { if (this.proc === child) { this.proc = null; this.procPid = null; } });
    await sleep(2200);
    if (spawnError || child.exitCode !== null) {
      const tail = await this.tailLog(6);
      this.proc = null;
      this.procPid = null;
      throw new Error(`cloudflared 启动失败（退出码 ${child.exitCode ?? '无'}）${tail ? `：\n${tail}` : spawnError ? `：${spawnError.message}` : ''}`);
    }
    return { pid: child.pid, configPath: this.configPath, logPath: this.logPath };
  }

  async stop() {
    const p = this.proc;
    if (!p) return false;
    this.proc = null;
    this.procPid = null;
    if (p.exitCode !== null) return false;
    if (process.platform === 'win32' && p.pid) {
      try { await execFileP('taskkill', ['/PID', String(p.pid), '/T', '/F'], { timeout: 8000, windowsHide: true }); } catch { /* already gone */ }
    } else {
      try { p.kill('SIGTERM'); } catch { /* ignore */ }
      await sleep(350);
      if (p.exitCode === null) { try { p.kill('SIGKILL'); } catch { /* ignore */ } }
    }
    return true;
  }

  async dispose() {
    this.killLogin();
    await this.stop();
  }

}
