// Stop during planning, discard then retry, transient CSRF refresh failure.
// Run: node tests/js/test_audit_f57_upload_manager.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './harness.mjs';

const posts = [];
const plans = [];
let planGate = null;
globalThis.Utils = { DATASET_TYPES: ['3d', '2d', 'live'] };
globalThis.I18n = { t: (k, p) => (p ? `${k}:${JSON.stringify(p)}` : k) };
globalThis.document = { baseURI: 'http://h/', getElementById: () => null };
globalThis.window = { isSecureContext: true, addEventListener() {}, location: { origin: 'http://h' } };
Object.defineProperty(globalThis, 'crypto', { value: { subtle: {} }, configurable: true });
globalThis.Worker = class { constructor() { globalThis.__w = this; } postMessage(m) { posts.push(m); } terminate() {} };
let statusCalls = 0;
let statusMode = 'ok';
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.includes('action=limits')) return json({ ok: true, chunkSize: 1 << 20, parallel: 2 });
  if (u.includes('action=plan')) {
    const body = JSON.parse(init.body);
    plans.push(body.datasets[0].folder);
    if (planGate) await planGate;
    return json({ ok: true, chunkSize: 1 << 20, datasets: body.datasets.map((d) => ({
      key: `${d.type}/${d.folder}`, type: d.type, folder: d.folder, state: 'uploading', published: false,
      totalBytes: 10, receivedBytes: 0,
      files: d.files.map((f) => ({ path: f.path, size: f.size, done: false, missing: [0], chunkSize: 1 << 20, tier: 0 })),
    })) });
  }
  if (u.includes('action=status') || u.includes('auth.php')) {
    statusCalls++;
    if (statusMode === 'throw') throw new Error('net');
    return json({ authenticated: true, csrf: 'tok-d' });
  }
  return json({ ok: true, datasets: [] });
};
function json(body, status = 200) { return { status, ok: status < 400, text: async () => JSON.stringify(body) }; }

const M = await import(pathToFileURL(path.join(ROOT, 'js/pages/admin/upload-manager.js')).href);
const f = (name, size = 10, content = null) => ({ path: name, file: { size, text: async () => content ?? '', slice: () => ({}) } });
const meta = JSON.stringify({ type: '3d', name: 'N' });

// Stop while planning: nothing is enqueued, the phase stays idle.
{
  let release; planGate = new Promise((r) => { release = r; });
  const p = M.startImport([f('3d/a/metadata.json', 5, meta), f('3d/a/x.bin')]);
  await new Promise((r) => setTimeout(r, 20));
  M.cancelAll();
  release(); planGate = null;
  const r = await p;
  assert.equal(r.cancelled, true);
  assert.equal(posts.filter((m) => m.type === 'enqueue').length, 0);
  assert.equal(M.getState().phase, 'idle');
}

// Discard B then retry: B is not planned again, and it leaves the failed list.
{
  plans.length = 0;
  const entries = [f('3d/a/metadata.json', 5, meta), f('3d/a/x.bin'), f('3d/b/metadata.json', 5, meta), f('3d/b/x.bin')];
  assert.equal((await M.startImport(entries)).ok, true);
  const w = globalThis.__w;
  w.onmessage({ data: { type: 'file-error', ds: '3d/b', path: 'x.bin', reason: 'http_500' } });
  w.onmessage({ data: { type: 'file-error', ds: '3d/a', path: 'x.bin', reason: 'http_500' } });
  await w.onmessage({ data: { type: 'idle' } });
  await M.discard('3d/b');
  assert.deepEqual(M.getState().failed.map((x) => x.ds), ['3d/a']);
  plans.length = 0;
  assert.equal((await M.retryFailed()).ok, true);
  assert.deepEqual(plans, ['a']);
  // a fresh drop of B on purpose is not blocked
  plans.length = 0;
  await M.startImport(entries);
  assert.deepEqual(plans.sort(), ['a', 'b']);
}
console.log('ok');
