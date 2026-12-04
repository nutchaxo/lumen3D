// Audit fixes of the Advanced Studio engine and controller (ij-engine.js / ij-app.js): a stored session whose images
// cannot all be restored is kept, not discarded; an unreadable record is skipped and said; a preview near the budget never
// rebuilds the pyramid outside it; the Median / rank dialogs stop at ImageJ's radius; a flush reports a macro-born image as
// unsafe until the run ends; a failed meta write is retried and reported until it is stored.
//
// The sentences new to the lang files (recover.failed, dlg.previewNoMemory) are read through the plugin's own tr(): until the
// lang files carry them the page shows the key itself, which is what these tests accept.
//
// Run: node tests/js/test_audit_s2_w1_engapp.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';
import { makeShellStub, boot as harnessBoot } from './ij_harness.mjs';
import { FAKE_SOURCES, startRun } from './ij_macro_plumbing_fakes.mjs';

const DIR = path.join(ROOT, 'js', 'modules', 'studio', 'advanced-studio');
const EN = JSON.parse(fs.readFileSync(path.join(DIR, 'lang', 'en.json'), 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what, ms = 15000) {
  const t0 = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - t0 > ms) throw new Error('timeout: ' + what);
    await sleep(5);
  }
}

// ── a minimal DOM ──────────────────────────────────────────────────────────────────────────────
function fakeEl(tag) {
  const listeners = {};
  const el = {
    tagName: String(tag).toUpperCase(), children: [], style: {}, className: '', textContent: '', hidden: false,
    classList: { add() {}, remove() {}, contains: () => false, toggle() {} },
    appendChild(c) { this.children.push(c); c.parentNode = this; return c; },
    remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((x) => x !== this); },
    setAttribute() {}, removeAttribute() {}, addEventListener(t, f) { (listeners[t] = listeners[t] || []).push(f); },
    removeEventListener() {}, focus() {}, click() { el.clicked = true; }, select() {}, listeners,
    getContext: () => ({ clearRect() {}, fillRect() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, fillText() {}, set fillStyle(v) {}, set strokeStyle(v) {}, set lineWidth(v) {}, set font(v) {} }),
    clientWidth: 800, clientHeight: 600, scrollTop: 0, scrollHeight: 0
  };
  return el;
}

// ── a synthetic volume behind ctx.studio.source ─────────────────────────────────────────────────
const W = 40, H = 30, D = 5, CH = 2;
const value = (c, z, y, x) => ((x * 3 + y * 5 + z * 17 + c * 40 + ((x * y) % 11) * 9 + ((x ^ y) % 7) * 13) % 251) + 1;
const refMax = (c, y, x) => { let m = 0; for (let z = 0; z < D; z++) m = Math.max(m, value(c, z, y, x)); return m; };
const refSum = (c, y, x) => { let s = 0; for (let z = 0; z < D; z++) s += value(c, z, y, x); return s; };

