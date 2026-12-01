// An error body from update_preflight must never be rendered as a compat report.
// Run: node tests/js/test_audit_f56_preflight_error.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

async function run(reply) {
  const els = new Map();
  const mk = (id) => ({ id, value: '', textContent: '', innerHTML: '', style: {}, disabled: false,
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, setAttribute() {}, getAttribute: () => null, remove() {} });
  const el = (id) => { if (!els.has(id)) els.set(id, mk(id)); return els.get(id); };
  const toasts = [];
  let src = readFileSync(path.join(ROOT, 'js/pages/admin/tab-updates.js'), 'utf8')
    .replace(/^import\s[^;]*;/gm, '').replace(/^export\s+(function|const|let|class)/gm, '$1');
  src = src.replace(/^function render\(/m, 'function __render(');
  src += `;function render() {} globalThis.__T = { start: () => startPreflight(), pf: () => _preflight, setCheck: (c) => { _check = c; } };`;
  const ctx = vm.createContext({ console, JSON, Math, Number, Array, Object, String, Boolean, Date, Promise, RegExp,
    setTimeout() { return 1; }, clearTimeout() {}, API_ADMIN: 'api/admin.php',
    Utils: { formatFileSize: String, formatDate: String }, t: (k, d) => d || k,
    escHtml: (v) => String(v ?? ''), apiFetch: async () => reply, apiFetchStatus: async () => null,
    toast: (m, k) => toasts.push([m, k]), el, document: { getElementById: el, querySelector: () => null },
    window: {}, localStorage: { getItem: () => null, setItem() {} } });
  vm.runInContext(src, ctx);
  ctx.__T.setCheck({ latest: '9.9.9' });
  await ctx.__T.start();
  return { pf: ctx.__T.pf(), toasts, btn: el('btn-update') };
}

for (const bad of [{ error: 'internal_error' }, {}, { target: '1.0.0' }, null]) {
  const r = await run(bad);
  assert.equal(r.pf, null);
  assert.equal(r.toasts.length, 1);
  assert.equal(r.btn.disabled, false);
}
const ok = await run({ target: '9.9.9', ok: [], blocking: [], willQuarantine: [] });
assert.ok(ok.pf);
console.log('ok');
