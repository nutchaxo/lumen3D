// Regression tests for the tracking-trails, tracking-surface and zstack-browser fixes:
//   - a never-opened z-stack browser survives the workspace JSON round trip;
//   - trails upload only what they draw, and a selection change recolours two cells;
//   - a model without surface variants leaves no state behind;
//   - surface colours are memoised per mesh and the per-mesh caches are bounded.
// Run: node tests/js/test_audit_f50_tracking_tools.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

function load(id, sandbox = {}) {
  let impl = null;
  const ctx = { console, Math, Number, String, Object, Array, Map, Set, WeakMap, JSON, Error, Infinity,
    Float32Array, Int32Array, Uint32Array, Uint8Array, Promise,
    PluginRegistry: { implement: (_id, obj) => { impl = obj; }, syncToolbarButton() {} },
    document: {}, window: {}, ...sandbox };
  vm.createContext(ctx);
  vm.runInContext(readFileSync(path.join(ROOT, `js/modules/tools/${id}/index.js`), 'utf8'), ctx, { filename: id });
  assert.ok(impl, id);
  return impl;
}

// zstack-browser
{
  const z = load('zstack-browser');
  z._ctx = { _state: { zstackActive: false, zstackCurrentSlice: -1 }, iframe: { isIframe: () => false }, viewer: {},
    i18n: { t: (k) => k } };
  z._getDims = () => ({ z: 40, vz: 1 });
  z._cropLo = 0; z._cropHi = Infinity;
  const saved = JSON.parse(JSON.stringify(z.getState()));
  assert.equal(saved.crop[1], null, 'the open end of the crop is explicit');
  z._restoreFields(saved);
  assert.equal(z._cropHi, 39, 'a null crop end restores to the last slice');
  z._restoreFields({ ...saved, crop: [0, 0], mode: 'slice', cursor: null, zstackSlice: 5 });
  assert.equal(z._cropHi, 0, 'a genuine 0 stays 0');
  z._apply = () => {}; z._poseTopDown = () => {};
  z.applySync({ crop: [null, null], sliceTotal: 40, mode: '3d' });
  assert.equal(z._cropLo, 0);
  assert.equal(z._cropHi, 39, 'applySync reads a null end as open');
}

class Attr {
  constructor(a, n) { this.array = a; this.itemSize = n; this.count = a.length / n; this.needsUpdate = false; }
  setUsage() {}
  getX(i) { return this.array[i * 3]; }
  getY(i) { return this.array[i * 3 + 1]; }
  getZ(i) { return this.array[i * 3 + 2]; }
}
class Geo {
  constructor() { this.attributes = {}; this.draw = null; }
  setAttribute(k, a) { this.attributes[k] = a; }
  deleteAttribute(k) { delete this.attributes[k]; }
  setDrawRange(a, b) { this.draw = [a, b]; }
  dispose() {}
}
class Vec { constructor() { this.x = 0; this.y = 0; this.z = 0; } }
class Col {
  constructor() { this.r = 0; this.g = 0; this.b = 0; }
  setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this; }
  setHSL(h) { this.r = h; this.g = h; this.b = h; return this; }
  lerp() { return this; }
}
class Obj {
  constructor() { this.children = []; this.visible = true; }
  add(c) { this.children.push(c); c.parent = this; }
  remove(c) { this.children = this.children.filter(x => x !== c); }
  traverse(fn) { fn(this); this.children.forEach(c => c.traverse(fn)); }
}
const THREE = {
  BufferAttribute: Attr, BufferGeometry: Geo, Vector3: Vec, Color: Col, DynamicDrawUsage: 1,
  LineBasicMaterial: class { dispose() {} },
  LineSegments: class extends Obj { constructor(g, m) { super(); this.geometry = g; this.material = m; } },
  Group: class extends Obj { constructor() { super(); this.scale = { set() {} }; this.position = { set() {} }; } },
  MeshBasicMaterial: class { dispose() {} },
  Plane: class {}
};

