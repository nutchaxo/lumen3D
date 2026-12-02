// Audit fixes of the worker engine (ij-engine.js), second wave: pyramid levels of a multi-channel image under memory pressure,
// eviction of undo steps without a full walk per step, one waiting snapshot per document, blobs a refused run never pins,
// doc.list asking the memory total once.
//
// Run: node tests/js/test_audit_s2_w3_engine.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';

const DIR = path.join(ROOT, 'js', 'modules', 'studio', 'advanced-studio');
const ENGINE_FILE = process.env.IJ_ENGINE_FILE || path.join(DIR, 'ij-engine.js');
const sandbox = { console, setTimeout, clearTimeout, MessageChannel, performance, TextEncoder, TextDecoder };
sandbox.self = sandbox;
vm.createContext(sandbox);
for (const f of [path.join(DIR, 'ij-core.js'), path.join(DIR, 'ij-analysis.js'), ENGINE_FILE]) {
  vm.runInContext(fs.readFileSync(f, 'utf8'), sandbox, { filename: path.basename(f) });
}
const { IJEngine, IJOpRegistry } = sandbox;
assert.ok(IJEngine && IJOpRegistry, 'modules loaded');

const A = (x) => Array.from(x);
const closers = [];

function client(opts = {}) {
  const log = [];
  const waiters = new Map();
  let n = 0;
  const fake = {
    navigator: {}, onmessage: null,
    postMessage(m) {
      log.push(m);
      if (m.id !== undefined && 'ok' in m) { const w = waiters.get(m.id); if (w) { waiters.delete(m.id); w(m); } }
    }
  };
  const eng = IJEngine.start(fake, Object.assign({ storage: 'memory', idleMs: 3600000, bandPixels: 1 << 20 }, opts));
  closers.push(() => eng.dispose());
  const c = {
    log, eng,
    call(cmd, args) { return new Promise((res) => { const id = ++n; waiters.set(id, res); fake.onmessage({ data: { id, cmd, args } }); }); },
    async ok(cmd, args) {
      const m = await c.call(cmd, args);
      assert.ok(m.ok, `${cmd} failed: ${m.error && m.error.code}`);
      return m.result;
    },
    async err(cmd, args) {
      const m = await c.call(cmd, args);
      assert.ok(!m.ok, `${cmd} should have failed`);
      return m.error;
    },
    async makeDoc(W, H, chans, o = {}) {
      const begin = await c.ok('doc.project.begin', {
        name: 'img', method: 'max', width: W, height: H, depth: 1,
        channels: chans.map((_, i) => ({ name: 'C' + (i + 1), color: ['#ffffff', '#00ff00', '#ff0000'][i] || '#ffffff' })),
        calibration: { pixelWidth: 0.5, pixelHeight: 0.5, unit: 'um' },
        provenance: { datasetId: 'ds1', sessionKey: o.sessionKey || 'ds1|k|0|z|0|0|max' }
      });
      for (let i = 0; i < chans.length; i++) {
        await c.ok('doc.project.add', { docId: begin.docId, channel: i, y0: 0, rows: H, z0: 0, depth: 1, data: Uint8Array.from(chans[i]) });
      }
      const fin = await c.ok('doc.project.finish', { docId: begin.docId });
      return { id: begin.docId, info: fin.info };
    },
    async pixels(id, ch = 0) {
      const t = await c.ok('doc.tile', { docId: id, channel: ch, level: 0, tx: 0, ty: 0 });
      return A(t.data);
    }
  };
  return c;
}

