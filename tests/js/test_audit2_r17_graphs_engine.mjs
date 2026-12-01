// Graphs: a worker whose engine fails to load breaks the runner for good, so the
// page computes the query itself on the second attempt.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

const DIR = path.join(ROOT, 'js/modules/tools/graphs');
const SHARED = {
  console, Math, Number, String, Object, Array, Map, Set, WeakMap, JSON, Error, Date, Promise, Symbol, RegExp,
  ArrayBuffer, Float32Array, Float64Array, Int32Array, Int16Array, Uint8Array, Uint8ClampedArray, Uint16Array, Uint32Array,
  setTimeout, clearTimeout
};
const quiet = { ...console, error() {} };

function startWorker(post) {
  const ctx = { ...SHARED, console: quiet, postMessage: post };
  ctx.self = ctx;
  ctx.importScripts = (file) => {
    if (file.startsWith('blob:')) throw new Error('blocked by CSP');
    vm.runInContext(readFileSync(path.join(DIR, file), 'utf8'), ctx);
  };
  vm.createContext(ctx);
  vm.runInContext(readFileSync(path.join(DIR, 'engine-worker.js'), 'utf8'), ctx);
  return ctx;
}
const log = { created: 0, ops: [], inits: [] };
class FakeWorker {
  constructor() {
    log.created++;
    this.ctx = startWorker((m) => setTimeout(() => this.onmessage && this.onmessage({ data: structuredClone(m) }), 0));
  }
  postMessage(msg, transfer) {
    const data = structuredClone(msg, { transfer: transfer || [] });
    log.ops.push(data.op);
    if (data.op === 'init') log.inits.push(data.engine);
    setTimeout(() => this.ctx.onmessage({ data }), 0);
  }
  terminate() {}
}
let impl = null;
const ctx = {
  ...SHARED, AbortController, structuredClone, Worker: FakeWorker,
  PluginRegistry: { implement: (_i, o) => { impl = o; }, syncToolbarButton() {}, getModule: () => null },
  window: {}, document: { documentElement: { getAttribute: () => null } },
  Utils: { trustedTargetOrigin: () => 'http://x', isTrustedMessageOrigin: () => true }
};
vm.createContext(ctx);
vm.runInContext(readFileSync(path.join(DIR, 'index.js'), 'utf8'), ctx);
const G = impl;
const t = (k) => k;

const dims = { x: 4, y: 2, z: 3 };
let reads = 0;
const mkCtx = () => ({
  dataset: { getMeta: () => ({ type: '3d', name: 'E', dimensions: { c: 1 }, channels: [{ name: 'DAPI' }] }), getId: () => '3d/E' },
  data: {
    info: () => ({ channels: 1 }),
    levels: () => [{ level: 0, dims, voxelSize: { x: 2, y: 2, z: 2 } }],
    readRegion: async () => { reads++; return { dims, data: [Uint8Array.from({ length: 24 }, (_, i) => i)] }; }
  }
});
const runner = G.createWorkerRunner('w.js', { engineUrl: 'blob:verified-index' });
const provider = G.createProvider(mkCtx(), t, { runner });
const r = await provider.compute('voxels', { x: 'z', y: ['ch_dapi'], agg: 'mean' });
assert.ok(r.series && r.series.length > 0, 'computed on the page');
assert.deepEqual(log.inits, ['blob:verified-index'], 'the verified bytes were handed to the worker');
assert.equal(runner.available, false, 'a failed engine init breaks the runner');
assert.equal(reads, 2, 'the volume was read again for the page-side attempt');
console.log('audit2 r17 graphs engine: ok');