function makeSource(log) {
  const desc = {
    available: true, datasetId: '3d/FLOW', datasetName: 'FLOW', formatVersion: 4, treeKey: 'tree1', timepoint: null,
    channels: [{ index: 0, name: 'DAPI', color: '#4488ff' }, { index: 1, name: 'GFP', color: '#44ff44' }],
    axis: 'z', uAxis: 'x', vAxis: 'y', displayedLevel: 0, figureProjection: 'max', orientation: { rollDeg: 0, back: false },
    levels: [{ level: 0, dims: { x: W, y: H, z: D }, voxelUm: { x: 0.5, y: 0.5, z: 2 }, width: W, height: H, indices: [0, 1, 2, 3, 4] }]
  };
  const source = {
    describe: () => desc,
    async open({ level, signal }) {
      log.opened = (log.opened || 0) + 1;
      const s = {
        level, width: W, height: H, depth: D, bandRows: 16, zChunk: 2,
        estimateBytes: () => W * H * D * CH,
        assertFrame() { if (log.frameLost) throw Object.assign(new Error('frame'), { code: 'STUDIO_FRAME_LOST' }); },
        released: 0, release() { this.released++; log.released = (log.released || 0) + 1; },
        async readBlock({ y0, y1, z0, z1, channels, signal: sg }) {
          if (log.slow) await sleep(log.slow);
          if (sg && sg.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
          log.blocks = (log.blocks || 0) + 1;
          const rows = y1 - y0, depth = z1 - z0;
          const data = channels.map((c) => {
            const a = new Uint8Array(depth * rows * W);
            for (let z = 0; z < depth; z++) for (let y = 0; y < rows; y++) for (let x = 0; x < W; x++) a[(z * rows + y) * W + x] = value(c, z0 + z, y0 + y, x);
            return a;
          });
          return { width: W, rows, depth, data };
        }
      };
      log.session = s;
      return s;
    }
  };
  return { desc, source };
}

// ── the sandbox: real pure modules + engine + controller ────────────────────────────────────────
function boot() {
  const log = {};
  const sandbox = { console, setTimeout, clearTimeout, MessageChannel, performance, TextEncoder, TextDecoder, AbortController, Blob, queueMicrotask };
  sandbox.self = sandbox;
  sandbox.navigator = { storage: { persist: async () => true, estimate: async () => ({ quota: 1e12, usage: 0 }) } };
  sandbox.localStorage = { getItem: () => null, setItem() {} };
  sandbox.URL = { createObjectURL(b) { log.download = b; return 'blob:fake'; }, revokeObjectURL() {} };
  sandbox.document = Object.assign(fakeEl('document'), {
    createElement: (tag) => { const e = fakeEl(tag); (log.created = log.created || []).push(e); return e; }, body: fakeEl('body'), visibilityState: 'visible', addEventListener() {}, removeEventListener() {}
  });
  sandbox.getComputedStyle = () => ({ getPropertyValue: () => '' });
  sandbox.requestAnimationFrame = (f) => setTimeout(f, 0);
  vm.createContext(sandbox);
  for (const f of ['ij-core.js', 'ij-analysis.js', 'ij-proc-shared.js', 'ij-engine.js']) vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), sandbox, { filename: f });

  // A Worker whose far side is the real engine.
  const workers = [];
  sandbox.Worker = class FakeWorker {
    constructor(url) {
      this.url = url; this.dead = false; this.onmessage = null; this.onerror = null;
      const self = this;
      this.far = { onmessage: null, navigator: {}, postMessage(m) { if (!self.dead) setTimeout(() => self.onmessage && self.onmessage({ data: m }), 0); } };
      this.inited = false; this.engine = null;
      workers.push(this);
    }
    postMessage(m) {
      if (this.dead) return;
      if (m && m.init && log.initFails) { setTimeout(() => this.onmessage && this.onmessage({ data: { event: 'initError', code: 'IJ_WORKER_INIT' } }), 0); return; }
      (log.msgs = log.msgs || []).push(m);
      // log.intercept(m) answers a request itself: a result, or { __error: code }.
      if (m && m.cmd && log.intercept) {
        const r = log.intercept(m);
        if (r !== undefined) {
          const data = r && r.__error ? { id: m.id, ok: false, error: { code: r.__error, message: r.__error } } : { id: m.id, ok: true, result: r };
          setTimeout(() => this.onmessage && this.onmessage({ data }), 0);
          return;
        }
      }
      if (m && m.init) {
        log.init = m.init;
        this.engine = sandbox.IJEngine.start(this.far, { storage: 'memory', idleMs: 3600000, bandPixels: 1 << 20, budgetBytes: m.init.budgetBytes });
        return;
      }
      setTimeout(() => { if (!this.dead && this.far.onmessage) this.far.onmessage({ data: m }); }, 0);
    }
    terminate() { this.dead = true; }
    crash() { this.dead = true; if (this.onerror) this.onerror({ message: 'boom', preventDefault() {} }); }
  };

  // Dialogs: scripted answers keyed by what the dialog asks for.
  const script = { dialogs: [], asks: [] };
  log.dialogSpecs = [];
  const answer = (spec) => {
    log.dialogSpecs.push(spec);
    const next = script.dialogs.shift();
    if (typeof next === 'function') return next(spec);
    if (next !== undefined) return next;
    const v = {};
    for (const f of spec.fields || []) if (f.type !== 'message') v[f.id] = f.value;
    return v;
  };
  sandbox.Dialog = { ask: async (cfg) => { script.asks.push(cfg); const n = script.nextAsk; if (n) { script.nextAsk = null; return n; } const o = (cfg.options || []).find((x) => x.primary) || cfg.options[0]; return o.id; }, isOpen: () => false };

  // The chrome of ij-view.js, recorded.
  const stub = makeShellStub({ fakeEl, answer, ask: (s) => sandbox.Dialog.ask(s), status: [] });
  const shells = stub.shells;
  sandbox.IJShell = { create: stub.create };
  // The page loads the P-io module before ij-app.js (plugin.json scripts): File > Open dispatches through IJFileKinds.
  vm.runInContext(fs.readFileSync(path.join(DIR, 'ij-proc-io.js'), 'utf8'), sandbox, { filename: 'ij-proc-io.js' });
  vm.runInContext(fs.readFileSync(path.join(DIR, 'ij-app.js'), 'utf8') + '\n;globalThis.__IJApp = IJApp;', sandbox, { filename: 'ij-app.js' });

  // Plugin ctx.
  const { desc, source } = makeSource(log);
  const interp = (s, p) => String(s).replace(/\{(\w+)\}/g, (m, k) => (p && p[k] !== undefined ? p[k] : m));
  const lookup = (k) => k.split('.').reduce((a, c) => (a && a[c] !== undefined ? a[c] : undefined), EN);
  const ctx = {
    i18n: { t: (k, p) => { const v = lookup(k); return typeof v === 'string' ? interp(v, p) : k; } },
    plugin: { assetUrl: (r) => 'asset/' + r, fileUrl: (r) => 'blob:' + r },
    studio: { source, getDocument: () => null }
  };
  const root = fakeEl('div'); root.classList = { add() {}, remove() {}, contains: () => false };
  const api = { exits: 0, closes: 0, async exit() { api.exits++; return true; }, async close() { api.closes++; return true; }, getDocument: () => null, token: () => 1 };
  return { sandbox, IJApp: sandbox.__IJApp, log, script, shells, workers, ctx, api, root, desc };
}

