// Writes the input files of the formats corpus (tests/fixtures/ij-macro/formats/<group>/<case>/in/) that ImageJ 1.54p cannot write
// itself: indexed / alpha / 1-bit / 16-bit RGB PNGs, 1- and 4-bit and top-down BMPs, the ASCII PNM variants, FITS files with BZERO /
// BSCALE / BITPIX -64 / a cube, an interlaced GIF with a local palette and a transparent index, uncompressed and compressed DICOM
// files, an OME-TIFF, a Zeiss LSM, raw files of every FileInfo type of File › Import › Raw, a one-line text image.
// Every file is built byte by byte from the published format layouts (PNG RFC 2083, BMP BITMAPINFOHEADER, Netpbm, FITS 4.0, GIF89a,
// DICOM PS3.5/PS3.10, OME-TIFF 6 schema, the Carl Zeiss LSM 5 layout), never with another program. The expected results are then the
// jar's (tools/ij_fixtures/macro/run_files.sh … tests/fixtures/ij-macro/formats) — this script only makes the inputs.
//
//   node tools/ij_fixtures/macro/make_format_inputs.mjs [formatsDir]
// Local only, never CI.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = process.argv[2] || path.join(HERE, '..', '..', '..', 'tests', 'fixtures', 'ij-macro', 'formats');

function put(caseName, rel, bytes) {
  const p = path.join(OUT, ...caseName.split('/'), 'in', ...rel.split('/'));
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, bytes);
}
const u8 = (a) => Uint8Array.from(a);
const cat = (...parts) => { const n = parts.reduce((s, p) => s + p.length, 0); const o = new Uint8Array(n); let at = 0; for (const p of parts) { o.set(p, at); at += p.length; } return o; };
const ascii = (s) => Uint8Array.from(Buffer.from(s, 'latin1'));

// ── PNG
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, body) {
  const o = new Uint8Array(12 + body.length), dv = new DataView(o.buffer);
  dv.setUint32(0, body.length); o.set(ascii(type), 4); o.set(body, 8); dv.setUint32(8 + body.length, crc32(o.subarray(4, 8 + body.length)));
  return o;
}
/* rows: array of Uint8Array scanlines (packed samples, no filter byte). interlace: Adam7 of the given sample grid. */
function png({ w, h, ct, depth, sample, plte, trns, interlace }) {
  const spp = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct];
  const bitsPP = spp * depth;
  const packRow = (xs, y) => {
    const out = new Uint8Array(Math.ceil(xs.length * bitsPP / 8));
    let bit = 0;
    for (const x of xs) for (let s = 0; s < spp; s++) {
      const v = sample(x, y, s);
      if (depth === 16) { out[bit >> 3] = v >> 8; out[(bit >> 3) + 1] = v & 255; bit += 16; continue; }
      if (depth === 8) { out[bit >> 3] = v; bit += 8; continue; }
      out[bit >> 3] |= (v & ((1 << depth) - 1)) << (8 - depth - (bit & 7)); bit += depth;
    }
    return out;
  };
  const raws = [];
  const passes = interlace ? [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]] : [[0, 0, 1, 1]];
  for (const [x0, y0, dx, dy] of passes) {
    const xs = []; for (let x = x0; x < w; x += dx) xs.push(x);
    if (!xs.length) continue;
    for (let y = y0; y < h; y += dy) raws.push(u8([0]), packRow(xs, y));
  }
  const ihdr = new Uint8Array(13), dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w); dv.setUint32(4, h); ihdr[8] = depth; ihdr[9] = ct; ihdr[12] = interlace ? 1 : 0;
  const parts = [u8([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr)];
  if (plte) parts.push(chunk('PLTE', u8(plte)));
  if (trns) parts.push(chunk('tRNS', u8(trns)));
  parts.push(chunk('IDAT', new Uint8Array(zlib.deflateSync(Buffer.from(cat(...raws))))), chunk('IEND', new Uint8Array(0)));
  return cat(...parts);
}

