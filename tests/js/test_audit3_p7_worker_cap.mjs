// The pool-wide stop-respawning cap of BrickLoader counts only worker scripts that never
// loaded (an 'error' event before the first message); timeouts / OOM deaths of workers
// that did answer keep the per-slot replacement without shrinking the pool.
// Run: node tests/js/test_audit3_p7_worker_cap.mjs
import assert from 'node:assert/strict';
import { loadModule } from './harness.mjs';

function build(mode) {
  const state = { starts: 0, workers: [], timers: [] };
  class W {
    constructor() {
      state.starts++;
      state.workers.push(this);
      if (mode === 'dead') setImmediate(() => this.onerror && this.onerror({ message: 'load failed', preventDefault() {} }));
    }
    terminate() {}
    postMessage() {}
  }
  const BL = loadModule('js/core/brick-loader.js', 'BrickLoader', {
    Worker: W,
    document: { createElement: () => ({ getContext: () => ({}) }) },
    navigator: { hardwareConcurrency: 9 },
    performance: { now: () => Date.now() },
    window: {},
    AbortController: globalThis.AbortController,
    DOMException: globalThis.DOMException,
    setTimeout: (fn) => { state.timers.push(fn); return state.timers.length; },
    clearTimeout: () => {},
    fetch: async () => ({ ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) })
  });
  BL.configure({ decodeWorkers: 8 });
  BL.init('DATA_WEB/3d/R/bricks', {
    levels: [{ level: 0, dimensions: { x: 64, y: 64, z: 64 }, brickSize: 64, chunks: [{ id: '0_0_0' }] }],
    channels: 1,
    brickTransport: { encoding: 'raw-u8', mode: 'packs', brickToPack: {} }
  });
  return state;
}
const flush = () => new Promise(r => setImmediate(r));

// 1. scripts that never load: bounded starts, pool suspended
{
  const st = build('dead');
  for (let i = 0; i < 4; i++) await flush();
  const first = st.starts;
  for (let r = 0; r < 6; r++) { for (const f of st.timers.splice(0)) f(); for (let i = 0; i < 4; i++) await flush(); }
  assert.ok(st.starts <= first + 8, `script-load failures stop the respawning (${st.starts} starts, first wave ${first})`);
}

// 2. workers that answered once and then die with an 'error' event: replaced each time, pool never suspended
{
  const st = build('live');
  await flush();
  assert.equal(st.starts, 8, 'pool of 8 started');
  // every worker answers a (stray) message first, so none is a script-load failure
  for (const w of st.workers.slice()) w.onmessage({ data: { type: 'NOOP' } });
  // 8 ordinary deaths on 8 different slots, more than the cap of 3
  for (let i = 0; i < 8; i++) st.workers[i].onerror({ message: 'oom', preventDefault() {} });
  await flush();
  assert.equal(st.starts, 16, 'each healthy slot is replaced once');
  // the rebuild still fills a pool that lost a slot: no suspension
  for (const w of st.workers.slice(8)) w.onmessage({ data: { type: 'NOOP' } });
  for (let i = 8; i < 16; i++) st.workers[i].onerror({ message: 'oom', preventDefault() {} });
  await flush();
  assert.equal(st.starts, 24, 'ordinary deaths keep being replaced; the pool is not shrunk for good');
}
console.log('audit3 p7 worker cap: ok');
