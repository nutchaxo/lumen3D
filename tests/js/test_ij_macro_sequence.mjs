// Image sequences in ImageJ macros (FolderOpener, StackWriter, NextImageOpener, ListVirtualStack, FileInfoVirtualStack of ImageJ 1.54p)
// run by the whole Advanced Studio against the jar: every case of tests/fixtures/ij-macro/sequence-golden.json (recorded by
// tools/ij_fixtures/macro/FileGolden.java on tests/fixtures/ij-macro/sequence/) through the real page, the real worker
// (ij-macro-io.js) and a fake user folder (tests/js/ij_macro_golden_runner.mjs). Differences proven to be outside the files package are
// listed in EXCEPTIONS with the reason.
//
// Run: node tests/js/test_ij_macro_sequence.mjs [filter]
process.env.TZ = 'UTC';
let finished = false;
process.on('exit', (code) => { if (!finished && code === 0) { console.error('FAIL: the test stopped before its end (a promise never settled)'); process.exitCode = 1; } });
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './harness.mjs';
import { runCorpus, abortsAfterDialog, NL } from './ij_macro_golden_runner.mjs';

const GOLDEN = path.join(ROOT, 'tests', 'fixtures', 'ij-macro', 'sequence-golden.json');
const CORPUS = path.join(ROOT, 'tests', 'fixtures', 'ij-macro', 'sequence');
const golden = JSON.parse(fs.readFileSync(GOLDEN, 'utf8'));

// Differences that are not the files package's (each is a request to its owner, FINISH.md §9):
//  • getInfo("slice.label") of a stack is ImageStack.getShortSliceLabel in ImageJ (first line, a 3-letter extension cut, 60 chars);
//    the runtime returns the whole label (PA). The Studio keeps ImageJ's labels ("a3.tif"); only the printed text differs.
//  • a sequence's FileInfo names its folder and an EMPTY file name (FolderOpener: fi.fileName = ""); the engine's FileOrigin needs a
//    name (PE: checkFileOrigin), so the page's record of such an image has no folder; getInfo("image.directory") answers it.
//  • "Use virtual stack" opens the images as a whole stack (FINISH.md: virtual stacks are loaded fully within the memory budget):
//    is("Virtual Stack") answers false.
//  • a one-image TIFF keeps its slice label in the jar (Slice_Label); the core TIFF writer drops the label of a single plane (PE/core).
const shortLabel = (l) => {
  let s = l;
  const nl = s.indexOf('\n');
  if (nl > 0) s = s.substring(0, nl);
  const n = s.length;
  if (n > 4 && s.charAt(n - 4) === '.' && !/\d/.test(s.charAt(n - 1))) s = s.substring(0, n - 4);
  return s.length > 60 ? s.substring(0, 60) : s;
};
const fixLog = (log, want) => log.map((l, i) => {
  const m = /^(\d+) \[([^\]]*)\] (.*)$/.exec(l);
  if (!m) return l;
  const fixed = m[1] + ' [' + shortLabel(m[2]) + '] ' + m[3];
  return want[i] === l ? l : fixed;
});
const outsideFiles = (o) => (want, got) => {
  const wl = want.log.map((x) => x.replace(/\r\n/g, '\n'));
  const fixed = fixLog(got.log, wl).map((l) => (o && o.virtual ? l.replace(/^virtual 0$/, 'virtual 1') : l)).map((l) => (o && o.label ? l.replace(/\[\]$/, '[' + o.label + ']') : l));
  const logOk = JSON.stringify(fixed) === JSON.stringify(wl);
  return got.problems.filter((p) => !((logOk && p.startsWith('log ')) || (/^image dir of /.test(p) && /!= "\/ijm-vfs-golden\/[^"]*"$/.test(p) && /of \S+ "" !=/.test(p))));
};
const EXCEPTIONS = {
  'open/empty-and-text': abortsAfterDialog, 'open/filter-none': abortsAfterDialog,
  'open/virtual': outsideFiles({ virtual: true }), 'save/labels': outsideFiles({ label: 'one' })
};
for (const k of Object.keys(golden.cases)) if (!EXCEPTIONS[k]) EXCEPTIONS[k] = outsideFiles();

const res = await runCorpus({ golden, corpus: CORPUS, filter: process.argv[2] || '', exceptions: EXCEPTIONS });
if (res.failures.length) {
  console.error(res.failures.join(NL));
  assert.fail(res.failures.length + ' golden case(s) differ from ImageJ 1.54p');
}
console.log('test_ij_macro_sequence: ' + res.passed + ' passed, ' + res.browserOnly + ' browser-only');
finished = true;