// ── BMP (BITMAPINFOHEADER, bottom-up unless topDown)
function bmp({ w, h, bits, pix, palette, topDown }) {
  const rowBytes = Math.ceil(w * bits / 32) * 4;
  const palBytes = palette ? palette.length * 4 : 0;
  const off = 14 + 40 + palBytes;
  const o = new Uint8Array(off + rowBytes * h), dv = new DataView(o.buffer);
  o[0] = 0x42; o[1] = 0x4d; dv.setUint32(2, o.length, true); dv.setUint32(10, off, true);
  dv.setUint32(14, 40, true); dv.setInt32(18, w, true); dv.setInt32(22, topDown ? -h : h, true); dv.setUint16(26, 1, true); dv.setUint16(28, bits, true);
  dv.setUint32(34, rowBytes * h, true); dv.setInt32(38, 2835, true); dv.setInt32(42, 2835, true);
  if (palette) { dv.setUint32(46, palette.length, true); palette.forEach(([r, g, b], i) => { o[54 + i * 4] = b; o[55 + i * 4] = g; o[56 + i * 4] = r; }); }
  for (let y = 0; y < h; y++) {
    const fileRow = topDown ? y : h - 1 - y;
    const at = off + fileRow * rowBytes;
    for (let x = 0; x < w; x++) {
      const v = pix(x, y);
      if (bits === 24) { o[at + x * 3] = v[2]; o[at + x * 3 + 1] = v[1]; o[at + x * 3 + 2] = v[0]; }
      else if (bits === 32) { o[at + x * 4] = v[2]; o[at + x * 4 + 1] = v[1]; o[at + x * 4 + 2] = v[0]; o[at + x * 4 + 3] = v[3]; }
      else if (bits === 8) o[at + x] = v;
      else { const bit = x * bits; o[at + (bit >> 3)] |= v << (8 - bits - (bit & 7)); }
    }
  }
  return o;
}

// ── FITS: 2880-byte blocks, big-endian data
function fits(cards, data) {
  let head = cards.map((c) => c.padEnd(80, ' ').slice(0, 80)).join('') + 'END'.padEnd(80, ' ');
  while (head.length % 2880) head += ' ';
  const pad = new Uint8Array((2880 - data.length % 2880) % 2880);
  return cat(ascii(head), data, pad);
}
const card = (k, v, c) => (k.padEnd(8, ' ') + '= ' + String(v).padStart(20, ' ') + (c ? ' / ' + c : ''));

// ── GIF89a with an "uncompressed" LZW stream (a clear code before the dictionary would grow past the minimum code size)
function lzwUncompressed(indices, minCode) {
  const clear = 1 << minCode, end = clear + 1, size = minCode + 1;
  const codes = [clear];
  let n = 0;
  for (const v of indices) { codes.push(v); if (++n === (1 << minCode) - 2) { codes.push(clear); n = 0; } }
  codes.push(end);
  const out = []; let acc = 0, bits = 0;
  for (const c of codes) { acc |= c << bits; bits += size; while (bits >= 8) { out.push(acc & 255); acc >>>= 8; bits -= 8; } }
  if (bits) out.push(acc & 255);
  const blocks = [];
  for (let i = 0; i < out.length; i += 255) { const b = out.slice(i, i + 255); blocks.push(b.length, ...b); }
  blocks.push(0);
  return blocks;
}
function gifInterlaced({ w, h, pix, globalPal, localPal, transparent }) {
  const b = [...ascii('GIF89a')];
  const lsd = new Uint8Array(7); new DataView(lsd.buffer).setUint16(0, w, true); new DataView(lsd.buffer).setUint16(2, h, true);
  lsd[4] = 0x80 | 0x70 | (Math.log2(globalPal.length) - 1); lsd[5] = 0; lsd[6] = 0;
  b.push(...lsd); for (const [r, g, bb] of globalPal) b.push(r, g, bb);
  if (transparent !== undefined) b.push(0x21, 0xf9, 4, 1, 0, 0, transparent, 0);
  const id = new Uint8Array(10); id[0] = 0x2c; new DataView(id.buffer).setUint16(5, w, true); new DataView(id.buffer).setUint16(7, h, true);
  id[9] = 0x80 | 0x40 | (Math.log2(localPal.length) - 1);
  b.push(...id); for (const [r, g, bb] of localPal) b.push(r, g, bb);
  const rows = [];
  for (const [y0, dy] of [[0, 8], [4, 8], [2, 4], [1, 2]]) for (let y = y0; y < h; y += dy) rows.push(y);
  const idx = []; for (const y of rows) for (let x = 0; x < w; x++) idx.push(pix(x, y));
  const minCode = Math.max(2, Math.log2(localPal.length));
  b.push(minCode, ...lzwUncompressed(idx, minCode), 0x3b);
  return u8(b);
}

