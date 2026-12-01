// Fixtures of Plugins > Skeleton > Skeletonize (2D/3D) (Fiji 2.18.0): seeded binary volumes in, the plugin's output out.
// Usage: node pf_fiji_skeleton_gen.mjs   -> tests/fixtures/ij-pf/fiji/skeletonize.json   (needs Fiji, see run_fiji.sh). Local only.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { probe, rng, enc } from './pf_fiji_lib.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const R = rng(11);
function shape3(w, h, d, k) {
  const a = new Uint8Array(w * h * d); const nb = 2 + (k % 4);
  for (let n = 0; n < nb; n++) {
    const c = [2 + R() * (w - 4), 2 + R() * (h - 4), 1 + R() * Math.max(0, d - 2)], r = [1 + R() * 4, 1 + R() * 4, 0.6 + R() * 2.5]; const box = (k + n) % 3 === 0;
    for (let z = 0; z < d; z++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (x - c[0]) / r[0], dy = (y - c[1]) / r[1], dz = (z - c[2]) / r[2];
      if (box ? (Math.abs(dx) <= 1 && Math.abs(dy) <= 1 && Math.abs(dz) <= 1) : (dx * dx + dy * dy + dz * dz <= 1)) a[(z * h + y) * w + x] = 255;
    }
  }
  return a;
}
function box(w, h, d, x0, x1, y0, y1, z0, z1, v = 255) { const b = new Uint8Array(w * h * d); for (let z = z0; z < z1; z++) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) b[(z * h + y) * w + x] = v; return b; }
const cs = [];
for (let k = 0; k < 16; k++) cs.push({ id: 'vol' + k, w: 16 + (k % 3) * 2, h: 15, d: 8 + (k % 4), data: null });
for (const c of cs) c.data = shape3(c.w, c.h, c.d, +c.id.slice(3));
for (let k = 0; k < 6; k++) cs.push({ id: 'img' + k, w: 24, h: 20, d: 1, data: shape3(24, 20, 1, k) });
for (let k = 0; k < 3; k++) cs.push({ id: 'two' + k, w: 20, h: 18, d: 2, data: shape3(20, 18, 2, k) });
cs.push({ id: 'point3d', w: 8, h: 8, d: 5, data: box(8, 8, 5, 2, 3, 2, 3, 2, 3) });
cs.push({ id: 'cube2', w: 8, h: 8, d: 5, data: box(8, 8, 5, 1, 3, 1, 3, 1, 3) });
cs.push({ id: 'plate3d', w: 8, h: 8, d: 5, data: box(8, 8, 5, 1, 5, 1, 5, 2, 3) });
cs.push({ id: 'plate2d', w: 8, h: 8, d: 1, data: box(8, 8, 1, 1, 5, 1, 5, 0, 1) });
cs.push({ id: 'value128', w: 12, h: 9, d: 1, data: box(12, 9, 1, 2, 10, 2, 7, 0, 1, 128) });
const out = probe(cs.map((c) => ({ id: c.id, w: c.w, h: c.h, d: c.d, bd: 8, cmd: 'Skeletonize (2D/3D)', data: c.data })), 'skel');
const doc = { imagej: '1.54p', fiji: '2.18.0', op: 'fijiSkeletonize', call: 'IJ.run(imp, "Skeletonize (2D/3D)", "") on 8-bit images; any non-zero value is object, output 0/255, in place on the whole stack',
  cases: cs.map((c) => ({ id: c.id, width: c.w, height: c.h, depth: c.d, input: enc(c.data), output: enc(out[c.id].images[0].data) })) };
const dest = path.join(HERE, '..', '..', '..', 'tests', 'fixtures', 'ij-pf', 'fiji');
fs.mkdirSync(dest, { recursive: true });
fs.writeFileSync(path.join(dest, 'skeletonize.json'), JSON.stringify(doc) + '\n');
console.log('written', cs.length);
