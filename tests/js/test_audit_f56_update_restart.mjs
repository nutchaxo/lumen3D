// The restart probe of the Updates tab: an old server that keeps answering with no
// recorded rollback is not a rollback. After the deadline the real progress is read
// again; only a recorded rollback (or a pivot that never landed) says "restored".
//
// Run: node tests/js/test_audit_f56_update_restart.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

function stubEl(id) {
  return { id, value: '', textContent: '', innerHTML: '', style: {}, disabled: false,
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, setAttribute() {}, getAttribute: () => null, remove() {} };
}

function load(health) {
  const els = new Map();
  const el = (id) => { if (!els.has(id)) els.set(id, stubEl(id)); return els.get(id); };
  const env = { now: 1000000, timers: [], statusCalls: 0 };
  let src = readFileSync(path.join(ROOT, 'js/pages/admin/tab-updates.js'), 'utf8')
    .replace(/^import\s[^;]*;/gm, '').replace(/^export\s+(function|const|let|class)/gm, '$1');
  src += `\n;globalThis.__T = { restart: () => pollRestart(), start: (v) => { _targetVersion = v; _startVersion = '1.0.0'; _sawPivot = false; _restartRounds = 0; _updating = true; },
    state: () => ({ polling: _polling, updating: _updating, msg: typeof _progress.msg === 'function' ? _progress.msg() : _progress.msg }) };`;
  const FakeDate = class extends Date { static now() { return env.now; } };
  const ctx = vm.createContext({
    console, JSON, Math, Number, Array, Object, String, Boolean, Promise, RegExp, Date: FakeDate,
    setTimeout: (fn, ms) => { env.timers.push({ fn, ms }); return env.timers.length; }, clearTimeout() {},
    API_ADMIN: 'api/admin.php', Utils: {}, t: (k, d) => d,
    escHtml: (v) => String(v ?? ''),
    apiFetch: async (url) => { if (/update_status/.test(url)) env.statusCalls++; return { phase: 'download', pct: 30, running: true }; },
    apiFetchStatus: async () => ({ ok: false }), toast() {}, el, refreshIcons() {},
    renderReleaseNotesTree: () => '', describeStaleCode: () => null,
    fetchPluginUpdates: async () => ({ configured: true, list: [] }), runPluginUpdates: async () => ({}), updateAffordance: () => '',
    document: { querySelectorAll: () => [] }, location: { reload() { env.reloaded = true; } },
    fetch: async () => ({ ok: true, json: async () => health }),
  });
  vm.runInContext(src, ctx, { filename: 'tab-updates.js' });
  return { T: ctx.__T, env };
}

const flush = () => new Promise((r) => setImmediate(r));
async function runPast(h) {
  h.T.restart();
  await flush();
  h.env.now += 121000;
  for (let i = 0; i < 40 && h.env.timers.length; i++) { const { fn } = h.env.timers.shift(); fn(); await flush(); }
}

{
  const h = load({ ok: true, web: '1.0.0' });
  h.T.start('2.0.0');
  await runPast(h);
  assert.ok(!/La nouvelle version n'a pas démarré/.test(h.T.state().msg), 'no rollback is announced for an update still running');
  assert.ok(h.env.statusCalls >= 1, 'the real progress is read again');
  assert.equal(h.env.reloaded, undefined, 'no reload');
}

{
  const h = load({ ok: true, web: '1.0.0', lastUpdate: { phase: 'rolled_back' } });
  h.T.start('2.0.0');
  await runPast(h);
  assert.match(h.T.state().msg, /restauration automatique/, 'a recorded rollback is reported');
}

console.log('test_audit_f56_update_restart: OK');