// ── TIFF (classic, little-endian, one strip per IFD) for OME-TIFF and LSM
function tiff(ifds) {
  // ifds: [{ tags: [[tag, type, values]] , data: Uint8Array }]; type 2 ASCII, 3 SHORT, 4 LONG, 5 RATIONAL, 1 BYTE
  const SZ = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8 };
  let at = 8;
  const plan = ifds.map((ifd) => {
    const dataAt = at; at += ifd.data.length; if (at & 1) at++;
    return { ifd, dataAt };
  });
  const out = [];
  const header = new Uint8Array(8); header[0] = 0x49; header[1] = 0x49; header[2] = 42;
  out.push(header);
  for (const p of plan) { out.push(p.ifd.data); if (p.ifd.data.length & 1) out.push(u8([0])); }
  // IFDs + their out-of-line values
  let ifdAt = at;
  const tables = [];
  for (let i = 0; i < plan.length; i++) {
    const tags = plan[i].ifd.tags.map((t) => t.slice()).sort((a, b) => a[0] - b[0]);
    // StripOffsets are given relative to the IFD's own data
    for (const t of tags) if (t[0] === 273) t[2] = t[2].map((o) => plan[i].dataAt + o);
    const n = tags.length;
    let extraAt = ifdAt + 2 + n * 12 + 4;
    const ifd = new Uint8Array(2 + n * 12 + 4), dv = new DataView(ifd.buffer);
    const extras = [];
    dv.setUint16(0, n, true);
    tags.forEach(([tag, type, vals], k) => {
      const base = 2 + k * 12;
      const bytes = type === 2 ? ascii(vals + '\0') : (() => {
        const bb = new Uint8Array(vals.length * SZ[type]), d2 = new DataView(bb.buffer);
        vals.forEach((v, j) => { if (type === 1) bb[j] = v; else if (type === 3) d2.setUint16(j * 2, v, true); else if (type === 4) d2.setUint32(j * 4, v, true); else { d2.setUint32(j * 8, v[0], true); d2.setUint32(j * 8 + 4, v[1], true); } });
        return bb;
      })();
      const count = type === 2 ? bytes.length : vals.length;
      dv.setUint16(base, tag, true); dv.setUint16(base + 2, type, true); dv.setUint32(base + 4, count, true);
      if (bytes.length <= 4) ifd.set(bytes, base + 8);
      else { dv.setUint32(base + 8, extraAt, true); extras.push(bytes); extraAt += bytes.length + (bytes.length & 1); if (bytes.length & 1) extras.push(u8([0])); }
    });
    const len = ifd.length + extras.reduce((s, e) => s + e.length, 0);
    tables.push({ at: ifdAt, ifd, extras, dv });
    ifdAt += len;
  }
  tables.forEach((t, i) => t.dv.setUint32(2 + (t.ifd.length - 6) / 12 * 12, i + 1 < tables.length ? tables[i + 1].at : 0, true));
  new DataView(header.buffer).setUint32(4, tables[0].at, true);
  for (const t of tables) out.push(t.ifd, ...t.extras);
  return cat(...out);
}