// A request straight to the engine behind a fake worker (works after the worker was terminated).
let engineSeq = 900000;
function engineCall(w, cmd, args) {
  return new Promise((resolve, reject) => {
    const id = ++engineSeq, orig = w.far.postMessage;
    w.far.postMessage = (m) => {
      if (m && m.id === id) { w.far.postMessage = orig; if (m.ok) resolve(m.result); else reject(Object.assign(new Error('engine'), m.error || {})); } else orig.call(w.far, m);
    };
    w.far.onmessage({ data: { id, cmd, args: args || {} } });
  });
}
const cmdOf = (shell, id) => shell.opts.commands.find((c) => c.id === id);
const run = async (shell, id) => { const c = cmdOf(shell, id); assert.ok(c, 'command ' + id); assert.ok(c.enabled(shell.opts.getState()), id + ' is enabled'); await shell.opts.onCommand(c, { source: 'menu' }); };
const pix = async (shell, x, y) => (await shell.opts.readPixel(x, y));
const J = (x) => JSON.parse(JSON.stringify(x));

const loadIn = async (t, dlg) => {
  t.script.dialogs.push(dlg || { method: 'max', start: 1, stop: D, level: 0 });
  t.IJApp.mount(t.root, { ctx: t.ctx, api: t.api });
  const sh = await until(() => t.shells[0], 'shell');
  await until(() => sh.images.filter(Boolean).some((i) => i.docId !== -1 && !(i.docId <= -1000) && i.name), 'loaded');
  return sh;
};

