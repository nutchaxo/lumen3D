// Compare host: a restored workspace boots volume panels without their saved quality
// (capped by it afterwards), a level picked inside a panel is pinned, and a panel that
// announces timeEcho:false has its re-scrubbed frame relayed through the real SYNC_TIME path.
//
// Run: node tests/js/test_audit_h30_compare_quality_sync.mjs
import assert from 'node:assert/strict';
import { loadModule } from './harness.mjs';

const L = (name) => loadModule('js/pages/compare-policy.js', name);
const CompareQuality = L('CompareQuality');
const CompareTimeSync = L('CompareTimeSync');
const ComparePanelRpc = L('ComparePanelRpc');
const PanelResources = (() => { try { return loadModule('js/core/panel-resources.js', 'PanelResources'); } catch (_) { return null; } })();

const stub = () => {
  const fn = function () {};
  const target = { dataset: {}, style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, children: [], hidden: false };
  return new Proxy(fn, {
    get: (_, k) => {
      if (k in target) return target[k];
      if (k === 'then' || k === Symbol.toPrimitive) return undefined;
      if (k === 'querySelectorAll') return () => [];
      if (k === 'addEventListener' || k === 'removeEventListener') return () => {};
      return stub();
    },
    set: (_, k, v) => { target[k] = v; return true; },
    apply: () => stub(),
  });
};

const posted = [];
const wins = new Map();
const frames = new Map();
const document = {
  addEventListener() {}, getElementById: () => stub(), querySelector: () => null, querySelectorAll: () => [],
  createElement: () => {
    const el = stub();
    el.querySelector = (sel) => {
      if (sel === 'iframe.viewer-frame') {
        const index = Number(/panel-(\d+)/.exec(el.id)?.[1]);
        const win = { postMessage: (m) => posted.push({ index, m }), location: { href: 'http://x/viewer.html' } };
        wins.set(index, win);
        const handlers = {};
        const frame = { dataset: {}, style: {}, contentWindow: win, handlers, addEventListener(t, f) { handlers[t] = f; }, removeEventListener() {}, set src(v) {}, get src() { return ''; } };
        frames.set(index, frame);
        return frame;
      }
      return stub();
    };
    return el;
  },
  body: stub(),
};
const catalog = { 'live/a': { id: 'live/a', type: 'live', name: 'A' }, 'live/b': { id: 'live/b', type: 'live', name: 'B' }, '2d/c': { id: '2d/c', type: '2d', name: 'C' } };
const Utils = {
  isTrustedMessageOrigin: () => true, trustedTargetOrigin: () => 'https://lab.example', escapeHtml: s => String(s),
  datasetPage: () => 'viewer.html', datasetUrl: () => 'viewer.html',
};
const sandbox = {
  window: { location: { origin: 'https://lab.example', search: '' }, addEventListener() {}, postMessage() {}, lucide: null },
  document, Utils, requestAnimationFrame: () => {}, setTimeout: () => 0, clearTimeout() {},
  Catalog: { getById: id => catalog[id] || null }, ComparePanelRpc, CompareQuality, CompareTimeSync,
  I18n: { t: k => k }, PanelResources, console: { ...console, warn() {} },
  URLSearchParams, Date, Math, Number, Object, Array, Map, Set, Promise,
};
const QRANK = { '256x256': 0, '512x512': 1, '1024x1024': 2, '2048x2048': 3, native: 5 };
const CompareApp = loadModule('js/pages/compare.js', 'CompareApp', sandbox);
assert.equal(typeof CompareApp.applyWorkspaceState, 'function');

const volState = { viewer: { qualityMode: '512x512', camera: { x: 1 } }, qualityMode: 'native' };
CompareApp.applyWorkspaceState({ panels: ['live/a', 'live/b'], iframeStates: [volState, { viewer: { qualityMode: '1024x1024' } }], quality: 'auto' });
assert.ok(volState.viewer.qualityMode === '512x512' && volState.qualityMode === 'native', 'the saved object itself is not mutated');

for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
const [ia, ib] = [...frames.keys()];
assert.ok(ia !== undefined && ib !== undefined, 'two panels were added');
const stateOf = (i) => { frames.get(i).handlers.load?.(); return posted.filter(p => p.index === i && p.m.type === 'APPLY_WORKSPACE_STATE').pop()?.m.state; };
const sa = stateOf(ia);
assert.ok(sa, 'the volume panel gets its restored state');
assert.equal(sa.viewer.qualityMode, undefined, 'viewer.qualityMode is not handed to a volume panel');
assert.equal(sa.qualityMode, undefined, 'top-level qualityMode is not handed to a volume panel');
assert.deepEqual(sa.viewer.camera, { x: 1 }, 'the rest of the state is kept');
stateOf(ib);

