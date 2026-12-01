// Viewer2D: pinch hand-off, load-state order, restored view clamp.
// Run: node tests/js/test_audit_f58_viewer2d.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

function boot(size = { w: 800, h: 600 }) {
  const listeners = {};
  const ctx2d = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ width: 10 })), set: (t, k, v) => { t[k] = v; return true; } });
  const canvas = {
    width: 0, height: 0, clientWidth: size.w, clientHeight: size.h,
    getContext: () => ctx2d,
    addEventListener: (type, fn) => { listeners[type] = fn; },
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    setPointerCapture() {}, parentElement: {}, toBlob: (cb) => cb({ size: 1 })
  };
  const images = [];
  class FakeImage {
    constructor() { this.complete = false; this.naturalWidth = 0; this.naturalHeight = 0; images.push(this); }
    removeAttribute() {}
    decode() {
      return new Promise((resolve, reject) => { this._settle = (ok, w = 640) => { this.naturalWidth = w; this.naturalHeight = w * 0.75; this.complete = true; ok ? resolve() : reject(new Error('decode')); }; });
    }
  }
  const sandbox = {
    console, setTimeout, clearTimeout, Image: FakeImage, Math, Number, Object, Promise, JSON, Map, Set, Array,
    window: { devicePixelRatio: 1 },
    document: { createElement: () => ({ getContext: () => ctx2d, width: 0, height: 0 }) },
    ResizeObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame: () => 1,
    getComputedStyle: () => ({ backgroundColor: '#123' }),
    ToolManager: { current: () => 'navigate' }
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(readFileSync(path.join(ROOT, 'js/workers/pixel-ops-2d.js'), 'utf8') + '\n;globalThis.PixelOps2D = PixelOps2D;', ctx);
  vm.runInContext(readFileSync(path.join(ROOT, 'js/viewers/2d-viewer.js'), 'utf8') + '\n;globalThis.__V = Viewer2D;', ctx);
  const V = ctx.__V;
  V.init(canvas);
  return { V, canvas, listeners, images };
}
const flush = () => new Promise(r => setImmediate(r));
const ev = (id, x, y) => ({ pointerId: id, clientX: x, clientY: y, button: 0, pointerType: 'touch', type: 'pointerup' });

// pan after a pinch continues from the finger that stays
{
  const { V, listeners } = boot();
  V.load({ previewUrl: 'p', nativeUrl: 'n', width: 4000, height: 3000, pixelSizeUm: 2 }).catch(() => {});
  listeners.pointerdown(ev(1, 100, 100));
  listeners.pointerdown(ev(2, 400, 300));
  listeners.pointermove(ev(2, 450, 300));
  listeners.pointerup(ev(1, 100, 100));
  const before = V.getView();
  listeners.pointermove(ev(2, 455, 300));
  const after = V.getView();
  assert.ok(Math.abs((after.tx - before.tx) - 5) < 1e-9, 'a 5 px drag moves the view 5 px');
  assert.ok(Math.abs(after.ty - before.ty) < 1e-9);
}

// preview landing after a native failure keeps the error
{
  const { V, images } = boot();
  const states = [];
  V.onLoadState(s => states.push(s));
  const loaded = V.load({ previewUrl: 'p', nativeUrl: 'n', width: 4000, height: 3000, pixelSizeUm: 2 });
  loaded.catch(() => {});
  images[1]._settle(false);
  await loaded.catch(() => {});
  images[0]._settle(true, 640);
  await flush();
  assert.deepEqual(states, ['loading', 'error', 'nativeError']);
}

// restored view cannot leave the photograph off screen
{
  const { V } = boot({ w: 600, h: 400 });
  V.load({ previewUrl: 'p', nativeUrl: 'n', width: 3000, height: 4000, pixelSizeUm: 2 }).catch(() => {});
  const s = V.getView().scale;
  V.setView({ scale: s, tx: 5000, ty: 0 });
  assert.ok(V.getView().tx <= 600 - 48 + 1e-9, 'part of the image stays in the viewport');
  V.setView({ scale: s, tx: -9000, ty: -9000 });
  const v = V.getView();
  assert.ok(v.tx + 3000 * s >= 48 - 1e-9 && v.ty + 4000 * s >= 48 - 1e-9);
  V.setView({ scale: s, tx: 100, ty: 20 });
  assert.equal(V.getView().tx, 100, 'an on-screen view is untouched');
}
// a physical view keeps its exact centre even when it lies outside the photograph
{
  const { V } = boot({ w: 600, h: 400 });
  V.load({ previewUrl: 'p', nativeUrl: 'n', width: 3000, height: 4000, pixelSizeUm: 2 }).catch(() => {});
  const pv = { umPerCss: 4, centerUm: { x: 90000, y: 0 } };
  V.setPhysicalView(pv);
  const back = V.getPhysicalView();
  assert.ok(Math.abs(back.centerUm.x - 90000) < 1e-6, 'centre outside the image is kept');
}
console.log('ok');
