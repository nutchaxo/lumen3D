// Graphs: the runner posts {op:'init', engine} first when verified engine bytes exist, and
// still builds the worker (no init message, the worker loads its sibling index.js) when
// there is no engine URL; the page computes only when there is no worker script at all.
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
const made = [];
class FakeWorker {
  constructor(url) { this.url = url; this.posted = []; made.push(this); }
  postMessage(m) { this.posted.push(m.op); }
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

async function start(runner) {
  // any call that needs the worker creates it; a rejection is irrelevant here
  try { await Promise.race([runner.compute('k', {}), new Promise(r => setTimeout(r, 5))]); } catch (_) {}
}

// 1. engine URL: init first
{
  made.length = 0;
  const r = G.createWorkerRunner('w.js', { engineUrl: 'blob:verified' });
  assert.equal(r.available, true);
  await start(r);
  assert.equal(made.length, 1, 'one worker');
  assert.equal(made[0].posted[0], 'init', 'init is the first message');
}
// 2. no engine URL, worker URL: worker built, no init
{
  made.length = 0;
  const r = G.createWorkerRunner('w.js', { engineUrl: null });
  assert.equal(r.available, true, 'the runner is available');
  await start(r);
  assert.equal(made.length, 1, 'the worker is created');
  assert.ok(!made[0].posted.includes('init'), 'no init message');
}
// 3. no worker URL: the page computes
assert.equal(G.createWorkerRunner(null, { engineUrl: null }).available, false);

console.log('audit3 p7 graphs runner: ok');
