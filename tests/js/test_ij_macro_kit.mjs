// Phase 0 of the finish phase of ImageJ macros (DOCS/studio-advanced/macros/FINISH.md §2): the worker extension kit of ij-proc-macro.js
// (self.IJMacroExtensions → install(KIT) once, after the built-ins), its closed hook points (each one keeps today's behaviour when nothing is
// registered), KIT.fileOp (FILE_OPS names only, never an implemented one), the refusal of a FILE_OPS name without an implementation, the
// Orthogonal Views members reaching the page, and the page registry IJMacroHostExt of ij-cmds-macro.js (built-in tables first, closed lists only).
import assert from 'node:assert/strict';
import { rt, okRun, TEXTS } from './ij_macro_rt_support.mjs';
import { loadMacroPage, standInProto, until, tr } from './ij_macro_page_fakes.mjs';

const MORE = Object.assign({}, TEXTS, { 'err.macReasonNotYet': 'this command is not in the Studio yet.' });
const errText = (r) => (r.result && r.result.error ? String(r.result.error.message) : r.error ? JSON.stringify(r.error) : '');

// ── without any extension: every hook point keeps today's behaviour ──
{
  const t = await rt();
  assert.ok(Array.isArray(t.W.IJMacroExtensions), 'ij-proc-macro.js owns self.IJMacroExtensions even when no PACKAGE_PRE file made it');
  let r = await t.run('newImage("a", "8-bit black", 4, 4, 1); saveAs("Gif", "/tmp/a.gif");', { texts: MORE });
  assert.match(errText(r), /gif files cannot be written in the browser/, 'save.format: refused as before');
  r = await t.run('File.openSequence("/tmp/x/");', { texts: MORE });
  assert.match(errText(r), /File\.openSequence is not available to macros: image sequences/, 'open.sequence: refused as before');
  r = await t.run('newImage("h", "8-bit label", 4, 4, 2, 1, 1);', { texts: MORE });
  assert.match(errText(r), /newImage\("8-bit label/, 'newImage.label: refused as before');
  // Orthogonal Views: the members ask the page (`ortho.views`); the views themselves are tested in test_ij_pf_ortho_page.mjs
  const ov = { running: false, loc: [0, 0, 0], calls: [] };
  t.page.answers['ortho.views'] = (x) => {
    ov.calls.push(x.action);
    if (x.action === 'set') ov.loc = [x.x, x.y, x.z];
    if (x.action === 'stop') ov.running = false;
    return { running: ov.running, ids: ov.running ? [1, 2, 3] : [0, 0, 0], loc: ov.running ? ov.loc : [0, 0, 0] };
  };
  t.page.answers.run = (a) => { if (a.name === 'Orthogonal Views') { ov.running = true; return { status: 'ok', current: a.current, created: [], closed: [] }; } return { status: 'unrecognized', text: 'Unrecognized command', current: a.current, created: [], closed: [] }; };
  r = await t.run('newImage("s", "8-bit black", 4, 4, 3); Stack.startOrthoViews(); Stack.getOrthoViewsIDs(a, b, c); Stack.setOrthoViews(1, 2, 3); Stack.getOrthoViews(x, y, z); print(a + " " + b + " " + c + " " + x + " " + y + " " + z + " " + Stack.getOrthoViewsID());', { texts: MORE });
  okRun(r, 'ortho members');
  assert.deepEqual(r.log, ['1 2 3 1 2 3 1']);
  okRun(await t.run('Stack.stopOrthoViews(); Stack.getOrthoViews(x, y, z); print(x + " " + Stack.getOrthoViewsID());', { texts: MORE }), 'stopOrthoViews');
  t.close();
}

// ── one extension: installed once with the frozen kit, its hooks and file ops reached ──
{
  const t = await rt();
  const seen = { installs: 0, kit: null, saves: [], ends: [], seq: [], labels: [] };
  t.W.IJMacroExtensions.push({ id: 'broken', install() { throw new Error('extension bug'); } });
  t.W.IJMacroExtensions.push({
    id: 'probe',
    install(KIT) {
      seen.installs++;
      seen.kit = KIT;
      assert.throws(() => KIT.fileOp('notAnOp', () => null), /not in FILE_OPS/);
      assert.throws(() => KIT.fileOp('open', () => null), /already implemented/);
      assert.throws(() => KIT.hook('no.such.hook', () => undefined), /hook/);
      KIT.fileOp('saveGif', async (f, M, req) => { seen.saves.push({ op: req.op, pathText: req.pathText, name: req.name }); return null; });
      KIT.hook('save.format', (x) => (x.format === 'gif' ? x.run('saveGif', x.path) : undefined));
      KIT.hook('open.sequence', (x) => { seen.seq.push({ source: x.source, path: x.path, options: x.options }); return null; });
      KIT.hook('newImage.label', (x) => { seen.labels.push([x.nC, x.nZ, x.nT]); return true; });
      KIT.hook('run.end', (x) => { seen.ends.push(x.aborted); });
    }
  });
  const quiet = console.error;
  const logged = [];
  console.error = (...a) => logged.push(a.map(String).join(' '));
  let r;
  try { r = await t.run('newImage("a", "8-bit black", 4, 4, 1); saveAs("Gif", "/tmp/a.gif"); print("done");', { texts: MORE }); } finally { console.error = quiet; }
  okRun(r, 'saveAs gif through the hook');
  assert.ok(logged.some((l) => l.includes('macro extension') && l.includes('broken')), 'a throwing extension is logged and skipped');
  assert.equal(seen.installs, 1);
  assert.deepEqual(seen.saves, [{ op: 'saveGif', pathText: '/tmp/a.gif', name: 'Gif' }]);
  assert.ok(Object.isFrozen(seen.kit) && seen.kit.version === 1, 'KIT is frozen, version 1');
  for (const k of ['defSync', 'defAsync', 'defNamespace', 'defRefused', 'readArgs', 'readArgs$s', 'memberName', 'arrayVariable', 'runOf', 'consts', 'img', 'curImage',
    'stackDims', 'selectionOf', 'setSelectionOf', 'adopt', 'showOpened', 'decodeFile', 'uniqueTitle', 'originOf', 'needImage', 'metadataGet', 'settingOf', 'tableFor',
    'showTable', 'colorName', 'colorOf', 'rpc', 'write', 'tr', 'macroError', 'ijError', 'errorBox', 'fsFail', 'javaIoText', 'vfs', 'openerBase', 'norm', 'resolveIn',
    'statOf', 'readAll', 'attempt', 'pick', 'openPathFor', 'savePathFor', 'writeTo', 'runFileOp', 'd2i', 'fileOp', 'hook']) assert.equal(typeof seen.kit[k], 'function', 'KIT.' + k);
  assert.equal(seen.kit.HOME, '/home/');
  okRun(await t.run('File.openSequence("/tmp/x/", "filter=tif"); print("seq");', { texts: MORE }), 'File.openSequence through the hook');
  assert.deepEqual(seen.seq, [{ source: 'File.openSequence', path: '/tmp/x/', options: 'filter=tif' }]);
  okRun(await t.run('newImage("h", "8-bit label", 4, 4, 2, 3, 1); print(nSlices);', { texts: MORE }), 'newImage label through the hook');
  assert.deepEqual(seen.labels, [[2, 3, 1]]);
  assert.equal(seen.installs, 1, 'installed once for the whole worker');
  assert.deepEqual(seen.ends, [false, false, false], 'run.end once per run');
  // a FILE_OPS name nobody implements: refused by its command name
  const M = { tr: (k, p) => tr(k, p) };
  await assert.rejects(seen.kit.runFileOp(null, M, { op: 'saveBmp', name: 'BMP...' }, {}),
    (e) => e.macroText === tr('err.macRefused', { command: 'BMP...', reason: tr('err.macReasonNotYet') }));
  t.close();
}

// ── the page registry IJMacroHostExt: built-ins first, closed lists only, first registration wins ──
{
  const proto = standInProto();
  proto.RPC_METHODS['overlay.get'] = { interactive: false };
  proto.WRITE_OPS = proto.WRITE_OPS.concat(['overlay.set']);
  const t = loadMacroPage({ proto });
  const ext = t.ctx.IJMacroHostExt;
  assert.ok(Array.isArray(ext), 'ij-cmds-macro.js owns self.IJMacroHostExt');
  const calls = [];
  ext.push({ id: 'a', rpc: { 'overlay.get': async (api, x, host) => { calls.push(['get', x.docId, typeof host.dialogSpec]); return { visible: true, items: [] }; }, flush: () => ({ hijacked: true }), 'not.listed': () => ({}) },
    write: { 'overlay.set': (api, x) => { calls.push(['set', x.docId, x.items.length]); } } });
  ext.push({ id: 'b', rpc: { 'overlay.get': () => ({ second: true }) } });
  const P = t.page._internals;
  assert.equal(P.extHandler('rpc', 'not.listed'), null, 'a name outside IJMacroProto.RPC_METHODS is never answered by an extension');
  t.page.run('macro', { name: 'M' });
  await until(() => t.lane, 'run');
  let r = await t.rpc('overlay.get', { docId: 1 });
  assert.equal(r.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(r.result)), { visible: true, items: [] }, 'the first registration wins');
  r = await t.rpc('flush', {}, [['overlay.set', { docId: 1, items: [{ kind: 'rect' }] }]]);
  assert.deepEqual(JSON.parse(JSON.stringify(r.result)), {}, 'a built-in method is never replaced');
  assert.deepEqual(calls, [['get', 1, 'function'], ['set', 1, 1]]);
  r = await t.rpc('not.listed', {});
  assert.equal(r.ok, false);
  assert.equal(r.error.text, tr('err.macNotInBrowser', { name: 'not.listed' }));
  t.finish();
}

console.log('test_ij_macro_kit: ok');
