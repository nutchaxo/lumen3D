// Graphs plugin: neighbour counts as an engine descriptor, tight MSD buffers, strict missing columns.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

let impl = null;
const sandbox = {
  console, Math, Number, String, Object, Array, Map, Set, JSON, Error, Date, Promise, Symbol, RegExp, Intl,
  Float32Array, Float64Array, Int32Array, Int16Array, Uint8Array, Uint8ClampedArray, Uint16Array, Uint32Array,
  AbortController, setTimeout, clearTimeout, Blob, atob,
  PluginRegistry: { implement: (_id, obj) => { impl = obj; }, syncToolbarButton() {} },
  window: {}, document: { documentElement: { getAttribute: () => null } },
  Utils: { trustedTargetOrigin: () => 'http://x', isTrustedMessageOrigin: () => true }
};
vm.createContext(sandbox);
vm.runInContext(readFileSync(path.join(ROOT, 'js/modules/tools/graphs/index.js'), 'utf8'), sandbox, { filename: 'graphs/index.js' });
const G = impl;
const { Engine } = G;

// 1. A neighbour descriptor resolved by the engine gives the counts of neighbourColumn.
{
  let seed = 7;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const N = 400, F = 4, r = 40;
  const frame = new Uint16Array(N), x = new Float32Array(N), y = new Float32Array(N), z = new Float32Array(N);
  for (let i = 0; i < N; i++) { frame[i] = i % F; x[i] = rnd() * 300; y[i] = rnd() * 300; z[i] = rnd() * 100; }
  const want = G.neighbourColumn({ tracking: { getOptions: () => ({ neighborThresholdUm: r }) } }, { N, F, obs: { cols: { frame, x, y, z } } });
  const table = { id: 'obs', n: N, cols: { frame, x, y, z }, lazy: { neighbors: { fill: 'neighbors', radius: r, F } }, vars: [] };
  const got = Engine.colOf(table, 'neighbors');
  assert.deepEqual(Array.from(got), Array.from(want));
}

// 2. msdRows buffers hold exactly the rows.
{
  const NC = 3, F = 10;
  const rowStart = Uint32Array.from([0, 3, 4, 9]);
  const frame = Uint16Array.from([0, 1, 2, 5, 0, 1, 2, 3, 4]);
  const n = 9;
  const mk = () => new Float32Array(n).fill(1);
  const tr = { NC, F, dt: 1, rowStart, obs: { cols: { frame, x: mk(), y: mk(), z: mk(), region: new Int16Array(n) } } };
  const m = G.msdRows(tr);
  for (const k of ['lag', 'msd', 'region', 'cell']) assert.equal(m[k].buffer.byteLength, m.n * m[k].BYTES_PER_ELEMENT, k);
}

// 3. A requested column that does not exist is refused, never counted as 0.
{
  const table = { id: 't', n: 3, cols: { a: Float32Array.from([1, 2, 3]) }, vars: [{ id: 'a', label: 'a', kind: 'num' }, { id: 'b', label: 'b', kind: 'num' }] };
  assert.throws(() => Engine.compute(table, { x: 'a', y: ['b'], agg: 'mean' }), (e) => e.code === 'NO_VARIABLE');
}
console.log('ok');