// tracking-trails
{
  const t = load('tracking-trails', { THREE });
  const cells = 6, frames = 20;
  const first = new Int32Array(cells), last = new Int32Array(cells).fill(frames - 1);
  const data = { cellTotal: cells, frameCount: frames, firstFrame: first, lastFrame: last, flags: new Uint8Array(cells),
    palette: new Float32Array(cells * 3).fill(0.5), timepoints: null };
  let posCalls = 0, selected = -1;
  const parent = new Obj();
  const T = {
    isAvailable: () => true, getData: () => data, getStyle: () => ({}), getFrame: () => 10, getSelected: () => selected,
    getVolumeObject: () => parent, isStabilized: () => false, triggerRender() {},
    positionObject: (c, f, v) => { posCalls++; v.x = c; v.y = f; v.z = 0; return true; },
    positionUm: (c, f, o, out) => { out[0] = c; out[1] = f; out[2] = 0; return out; },
    isInsideClip: () => true, on: () => () => {}
  };
  t._T = T; t._ctx = { ui: { toast() {} }, i18n: { t: (k) => k } };
  t._active = true;
  t._opts = { length: 3, future: false, opacity: 0.6, colorBy: 'region' };
  t._rebuild();
  const posAttr = t._geometry.attributes.position;
  const drawn = t._geometry.draw[1];
  assert.equal(drawn, cells * 3 * 2, 'three segments per cell');
  assert.equal(posAttr.updateRange.count, drawn * 3, 'only the drawn floats are uploaded');
  assert.ok(t._capacity <= 64 && t._capacity < cells * (frames - 1), 'capacity follows the trail window, not the life span');
  const before = Float32Array.from(t._geometry.attributes.color.array);
  const calls = posCalls;
  selected = 2;
  t._onSelection();
  assert.equal(posCalls, calls, 'a selection change reads no position');
  const after = t._geometry.attributes.color.array;
  const changed = new Set();
  for (let i = 0; i < drawn * 3; i++) if (before[i] !== after[i]) changed.add(Math.floor(i / 3 / 6));
  assert.deepEqual([...changed], [2], 'only the newly selected cell changed colour');
  selected = -1;
  t._onSelection();
  assert.deepEqual(Array.from(t._geometry.attributes.color.array.slice(0, drawn * 3)),
    Array.from(before.slice(0, drawn * 3)), 'deselecting restores the colours');
}

// tracking-surface
{
  const s = load('tracking-surface', { THREE });
  const renderer = { localClippingEnabled: false };
  s._T = { getVolumeObject: () => new Obj(), getAcquisitionSpace: () => ({ min: {}, size: {} }), getRenderer: () => renderer };
  s._ctx = { i18n: { t: (k) => k } };
  const mesh = new Obj();
  mesh.isMesh = true; mesh.name = 'junk'; mesh.geometry = new Geo();
  mesh.geometry.dispose = () => { mesh.disposed = true; };
  const scene = new Obj();
  scene.add(mesh);
  assert.throws(() => s._attach({ scene }), /no surface variant/);
  assert.equal(s._glb, null);
  assert.equal(s._group, null);
  assert.equal(renderer.localClippingEnabled, false, 'clipping untouched');
  assert.ok(mesh.disposed, 'the discarded model is freed');

  const mk = (n) => {
    const m = new Obj();
    m.isMesh = true; m.uuid = `m${n}`; m.geometry = new Geo();
    m.geometry.setAttribute('position', new Attr(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3));
    return m;
  };
  const A = mk(0), B = mk(1), C = mk(2);
  let frame = 0, kernel = 0;
  s._matUniform = { id: 'u' };
  s._matVertex = { id: 'v' };
  s._umMatrix = () => ({ elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] });
  s._T = { getStyle: () => ({}), getFrame: () => frame, isStabilized: () => false,
    getOptions: () => ({ neighborThresholdUm: 30 }), getData: () => ({}) };
  s._opts = { colorMode: 'density', colormap: 'viridis', opacity: 1 };
  s._cellRows = () => ({ n: 1, pos: new Float32Array([0, 0, 0]), region: new Int32Array(1) });
  s._kernelDensity = (d) => { kernel++; d.values.fill(frame + 1); d.values[0] = 0; };
  s._lut = () => new Float32Array(256 * 3);
  s._heavyCap = 2;
  const run = (m, f) => { frame = f; s._colorSig = null; s._colorSurfaces([m]); };
  run(A, 0); run(B, 1); run(A, 0);
  assert.equal(kernel, 2, 'a frame visited again is not recomputed');
  assert.equal(A.material, s._matVertex);
  run(B, 1); run(C, 2);
  assert.equal(s._heavy.size, 2, 'colour caches are capped');
  const evicted = [A, B].filter(m => !s._heavy.has(m));
  assert.equal(evicted.length, 1);
  assert.equal(evicted[0].geometry.attributes.color, undefined, 'the evicted colour attribute is removed');
  assert.ok(s._heavy.has(C) && C.geometry.attributes.color, 'the visible mesh keeps its own');
  const before = kernel;
  run(evicted[0], evicted[0] === A ? 0 : 1);
  assert.equal(kernel, before + 1, 'an evicted mesh is recoloured when shown again');
}
console.log('OK  audit f50 tracking tools');
