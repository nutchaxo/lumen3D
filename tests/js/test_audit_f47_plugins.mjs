// chunk-debug signature / z-stack mode / clip pruning, figure-panel deferred export, graphs engine worker init.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

function loadImpl(rel, sandbox) {
  let impl = null;
  const ctx = vm.createContext({ console, setTimeout, clearTimeout, requestAnimationFrame() {}, document: {}, window: {}, ...sandbox,
    PluginRegistry: { implement(id, o) { impl = o; } } });
  vm.runInContext(readFileSync(path.join(ROOT, rel), 'utf8'), ctx, { filename: rel });
  return impl;
}

class V3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  dot(o) { return this.x * o.x + this.y * o.y + this.z * o.z; }
  clone() { return new V3(this.x, this.y, this.z); }
}
const THREE = { Vector3: V3 };
let basePath = 'bricks/t000/', level = 2;
const cd = loadImpl('js/modules/tools/chunk-debug/index.js', {
  THREE,
  BrickLoader: { getBasePath: () => basePath },
  VolumeViewer: { getPlaneSpec: () => ({}), getActiveLevel: () => ({ level }) }
});
cd._ctx = { _state: {}, dataset: { getMeta: () => ({ dimensions: { z: 10 } }) } };
cd._currentQuality = () => 'q';
const sig0 = cd._stateSignature();
basePath = 'bricks/t001/';
assert.notEqual(cd._stateSignature(), sig0, 'mount change changes the signature');
const sig1 = cd._stateSignature();
level = 1;
assert.notEqual(cd._stateSignature(), sig1, 'level change changes the signature');

cd._planeBasis = (n) => ({ u: new V3(1, 0, 0), v: new V3(0, 1, 0) });
cd._ctx._state = { zstackActive: true, zstackCurrentSlice: -1 };
assert.equal(cd._sliceMode().type, 'box', '3D notch mode shows the boxes');
cd._ctx._state = { zstackActive: true, zstackCurrentSlice: 4, zstackSliceRange: { lo: 2, hi: 6 } };
const m = cd._sliceMode();
assert.ok(m.h > 0 && Math.abs(m.d - (-0.05)) < 1e-9);
assert.ok(Math.abs(m.h - 0.25) < 1e-9);
const s1 = cd._stateSignature();
cd._ctx._state.zstackSliceRange = { lo: 1, hi: 7 };
assert.notEqual(cd._stateSignature(), s1, 'thickness change changes the signature');

// clip pruning: null shapes exactly when the full clip is null
const boxes = [];
for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) boxes.push({ localMin: new V3(i / 6 - .5, j / 6 - .5, -.5), localMax: new V3((i + 1) / 6 - .5, (j + 1) / 6 - .5, .5) });
for (const nrm of [new V3(0, 0, 1), new V3(1, 1, 0.3)]) {
  const len = Math.hypot(nrm.x, nrm.y, nrm.z); nrm.x /= len; nrm.y /= len; nrm.z /= len;
  for (const d of [0, 0.2, 0.9]) for (const h of [0, 0.1]) {
    const mode = { type: 'slice', n: nrm, d, h, u: new V3(1, 0, 0), v: new V3(0, 1, 0) };
    cd._chunks = boxes.map(b => ({ ...b }));
    cd._buildShapes(mode);
    cd._chunks.forEach((c, i) => {
      const full = h > 0 ? cd._clipBoxBySlab(boxes[i].localMin, boxes[i].localMax, mode)
        : cd._thinSliceShape(boxes[i].localMin, boxes[i].localMax, mode);
      assert.equal(!!c.corners, !!full, `pruning matches full clip n=${nrm.x} d=${d} h=${h} #${i}`);
      if (full) assert.equal(c.corners.length, full.corners.length);
    });
  }
}

// figure-panel: export survives a close before the encode ends
{
  const fp = loadImpl('js/modules/tools/figure-panel/index.js', { ExportManager: null });
  let cb = null, saved = null;
  const ctx = vm.createContext({});
  fp._result = { count: 3, canvas: { toBlob(f) { cb = f; } } };
  const g = { ExportManager: { downloadBlob: (b, n) => { saved = n; } } };
  // run _exportPng with ExportManager in scope
  const fn = vm.runInNewContext('(' + fp._exportPng.toString().replace(/^_exportPng/, 'function') + ')', g);
  fn.call(fp);
  fp._result = null;
  cb({});
  assert.equal(saved, 'figure_panel_3.png');
}

// graphs worker: init loads the given engine, ops before init fall back to index.js
{
  const src = readFileSync(path.join(ROOT, 'js/modules/tools/graphs/engine-worker.js'), 'utf8');
  const imported = [], posted = [];
  const self = { GraphsEngine: { compute: () => 'ok' }, postMessage: (m) => posted.push(m) };
  vm.runInNewContext(src, { self, importScripts: (u) => imported.push(u), console });
  self.onmessage({ data: { op: 'init', engine: 'blob:x' } });
  self.onmessage({ data: { id: 1, op: 'load', key: 'k', table: { cols: {} } } });
  assert.deepEqual(imported, ['blob:x']);
  const self2 = { postMessage() {} }; const imp2 = [];
  vm.runInNewContext(src, { self: self2, importScripts: (u) => imp2.push(u), console });
  self2.onmessage({ data: { id: 1, op: 'load', key: 'k', table: {} } });
  assert.deepEqual(imp2, ['index.js']);
}
console.log('ok');