// ── DICOM Part 10
function dcmElement(group, elem, vr, value, explicit) {
  let v = value;
  if (typeof v === 'string') { v = ascii(v); if (v.length & 1) v = cat(v, u8([vr === 'UI' ? 0 : 0x20])); }
  const long = ['OB', 'OW', 'SQ', 'UN', 'UT'].indexOf(vr) >= 0;
  const h = new Uint8Array(explicit ? (long ? 12 : 8) : 8), dv = new DataView(h.buffer);
  dv.setUint16(0, group, true); dv.setUint16(2, elem, true);
  if (explicit) { h[4] = vr.charCodeAt(0); h[5] = vr.charCodeAt(1); if (long) dv.setUint32(8, v.length, true); else dv.setUint16(6, v.length, true); }
  else dv.setUint32(4, v.length, true);
  return cat(h, v);
}
const us = (n) => { const b = new Uint8Array(2); new DataView(b.buffer).setUint16(0, n, true); return b; };
function dicom({ transfer, explicit, elements, pixels, pixelVR }) {
  const meta = [dcmElement(0x0002, 0x0001, 'OB', u8([0, 1]), true), dcmElement(0x0002, 0x0002, 'UI', '1.2.840.10008.5.1.4.1.1.7', true),
    dcmElement(0x0002, 0x0003, 'UI', '1.2.3.4.5', true), dcmElement(0x0002, 0x0010, 'UI', transfer, true)];
  const metaBody = cat(...meta);
  const glen = new Uint8Array(4); new DataView(glen.buffer).setUint32(0, metaBody.length, true);
  const body = elements.map(([g, e, vr, v]) => dcmElement(g, e, vr, v, explicit));
  body.push(dcmElement(0x7fe0, 0x0010, pixelVR || 'OW', pixels, explicit));
  return cat(new Uint8Array(128), ascii('DICM'), dcmElement(0x0002, 0x0000, 'UL', glen, true), metaBody, ...body);
}

// ════════════════════════════════════════════════════════════════════════ the inputs
const ramp = (x, y) => (x * 16 + y * 40) & 255;
const W = 8, H = 6;

// PNG
put('read/png-indexed-trns', 'p.png', png({ w: W, h: H, ct: 3, depth: 8, plte: [255, 0, 0, 0, 255, 0, 0, 0, 255, 10, 20, 30], trns: [0, 128], sample: (x, y) => (x + y) % 4 }));
put('read/png-indexed-grey', 'p.png', png({ w: W, h: H, ct: 3, depth: 8, plte: [0, 0, 0, 85, 85, 85, 170, 170, 170, 255, 255, 255], sample: (x, y) => (x + y) % 4 }));
put('read/png-indexed-4bit', 'p.png', png({ w: W, h: H, ct: 3, depth: 4, plte: [0, 0, 0, 200, 10, 10, 10, 200, 10, 10, 10, 200, 90, 90, 0], sample: (x, y) => (x * 3 + y) % 5 }));
put('read/png-indexed-interlaced', 'p.png', png({ w: 11, h: 9, ct: 3, depth: 8, interlace: true, plte: [0, 0, 0, 200, 10, 10, 10, 200, 10, 10, 10, 200], sample: (x, y) => (x * 2 + y) % 4 }));
put('read/png-gray-alpha', 'p.png', png({ w: W, h: H, ct: 4, depth: 8, sample: (x, y, s) => (s === 0 ? ramp(x, y) : (x < 4 ? 255 : 64)) }));
put('read/png-rgba', 'p.png', png({ w: W, h: H, ct: 6, depth: 8, sample: (x, y, s) => (s === 3 ? (y < 3 ? 255 : 0) : [ramp(x, y), 255 - ramp(x, y), 77][s]) }));
put('read/png-rgb-grey', 'p.png', png({ w: W, h: H, ct: 2, depth: 8, sample: (x, y) => ramp(x, y) }));
put('read/png-gray-1bit', 'p.png', png({ w: 13, h: 5, ct: 0, depth: 1, sample: (x, y) => (x + y) & 1 }));
put('read/png-gray-4bit', 'p.png', png({ w: W, h: H, ct: 0, depth: 4, sample: (x, y) => (x + y) & 15 }));
put('read/png-rgb16', 'p.png', png({ w: W, h: H, ct: 2, depth: 16, sample: (x, y, s) => (x * 1000 + y * 77 + s * 5000) & 65535 }));
put('read/png-gray-alpha-lut', 'p.png', png({ w: 256, h: 1, ct: 4, depth: 8, sample: (x, y, s) => (s === 0 ? x : 255) }));
put('read/png-gray-trns', 'p.png', png({ w: W, h: H, ct: 0, depth: 8, trns: [0, 0], sample: (x, y) => ramp(x, y) }));
put('read/png-rgb-trns', 'p.png', png({ w: W, h: H, ct: 2, depth: 8, trns: [0, 0, 0, 0, 0, 0], sample: (x, y, s) => (x === 0 ? 0 : [ramp(x, y), 30, 60][s]) }));
put('read/png-gray16', 'p.png', png({ w: W, h: H, ct: 0, depth: 16, sample: (x, y) => x * 3000 + y }));

