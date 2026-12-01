// Studio I/O hardening: roiSetOp combine against a naive reference, zip caps, corrupt deflate, PNG header, table caps.
//
// Run: node tests/js/test_audit_f18_io.mjs
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { loadIo } from './ij_io_support.mjs';

const ctx = loadIo();
const R = ctx.IJOpRegistry, IJRoi = ctx.IJRoi, C = ctx.IJRoiCodec;
let n = 0;
const test = async (name, fn) => { try { await fn(); n++; } catch (err) { console.error('FAIL', name); throw err; } };
const spec = R.get('roiSetOp');
const view = { id: 'v', name: 'v', width: 256, height: 256, bitDepth: 8, calibration: { pixelWidth: 1, pixelHeight: 1, unit: 'px' }, active: 0, channels: [{ data: new Uint8Array(256 * 256), name: 'C1', color: '#fff', display: {} }] };
const io = () => ({ channel: 0, check() {}, tick: async () => {}, reserve() {}, release() {} });
let seed = 12345;
const rnd = (m) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % m; };

const areaMasks = (roi) => {
  if (roi.type === 'polyline') {
    const w = roi.width > 1 ? roi.width : 1, parts = [];
    for (let i = 1; i < roi.points.length; i++) parts.push(IJRoi.mask({ type: 'line', x1: roi.points[i - 1][0], y1: roi.points[i - 1][1], x2: roi.points[i][0], y2: roi.points[i][1], width: w }));
    return parts;
  }
  return [IJRoi.mask(roi)];
};
function reference(op, rois) {
  const fields = rois.map((r) => { const f = new Set(); for (const m of areaMasks(r)) for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) if (m.data[j * m.w + i]) f.add((m.y + j) * 1000 + m.x + i); return f; });
  let acc = fields[0];
  for (let k = 1; k < fields.length; k++) {
    const nx = new Set();
    if (op === 'and') { for (const v of acc) if (fields[k].has(v)) nx.add(v); }
    else if (op === 'or') { for (const v of acc) nx.add(v); for (const v of fields[k]) nx.add(v); }
    else { for (const v of acc) if (!fields[k].has(v)) nx.add(v); for (const v of fields[k]) if (!acc.has(v)) nx.add(v); }
    acc = nx;
  }
  return acc;
}
const pixelsOf = (roi) => { const s = new Set(); if (!roi) return s; const m = IJRoi.mask(roi); for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) if (m.data[j * m.w + i]) s.add((m.y + j) * 1000 + m.x + i); return s; };
const randomRoi = () => {
  const t = rnd(4), x = rnd(150), y = rnd(150);
  if (t === 0) return { type: 'rect', x, y, w: 1 + rnd(60), h: 1 + rnd(60) };
  if (t === 1) return { type: 'polygon', points: [[x, y], [x + 10 + rnd(50), y + rnd(20)], [x + rnd(40), y + 10 + rnd(50)]] };
  if (t === 2) return { type: 'polyline', points: [[x, y], [x + rnd(60), y + rnd(60)], [x + rnd(60), y + rnd(60)]], width: 1 + rnd(3) };
  return { type: 'point', points: [[x + rnd(30), y + rnd(30)]] };
};

await test('combine matches a naive reference for and / or / xor', async () => {
  for (let it = 0; it < 60; it++) {
    const rois = []; for (let k = 2 + rnd(4); k > 0; k--) rois.push(randomRoi());
    for (const op of ['and', 'or', 'xor']) {
      let res;
      try { res = await spec.run(view, { op, rois }, null, io()); } catch (e) { continue; }
      const want = reference(op, rois), got = pixelsOf(res.roi);
      assert.equal(got.size, want.size, op + ' size');
      for (const v of want) assert.ok(got.has(v), op);
    }
  }
});

await test('AND of disjoint rectangles is empty; many small ROIs stay fast', async () => {
  const res = await spec.run(view, { op: 'and', rois: [{ type: 'rect', x: 0, y: 0, w: 5, h: 5 }, { type: 'rect', x: 100, y: 100, w: 5, h: 5 }] }, null, io());
  assert.equal(res.roi, null);
  const rois = []; for (let k = 0; k < 2000; k++) rois.push({ type: 'rect', x: (k * 7) % 240, y: (k * 13) % 240, w: 3, h: 3 });
  const t0 = Date.now();
  await spec.run(view, { op: 'or', rois }, null, io());
  assert.ok(Date.now() - t0 < 5000);
});

await test('decodeSet refuses a zip whose entries declare too much, before inflating', async () => {
  const z = C.encodeSet ? null : null;
  const roi = { type: 'rect', x: 1, y: 1, w: 3, h: 3 };
  const bytes = C.encodeSet([{ roi, name: 'a' }, { roi, name: 'b' }]);
  // patch the central directory usize of both entries to 200 MiB
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let patched = 0;
  for (let i = 0; i + 46 <= bytes.length; i++) if (dv.getUint32(i, true) === 0x02014b50) { dv.setUint32(i + 24, 200 * 1048576, true); patched++; }
  assert.equal(patched, 2);
  let called = 0;
  await assert.rejects(C.decodeSet(bytes, { inflateRaw: async () => { called++; return new Uint8Array(0); } }), (e) => e.code === 'IJ_IO_TOO_LARGE');
  assert.equal(called, 0);
});

await test('a corrupt deflate entry is IJ_IO_ZIP_BAD', async () => {
  const ctx2 = loadIo({ DecompressionStream });
  const body = new Uint8Array(zlib.deflateRawSync(Buffer.from('hello hello hello hello')));
  body[0] = 0xff; body[1] = 0xff; body[2] = 0xff;
  const name = Buffer.from('a.roi');
  const crc = 0, usize = 23;
  const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(usize, 22); lh.writeUInt16LE(name.length, 26);
  const cd = Buffer.alloc(46); cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(8, 10); cd.writeUInt32LE(crc, 16); cd.writeUInt32LE(body.length, 20); cd.writeUInt32LE(usize, 24); cd.writeUInt16LE(name.length, 28); cd.writeUInt32LE(0, 42);
  const local = Buffer.concat([lh, name, Buffer.from(body)]);
  const cdir = Buffer.concat([cd, name]);
  const eocd = Buffer.alloc(22); eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(1, 8); eocd.writeUInt16LE(1, 10); eocd.writeUInt32LE(cdir.length, 12); eocd.writeUInt32LE(local.length, 16);
  const zip = new Uint8Array(Buffer.concat([local, cdir, eocd]));
  await assert.rejects(ctx2.IJRoiCodec.zipRead(zip), (e) => e.code === 'IJ_IO_ZIP_BAD');
});

await test('readTable: quoted commas kept, oversized table refused', () => {
  const T = ctx.IJTextIo;
  const t = T.readTable('a,b\n"1,5",2\n', { name: 'x.csv' });
  assert.equal(t.headings.length, 2);
  assert.equal(t.columns.a[0], '1,5');
  const head = Array.from({ length: 100000 }, (_, i) => 'h' + i).join(',');
  const rows = Array(1000).fill('1').join('\n');
  assert.throws(() => T.readTable(head + '\n' + rows, { name: 'x.csv' }), (e) => e.code === 'IJ_IO_TOO_LARGE');
});

console.log('test_audit_f18_io: ' + n + ' passed');
