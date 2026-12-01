// Advanced Studio, ij-app.js, audit wave 3 (first half): an image closed behind a run that invalidated it, a picture too large for the
// engine budget, Results Cut without a clipboard, the SD of a constant column, the Threshold window on another image.
//
// Run: node tests/js/test_audit_s2_w3_app.mjs
import assert from 'node:assert/strict';
import { boot, until as untilQuick, EN, sleep } from './ij_harness.mjs';
// a deadline that only guards against a hang: generous for a slow, loaded runner
const until = (fn, what, ms = 15000) => untilQuick(fn, what, ms);

let passed = 0;
async function test(name, fn) { try { await fn(); passed++; console.log('  ok  ' + name); } catch (e) { console.error('FAIL ' + name); throw e; } }

async function fresh(opts) {
  const t = await boot(Object.assign({ channels: 1 }, opts || {}));
  // the harness's fake elements keep their children when `textContent = ''` is assigned: give the page's elements the DOM behaviour
  const create = t.page.document.createElement;
  t.page.document.createElement = (tag) => {
    const e = create(tag);
    let v = '';
    Object.defineProperty(e, 'textContent', { get: () => v, set: (x) => { v = x; if (x === '') e.replaceChildren(); }, configurable: true });
    return e;
  };
  await t.open();
  return t;
}
async function addDoc(t, name, data, w, h) {
  const id = await t.api('ana').addDoc({ name, width: w, height: h, bitDepth: 8, calibration: { pixelWidth: 1, pixelHeight: 1, unit: 'pixel' },
    channels: [{ data, name: 'c', color: '#ffffff' }] }, { sessionKey: (await t.store.shared.list())[0].key });
  await until(() => t.activeId() === id, 'the image is on screen');
  return id;
}
function walk(el, fn) { fn(el); for (const c of el.children || []) walk(c, fn); }
const button = (root, text) => { let found = null; walk(root, (e) => { if (!found && e.tagName === 'BUTTON' && e.textContent === text) found = e; }); assert.ok(found, 'button ' + text); return found; };
const click = (el) => { const l = (el.listeners.click || [])[0]; assert.ok(l, 'click listener'); return l({ target: el }); };

await test('S1-3: an invalidate for an image already closed shows no error box', async () => {
  const t = await fresh();
  const id = t.activeId();
  await t.engine('doc.close', { docId: id });
  t.worker.onmessage({ data: { event: 'invalidate', docId: id, sizeChanged: true } });
  t.worker.onmessage({ data: { event: 'invalidate', docId: id, calibration: true } });
  await sleep(150);
  assert.equal(t.errors.length, 0, 'no error box: ' + t.errors.map((e) => e.message).join(' | '));
  t.close();
});

await test('S1-3: Save as TIFF of an image discarded mid-save shows no error box', async () => {
  const t = await fresh();
  const id = t.activeId();
  t.log.intercept = (m) => (m.cmd === 'doc.markSaved' ? { __error: 'IJ_NO_DOC' } : undefined);
  await t.runCommand('fileSaveTiff');
  await sleep(150);
  assert.equal(t.errors.length, 0, 'no error box: ' + t.errors.map((e) => e.message).join(' | '));
  void id;
  t.close();
});

await test('S1-5: a picture over the engine budget is refused before any pixel is decoded', async () => {
  const t = await fresh({ budgetBytes: 64 * 1024 * 1024 });
  await until(() => t.log.events.some((e) => e.event === 'budget') || true, 'budget');
  let canvases = 0;
  const create = t.page.document.createElement;
  t.page.document.createElement = (tag) => { if (tag === 'canvas') canvases++; return create(tag); };
  t.page.createImageBitmap = async () => ({ width: 12000, height: 12000, close() {} });
  const bytes = new Uint8Array(16); bytes.set([0x89, 0x50, 0x4e, 0x47]);
  t.pickFile([{ name: 'big.png', arrayBuffer: async () => bytes.buffer }]);
  const e0 = t.errors.length;
  await t.runCommand('fileOpen', undefined, { expectError: false });
  await until(() => t.errors.length > e0, 'the refusal');
  assert.equal(t.errors[e0].message, EN.err.pictureTooLarge);
  assert.equal(canvases, 0, 'no canvas, no band decoded');
  t.close();
});

