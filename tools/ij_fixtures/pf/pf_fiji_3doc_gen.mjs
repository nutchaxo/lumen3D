// Fixtures of Analyze > 3D Objects Counter (Fiji 2.18.0, GPL: the plugin is only RUN here, never read): seeded stacks in, the plugin's maps,
// Statistics table and Log line out. Usage: node pf_fiji_3doc_gen.mjs -> tests/fixtures/ij-pf/fiji/3doc.json (needs Fiji, see run_fiji.sh,
// Java driver PfFiji3doc). Local only. "Show numbers" is off in every case but the glyph ones (3doc_numbers.json is a separate script).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rng, enc } from './pf_fiji_lib.mjs';
import { probe3 } from './pf_fiji_3doc_lib.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const R = rng(2024);
const FLAG_KEYS = [['volume', 'volume'], ['surface', 'surface'], ['nbObj', 'nb_of_obj._voxels'], ['nbSurf', 'nb_of_surf._voxels'], ['intDen', 'integrated_density'], ['mean', 'mean_gray_value'],
  ['sd', 'std_dev_gray_value'], ['median', 'median_gray_value'], ['min', 'minimum_gray_value'], ['max', 'maximum_gray_value'], ['centroid', 'centroid'], ['meanDist', 'mean_distance_to_surface'],
  ['sdDist', 'std_dev_distance_to_surface'], ['medianDist', 'median_distance_to_surface'], ['com', 'centre_of_mass'], ['bbox', 'bounding_box']];
const allFlags = () => Object.fromEntries(FLAG_KEYS.map(([k]) => [k, true]));
const MAPS = [['objects', 'objects'], ['surfaces', 'surfaces'], ['centroids', 'centroids'], ['com', 'centres_of_masses']];
const allMaps = () => Object.fromEntries(MAPS.map(([k]) => [k, true]));
function setOptsText(c) {
  const f = c.flags;
  const t = FLAG_KEYS.filter(([k]) => f[k]).map(([, key]) => key);
  t.push('dots_size=' + c.dots, 'font_size=10');
  t.push('store_results_within_a_table_named_after_the_image_(macro_friendly)');
  if (c.nostore) t.pop();
  t.push('redirect_to=' + (c.redirect ? 'other' : 'none'));
  return t.join(' ');
}
function optsText(c) {
  const t = ['threshold=' + c.threshold, 'slice=1', 'min.=' + c.min, 'max.=' + c.max];
  if (c.exclude) t.push('exclude_objects_on_edges');
  for (const [k, key] of MAPS) if (c.maps[k]) t.push(key);
  if (c.stats) t.push('statistics');
  if (c.summary) t.push('summary');
  return t.join(' ');
}
function blobs(w, h, d, nb, bd, k) {
  const a = bd === 8 ? new Uint8Array(w * h * d) : new Uint16Array(w * h * d);
  const hi = bd === 8 ? 255 : 4000;
  for (let n = 0; n < nb; n++) {
    const c = [R() * w, R() * h, R() * d], r = [1 + R() * 3.2, 1 + R() * 3.2, 0.5 + R() * 2.2], base = (0.35 + R() * 0.65) * hi;
    for (let z = 0; z < d; z++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (x - c[0]) / r[0], dy = (y - c[1]) / r[1], dz = (z - c[2]) / r[2], q = dx * dx + dy * dy + dz * dz;
      if (q <= 1) { const v = Math.round(base * (1 - 0.45 * q) + R() * hi * 0.08); const i = (z * h + y) * w + x; if (v > a[i]) a[i] = Math.min(hi, v); }
    }
  }
  return a;
}
function grid(w, h, d, step, n) { const a = new Uint8Array(w * h * d); let c = 0; for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) if (c++ < n) a[((d >> 1) * h + y) * w + x] = 200; return a; }
const cs = [];
const add = (id, o) => cs.push(Object.assign({ id, w: 20, h: 16, d: 8, bd: 8, threshold: 90, min: 1, max: 100000, exclude: false, dots: 5, flags: allFlags(), maps: allMaps(), stats: true, summary: true, cal: null, redirect: false, nostore: false }, o));
for (let k = 0; k < 10; k++) { const o = { w: 20 + (k % 3), h: 16 + (k % 2), d: 6 + (k % 4) }; o.data = blobs(o.w, o.h, o.d, 3 + k, 8, k); o.threshold = [60, 90, 120, 150, 70][k % 5]; o.min = [1, 4, 10, 1, 25][k % 5]; add('b8_' + k, o); }
for (let k = 0; k < 3; k++) { const o = { w: 18, h: 14, d: 7, bd: 16 }; o.data = blobs(o.w, o.h, o.d, 5, 16, k); o.threshold = [800, 1500, 2400][k]; add('b16_' + k, o); }
for (let k = 0; k < 4; k++) { const o = { w: 22, h: 18, d: 9 }; o.data = blobs(o.w, o.h, o.d, 6, 8, 20 + k); o.exclude = true; o.max = [100000, 60, 100000, 200][k]; o.min = [1, 3, 8, 1][k]; add('edge_' + k, o); }
add('cal_a', { data: blobs(20, 16, 8, 5, 8, 30), cal: { px: 0.5, py: 0.5, pz: 2, unit: 'micron' } });
add('cal_b', { data: blobs(20, 16, 8, 5, 8, 31), cal: { px: 0.3, py: 0.6, pz: 1.7, unit: 'µm' } });
add('cal_16', { w: 18, h: 14, d: 7, bd: 16, data: blobs(18, 14, 7, 5, 16, 32), threshold: 1200, cal: { px: 0.25, py: 0.25, pz: 0.75, unit: 'micron' } });
for (let k = 0; k < 4; k++) { const w = 24, h = 20; add('img_' + k, { w, h, d: 1, data: blobs(w, h, 1, 6 + k, 8, 40 + k), exclude: k === 3, cal: k === 2 ? { px: 0.5, py: 0.25, pz: 3, unit: 'micron' } : null }); }
for (let k = 0; k < 3; k++) { const o = { dots: [3, 8, 10][k] }; o.data = blobs(20, 16, 8, 4, 8, 50 + k); add('dots_' + k, o); }
// 26-connectivity: corner, edge and face neighbours, plus a pair that only touches through a voxel two steps away (stays two objects)
{ const w = 12, h = 10, d = 6, a = new Uint8Array(w * h * d); const set = (x, y, z, v = 200) => { a[(z * h + y) * w + x] = v; };
  set(1, 1, 1); set(2, 2, 2); set(3, 3, 3); set(5, 1, 1); set(7, 1, 2); set(9, 5, 4); set(9, 6, 4); set(10, 6, 5, 180); set(2, 7, 2); set(2, 8, 2); set(4, 7, 2);
  add('conn26', { w, h, d, data: a, threshold: 100 }); }
