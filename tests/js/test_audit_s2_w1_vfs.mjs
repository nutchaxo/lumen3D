// Audit S13a-1 (one root's private-storage failure must not take the other roots down) and S13a-3 (overlay path
// resolution through indexes, equivalent to the linear scan).
// Run: node tests/js/test_audit_s2_w1_vfs.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';
import { FakeFileReaderSync, makeFakeDisk, makeFakeOpfs, makeSnapshot } from './ij_macro_fs_fakes.mjs';

process.env.TZ = 'UTC';
const SRC = path.join(ROOT, 'js/modules/studio/advanced-studio/ij-macro-vfs.js');
vm.runInThisContext(fs.readFileSync(SRC, 'utf8'), { filename: SRC });
const V = globalThis.IJMacroVFS;
globalThis.FileReaderSync = FakeFileReaderSync;

let failures = 0, passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; } catch (e) { failures++; console.error('FAIL ' + name + '\n', e); }
}
async function code(f) {
  try { await f(); } catch (e) { return e.code || e.name; }
  return 'no error';
}
const txt = (u8) => new TextDecoder().decode(u8);
const quiet = async (f) => { const o = console.error; console.error = () => {}; try { return await f(); } finally { console.error = o; } };
const snapGrant = (id, name, tree) => ({ id, name, kind: 'snapshot', target: 'overlay', mode: 'allow', folderName: name, snapshot: makeSnapshot(name, tree) });
const ID = { fsa: '0123456789abcdef', ov: 'dddddddddddddddd' };

function open(opfsRoot, roots) {
  return V.open({ roots, aliases: [], mountId: 'mount-1', opfs: opfsRoot, now: () => 1700000500000 });
}

await test('quota failure of the tmp tree leaves fsa, virtual and overlay-base reads working', async () => {
  const opfs = makeFakeOpfs({ quota: 0 });
  const disk = makeFakeDisk({ 'a.txt': 'hello' });
  const roots = [
    { id: ID.fsa, name: 'data', kind: 'fsa', target: 'inplace', mode: 'allow', folderName: 'data', handle: disk.dir() },
    snapGrant(ID.ov, 'snap', { 'b.txt': 'base' })
  ];
  const vfs = open(() => opfs.storage.getDirectory(), roots);
  await quiet(() => vfs.prepare());
  assert.equal(txt(await vfs.read('/data/a.txt')), 'hello');
  assert.equal(await code(() => vfs.write('/tmp/x.txt', new Uint8Array([1]))), 'VFS_QUOTA');
});

await test('a generic load failure of one overlay disables only that overlay writes', async () => {
  const opfs = makeFakeOpfs({});
  const real = await opfs.storage.getDirectory();
  const wrapStore = (dir) => new Proxy(dir, {
    get(t, k) {
      if (k === 'getDirectoryHandle') return async (n, o) => { if (n === 'ws') throw new Error('boom'); return t.getDirectoryHandle(n, o); };
      const v = t[k]; return typeof v === 'function' ? v.bind(t) : v;
    }
  });
  const rootProxy = new Proxy(real, {
    get(t, k) {
      if (k === 'getDirectoryHandle') return async (n, o) => { const h = await t.getDirectoryHandle(n, o); return n === 'lumen-ij-macro' || h.kind === 'directory' && n !== 'x' ? wrapStore(h) : h; };
      const v = t[k]; return typeof v === 'function' ? v.bind(t) : v;
    }
  });
  const disk = makeFakeDisk({ 'a.txt': 'hello' });
  const roots = [
    { id: ID.fsa, name: 'data', kind: 'fsa', target: 'inplace', mode: 'allow', folderName: 'data', handle: disk.dir() },
    snapGrant(ID.ov, 'snap', { 'b.txt': 'base' })
  ];
  const vfs = open(async () => rootProxy, roots);
  await quiet(() => vfs.prepare());
  assert.equal(txt(await vfs.read('/data/a.txt')), 'hello');
  assert.equal(txt(await vfs.read('/snap/b.txt')), 'base');
  assert.equal(await code(() => vfs.write('/snap/c.txt', new Uint8Array([1]))), 'VFS_IO');
});

