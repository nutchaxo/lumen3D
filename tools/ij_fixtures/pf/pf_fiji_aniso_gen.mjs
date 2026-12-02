// Fixtures of Plugins > Process > Anisotropic Diffusion 2D (Fiji 2.18.0, IJ.run with an option string): seeded images in, the image the plugin made out
// (one slice per kept iteration for a single image, one per input slice for a stack) and the "xdt" values its Log lists.
// Usage: node pf_fiji_aniso_gen.mjs  -> tests/fixtures/ij-pf/fiji/aniso.json. Local only.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { probe, rng, enc } from './pf_fiji_lib.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const R = rng(2026);
const T = { 8: Uint8Array, 16: Uint16Array };
const noise = (bd, w, h, d, lo, hi) => { const a = new T[bd](w * h * d); for (let i = 0; i < a.length; i++) a[i] = lo + Math.floor(R() * (hi - lo)); return a; };
const blobs = (bd, w, h, top) => { const a = new T[bd](w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = (Math.sin(x / 4) + Math.cos(y / 3)) * 0.25 + 0.5 + (R() - 0.5) * 0.3; a[y * w + x] = Math.max(0, Math.min(top, Math.round(v * top))); } return a; };
const impulse = (bd, w, h, v) => { const a = new T[bd](w * h); a[Math.floor(h / 2) * w + Math.floor(w / 2)] = v; return a; };
const step = (bd, w, h, H, base) => { const a = new T[bd](w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] = base + (x >= w / 2 ? H : 0); return a; };
const DEF = { number: 1, smoothings: 1, keep: 20, a1: 0.5, a2: 0.9, dt: 20, edge: 5 };
const cases = [
  { id: 'impulse8', bd: 8, w: 9, h: 7, d: 1, data: impulse(8, 9, 7, 200), p: { number: 3, keep: 1 } },
  { id: 'impulse16', bd: 16, w: 9, h: 7, d: 1, data: impulse(16, 9, 7, 20000), p: {} },
  { id: 'step16', bd: 16, w: 9, h: 7, d: 1, data: step(16, 9, 7, 10000, 100), p: { number: 2, keep: 1 } },
  { id: 'noise16_1', bd: 16, w: 14, h: 11, d: 1, data: noise(16, 14, 11, 1, 1000, 11000), p: {}, log: true },
  { id: 'noise8_keep', bd: 8, w: 10, h: 8, d: 1, data: noise(8, 10, 8, 1, 20, 220), p: { number: 5, keep: 2 }, log: true },
  { id: 'noise8_keep_eq', bd: 8, w: 10, h: 8, d: 1, data: noise(8, 10, 8, 1, 20, 220), p: { number: 5, keep: 5 } },
  { id: 'noise8_keep_big', bd: 8, w: 10, h: 8, d: 1, data: noise(8, 10, 8, 1, 20, 220), p: { number: 5, keep: 10 } },
  { id: 'noise16_sm2', bd: 16, w: 14, h: 11, d: 1, data: noise(16, 14, 11, 1, 1000, 11000), p: { smoothings: 2, number: 2, keep: 1 }, log: true },
  { id: 'noise16_params', bd: 16, w: 14, h: 11, d: 1, data: noise(16, 14, 11, 1, 1000, 11000), p: { a1: 0.2, a2: 1.5, dt: 10, edge: 20, number: 2, keep: 1 } },
  { id: 'noise16_a0', bd: 16, w: 14, h: 11, d: 1, data: noise(16, 14, 11, 1, 1000, 11000), p: { a1: 0, a2: 0, number: 2, keep: 1 } },
  { id: 'noise16_dt0', bd: 16, w: 14, h: 11, d: 1, data: noise(16, 14, 11, 1, 1000, 11000), p: { dt: 0 } },
  { id: 'noise16_negedge', bd: 16, w: 14, h: 11, d: 1, data: noise(16, 14, 11, 1, 1000, 11000), p: { edge: -2, number: 2 } },
  { id: 'blobs8', bd: 8, w: 32, h: 24, d: 1, data: blobs(8, 32, 24, 255), p: { number: 4, keep: 2 } },
  { id: 'blobs16_clamp', bd: 16, w: 32, h: 24, d: 1, data: blobs(16, 32, 24, 60000), p: { number: 2, keep: 1 } },
  { id: 'stack8', bd: 8, w: 12, h: 10, d: 3, data: noise(8, 12, 10, 3, 20, 220), p: { number: 2, keep: 1 } },
  { id: 'stack16', bd: 16, w: 12, h: 10, d: 2, data: noise(16, 12, 10, 2, 100, 30000), p: { number: 3, smoothings: 2 } },
  { id: 'roi8', bd: 8, w: 20, h: 16, d: 1, data: noise(8, 20, 16, 1, 20, 220), p: { number: 3, keep: 1 }, roi: [4, 3, 8, 6] },
  { id: 'const16', bd: 16, w: 9, h: 7, d: 1, data: new Uint16Array(63).fill(5000), p: {} },
  { id: 'edge0', bd: 8, w: 12, h: 10, d: 1, data: noise(8, 12, 10, 1, 20, 220), p: { number: 2, edge: 0 } }
];
const opt = (p) => { const q = Object.assign({}, DEF, p); return `number=${q.number} smoothings=${q.smoothings} keep=${q.keep} a1=${q.a1.toFixed(2)} a2=${q.a2.toFixed(2)} dt=${q.dt} edge=${q.edge}`; };
const one = (c, log) => ({ id: c.id, w: c.w, h: c.h, d: c.d, bd: c.bd, cmd: 'Anisotropic Diffusion 2D', opts: opt(c.p) + (log ? ' show_filter' : ''), extra: c.roi ? 'roi=' + c.roi.join(',') : '', data: c.data });
const out = probe(cases.map((c) => one(c, false)), 'aniso');
// the Log window is reused inside one run: each logging case gets a fresh Fiji
const logs = {};
for (const c of cases.filter((x) => x.log)) { const o = probe([one(c, true)], 'aniso_' + c.id)[c.id]; logs[c.id] = o.txt.length ? o.txt[0].rows.filter((r) => /xdt/.test(r)).map((r) => parseFloat(r.split('=')[1])) : null; }
const doc = { imagej: '1.54p', fiji: '2.18.0', op: 'fijiAnisoDiff', call: 'IJ.run(imp, "Anisotropic Diffusion 2D", options); the output is the new image "<title>-iter<number>"; xdt = the step values of the Log (show_filter), one per iteration',
  cases: cases.map((c) => {
    const o = out[c.id], im = o.images[1];
    if (!im) throw new Error(c.id + ': ' + o.err);
    const xdt = logs[c.id] || null;
    return { id: c.id, bitDepth: c.bd, width: c.w, height: c.h, depth: c.d, params: Object.assign({}, DEF, c.p), roi: c.roi || null, input: enc(c.data), outDepth: im.d, outTitle: im.title, output: enc(im.data), xdt };
  }) };
const dest = path.join(HERE, '..', '..', '..', 'tests', 'fixtures', 'ij-pf', 'fiji');
fs.mkdirSync(dest, { recursive: true });
fs.writeFileSync(path.join(dest, 'aniso.json'), JSON.stringify(doc) + '\n');
console.log('written', cases.length);
