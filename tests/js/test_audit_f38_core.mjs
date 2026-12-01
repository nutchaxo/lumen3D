// Regression checks: SliceCompositor histogram cache follows raw.version, SVRManager
// VRAM table takes the smaller variant, the sandbox bootstrap survives a sync throw
// in init()/activate() and the state payload is bounded without a full stringify.
// Run: node tests/js/test_audit_f38_core.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { loadModule, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
const THREE = require('../../js/vendor/three.min.js');

const SC = loadModule('js/core/slice-compositor.js', 'SliceCompositor', { THREE });
const raw = { data: new Uint8Array(4 * 4 * 4), width: 4, height: 4, version: 1 };
raw.data[0] = 200;
const h1 = SC.histograms(raw, 16);
assert.equal(h1[0].total, 1);
raw.data[4] = 100;
assert.equal(SC.histograms(raw, 16)[0].total, 1, 'same version: cached');
raw.version = 2;
assert.equal(SC.histograms(raw, 16)[0].total, 2, 'version bump: recomputed');

const SVR = loadModule('js/core/svr-manager.js', 'SVRManager', { THREE, window: {}, self: {}, setTimeout, clearTimeout });
assert.equal(SVR.vramForModel('AMD Radeon RX 580 Series'), 4);
assert.equal(SVR.vramForModel('AMD Radeon RX 590'), 8);
assert.equal(SVR.vramForModel('Intel(R) Arc(TM) A770 Graphics'), 8);

const src = readFileSync(path.join(ROOT, 'js/core/plugin-sandbox.js'), 'utf8').split(String.fromCharCode(13)).join('');
assert.ok(src.includes('new Promise(function (r) { r(impl && impl.init && impl.init()); })'));
assert.ok(src.includes('new Promise(function (r) { r(impl && impl.activate && impl.activate()); })'));
assert.ok(src.includes('_boundedJsonSize('));

// Run the bounded-size helper in isolation.
const m = src.match(/function _boundedJsonSize[\s\S]*?\n  }\n/);
const bounded = new Function(m[0] + '; return _boundedJsonSize;')();
const L = 256 * 1024;
assert.ok(bounded({ count: 7 }, L) <= L);
assert.equal(bounded('x'.repeat(300 * 1024), L), Infinity);
assert.equal(bounded(new Map(), L), Infinity);
let deep = {}; const top = deep;
for (let i = 0; i < 80; i++) { deep.a = {}; deep = deep.a; }
assert.equal(bounded(top, L), Infinity);
const tDense = Date.now();
assert.equal(bounded(new Array(1e6).fill(1), L), Infinity);
assert.ok(Date.now() - tDense < 100);
assert.ok(bounded({ at: new Date() }, L) <= L);
const t0 = Date.now();
assert.equal(bounded(new Array(1e8), L), Infinity);
assert.ok(Date.now() - t0 < 50);
console.log('test_audit_f38_core: ok');