// ---- S13a-3
// The reference is the CURRENT source with the two index lookups put back to the linear scans they replace, run in its own
// realm and driven with the same operations: every stat and listing must agree.
function loadOld() {
  let src = fs.readFileSync(SRC, 'utf8');
  const head = '  OverlayDriver.prototype.baseOf = function (p) {';
  const i = src.indexOf(head), j = src.indexOf('\n  };\n', i);
  assert.ok(i > 0 && j > i, 'baseOf found');
  const linear = head + `
    let best = null;
    for (const r of this.recs) if (r.to !== null && under(p, r.to) && (!best || r.to.length > best.to.length)) best = r;
    const q = best ? best.from + p.slice(best.to.length) : p;
    const floor = best ? best.from.length : -1;
    for (const r of this.recs) if (r !== best && under(q, r.from) && r.from.length > floor) return null;
    return q;`;
  src = src.slice(0, i) + linear + src.slice(j);
  const exactNew = '(this.toIdx.get(rel) || [])[0]';
  assert.ok(src.includes(exactNew), 'remove lookup found');
  src = src.replace(exactNew, 'this.recs.find((r) => r.to === rel)');
  assert.ok(!src.includes(exactNew));
  const ctx = vm.createContext({ console, TextDecoder, TextEncoder, Blob, FileReaderSync: FakeFileReaderSync, performance, setTimeout, clearTimeout, Date, Promise, navigator: {} });
  vm.runInContext(src, ctx, { filename: 'linear-vfs.js' });
  return ctx.IJMacroVFS;
}

await test('indexed overlay equals the linear scan over random mutation sequences', async () => {
  const Old = loadOld();
  assert.notEqual(Old, V);
  const names = ['a', 'b', 'c', 'd'];
  const files = {};
  for (const x of names) for (const y of names) { files[x + '/' + y + '/f.txt'] = x + y; files[x + '/g.txt'] = x; }
  const mk = (api) => {
    const opfs = makeFakeOpfs({});
    return api.open({ roots: [snapGrant(ID.ov, 'snap', files)], aliases: [], mountId: 'm', opfs: () => opfs.storage.getDirectory(), now: () => 1700000500000 });
  };
  const nv = mk(V), ov = mk(Old);
  await nv.prepare(); await ov.prepare();
  let seed = 4242;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; };
  const pick = () => { const d = rnd(3); const a = names[rnd(4)], b = names[rnd(4)]; return '/snap/' + (d === 0 ? a : d === 1 ? a + '/' + b : a + '/' + b + '/f.txt'); };
  const both = async (f) => { const r = []; for (const v of [nv, ov]) { try { await f(v); r.push('ok'); } catch (e) { r.push(e.code || e.name); } } assert.equal(r[0], r[1]); };
  const dump = async (v, p) => { try { return JSON.stringify(await v.list(p)); } catch (e) { return e.code; } };
  for (let i = 0; i < 400; i++) {
    const op = rnd(4);
    if (op === 0) { const p = pick(); await both((v) => v.remove(p)); }
    else if (op === 1) { const p = pick(), q = pick() + (rnd(2) ? '2' : ''); await both((v) => v.rename(p, q)); }
    else if (op === 2) { const p = pick() + '/n'; await both((v) => v.mkdir(p)); }
    else { const p = pick(); await both((v) => v.write(p, new Uint8Array([i & 255]), {})); }
    for (let j = 0; j < 4; j++) {
      const p = pick();
      assert.equal(JSON.stringify(await nv.stat(p)), JSON.stringify(await ov.stat(p)), 'stat ' + p + ' step ' + i);
      assert.equal(await dump(nv, p), await dump(ov, p), 'list ' + p + ' step ' + i);
    }
    assert.equal(await dump(nv, '/snap'), await dump(ov, '/snap'), 'root list step ' + i);
  }
});

await test('20000 removes in one overlay stay fast', async () => {
  const opfs = makeFakeOpfs({});
  const tree = {};
  for (let i = 0; i < 20000; i++) tree['f' + i + '.txt'] = 'x';
  const vfs = open(() => opfs.storage.getDirectory(), [snapGrant(ID.ov, 'snap', tree)]);
  await vfs.prepare();
  const t0 = Date.now();
  for (let i = 0; i < 20000; i++) await vfs.remove('/snap/f' + i + '.txt');
  assert.ok(Date.now() - t0 < 3000, 'removes: ' + (Date.now() - t0) + ' ms');
});

console.log(passed + ' passed, ' + failures + ' failed');
if (failures) process.exit(1);
