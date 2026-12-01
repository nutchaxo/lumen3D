// Fixtures of Image > Hyperstacks > Temporal-Color Code (Fiji 2.18.0 script, run through ij.IJ.runMacroFile with macro options): seeded frames in,
// "MAX_colored" (RGB) and "color time scale" out.   Usage: node pf_fiji_temporal_gen.mjs  -> tests/fixtures/ij-pf/fiji/temporal.json. Local only.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { probe, rng, enc } from './pf_fiji_lib.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = (process.env.FIJI || 'D:/APT/3A/BIOIMAGING/Fiji') + '/scripts/Image/Hyperstacks/Temporal-Color_Code.ijm';
const R = rng(4);
const mk = (bd, w, h, d, top) => { const a = bd === 8 ? new Uint8Array(w * h * d) : bd === 16 ? new Uint16Array(w * h * d) : new Float32Array(w * h * d); for (let i = 0; i < a.length; i++) a[i] = bd === 32 ? R() * top : Math.floor(R() * top); return a; };
const cases = [
  { id: 'fire8', bd: 8, w: 12, h: 9, d: 6, lut: 'Fire', start: 1, end: 6, data: mk(8, 12, 9, 6, 256) },
  { id: 'fire8_3', bd: 8, w: 7, h: 5, d: 3, lut: 'Fire', start: 1, end: 3, data: mk(8, 7, 5, 3, 256) },
  { id: 'grays8_range', bd: 8, w: 10, h: 6, d: 8, lut: 'Grays', start: 3, end: 6, data: mk(8, 10, 6, 8, 256) },
  { id: 'ice8_end', bd: 8, w: 10, h: 6, d: 8, lut: 'Ice', start: 1, end: 6, data: mk(8, 10, 6, 8, 256) },
  { id: 'spectrum8_start', bd: 8, w: 10, h: 6, d: 7, lut: 'Spectrum', start: 2, end: 7, data: mk(8, 10, 6, 7, 256) },
  { id: 'fire16', bd: 16, w: 12, h: 9, d: 6, lut: 'Fire', start: 1, end: 6, data: mk(16, 12, 9, 6, 4000) },
  { id: 'fire32', bd: 32, w: 12, h: 9, d: 6, lut: 'Fire', start: 1, end: 6, data: mk(32, 12, 9, 6, 4000) },
  { id: 'rg8', bd: 8, w: 8, h: 8, d: 5, lut: 'Red/Green', start: 1, end: 5, data: mk(8, 8, 8, 5, 256) },
  { id: 'thermal', bd: 8, w: 8, h: 8, d: 5, lut: 'Thermal', start: 1, end: 5, data: mk(8, 8, 8, 5, 256) },
  { id: 'viridis', bd: 8, w: 8, h: 8, d: 5, lut: 'mpl-viridis', start: 2, end: 5, data: mk(8, 8, 8, 5, 256) },
  { id: 'glasbey', bd: 8, w: 8, h: 8, d: 5, lut: 'glasbey', start: 1, end: 5, data: mk(8, 8, 8, 5, 256) },
  { id: 'hilo', bd: 8, w: 8, h: 8, d: 5, lut: 'HiLo', start: 1, end: 5, data: mk(8, 8, 8, 5, 256) },
  { id: 'green8', bd: 8, w: 8, h: 8, d: 5, lut: 'Green', start: 1, end: 5, data: mk(8, 8, 8, 5, 256) }
];
const out = probe(cases.map((c) => ({ id: c.id, w: c.w, h: c.h, d: c.d, bd: c.bd, cmd: '@' + SCRIPT, opts: `lut=${c.lut} start=${c.start} end=${c.end} create`, extra: 'frame', data: c.data })), 'temporal');
// the script leaves no image for the LUTs "3-3-2 RGB" and "16 colors" (no case here)
const doc = { imagej: '1.54p', fiji: '2.18.0', op: 'fijiTemporalColor', call: 'IJ.runMacroFile(Temporal-Color_Code.ijm) with Macro.setOptions("lut=<l> start=<s> end=<e> create") on a stack of frames; outputs MAX_colored (24-bit, interleaved RGB bytes) and "color time scale" (24-bit 256x48)',
  cases: cases.map((c) => { const o = out[c.id]; const m = o.images.find((i) => i.title === 'MAX_colored'), b = o.images.find((i) => i.title === 'color time scale'); return { id: c.id, lut: c.lut, start: c.start, end: c.end, bitDepth: c.bd, width: c.w, height: c.h, depth: c.d, input: enc(c.data), maxColored: enc(m.data), scale: enc(b.data) }; }) };
const dest = path.join(HERE, '..', '..', '..', 'tests', 'fixtures', 'ij-pf', 'fiji');
fs.mkdirSync(dest, { recursive: true });
fs.writeFileSync(path.join(dest, 'temporal.json'), JSON.stringify(doc) + '\n');
console.log('written', cases.length);
