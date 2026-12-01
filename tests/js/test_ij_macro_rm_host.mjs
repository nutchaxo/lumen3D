// rm.action (FINISH.md §3.1), the page half of roiManager("…") — RoiManager.runCommand of 1.54p on the page's list: the reply contract
// ({ ok:true, created? } / { ok:false, text } with ImageJ's message), the RPC wrapper of ij-cmds-macro.js, and what each command does to
// the image, the selection and the list on the real Studio (tests/js/ij_harness.mjs). The selection and pixel results of the set operations
// are the ones IJ1's ShapeRoi gives on axis-aligned rectangles (union, intersection, symmetric difference); the jar's own goldens of the worker
// half belong to PA's RoiGolden.
import assert from 'node:assert/strict';
import { boot, until, sleep } from './ij_harness.mjs';
import { loadMacroPage, until as untilFake } from './ij_macro_page_fakes.mjs';

async function test(name, fn) {
  try { await fn(); console.log('  ok  ' + name); }
  catch (err) { console.log('FAIL ' + name); console.error(err); process.exitCode = 1; }
}
const J = (x) => JSON.parse(JSON.stringify(x));

// ── the RPC wrapper: arguments passed through, a refusal's text, created ids ──
await test('rm.action RPC: arguments, ok / created / refusal text', async () => {
  const seen = [];
  const answers = [{ ok: true }, { ok: true, created: [7, 8] }, { ok: false, text: 'More than one item must be selected, or none' }];
  const t = loadMacroPage();
  t.macro.rmAction = async (x) => { seen.push(J(x)); return answers.shift(); };
  const run = t.page.run('m');
  await untilFake(() => t.lane, 'run');
  assert.deepEqual(J((await t.rpc('rm.action', { docId: 1, cmd: 'combine', indices: [0, 1], arg: null })).result), { ok: true });
  assert.deepEqual(J((await t.rpc('rm.action', { docId: 1, cmd: 'multi crop', indices: [], arg: ' show' })).result), { ok: true, created: [7, 8] });
  assert.deepEqual(J((await t.rpc('rm.action', { docId: null, cmd: 'and', indices: [2] })).result), { ok: false, text: 'More than one item must be selected, or none' });
  assert.deepEqual(seen, [{ docId: 1, cmd: 'combine', indices: [0, 1], arg: null }, { docId: 1, cmd: 'multi crop', indices: [], arg: ' show' }, { docId: null, cmd: 'and', indices: [2], arg: null }]);
  t.finish();
  await run;
});

// ── the page: the Studio's ROI Manager list, image and selection ──
const W = 40, H = 30;
async function studio() {
  const t = await boot({ channels: 1 });
  await t.open();
  const api = t.api('macro');
  const data = new Uint8Array(W * H);
  const id = await t.api('ana').addDoc({ name: 'blobs', width: W, height: H, bitDepth: 8, calibration: { pixelWidth: 1, pixelHeight: 1, unit: 'pixel' },
    channels: [{ data, name: 'c', color: '#ffffff' }] }, { sessionKey: (await t.store.shared.list())[0].key });
  await until(() => t.activeId() === id, 'the image is on screen');
  return { t, api, id };
}
const rect = (x, y, w, h) => ({ type: 'rect', x, y, w, h });
const sel = (api) => api.state().roi;

await test('and / xor need two entries (ImageJ\'s message); combine of one entry selects it; set operations select the result', async () => {
  const { t, api, id } = await studio();
  api.roiManager.set([{ name: 'a', docId: id, roi: rect(2, 2, 10, 10) }, { name: 'b', docId: id, roi: rect(8, 6, 10, 10) }]);
  for (const cmd of ['and', 'xor']) {
    assert.deepEqual(J(await api.macro.rmAction({ docId: id, cmd, indices: [1] })), { ok: false, text: 'More than one item must be selected, or none' }, cmd);
  }
  assert.deepEqual(J(await api.macro.rmAction({ docId: id, cmd: 'combine', indices: [1] })), { ok: true });
  assert.deepEqual(J(sel(api)), rect(8, 6, 10, 10), 'combine of one entry = that entry (macro)');
  // no selection in the list = every entry (RoiManager.getSelectedRoisAsArray)
  assert.deepEqual(J(await api.macro.rmAction({ docId: id, cmd: 'and', indices: [] })), { ok: true });
  const andRoi = sel(api);
  const b = t.page.IJRoi.bounds(andRoi);
  assert.deepEqual([b.x, b.y, b.w, b.h], [8, 6, 4, 6], 'AND = the intersection');
  assert.deepEqual(J(await api.macro.rmAction({ docId: id, cmd: 'OR', indices: [] })), { ok: true }, 'the command word is case-insensitive');
  const ob = t.page.IJRoi.bounds(sel(api));
  assert.deepEqual([ob.x, ob.y, ob.w, ob.h], [2, 2, 16, 14], 'OR = the union');
  t.close();
});

