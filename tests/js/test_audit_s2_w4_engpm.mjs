// Audit fixes (wave 4, engine / macro runtime / io): S4-6 saved-but-unedited provenance survives a crash, S10-3 a failed commit keeps the
// other documents' edits, S11-4 blank images sized from file content are charged first, S14-4 an oval polygon is bounded,
// S20b-2 Find Maxima list rows are not copied and a huge Results table is not cloned to the meta record.
//
// Run: node tests/js/test_audit_s2_w4_engpm.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './harness.mjs';
import { loadIo } from './ij_io_support.mjs';
import { rt } from './ij_macro_rt_support.mjs';

const DIR = path.join(ROOT, 'js', 'modules', 'studio', 'advanced-studio');
let passed = 0;
async function test(name, fn) { try { await fn(); passed++; console.log('  ok  ' + name); } catch (err) { console.error('FAIL ' + name); throw err; } }

// ── S14-4 ─────────────────────────────────────────────────────────────────────────────────────
await test('S14-4: xyPolygon of a giant oval throws IJ_ROI_TOO_COMPLEX before allocating; a small oval still works', () => {
  const ctx = loadIo();
  let err = null;
  try { ctx.IJRoiCodec.xyPolygon({ type: 'oval', x: 0, y: 0, w: 20000, h: 20000 }); } catch (e) { err = e; }
  assert.ok(err, 'must throw');
  assert.equal(err.code, 'IJ_ROI_TOO_COMPLEX');
  const small = ctx.IJRoiCodec.xyPolygon({ type: 'oval', x: 0, y: 0, w: 20, h: 12 });
  assert.ok(small.points.length > 4);
});

// ── S4-6 ──────────────────────────────────────────────────────────────────────────────────────
await test('S4-6: doc.markSaved on an unedited image schedules a snapshot, so a crash restore keeps savedRev', async () => {
  const t = await rt();
  const id = await t.open({ name: 'a', width: 4, height: 4, bitDepth: 8, channels: [{ data: new Uint8Array(16) }] });
  assert.equal(t.eng.inspectDoc(id).dirty, false);
  await t.ok('doc.run', { docId: id, op: 'invert', params: {}, roi: null, channel: 0 });
  await t.ok('doc.markSaved', { docId: id });
  assert.equal(t.eng.inspectDoc(id).savedRev, 1);
  t.close();
  const u = await rt();
  const id2 = await u.open({ name: 'b', width: 4, height: 4, bitDepth: 8, channels: [{ data: new Uint8Array(16) }] });
  assert.equal(u.eng.inspectDoc(id2).dirty, false, 'a fresh image is clean');
  await u.ok('doc.markSaved', { docId: id2, rev: 0 });
  assert.equal(u.eng.inspectDoc(id2).dirty, true, 'a changed savedRev with no pixel edit is dirty');
  u.close();
});

