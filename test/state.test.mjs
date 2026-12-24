import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { emptyState, loadState, saveState, resolveDataDir, errorMessage } from '../src/state.js';
import { ensureDshHostConfig } from '../src/dsh-config.js';

test('state round-trip and corrupt-file fallback', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-mobile-access-state-'));
  const file = path.join(dir, 'state.json');
  try {
    assert.deepEqual(await loadState(file), emptyState());
    const state = { ...emptyState(), hostname: 'dsh.example.com', tunnelId: 'abc', enabled: true };
    await saveState(file, state);
    assert.deepEqual(await loadState(file), state);
    await fs.writeFile(file, '{broken json', 'utf8');
    assert.equal((await loadState(file)).enabled, false);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('resolveDataDir follows DSH_HOME and falls back to ~/.dsh', () => {
  assert.equal(resolveDataDir({ DSH_HOME: 'D:/x/.dsh' }).endsWith(path.join('mobile-access')), true);
  assert.equal(resolveDataDir({ HOME: '/home/me' }), path.join(path.resolve('/home/me'), '.dsh', 'mobile-access'));
});

test('errorMessage keeps nested cause text', () => {
  const error = new Error('outer', { cause: new Error('inner') });
  assert.equal(errorMessage(error), 'outer: inner');
  assert.equal(errorMessage('plain'), 'plain');
});

test('ensureDshHostConfig edits trustedHosts and publicUrl through configEditor', async () => {
  const entries = [
    { id: 'include:connection', name: '@deepseek-ai/dsh-client-connection' },
    { id: 'include:web-runtime', name: '@deepseek-ai/dsh-web-app' },
    { id: 'dsh-mobile-access', name: 'dsh-mobile-access' },
  ];
  const values = {
    'include:connection': { trustedHosts: ['old.example.com'] },
    'include:web-runtime': { publicUrl: 'https://old.example.com', openBrowser: false },
  };
  const edits = [];
  const editor = {
    entries: () => entries,
    async edit(entry, change) {
      edits.push(entry.id);
      values[entry.id] = change(values[entry.id] || {}, {});
    },
  };
  const ctx = { get: (name) => (name === 'configEditor' ? editor : undefined) };
  const warnings = await ensureDshHostConfig({ ctx, hostname: 'dsh.example.com', publicUrl: 'https://dsh.example.com' });
  assert.deepEqual(warnings, []);
  assert.deepEqual(values['include:connection'].trustedHosts, ['old.example.com', 'dsh.example.com']);
  assert.equal(values['include:web-runtime'].publicUrl, 'https://dsh.example.com');
  assert.equal(values['include:web-runtime'].openBrowser, false);

  // Running it again must not duplicate the trusted hostname.
  await ensureDshHostConfig({ ctx, hostname: 'dsh.example.com', publicUrl: 'https://dsh.example.com' });
  assert.deepEqual(values['include:connection'].trustedHosts, ['old.example.com', 'dsh.example.com']);
});

test('ensureDshHostConfig returns manual snippet when configEditor is missing', async () => {
  const warnings = await ensureDshHostConfig({ ctx: { get: () => undefined }, hostname: 'dsh.example.com', publicUrl: 'https://dsh.example.com' });
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /trustedHosts:/);
});
