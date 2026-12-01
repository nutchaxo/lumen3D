// W2-app audit regressions: renderPng rect clipping, result windows that do not persist a box under a counter id, the
// non-copying annotations.count + Cell Counter at the cap, the New Hyperstack plane cap.
// Run: node tests/js/test_audit_s2_w2_app.mjs
import assert from 'node:assert/strict';
import { boot, until as untilQuick } from './ij_harness.mjs';
// a deadline that only guards against a hang: generous for a slow, loaded runner
const until = (fn, what, ms = 15000) => untilQuick(fn, what, ms);
import { loadContext } from './ij_stk_support.mjs';
import { fakeDom, loadView } from './ij_view_fake_dom.mjs';
import { FAKE_SOURCES, startRun } from './ij_macro_plumbing_fakes.mjs';
import { rt, sleep } from './ij_macro_rt_support.mjs';

const SRC = { 'ij-cmds-fiji.js': `IJApp.extend({ pkg: 'fiji', commands: [{ id: 'zHand', menu: ['Process'], order: 990, run(api) { globalThis.__api = api; } }] });` };
let passed = 0;
async function test(name, fn) { try { await fn(); passed++; console.log('  ok  ' + name); } catch (e) { console.error('FAIL ' + name); throw e; } }
async function start() {
  const t = await boot({ pageSources: SRC });
  const sh = await t.open();
  await t.runCommand('zHand');
  return { t, sh, api: t.page.__api, id: t.activeId() };
}
const walk = function* (el) { yield el; for (const c of el.children || []) yield* walk(c); };
const find = (root, pred) => { for (const n of walk(root)) if (pred(n)) return n; return null; };
const fire = (el, type) => { for (const f of (el.listeners[type] || []).slice()) f({ target: el, type }); };

await test('renderPng clips the rect to the image, rejects a rect outside it and a canvas without a 2d context', async () => {
  const { t, sh, api, id } = await start();
  sh.view(id).renderToCanvas = async () => ({ width: 10, height: 10, toBlob: (cb) => cb(new Blob([new Uint8Array(4)], { type: 'image/png' })) });
  const made = [];
  const realCreate = t.page.document.createElement;
  t.page.document.createElement = (tag) => {
    const el = realCreate.call(t.page.document, tag);
    if (tag === 'canvas') { made.push(el); el.toBlob = (cb) => cb(new Blob([new Uint8Array(4)], { type: 'image/png' })); }
    return el;
  };
  await api.renderPng(id, { rect: { x: 0, y: 0, w: 1e6, h: 1e6 } });
  assert.equal(made[0].width, 10); assert.equal(made[0].height, 10);
  await api.renderPng(id, { rect: { x: -5, y: 2, w: 8, h: 4 } });
  assert.equal(made[1].width, 3); assert.equal(made[1].height, 4);
  for (const rect of [{ x: 50, y: 50, w: 5, h: 5 }, { x: 0, y: 0, w: Infinity, h: 3 }, { x: 0, y: 0, w: 0, h: 3 }, 'x']) {
    await assert.rejects(api.renderPng(id, { rect }), (e) => e.code === 'IJ_BAD_ARGS', JSON.stringify(rect));
  }
  t.page.document.createElement = (tag) => { const el = realCreate.call(t.page.document, tag); if (tag === 'canvas') el.getContext = () => null; return el; };
  await assert.rejects(api.renderPng(id, { rect: { x: 0, y: 0, w: 4, h: 4 } }), (e) => e.code === 'IJ_PNG_FAILED');
  t.close();
});

await test('table and plot windows are opened with persist:false, a stable tool window is not', async () => {
  const { t, api } = await start();
  api.openTable('T', ['a'], [[1]]);
  api.openPlot({ title: 'P', xLabel: 'x', yLabel: 'y', series: [{ x: [0, 1], y: [0, 1] }] });
  const floats = [...t.shell.windows.floats.values()];
  const tab = floats.find((w) => /^table-/.test(w.id)), plot = floats.find((w) => /^plot-/.test(w.id));
  assert.ok(tab && plot);
  assert.equal(tab.spec.persist, false);
  assert.equal(plot.spec.persist, false);
  t.close();
});

