// Regenerates tests/fixtures/ij-macro/functions-members.json: the member names of every namespace of ImageJ 1.54p's
// ij/macro/Functions.java (public domain) — the name.equals("x") / name.startsWith("x") strings inside the method that dispatches the
// namespace, up to the next method of the class. Read by tests/js/test_ij_macro_coverage.mjs (FINISH.md package PA).
// Local only (the sources are in the gitignored DOCS/studio-advanced/macros/ij-src/):
//   node tools/ij_fixtures/macro/extract_members.mjs [path/to/Functions.java]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SRC = process.argv[2] || path.join(ROOT, 'DOCS', 'studio-advanced', 'macros', 'ij-src', 'ij', 'macro', 'Functions.java');
const OUT = path.join(ROOT, 'tests', 'fixtures', 'ij-macro', 'functions-members.json');
const src = fs.readFileSync(SRC, 'utf8').split('\n');
const NS = { Math: 'doMath', Stack: 'doStack', Plot: 'doPlot', Dialog: 'doDialog', File: 'doFile', String: 'doString', Ext: 'doExt', List: 'doList',
  Array: 'doArray', IJ: 'doIJ', Table: 'doTable', Roi: 'doRoi', RoiManager: 'doRoiManager', Property: 'doProperty', Image: 'doImage', Color: 'doColor',
  Fit: 'fit', Overlay: 'overlay' };
const methodRx = /^\t(?:private |public |static |final )*(?:Variable\[\]|Variable|String|double|void|int|boolean|ImagePlus|Roi|Color) ([A-Za-z0-9_]+)\(/;
const starts = [];
src.forEach((l, i) => { const m = methodRx.exec(l); if (m) starts.push({ name: m[1], line: i }); });
const out = {};
for (const [ns, fn] of Object.entries(NS)) {
  const k = starts.findIndex((s) => s.name === fn);
  if (k < 0) throw new Error('no method ' + fn + ' in ' + SRC);
  const a = starts[k].line, b = k + 1 < starts.length ? starts[k + 1].line : src.length;
  const names = new Set();
  for (let i = a; i < b; i++) {
    for (const m of src[i].matchAll(/name\.equals\("([^"]+)"\)/g)) names.add(m[1]);
    for (const m of src[i].matchAll(/name\.startsWith\("([^"]+)"\)/g)) names.add(m[1] + '*');
  }
  out[ns] = Array.from(names).sort();
}
fs.writeFileSync(OUT, JSON.stringify({ source: 'ImageJ 1.54p ij/macro/Functions.java (name.equals / name.startsWith of each namespace method)', namespaces: out }, null, 1) + '\n');
console.log(Object.entries(out).map(([k, v]) => k + ' ' + v.length).join(', ') + ' -> ' + OUT);