// A document from a dataset session (so it has a stored record), the engine on a storage that outlives it.
async function sessionDoc(t, key) {
  const begin = await t.ok('doc.project.begin', { name: 'img', method: 'max', width: 4, height: 4, depth: 1, channels: [{ name: 'C1', color: '#ffffff' }],
    calibration: { pixelWidth: 1, pixelHeight: 1, unit: 'px' }, provenance: { datasetId: 'ds1', sessionKey: key } });
  await t.ok('doc.project.add', { docId: begin.docId, channel: 0, y0: 0, rows: 4, z0: 0, depth: 1, data: new Uint8Array(16).fill(3) });
  await t.ok('doc.project.finish', { docId: begin.docId });
  return begin.docId;
}
async function restoredInfo(storage, key, id) {
  const u = await rt({ engine: { storage } });
  await u.ok('session.restore', { key });
  const r = await u.ok('doc.info', { docId: id });
  u.close();
  return r.info || r;
}
await test('S4-6: an unedited image saved by a macro, or by doc.markSaved, restores with its file and no unsaved mark', async () => {
  const FILE = { dir: '/Data/', name: 'x.tif', format: 'tiff' };
  // inside a macro run: E.markSaved under macroGroup, end of the run takes the snapshot (macroEnd: moved || doc.dirty)
  {
    const t0 = await rt();
    const storage = t0.W.IJEngine.createMemoryStorage();
    t0.close();
    const t = await rt({ engine: { storage } });
    let kit = null;
    const spec = t.W.IJOpRegistry.getCommand('macro.run');
    const prev = spec.handler;
    spec.handler = (a, E) => { kit = E; return prev(a, E); };
    await t.run('print(1);');
    const key = 'ds1|k|0|z|0|0|max';
    const id = await sessionDoc(t, key);
    kit.macroGroup.begin({ runId: 'r-s46', labelKey: 'op.macRun' });
    await kit.markSaved(id, { file: FILE });
    await kit.macroGroup.end('r-s46');
    await t.eng.whenIdle();
    t.close();
    const info = await restoredInfo(storage, key, id);
    assert.equal(info.file && info.file.name, 'x.tif', 'provenance.file survives the crash');
    assert.equal(info.unsaved, false, 'savedRev survives the crash');
  }
  // doc.markSaved on its own
  {
    const t0 = await rt();
    const storage = t0.W.IJEngine.createMemoryStorage();
    t0.close();
    const t = await rt({ engine: { storage } });
    const key = 'ds1|k|0|z|0|0|max';
    const id = await sessionDoc(t, key);
    await t.ok('doc.run', { docId: id, op: 'invert', params: {}, roi: null, channel: 0 });
    await t.ok('flush', {});
    await t.ok('doc.markSaved', { docId: id });
    await t.ok('flush', {});
    t.close();
    const info = await restoredInfo(storage, key, id);
    assert.equal(info.unsaved, false);
  }
});

// ── S10-3 ─────────────────────────────────────────────────────────────────────────────────────
async function commitRig(failCode, failFinalToo) {
  const t = await rt();
  const spec = t.W.IJOpRegistry.getCommand('macro.run');
  const orig = spec.handler;
  const state = { failFor: null, calls: [] };
  spec.handler = (a, E) => {
    const E2 = Object.create(E);
    E2.commitPlanes = (docId, list, o) => {
      state.calls.push({ docId, final: !!(o && o.final) });
      if (docId === state.failFor && (state.alwaysFail || (failFinalToo ? !!(o && o.final) : (!(o && o.final) && t.page.log.some((l) => /ARM/.test(l)))))) {
        return Promise.reject(Object.assign(new Error('x'), { code: failCode }));
      }
      return E.commitPlanes(docId, list, o);
    };
    return orig(a, E2);
  };
  const mkImg = (name, v) => ({ name, width: 4, height: 4, bitDepth: 8, channels: [{ data: new Uint8Array(16).fill(v) }] });
  const A = await t.open(mkImg('A', 1));
  const B = await t.open(mkImg('B', 2));
  state.failFor = A;
  return { t, A, B, state };
}
await test('S10-3: a cancelled non-final commit keeps every document for the final publish', async () => {
  const { t, A, B, state } = await commitRig('IJ_CANCELLED', false);
  const r = await t.run('selectImage(1); setPixel(0,0,99); selectImage(2); setPixel(0,0,77); print("ARM"); wait(300); updateDisplay();');
  assert.ok(!r.msg.error, 'run ended normally');
  assert.ok(state.calls.some((c) => c.docId === A && !c.final), 'the non-final commit of A was attempted');
  assert.equal(t.pixels(A)[0], 99);
  assert.equal(t.pixels(B)[0], 77);
  t.close();
});
await test('S10-3: a document whose commit fails is dropped on the final pass, the error is reported, nothing is retried or leaked', async () => {
  const { t, A, B, state } = await commitRig('IJ_OVER_BUDGET', false);
  state.alwaysFail = true;
  const r = await t.run('selectImage(1); setPixel(0,0,99); selectImage(2); setPixel(0,0,77);');
  assert.equal(t.pixels(A)[0], 1, 'A keeps its old pixels');
  state.failFor = null;
  const r2 = await t.run('selectImage(2); setPixel(0,0,55);');
  assert.ok(!r2.msg.error, 'a later run works');
  assert.equal(t.pixels(B)[0], 55);
  t.close();
});

