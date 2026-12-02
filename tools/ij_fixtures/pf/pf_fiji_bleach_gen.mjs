// Fixtures of Image > Adjust > Bleach Correction (Fiji 2.18.0): seeded decaying stacks in, the plugin's "DUP_in" stack and its Log lines out.
// Usage: node pf_fiji_bleach_gen.mjs  -> tests/fixtures/ij-pf/fiji/bleach.json   (needs Fiji, see run_fiji.sh). Local only.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { probe, rng, enc } from './pf_fiji_lib.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const R = rng(5);
function mk(bd, w, h, d, dec, off, lo) {
  const a = bd === 8 ? new Uint8Array(w * h * d) : new Uint16Array(w * h * d);
  for (let z = 0; z < d; z++) { const f = off + (1 - off) * Math.exp(-dec * z); for (let i = 0; i < w * h; i++) { const base = (bd === 8 ? lo : lo * 10) + ((i * 37) % 80) * (bd === 8 ? 1 : 9); a[z * w * h + i] = Math.min(bd === 8 ? 255 : 65535, Math.round(base * f + R() * 3)); } }
  return a;
}
const cases = [];
for (const bd of [8, 16]) {
  cases.push({ id: 'simple' + bd, bd, w: 10, h: 8, d: 6, method: 'Simple Ratio', bg: 0, data: mk(bd, 10, 8, 6, 0.25, 0, 20) });
  for (const bg of [10, 40]) cases.push({ id: 'simple' + bd + '_bg' + bg, bd, w: 10, h: 8, d: 5, method: 'Simple Ratio', bg: bg * (bd === 8 ? 1 : 10), data: mk(bd, 10, 8, 5, 0.3, 0, 20) });
  cases.push({ id: 'simple' + bd + '_up', bd, w: 10, h: 8, d: 5, method: 'Simple Ratio', bg: 0, data: mk(bd, 10, 8, 5, -0.15, 0, 20) });
  cases.push({ id: 'exp' + bd, bd, w: 10, h: 8, d: 8, method: 'Exponential Fit', data: mk(bd, 10, 8, 8, 0.3, 0.4, 30) });
  cases.push({ id: 'exp' + bd + '_b', bd, w: 12, h: 9, d: 10, method: 'Exponential Fit', data: mk(bd, 12, 9, 10, 0.15, 0.25, 40) });
  cases.push({ id: 'hist' + bd, bd, w: 16, h: 12, d: 5, method: 'Histogram Matching', data: mk(bd, 16, 12, 5, 0.25, 0, 10) });
  cases.push({ id: 'hist' + bd + '_b', bd, w: 11, h: 7, d: 7, method: 'Histogram Matching', data: mk(bd, 11, 7, 7, 0.1, 0.3, 15) });
}
const out = probe(cases.map((c) => ({ id: c.id, w: c.w, h: c.h, d: c.d, bd: c.bd, cmd: 'Bleach Correction', opts: 'correction=[' + c.method + ']' + (c.method === 'Simple Ratio' ? ' background=' + c.bg : ''), data: c.data })), 'bleach');
const doc = { imagej: '1.54p', fiji: '2.18.0', op: 'fijiBleach', call: 'IJ.run(imp, "Bleach Correction", "correction=[<method>] background=<bg>") on a stack of frames; output = the "DUP_in" stack',
  cases: cases.map((c) => { const o = out[c.id]; const dup = o.images.find((i) => i.title.startsWith('DUP_')); return { id: c.id, method: c.method, background: c.bg || 0, bitDepth: c.bd, width: c.w, height: c.h, depth: c.d, input: enc(c.data), output: enc(dup.data), log: o.txt.length ? o.txt[0].rows : [] }; }) };
const dest = path.join(HERE, '..', '..', '..', 'tests', 'fixtures', 'ij-pf', 'fiji');
fs.mkdirSync(dest, { recursive: true });
fs.writeFileSync(path.join(dest, 'bleach.json'), JSON.stringify(doc) + '\n');
console.log('written', cases.length);
