// Compare drawer: a newer compute supersedes the round still waiting on a silent panel.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

const DIR = path.join(ROOT, 'js/modules/tools/graphs');
const t = (k, p) => (p ? `${k}:${JSON.stringify(p)}` : k);
const tick = () => new Promise(r => setTimeout(r, 0));
const settle = async (n = 20) => { for (let i = 0; i < n; i++) await tick(); };

let impl = null;
const sb = {
  console, Math, Number, String, Object, Array, Map, Set, WeakMap, JSON, Error, Date, Promise, Symbol, RegExp,
  ArrayBuffer, Float32Array, Float64Array, Int32Array, Int16Array, Uint8Array, Uint8ClampedArray, Uint16Array, Uint32Array,
  AbortController, structuredClone, setTimeout, clearTimeout, setInterval, clearInterval,
  PluginRegistry: { implement: (_id, obj) => { impl = obj; }, syncToolbarButton() {}, getModule: () => ({ meta: { _path: 'js/modules/tools/graphs' } }) },
  window: {}, document: { documentElement: { getAttribute: () => null } },
  Utils: { trustedTargetOrigin: () => 'http://x', isTrustedMessageOrigin: () => true }
};
vm.createContext(sb);
vm.runInContext(readFileSync(path.join(DIR, 'index.js'), 'utf8'), sb, { filename: 'graphs/index.js' });
const G = impl;
assert.ok(G);

const dims = { x: 4, y: 2, z: 3 };
const vol = () => { const A = new Uint8Array(24), B = new Uint8Array(24); for (let i = 0; i < 24; i++) { A[i] = Math.floor(i / 8) * 10; B[i] = 255 - A[i]; } return [A, B]; };
const panelCtx = () => ({
  i18n: { getLanguage: () => 'en' },
  dataset: { getMeta: () => ({ type: '3d', name: 'E', dimensions: { c: 2 }, channels: [{ name: 'DAPI' }, { name: 'GFP' }] }), getId: () => '3d/E' },
  data: { info: () => ({ channels: 2 }), levels: () => [{ level: 0, dims, voxelSize: { x: 2, y: 2, z: 2 } }], readRegion: () => Promise.resolve({ dims, data: vol() }) }
});
const provider = G.createProvider(panelCtx(), t);
const description = JSON.parse(JSON.stringify(provider.describe()));
description.lang = 'en';

const computes = { 0: [], 1: [] };
const boxes = {
  '[data-g="controls"]': { innerHTML: '' }, '[data-g="status"]': { textContent: '', style: {} },
  '[data-g="notes"]': { innerHTML: '' }, '[data-g="plot"]': { id: 'plot' }
};
const root = { innerHTML: '', querySelector: (sel) => boxes[sel] || null, addEventListener() {}, removeEventListener() {} };
const Plotly = { react: async () => {}, purge() {} };
sb.window.Plotly = Plotly; sb.Plotly = Plotly;
let drawerDef = null;
const hostCtx = {
  context: 'compare',
  i18n: { t, getLanguage: () => 'en' },
  panels: {
    list: () => [{ index: 0, id: '3d/E', name: 'A', ready: true, failed: false }, { index: 1, id: '3d/F', name: 'B', ready: true, failed: false }],
    onChange: () => () => {},
    request: (index, type, payload) => {
      if (payload.op === 'describe') return Promise.resolve({ ok: true, description });
      if (payload.op === 'compute') {
        computes[index].push(payload);
        if (index === 0) return computes[0].length === 1 ? new Promise(() => {}) : Promise.resolve({ ok: false, code: 'NO_DATA' });
        return provider.compute(payload.table, payload.spec).then(result => ({ ok: true, result, key: 'k' + computes[1].length }));
      }
      return Promise.resolve({ ok: false });
    }
  },
  ui: { addDrawer: (def) => { drawerDef = def; return { el: root, open: () => def.onToggle(true), close: () => def.onToggle(false), setTitle() {}, remove() {} }; } }
};
const self = Object.assign(Object.create(G), { _t: t, _mode: 'compare', _open: false, _ctx: hostCtx });
G._initHost.call(self, hostCtx);
assert.ok(drawerDef && self._host);

// Intercept the host's compute through the ui it builds.
self._host.setOpen(true);
await settle();
assert.equal(computes[0].length, 1, 'round 1 asked panel A');
const firstB = computes[1].length;
self._host.ui.redraw();
await settle();
assert.ok(computes[0].length >= 2, 'round 2 is sent at once, without waiting for the silent panel');
assert.ok(computes[1].length > firstB, 'and panel B receives it');
assert.ok(self._host.ui.getLast(), 'the newer round resolved with the other panel result');
assert.ok(!/err_/.test(boxes['[data-g="status"]'].textContent), 'the abandoned round left no error');
assert.equal(computes[1].length, 2, 'each round asked panel B once');
self._host.dispose();
console.log('graphs f22 round: ok');
