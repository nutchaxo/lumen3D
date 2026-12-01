// Audit fixes of lane W3-pm: vertex lists past the argument-stack limit (Roi.getFloatBounds, point selections, Fit Spline, Scale,
// Rotate) and the overlay manifest rewrite rate of IJMacroVFS.
//
// Run: node tests/js/test_audit_s2_w3_pm.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';
import { rt, okRun } from './ij_macro_rt_support.mjs';
import { boot } from './ij_harness.mjs';
import { makeFakeOpfs, makeSnapshot, FakeFileReaderSync } from './ij_macro_fs_fakes.mjs';

let n = 0;
async function test(name, fn) { await fn(); n++; console.log('  ok  ' + name); }

const N = 300000;

await test('macro: Roi.getFloatBounds and a point selection with 300k vertices', async () => {
  const t = await rt({ packages: ['multi', 'geom', 'roi', 'ana', 'sel', 'io'] });
  const log = okRun(await t.run('setBatchMode(true); newImage("p","8-bit black",700,700,1); n=' + N + '; xs=newArray(n); ys=newArray(n);\n' +
    'for(i=0;i<n;i++){ xs[i]=5+(i%500); ys[i]=7+floor(i/500); }\n' +
    'makeSelection("polygon", xs, ys); Roi.getFloatBounds(x,y,w,h); print(x+" "+y+" "+w+" "+h);\n' +
    'makeSelection("point", xs, ys); getSelectionBounds(a,b,c,d); print(a+" "+b+" "+c+" "+d); print(getValue("Area"));'));
  assert.equal(log[0], '5 7 499 599');
  assert.equal(log[1], '5 7 500 600');
});

const ring = (m) => { const pts = []; for (let i = 0; i < m; i++) pts.push([i, 10 + (i % 2) * 3]); pts.push([m, 0], [0, 0]); return pts; };

await test('Fit Spline, centred Scale and Rotate on a 300k-vertex selection do not overflow the stack', async () => {
  const t = await boot({ channels: 3 });
  await t.open();
  const S = t.page.IJSelOps;
  const pts = ring(N);
  const traced = { type: 'polygon', traced: true, points: pts };
  assert.doesNotThrow(() => S.fitSpline(traced));
  const line = { type: 'polyline', points: pts };
  assert.doesNotThrow(() => S.scale(line, 0.5, 0.5, true, 1000000, 1000000));
  assert.doesNotThrow(() => S.rotate(line, 30, false, 1000000, 1000000));
  assert.doesNotThrow(() => S.rotate({ type: 'polygon', points: pts }, 30, false, 1000000, 1000000));
  t.close();
});

// ── IJMacroVFS manifest rate ───────────────────────────────────────────────────────────────
const VFS = path.join(ROOT, 'js/modules/studio/advanced-studio/ij-macro-vfs.js');
vm.runInThisContext(fs.readFileSync(VFS, 'utf8'), { filename: VFS });
globalThis.FileReaderSync = FakeFileReaderSync;
const V = globalThis.IJMacroVFS;
const SID = 'aaaaaaaaaaaaaaaa';
const txt = (u8) => new TextDecoder().decode(u8);

await test('the overlay manifest is rewritten at most every 2 s for file writes, at once for structure, and always on close', async () => {
  const opfs = makeFakeOpfs({});
  let clock = 1700000000000;
  const vfs = V.open({ roots: [{ id: SID, name: 'snap', kind: 'snapshot', target: 'overlay', mode: 'allow', folderName: 'snap', snapshot: makeSnapshot('snap', {}) }],
    aliases: [], mountId: 'm1', opfs: () => opfs.storage.getDirectory(), now: () => clock });
  await vfs.prepare();
  const MAN = 'lumen3d-ij-macro/ws/' + SID + '/manifest.json';
  const latest = () => {
    let best = null;
    for (const f of [MAN, MAN + '.1']) { try { const j = JSON.parse(txt(opfs.bytes(f))); if (!best || j.seq > best.seq) best = j; } catch (_) { /* slot absent */ } }
    return best;
  };
  const stamp = () => { const m = latest(); return m ? m.updatedAt : null; };
  await vfs.write('/snap/a.txt', 'A');
  await vfs.flush();
  const first = stamp();
  assert.equal(first, clock, 'the first flush writes');
  clock += 500; await vfs.write('/snap/b.txt', 'B'); await vfs.flush();
  clock += 500; await vfs.write('/snap/c.txt', 'C'); await vfs.flush();
  assert.equal(stamp(), first, 'file writes inside 2 s do not rewrite the manifest');
  clock += 1500; await vfs.flush();
  assert.equal(stamp(), clock, 'after 2 s the pending write is flushed');
  const before = stamp();
  clock += 100; await vfs.mkdir('/snap/d'); await vfs.flush();
  assert.equal(stamp(), clock, 'a structural change is written at the next flush');
  clock += 100; await vfs.write('/snap/e.txt', 'E'); await vfs.flush();
  assert.notEqual(stamp(), clock, 'a file write right after is held back');
  assert.ok(stamp() > before);
  clock += 100; await vfs.close();
  assert.equal(stamp(), clock, 'close always writes');
  const man = latest();
  assert.ok(man.files['e.txt'] && man.dirs.includes('d/'));
});

console.log(n + ' tests passed');
process.exit(0);