// ── the bare engine, as tests/js/test_audit_f14_engine.mjs loads it ─────────────────────────────
const esb = { console, setTimeout, clearTimeout, MessageChannel, performance, TextEncoder, TextDecoder };
esb.self = esb;
vm.createContext(esb);
for (const f of ['ij-core.js', 'ij-analysis.js', 'ij-engine.js']) vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), esb, { filename: f });
const { IJEngine, IJOps, IJFilters } = esb;
const A = (x) => Array.from(x);
const closers = [];
function client(opts = {}) {
  const log = [], waiters = new Map(), hooks = [];
  let n = 0;
  const fake = {
    navigator: {}, onmessage: null,
    postMessage(m) {
      log.push(m);
      if (m.id !== undefined && 'ok' in m) { const w = waiters.get(m.id); if (w) { waiters.delete(m.id); w(m); } }
      else for (const h of hooks) h(m);
    }
  };
  const eng = IJEngine.start(fake, Object.assign({ storage: 'memory', idleMs: 3600000, bandPixels: 1 << 20 }, opts));
  closers.push(() => eng.dispose());
  const c = {
    log, eng, hooks,
    call(cmd, args) { return new Promise((res) => { const id = ++n; waiters.set(id, res); fake.onmessage({ data: { id, cmd, args } }); }); },
    async ok(cmd, args) { const m = await c.call(cmd, args); assert.ok(m.ok, `${cmd} failed: ${m.error && m.error.code}`); return m.result; },
    events(name) { return log.filter((m) => m.event === name); },
    async makeDoc(Wd, Hd, chans, o = {}) {
      const method = o.method || 'max';
      const begin = await c.ok('doc.project.begin', {
        docId: o.docId, name: 'img', method, width: Wd, height: Hd, depth: 1,
        channels: chans.map((_, i) => ({ name: 'C' + (i + 1), color: '#ffffff' })),
        calibration: { pixelWidth: 0.5, pixelHeight: 0.5, unit: 'µm' },
        provenance: { datasetId: 'ds1', sessionKey: o.sessionKey || 'ds1|k|0|z|0|0|' + method }
      });
      for (let i = 0; i < chans.length; i++) await c.ok('doc.project.add', { docId: begin.docId, channel: i, y0: 0, rows: Hd, z0: 0, depth: 1, data: Uint8Array.from(chans[i]) });
      const fin = await c.ok('doc.project.finish', { docId: begin.docId });
      return { id: begin.docId, info: fin.info };
    },
    async plane(id, ch = 0) { const t = await c.ok('doc.tile', { docId: id, channel: ch, level: 0, tx: 0, ty: 0 }); return t.data; }
  };
  return c;
}
function blobImage(Wd, Hd, seed) {
  let s = seed >>> 0;
  const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const d = new Uint8Array(Wd * Hd);
  for (let y = 0; y < Hd; y++) for (let x = 0; x < Wd; x++) {
    const bump = 120 * Math.exp(-(((x - Wd * 0.3) ** 2 + (y - Hd * 0.4) ** 2) / 120)) + 90 * Math.exp(-(((x - Wd * 0.7) ** 2 + (y - Hd * 0.7) ** 2) / 60));
    d[y * Wd + x] = Math.min(255, Math.floor(bump + r() * 40));
  }
  return d;
}
const quiet = (fn) => async (...a) => { const q = console.error; console.error = () => {}; try { return await fn(...a); } finally { console.error = q; } };

// ═════════════ S5-6: a record that cannot be a document is skipped and said, the others restore ═════════════
await quiet(async () => {
  const base = IJEngine.createMemoryStorage();
  const key = 'ds1|bad|0';
  const a = client({ storage: base });
  const ids = [];
  for (let k = 0; k < 4; k++) ids.push((await a.makeDoc(8, 8, [Uint8Array.from({ length: 64 }, (_, i) => i + k)], { sessionKey: key })).id);
  await a.eng.whenIdle();
  a.eng.dispose();
  const wrong = (Ctor, len) => (s) => Object.assign({}, s, {
    channels: s.channels.map((c) => Object.assign({}, c, { data: new Ctor(len), planes: c.planes && c.planes.map(() => ({ data: new Ctor(len) })) }))
  });
  const damage = {
    [ids[1]]: (s) => Object.assign({}, s, { channels: [] }),
    [ids[2]]: wrong(Uint8Array, 5),
    [ids[3]]: wrong(Uint16Array, 64)
  };
  const hurt = Object.assign({}, base, {
    async load(k, what) {
      const r = await base.load(k, what);
      const f = what && damage[what.docId];
      if (f && r && r.docs[what.docId]) { const rec = r.docs[what.docId]; r.docs[what.docId] = Object.assign({}, rec, { snapshot: f(rec.snapshot || rec.baseline), baseline: null }); }
      return r;
    }
  });
  const b = client({ storage: hurt });
  const res = await b.ok('session.restore', { key });
  assert.deepEqual(A(res.docIds), [ids[0]], 'only the intact image is restored');
  for (const bad of [ids[1], ids[2], ids[3]]) {
    assert.ok(res.warnings.some((w) => w.docId === bad && w.code === 'IJ_RESTORE_FAILED' && w.cause === 'IJ_BAD_RECORD'), 'a damaged record is a failed restore (its session is kept): ' + bad + ': ' + JSON.stringify(res.warnings));
  }
  const again = client({ storage: base });
  assert.equal((await again.ok('session.restore', { key })).docIds.length, 4, 'the stored records of the skipped images are kept');
})();

