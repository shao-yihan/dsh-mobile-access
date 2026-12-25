import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { apply } from '../index.js';

test('client.js targets only core DSH selectors', async () => {
  const source = await fs.readFile(new URL('../client.js', import.meta.url), 'utf8');
  const css = source.slice(source.indexOf('const css = `'), source.lastIndexOf('`;'));
  const classes = [...css.matchAll(/\.([A-Za-z][\w-]*)/g)].map((match) => match[1]);
  assert.ok(classes.length > 0);
  // Allowed prefixes are the DSH core UI modules this plugin deliberately styles.
  const corePrefix = /^(?:mP3x-q|an3WzG|V4vHZW|GRgSLq|wtg9ga|AnXs9G|acoR2W)_/;
  const foreign = [...new Set(classes.filter((name) => !corePrefix.test(name)))];
  assert.deepEqual(foreign, [], `non-core class selectors found: ${foreign.join(', ')}`);
});

test('apply registers mobile_access + head meta and status/disable work without configuration', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-mobile-access-plugin-'));
  const previousHome = process.env.DSH_HOME;
  process.env.DSH_HOME = dir;
  const cleanups = [];
  const tools = [];
  let tapIndex = null;
  const ctx = {
    effect(fn) {
      const dispose = fn();
      if (typeof dispose === 'function') cleanups.push(dispose);
      return dispose;
    },
    webServer: {
      tapIndex(fn) { tapIndex = fn; return () => {}; },
      getOrigin() { return 'http://127.0.0.1:12345'; },
    },
    tools: {
      register(tool) { tools.push(tool); return () => {}; },
    },
    get() { return undefined; },
  };
  try {
    apply(ctx);
    assert.equal(tools.length, 1);
    const tool = tools[0];
    assert.equal(tool.name, 'mobile_access');
    assert.deepEqual(tool.parameters.required, ['action']);
    assert.ok(tool.parameters.properties.action.enum.includes('enable'));

    const html = '<html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body></body></html>';
    const tapped = tapIndex(html);
    assert.match(tapped, /data-dsh-mobile-access-meta/);
    assert.equal(tapIndex(tapped), tapped);

    const status = await tool.execute({ action: 'status' }, {});
    assert.equal(status.ok, true);
    assert.equal(status.status, 'stopped');
    assert.equal(status.enabled, false);
    assert.equal(status.localOrigin, 'http://127.0.0.1:12345');

    const bad = await tool.execute({ action: 'enable', site: 'localhost' }, {});
    assert.equal(bad.ok, false);
    assert.equal(bad.status, 'error');
    assert.match(bad.message, /localhost|公网域名/);

    const disabled = await tool.execute({ action: 'disable' }, {});
    assert.equal(disabled.ok, true);
    assert.equal(disabled.status, 'stopped');

    const unknown = await tool.execute({ action: 'nope' }, {});
    assert.equal(unknown.ok, false);
    assert.equal(unknown.status, 'error');

    const state = JSON.parse(await fs.readFile(path.join(dir, 'mobile-access', 'state.json'), 'utf8'));
    assert.equal(state.enabled, false);
    assert.equal(state.hostname, null);
  } finally {
    for (const dispose of cleanups.reverse()) {
      try { await dispose(); } catch { /* ignore */ }
    }
    if (previousHome === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previousHome;
    await fs.rm(dir, { recursive: true, force: true });
  }
});