add('many300', { w: 40, h: 40, d: 3, data: (() => { const a = new Uint8Array(40 * 40 * 3); for (let y = 0; y < 30; y += 2) for (let x = 0; x < 40; x += 2) a[(40 + y) * 40 + x] = 200; return a; })(), threshold: 100 });
add('many254', { w: 40, h: 40, d: 3, data: (() => { const a = new Uint8Array(40 * 40 * 3); let n = 0; for (let y = 0; y < 40 && n < 254; y += 2) for (let x = 0; x < 40 && n < 254; x += 2) { a[(40 + y) * 40 + x] = 200; n++; } return a; })(), threshold: 100 });
add('none', { data: blobs(20, 16, 8, 4, 8, 60), threshold: 255 });
add('filtered', { data: blobs(20, 16, 8, 4, 8, 61), min: 5000 });
add('flags_few', { data: blobs(20, 16, 8, 5, 8, 62), flags: Object.assign(Object.fromEntries(FLAG_KEYS.map(([k]) => [k, false])), { volume: true, mean: true, centroid: true, bbox: true }) });
add('flags_none', { data: blobs(20, 16, 8, 5, 8, 63), flags: Object.fromEntries(FLAG_KEYS.map(([k]) => [k, false])) });
add('maps_obj', { data: blobs(20, 16, 8, 5, 8, 64), maps: { objects: true, surfaces: false, centroids: false, com: false } });
add('maps_none', { data: blobs(20, 16, 8, 5, 8, 65), maps: { objects: false, surfaces: false, centroids: false, com: false }, stats: false, summary: true });
add('summary_off', { data: blobs(20, 16, 8, 5, 8, 66), summary: false });
add('nostore', { data: blobs(20, 16, 8, 5, 8, 67), nostore: true });
for (let k = 0; k < 2; k++) { const w = 20, h = 16, d = 8; add('redir_' + k, { w, h, d, data: blobs(w, h, d, 5, 8, 70 + k), redirect: true, other: blobs(w, h, d, 6, 8, 80 + k) }); }
const odd = [];
for (const c of cs) {
  const extra = [];
  if (c.cal) extra.push('cal=' + [c.cal.px, c.cal.py, c.cal.pz, c.cal.unit].join(','));
  if (c.other) extra.push('other=' + [c.w, c.h, c.d, 8, enc(c.other)].join(','));
  odd.push({ id: c.id, setOpts: setOptsText(c), opts: optsText(c), w: c.w, h: c.h, d: c.d, bd: c.bd, data: c.data, extra: extra.join(';') });
}
const out = probe3(odd, 'doc3');
const doc = { imagej: '1.54p', fiji: '2.18.0', op: 'fiji3dObjects', call: 'IJ.run(imp, "3D OC Options", <flags>) then IJ.run(imp, "3D Objects Counter", <options>) on a stack titled "in"', cases: [] };
for (const c of cs) {
  const r = out[c.id];
  if (r.err) { console.log('ERR', c.id, r.err); continue; }
  const maps = {};
  for (const im of r.images) { const k = im.title.startsWith('Objects map') ? 'objects' : im.title.startsWith('Surface map') ? 'surfaces' : im.title.startsWith('Centroids map') ? 'centroids' : im.title.startsWith('Centres of mass map') ? 'com' : null; if (k) maps[k] = { title: im.title, bd: im.bd, data: enc(im.data) }; }
  const st = r.txt.find((t) => t.title.startsWith('Statistics for'));
  const table = c.nostore ? (r.rt ? { head: r.rt.head, rows: r.rt.rows } : null) : (st ? { title: st.title, head: st.head, rows: st.rows } : null);
  doc.cases.push({
    id: c.id, width: c.w, height: c.h, depth: c.d, bitDepth: c.bd, input: enc(c.data), other: c.other ? enc(c.other) : null, cal: c.cal,
    params: { threshold: c.threshold, min: c.min, max: c.max, exclude: c.exclude, dots: c.dots, flags: c.flags, maps: c.maps, stats: c.stats, summary: c.summary, redirect: c.redirect, nostore: c.nostore },
    log: r.log, msgs: r.msgs, table, maps
  });
}
const dest = path.join(HERE, '..', '..', '..', 'tests', 'fixtures', 'ij-pf', 'fiji');
fs.mkdirSync(dest, { recursive: true });
fs.writeFileSync(path.join(dest, '3doc.json'), JSON.stringify(doc) + '\n');
console.log('written', doc.cases.length, fs.statSync(path.join(dest, '3doc.json')).size);
