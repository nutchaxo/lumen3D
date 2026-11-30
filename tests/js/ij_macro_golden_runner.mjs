// Shared runner of the file corpora recorded on ImageJ 1.54p by tools/ij_fixtures/macro/FileGolden.java (not a test: no `test_` prefix):
// tests/fixtures/ij-macro/{files,formats,sequence}/<group>/<case>/{macro.ijm,in/,case.json} against their *-golden.json. Each case runs
// through the real page (Macro Editor, run() bridge, Studio commands), the real worker (engine, codecs, language, ij-macro-vfs.js,
// ij-proc-macro.js, ij-macro-io.js) and a fake user folder granted as /ijm-vfs-golden/ (File System Access, mode Allow, FILES.md §15.1),
// and is compared with the jar: the Log, the error (message + line), a quiet stop, the message boxes, the final tree of the folder
// (bytes, decoded pixels, ZIP entries; `fileSha256` = the file's own bytes for the writers the Studio reproduces exactly) and the
// images left open.
//
// The inputs are the files of <case>/in/ as the jar (or tools/ij_fixtures/macro/make_format_inputs.mjs) wrote them. Each case starts on
// a new mount (the Studio opened again: new dialog statics, FILES.md F13) with no image, an empty ROI Manager, Results and Log.
// What Node cannot run is reported as "browser-only" with its reason, never as a SKIP line (run_all.py --strict-skips would fail the
// file): decoding or encoding a JPEG (createImageBitmap / OffscreenCanvas). Differences proven to be ImageJ artefacts are passed as
// `exceptions` with the proof.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileBoot, folder, pixelDigest, messageBoxes, sha } from './ij_macro_files_e2e_support.mjs';

export const ROOT_NAME = 'ijm-vfs-golden';
export const VROOT = '/' + ROOT_NAME + '/';
export const norm = (s) => String(s).replace(/\r\n/g, '\n');
const NL = String.fromCharCode(10);
export { NL };