// ═════════════ L6-6: a macro-born image is unsafe until the run ends ═════════════
{
  const t = await harnessBoot(FAKE_SOURCES);
  await t.open();
  const run = await startRun(t);
  const born = await run.step({ op: 'create', w: 3, h: 3, fill: 5, name: 'born' });
  const bornId = born.out.docId;
  const mid = await t.engine('flush', {});
  assert.equal(mid.ok, false, 'nothing is stored for the image the run created');
  assert.ok(A(mid.unsafe).includes(bornId), 'the born image is named');
  await run.end();
  const after = await t.engine('flush', {});
  assert.equal(after.ok, true, 'after the run it is stored');
  const rows = (await t.engine('session.list', {})).sessions;
  assert.ok(rows.some((r) => (Array.isArray(r.docs) ? r.docs : []).includes(bornId) || String(r.docs) !== '0'), 'a session holds it');
  t.close();
}

// ═════════════ L6-9: a failed meta write is reported, retried and cleared ═════════════
await quiet(async () => {
  const base = IJEngine.createMemoryStorage();
  let failNext = true;
  const flaky = Object.assign({}, base, {
    async putMeta(k, m) { if (failNext && m.ui) { failNext = false; throw Object.assign(new Error('io'), { code: 'IJ_STORAGE_FAILED' }); } return base.putMeta(k, m); }
  });
  const key = 'ds1|meta|0';
  const c = client({ storage: flaky, retryMs: [20] });
  await c.makeDoc(8, 8, [Uint8Array.from({ length: 64 }, (_, i) => i)], { sessionKey: key });
  await c.eng.whenIdle();
  const r1 = await c.ok('session.putMeta', { key, results: { rows: [[1, 2]] } });
  assert.equal(r1.stored, false, 'the caller is told the meta was not stored');
  const err = c.events('storageError').find((e) => e.scope === 'meta');
  assert.ok(err && err.docId === null, 'a storageError without a document, tagged as the meta');
  for (let i = 0; i < 100 && !c.events('saved').some((e) => e.scope === 'meta'); i++) await sleep(20);
  assert.ok(c.events('saved').some((e) => e.scope === 'meta'), 'the retry says it stored the meta');
  const list = await base.list();
  const row = list.find((r) => r.key === key);
  assert.ok(row && row.meta && row.meta.ui, 'the retried write holds the operator state: ' + JSON.stringify(row && row.meta));
})();

