// Datasets tab guards: no save while another dataset is loading, voxel sizes stay
// positive, a failed orientation handshake blocks the save, previews are bound to
// their dataset, and no post to the preview frame uses a wildcard origin.
//
// Run: node tests/js/test_audit_f23_datasets_tab.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

const SRC = readFileSync(path.join(ROOT, 'js/pages/admin/tab-datasets.js'), 'utf8');
assert.ok(!/postMessage\([\s\S]{0,300}?,\s*'\*'\s*\)/.test(SRC), "no postMessage with a '*' target");

function stubEl() {
  return {
    value: '', textContent: '', innerHTML: '', checked: false, disabled: false,
    style: {}, className: '',
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    closest: () => stubEl(), querySelector: () => null, querySelectorAll: () => [],
    addEventListener() {}, setAttribute() {}, getAttribute: () => null,
    removeAttribute() {}, remove() {}, focus() {}, insertBefore() {}, appendChild() {},
  };
}

function load() {
  const src = SRC.replace(/^import\s[^;]*;/gm, '').replace(/^export\s+(function|const|let|class)/gm, '$1')
    + `
;globalThis.__T = {
  mount(draft, id) {
    DOM = new Proxy({}, { get: (t, k) => (t[k] || (t[k] = stubEl())) });
    _draft = draft; _original = JSON.parse(JSON.stringify(draft)); _draftId = id; _current = { id };
    return DOM;
  },
  setCurrent(id) { _current = { id }; },
  setLoading(v) { _selectLoading = v; },
  save: () => saveDataset(),
  positiveVoxel, parseStageNumeric,
  calibrate: (v) => { _isCalibratingOrientation = v; },
  draft: () => _draft,
  setFrame(win) { DOM.previewFrame = { contentWindow: win, addEventListener() {}, removeAttribute() {} }; },
};`;
  const posts = [], toasts = [];
  const listeners = [];
  const ctx = vm.createContext({
    console, setTimeout, clearTimeout, JSON, Math, Number, Array, Object, String, Boolean, Date, Promise,
    API_DATASETS: 'api/datasets.php',
    Utils: { DATASET_TYPES: ['3d', '2d', 'live'], datasetTypeLabel: (x) => x, datasetPage: () => 'viewer.html' },
    t: (_k, d) => d ?? '', escHtml: (v) => String(v ?? ''),
    apiFetch: async (url, opts) => { posts.push({ url, opts }); return { ok: true }; },
    toast: (m, k) => toasts.push([m, k]),
    el: () => stubEl(), deepClone: (v) => JSON.parse(JSON.stringify(v)), refreshIcons() {},
    setUnsaved() {}, registerDirtyGuard() {}, setDatasetOpener() {}, bindTabSave() {},
    apiFetchStatus: async () => ({ ok: false, status: 0, data: null }),
    Upload: { subscribe() {} },
    window: { location: { origin: 'http://localhost' }, addEventListener: (_t, h) => listeners.push(h), removeEventListener() {} },
    document: { addEventListener() {}, createElement: () => stubEl() }, confirm: () => true, stubEl,
  });
  vm.runInContext(src, ctx, { filename: 'tab-datasets.js' });
  return { T: ctx.__T, posts, toasts };
}

const draft = () => ({ id: '3d/a', type: '3d', name: 'A', stage: 'E8.5', voxel_size: { x: 0.5, y: 0.5, z: 2 }, channels: [] });

// positiveVoxel
{
  const { T } = load();
  assert.equal(T.positiveVoxel('-0.5', 0.4), 0.4);
  assert.equal(T.positiveVoxel('1e999', 0.4), 0.4);
  assert.equal(T.positiveVoxel('', 0), 1);
  assert.equal(T.positiveVoxel('0.65', 0.4), 0.65);
}

// Compact stages follow the pipeline's split.
{
  const { T } = load();
  const v = { 'E45': 4.5, 'E35': 3.5, 'E12': 12, 'E15': 15, 'E85': 8.5, 'E105': 10.5, 'E8.5': 8.5, 'E8-5': 8.5, 'E9': 9, 'x': 0 };
  for (const [k, want] of Object.entries(v)) assert.equal(T.parseStageNumeric(k), want, k);
}

// Save while another dataset's GET is pending: nothing posted.
{
  const { T, posts, toasts } = load();
  T.mount(draft(), '3d/a');
  T.setCurrent('3d/b');
  T.setLoading(true);
  await T.save();
  assert.equal(posts.length, 0);
  assert.equal(toasts.length, 1);
  // Draft of A under B's id (loading flag already cleared): still refused.
  T.setLoading(false);
  await T.save();
  assert.equal(posts.length, 0);
  // Settled editor saves.
  T.setCurrent('3d/a');
  await T.save();
  assert.equal(posts.length, 1);
  assert.match(posts[0].url, /id=3d%2Fa/);
}

// Invalid voxel field: refused, no post.
{
  const { T, posts, toasts } = load();
  const DOM = T.mount(draft(), '3d/a');
  DOM.fVoxX.value = '-1';
  await T.save();
  assert.equal(posts.length, 0);
  assert.equal(toasts.at(-1)[1], 'error');
}

// Orientation handshake without answer: no post, calibration kept.
{
  const { T, posts, toasts } = load();
  const DOM = T.mount(draft(), '3d/a');
  const sent = [];
  T.setFrame({ postMessage: (m) => sent.push(m) });
  T.calibrate(true);
  const realSetTimeout = setTimeout;
  // Do not wait 4 s: the handshake times out through the module's own timer.
  const p = T.save();
  await p;
  assert.equal(posts.length, 0);
  assert.ok(!sent.some((m) => m.type === 'CALIBRATE_ORIENTATION_STOP'));
  assert.equal(toasts.at(-1)[1], 'error');
  void realSetTimeout; void DOM;
}

console.log('test_audit_f23_datasets_tab: ok');