await test('fill / draw: the foreground value into the entries, the selection deleted; split needs a composite selection', async () => {
  const { t, api, id } = await studio();
  api.roiManager.set([{ name: 'a', docId: id, roi: rect(1, 1, 3, 2) }]);
  api.setRoi(rect(20, 20, 2, 2), { docId: id });
  assert.deepEqual(J(await api.macro.rmAction({ docId: id, cmd: 'fill', indices: [] })), { ok: true });
  assert.equal(sel(api), null, 'imp.deleteRoi()');
  const px = await t.pixels(id, 0);
  const fg = px[1 * W + 1];
  assert.ok(fg > 0, 'filled with the foreground');
  assert.equal(px[2 * W + 3], fg); assert.equal(px[3 * W + 1], 0, 'only the entry');
  assert.deepEqual(J(await api.macro.rmAction({ docId: id, cmd: 'split', indices: [] })), { ok: false, text: 'Image with composite selection required' });
  t.close();
});

await test('remove slice / channel / frame info: positions and "nnnn-yyyy-xxxx" names; list: the Overlay Elements table', async () => {
  const { t, api, id } = await studio();
  api.roiManager.set([
    { name: '0003-0010-0020', docId: id, roi: rect(1, 1, 3, 2), position: { c: 2, z: 3, t: 4 } },
    { name: 'keep', docId: id, roi: rect(5, 5, 2, 2), position: { c: 0, z: 0, t: 0, n: 5 }, stroke: '#ff0000', width: 2, group: 3 }]);
  assert.deepEqual(J(await api.macro.rmAction({ docId: id, cmd: 'remove slice info', indices: [] })), { ok: true });
  let list = api.roiManager.list();
  assert.equal(list[0].name, '0010-0020', 'removePositions: name.substring(5)');
  assert.deepEqual(J(list[0].position), { c: 2, z: 0, t: 4 });
  assert.equal(list[1].position, undefined, 'a plain stack position goes with Remove Slice Info');
  assert.deepEqual(J(await api.macro.rmAction({ docId: id, cmd: 'remove channel info', indices: [0] })), { ok: true });
  list = api.roiManager.list();
  assert.deepEqual(J(list[0].position), { c: 0, z: 0, t: 4 });
  assert.deepEqual(J(await api.macro.rmAction({ docId: id, cmd: 'list', indices: [] })), { ok: true });
  const tb = api.macro.tables.get('Overlay Elements of blobs');
  assert.ok(tb, 'the table "Overlay Elements of <title>"');
  assert.deepEqual(J(tb.headings), ['Index', 'Name', 'Type', 'Group', 'X', 'Y', 'Width', 'Height', 'Points', 'Color', 'Fill', 'LWidth', 'Pos', 'C', 'Z', 'T']);
  assert.deepEqual(J(tb.columns.Type), ['Rectangle', 'Rectangle']);
  assert.deepEqual(J(tb.columns.Group), ['none', '3']);
  assert.deepEqual(J(tb.columns.Color), ['none', 'red'], 'Colors.colorToString');
  assert.deepEqual(J(tb.columns.LWidth), ['0', '2']);
  assert.deepEqual(J(tb.columns.Points), [4, 4]);
  t.close();
});

await test('multi crop: one image per entry titled IJ.pad(x,4)+"-"+IJ.pad(y,4), returned as created; associate / centered / debug accepted', async () => {
  const { t, api, id } = await studio();
  api.roiManager.set([{ name: 'a', docId: id, roi: rect(3, 4, 5, 6) }, { name: 'b', docId: id, roi: rect(12, 2, 4, 4) }]);
  const r = await api.macro.rmAction({ docId: id, cmd: 'multi crop', indices: [], arg: ' show' });
  assert.equal(r.ok, true);
  assert.equal(r.created.length, 2);
  const docs = await t.docs();
  const names = r.created.map((d) => docs.find((x) => x.docId === d).name);
  assert.deepEqual(J(names), ['0003-0004', '0012-0002']);
  const sizes = r.created.map((d) => { const x = docs.find((y) => y.docId === d); return [x.width, x.height]; });
  assert.deepEqual(J(sizes), [[5, 6], [4, 4]]);
  for (const cmd of ['associate', 'centered', 'debug', 'enable interrupts']) assert.deepEqual(J(await api.macro.rmAction({ docId: id, cmd, indices: [], arg: 'true' })), { ok: true }, cmd);
  t.close();
});

