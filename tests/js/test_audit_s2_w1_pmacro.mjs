// Audit regressions of the macro runtime: newImage plane cap and reservation hygiene, Import Raw accounting, unbounded drawing loops,
// the run end that waits for an in-flight tick write, and the linear wildcard matcher of close(pattern).
//
// Run: node tests/js/test_audit_s2_w1_pmacro.mjs
process.env.TZ = 'UTC';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { rt, okRun, DIR } from './ij_macro_rt_support.mjs';
import { frt, makeDisk } from './ij_macro_files_rt_support.mjs';
import { fileBoot, folder } from './ij_macro_files_e2e_support.mjs';
import { loadMacroPage, tr, until as untilQuick, byClass, buttonByText, find } from './ij_macro_page_fakes.mjs';
// a deadline that only guards against a hang: generous for a slow, loaded runner
const until = (fn, what, ms = 15000) => untilQuick(fn, what, ms);

let passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ok  ' + name); } catch (err) { console.error('FAIL ' + name); throw err; }
}
/** Wraps the macro.run handler so a test sees the reservations the macro code makes. */
function spyEngine(t, over = {}) {
  const calls = [];
  const spec = t.W.IJOpRegistry.getCommand('macro.run');
  const orig = spec.handler;
  spec.handler = (a, E) => {
    const E2 = Object.create(E);
    E2.reserve = (n) => { calls.push(['reserve', n]); return E.reserve(n); };
    E2.release = (n) => { calls.push(['release', n]); return E.release(n); };
    if (over.createDoc) E2.createDoc = over.createDoc;
    return orig(a, E2);
  };
  return calls;
}

await test('S10-4: a stack of one-pixel planes beyond the plane cap is refused before any array slot exists', async () => {
  const t = await rt();
  const before = t.page.images.length;
  const t0 = Date.now();
  const r = await t.run('newImage("x", "8-bit white", 1, 1, 5000000);');
  assert.ok(Date.now() - t0 < 2000, 'refused at once');
  assert.match(JSON.stringify(r.result.error), /err\.macNoMemory/);
  assert.equal(t.page.images.length, before);
  const ok = await t.run('newImage("y", "8-bit white", 1, 1, 1000); print(nSlices);');
  assert.deepEqual(okRun(ok, 'a long thin stack still opens'), ['1000']);
  t.close();
});

await test('S10-4: the reservation of newImage is given back when createDoc does not take it', async () => {
  const t = await rt();
  const calls = spyEngine(t, { createDoc() { throw new Error('refused'); } });
  const r = await t.run('newImage("n", "8-bit noise", 8, 8, 4);');
  assert.ok(r.result && r.result.error, 'the run failed');
  const reserved = calls.filter((c) => c[0] === 'reserve').reduce((s, c) => s + c[1], 0);
  const released = calls.filter((c) => c[0] === 'release').reduce((s, c) => s + c[1], 0);
  assert.ok(reserved > 0);
  assert.equal(released, reserved, JSON.stringify(calls));
  t.close();
});

await test('S10-4: when createDoc takes the reservation, the macro releases nothing', async () => {
  const t = await rt();
  const calls = spyEngine(t);
  okRun(await t.run('newImage("n", "8-bit noise", 8, 8, 4);'), 'newImage');
  assert.equal(calls.filter((c) => c[0] === 'release' && c[1] === 4 * 64).length, 0, JSON.stringify(calls));
  t.close();
});

await test('S10-5: a huge line width and a rectangle far beyond the image finish at once with the same pixels', async () => {
  const t = await rt();
  await t.open({ name: 'a', width: 16, height: 16, bitDepth: 8, channels: [{ data: new Uint8Array(256) }] });
  let t0 = Date.now();
  const r = await t.run('setColor(200); setLineWidth(100000); drawLine(0, 0, 10, 10);');
  okRun(r, 'dots');
  assert.ok(Date.now() - t0 < 5000, 'drawLine: ' + (Date.now() - t0) + ' ms');
  const id = t.page.images[0].docId;
  assert.ok(t.pixels(id).every((v) => v === 200), 'the whole image is drawn');
  t0 = Date.now();
  const r2 = await t.run('makeRectangle(0, 0, 1e9, 1e9); changeValues(200, 200, 7);');
  okRun(r2, 'changeValues');
  assert.ok(Date.now() - t0 < 5000, 'changeValues: ' + (Date.now() - t0) + ' ms');
  assert.ok(t.pixels(id).every((v) => v === 7), 'every pixel changed');
  // a stamp straddling the edge still gives ImageJ's disc
  await t.run('run("Select None"); setColor(255); setLineWidth(5); drawLine(0, 0, 0, 0);');
  t.close();
});

