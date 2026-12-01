// Helpers of the fiji lane's generators: write cases for PfFijiProbe, run it (Fiji's own jars), parse what it wrote. Local only.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const fwd = (p) => p.split(path.sep).join('/');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const P = fwd(path.join(os.tmpdir(), 'pf-fiji'));
fs.mkdirSync(P, { recursive: true });
export { P };
export function rng(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
const CT = { 24: Uint8Array, 8: Uint8Array, 16: Uint16Array, 32: Float32Array };
export function enc(arr) { return Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength).toString('base64'); }
export function dec(b64, bd) { const b = Buffer.from(b64, 'base64'); const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); return new CT[bd](ab); }
// cases: [{id, cmd, opts, w,h,d,bd, data (typed array), extra}]
export function probe(cases, tag = 'p') {
  const lines = [];
  for (const c of cases) { lines.push([c.id, c.cmd, c.opts || '', c.w, c.h, c.d, c.bd, c.extra || ''].join('\t')); lines.push(enc(c.data)); }
  fs.writeFileSync(P + '/' + tag + '.in', lines.join('\n') + '\n');
  execFileSync('bash', [fwd(path.join(HERE, 'run_fiji.sh')), 'PfFijiProbe', P + '/' + tag + '.in', P + '/' + tag + '.out'], { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28 });
  return parse(fs.readFileSync(P + '/' + tag + '.out', 'utf8'));
}
export function parse(txt) {
  const res = {}; let cur = null, last = null;
  for (const line of txt.split('\n')) {
    if (line.startsWith('CASE ')) { cur = { images: [], rt: null, txt: [], err: null }; res[line.slice(5)] = cur; }
    else if (line.startsWith('IMG ')) { const f = line.slice(4).split('\t'); cur.images.push({ title: f[0], w: +f[1], h: +f[2], d: +f[3], bd: +f[4], data: dec(f[5], +f[4]) }); }
    else if (line.startsWith('RT ')) { cur.rt = { head: line.slice(3), rows: [] }; last = cur.rt; }
    else if (line.startsWith('TXT ')) { last = { title: line.slice(4), head: null, rows: [] }; cur.txt.push(last); }
    else if (line.startsWith('  H ')) last.head = line.slice(4);
    else if (line.startsWith('  R ')) last.rows.push(line.slice(4));
    else if (line.startsWith('MSG ')) (cur.msgs ||= []).push(line.slice(4));
    else if (line.startsWith('ERR ')) cur.err = line.slice(4);
  }
  return res;
}
