// IJTiff pre-checks / description sanitising / metadata tolerance and IJRoi mask clipping (ij-core.js).
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FILE = 'js/modules/studio/advanced-studio/ij-core.js';
vm.runInThisContext(readFileSync(path.join(ROOT, FILE), 'utf8'), { filename: FILE });
const { IJImage, IJTiff, IJRoi } = globalThis;

const code = (c) => (e) => e.code === c;

// A hand-built little-endian TIFF: nIfd IFDs (8-bit grey W x H) all pointing at the strip at `strip`.
function tiff(nIfd, W, H, strip, size, desc) {
  const ifdSize = 2 + 9 * 12 + 4;
  const descBytes = desc ? new TextEncoder().encode(desc + '\0') : null;
  const first = 8, dataAt = first + nIfd * ifdSize;
  const total = size ?? dataAt + W * H + (descBytes ? descBytes.length : 0);
  const b = new Uint8Array(Math.max(total, dataAt + 16));
  const dv = new DataView(b.buffer);
  b[0] = 0x49; b[1] = 0x49; dv.setUint16(2, 42, true); dv.setUint32(4, first, true);
  for (let i = 0; i < nIfd; i++) {
    const o = first + i * ifdSize;
    const tags = [[256, 4, 1, W], [257, 4, 1, H], [258, 3, 1, 8], [259, 3, 1, 1], [262, 3, 1, 1], [273, 4, 1, strip], [277, 3, 1, 1], [278, 4, 1, H], [279, 4, 1, W * H]];
    if (descBytes) tags.splice(5, 0, [270, 2, descBytes.length, dataAt + W * H]);
    dv.setUint16(o, tags.length, true);
    tags.forEach((t, k) => { const e = o + 2 + k * 12; dv.setUint16(e, t[0], true); dv.setUint16(e + 2, t[1], true); dv.setUint32(e + 4, t[2], true); dv.setUint32(e + 8, t[3], true); });
    dv.setUint32(o + 2 + tags.length * 12, i + 1 < nIfd ? o + ifdSize : 0, true);
  }
  if (descBytes) b.set(descBytes, dataAt + W * H);
  return b;
}
// the IFD size above assumes 9 tags; pad: with a description there are 10
const fix = (b) => b;

// S6-1: room() sees the total before any plane is allocated
{
  let asked = -1;
  const b = tiff(1, 4, 4, 8 + 2 + 9 * 12 + 4, null);
  assert.ok(IJTiff.read(b, 'x', { room: (n) => { asked = n; } }));
  assert.equal(asked, 16);
  assert.throws(() => IJTiff.read(b, 'x', { room: () => { const e = new Error('room'); e.code = 'IJ_NO_ROOM'; throw e; } }), code('IJ_NO_ROOM'));
  // a strip past the end of the file and huge dimensions -> coded refusal, no RangeError
  const bad = tiff(1, 60000, 60000, 1e9 >>> 0, 400);
  assert.throws(() => IJTiff.read(bad, 'x', { room: () => assert.fail('no allocation budget request') }), code('IJ_TIFF_UNSUPPORTED'));
  const huge = tiff(1, 4000000000, 4000000000, 100, 400);
  assert.throws(() => IJTiff.read(huge, 'x'), (e) => e.code === 'IJ_TIFF_UNSUPPORTED');
}

// S6-2: non-positive counts in the description fall back to one z-stack
{
  const b = tiff(1, 4, 4, 0, null);
  const dsc = tiff(1, 4, 4, 0, null, 'ImageJ=1.54p\nchannels=-1\nslices=-1\n');
  // strip offset must follow the data layout of the second file
  const dv = new DataView(dsc.buffer);
  const ifdSize = 2 + 10 * 12 + 4;
  void b; void fix;
  const o = 8;
  const n = dv.getUint16(o, true);
  for (let i = 0; i < n; i++) { const e = o + 2 + i * 12; if (dv.getUint16(e, true) === 273) dv.setUint32(e + 8, 8 + ifdSize, true); }
  const img = IJTiff.read(dsc, 'x');
  assert.equal(img.channels.length, 1);
}