// ═════════════ L6-3 / S5-9: a reduced preview near the budget never rebuilds the pyramid outside it ═════════════
await quiet(async () => {
  const Wd = 2100, Hd = 550;
  const img = blobImage(Wd, Hd, 3);
  const region = { x0: 1000, y0: 300, x1: 1400, y1: 520 };
  const ask = (id) => Object.assign({ docId: id, seq: 1, op: 'gaussian', params: { sigma: 30 }, roi: null, channel: 0, level: 2 }, region);
  const ref = client();
  const rid = (await ref.makeDoc(Wd, Hd, [img])).id;
  const want = [];
  ref.hooks.push((ev) => { if (ev.event === 'preview') want.push(ev); });
  await ref.ok('doc.preview', ask(rid));
  assert.equal(want.length, 1);
  const orig = esb.IJOps.downsample2;
  const widths = [];
  esb.IJOps.downsample2 = function (im) { widths.push(im.width); return orig.apply(this, arguments); };
  let answered = 0;
  try {
    for (let budget = 1150000; budget <= 1700000; budget += 3000) {
      const c = client({ budgetBytes: budget });
      let id;
      try { id = (await c.makeDoc(Wd, Hd, [img])).id; } catch (e) { continue; }
      await c.call('doc.tile', { docId: id, channel: 0, level: 2, tx: 0, ty: 0 });
      const got = [];
      c.hooks.push((ev) => { if (ev.event === 'preview') got.push(ev); });
      widths.length = 0;
      const m = await c.call('doc.preview', ask(id));
      if (m.ok) {
        answered++;
        assert.deepEqual(A(got[0].channels[0]), A(want[0].channels[0]), 'same pixels at budget ' + budget);
      } else assert.equal(m.error.code, 'IJ_OVER_BUDGET', 'a refusal is a budget refusal');
      assert.ok(widths.every((w) => w < 1000), 'no whole-plane downsampling at budget ' + budget + ': ' + widths.join(','));
    }
  } finally { esb.IJOps.downsample2 = orig; }
  assert.ok(answered > 0, 'some budgets answer');
})();

// ═════════════ L6-3 / S5-9: level 1 and 2 previews on odd planes of 8, 16 and 32 bits equal the aligned-block path ═════════════
for (const bd of [8, 16, 32]) {
  const Wd = 101, Hd = 75;
  const c = client();
  const { id } = await c.makeDoc(Wd, Hd, [blobImage(Wd, Hd, 9 + bd)]);
  if (bd !== 8) await c.ok('doc.run', { docId: id, op: 'convert', params: { bitDepth: bd }, roi: null, channel: 0 });
  const Ctor = bd === 8 ? Uint8Array : bd === 16 ? Uint16Array : Float32Array;
  const full = Ctor.from(await c.plane(id));
  const pre = [];
  c.hooks.push((ev) => { if (ev.event === 'preview') pre.push(ev); });
  for (const level of [1, 2]) for (const reg of [{ x0: 13, y0: 9, x1: 95, y1: 70 }, { x0: 60, y0: 40, x1: 101, y1: 75 }]) {
    pre.length = 0;
    const m = await c.call('doc.preview', Object.assign({ docId: id, seq: level * 1000 + reg.x0, op: 'rank', params: { type: 'max', radius: 3 }, roi: null, channel: 0, level }, reg));
    assert.ok(m.ok, 'preview answered');
    const s = 1 << level;
    const lx0 = Math.floor(reg.x0 / s), ly0 = Math.floor(reg.y0 / s), lx1 = Math.ceil(reg.x1 / s), ly1 = Math.ceil(reg.y1 / s);
    const ap = IJFilters.rankApron(3 / s);
    let dw = Wd, dh = Hd;
    for (let l = 0; l < level; l++) { dw = Math.ceil(dw / 2); dh = Math.ceil(dh / 2); }
    const wx0 = Math.max(0, lx0 - ap), wy0 = Math.max(0, ly0 - ap), wx1 = Math.min(dw, lx1 + ap), wy1 = Math.min(dh, ly1 + ap);
    // the block path: the aligned level-0 block, downsampled `level` times
    const bw = Math.min(Wd, wx1 * s) - wx0 * s, bh = Math.min(Hd, wy1 * s) - wy0 * s;
    let blk = new Ctor(bw * bh);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) blk[y * bw + x] = full[(wy0 * s + y) * Wd + wx0 * s + x];
    let cw = bw, ch = bh;
    for (let l = 0; l < level; l++) {
      const o = IJOps.downsample2({ width: cw, height: ch, bitDepth: bd, data: blk });
      cw = Math.ceil(cw / 2); ch = Math.ceil(ch / 2); blk = Ctor.from(o.data || o);
    }
    assert.equal(cw, wx1 - wx0); assert.equal(ch, wy1 - wy0);
    const out = IJFilters.rank({ width: cw, height: ch, bitDepth: bd, data: blk }, 3 / s, 'max', { region: { x0: lx0 - wx0, y0: ly0 - wy0, x1: Math.min(lx1, wx1) - wx0, y1: Math.min(ly1, wy1) - wy0 } });
    const od = out.data || out;
    const pv = pre[0];
    for (let y = 0; y < pv.h; y++) for (let x = 0; x < pv.w; x++) {
      assert.equal(pv.channels[0][y * pv.w + x], od[y * out.width + x], `${bd}-bit level ${level} ${x},${y}`);
    }
  }
}
{
  // a selection on a reduced preview is reserved and answered
  const Wd = 101, Hd = 75;
  const c = client();
  const { id } = await c.makeDoc(Wd, Hd, [blobImage(Wd, Hd, 4)]);
  const roi = { type: 'rect', x: 20, y: 10, w: 50, h: 40 };
  const m = await c.call('doc.preview', { docId: id, seq: 1, op: 'gaussian', params: { sigma: 2 }, roi, channel: 0, level: 1, x0: 0, y0: 0, x1: Wd, y1: Hd });
  assert.ok(m.ok, 'preview with a selection answered');
}