// BMP
const PAL16 = Array.from({ length: 16 }, (_, i) => [i * 16, 255 - i * 16, (i * 37) & 255]);
put('read/bmp-1bit', 'b.bmp', bmp({ w: 13, h: 5, bits: 1, palette: [[0, 0, 0], [255, 255, 255]], pix: (x, y) => (x + y) & 1 }));
put('read/bmp-1bit-color', 'b.bmp', bmp({ w: 13, h: 5, bits: 1, palette: [[200, 0, 0], [0, 0, 150]], pix: (x, y) => (x * y) & 1 }));
put('read/bmp-4bit', 'b.bmp', bmp({ w: 9, h: 5, bits: 4, palette: PAL16, pix: (x, y) => (x + 2 * y) & 15 }));
put('read/bmp-8bit-topdown', 'b.bmp', bmp({ w: W, h: H, bits: 8, topDown: true, palette: Array.from({ length: 256 }, (_, i) => [i, i, i]), pix: ramp }));
put('read/bmp-24', 'b.bmp', bmp({ w: 7, h: 5, bits: 24, pix: (x, y) => [x * 30, y * 50, 99] }));
put('read/bmp-32', 'b.bmp', bmp({ w: 7, h: 5, bits: 32, pix: (x, y) => [x * 30, y * 50, 99, 255] }));

// PNM
put('read/pnm-p1', 'a.pbm', ascii('P1\n# comment\n5 3\n1 0 1 0 1\n0 1 0 1 0\n1 1 0 0 1\n'));
put('read/pnm-p2', 'a.pgm', ascii('P2\n4 2\n255\n0 50 100 255\n10 20 30 40\n'));
put('read/pnm-p2-16', 'a.pgm', ascii('P2\n3 2\n1000\n0 500 1000\n1 2 3\n'));
put('read/pnm-p3', 'a.ppm', ascii('P3\n2 2\n255\n255 0 0  0 255 0\n0 0 255  10 20 30\n'));
put('read/pnm-p4', 'a.pbm', cat(ascii('P4\n10 2\n'), u8([0b10101010, 0b11000000, 0b01010101, 0b01000000])));
put('read/pnm-p5-16', 'a.pgm', cat(ascii('P5\n3 2\n1000\n'), u8([0, 0, 1, 244, 3, 232, 0, 1, 0, 2, 0, 3])));
put('read/pnm-p6-16', 'a.ppm', cat(ascii('P6\n2 1\n65535\n'), u8([255, 255, 0, 0, 0, 1, 0, 2, 128, 0, 0, 3])));

// FITS
const be16 = (vals) => { const b = new Uint8Array(vals.length * 2); const d = new DataView(b.buffer); vals.forEach((v, i) => d.setInt16(i * 2, v)); return b; };
const be32 = (vals) => { const b = new Uint8Array(vals.length * 4); const d = new DataView(b.buffer); vals.forEach((v, i) => d.setInt32(i * 4, v)); return b; };
const bef64 = (vals) => { const b = new Uint8Array(vals.length * 8); const d = new DataView(b.buffer); vals.forEach((v, i) => d.setFloat64(i * 8, v)); return b; };
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i));
put('read/fits-16-bzero', 'f.fits', fits([card('SIMPLE', 'T'), card('BITPIX', 16), card('NAXIS', 2), card('NAXIS1', 4), card('NAXIS2', 3), card('BZERO', 32768), card('BSCALE', 1)], be16(seq(12, (i) => i * 1000 - 32768))));
put('read/fits-16-signed', 'f.fits', fits([card('SIMPLE', 'T'), card('BITPIX', 16), card('NAXIS', 2), card('NAXIS1', 4), card('NAXIS2', 3)], be16(seq(12, (i) => i * 100 - 500))));
put('read/fits-32-bscale', 'f.fits', fits([card('SIMPLE', 'T'), card('BITPIX', 32), card('NAXIS', 2), card('NAXIS1', 4), card('NAXIS2', 3), card('BZERO', 10), card('BSCALE', 0.5)], be32(seq(12, (i) => i * 7 - 20))));
put('read/fits-64', 'f.fits', fits([card('SIMPLE', 'T'), card('BITPIX', -64), card('NAXIS', 2), card('NAXIS1', 4), card('NAXIS2', 3), card('CDELT1', 0.5), card('CDELT2', 0.5)], bef64(seq(12, (i) => i / 3 - 1))));
put('read/fits-cube', 'f.fits', fits([card('SIMPLE', 'T'), card('BITPIX', 16), card('NAXIS', 3), card('NAXIS1', 4), card('NAXIS2', 3), card('NAXIS3', 2)], be16(seq(24, (i) => i * 10))));