await test('S2-2: Results Cut keeps the rows when the clipboard write fails', async () => {
  const t = await fresh();
  t.page.navigator.clipboard = { writeText: async () => { throw new Error('denied'); } };
  await t.api('ana').addResults([{ Area: 1 }, { Area: 2 }, { Area: 3 }], { show: true });
  await until(() => t.panel('results'), 'results window');
  await sleep(50);
  const win = t.panel('results');
  click(button(win, 'Edit'));
  await click(button(win, EN.res.cut));
  await sleep(50);
  assert.equal(t.api('ana').state().resultsCount, 3);
  t.page.navigator.clipboard = { writeText: async () => {} };
  await click(button(win, EN.res.cut));
  await sleep(50);
  assert.equal(t.api('ana').state().resultsCount, 0, 'a working clipboard still cuts');
  t.close();
});

await test('S2-4: Summarize gives SD 0 for a constant column whose rounding goes negative', async () => {
  const t = await fresh();
  await t.api('ana').addResults([{ Area: 0.1 }, { Area: 0.1 }, { Area: 0.1 }], { show: false });
  await t.runCommand('analyzeSummarize');
  await sleep(20);
  const tab = t.api('macro').macro.results.get();
  const sd = tab.columns.Area[tab.labels.length - 3];
  assert.equal(tab.labels[tab.labels.length - 3], 'SD');
  assert.equal(sd, 0);
  t.close();
});

await test('S2-5: another image gets its own automatic range; a late auto never lands on a newer image', async () => {
  const t = await fresh();
  const W = 32, H = 32, N = W * H;
  const grad = new Uint8Array(N).map((_, i) => i % 256);
  const idA = await addDoc(t, 'A', grad, W, H);
  await t.api(null).openTool('threshold');
  await sleep(100);
  await t.thresholdAction('set', { lower: 40, upper: 255 });
  const M = t.api('macro').macro;
  assert.equal(M.thresholds.get(idA, 0).lower, 40);
  const bi = new Uint8Array(N).map((_, i) => (i % 2 ? 200 : 10));
  const idB = await addDoc(t, 'B', bi, W, H);
  await until(() => M.thresholds.get(idB, 0), 'a range for B');
  const own = await t.engine('doc.threshold', { docId: idB, channel: 0, method: 'Default', dark: true, roi: null, histogram16: false, invertedLut: false });
  const got = M.thresholds.get(idB, 0);
  assert.equal(got.lower, own.lower); assert.equal(got.upper, own.upper);
  assert.notEqual(got.lower, 40, 'not the range of A');

  // a computation still pending for C when D is activated is dropped
  let release;
  const held = new Promise((r) => { release = r; });
  let armed = false, heldId = null;
  t.log.intercept = (m) => { if (armed && m.cmd === 'doc.threshold' && heldId === null) { heldId = m.args.docId; return held; } return undefined; };
  armed = true;
  const idC = await addDoc(t, 'C', grad.slice().reverse(), W, H);
  await until(() => heldId !== null, 'the auto of C is pending');
  assert.equal(heldId, idC);
  const idD = await addDoc(t, 'D', bi.slice().reverse(), W, H);
  await until(() => M.thresholds.get(idD, 0), 'a range for D');
  release({ lower: 7, upper: 9 });
  await sleep(100);
  const c = M.thresholds.get(idC, 0);
  assert.ok(!c || c.lower !== 7, 'the late result of C is not written');
  const d = M.thresholds.get(idD, 0);
  assert.notEqual(d.lower, 7);
  t.close();
});

await test('S3-5: a setting keeps what another tab stored under a different key', async () => {
  const t = await fresh();
  t.settings.set('colors.foreground', 'red');
  // the mount's cache is loaded, then another tab writes a different key behind its back
  t.api('ana').settings.get('ana.decimals');
  t.settings.set('colors.background', 'blue');
  t.api('ana').settings.set('ana.decimals', 5);
  const all = t.settings.all();
  assert.equal(all['colors.background'], 'blue', 'the other tab\'s key survives');
  assert.equal(all['colors.foreground'], 'red');
  assert.equal(all['ana.decimals'], 5);
  t.close();
});