await test('floating(): persist:false reads no stored box, a stable id does; old counter keys are swept at creation', async () => {
  const dom = fakeDom();
  const store = dom.storage;
  const ls = { get length() { return store.size; }, key: (i) => [...store.keys()][i] || null, getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  dom.win.localStorage = ls;
  const box = JSON.stringify({ x: 400, y: 300 });
  store.set('lumen3d.ij.win.plot-3', box); store.set('lumen3d.ij.win.table-12', box); store.set('lumen3d.ij.win.bc', box); store.set('lumen3d.ij.win.plot-x', box);
  const V = loadView(dom);
  const W = V.IJWindows.create({ root: dom.body });
  assert.equal(store.has('lumen3d.ij.win.plot-3'), false);
  assert.equal(store.has('lumen3d.ij.win.table-12'), false);
  assert.equal(store.has('lumen3d.ij.win.bc'), true);
  assert.equal(store.has('lumen3d.ij.win.plot-x'), true);
  store.set('lumen3d.ij.win.plot-5', box);
  const a = W.floating({ id: 'plot-5', title: 'a', content: dom.doc.createElement('div'), persist: false });
  assert.notEqual(a.el.style.left, '400px');
  const b = W.floating({ id: 'bc', title: 'b', content: dom.doc.createElement('div') });
  assert.equal(b.el.style.left, '400px');
});

await test('annotations.count tallies without copying and Cell Counter does not add past the store cap', async () => {
  const { t, api, id } = await start();
  api.annotations.set(id, [{ kind: 'marker', x: 1, y: 1, type: 2, tag: '|CC|' }, { kind: 'marker', x: 2, y: 2, type: 2, tag: '|CC|' },
    { kind: 'marker', x: 3, y: 3, type: 5, tag: '|CC|' }, { kind: 'rect', x: 0, y: 0, w: 1, h: 1, tag: '|CC|' }, { kind: 'marker', x: 4, y: 4, type: 1, tag: 'other' }]);
  const s = api.annotations.count(id, { tag: '|CC|', kind: 'marker' });
  assert.equal(s.total, 5); assert.equal(s.count, 3); assert.deepEqual({ ...s.byType }, { 2: 2, 5: 1 });
  assert.equal(api.annotations.count(id).count, 5);
  t.close();
});

await test('Cell Counter: a click when the store is full adds nothing and does not throw', async () => {
  const t = await boot({ channels: 1 });
  await t.open();
  const api = t.api('fiji');
  const id = t.activeId();
  await t.runCommand('pluginsCellCounter');
  const panel = await until(() => t.panel('cellCounter') || null, 'panel');
  fire(find(panel, (n) => n.tagName === 'BUTTON' && n.textContent === 'Initialize'), 'click');
  await until(() => api.state().doc, 'init');
  await new Promise((r) => setTimeout(r, 20));
  const big = [];
  for (let i = 0; i < 100000; i++) big.push({ kind: 'rect', x: 0, y: 0, w: 1, h: 1 });
  api.annotations.set(id, big, { tag: 'filler' });
  const ptr = (x, y) => t.shell.opts.onToolPointer(id, { type: 'down', x, y, button: 0 });
  ptr(3, 3);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(api.annotations.count(id, { tag: '|CC|' }).count, 0);
  api.annotations.remove(id, { tag: 'filler' });
  ptr(3, 3);
  await until(() => api.annotations.count(id, { tag: '|CC|', kind: 'marker' }).count === 1, 'one marker once room exists');
  t.close();
});

await test('New Hyperstack: a plane count over the cap is refused at once as too large, a small stack is built', async () => {
  const ctx = loadContext();
  const cmd = ctx.IJOpRegistry.getCommand('stk.newHyperstack');
  let reserved = 0;
  const E = { reserve(b) { reserved += b; }, check() {}, createDoc(img) { return img; } };
  const t0 = Date.now();
  await assert.rejects(cmd.handler({ type: '8', width: 1, height: 1, channels: 1, slices: 100000, frames: 100 }, E), (e) => e.code === 'IJ_TOO_LARGE');
  assert.ok(Date.now() - t0 < 2000);
  assert.equal(reserved, 0);
  const img = await cmd.handler({ type: '8', width: 4, height: 4, channels: 3, slices: 4, frames: 5 }, E);
  assert.equal(img.channels[0].planes.length, 20);
  assert.equal(reserved, 3 * 20 * (16 + 256));
});

await test('macro mirror: an unchanged selection is sent as { same: true }, a replaced one in full, the worker keeps the polygon', async () => {
  const t = await boot(FAKE_SOURCES);
  await t.open();
  const api = t.api('macro');
  const id = t.activeId();
  t.api(null).setRoi({ type: 'rect', x: 1, y: 2, w: 3, h: 4 }, { docId: id });
  await startRun(t);
  const j = (x) => JSON.parse(JSON.stringify(x));
  const m2 = api.macro.mirror();
  assert.deepEqual(j(m2.selections[id]), { same: true });
  t.api(null).setRoi({ type: 'rect', x: 5, y: 5, w: 1, h: 1 }, { docId: id });
  const m3 = api.macro.mirror();
  assert.equal(m3.selections[id].x, 5);
  assert.deepEqual(j(api.macro.mirror().selections[id]), { same: true });
  t.close();
});

await test('worker applyMirror resolves { same: true } to the selection it already holds', async () => {
  const t = await rt();
  const id = await t.open({ name: 'a', width: 4, height: 4, bitDepth: 8, channels: [{ data: new Uint8Array(16) }] });
  const mod = t.W.IJOpRegistry.getCommand('macro.run');
  assert.ok(mod);
  t.page.selections[id] = { type: 'rect', x: 1, y: 1, w: 2, h: 2 };
  const r = await t.run('getSelectionBounds(x, y, w, h); print(x, y, w, h); showMessage("m"); getSelectionBounds(x, y, w, h); print(x, y, w, h);');
  assert.deepEqual(r.log, ['1 1 2 2', '1 1 2 2']);

  // the real page sends { same: true } for a selection it sent before, and leaves out an image that has none any more
  const idB = await t.open({ name: 'b', width: 4, height: 4, bitDepth: 8, channels: [{ data: new Uint8Array(16) }] });
  t.page.selections[idB] = { type: 'rect', x: 0, y: 0, w: 1, h: 1 };
  const imB = t.page.images.find((x) => x.docId === idB).id, imA = t.page.images.find((x) => x.docId === id).id;
  t.page.compactSelections = true;
  let answered = 0;
  t.page.answers['dialog.message'] = () => { answered++; delete t.page.selections[idB]; return {}; };
  await t.mirror();
  assert.deepEqual(JSON.parse(JSON.stringify((await t.mirror()).selections[id])), { same: true }, 'the rig sends an unchanged selection as { same: true }');
  const r2 = await t.run('selectImage(' + imA + '); getSelectionBounds(x, y, w, h); print(x, y, w, h); selectImage(' + imB + '); print(selectionType());'
    + ' selectImage(' + imA + '); showMessage("m"); getSelectionBounds(x, y, w, h); print(x, y, w, h); selectImage(' + imB + '); print(selectionType());');
  assert.equal(answered, 1, 'the dialog request was answered');
  assert.deepEqual(r2.log, ['1 1 2 2', '0', '1 1 2 2', '-1'], 'A keeps its rectangle through { same: true }, B has none once the page leaves it out');
  t.page.compactSelections = false;
  delete t.page.answers['dialog.message'];
  t.close();
});

await test('Run.send: a Stop landing while the working copies are committed posts no page request', async () => {
  const t = await rt();
  await t.open({ name: 'a', width: 4, height: 4, bitDepth: 8, channels: [{ data: new Uint8Array(16) }] });
  const spec = t.W.IJOpRegistry.getCommand('macro.run');
  const orig = spec.handler;
  let release = null;
  spec.handler = (a, E) => {
    const E2 = Object.create(E);
    E2.commitPlanes = (docId, list, o) => new Promise((res) => { release = () => res(o && o.final ? E.commitPlanes(docId, list, o) : undefined); });
    return orig(a, E2);
  };
  let ctl = null;
  const p = t.run('setPixel(0, 0, 9); showMessage("late"); print("after");', { onStart: (c) => { ctl = c; } });
  for (let i = 0; i < 100 && !release; i++) await sleep(10);
  assert.ok(release, 'the commit is in flight');
  await ctl.cancel();
  release();
  const r = await p;
  assert.equal(r.result.aborted, true);
  assert.ok(!r.rpc.includes('dialog.message'), 'no request after the Stop: ' + r.rpc.join());
  assert.ok(!r.log.includes('after'));
  t.close();
});

await test('getHistogram: a bin count over the array cap is refused as out of memory, quickly', async () => {
  const t = await rt();
  await t.open({ name: 'a', width: 4, height: 4, bitDepth: 8, channels: [{ data: new Uint8Array(16) }] });
  const t0 = Date.now();
  const r = await t.run('getHistogram(v, c, 1e8);');
  assert.ok(Date.now() - t0 < 2000);
  assert.ok(r.error || (r.result && r.result.error), 'it fails');
  assert.match(JSON.stringify(r.error || r.result.error), /Out of memory/);
  const ok = await t.run('getHistogram(v, c, 256); print(c.length);');
  assert.deepEqual(ok.log, ['256']);
  t.close();
});

console.log('test_audit_s2_w2_app: ' + passed + ' passed');
