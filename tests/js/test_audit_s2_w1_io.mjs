// Studio I/O wave 2: composite flatten budget, uniqueName counts, import size caps before reading.
//
// Run: node tests/js/test_audit_s2_w1_io.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { loadIo, DIR } from './ij_io_support.mjs';

const ctx = loadIo();
const C = ctx.IJRoiCodec, T = ctx.IJTextIo;
let n = 0;
const test = async (name, fn) => { try { await fn(); n++; } catch (err) { console.error('FAIL', name); throw err; } };
const code = (fn) => { try { fn(); } catch (e) { return e.code; } return null; };

await test('many wide cubics are refused by the vertex budget, quickly', () => {
  const arr = [0, 0, 0];
  for (let i = 0; i < 20000; i++) arr.push(3, 0, 5000, 4000, 0, 0, 4000);
  arr.push(4);
  const t0 = Date.now();
  assert.equal(code(() => C.shapeLoops(arr, 0.1)), 'IJ_ROI_TOO_COMPLEX');
  assert.ok(Date.now() - t0 < 20000);
});

await test('a control hull beyond the mask limit is refused before any flattening', () => {
  const arr = [0, 0, 0, 3, 100000, 0, 0, 100000, 100000, 100000, 4];
  assert.equal(code(() => C.shapeLoops(arr, 0.1)), 'IJ_ROI_TOO_COMPLEX');
  // a quad whose control point is far away flattens to at most 1024 points: only the hull test can refuse it
  const quad = [0, 0, 0, 2, 1e6, 1e6, 1, 0, 4];
  let msg = null, reads = 0;
  const spied = new Proxy(quad, { get(t, k, r) { if (typeof k === 'string' && /^\d+$/.test(k)) reads++; return Reflect.get(t, k, r); } });
  try { C.shapeLoops(spied, 0.1); } catch (e) { assert.equal(e.code, 'IJ_ROI_TOO_COMPLEX'); msg = e.message; }
  assert.ok(msg && /composite too large/.test(msg), 'refused by the hull: ' + msg);
  assert.ok(reads <= 2 * quad.length, 'the segments were read once, by the hull pass only: ' + reads);
});

await test('a small composite flattens as before', () => {
  const arr = [0, 0, 0, 1, 10, 0, 1, 10, 10, 4];
  assert.equal(C.shapeLoops(arr, 0.1).length, 1);
});

function oldUnique(names, index) {
  let name = names[index], k = 1;
  const other = (nm) => { for (let i = 0; i < names.length; i++) if (i !== index && names[i] === nm) return true; return false; };
  while (other(name)) { const d = name.lastIndexOf('-'); if (d !== -1 && name.length - d < 5) name = name.substring(0, d); name = name + '-' + k; k++; }
  names[index] = name; return name;
}
await test('uniqueName with a shared count map equals the linear scan, and is fast', () => {
  const base = [];
  for (let i = 0; i < 1500; i++) base.push(['roi', '0123-0456', 'a-12', 'roi-3'][i % 4]);
  const a = base.slice(), b = base.slice();
  const counts = new Map(); for (const nm of b) counts.set(nm, (counts.get(nm) || 0) + 1);
  for (let i = 0; i < a.length; i++) oldUnique(a, i);
  for (let i = 0; i < b.length; i++) C.uniqueName(b, i, counts);
  assert.deepEqual(b, a);
  // "fast" is counted, not timed: the linear scan reads every name for every call (n * n = 2.25 M reads here), the count map
  // reads the array a few times per call
  const c2 = base.slice(), counts2 = new Map(); for (const nm of c2) counts2.set(nm, (counts2.get(nm) || 0) + 1);
  let reads = 0;
  const spied = new Proxy(c2, { get(t, k, r) { if (typeof k === 'string' && /^\d+$/.test(k)) reads++; return Reflect.get(t, k, r); } });
  for (let i = 0; i < c2.length; i++) C.uniqueName(spied, i, counts2);
  assert.deepEqual(c2, a);
  assert.ok(reads <= 10 * c2.length, 'uniqueName reads the names ' + reads + ' times for ' + c2.length + ' calls');
  const c = ['x', 'x', 'x']; assert.equal(C.uniqueName(c, 1), 'x-1');
});

await test('readTable refuses an oversize byte array; quoted commas parse', () => {
  assert.equal(T.TABLE_MAX_BYTES, 256 * 1048576);
  assert.equal(code(() => T.readTable({ byteLength: T.TABLE_MAX_BYTES + 1 }, { name: 'a.csv' })), 'IJ_IO_TOO_LARGE');
  let s = 'a,b\n'; for (let i = 0; i < 40000; i++) s += '"1,5",2\n';
  const t = T.readTable(new TextEncoder().encode(s), { name: 'q.csv' });
  assert.equal(t.size, 40000);
});

await test('the page commands refuse an oversize file without reading it', async () => {
  const src = fs.readFileSync(path.join(DIR, 'ij-cmds-io.js'), 'utf8');
  let cmds = null, called = 0;
  const IJApp = { extend(def) { cmds = def.commands || def; }, EXT_API_MEMBERS: [] };
  const sandbox = vm.createContext({ console, IJApp: { extend: (x) => { cmds = x; } }, IJTextIo: T, IJRoiCodec: C, Blob, TextEncoder, TextDecoder });
  void IJApp;
  try { vm.runInContext(src, sandbox); } catch (e) { /* the file may need more globals */ }
  const list = Array.isArray(cmds) ? cmds : (cmds && (cmds.commands || cmds.menu)) || [];
  const find = (id) => list.find((c) => c.id === id);
  const big = (size) => ({ name: 'x.csv', size, arrayBuffer() { called++; throw new Error('read'); } });
  for (const [id, size] of [['fileImportResults', T.TABLE_MAX_BYTES + 1], ['fileImportTextImage', T.MAX_READ_BYTES + 1]]) {
    const c = find(id); assert.ok(c, id);
    await assert.rejects(c.run({ pickFile: async () => [big(size)] }), (e) => e.code === 'IJ_IO_TOO_LARGE');
  }
  assert.equal(called, 0);
});

await test('readTable: many quoted commas are rejoined in linear time with the same text', () => {
  const k = 300000;
  const cell = '"' + 'a,'.repeat(k) + 'b"';
  const tb = T.readTable(new TextEncoder().encode('H\n' + cell + '\n'),{ name: 'm.csv' });
  const v = tb.columns[tb.headings[0]][0];
  assert.equal(typeof v, 'string');
  assert.equal(v, 'a,'.repeat(k) + 'b');
  const src = fs.readFileSync(path.join(DIR, 'ij-proc-io.js'), 'utf8');
  assert.ok(!/const joined = parts\.join/.test(src));
});

console.log('ok ' + n);