await test('S3-6: ROI Manager Open keeps and shows the ROIs read before a failing file', async () => {
  const t = await fresh();
  await t.api(null).openTool('roiManager');
  await sleep(50);
  const win = t.panel('roiManager') || t.shell.windows.floats.get('roiManager');
  assert.ok(win, 'ROI Manager window');
  const good = new Uint8Array(t.page.IJRoiCodec.encode({ type: 'rect', x: 2, y: 2, w: 6, h: 6 }, { name: 'ok' }));
  const bad = new Uint8Array(40).fill(7);
  t.pickFile([{ name: 'a.roi', arrayBuffer: async () => good.buffer.slice(good.byteOffset, good.byteOffset + good.byteLength) },
    { name: 'b.txt', arrayBuffer: async () => bad.buffer }]);
  const e0 = t.errors.length;
  const m0 = t.log.msgs.length;
  const r0 = t.shell.rois.length;
  const root = win.el || win.root || win.content || win;
  const open = (() => { let f = null; walk(root, (e) => { if (!f && e.tagName === 'BUTTON' && /^Open/.test(e.textContent)) f = e; }); return f; })();
  assert.ok(open, 'Open button');
  await t.gesture(() => click(open));
  await until(() => t.errors.length > e0, 'the error report');
  await sleep(100);
  assert.ok(t.shell.rois.slice(r0).some((r) => r.all && r.all.length === 1), 'the ROI overlay was refreshed (refreshRois ran) although the second file failed');
  assert.equal(t.api('ana').roiManager.list().length, 1, 'the first file stayed');
  // the list change was announced (window rows, tool refresh, saved session meta) although the second file failed
  await sleep(1400);
  assert.ok(t.log.msgs.slice(m0).some((m) => m.cmd === 'session.putMeta' && m.args && Array.isArray(m.args.rois) && m.args.rois.length === 1), 'the session meta carries the opened ROI');
  t.close();
});

await test('S2-8: a block upload that fails while the next block is still being read leaves no unhandled rejection (library Z projection)', async () => {
  const t = await boot({ channels: 1 });
  const orig = t.vol.source.open;
  t.vol.source.open = async (o) => {
    const s = await orig(o);
    const read = s.readBlock;
    let n = 0;
    s.readBlock = async (x) => { if (++n === 2) await sleep(400); return read(x); };
    return s;
  };
  let release = null, held = null;
  t.log.intercept = (m) => {
    if (m.cmd !== 'doc.project.add' || held) return undefined;
    held = m;
    return new Promise((res) => { release = res; });
  };
  const stray = [];
  const onStray = (r) => stray.push(r);
  process.on('unhandledRejection', onStray);
  try {
    t.open().catch(() => {});
    await until(() => held, 'the first block upload is in flight');
    await sleep(60);
    t.shell.opts.onCancel();
    release({ __error: 'IJ_CANCELLED' });
    await sleep(150);
    assert.deepEqual(stray.map(String), [], 'the failed upload is not an unhandled rejection while the next block is read');
    await until(() => t.log.status.includes(EN.status.cancelled), 'the cancelled sentence', 15000);
    assert.equal(t.log.errors.length, 0, 'no error box');
  } finally { process.off('unhandledRejection', onStray); }
  t.log.intercept = null;
  t.close();
});

await test('S3-3: the session locks are released only once the last flush has landed', async () => {
  const t = await boot({ channels: 1 });
  const settled = [];
  t.page.navigator.locks = { request: (name, o, cb) => { const p = cb({ name }); const rec = { name, done: false }; settled.push(rec); Promise.resolve(p).then(() => { rec.done = true; }); return Promise.resolve(); }, query: async () => ({ held: [] }) };
  await t.open();
  await until(() => settled.length > 0, 'a session lock is held');
  let release;
  const slow = new Promise((r) => { release = r; });
  t.log.intercept = (m) => (m.cmd === 'flush' ? slow : undefined);
  t.close();
  await sleep(100);
  assert.ok(settled.every((r) => !r.done), 'the locks are still held while the flush is pending');
  release({});
  await until(() => settled.every((r) => r.done), 'the locks are released after the flush');
});

console.log(passed + ' passed');
// the page under test keeps its own timers (flush cap, storage retries): nothing more to wait for
process.exit(0);