// GIF
put('read/gif-interlaced', 'g.gif', gifInterlaced({ w: 9, h: 10, globalPal: [[0, 0, 0], [255, 255, 255]], localPal: [[0, 0, 0], [250, 0, 0], [0, 250, 0], [0, 0, 250]], transparent: 3, pix: (x, y) => (x + 3 * y) % 4 }));

// DICOM (uncompressed explicit / implicit little endian, compressed JPEG baseline → ImageJ refuses it)
const common = (rows, cols, bits, extra) => [[0x0008, 0x0060, 'CS', 'OT'], [0x0010, 0x0010, 'PN', 'Test^Studio'], [0x0028, 0x0002, 'US', us(1)], [0x0028, 0x0004, 'CS', 'MONOCHROME2'],
  [0x0028, 0x0010, 'US', us(rows)], [0x0028, 0x0011, 'US', us(cols)], [0x0028, 0x0100, 'US', us(bits)], [0x0028, 0x0101, 'US', us(bits)], [0x0028, 0x0102, 'US', us(bits - 1)]].concat(extra || []);
const le16 = (vals, signed) => { const b = new Uint8Array(vals.length * 2); const d = new DataView(b.buffer); vals.forEach((v, i) => (signed ? d.setInt16(i * 2, v, true) : d.setUint16(i * 2, v, true))); return b; };
put('read/dicom-8', 'd.dcm', dicom({ transfer: '1.2.840.10008.1.2.1', explicit: true, pixelVR: 'OB',
  elements: common(3, 4, 8, [[0x0028, 0x0103, 'US', us(0)]]), pixels: u8(seq(12, (i) => i * 20)) }));
put('read/dicom-16', 'd.dcm', dicom({ transfer: '1.2.840.10008.1.2', explicit: false,
  elements: common(3, 4, 16, [[0x0028, 0x0030, 'DS', '0.5\\0.25'], [0x0028, 0x0103, 'US', us(0)], [0x0028, 0x1050, 'DS', '600'], [0x0028, 0x1051, 'DS', '800']]),
  pixels: le16(seq(12, (i) => i * 100)) }));
put('read/dicom-16-signed', 'd.dcm', dicom({ transfer: '1.2.840.10008.1.2.1', explicit: true,
  elements: common(3, 4, 16, [[0x0028, 0x0103, 'US', us(1)], [0x0028, 0x1052, 'DS', '-1024'], [0x0028, 0x1053, 'DS', '1']]),
  pixels: le16(seq(12, (i) => i * 100 - 300), true) }));
put('read/dicom-jpeg', 'd.dcm', dicom({ transfer: '1.2.840.10008.1.2.4.50', explicit: true, pixelVR: 'OB',
  elements: common(3, 4, 8, [[0x0028, 0x0103, 'US', us(0)]]), pixels: u8([0xff, 0xd8, 0xff, 0xd9]) }));