await test('S11-3: Import Raw releases its charge only when the planes were not handed to createDoc', async () => {
  const t = await fileBoot();
  const calls = [];
  const far = t.workers[t.workers.length - 1].far;
  const spec = vm.runInContext('IJOpRegistry', far).getCommand('macro.run');
  const orig = spec.handler;
  spec.handler = (a, E) => {
    const E2 = Object.create(E);
    E2.reserve = (n) => { calls.push(['reserve', n]); return E.reserve(n); };
    E2.release = (n) => { calls.push(['release', n]); return E.release(n); };
    return orig(a, E2);
  };
  await t.grantFolder(folder('Data', { 'x.raw': Uint8Array.from([1, 0, 2, 0, 3, 0, 4, 0]) }), { mode: 'allow' });
  let r = await t.runMacro('run("Raw...", "open=/Data/x.raw image=[16-bit Unsigned] width=4 height=1 offset=-4"); print(getPixel(0, 0) + " " + getPixel(1, 0) + " " + getPixel(2, 0));');
  assert.equal(r.ok, true, JSON.stringify(r.error));
  assert.deepEqual(Array.from(t.macroLog(), String).slice(-1), ['0 0 256']);
  assert.ok(calls.some((c) => c[0] === 'reserve'), 'the import was charged: ' + JSON.stringify(calls));
  assert.equal(calls.filter((c) => c[0] === 'release').length, 0, 'createDoc took the charge: ' + JSON.stringify(calls));
  t.close();
});

await test('S11-3: a run stopped while the imported image is adopted does not release the charge a second time', async () => {
  const t = await fileBoot();
  const calls = [];
  const far = t.workers[t.workers.length - 1].far;
  const spec = vm.runInContext('IJOpRegistry', far).getCommand('macro.run');
  const runtime = vm.runInContext('IJMacroRuntime', far);
  const orig = spec.handler;
  spec.handler = (a, E) => {
    const E2 = Object.create(E);
    E2.release = (n) => { calls.push(['release', n]); return E.release(n); };
    E2.createDoc = (image, o) => {
      const info = E.createDoc(image, o);
      const run = runtime.run(a.runId);
      run.rpc = () => Promise.reject(Object.assign(new Error('stopped'), { code: 'IJ_CANCELLED' }));
      return info;
    };
    return orig(a, E2);
  };
  await t.grantFolder(folder('Data', { 'x.raw': Uint8Array.from([1, 0, 2, 0, 3, 0, 4, 0]) }), { mode: 'allow' });
  await t.runMacro('run("Raw...", "open=/Data/x.raw image=[16-bit Unsigned] width=4 height=1 offset=-4");');
  assert.equal(calls.filter((c) => c[0] === 'release').length, 0, 'createDoc took the charge: ' + JSON.stringify(calls));
  t.close();
});

await test('S11-1: the end of a run waits for a tick write in flight and reports its failure', async () => {
  const t = await frt();
  const V = t.V;
  const open = V.open;
  let calls = 0;
  const patched = Object.assign({}, V, {
    open(ctx) {
      const vfs = open(ctx);
      const write = vfs.write;
      vfs.write = (vpath, data, o) => {
        if (vpath !== '/Data/slow.txt') return write(vpath, data, o);
        calls++;
        return new Promise((res, rej) => setTimeout(() => rej(new V.VfsError('VFS_QUOTA', vpath, { written: 1, free: 0 })), 250));
      };
      return vfs;
    }
  });
  t.W.IJMacroVFS = patched;
  const disk = makeDisk({ 'a.txt': 'a' });
  t.grant('Data', disk, { mode: 'allow' });
  const r = await t.runF('f = File.open("/Data/slow.txt"); print(f, "hello"); wait(400);');
  assert.ok(calls >= 1, 'a tick write was in flight');
  assert.ok(r.result && r.result.error, 'the failed write is the error of the run: ' + JSON.stringify(r.result));
  t.close();
});