await test('S10-3: the final pass publishes the other document, releases the failed one and rethrows; a cancelled non-final pass attempts nothing more', async () => {
  const t = await rt();
  const { Run } = t.W.IJMacroRuntime;
  const make = (failCode) => {
    const log = { commits: [], released: 0 };
    const E = {
      dims() { return {}; },
      release(n) { log.released += n; },
      reserve() {},
      commitPlanes(docId, list, o) {
        log.commits.push({ docId, final: !!(o && o.final) });
        return docId === 1 ? Promise.reject(Object.assign(new Error('x'), { code: failCode })) : Promise.resolve();
      }
    };
    const run = new Run({ runId: 'r' }, E);
    run.work.set('1.0.0.0', { docId: 1, c: 0, z: 0, t: 0, data: new Uint8Array(10), alpha: null });
    run.work.set('2.0.0.0', { docId: 2, c: 0, z: 0, t: 0, data: new Uint8Array(7), alpha: null });
    return { run, log };
  };
  let { run, log } = make('IJ_OVER_BUDGET');
  await assert.rejects(() => run.commitAll(true), (e) => e.code === 'IJ_OVER_BUDGET');
  assert.deepEqual(log.commits, [{ docId: 1, final: true }, { docId: 2, final: true }]);
  assert.equal(log.released, 10, 'only the failed document is released');
  assert.equal(run.work.size, 0);
  ({ run, log } = make('IJ_CANCELLED'));
  await assert.rejects(() => run.commitAll(false), (e) => e.code === 'IJ_CANCELLED');
  assert.deepEqual(log.commits.map((c) => c.docId), [1]);
  assert.equal(log.released, 0);
  assert.equal(run.work.size, 2);
  t.close();
});

// ── S11-4 ─────────────────────────────────────────────────────────────────────────────────────
await test('S11-4: a ROI or an XY file whose coordinates would size a huge blank image is refused as too large, and the reservation is neither leaked nor lost', async () => {
  const { frt, makeDisk } = await import('./ij_macro_files_rt_support.mjs');
  const t = await frt({ rt: { engine: { budgetBytes: 64 << 20 } } });
  let kit = null;
  const spec = t.W.IJOpRegistry.getCommand('macro.run');
  const prev = spec.handler;
  spec.handler = (a, E) => { kit = E; return prev(a, E); };
  const roiBytes = (x, y) => new Uint8Array(t.W.IJRoiCodec.encode({ type: 'rect', x, y, w: 5, h: 5 }, { name: 'far' }));
  const disk = makeDisk({
    'big.txt': '60000\t60000\n0\t0\n1\t1\n', 'small.txt': '0\t0\n10\t10\n20\t5\n', 'far.roi': roiBytes(30000, 30000), 'near.roi': roiBytes(3, 4)
  });
  t.grant('Data', disk, { mode: 'allow' });
  const msg = (path) => '{path} is too large to be read in the browser.'.replace('{path}', path);
  const text = (r) => (r.result && r.result.error ? r.result.error.message : r.error ? String(r.error.message) : null);
  t.page.answers.run = (a) => (a.name === 'XY Coordinates...'
    ? { status: 'file', text: '', current: a.current, created: [], closed: [], file: { op: 'importXY', key: 'importXY', pathText: a.options.replace(/^open=\[?|\]$/g, ''), values: {}, name: a.name, options: a.options } } : null);
  const run = (src) => t.runF(src);
  await run('print(1);');
  const free = () => kit.freeBytes();
  const before = free();

  let r = await run('run("XY Coordinates...", "open=[/Data/big.txt]");');
  assert.equal(text(r), msg('/Data/big.txt'), 'an XY file sized 60001 x 60001 is refused with the sentence, not a RangeError');
  assert.equal(free(), before, 'a refused image leaves no reservation behind');
  r = await run('open("/Data/far.roi");');
  assert.equal(text(r), msg('/Data/far.roi'), 'a ROI at 30000, 30000 is refused the same way');
  assert.equal(free(), before);

  // a small XY file: one blank image, its bytes counted once (the reservation is taken over by the document)
  r = await run('run("XY Coordinates...", "open=[/Data/small.txt]"); print(getWidth() + "x" + getHeight());');
  assert.ok(!text(r), 'the small file opens: ' + text(r));
  const [w, h] = r.log[r.log.length - 1].split('x').map(Number);
  assert.ok(w >= 10 && h >= 5);
  assert.equal(before - free(), w * h, 'exactly the bytes of the plane are held: nothing leaked, nothing counted twice');
  r = await run('close("*");');
  assert.equal(free(), before, 'closing gives them back');

  r = await run('open("/Data/near.roi"); print(getWidth() + "x" + getHeight());');
  assert.ok(!text(r), 'a ROI close to the corner opens: ' + text(r));
  t.close();
});

