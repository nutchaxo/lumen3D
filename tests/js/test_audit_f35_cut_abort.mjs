// loadCutBricks: when one pack read fails, the reads of the other packs stop and deliver
// nothing, and the original error (not an AbortError) is what the caller sees.
// Run: node tests/js/test_audit_f35_cut_abort.mjs
import assert from 'node:assert/strict';
import { loadModule } from './harness.mjs';

const tick = () => new Promise((r) => setTimeout(r, 0));

// One-level LBIX: 1 channel, 2 × 1 × 1 super-blocks; slot i -> pack i, offset 0, length 4106.
const slots = 2;
const index = new Uint8Array(28 + 10 * slots);
const idv = new DataView(index.buffer);
index.set([76, 66, 73, 88]);
idv.setUint16(4, 1, true); idv.setUint16(6, 1, true); idv.setUint16(8, 1, true);
idv.setUint32(12, 2, true); idv.setUint32(16, 1, true); idv.setUint32(20, 1, true);
for (let i = 0; i < slots; i++) { const e = 28 + 10 * i; idv.setUint16(e, i, true); idv.setUint32(e + 2, 0, true); idv.setUint32(e + 6, 4106, true); }

// Each pack: a 4096-byte record table whose first entry is { off 4096, len 10 }, then 10 bytes.
const pack = new Uint8Array(4106);
new DataView(pack.buffer).setUint32(0, 4096, true);
new DataView(pack.buffer).setUint32(4, 10, true);

const manifest = {
  schema: 'iribhm-bricks-v5',
  levels: [{ level: 0, dimensions: { x: 600, y: 300, z: 64 } }],
  index: { columns: { ll: { url: 'index/ll.bin', sha256: 'a'.repeat(64) } }, cuts: [{ url: 'index/cuts0.bin', bytes: index.length, sha256: 'b'.repeat(64) }] }
};

let gateOpen = false;
const gateWaiters = [];
const brickSignals = [];
const log = [];
const fetchImpl = async (url, init = {}) => {
  const rel = String(url).split('/bricks/')[1].split('?')[0];
  const range = init.headers?.Range;
  if (rel === 'index/cuts0.bin') return { ok: true, status: 200, headers: { get: () => '' }, arrayBuffer: async () => index.slice().buffer };
  const [a, b] = range.slice(6).split('-').map(Number);
  const brickRead = a === 4096;
  if (brickRead) log.push(rel);
  if (brickRead && rel.includes('p00000')) return { ok: false, status: 503, headers: { get: () => '' }, arrayBuffer: async () => new ArrayBuffer(0) };
  if (brickRead) {
    brickSignals.push(init.signal);
    if (!gateOpen) await new Promise((r) => gateWaiters.push(r));
  }
  return { ok: true, status: 206, headers: { get: () => '' }, arrayBuffer: async () => pack.slice(a, b + 1).buffer };
};

const CS = loadModule('js/core/cut-store.js', 'CutStore', {
  fetch: fetchImpl, URL, Blob: globalThis.Blob, DOMException, OffscreenCanvas: undefined, createImageBitmap: undefined,
  AbortController: globalThis.AbortController
});
const tree = CS.open('DATA_WEB/3d/F/bricks', manifest);

const delivered = [];
const caller = new AbortController();
const p = tree.loadCutBricks(0, 0, 64, [{ cx: 0, cy: 0, cz: 0 }, { cx: 8, cy: 0, cz: 0 }],
  { signal: caller.signal, onBrick: (b) => delivered.push(b) });
await assert.rejects(p, (err) => {
  assert.notEqual(err.name, 'AbortError', 'the original failure, not an abort');
  assert.match(err.message, /HTTP 503/);
  return true;
});
await tick();
assert.equal(brickSignals.length, 1, 'the second pack was being read');
assert.ok(brickSignals[0].aborted, 'its read was aborted by the failure');
assert.ok(!caller.signal.aborted, 'the caller\'s own signal is untouched');
gateOpen = true;
gateWaiters.splice(0).forEach((r) => r());
await tick(); await tick();
assert.equal(delivered.length, 0, 'nothing delivered after the rejection');
console.log('loadCutBricks aborts sibling reads on failure: OK');