const O = 'https://lab.example';
const post = (index, data) => CompareApp._handleIframeMessage({ origin: O, data: { sourceIndex: index, ...data } });
const ready = (index, features) => post(index, {
  type: 'PANEL_READY', id: 'x', name: 'x', datasetType: 'live', toolbar: { tools: [], toggles: [] },
  quality: '512x512', features: { volume: true, timeline: true, qualityBytes: { '512x512': [1e6], '1024x1024': [4e6], native: [9e6] }, ...features } });
const sent = (index, type) => posted.filter(p => p.index === index && p.m.type === type);
ready(ia, { timeEcho: false });
ready(ib, {});
assert.equal(sent(ia, 'SET_QUALITY').length, 0, 'auto never raises a restored panel past the level it was saved at');
const askedB = sent(ib, 'SET_QUALITY');
assert.ok(askedB.length && askedB[0].m.quality !== '512x512', 'a panel restored at 1024 is raised by the host');
assert.ok(QRANK[askedB[0].m.quality] <= QRANK['1024x1024'], 'and not past its saved level');
post(ib, { type: 'QUALITY_STATUS', phase: 'ready', quality: askedB[0].m.quality, requested: askedB[0].m.quality });

// A level picked in the panel's own sidebar is reported, not asked back.
post(ia, { type: 'QUALITY_STATUS', phase: 'ready', quality: 'native', origin: 'panel' });
post(ib, { type: 'QUALITY_STATUS', phase: 'ready', quality: '512x512', origin: 'panel' });
assert.equal(sent(ia, 'SET_QUALITY').length, 0, 'no SET_QUALITY goes back to a pinned panel');
assert.equal(sent(ib, 'SET_QUALITY').length, askedB.length, 'a panel pinned lower is not raised either');

// timeEcho:false: the operator's own re-scrub is relayed, not swallowed as an echo.
const relayedToB = () => sent(ib, 'SYNC_TIME').map(p => p.m.value);
const relayedToA = () => sent(ia, 'SYNC_TIME').map(p => p.m.value);
post(ia, { type: 'SYNC_TIME', total: 20, value: 0, fraction: 0 });
posted.splice(0, posted.length, ...posted.filter(p => !(p.index === ib && p.m.type === 'SYNC_TIME')));
for (const v of [3, 4, 5, 6, 7, 8, 9]) post(ib, { type: 'SYNC_TIME', total: 20, value: v, fraction: v / 19 });
assert.deepEqual(relayedToA(), [3, 4, 5, 6, 7, 8, 9], 'every frame of B reaches A');
post(ia, { type: 'SYNC_TIME', total: 20, value: 5, fraction: 5 / 19 });
assert.deepEqual(relayedToB(), [5], 'the panel that never echoes relays the re-scrub to 5');
// A format-5/6 page saves its level with the column: the cap must still apply.
const known = new Set(frames.keys());
CompareApp.applyWorkspaceState({ panels: ['live/a'], iframeStates: [{ viewer: { qualityMode: '512x512@q30' } }], quality: 'auto' });
for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
const ic = [...frames.keys()].find(k => !known.has(k));
assert.ok(ic !== undefined, 'the restored panel was added');
stateOf(ic);
ready(ic, {});
assert.equal(sent(ic, 'SET_QUALITY').filter(p => QRANK[p.m.quality] > QRANK['512x512']).length, 0, 'a level saved as 512x512@q30 still caps the panel');

// A column-only report (same resolution) does not pin the panel.
post(ic, { type: 'QUALITY_STATUS', phase: 'ready', quality: '512x512', origin: 'panel' });
// The same report while the host's own request is in flight is not a choice either:
// the panel stays plannable, so a later pass may still ask it for a level.
const known2 = new Set(frames.keys());
CompareApp.applyWorkspaceState({ panels: ['live/b'], iframeStates: [{ viewer: { qualityMode: '1024x1024' } }], quality: 'auto' });
for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
const id2 = [...frames.keys()].find(k => !known2.has(k));
stateOf(id2);
ready(id2, {});
const askedD = sent(id2, 'SET_QUALITY');
assert.ok(askedD.length, 'the host asks the restored panel for a higher level');
post(id2, { type: 'QUALITY_STATUS', phase: 'ready', quality: askedD[0].m.quality, origin: 'panel' });
post(id2, { type: 'QUALITY_STATUS', phase: 'ready', quality: askedD[0].m.quality, requested: askedD[0].m.quality });
console.log('ok');