// -- S5-7 / L6-11: the levels of every channel of a 3-channel image, asked in turn, are built once ----------------------
for (const headroom of [3550000, 20000]) {
  const W = 4200, H = 1100;
  const chans = [0, 1, 2].map((k) => Uint8Array.from({ length: W * H }, (_, i) => (i * (7 + k) + (i >> 9)) & 255));
  const calls = [];
  const orig = sandbox.IJOps.downsample2;
  sandbox.IJOps.downsample2 = function (img) { calls.push(img.width); return orig.apply(this, arguments); };
  try {
    const plane = W * H;
    const c = client({ budgetBytes: plane * 3 * 3 + headroom });
    const { id, info } = await c.makeDoc(W, H, chans);
    const top = info.levels - 1;
    for (let k = 0; k < 5; k++) await c.ok('doc.run', { docId: id, op: 'invert', params: {}, roi: null });
    const used = (await c.ok('doc.info', { docId: id })).memory.usedBytes;
    assert.ok(used > plane * 3 * 3 - 1, 'the undo history fills the budget');
    calls.length = 0;
    const got = [];
    for (let rep = 0; rep < 2; rep++) {
      for (let ch = 0; ch < 3; ch++) {
        for (const level of [2, top]) {
          const t = await c.ok('doc.tile', { docId: id, channel: ch, level, tx: 0, ty: 0 });
          if (rep === 0) got.push(A(t.data));
        }
      }
    }
    assert.ok(calls.length <= 3 * (top), 'one downsampling chain per channel (headroom ' + headroom + '), got ' + calls.length + ' for ' + top + ' levels');
    const f = client();
    const fid = (await f.makeDoc(W, H, chans)).id;
    for (let k = 0; k < 5; k++) await f.ok('doc.run', { docId: fid, op: 'invert', params: {}, roi: null });
    let i = 0;
    for (let ch = 0; ch < 3; ch++) {
      for (const level of [2, top]) {
        const t = await f.ok('doc.tile', { docId: fid, channel: ch, level, tx: 0, ty: 0 });
        assert.deepEqual(A(t.data), got[i++], 'same bytes as an engine with room');
      }
    }
  } finally { sandbox.IJOps.downsample2 = orig; }
}

// -- L6-10 / S4-7: evicting undo steps frees what a real walk says it frees -----------------------------------------------
{
  const W = 1000, H = 1000;
  const img = Uint8Array.from({ length: W * H }, (_, i) => (i * 5) & 255);
  const run = async (budget) => {
    const c = client({ budgetBytes: budget });
    const { id } = await c.makeDoc(W, H, [img]);
    const depths = [];
    for (let k = 0; k < 12; k++) {
      await c.ok('doc.run', { docId: id, op: 'invert', params: {}, roi: null });
      const info = await c.ok('doc.info', { docId: id });
      assert.ok(info.memory.usedBytes <= budget, 'inside the budget');
      depths.push(info.undoDepth);
    }
    // undo walks back as far as the history reaches and the pixels follow
    const info = await c.ok('doc.info', { docId: id });
    for (let k = 0; k < info.undoDepth; k++) await c.ok('doc.undo', { docId: id });
    return { depths, left: info.undoDepth };
  };
  const tight = await run(5 * W * H + 1000);
  assert.deepEqual(tight.depths, [1, 2, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4], 'the oldest steps go first, one at a time');
  const roomy = await run(64 * W * H);
  assert.equal(roomy.left, 12, 'with room nothing is evicted');
  // a refusal evicts nothing
  const c = client({ budgetBytes: 2.5 * W * H });
  const { id } = await c.makeDoc(W, H, [img]);
  await c.ok('doc.run', { docId: id, op: 'invert', params: {}, roi: null });
  const e = await c.err('engine.putBlob', { data: new Uint8Array(4 * W * H) });
  assert.equal(e.code, 'IJ_OVER_BUDGET');
  assert.equal((await c.ok('doc.info', { docId: id })).undoDepth, 1, 'a refused run leaves the history alone');
}

// -- S4-7: doc.list gives every document the same total ---------------------------------------------------------------------
{
  const c = client();
  await c.makeDoc(40, 30, [Uint8Array.from({ length: 1200 }, (_, i) => i & 255)]);
  await c.makeDoc(40, 30, [Uint8Array.from({ length: 1200 }, (_, i) => (i * 3) & 255)], { sessionKey: 'ds1|k|0|z|0|0|b' });
  const list = await c.ok('doc.list', {});
  assert.equal(list.docs.length, 2);
  const one = await c.ok('doc.info', { docId: list.docs[0].docId });
  assert.equal(list.docs[0].memory.usedBytes, one.memory.usedBytes);
  assert.equal(list.docs[1].memory.usedBytes, one.memory.usedBytes);
}

// -- S4-1: snapshots waiting in the queue are one ----------------------------------------------------------------------------
{
  const base = IJEngine.createMemoryStorage();
  let release = null; const gate = new Promise((r) => { release = r; });
  const writes = [];
  const slow = Object.assign({}, base, {
    async putSnapshot(k, s) {
      if (s.kind === 'snapshot') { writes.push(s); await gate; }
      return base.putSnapshot(k, s);
    }
  });
  const key = 'ds1|snap|0';
  const W = 20, H = 10;
  const px = Uint8Array.from({ length: W * H }, (_, i) => (i * 3) & 255);
  const a = client({ storage: slow });
  const { id } = await a.makeDoc(W, H, [px], { sessionKey: key });
  await a.eng.whenIdle();
  for (let k = 0; k < 3; k++) await a.ok('doc.run', { docId: id, op: 'invert', params: {}, roi: null, noUndo: true });
  const final = await a.pixels(id, 0);
  assert.equal(writes.length, 1, 'one snapshot is being written, the two newer ones wait as one');
  release();
  await a.eng.flush();
  await a.eng.whenIdle();
  assert.equal(writes.length, 2, 'exactly one more snapshot, carrying the latest revision');
  assert.equal(writes[1].rev, (await a.ok('doc.info', { docId: id })).rev);
  const b = client({ storage: base });
  await b.ok('session.restore', { key });
  assert.deepEqual(await b.pixels(id, 0), final, 'restore gives the final pixels');
  assert.notDeepEqual(final, A(px));
}

