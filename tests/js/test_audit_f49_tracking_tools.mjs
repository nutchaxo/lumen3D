/* Tracking inspector / measure: memoised neighbour scan, restoring an empty
   selection, malformed restored rows, in-place values on frame events, a draft
   whose first cell is absent.   Run: node tests/js/test_audit_f49_tracking_tools.mjs */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

function loadPlugin(id) {
  let impl = null;
  const ctx = { console, Math, Number, String, Object, Array, Map, Set, JSON, Error, Date, Promise,
    PluginRegistry: { implement: (_id, obj) => { impl = obj; } }, window: {}, THREE: undefined };
  vm.createContext(ctx);
  vm.runInContext(readFileSync(path.join(ROOT, `js/modules/tools/${id}/index.js`), 'utf8'), ctx, { filename: id });
  return impl;
}

const data = { cellTotal: 3, ids: ['1', '2', '3'], trackIds: [11, 12, 13], regions: ['a', 'a', 'a'], timepoints: [1, 2, 3] };
const pos = { 0: [0, 0, 0], 1: [10, 0, 0], 2: [20, 0, 0] };
function facade(over = {}) {
  let selected = -1, frame = 0;
  const T = {
    calls: 0, absent: new Set(),
    getData: () => data, getFrame: () => frame, setFrame: (f) => { frame = f; },
    isStabilized: () => true, getOptions: () => ({ neighborThresholdUm: 55 }),
    positionUm: (c, f, o, out) => { if (c < 0 || c > 2 || T.absent.has(c)) return null; const r = out || [0, 0, 0]; r[0] = pos[c][0]; r[1] = pos[c][1]; r[2] = pos[c][2]; return r; },
    cellsAt: () => { T.calls++; return [0, 1, 2]; },
    getSelected: () => selected, select: (c) => { selected = c; },
    getStyle: () => ({ visible: true }), ...over
  };
  return T;
}
const i18n = { t: (k, p) => (p ? `${k}:${JSON.stringify(p)}` : k) };

// inspector: one scan per frame for the three views, selection restored empty
{
  const insp = loadPlugin('tracking-inspector');
  const T = facade();
  insp._T = T;
  insp._ctx = { i18n, ui: { escapeHtml: String, createIcons() {} }, dataset: { getMeta: () => ({}) } };
  insp._els = { inspector: { innerHTML: '' }, neighbors: { innerHTML: '' } };
  T.select(0);
  insp._neighborsFor(0, 0, 10); insp._neighborsFor(0, 0, 4); insp._neighborsFor(0, 0, 24);
  assert.equal(T.calls, 1, 'one scan serves every view of a frame');
  assert.equal(insp._neighborsFor(0, 0, 1).length, 1);
  insp._neighborsFor(0, 1, 4);
  assert.equal(T.calls, 2, 'another frame scans again');
  insp._nbMemo = null;
  insp._neighborsFor(0, 1, 4);
  assert.equal(T.calls, 3, 'invalidated memo scans again');

  insp._syncControls = () => {}; insp._renderAll = () => {};
  T.select(2);
  insp.setState({});
  assert.equal(T.getSelected(), 2, 'no key leaves the selection');
  insp.setState({ selectedId: null });
  assert.equal(T.getSelected(), -1, 'a saved empty selection clears the current one');
}

// measure
function measure(T) {
  const m = loadPlugin('tracking-measure');
  const store = [];
  const list = { innerHTML: '', querySelectorAll: () => [], firstChild: {} };
  const status = { innerHTML: '' };
  m._T = T;
  m._els = { list, status };
  m._ctx = { i18n, ui: { escapeHtml: String, createIcons() {} }, tools: { current: () => 'cell-measure' },
    dataset: { getId: () => 'live/x' },
    measurements: { setAll: (_s, rows) => { store.splice(0, store.length, ...rows); return store.slice(); }, list: () => store.slice(),
      add: (_s, row) => store.push({ id: 'm' + store.length, ...row }) } };
  m._measurements = store;
  m._draw = () => {};
  return { m, store, list, status };
}
{
  const T = facade();
  const { m, store, list } = measure(T);
  m.setState({ measurements: [
    { points: [[1, 2, 3], null], cells: ['x', 'y'] },
    { metadata: { tracks: 'a' }, cells: ['1', '2'], mode: 'follow-cells' },
    { points: [[1, 2, 3], [4, 5, 6]], cells: ['1', '2'], metadata: { tracks: [1, 2] } }
  ] });
  assert.equal(store.length, 2, 'a row with undrawable points is dropped');
  assert.equal(store[0].metadata.tracks, undefined, 'non-array tracks removed');
  assert.doesNotThrow(() => { m._onFrame(); m._renderPanel(); m._draw(); });
  assert.ok(list.innerHTML.includes('data-tm-value'));
}

// follow-cells: a frame event rewrites values only
{
  const T = facade();
  const { m, store, list } = measure(T);
  store.push({ id: 'f1', mode: 'follow-cells', cells: ['1', '2'], points: [], visible: true });
  m._renderPanel();
  const node = { textContent: '', getAttribute: () => 'f1' };
  list.querySelectorAll = () => [node];
  const html = list.innerHTML;
  T.setFrame(1);
  m._lastStabilized = true;
  m._onFrame();
  assert.equal(list.innerHTML, html, 'structure untouched');
  assert.ok(node.textContent.includes('10'), 'value updated in place');
}

// a draft whose first cell is absent at the frame of the second pick
{
  const T = facade();
  const { m, store, status } = measure(T);
  m._draft = [0];
  T.absent.add(0);
  m._addDraft(1);
  assert.equal(store.length, 0, 'nothing stored');
  assert.deepEqual(Array.from(m._draft), [1], 'the present cell becomes the new first pick');
  assert.ok(status.innerHTML.includes('cellAbsentAtFrame'));
}
console.log('OK test_audit_f49_tracking_tools');