// ── S20b-2 ────────────────────────────────────────────────────────────────────────────────────
await test('S20b-2: owned rows are kept as they are, a table over the bound persists as an empty list, warned once; a small table is persisted whole', async () => {
  const { boot, until, sleep, EN } = await import('./ij_harness.mjs');
  const t = await boot({ volume: { width: 80, height: 60, depth: 3, channels: 1 } });
  await t.open();
  const api = t.api(null);
  const persists = () => t.log.msgs.filter((m) => m.cmd === 'session.putMeta' && m.args && m.args.results !== undefined);
  const warns = () => t.log.status.filter((x) => x === EN.warn.metaTooLarge).length;
  const rowOf = (el) => { if (!el) return null; if (el.__row) return el.__row; for (const k of el.children || []) { const r = rowOf(k); if (r) return r; } return null; };
  // a small table: every row travels in the persist message
  api.addResults(Array.from({ length: 10 }, (_, i) => ({ X: i, Y: i })), { replace: true, show: false });
  await until(() => persists().length >= 1, 'first persist', 4000);
  const small = persists()[persists().length - 1];
  assert.equal(small.args.results.length, 10, 'a small table is persisted whole');
  // a table over the bound: the rows are the command's own objects, the message carries none of them
  const rows = Array.from({ length: 100001 }, (_, i) => ({ X: i, Y: i }));
  const n0 = persists().length;
  api.addResults(rows, { replace: true, owned: true, show: true });
  await until(() => persists().length > n0, 'persist of the big table', 4000);
  const big = persists()[persists().length - 1];
  assert.deepEqual(Array.from(big.args.results), [], 'no results array above the bound');
  assert.equal(warns(), 1, 'the warning is shown');
  await sleep(50);
  assert.strictEqual(rowOf(t.panel('results')), rows[0], 'the table keeps the row objects of the command (no copy)');
  // a second persist does not warn again
  const n1 = persists().length;
  api.addResults([{ X: 1, Y: 1 }], { show: false });
  await until(() => persists().length > n1, 'second persist', 4000);
  assert.equal(warns(), 1, 'the warning is shown once');
  t.close();
});
await test('S20b-2: wiring in the sources', () => {
  const seg = fs.readFileSync(path.join(DIR, 'ij-cmds-seg.js'), 'utf8');
  assert.ok(/replace: true, owned: true/.test(seg));
  const app = fs.readFileSync(path.join(DIR, 'ij-app.js'), 'utf8');
  assert.ok(/opt\.owned === true \? rows/.test(app));
  assert.ok(/S\.results\.length > META_RESULTS_ROWS_MAX/.test(app));
});

console.log(passed + ' passed');
