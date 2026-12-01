// A frame that throws still closes its GPU timer query, so the watchdog queue keeps draining.
//
// Run: node tests/js/test_audit_f27_gpu_timer.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
const REAL_THREE = require('../../js/vendor/three.min.js');
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function makeWorld(viewerSource = read('js/viewers/volume-viewer.js')) {
  const gl = {
    NO_ERROR: 0, RENDERER: 0x1f01,
    getError: () => 0, getExtension: (n) => (n === 'EXT_disjoint_timer_query_webgl2' ? { TIME_ELAPSED_EXT: 0x88bf, GPU_DISJOINT_EXT: 0x8fbb } : null), getParameter: (p) => (p === 0x1f01 ? 'Test GPU' : null),
    isContextLost: () => false,
    QUERY_RESULT_AVAILABLE: 1, QUERY_RESULT: 2,
    createQuery: () => ({}), deleteQuery() {},
    beginQuery() { gl.calls.push('begin'); }, endQuery() { gl.calls.push('end'); },
    getQueryParameter: () => true,
    calls: [],
  };
  const canvas = {
    style: {}, clientWidth: 800, clientHeight: 600,
    parentElement: { clientWidth: 800, clientHeight: 600, style: {} },
    addEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
  };
  const stats = { renders: 0, fail: null };
  let renderTarget = null;
  const renderer = {
    domElement: canvas,
    capabilities: { max3DTextureSize: 256, isWebGL2: true, maxTextureSize: 4096 },
    properties: { get: () => ({}), remove() {} },
    state: { bindTexture() {}, bindFramebuffer() {} },
    getContext: () => gl,
    setSize() {}, setPixelRatio(r) { this._pr = r; }, getPixelRatio() { return this._pr || 1; },
    setClearColor() {}, getClearColor(c) { return c; }, getClearAlpha() { return 1; },
    getSize(v) { return v.set(800, 600); },
    getRenderTarget() { return renderTarget; }, setRenderTarget(t) { renderTarget = t; },
    clear() {}, dispose() {},
    render() {
      stats.renders++;
      if (stats.fail) throw new Error(stats.fail);
    },
  };
  const THREE = Object.assign({}, REAL_THREE, { WebGLRenderer: function WebGLRenderer() { return renderer; } });
  const errors = [];
  const ctx = vm.createContext({
    console: { log() {}, warn() {}, error: (...a) => errors.push(a), info() {} },
    setTimeout, clearTimeout, Promise, URL, Map, Set, WeakMap, Uint8Array, Float64Array, Int32Array, ArrayBuffer,
    AbortController, DOMException, CustomEvent, MessageChannel,
    THREE, window: { devicePixelRatio: 1, addEventListener() {}, dispatchEvent: () => true },
    performance: { now: () => Date.now() },
    navigator: { hardwareConcurrency: 1, deviceMemory: 8 },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    requestAnimationFrame: (cb) => setTimeout(() => cb(Date.now()), 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    document: {
      getElementById: (id) => (id === 'webgl-canvas' ? canvas : null),
      createElement: () => ({ getContext: () => ({}) }),
    },
  });
  vm.runInContext(read('js/core/svr-manager.js'), ctx, { filename: 'svr-manager.js' });
  vm.runInContext(viewerSource + '\n;globalThis.__VV = VolumeViewer;', ctx, { filename: 'volume-viewer.js' });
  return { VV: ctx.__VV, stats, errors, gl };
}


const W = makeWorld();
W.VV.init('webgl-canvas');
async function settle() {
  let last = -1;
  for (let i = 0; i < 100 && W.stats.renders !== last; i++) { last = W.stats.renders; await sleep(100); }
  await sleep(100);
}
await settle();
W.stats.fail = 'frame boom';
W.gl.calls.length = 0;
W.VV.setMeasurements([]);
await sleep(80);
const begins = W.gl.calls.filter(c => c === 'begin').length;
const ends = W.gl.calls.filter(c => c === 'end').length;
assert.ok(begins > 0, 'frames began a timer query');
assert.equal(ends, begins, 'every begun query is ended even when the frame throws');
console.log('gpu timer closed on a throwing frame: OK');