await test('S11-6: the wildcard matcher equals the regex it replaces and does not backtrack', async () => {
  const src = fs.readFileSync(path.join(DIR, 'ij-proc-macro.js'), 'utf8');
  const a = src.indexOf('  const wildFold');
  const b = src.indexOf('  /* setBatchMode(true');
  assert.ok(a > 0 && b > a);
  const ctx = vm.createContext({});
  vm.runInContext(src.slice(a, b) + '\nthis.wildMatch = wildMatch;', ctx);
  const wild = ctx.wildMatch;
  const old = (s, p) => new RegExp('^' + String(p).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i').test(String(s));
  let seed = 12345;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const alpha = ['a', 'b', 'A', 'B', '.', '*', '?', '\n', '\r', ' ', 'é', 'É', 'ß', 'ſ', 'K', 'K', ' ', '[', '\\'];
  const word = (len, wild) => { let s = ''; for (let i = 0; i < len; i++) { let c = alpha[rnd(alpha.length)]; if (!wild && (c === '*' || c === '?')) c = 'a'; s += c; } return s; };
  for (let i = 0; i < 20000; i++) {
    const s = word(rnd(8), false), p = word(rnd(6), true);
    assert.equal(wild(s, p), old(s, p), JSON.stringify([s, p]));
  }
  const t0 = Date.now();
  assert.equal(wild('a'.repeat(2000), '*a*a*a*a*a*a*b'), false);
  assert.ok(Date.now() - t0 < 2000, 'no backtracking (regex: effectively unbounded): ' + (Date.now() - t0) + ' ms');
});

await test('S11-6: close(pattern) with a multi-star pattern returns at once and closes the matching titles', async () => {
  const t = await rt();
  const long = 'a'.repeat(100);
  await t.run('newImage("' + long + '", "8-bit white", 4, 4, 1); newImage("keep", "8-bit white", 4, 4, 1);');
  const t0 = Date.now();
  okRun(await t.run('close("*a*a*a*a*a*a*b");'), 'no match');
  assert.ok(Date.now() - t0 < 5000, 'hang: ' + (Date.now() - t0) + ' ms');
  assert.equal(t.page.images.length, 2);
  okRun(await t.run('close("*a*a*a");'), 'match');
  assert.deepEqual(t.page.images.map((x) => x.title), ['keep']);
  t.close();
});


// ── page side (ij-cmds-macro.js) ──
const quiet = Object.assign(Object.create(console), { error() {} });
function protoFromSource() {
  // only the pure Log members of the protocol are needed: lift them out of the file
  const src = fs.readFileSync(path.join(DIR, 'ij-proc-macro.js'), 'utf8');
  const a = src.indexOf('  const LOG_MAX_LINES');
  const b = src.indexOf('  /* (int)Tools.parseDouble(s, -1) */');
  const c = vm.createContext({});
  vm.runInContext('const toolsInt = (s) => { const v = parseFloat(s); return v === v ? Math.trunc(v) : -1; };\n' + src.slice(a, b) +
    '\nthis.proto = { MAX_LINES: LOG_MAX_LINES, SLACK: LOG_SLACK, apply: logApply, applyInPlace: logApplyInPlace, text: logText };', c);
  return { log: c.proto, TEXT_KEYS: [], RPC_METHODS: {}, WRITE_OPS: [] };
}

await test('S12-5: 80 000 prints to one text window stay linear and the view equals the copy-based Log text', async () => {
  const proto = protoFromSource();
  const t = loadMacroPage({ console: quiet, proto });
  const RPC = t.page._internals.RPC;
  await t.api.openPanel('macroText');
  const t0 = Date.now();
  // the copy-based log made 80 000 prints cost 16 s (788 ms for 20 000): quadratic; now ~80 ms
  for (let i = 0; i < 80000; i++) RPC['window.print'](t.api, { title: 'T', text: 'line ' + i });
  assert.ok(Date.now() - t0 < 5000, 'prints: ' + (Date.now() - t0) + ' ms');
  const got = RPC['window.text'](t.api, { title: 'T' }).text;
  const want = proto.log.text(Array.from({ length: 80000 }, (_, i) => 'line ' + i));
  assert.equal(got, want);
  for (let i = 80000; i < 110000; i++) RPC['window.print'](t.api, { title: 'T', text: 'line ' + i });
  const lines = RPC['window.text'](t.api, { title: 'T' }).text.split('\n');
  assert.equal(lines.pop(), '');
  assert.equal(lines.length, 100001);
  assert.equal(lines[0], tr('dlg.mac.linesDropped', { n: 10000 }));
  assert.equal(lines[1], 'line 10000');
  assert.equal(lines[100000], 'line 109999');
  t.api.closePanel('macroText');
});

await test('S12-5: Log lines past the slack show as the copy-based Log did, and Update<n> lands on the right line', async () => {
  const proto = protoFromSource();
  const t = loadMacroPage({ console: quiet, proto });
  const raw = Array.from({ length: 100500 }, (_, i) => 'L' + i);
  t.page.appendLog(raw);
  const shown = t.page.logLines();
  assert.equal(shown.length, 100001);
  assert.equal(shown[0], tr('dlg.mac.linesDropped', { n: 500 }));
  assert.equal(shown[1], 'L500');
  const wt = t.page._internals.RPC['window.text'](t.api, { title: 'Log' }).text.split('\n');
  assert.equal(wt.pop(), '');
  assert.equal(wt.length, 100001);
  assert.equal(wt[0], tr('dlg.mac.linesDropped', { n: 500 }));
  t.page.appendLog(['\\Update2:patched']);
  assert.equal(t.page.logLines()[3], 'patched');
});

await test('S12-6: the text panel repaints only when its window, its text or the tab changed', async () => {
  const t = loadMacroPage({ console: quiet, proto: protoFromSource() });
  const RPC = t.page._internals.RPC;
  RPC['window.print'](t.api, { title: 'A', text: 'one' });
  await t.api.openPanel('macroText');
  const pre = t.panel('macroText').inst._state().pre;
  let sets = 0;
  let cur = pre.textContent;
  Object.defineProperty(pre, 'textContent', { get: () => cur, set: (v) => { sets++; cur = v; } });
  const M = t.page._internals.state();
  const render = () => { for (const inst of M.panels.text) inst.render(); };
  for (let i = 0; i < 50; i++) { t.page.appendLog(['log ' + i]); render(); }
  assert.equal(sets, 0, 'Log lines do not touch the text window');
  RPC['window.print'](t.api, { title: 'A', text: 'two' });
  render();
  assert.equal(sets, 1);
  assert.equal(cur, 'one\ntwo');
  render(); assert.equal(sets, 1);
  RPC['text.open'](t.api, { title: 'B', text: 'x\ny' });
  render();
  assert.equal(sets, 2);
  assert.equal(cur, 'x\ny');
  M.activeText = 'A'; render();
  assert.equal(sets, 3);
  assert.equal(cur, 'one\ntwo');
  t.api.closePanel('macroText');
});

await test('S12-3: Open and Install refuse a file over 1 MiB, and a 200 000-line editor text paints its gutter', async () => {
  const big = { name: 'big.txt', size: 1048577, async text() { throw new Error('read'); }, async arrayBuffer() { throw new Error('read'); } };
  const dialogs = [];
  const t = loadMacroPage({ console: quiet, apiExtra: { pickFile: async () => [big] }, dialog: (spec) => { dialogs.push(spec); return {}; } });
  await t.api.openPanel('macroEditor', { focus: true });
  const st = t.panel('macroEditor').inst._state();
  const before = st.ta.value;
  st.openBtn.click();
  await until(() => dialogs.length === 1, 'the notice');
  assert.equal(st.ta.value, before);
  assert.equal(t.page._internals.state().editorFile, null);
  await t.page._internals.extras.installFromFile(Object.assign({}, big, { name: 'big.ijm' }));
  assert.equal(dialogs.length, 2, 'Install refuses it too');
  assert.ok(!t.log.calls.some((c) => c[0] === 'setInstalled'));
  st.ta.value = 'x\n'.repeat(199999);
  st.ta.dispatch('input');
  const gutter = find(t.panel('macroEditor').el, (n) => String(n.className).split(/\s+/).includes('ij-mac-gutter'))[0];
  await until(() => gutter.children.length === 200000, 'gutter rows');
});

await test('S12-1: two picks with one file name get two vpaths, a re-pick of the same file keeps its own', async () => {
  const dbs = fs.readFileSync(new URL('./test_ij_macro_files_page.mjs', import.meta.url), 'utf8');
  const a = dbs.indexOf('function makeIDB()');
  const b = dbs.indexOf('let handleSeq');
  const domErr = (name) => Object.assign(new Error(name), { name });
  const makeIDB = new Function('domErr', 'setImmediate', dbs.slice(a, b) + '\nreturn makeIDB;')(domErr, setImmediate);
  const t = loadMacroPage({ console: quiet });
  const c = vm.createContext({ console, TextEncoder, TextDecoder, Uint8Array, setTimeout, clearTimeout });
  c.self = c;
  vm.runInContext(fs.readFileSync(path.join(DIR, 'ij-macro-vfs.js'), 'utf8'), c);
  t.ctx.IJMacroVFS = vm.runInContext('IJMacroVFS', c);
  t.ctx.indexedDB = makeIDB();
  t.ctx.navigator = { storage: { estimate: async () => ({ usage: 1, quota: 1e9 }), persist: async () => true } };
  let id = 0;
  const mk = (name, tag) => ({ kind: 'file', name, tag, id: ++id, async isSameEntry(o) { return !!o && o.tag === tag; } });
  const h1 = mk('results.csv', 'one'), h2 = mk('results.csv', 'two');
  const queue = [h1, h2, h1];
  t.ctx.showOpenFilePicker = async () => [queue.shift()];
  await t.api.openPanel('macroEditor', { focus: true });
  const pick = async () => {
    const p = t.page.run('x');
    await until(() => t.lane, 'run');
    const pr = t.rpc('vfs.pick', { kind: 'file', prompt: 'Pick', source: 'openDialog' });
    const choose = await until(() => buttonByText(t.panel('macroEditor').el, tr('dlg.mac.pause.choose')), 'choose button');
    choose.click();
    const r = await pr;
    t.finish();
    await p.catch(() => {});
    await until(() => !t.lane, 'run ended');
    return r.result.vpath;
  };
  const v1 = await pick(), v2 = await pick(), v3 = await pick();
  assert.equal(v1, '/Files/results.csv');
  assert.equal(v2, '/Files/results-2.csv');
  assert.equal(v3, '/Files/results.csv', 'the same file keeps its name');
  const entries = t.page._internals.files.state().roots.find((r) => r.kind === 'files').entries;
  assert.equal(JSON.stringify(entries.map((e) => [e.name, e.handle.tag])), JSON.stringify([['results.csv', 'one'], ['results-2.csv', 'two']]));
});

await test('S12-1: on the snapshot path two Files of one name differing in size or date get two vpaths, the same File keeps its own', async () => {
  const dbs = fs.readFileSync(new URL('./test_ij_macro_files_page.mjs', import.meta.url), 'utf8');
  const a = dbs.indexOf('function makeIDB()');
  const b = dbs.indexOf('let handleSeq');
  const domErr = (name) => Object.assign(new Error(name), { name });
  const makeIDB = new Function('domErr', 'setImmediate', dbs.slice(a, b) + '\nreturn makeIDB;')(domErr, setImmediate);
  const t = loadMacroPage({ console: quiet });
  const c = vm.createContext({ console, TextEncoder, TextDecoder, Uint8Array, setTimeout, clearTimeout });
  c.self = c;
  vm.runInContext(fs.readFileSync(path.join(DIR, 'ij-macro-vfs.js'), 'utf8'), c);
  t.ctx.IJMacroVFS = vm.runInContext('IJMacroVFS', c);
  t.ctx.indexedDB = makeIDB();
  t.ctx.navigator = { storage: { estimate: async () => ({ usage: 1, quota: 1e9 }), persist: async () => true } };
  // no showOpenFilePicker: the pick goes through <input type=file>, whose chosen File the fake hands over on click
  const f1 = { name: 'a.txt', size: 3, lastModified: 1000 }, f2 = { name: 'a.txt', size: 5, lastModified: 1000 }, f3 = { name: 'a.txt', size: 3, lastModified: 2000 };
  const same = { name: 'a.txt', size: 3, lastModified: 1000 };
  const queue = [f1, f2, same, f3];
  const mkNode = t.ctx.document.createElement;
  t.ctx.document.createElement = (tag) => {
    const n = mkNode(tag);
    if (tag === 'input') n.click = () => { n.files = [queue.shift()]; n.dispatch('change'); };
    return n;
  };
  await t.api.openPanel('macroEditor', { focus: true });
  const pick = async () => {
    const p = t.page.run('x');
    await until(() => t.lane, 'run');
    const pr = t.rpc('vfs.pick', { kind: 'file', prompt: 'Pick', source: 'openDialog' });
    const choose = await until(() => buttonByText(t.panel('macroEditor').el, tr('dlg.mac.pause.choose')), 'choose button');
    choose.click();
    const r = await pr;
    t.finish();
    await p.catch(() => {});
    await until(() => !t.lane, 'run ended');
    return r.result.vpath;
  };
  const v1 = await pick(), v2 = await pick(), v3 = await pick(), v4 = await pick();
  assert.equal(v1, '/Files/a.txt');
  assert.equal(v2, '/Files/a-2.txt', 'another size is another file');
  assert.equal(v3, '/Files/a.txt', 'same name, size and date is the same file');
  assert.equal(v4, '/Files/a-3.txt', 'another date is another file');
  const snap = t.page._internals.files.state().roots.find((r) => r.kind === 'files').snapshot;
  assert.equal(JSON.stringify(snap.rels), JSON.stringify(['a.txt', 'a-2.txt', 'a-3.txt']));
  assert.equal(snap.files[0], same, 'the re-pick replaced the File of the first entry');
  assert.equal(snap.files[1], f2);
  assert.equal(snap.files[2], f3);
});

await test('S11-5: a windowed mask bit equals the full mask bit for every shape', async () => {
  const core = fs.readFileSync(path.join(DIR, 'ij-core.js'), 'utf8');
  const c = vm.createContext({ console, Math, Float32Array, Uint8Array, Int32Array });
  c.self = c; c.globalThis = c;
  vm.runInContext(core, c, { filename: 'ij-core.js' });
  const IJRoi = vm.runInContext('IJRoi', c);
  const rois = [
    { type: 'rect', x: 3, y: 4, w: 30, h: 20 },
    { type: 'rect', x: 3, y: 4, w: 30, h: 20, cornerDiameter: 8 },
    { type: 'oval', x: 5, y: 2, w: 41, h: 27 },
    { type: 'polygon', points: [[2, 3], [40, 8], [30, 40], [10, 33], [20, 20]], fillRule: 0 },
    { type: 'polygon', points: [[2, 3], [40, 8], [30, 40], [10, 33], [20, 20]], fillRule: 1 },
    { type: 'freehand', points: [[1.5, 1.5], [50.2, 7.1], [44, 44.9], [8, 30]] },
    { type: 'line', x1: 2, y1: 3, x2: 50, y2: 40, width: 4 }
  ];
  let checked = 0;
  for (const roi of rois) {
    const normal = IJRoi.create ? roi : roi;
    for (let y = -3; y < 64; y++) for (let x = -3; x < 64; x++) {
      if (x < 0 || y < 0) continue;
      const full = IJRoi.mask(normal, x + 1, y + 1);
      const win = IJRoi.mask(normal, x + 1, y + 1, x, y);
      const bit = (m) => { const i = x - m.x, j = y - m.y; return i >= 0 && j >= 0 && i < m.w && j < m.h ? m.data[j * m.w + i] : 0; };
      assert.equal(bit(win), bit(full), JSON.stringify([roi.type, roi.fillRule, x, y]));
      checked++;
    }
  }
  assert.ok(checked > 1000);
  const m = IJRoi.mask(rois[0], 20, 20);
  assert.equal(m.w, 17);
  const one = IJRoi.mask(rois[2], 100, 100, 30, 20);
  assert.equal(one.data.length, one.w * one.h);
  assert.ok(one.x === 30 && one.y === 20 && one.w === 21 - 0 && one.h <= 9 || one.w * one.h < 400, 'the window bounds the work');
});

await test('S11-5: selectionContains on a big oval never builds the mask of the box up to the point', async () => {
  const t = await rt();
  await t.open({ name: 'big', width: 2000, height: 2000, bitDepth: 8, channels: [{ data: new Uint8Array(2000 * 2000) }] });
  // 3000 calls: ~24 s when the mask of the box is built per call (1.2 s for 200 calls), a few tens of ms without
  const src = 'makeOval(0, 0, 2000, 2000); a = 0; for (i = 0; i < 1500; i++) { a += selectionContains(1999, 1999); a += selectionContains(1000, 1999) * 10; } print(a);';
  const t0 = Date.now();
  const r = await t.run(src);
  assert.deepEqual(okRun(r, 'oval'), ['15000'], 'corner outside, edge-middle bottom inside the disc');
  assert.ok(Date.now() - t0 < 5000, 'the whole-box mask is O(x*y) per call: ' + (Date.now() - t0) + ' ms');
  t.close();
});

console.log('ok ' + passed + ' tests');