// S6-3: rleEncode cap and parity
{
  const rnd = new Uint8Array(5000); let s = 12345;
  for (let i = 0; i < rnd.length; i++) { s = (s * 1103515245 + 12345) >>> 0; rnd[i] = (s >>> 16) & 1; }
  const runs = IJRoi.rleEncode(rnd);
  let sum = 0; for (const r of runs) sum += r;
  assert.equal(sum, rnd.length);
  assert.throws(() => IJRoi.rleEncode(rnd, 10), code('IJ_ROI_TOO_COMPLEX'));
  const cb = new Uint8Array(IJRoi.MAX_RUNS + 10);
  for (let i = 0; i < cb.length; i += 2) cb[i] = 1;
  assert.throws(() => IJRoi.fromMask(cb, cb.length, 1), code('IJ_ROI_TOO_COMPLEX'));
}

// S6-4: clipped mask equals a brute-force pixel walk; a huge run is clipped quickly
{
  const brute = (roi, w, h) => {
    const x0 = Math.max(0, roi.x), y0 = Math.max(0, roi.y), x1 = Math.min(w, roi.x + roi.w), y1 = Math.min(h, roi.y + roi.h);
    const bw = Math.max(0, x1 - x0), bh = Math.max(0, y1 - y0), d = new Uint8Array(bw * bh);
    let pos = 0, bit = 0;
    for (const run of roi.rle) { if (bit) for (let k = pos; k < pos + run; k++) { const i = roi.x + (k % roi.w) - x0, j = roi.y + Math.floor(k / roi.w) - y0; if (i >= 0 && j >= 0 && i < bw && j < bh) d[j * bw + i] = 1; } pos += run; bit ^= 1; }
    return d;
  };
  let s = 7; const rn = (n) => { s = (s * 1664525 + 1013904223) >>> 0; return s % n; };
  for (let t = 0; t < 200; t++) {
    const w = 1 + rn(20), h = 1 + rn(20), src = new Uint8Array(w * h);
    for (let i = 0; i < src.length; i++) src[i] = rn(3) === 0 ? 1 : 0;
    const base = IJRoi.fromMask(src, w, h);
    if (!base.w) continue;
    const roi = { ...base, x: rn(30) - 15, y: rn(30) - 15 };
    const W = 1 + rn(25), H = 1 + rn(25);
    const m = IJRoi.mask(roi, W, H);
    assert.deepEqual(Array.from(m.data), Array.from(brute(roi, W, H)));
  }
  const big = { type: 'mask', x: 0, y: 0, w: 100000, h: 100000, rle: [0, 1e10] };
  const t0 = Date.now();
  const m = IJRoi.mask(big, 16, 16);
  assert.ok(Date.now() - t0 < 2000);
  assert.equal(m.data.reduce((a, v) => a + v, 0), 256);
}

// S6-5: an overrunning metadata block is ignored, not fatal
{
  const img = IJImage.create({ name: 'm', width: 5, height: 3, bitDepth: 8, channels: [{ name: 'A', color: '#ff0000' }, { name: 'B', color: '#00ff00' }] });
  for (const ch of img.channels) { ch.data = new Uint8Array(15).fill(7); ch.display = { min: 0, max: 255, lut: 'Grays', invert: false }; }
  const bytes = IJTiff.write(img);
  const P = IJTiff.parse(bytes);
  const tc = P.ifds[0][50838];
  assert.ok(tc, 'metadata counts present');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const at = tc.at;   // parsed entries carry the data offset
  dv.setUint32(at + 4, 0xFFFFFF, true);   // second count overruns the block
  const out = IJTiff.read(bytes, 'm');
  assert.equal(out.channels.length, 2);
  assert.equal(out.channels[0].name, 'C1');
}
console.log('ok');
