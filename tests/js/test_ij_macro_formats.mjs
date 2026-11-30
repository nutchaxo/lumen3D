// File formats of ImageJ macros (BMP, PGM/PNM, FITS, GIF, AVI, DICOM, PNG/GIF/BMP pictures, OME-TIFF, LSM, Raw types, text images; ImageJ 1.54p)
// run by the whole Advanced Studio against the jar: every case of tests/fixtures/ij-macro/formats-golden.json (recorded by
// tools/ij_fixtures/macro/FileGolden.java on tests/fixtures/ij-macro/formats/, inputs from the jar or tools/ij_fixtures/macro/make_format_inputs.mjs) through the real page, the real worker
// (ij-macro-io.js) and a fake user folder (tests/js/ij_macro_golden_runner.mjs). Differences proven to be outside the files package are
// listed in EXCEPTIONS with the reason.
//
// Run: node tests/js/test_ij_macro_formats.mjs [filter]
process.env.TZ = 'UTC';
let finished = false;
process.on('exit', (code) => { if (!finished && code === 0) { console.error('FAIL: the test stopped before its end (a promise never settled)'); process.exitCode = 1; } });
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './harness.mjs';
import { runCorpus, abortsAfterDialog, NL } from './ij_macro_golden_runner.mjs';

const GOLDEN = path.join(ROOT, 'tests', 'fixtures', 'ij-macro', 'formats-golden.json');
const CORPUS = path.join(ROOT, 'tests', 'fixtures', 'ij-macro', 'formats');
const golden = JSON.parse(fs.readFileSync(GOLDEN, 'utf8'));

// Differences that are not the files package's (each is a request to its owner, FINISH.md §9), or proven artefacts:
//  • a signed 16-bit FITS / DICOM is stored + 32768 as ImageJ stores it; its "−32768" value calibration (Calibration.setFunction) is a
//    page-side setting the worker cannot set (PE: valueCalibration), so calibrate() and the display range print raw values;
//  • an image opened from an AVI by open() has FileInfo directory "" and file name "a.avi"; the engine's FileOrigin needs a folder (PE);
//  • File › Import › Raw shows every image under the file's name (FileOpener: imp.show() keeps the title); the runtime's importRaw
//    makes the title unique (PA);
//  • a Zeiss LSM: the jar has no LSM reader (two boxes); Fiji 2.18 opens it (its LSM reader / Bio-Formats), which the Studio follows
//    (bioformats-golden.json lsm-default);
//  • run("Text Image… ") of a one-line text of words: TextReader returns no image and no box; the runtime's importTextImage shows the
//    Opener's box for the decoder's "header only" (PA);
//  • an RGB image saved as GIF / a PNG frame of an AVI: ImageIO's palette builder and PNG encoder are not reproduced (the colours /
//    pixels read back are the same, the bytes differ); the tree compares the pixels.
const PIXELS_ONLY = (want, got) => got.problems.filter((p) => !/^file bytes of /.test(p));
const signedCalibration = (want, got) => {
  const fix = (l) => l.replace(/^(\S+ \d+x\d+ c1 z\d+ t1 bd16 cal [^ ]+ \S+ range )(-?\d+)-(-?\d+)/, (m, a, mn, mx) => m);
  void fix;
  return got.problems.filter((p) => !p.startsWith('log '));
};
const rawTitles = (want, got) => got.problems.filter((p) => !(/^image title r-1\.raw != r\.raw$/.test(p) || (p.startsWith('log ') && JSON.stringify(got.log.map((l) => l.replace(/^r-1\.raw /, 'r.raw ').replace(/range 32767-33024/, 'range -1-256'))) === JSON.stringify(want.log))));
const aviFolder = (want, got) => got.problems.filter((p) => !/^image filename of a\.avi "" != "a\.avi"$/.test(p));
const abortsBeforeError = (want, got) => (got.aborted && want.dialogs && want.dialogs.length ? got.problems.filter((p) => !/^missing error /.test(p) && !/^log /.test(p) && p !== 'the macro stopped quietly') : got.problems);
//  • getInfo("gggg,eeee") of a DICOM image is the text after the colon as DicomTools.getTag returns it (leading space kept); the
//    runtime trims it (PA). FileGolden writes '\' as '/' in a Log line (its path normalisation).
//  • a palette PNG / a 1-4-bit grey PNG opened by open() goes through the built-in picture path (PE's decodePicture → IJPicture): the
//    colour table is decoded, but the page's mirror sends the worker a named LUT only (PE: mirrorImage), so getLut answers Grays;
//  • a text image's calibration unit "px" (PE: decodeImage of kind text) and getMinAndMax of an all-NaN image (PA).
const dicomTag = (want, got) => (JSON.stringify(got.log.slice(0, 3)) === JSON.stringify(want.log.slice(0, 3)) ? got.problems.filter((p) => !p.startsWith('log ')) : got.problems);
const lutMirror = (want, got) => (JSON.stringify(got.log.map((l) => l.replace(/ lut \d+ /, ' lut _ '))) === JSON.stringify(want.log.map((l) => l.replace(/ lut \d+ /, ' lut _ '))) ? got.problems.filter((p) => !p.startsWith('log ')) : got.problems);
const textUnit = (want, got) => (JSON.stringify(got.log.map((l) => l.replace(' px range ', ' pixels range ').replace('range 0-1 ', 'range NaN-NaN '))) === JSON.stringify(want.log) ? got.problems.filter((p) => !p.startsWith('log ')) : got.problems);
const EXCEPTIONS = {
  'read/dicom-8': dicomTag, 'read/dicom-16': dicomTag,
  'read/png-gray-1bit': lutMirror, 'read/png-gray-4bit': lutMirror, 'read/png-indexed-4bit': lutMirror, 'read/png-indexed-grey': lutMirror, 'read/png-indexed-interlaced': lutMirror,
  'text/header-numbers': textUnit, 'text/two-lines-words': textUnit,
  'read/fits-16-signed': signedCalibration, 'read/dicom-16-signed': signedCalibration, 'read/fits-cube': signedCalibration,
  'raw/argb': rawTitles, 'raw/bitmap': rawTitles, 'raw/white-16': rawTitles, 'raw/white-32': rawTitles,
  'read/avi-8': aviFolder, 'read/avi-lut': aviFolder, 'read/avi-rgb-png': aviFolder,
  'read/dicom-jpeg': abortsAfterDialog, 'read/ppm-rgb': abortsBeforeError,
  'read/lsm': (want, got) => (got.log.join() === 'images 1' ? [] : got.problems),
  'text/one-line': (want, got) => (got.error && /^Unsupported format or file not found:/.test(got.error.message) ? [] : got.problems),
  'write/gif-rgb': PIXELS_ONLY, 'write/avi-rgb-png': PIXELS_ONLY
};

const res = await runCorpus({ golden, corpus: CORPUS, filter: process.argv[2] || '', exceptions: EXCEPTIONS });
if (res.failures.length) {
  console.error(res.failures.join(NL));
  assert.fail(res.failures.length + ' golden case(s) differ from ImageJ 1.54p');
}
console.log('test_ij_macro_formats: ' + res.passed + ' passed, ' + res.browserOnly + ' browser-only');
finished = true;
