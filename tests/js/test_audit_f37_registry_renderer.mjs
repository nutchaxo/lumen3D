// Plugin registry: ids are unique across placements and a JSON error body from
// api/plugins is not an empty vouched set. Page renderer: one synchronous render pass
// builds the token map once, and {constructor} stays verbatim.
// Run: node tests/js/test_audit_f37_registry_renderer.mjs
import assert from 'node:assert/strict';
import { loadModule } from './harness.mjs';

const doc = { createElement: () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {} }, dataset: {}, setAttribute() {}, appendChild() {} }),
  querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, body: { appendChild() {} } };

// ── duplicate ids across placements ─────────────────────────────────────────────
{
  const PR = loadModule('js/core/plugin-registry.js', 'PluginRegistry', {
    document: doc, window: {}, TextDecoder, I18n: { t: (k) => k, translateDOM() {} },
    fetch: async () => ({ ok: false, status: 404, json: async () => ({}) }),
  });
  await PR.loadModules('js/modules', ['tools/dup', 'channels/dup']);
  const q = PR.getQuarantined ? PR.getQuarantined() : [];
  const dup = [...q].find((e) => e.path === 'channels/dup');
  assert.ok(dup && dup.reason === 'duplicate-id', 'the later placement of a repeated id is quarantined');
  assert.ok(![...q].some((e) => e.path === 'tools/dup' && e.reason === 'duplicate-id'), 'the first one is not');
}

// ── a JSON error body does not revoke ───────────────────────────────────────────
{
  let intervalFn = null;
  let health = { trustEpoch: 1 };
  let mode = 'initial';
  const killed = [];
  const meta = { id: 'sbx', name: 'Sbx', placement: 'tools', subtype: 'action', path: 'tools/sbx', trust: { tier: 'sandboxed', hash: 'h', files: [] } };
  const PR = loadModule('js/core/plugin-registry.js', 'PluginRegistry', {
    document: doc, window: {}, TextDecoder, I18n: { t: (k) => k, translateDOM() {} }, CSS: { escape: (s) => s },
    setInterval: (fn) => { intervalFn = fn; return 1; }, clearInterval() {},
    PluginTrust: { evaluate: async () => ({ tier: 'sandboxed', hash: 'h', caps: [], bytes: new Uint8Array() }) },
    PluginSandbox: { spawn: async () => ({ init() {}, activate() {}, deactivate() {} }), isSandboxed: () => true, kill: (id, why) => killed.push([id, why]) },
    fetch: async (url) => {
      if (url === 'api/plugins') {
        if (mode === 'error') return { ok: false, status: 500, json: async () => ({ error: 'internal_error' }) };
        if (mode === 'error200') return { ok: true, status: 200, json: async () => ({ error: 'internal_error' }) };
        return { ok: true, json: async () => ({ trustEpoch: 1, plugins: mode === 'initial' ? [meta] : [] }) };
      }
      if (url === 'api/health') return { ok: true, json: async () => health };
      return { ok: false, status: 404, json: async () => ({}) };
    },
  });
  const paths = await PR.discover('js/modules');
  await PR.loadModules('js/modules', paths);
  PR.startTrustWatch(10);
  health = { trustEpoch: 2 };
  mode = 'error'; await intervalFn();
  mode = 'error200'; await intervalFn();
  assert.deepEqual(killed, [], 'an error body kills nothing');
  mode = 'empty'; await intervalFn();
  assert.deepEqual(killed, [['sbx', 'revoked']], 'a genuine empty list still revokes, on the next poll');
}

// ── token map built once per synchronous render ─────────────────────────────────
{
  let calls = 0;
  const R = loadModule('js/core/page-renderer.js', 'PageRenderer', {
    document: {}, window: {}, navigator: {},
    InstanceConfig: { tokens: () => { calls++; return { brand: 'Lumen' }; } },
    PageVars: { tokens: () => ({ year: '2026' }) },
  });
  const out = [];
  for (let i = 0; i < 20; i++) out.push(R.lv(`{brand} ${i} {year} {constructor}`));
  assert.equal(calls, 1, 'one token map for the whole pass');
  assert.equal(out[3], 'Lumen 3 2026 {constructor}', 'tokens resolve and inherited names stay verbatim');
  await Promise.resolve();
  R.lv('{brand}');
  assert.equal(calls, 2, 'a later pass sees fresh values');
}
console.log('audit f37 registry/renderer: OK');
