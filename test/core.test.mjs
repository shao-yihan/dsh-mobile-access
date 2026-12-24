import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSite,
  normalizeTunnelName,
  portFromOrigin,
  buildTunnelConfig,
  parseTunnelList,
  extractLoginUrl,
  manualDshConfigSnippet,
} from '../src/core.js';
import { injectMobileMeta, MOBILE_META_MARKER } from '../src/mobile-meta.js';

test('normalizeSite accepts bare domains and https URLs', () => {
  assert.deepEqual(normalizeSite('dsh.example.com'), { hostname: 'dsh.example.com', publicUrl: 'https://dsh.example.com' });
  assert.deepEqual(normalizeSite('  https://Dsh.Example.com/  '), { hostname: 'dsh.example.com', publicUrl: 'https://dsh.example.com' });
  assert.deepEqual(normalizeSite('https://a.b.example.co.uk'), { hostname: 'a.b.example.co.uk', publicUrl: 'https://a.b.example.co.uk' });
});

test('normalizeSite rejects unsafe/incomplete input', () => {
  for (const bad of ['', 'localhost', 'http://dsh.example.com', 'https://127.0.0.1', 'https://dsh.example.com/path', 'https://dsh.example.com:8443', 'https://bad_host.example.com', 'https://example.com?x=1']) {
    assert.throws(() => normalizeSite(bad), Error, bad);
  }
});

test('normalizeTunnelName defaults and validates', () => {
  assert.equal(normalizeTunnelName(''), 'dsh-mobile-access');
  assert.equal(normalizeTunnelName(undefined), 'dsh-mobile-access');
  assert.equal(normalizeTunnelName('my-tunnel_1'), 'my-tunnel_1');
  assert.throws(() => normalizeTunnelName('bad name'));
  assert.throws(() => normalizeTunnelName('-bad'));
});

test('portFromOrigin handles http and https', () => {
  assert.equal(portFromOrigin('http://127.0.0.1:52345'), 52345);
  assert.equal(portFromOrigin('https://dsh.example.com'), 443);
  assert.throws(() => portFromOrigin('not a url'));
});

test('buildTunnelConfig creates ingress with host header and final 404', () => {
  const yaml = buildTunnelConfig({
    tunnelId: 'tid-123',
    credentialsFile: 'C:\\Users\\me\\.cloudflared\\tid-123.json',
    localOrigin: 'http://127.0.0.1:51234',
    hostname: 'dsh.example.com',
  });
  assert.match(yaml, /tunnel: "tid-123"/);
  assert.match(yaml, /credentials-file: "C:\\\\Users\\\\me\\\\.cloudflared\\\\tid-123\.json"/);
  assert.match(yaml, /- hostname: "dsh\.example\.com"/);
  assert.match(yaml, /service: "http:\/\/127\.0\.0\.1:51234"/);
  assert.match(yaml, /httpHostHeader: "dsh\.example\.com"/);
  assert.match(yaml, /- service: "http_status:404"/);
});

test('parseTunnelList tolerates arrays, single objects and surrounding logs', () => {
  assert.deepEqual(parseTunnelList('[{"id":"a","name":"n1"},{"id":"b","name":"n2"}]').map((t) => t.id), ['a', 'b']);
  assert.equal(parseTunnelList('INFO blah\n[{"id":"x","name":"n"}]\nbye')[0].id, 'x');
  assert.deepEqual(parseTunnelList('{"id":"only","name":"one"}'), [{ id: 'only', name: 'one', raw: { id: 'only', name: 'one' } }]);
  assert.deepEqual(parseTunnelList('[]'), []);
  assert.deepEqual(parseTunnelList('null\n'), []);
  assert.deepEqual(parseTunnelList('no json here'), []);
});

test('extractLoginUrl prefers the Cloudflare authorization link', () => {
  const out = 'Please open: https://dash.cloudflare.com/argotunnel?aud=&callback=https%3A%2F%2Flogin.cloudflareaccess.org%2Fx\nmore text';
  assert.equal(extractLoginUrl(out), 'https://dash.cloudflare.com/argotunnel?aud=&callback=https%3A%2F%2Flogin.cloudflareaccess.org%2Fx');
  assert.equal(extractLoginUrl('nothing here'), null);
});

test('manualDshConfigSnippet mentions both DSH rows', () => {
  const text = manualDshConfigSnippet('dsh.example.com', 'https://dsh.example.com');
  assert.match(text, /trustedHosts:/);
  assert.match(text, /publicUrl: "https:\/\/dsh\.example\.com"/);
});

test('injectMobileMeta is idempotent and its inline script parses', () => {
  const html = '<html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body></body></html>';
  const once = injectMobileMeta(html);
  assert.ok(once.includes(MOBILE_META_MARKER));
  assert.equal(injectMobileMeta(once), once);
  const match = once.match(/<script[^>]*>([\s\S]*?)<\/script>/);
  assert.ok(match);
  assert.doesNotThrow(() => new Function(match[1]));
  assert.match(match[1], /viewport-fit=cover/);
  assert.match(match[1], /apple-mobile-web-app-status-bar-style/);
  assert.match(match[1], /data-dsh-mobile-access-standalone/);
});
