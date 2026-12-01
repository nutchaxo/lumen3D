// The file corpus of ImageJ 1.54p (FILES.md §15) run by the whole Advanced Studio: every case of tests/fixtures/ij-macro/files-golden.json
// (recorded by tools/ij_fixtures/macro/FileGolden.java) runs through the real page, the real worker and a fake user folder granted as
// /ijm-vfs-golden/ (tests/js/ij_macro_golden_runner.mjs), and is compared with the jar: the Log, the error, a quiet stop, the message
// boxes, the final tree of the folder and the images left open. Pictures (8-bit / RGB PNG, GIF, BMP) are decoded by ImageJ's own
// readers (IJPicture); only a JPEG needs the browser (createImageBitmap / OffscreenCanvas): those cases are listed as "browser-only"
// with their reason (tools/ij_browser_golden_runner.mjs compares them in a headless Chromium), never as a SKIP line. Differences
// proven to be ImageJ artefacts are listed in EXCEPTIONS with the proof.
//
// Run: node tests/js/test_ij_macro_files_golden.mjs [filter]
process.env.TZ = 'UTC';
// a run that never settles empties the event loop and Node exits 0: count that as a failure
let finished = false;
process.on('exit', (code) => { if (!finished && code === 0) { console.error('FAIL: the test stopped before its end (a promise never settled)'); process.exitCode = 1; } });
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './harness.mjs';
import { runCorpus, abortsAfterDialog, norm, NL } from './ij_macro_golden_runner.mjs';

const GOLDEN = process.env.IJ_FILES_GOLDEN || path.join(ROOT, 'tests', 'fixtures', 'ij-macro', 'files-golden.json');
const CORPUS = path.join(ROOT, 'tests', 'fixtures', 'ij-macro', 'files');
if (!fs.existsSync(GOLDEN)) {
  console.log('SKIP test_ij_macro_files_golden: tests/fixtures/ij-macro/files-golden.json is absent (tools/ij_fixtures/macro/run_files.sh writes it)');
  finished = true;
  process.exit(0);
}
const golden = JSON.parse(fs.readFileSync(GOLDEN, 'utf8'));

// ---------------------------------------------------------------- proven ImageJ artefacts
// The File System Access API cannot set a file's modification time: File.copy into a folder written in place cannot keep the source's
// (Tools.copyFile does; FILES.md §4.4 FSA backend). Only that line of the Log may differ.
const copyKeepsNoMtime = (want, got) => got.problems.filter((p) => !(p.startsWith('log ') && JSON.stringify(got.log) === JSON.stringify(want.log.map(norm).map((l) => l.replace(/^mtime dst kept 1$/, 'mtime dst kept 0')))));
// FILES.md F15 (user decision): a File.open writer's text reaches its file at every tick, at File.close and at the end of the run, also
// after an error; ImageJ loses an unclosed PrintWriter's buffer (the jar's file stays empty). The Studio's file holds what was printed.
const writerFlushed = (expected) => (want, got) => got.problems.filter((p) => {
  const m = /^bytes of (\S+) \(/.exec(p);
  return !(m && expected[m[1]] !== undefined && got.text(m[1]) === expected[m[1]]);
});
// FileGolden turns CRLF into LF only in text files (TEXT_EXT); the jar on Windows ended print(f, …) lines of fresh.dat with the
// platform's "\r\n" (PrintWriter.println), while the platform a macro sees writes "\n" (FILES.md F5).
const windowsLineEnd = (want, got) => (got.text('fresh.dat') === 'fresh\n' ? got.problems.filter((p) => !/^(log \["created 6"\]|bytes of fresh\.dat)/.test(p)) : got.problems);
// The same Windows artefact in a length the macro printed: the jar's File.length counts one CR per line of a file its PrintWriter wrote.
const windowsLength = (rel, prefix) => (want, got) => {
  const text = got.text(rel);
  if (text === null) return got.problems;
  const n = text.split(NL).length - 1;
  const fixed = got.log.map((l) => (l === prefix + utf8Len(text) ? prefix + (utf8Len(text) + n) : l));
  return JSON.stringify(fixed) === JSON.stringify(want.log.map(norm)) ? got.problems.filter((p) => !p.startsWith('log ')) : got.problems;
};
const utf8Len = (t) => Buffer.byteLength(t, 'utf8');
const EXCEPTIONS = {
  'table/save-open': windowsLength('t.csv', 'saved '),
  'file/copy': copyKeepsNoMtime,
  'file/writer-error-open': writerFlushed({ 'w.txt': 'written before the error' + NL }), 'file/writer-twice': writerFlushed({ 'w1.txt': 'first' + NL }),
  'file/writer-new-other-suffix': windowsLineEnd,
  'open/missing': abortsAfterDialog, 'open/zip-other': abortsAfterDialog, 'macro/runmacro-missing': abortsAfterDialog, 'roi/open-missing': abortsAfterDialog
};

// ---------------------------------------------------------------- run
const res = await runCorpus({ golden, corpus: CORPUS, filter: process.argv[2] || '', exceptions: EXCEPTIONS });
if (res.failures.length) {
  console.error(res.failures.join(NL));
  assert.fail(res.failures.length + ' golden case(s) differ from ImageJ 1.54p');
}
console.log('test_ij_macro_files_golden: ' + res.passed + ' passed, ' + res.browserOnly + ' browser-only');
finished = true;