// -- S4-4: a blob a refused run read stays reclaimable ----------------------------------------------------------------------
{
  IJOpRegistry.define('s2BlobCheck', {
    kind: 'pixel', version: 1,
    validate(p) { if (p.probe) sandbox.__s2Drop(); if (p.bad) throw Object.assign(new Error('refused'), { code: 'IJ_BAD_ARGS' }); },
    prepare(view, ch, p) { return { apron: { x: 0, y: 0 }, fn: (src) => { const o = src.data.slice(); for (let i = 0; i < o.length && i < p.data.length; i++) o[i] = p.data[i]; return o; } }; }
  });
  const c = client();
  const { id } = await c.makeDoc(16, 16, [Uint8Array.from({ length: 256 }, (_, i) => i)]);
  const ref = await c.ok('engine.putBlob', { data: new Uint8Array(70000).fill(9) });
  const e = await c.err('doc.run', { docId: id, op: 's2BlobCheck', params: { data: ref, bad: true }, roi: null });
  assert.equal(e.code, 'IJ_BAD_ARGS');
  const mem = (await c.ok('doc.info', { docId: id })).memory.usedBytes;
  assert.deepEqual(JSON.parse(JSON.stringify(await c.ok('engine.dropBlob', { blobRef: ref.blobRef }))), { dropped: true }, 'the refused run did not pin it');
  assert.equal((await c.ok('doc.info', { docId: id })).memory.usedBytes, mem - 70000);
  const ref2 = await c.ok('engine.putBlob', { data: new Uint8Array(70000).fill(7) });
  await c.ok('doc.run', { docId: id, op: 's2BlobCheck', params: { data: ref2 }, roi: null });
  assert.deepEqual(JSON.parse(JSON.stringify(await c.ok('engine.dropBlob', { blobRef: ref2.blobRef }))), { dropped: false }, 'a committed run holds its blob');
  // while a run that reads a blob is going, neither engine.dropBlob nor a room-making request gives its bytes up
  const ref3 = await c.ok('engine.putBlob', { data: new Uint8Array(70000).fill(5) });
  let during = null;
  sandbox.__s2Drop = () => { c.call('engine.dropBlob', { blobRef: ref3.blobRef }).then((m) => { during = m.result; }); };
  const running = await c.call('doc.run', { docId: id, op: 's2BlobCheck', params: { data: ref3, probe: true }, roi: null });
  assert.ok(running.ok);
  assert.equal(during && during.dropped, false, 'a blob a running run reads is held');
  // a run that ends refused releases its hold: the blob can be dropped afterwards
  const ref4 = await c.ok('engine.putBlob', { data: new Uint8Array(70000).fill(4) });
  const refused = c.call('doc.run', { docId: id, op: 's2BlobCheck', params: { data: ref4, bad: true }, roi: null });
  assert.ok(!(await refused).ok);
  assert.equal((await c.ok('engine.dropBlob', { blobRef: ref4.blobRef })).dropped, true);
}

// -- S5-10: a document never has more planes than MAX_PLANES, nor more than 64 channels -----------------------------------
{
  const c = client();
  const ch = (n) => Array.from({ length: n }, (_, i) => ({ name: 'C' + i, color: '#ffffff' }));
  assert.equal((await c.err('doc.create', { width: 1, height: 1, bitDepth: 8, channels: ch(65) })).code, 'IJ_BAD_ARGS');
  assert.equal((await c.err('doc.create', { width: 1, height: 1, bitDepth: 8, channels: ch(2), nZ: 1024, nT: 513 })).code, 'IJ_TOO_LARGE');
  await c.ok('doc.create', { width: 1, height: 1, bitDepth: 8, channels: ch(2), nZ: 8, nT: 2 });
}

for (const f of closers) f();
console.log('test_audit_s2_w3_engine: ok');