// ═════════════ the page ═════════════
// S4-3: the rank dialogs carry ImageJ's limits
{
  const t = boot();
  const sh = await loadIn(t);
  const limits = {};
  for (const [id, name] of [['filterMedian', 'median'], ['filterMean', 'mean'], ['filterMinimum', 'min'], ['filterMaximum', 'max']]) {
    t.script.dialogs.push((spec) => { limits[name] = spec.fields.find((f) => f.id === 'radius').max; return { radius: 2 }; });
    await run(sh, id);
  }
  assert.deepEqual(limits, { median: 100, mean: 1000, min: 1000, max: 1000 });
  t.IJApp.unmount();
}

// L6-2 / S5-6: a stored session whose images all fail to restore is kept and the failure is said
{
  const t = boot();
  const fkey = '3d/FLOW|tree1||z|0-4';
  t.log.intercept = (m) => {
    if (m.cmd === 'session.list') return { sessions: [{ key: fkey + '|0|max|1-5', savedAt: Date.now(), docs: 1, names: ['x'] }] };
    if (m.cmd === 'session.restore') return { docIds: [], warnings: [{ docId: 7, code: 'IJ_RESTORE_FAILED', cause: 'IJ_STORAGE_FAILED' }], meta: null };
    return undefined;
  };
  t.script.nextAsk = 'resume';
  t.script.dialogs.push({ method: 'max', start: 1, stop: D, level: 0 });
  t.IJApp.mount(t.root, { ctx: t.ctx, api: t.api });
  const sh = await until(() => t.shells[0], 'shell');
  await until(() => sh.images.filter(Boolean).some((i) => i.docId !== -1 && !(i.docId <= -1000) && i.name), 'the fresh projection follows');
  assert.ok(!t.log.msgs.some((m) => m.cmd === 'session.discard'), 'a session with an unrestorable image is not discarded');
  assert.ok(t.script.asks.some((a) => /recover\.failed|could not be restored/.test(a.message || '')), 'the failure is told: ' + JSON.stringify(t.script.asks.map((a) => a.message)));
  t.IJApp.unmount();
}

// L6-2 control: a session that restores nothing and failed nothing is still discarded
{
  const t = boot();
  const fkey = '3d/FLOW|tree1||z|0-4';
  t.log.intercept = (m) => {
    if (m.cmd === 'session.list') return { sessions: [{ key: fkey + '|0|max|1-5', savedAt: Date.now(), docs: 1, names: ['x'] }] };
    if (m.cmd === 'session.restore') return { docIds: [], warnings: [{ docId: 7, code: 'IJ_NO_BASELINE' }], meta: null };
    return undefined;
  };
  t.script.nextAsk = 'resume';
  t.script.dialogs.push({ method: 'max', start: 1, stop: D, level: 0 });
  t.IJApp.mount(t.root, { ctx: t.ctx, api: t.api });
  const sh = await until(() => t.shells[0], 'shell');
  await until(() => sh.images.filter(Boolean).some((i) => i.docId !== -1 && !(i.docId <= -1000) && i.name), 'the fresh projection follows');
  assert.ok(t.log.msgs.some((m) => m.cmd === 'session.discard'), 'a session without any restorable image is dropped');
  t.IJApp.unmount();
}

console.log('audit s2 w1 engapp: OK');
for (const f of closers) f();
process.exit(0);