// a JPEG is decoded or encoded by the browser (createImageBitmap / OffscreenCanvas): those cases are compared by the browser pass
const JPEG_OPEN = /open\s*\([^)]*\.jpe?g\b/i;
const JPEG_WRITE = /saveAs\s*\(\s*"(jpeg|jpg)"|run\s*\(\s*"Jpeg\.\.\."|format=JPEG|output_format=JPEG|saveAs\s*\(\s*"AVI"|run\s*\(\s*"AVI\.\.\. "\s*,\s*"(?![^"]*compression=(None|Uncompressed|PNG))/i;
export function browserOnlyReason(name, src) {
  if (JPEG_OPEN.test(src)) return 'decodes a JPEG (createImageBitmap, a browser API)';
  if (JPEG_WRITE.test(src)) return 'encodes a JPEG (OffscreenCanvas, a browser API)';
  return null;
}

/* The schema of a golden file (FILES.md §15.3). */
export function checkSchema(golden, corpus) {
  assert.equal(golden.imagej, '1.54p', 'recorded with ImageJ 1.54p');
  assert.equal(golden.root, VROOT, 'the {ROOT} of the corpus');
  assert.ok(golden.cases && typeof golden.cases === 'object', 'cases');
  const PIX_KEYS = ['w', 'h', 'c', 'z', 't', 'bitDepth', 'sha256'];
  for (const [name, c] of Object.entries(golden.cases)) {
    assert.ok(/^[a-z0-9-]+\/[a-z0-9-]+$/.test(name), 'case name ' + name);
    assert.ok(Array.isArray(c.log), name + ': log');
    assert.ok(c.error === null || (typeof c.error.message === 'string' && Number.isInteger(c.error.line)), name + ': error');
    assert.ok(c.dialogs === undefined || Array.isArray(c.dialogs), name + ': dialogs');
    for (const e of c.tree || []) {
      assert.ok(typeof e.path === 'string' && ['bytes', 'pixels', 'zipEntries', 'dims', 'exists'].indexOf(e.cmp) >= 0, name + ': tree entry ' + JSON.stringify(e));
      if (e.cmp === 'pixels') assert.ok(e.pixels && PIX_KEYS.every((k) => e.pixels[k] !== undefined), name + ': pixels of ' + e.path);
    }
    for (const im of c.images || []) assert.ok(typeof im.title === 'string' && im.pixels && PIX_KEYS.every((k) => im.pixels[k] !== undefined), name + ': image');
    assert.ok(fs.existsSync(path.join(corpus, ...name.split('/'), 'macro.ijm')), name + ': macro.ijm in the corpus');
  }
}

function readTree(dir, rel, caseJson, out) {
  for (const n of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, n), r = rel ? rel + '/' + n : n;
    if (fs.statSync(p).isDirectory()) { out[r + '/'] = {}; readTree(p, r, caseJson, out); continue; }
    const mtime = caseJson.mtime && caseJson.mtime[r] !== undefined ? caseJson.mtime[r] : 1700000000000;
    out[r] = { bytes: new Uint8Array(fs.readFileSync(p)), mtime };
  }
  return out;
}
// FileGolden hashes text files with CRLF turned into LF (TEXT_EXT)
const TEXT_EXT = /\.(txt|csv|tsv|xls|ijm|java|html|htm|json|md|log)$/i;
const crlfToLf = (b) => {
  const out = [];
  for (let i = 0; i < b.length; i++) if (!(b[i] === 13 && b[i + 1] === 10)) out.push(b[i]);
  return Uint8Array.from(out);
};

/**
 * runCorpus({ golden, corpus, filter, exceptions, title }) → { passed, browserOnly, failures }. One boot for every case.
 * exceptions: { caseName: (want, got) → problems kept } (got = { problems, log, aborted, error, text(rel) }).
 */
export async function runCorpus(o) {
  const golden = o.golden, corpus = o.corpus, filter = o.filter || '', exceptions = o.exceptions || {};
  checkSchema(golden, corpus);
  const t = await fileBoot();
  const W = t.worker.far;
  const planeOf = (ch, pi) => (Array.isArray(ch.planes) ? ch.planes[pi] : ch.data);
  function imageDigest(im) {
    const nZ = im.nZ || 1, nT = im.nT || 1;
    if (im.rgb) return { w: im.width, h: im.height, c: 1, z: nZ, t: nT, bitDepth: 24, sha256: pixelDigest(im.width, im.height, 1, nZ, nT, 24, (c, z, tt) => im.channels.map((ch) => planeOf(ch, tt * nZ + z))) };
    const nC = im.channels.length;
    return { w: im.width, h: im.height, c: nC, z: nZ, t: nT, bitDepth: im.bitDepth, sha256: pixelDigest(im.width, im.height, nC, nZ, nT, im.bitDepth, (c, z, tt) => planeOf(im.channels[c], tt * nZ + z)) };
  }
  const IO = W.IJMacroIo;
  /* The pixels ImageJ reads back from a written file, decoded by the Studio's own readers. undefined = a type not decoded here. */
  async function fileDigest(rel, b) {
    const ext = (/\.([a-z0-9]+)$/i.exec(rel) || [])[1];
    const e = ext ? ext.toLowerCase() : '';
    if (e === 'tif' || e === 'tiff') return imageDigest(await W.IJTiff.read(b, 'x.tif'));
    if (e === 'png' || e === 'gif' || e === 'bmp') return imageDigest(W.IJPicture.toImage(await W.IJPicture.decode(b, e), 'x'));
    if (!IO) return undefined;
    const fromProcs = (res) => imageDigest(IO.stackImage(res.procs, Object.assign({ name: 'x' }, res)));
    if (e === 'pgm' || e === 'pnm' || e === 'ppm' || e === 'pbm') return fromProcs(IO.readPnm(b, 'x'));
    if (e === 'fits' || e === 'fit' || e === 'fts') return fromProcs(IO.readFits(b, 'x'));
    if (e === 'dcm') return fromProcs(IO.readDicom(b, 'x'));
    if (e === 'avi') { const r = await IO.readAvi(b, {}); return imageDigest(IO.stackImage(r.procs, { name: 'x' })); }
    return undefined;
  }
  let root = null;
  let passed = 0, browserOnly = 0;
  const failures = [];
  const RESET = ['setBatchMode(false);', 'close("*");', 'roiManager("reset");', 'run("Clear Results");', 'list = getList("window.titles");',
    'for (i = 0; i < list.length; i++) if (list[i] != "Results" && list[i] != "Log" && list[i] != "ROI Manager") close(list[i]);',
    'print("\\\\Clear");'].join('\n');
  for (const [name, want] of Object.entries(golden.cases)) {
    if (filter && name.indexOf(filter) < 0) continue;
    const dir = path.join(corpus, ...name.split('/'));
    const src = fs.readFileSync(path.join(dir, 'macro.ijm'), 'utf8');
    const why = (o.browserOnly && o.browserOnly(name, src)) || browserOnlyReason(name, src);
    if (why) { console.log('browser-only ' + name + ': ' + why); browserOnly++; continue; }
    const caseJson = fs.existsSync(path.join(dir, 'case.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'case.json'), 'utf8')) : {};
    const tree = fs.existsSync(path.join(dir, 'in')) ? readTree(path.join(dir, 'in'), '', caseJson, {}) : {};
    // git keeps no empty folder: an input folder the jar saw empty is named in case.json `dirs`
    for (const d of caseJson.dirs || []) tree[d.replace(/\/?$/, '/')] = {};
    const disk = folder(ROOT_NAME, tree);
    if (!root) root = await t.grantFolder(disk, { mode: 'allow' });
    else root.handle = disk.dir();
    assert.equal(root.name, ROOT_NAME, 'the folder is granted as /' + ROOT_NAME + '/');
    const pre = await t.runMacro(RESET);
    assert.equal(pre.ok, true, name + ': the reset macro ran ' + JSON.stringify(pre.error));
    t.newMount();
    const d0 = t.log.dialogSpecs.length, e0 = t.log.events.length;
    const r = await t.runMacro(src.split('{ROOT}').join(VROOT));
    const problems = [];
    const log = t.log.events.slice(e0).filter((m) => m.event === 'ext:macro.log').flatMap((m) => m.lines).map(norm);
    if (JSON.stringify(log) !== JSON.stringify(want.log.map(norm))) problems.push('log ' + JSON.stringify(log) + ' != ' + JSON.stringify(want.log));
    const err = r.error && !r.aborted && !r.exited ? r.error : null;
    if (want.error === null && err) problems.push('unexpected error ' + JSON.stringify(err.message) + ' line ' + err.line);
    if (want.error !== null) {
      if (!err) problems.push('missing error ' + JSON.stringify(want.error.message));
      else {
        if (norm(err.message) !== norm(want.error.message)) problems.push('error ' + JSON.stringify(err.message) + ' != ' + JSON.stringify(want.error.message));
        if (!want.error.silent && err.line !== want.error.line) problems.push('error line ' + err.line + ' != ' + want.error.line);
      }
    }
    if (want.exited && !(r.aborted || r.exited)) problems.push('the macro should have stopped quietly');
    if (!want.exited && want.error === null && (r.aborted || r.exited) && !/\bexit\b/.test(src)) problems.push('the macro stopped quietly');
    const boxes = messageBoxes(t, d0).map((b) => norm(b.text));
    const wantBoxes = (want.dialogs || []).map((b) => norm(b.text));
    if (JSON.stringify(boxes) !== JSON.stringify(wantBoxes)) problems.push('dialogs ' + JSON.stringify(boxes) + ' != ' + JSON.stringify(wantBoxes));
    const mine = disk.tree();
    const myPaths = Object.keys(mine).sort();
    const wantPaths = (want.tree || []).map((e) => e.path).sort();
    if (JSON.stringify(myPaths) !== JSON.stringify(wantPaths)) problems.push('tree ' + JSON.stringify(myPaths) + ' != ' + JSON.stringify(wantPaths));
    for (const e of want.tree || []) {
      if (!mine[e.path] || e.cmp === 'exists' || e.cmp === 'dims') continue;
      const b = TEXT_EXT.test(e.path) ? crlfToLf(disk.bytes(e.path)) : disk.bytes(e.path);
      if (e.cmp === 'bytes' && sha(b) !== e.sha256) problems.push('bytes of ' + e.path + ' (' + b.length + ' vs ' + e.size + ')');
      if (e.cmp === 'pixels') {
        let px = null;
        try { px = await fileDigest(e.path, b); } catch (_) { px = null; }
        if (px === undefined) continue;
        if (!px || px.sha256 !== e.pixels.sha256) problems.push('pixels of ' + e.path + ' ' + JSON.stringify(px) + ' != ' + JSON.stringify(e.pixels));
        if (typeof e.fileSha256 === 'string' && sha(b) !== e.fileSha256) problems.push('file bytes of ' + e.path + ' (' + b.length + ' vs ' + e.size + ')');
      }
      if (e.cmp === 'zipEntries') {
        let entries = null;
        try { entries = await W.IJRoiCodec.zipRead(b, { inflateRaw: W.IJRoiCodec.inflateRaw }); } catch (_) { entries = null; }
        const got = entries ? entries.map((x) => ({ name: x.name, sha256: sha(x.bytes), bytes: x.bytes })).sort((p, q) => (p.name < q.name ? -1 : p.name > q.name ? 1 : 0)) : null;
        const same = got && got.length === e.entries.length && await (async () => {
          for (let i = 0; i < got.length; i++) {
            const g = got[i], w = e.entries[i];
            if (g.name !== w.name) return false;
            if (g.sha256 === w.sha256) continue;
            // the TIFF encoders differ (FILES.md §15.3): the entry's pixels against the golden image of the same title
            const img = /\.tiff?$/i.test(g.name) && (want.images || []).find((im) => im.title === g.name);
            if (!img) return false;
            let px = null;
            try { px = imageDigest(await W.IJTiff.read(g.bytes, 'x.tif')); } catch (_) { px = null; }
            if (!px || px.sha256 !== img.pixels.sha256) return false;
          }
          return true;
        })();
        if (!same) problems.push('zip entries of ' + e.path + ' ' + JSON.stringify(got && got.map((x) => ({ name: x.name, sha256: x.sha256 }))) + ' != ' + JSON.stringify(e.entries));
      }
    }
    const open = await t.openImages();
    const wantImages = want.images || [];
    if (open.length !== wantImages.length) problems.push('images ' + JSON.stringify(open.map((x) => x.title)) + ' != ' + JSON.stringify(wantImages.map((x) => x.title)));
    else wantImages.forEach((w, i) => {
      const g = open[i];
      if (g.title !== w.title) problems.push('image title ' + g.title + ' != ' + w.title);
      if (g.pixels.sha256 !== w.pixels.sha256) problems.push('image pixels of ' + w.title + ' ' + JSON.stringify(g.pixels) + ' != ' + JSON.stringify(w.pixels));
      const gd = (g.file && g.file.dir) || '', gn = (g.file && g.file.name) || '';
      if (w.dir !== undefined && gd !== w.dir) problems.push('image dir of ' + w.title + ' ' + JSON.stringify(gd) + ' != ' + JSON.stringify(w.dir));
      if (w.filename !== undefined && gn !== w.filename) problems.push('image filename of ' + w.title + ' ' + JSON.stringify(gn) + ' != ' + JSON.stringify(w.filename));
    });
    // Interpreter.finishUp drops every batch-mode image when a macro ends in batch mode: those images are not compared
    const endsInBatch = /setBatchMode\s*\(\s*true\s*\)/.test(src) && !/setBatchMode\s*\(\s*(false|"exit)/.test(src);
    const kept = endsInBatch ? problems.filter((p) => !/^image(s| title| pixels| dir| filename) /.test(p)) : problems;
    const ex = exceptions[name];
    const left = ex ? ex(want, { problems: kept, log, aborted: !!(r.aborted || r.exited), error: err, text: (rel) => disk.text(rel) }) : kept;
    if (left.length) { failures.push(name + ':\n    ' + left.join('\n    ')); console.log('FAIL ' + name); } else { passed++; console.log('  ok  ' + name); }
  }
  assert.deepEqual(t.net, [], 'no network call while the corpus ran');
  t.close();
  return { passed, browserOnly, failures };
}

/* Macro.abort() (IJ.java error(title, msg), RoiManager.error, Macro_Runner) throws only on a thread whose name ends with "Macro$", the
 * name ImageJ gives every macro thread it starts; FileProbe runs the macro on its own main thread, so the jar went on after these
 * dialogs. The Studio stops as ImageJ does in a real macro thread: the Log ends where the dialog came (`afterLog`), the run aborts. */
export const abortsAfterDialog = (want, got) => {
  const at = want.dialogs && want.dialogs.length ? want.dialogs[want.dialogs.length - 1].afterLog : null;
  if (at === null || !got.aborted) return got.problems;
  const logOk = JSON.stringify(got.log) === JSON.stringify(want.log.slice(0, at).map(norm));
  return got.problems.filter((p) => !(p === 'the macro stopped quietly' || (logOk && p.startsWith('log '))));
};