// OME-TIFF: 2 channels × 2 slices of 4 × 3, planes stored z fastest (DimensionOrder XYZCT)
{
  const xml = '<?xml version="1.0" encoding="UTF-8"?><OME xmlns="http://www.openmicroscopy.org/Schemas/OME/2016-06"><Image ID="Image:0" Name="x"><Pixels ID="Pixels:0" DimensionOrder="XYZCT" Type="uint8" SizeX="4" SizeY="3" SizeZ="2" SizeC="2" SizeT="1" PhysicalSizeX="0.5" PhysicalSizeY="0.5" PhysicalSizeZ="2"><Channel ID="Channel:0:0" SamplesPerPixel="1"/><Channel ID="Channel:0:1" SamplesPerPixel="1"/><TiffData IFD="0" PlaneCount="4"/></Pixels></Image></OME>';
  const ifds = [];
  for (let k = 0; k < 4; k++) {
    const data = u8(seq(12, (i) => k * 50 + i));
    const tags = [[256, 3, [4]], [257, 3, [3]], [258, 3, [8]], [259, 3, [1]], [262, 3, [1]], [273, 4, [0]], [277, 3, [1]], [278, 3, [3]], [279, 4, [12]], [284, 3, [1]]];
    if (k === 0) tags.push([270, 2, xml]);
    ifds.push({ tags, data });
  }
  put('read/ome-tiff', 'x.ome.tif', tiff(ifds));
  put('_bio/ome-tiff', 'x.ome.tif', tiff(ifds));
}

// LSM: 2 slices, each an IFD of 2 channels (planar) followed by a thumbnail IFD; CZ_LSMINFO (tag 34412) on the first IFD
{
  const lsminfo = new Uint8Array(512), dv = new DataView(lsminfo.buffer);
  dv.setUint32(0, 0x00400494c, true); dv.setInt32(4, 512, true); dv.setInt32(8, 4, true); dv.setInt32(12, 3, true); dv.setInt32(16, 2, true);
  dv.setInt32(20, 2, true); dv.setInt32(24, 1, true); dv.setInt32(28, 1, true);
  dv.setFloat64(40, 0.5e-6, true); dv.setFloat64(48, 0.5e-6, true); dv.setFloat64(56, 2e-6, true);
  dv.setUint16(64, 0, true);   // ScanType 0 = normal x-y-z scan
  const ifds = [];
  for (let z = 0; z < 2; z++) {
    const data = cat(u8(seq(12, (i) => z * 100 + i)), u8(seq(12, (i) => z * 100 + 50 + i)));
    const tags = [[254, 4, [0]], [256, 3, [4]], [257, 3, [3]], [258, 3, [8, 8]], [259, 3, [1]], [262, 3, [1]], [273, 4, [0, 12]], [277, 3, [2]], [278, 3, [3]], [279, 4, [12, 12]], [284, 3, [2]]];
    if (z === 0) tags.push([34412, 1, Array.from(lsminfo)]);
    ifds.push({ tags, data });
    ifds.push({ tags: [[254, 4, [1]], [256, 3, [2]], [257, 3, [2]], [258, 3, [8]], [259, 3, [1]], [262, 3, [1]], [273, 4, [0]], [277, 3, [1]], [278, 3, [2]], [279, 4, [4]]], data: u8([1, 2, 3, 4]) });
  }
  const t = tiff(ifds);
  put('read/lsm', 'x.lsm', t);
  put('_bio/lsm', 'x.lsm', t);
}
// Raw (File › Import › Raw): 4 × 2 pixels of every FileInfo type the Studio reads through its own decoder
put('raw/int24', 'r_4x2.raw', u8([0, 0, 1, 0, 1, 0, 1, 0, 0, 255, 255, 255, 0, 0, 0, 18, 52, 86, 0, 0, 2, 128, 0, 0]));
put('raw/argb', 'r.raw', u8(seq(32, (i) => (i * 37) & 255)));
put('raw/abgr', 'r.raw', u8(seq(32, (i) => (i * 37) & 255)));
put('raw/bitmap', 'r.raw', u8([0b10110000, 0b01001111]));
put('raw/white-16', 'r.raw', u8([0, 0, 0, 1, 255, 255, 1, 0, 0, 10, 0, 20, 0, 30, 0, 40]));
put('raw/white-32', 'r.raw', u8(seq(32, (i) => (i * 13) & 255)));
put('raw/white-rgb', 'r.raw', u8(seq(24, (i) => (i * 29) & 255)));

// a one-line text image (TextReader: every word a NaN)
put('text/one-line', 'notes.txt', ascii('hello brave new world\n'));
put('text/two-lines-words', 'notes.txt', ascii('alpha beta\ngamma delta\n'));
put('text/header-numbers', 'notes.txt', ascii('a b c\n1 2 3\n4 5 6\n'));
console.log('inputs written under ' + OUT);