await test('add & draw: the selection joins the list and is drawn; refusals: label / interpolate rois (not yet), no image, unknown command', async () => {
  const { t, api, id } = await studio();
  api.roiManager.set([]);
  assert.deepEqual(J(await api.macro.rmAction({ docId: id, cmd: 'add & draw', indices: [] })), { ok: false, text: 'The active image does not have a selection.' });
  api.setRoi(rect(4, 4, 6, 5), { docId: id });
  assert.deepEqual(J(await api.macro.rmAction({ docId: id, cmd: 'add & draw', indices: [] })), { ok: true });
  assert.equal(api.roiManager.list().length, 1);
  const px = await t.pixels(id, 0);
  assert.ok(px[4 * W + 4] > 0 && px[6 * W + 6] === 0, 'the outline drawn, the inside untouched');
  for (const cmd of ['label', 'interpolate rois']) {
    const rr = await api.macro.rmAction({ docId: id, cmd, indices: [] });
    assert.equal(rr.ok, false, cmd);
    assert.ok(rr.text.indexOf(cmd) >= 0, cmd + ': the refusal names the command');
  }
  const un = await api.macro.rmAction({ docId: id, cmd: 'frobnicate', indices: [] });
  assert.equal(un.ok, false);
  await api.closeDoc(id);
  await sleep(50);
  const none = await api.macro.rmAction({ docId: null, cmd: 'draw', indices: [] });
  if (!api.state().doc) assert.deepEqual(J(none), { ok: false, text: 'There are no images open.' });
  t.close();
});

// ── the other page methods of FINISH.md §3 / §6 on the real Studio: an exact rename, view.geometry, the batch images kept in the worker ──
await test('image.rename exact: a blank title is kept as given (ImagePlus.setTitle), the operator path still trims', async () => {
  const { t, api, id } = await studio();
  await api.rename(id, ' ', { exact: true });
  assert.equal(api.state().docs.find((d) => d.docId === id).name, ' ');
  const row = t.shell.opts.commands.find((c) => c.id === 'winImg' + id);
  assert.ok(row && row.label.trim().length > 0, 'the Window menu shows a placeholder for a blank title');
  await api.rename(id, '  named  ');
  assert.equal(api.state().docs.find((d) => d.docId === id).name, 'named', 'without exact the name is trimmed');
  t.close();
});

await test('view.geometry: zoom, the image part shown, the pane, the pointer (getCursorLoc flags), the screen', async () => {
  const { t, api, id } = await studio();
  const g = api.macro.viewGeometry(id);
  assert.equal(typeof g.zoom, 'number'); assert.ok(g.zoom > 0);
  for (const k of ['x', 'y', 'w', 'h']) { assert.equal(typeof g.src[k], 'number', 'src.' + k); assert.equal(typeof g.win[k], 'number', 'win.' + k); }
  assert.ok(g.src.w <= W && g.src.h <= H);
  assert.equal(g.cursor.flags & 32, 0, 'no pointer over the image yet');
  t.shell.opts.onCursor(id, 7.6, 9.2, 100, 100);
  const g2 = api.macro.viewGeometry(id);
  assert.deepEqual([g2.cursor.x, g2.cursor.y], [7, 9]);
  assert.equal(g2.cursor.flags & 32, 32, 'in the image');
  t.shell.opts.onCursor(id, null);
  assert.equal(api.macro.viewGeometry(id).cursor.flags & 32, 0, 'left the image');
  assert.equal(typeof g.capsLock, 'boolean');
  assert.equal(typeof g.screen.w, 'number');
  t.close();
});

await test('batch images kept in the worker (image.adopt local): 200 adopt / close cycles leave no page document, no id, no engine document', async () => {
  const { t, api } = await studio();
  const docs0 = api.state().docs.length;
  const t0 = Date.now();
  const ids = new Set();
  for (let i = 0; i < 200; i++) {
    const r = await t.engine('doc.create', { name: 'b' + i, width: 4, height: 4, bitDepth: 8, channels: [{ name: 'c', color: '#ffffff' }], fill: 'black' });
    const docId = r && r.info ? r.info.docId : r.docId;
    const ijId = await api.macro.adopt(docId, { local: true });
    assert.ok(ijId < 0 && !ids.has(ijId), 'a fresh ImageJ id');
    ids.add(ijId);
    assert.equal(api.macro.ijId(docId), ijId, 'the same id while the image lives');
    const closed = await api.macro.closeImages([docId]);
    assert.deepEqual(JSON.parse(JSON.stringify(closed)), [docId]);
  }
  const ms = Date.now() - t0;
  assert.equal(api.state().docs.length, docs0, 'no page document was made');
  const left = (await t.docs()).filter((d) => /^b\d+$/.test(d.name));
  assert.equal(left.length, 0, 'every engine document is gone');
  console.log('      200 local adopt / close cycles: ' + ms + ' ms (' + (ms / 200).toFixed(2) + ' ms each, Windows timer hops included)');
  t.close();
});
