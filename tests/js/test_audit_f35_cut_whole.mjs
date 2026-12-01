// A host without Range support answers every read with the whole pack: one loadCutBricks
// call over more packs than the retained-body cap fetches each pack once.
// Run: node tests/js/test_audit_f35_cut_whole.mjs
import assert from 'node:assert/strict';
import { loadModule } from './harness.mjs';

const slots = 6;
const index = new Uint8Array(28 + 10 * slots);
const idv = new DataView(index.buffer);
index.set([76, 66, 73, 88]);
idv.setUint16(4, 1, true); idv.setUint16(6, 1, true); idv.setUint16(8, 1, true);
idv.setUint32(12, slots, true); idv.setUint32(16, 1, true); idv.setUint32(20, 1, true);
for (let i = 0; i < slots; i++) { const e = 28 + 10 * i; idv.setUint16(e, i, true); idv.setUint32(e + 2, 0, true); idv.setUint32(e + 6, 4106, true); }

const pack = new Uint8Array(4106);
new DataView(pack.buffer).setUint32(0, 4096, true);
new DataView(pack.buffer).setUint32(4, 10, true);

const manifest = {
  schema: 'iribhm-bricks-v5',
  levels: [{ level: 0, dimensions: { x: 600 * slots, y: 300, z: 64 } }],
  index: { columns: { ll: { url: 'index/ll.bin', sha256: 'a'.repeat(64) } }, cuts: [{ url: 'index/cuts0.bin', bytes: index.length, sha256: 'b'.repeat(64) }] }
};

const counts = new Map();
const fetchImpl = async (url) => {
  const rel = String(url).split('/bricks/')[1].split('?')[0];
  if (rel === 'index/cuts0.bin') return { ok: true, status: 200, headers: { get: () => '' }, arrayBuffer: async () => index.slice().buffer };
  counts.set(rel, (counts.get(rel) || 0) + 1);
  return { ok: true, status: 200, headers: { get: () => '' }, arrayBuffer: async () => pack.slice().buffer };
};

const CS = loadModule('js/core/cut-store.js', 'CutStore', {
  fetch: fetchImpl, URL, Blob: globalThis.Blob, DOMException, OffscreenCanvas: undefined, createImageBitmap: undefined,
  AbortController: globalThis.AbortController
});
const tree = CS.open('DATA_WEB/3d/F/bricks', manifest);
const list = Array.from({ length: slots }, (_, i) => ({ cx: 8 * i, cy: 0, cz: 0 }));
try { await tree.loadCutBricks(0, 0, 64, list, {}); } catch { /* the 10-byte bodies do not decode; only the traffic matters */ }
assert.equal(counts.size, slots);
for (const [rel, n] of counts) assert.equal(n, 1, `${rel} fetched ${n} times`);
assert.ok(tree.wholeCount() <= 4, 'bodies trimmed once the call ended');
console.log('ok');
