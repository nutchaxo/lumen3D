// Audit fixes of ij-cmds-fiji.js and ij-cmds-edit.js: bounded file reads, a Cell Counter bound to a closed image, strict curve-fit numbers,
// a paste whose image was closed while its blobs were uploaded.
//
// Run: node tests/js/test_audit_s2_w1_fijiedit.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

const DIR = path.join(ROOT, 'js', 'modules', 'studio', 'advanced-studio');
function load(file, extra = {}) {
  let spec = null;
  const sb = { console, setTimeout, clearTimeout, Blob, Uint8Array, Promise };
  sb.self = sb;
  sb.IJApp = { extend(s) { spec = s; } };
  Object.assign(sb, extra);
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(path.join(DIR, file), 'utf8'), sb, { filename: file });
  assert.ok(spec, file + ' registered');
  return { spec, sb };
}
let n = 0;
async function test(name, fn) { await fn(); n++; console.log('  ok  ' + name); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── S20a-4: curve-fit numbers ────────────────────────────────────────────────────────────────
await test('parseFitData refuses what Double.parseDouble refuses', () => {
  const { sb } = load('ij-cmds-fiji.js');
  const parse = sb.IJFijiUi.parseFitData;
  for (const bad of ['d', 'F', '0b101', '0o7', '1e', '--1', '0x10', 'NaN', 'Infinity']) {
    const r = parse('1 2\n3 ' + bad);
    assert.equal(r.error, 'dlg.fiji.fitDataBad', bad);
    assert.equal(r.at, 1, bad);
  }
  const ok = parse('1d 2.5F\n.5 5.\n-1e3D +3');
  assert.deepEqual(Array.from(ok.x), [1, 0.5, -1000]);
  assert.deepEqual(Array.from(ok.y), [2.5, 5, 3]);
});

// A tiny DOM: enough for h() and the panels.
function fakeDom() {
  class El {
    constructor(tag) { this.tag = tag; this.children = []; this.style = {}; this.listeners = {}; this.textContent = ''; this.value = ''; this.className = ''; this.checked = false; this.disabled = false; }
    appendChild(c) { this.children.push(c); return c; }
    replaceChildren() { this.children = []; }
    get firstChild() { return this.children[0] || null; }
    removeChild(c) { this.children = this.children.filter((x) => x !== c); }
    addEventListener(t, f) { (this.listeners[t] || (this.listeners[t] = [])).push(f); }
    setAttribute() {}
    set text(v) { this.textContent = v; }
    querySelector() { return null; }
  }
  return { createElement: (t) => new El(t), createTextNode: (t) => ({ textContent: t }) };
}
function fijiApi() {
  const store = {};
  const state = { docs: [], doc: null, activeChannel: 0 };
  const api = {
    state: () => state, tr: (k) => k, toast() {}, error(e) { api.errors.push(e); }, errors: [],
    sessionData: { get: (k) => store[k], set: (k, v) => { store[k] = v; } },
    annotations: { get: (id) => { if (!state.docs.some((d) => d.docId === id)) throw new Error('no such image'); return { items: [] }; }, set() {} },
    on: () => () => {}
  };
  return { api, store, state };
}

// ── S20a-1: Cell Counter ─────────────────────────────────────────────────────────────────────
await test('Cell Counter: a bound image closed while the panel was closed no longer blocks the panel', () => {
  const document = fakeDom();
  const { spec } = load('ij-cmds-fiji.js', { document });
  const build = spec.panels.cellCounter.build;
  const { api, store, state } = fijiApi();
  state.docs.push({ docId: 'A', name: 'a.tif' });
  store.fiji = { cellCounter: { docId: 'A', current: 1, showNumbers: true } };
  const dispose = build(document.createElement('div'), api);
  if (typeof dispose === 'function') dispose();
  state.docs.length = 0;
  assert.doesNotThrow(() => build(document.createElement('div'), api));
  assert.equal(store.fiji.cellCounter.docId, null, 'the stale id left the session');
});

await test('Cell Counter: a stale id read from the session at the first build is dropped', () => {
  const document = fakeDom();
  const { spec } = load('ij-cmds-fiji.js', { document });
  const { api, store } = fijiApi();
  store.fiji = { cellCounter: { docId: 'gone', current: 1, showNumbers: true } };
  assert.doesNotThrow(() => spec.panels.cellCounter.build(document.createElement('div'), api));
  assert.equal(store.fiji.cellCounter.docId, null);
});

// ── S20a-5: bounded reads ────────────────────────────────────────────────────────────────────
function hugeFile(extra = {}) {
  return {
    size: 1e10, name: 'x',
    text() { throw new Error('text() called'); }, arrayBuffer() { throw new Error('arrayBuffer() called'); }, slice() { throw new Error('slice() called'); },
    ...extra
  };
}
function walkFind(el, pred) {
  if (!el || !el.children) return null;
  if (pred(el)) return el;
  for (const c of el.children) { const r = walkFind(c, pred); if (r) return r; }
  return null;
}

await test('Curve fit Open reads a bounded prefix through slice()', async () => {
  const document = fakeDom();
  const { spec } = load('ij-cmds-fiji.js', { document });
  const { api } = fijiApi();
  let sliced = null;
  api.pickFile = async () => [hugeFile({ slice(a, b) { sliced = [a, b]; return { text: async () => '1 2\n3 4\n5 6\npartial li' }; } })];
  const el = document.createElement('div');
  spec.panels.curveFitter.build(el, api);
  const open = walkFind(el, (e) => e.tag === 'button' && e.textContent === 'dlg.fiji.fitOpen');
  assert.ok(open, 'Open button');
  await open.listeners.click[0]();
  assert.deepEqual(sliced, [0, 16 * 1048576]);
  const area = walkFind(el, (e) => e.tag === 'textarea');
  assert.equal(area.value, '1 2\n3 4\n5 6\n', 'the cut last line is dropped');
  assert.deepEqual(api.errors, []);
});

await test('Load Markers refuses a huge file before reading it', async () => {
  const document = fakeDom();
  const { spec } = load('ij-cmds-fiji.js', { document });
  const { api, state, store } = fijiApi();
  state.doc = { docId: 'A', name: 'a.tif', width: 4, height: 4 };
  state.docs.push(state.doc);
  store.fiji = { cellCounter: { docId: 'A', current: 1, showNumbers: true } };
  api.pickFile = async () => [hugeFile()];
  const el = document.createElement('div');
  spec.panels.cellCounter.build(el, api);
  const btn = walkFind(el, (e) => e.tag === 'button' && e.textContent === 'dlg.fiji.ccLoadMarkers');
  assert.ok(btn, 'Load Markers button');
  await btn.listeners.click[0]();
  await sleep(10);
  assert.equal(api.errors.length, 1);
  assert.equal(api.errors[0].code, 'IJ_FIJI_BAD_XML');
});

// ── S20a-5 / S20a-7: the edit commands ───────────────────────────────────────────────────────
function editCommands() {
  const { spec } = load('ij-cmds-edit.js', { IJEdit: { PASTE_MODES: [] }, IJRoi: {}, IJLutFile: { parse() { throw new Error('parse called'); } } });
  return new Map(spec.commands.map((c) => [c.id, c]));
}
function editApi() {
  const dropped = [];
  const state = { docs: [{ docId: 'A', name: 'a', width: 8, height: 8, bitDepth: 8 }], doc: null, activeChannel: 0, roi: null, busy: false };
  state.doc = state.docs[0];
  let k = 0;
  const api = {
    state: () => state, toast() {}, error(e) { api.errors.push(e); }, errors: [], pendings: 0, setRoiCalls: 0, pending: null,
    compute: async () => ({ data: new Uint8Array(64), w: 8, h: 8, bitDepth: 8, mask: null, x: 0, y: 0 }),
    putBlob: async () => ({ blobRef: 'r' + (++k) }),
    dropBlob: async (r) => { dropped.push(r); },
    setRoi() { api.setRoiCalls++; },
    setPending(p) { api.pendings++; api.pending = p; }, clearPending() {}, cancelPreview() {}, on: () => () => {}, view: () => null,
    preview: async () => {}, run: async () => ({}), registerLut: async () => {}, pickFile: async () => []
  };
  return { api, state, dropped };
}

await test('Import LUT refuses a file over 10000 bytes before reading it', async () => {
  const cmds = editCommands();
  const { api } = editApi();
  api.pickFile = async () => [hugeFile()];
  await assert.rejects(() => cmds.get('fileImportLut').run(api), (e) => e.code === 'IJ_EDIT_LUT_UNKNOWN');
});

await test('Paste on an image closed during the blob upload arms nothing and drops the blobs', async () => {
  const cmds = editCommands();
  const { api, state, dropped } = editApi();
  await cmds.get('editCopy').run(api);
  api.putBlob = async () => { state.docs.length = 0; return { blobRef: 'late' }; };
  await cmds.get('editPaste').run(api);
  await sleep(5);
  assert.equal(api.setRoiCalls, 0, 'no selection set');
  assert.equal(api.pendings, 0, 'no pending paste');
  assert.equal(dropped.length, 1, 'the blob went back');
});

await test('Paste: a mask upload that fails gives the first blob back', async () => {
  const cmds = editCommands();
  const { api, dropped } = editApi();
  api.compute = async () => ({ data: new Uint8Array(64), w: 8, h: 8, bitDepth: 8, mask: new Uint8Array(5000), x: 0, y: 0 });
  await cmds.get('editCopy').run(api);
  let k = 0;
  api.putBlob = async () => { if (++k === 2) throw new Error('boom'); return { blobRef: 'first' }; };
  await assert.rejects(() => cmds.get('editPaste').run(api), /boom/);
  await sleep(5);
  assert.equal(dropped.length, 1);
});

await test('Commit: a run that made no step drops the blobs; a run that did keeps them', async () => {
  for (const [result, expected] of [[null, 2], [{ ok: 1 }, 0]]) {
    const cmds = editCommands();
    const { api, dropped } = editApi();
    api.compute = async () => ({ data: new Uint8Array(64), w: 8, h: 8, bitDepth: 8, mask: new Uint8Array(5000), x: 0, y: 0 });
    await cmds.get('editCopy').run(api);
    await cmds.get('editPaste').run(api);
    assert.ok(api.pending, 'paste armed');
    api.run = async () => result;
    await api.pending.commit();
    await sleep(5);
    assert.equal(dropped.length, expected);
  }
});

console.log(`${n} tests passed`);
process.exit(0);
