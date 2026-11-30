// Pause during scan/plan survives the enqueue. Run: node tests/js/test_audit2_r13_pause.mjs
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
  M.pause();
  release(); planGate = null;
  const r = await p;
  assert.equal(r.ok, true);
  const enq = posts.filter((m) => m.type === 'enqueue');
  assert.equal(enq.length, 1);
  assert.equal(enq[0].paused, true);
  assert.equal(M.getState().phase, 'paused');
  assert.equal(posts.filter((m) => m.type === 'resume').length, 0);
  M.cancelAll();
}

// Without a pause request the transfer starts running.
{
  posts.length = 0;
  const r = await M.startImport([f('3d/c/metadata.json', 5, meta), f('3d/c/x.bin')]);
  assert.equal(r.ok, true);
  assert.equal(posts.filter((m) => m.type === 'enqueue')[0].paused, false);
  assert.equal(M.getState().phase, 'uploading');
  M.cancelAll();
}
console.log('ok');
