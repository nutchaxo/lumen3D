// Runs PfFiji3doc (the 3D Objects Counter probe) on cases and parses the answer. Local only.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { P, enc, dec } from './pf_fiji_lib.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const fwd = (p) => p.split(path.sep).join('/');
// case: {id, setOpts, opts, w,h,d,bd, data, extra}
export function probe3(cases, tag = 'p3') {
  const lines = [];
  for (const c of cases) { lines.push([c.id, c.setOpts || '', c.opts || '', c.w, c.h, c.d, c.bd, c.extra || ''].join('\t')); lines.push(enc(c.data)); }
  fs.writeFileSync(P + '/' + tag + '.in', lines.join('\n') + '\n');
  execFileSync('bash', [fwd(path.join(HERE, 'run_fiji.sh')), 'PfFiji3doc', P + '/' + tag + '.in', P + '/' + tag + '.out'], { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28 });
  return parse3(fs.readFileSync(P + '/' + tag + '.out', 'utf8'));
}
export function parse3(txt) {
  const res = {}; let cur = null, last = null;
  for (const line of txt.split('\n')) {
    if (line.startsWith('CASE ')) { cur = { images: [], rt: null, txt: [], log: null, msgs: [], err: null }; res[line.slice(5)] = cur; }
    else if (line.startsWith('IMG ')) { const f = line.slice(4).split('\t'); cur.images.push({ title: f[0], w: +f[1], h: +f[2], d: +f[3], bd: +f[4], data: dec(f[5], +f[4]) }); }
    else if (line.startsWith('RT ')) { cur.rt = { head: line.slice(3), rows: [] }; last = cur.rt; }
    else if (line.startsWith('TXT ')) { last = { title: line.slice(4), head: null, rows: [] }; cur.txt.push(last); }
    else if (line.startsWith('  H ')) last.head = line.slice(4);
    else if (line.startsWith('  R ')) last.rows.push(line.slice(4));
    else if (line.startsWith('LOG ')) cur.log = line.slice(4).replace(/\\(n|\\)/g, (m, c) => (c === 'n' ? '\n' : '\\'));
    else if (line.startsWith('MSG ')) cur.msgs.push(line.slice(4));
    else if (line.startsWith('ERR ')) cur.err = line.slice(4);
  }
  return res;
}
