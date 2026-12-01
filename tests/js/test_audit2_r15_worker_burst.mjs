// A decode-worker script that never loads must cost a bounded number of worker starts,
// however many times the pool is rebuilt (hosts ban on request bursts); an onProgress
// callback that throws must not reject a batch that planned nothing.
//
// Run: node tests/js/test_audit2_r15_worker_burst.mjs
import assert from 'node:assert/strict';
import { loadModule } from './harness.mjs';

let starts = 0;
const timers = [];
class DeadWorker {
  constructor() {
    starts++;
    setImmediate(() => this.onerror && this.onerror({ message: 'load failed', preventDefault() {} }));
  }
  terminate() {}
  postMessage() {}
}
const BL = loadModule('js/core/brick-loader.js', 'BrickLoader', {
  Worker: DeadWorker,
  document: { createElement: () => ({ getContext: () => ({}) }) },
  navigator: { hardwareConcurrency: 9 },
  performance: { now: () => Date.now() },
  window: {},
  AbortController: globalThis.AbortController,
  DOMException: globalThis.DOMException,
  setTimeout: (fn, ms) => { timers.push(fn); return timers.length; },
  clearTimeout: () => {},
  fetch: async () => ({ ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) })
});
BL.configure({ decodeWorkers: 8 });
BL.init('DATA_WEB/3d/R/bricks', {
  levels: [{ level: 0, dimensions: { x: 64, y: 64, z: 64 }, brickSize: 64, chunks: [{ id: '0_0_0' }] }],
  channels: 1,
  brickTransport: { encoding: 'raw-u8', mode: 'packs', brickToPack: {} }
});
const flush = () => new Promise(r => setImmediate(r));
for (let i = 0; i < 3; i++) await flush();
const first = starts;
assert.ok(first <= 8 * 4, `first wave ${first}`);
// Simulate many recovery timer firings: after the cap, no further worker is started.
for (let round = 0; round < 10; round++) {
  const due = timers.splice(0);
  for (const fn of due) fn();
  for (let i = 0; i < 4; i++) await flush();
}
assert.ok(starts <= first + 8, `starts ${starts} after rebuilds (first wave ${first})`);
assert.ok(starts <= 8 * 2 + 8, `worker starts bounded, got ${starts}`);

// onProgress throwing on an empty batch
let completed = false;
const res = await BL.loadBrickTasks([], { onProgress: () => { throw new Error('boom'); }, onComplete: () => { completed = true; } });
assert.ok(res && res.summary, 'batch resolves');
assert.ok(completed, 'onComplete still called');
console.log(`worker starts bounded (${starts}), throwing onProgress contained: OK`);
