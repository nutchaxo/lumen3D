// Shared support of the graphics tests of ImageJ macros (package PB of the finish phase, FINISH.md §1) — not a test (no `test_` prefix).
//
// gfxRt(opts) = the real worker of ij_macro_rt_support.mjs (rt) with ij-macro-gfx.js loaded as its PACKAGE_PRE file would be, the
// curve fitter of package fiji, and a scripted page that answers the graphics protocol of FINISH.md §3 the way ij-cmds-ov.js does:
//   overlay.get / overlay.set   page.overlays: docId → { visible, items, labels } (ids given to new items, as api.annotations does)
//   font.set                    page.fonts (the writes, in order)
//   plot.show / plot.values / plot.image   page.plots: [{ id, spec }] (the last one is the front window); plot.image adds an RGB image
//   plot.pixels / plot.close    a white picture of the asked size; the closed plot ids in page.closedPlots
//   run                         page.ran: [{ name, options, roi }] — "Measure" adds a Results row { Area, Mean } from the engine's stats
//                               of the selection the page holds; "Clear Results" empties the table; other names go to opts.run, else
//                               Unrecognized.
// The harness file (PA's) has no page model for these write ops: a copy whose applyWrite hands the ops of page.writeOps to them first is
// loaded instead (written once to the OS temp folder, its relative import made absolute).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import { ROOT } from './harness.mjs';

const DIR = path.join(ROOT, 'js', 'modules', 'studio', 'advanced-studio');
let support = null;
async function rtSupport() {
  if (support) return support;
  const src = fs.readFileSync(path.join(ROOT, 'tests', 'js', 'ij_macro_rt_support.mjs'), 'utf8');
  const head = /function applyWrite\(op, a\) \{\r?\n\s*page\.writes\.push\(\[op, a\]\);/;
  if (!head.test(src)) throw new Error('ij_macro_rt_support.mjs: applyWrite changed shape');
  const hook = "function applyWrite(op, a) { page.writes.push([op, a]); if (page.writeOps && typeof page.writeOps[op] === 'function') return page.writeOps[op](a, page);";
  const patched = src.replace(head, hook)
    .replace(/from '\.\/harness\.mjs'/g, "from '" + pathToFileURL(path.join(ROOT, 'tests', 'js', 'harness.mjs')).href + "'");
  const file = path.join(os.tmpdir(), 'lumen3d-ij-gfx-rt-' + process.pid + '.mjs');
  fs.writeFileSync(file, patched);
  try { support = await import(pathToFileURL(file).href); } finally { try { fs.unlinkSync(file); } catch (_) { /* gone */ } }
  return support;
}

export async function gfxRt(opts = {}) {
  const S = await rtSupport();
  const t = await S.rt(Object.assign({ packages: ['multi', 'geom', 'roi', 'ana', 'fiji'] }, opts));
  vm.runInContext(fs.readFileSync(path.join(DIR, 'ij-macro-gfx.js'), 'utf8'), t.W, { filename: 'ij-macro-gfx.js' });
  const page = t.page;
  page.overlays = new Map();
  page.fonts = [];
  page.plots = [];
  page.ran = [];
  let annSeq = 0, plotSeq = 0;
  const ovOf = (docId) => { if (!page.overlays.has(docId)) page.overlays.set(docId, { visible: true, items: [], labels: null }); return page.overlays.get(docId); };
  page.writeOps = {
    'overlay.set': (a) => {
      const rec = ovOf(a.docId);
      if (Array.isArray(a.items)) rec.items = JSON.parse(JSON.stringify(a.items)).map((it) => Object.assign(it, { id: it.id || 'a' + (++annSeq) }));
      if (typeof a.visible === 'boolean') rec.visible = a.visible;
      if (a.labels !== undefined) rec.labels = a.labels;
      return null;
    },
    'font.set': (a) => { page.fonts.push(a); return null; }
  };
  page.answers['overlay.get'] = (a) => { const r = ovOf(a.docId); return { visible: r.visible, items: JSON.parse(JSON.stringify(r.items)), labels: r.labels }; };
  page.answers['plot.show'] = (a) => {
    if (a.id) {
      const p = page.plots.find((x) => x.id === a.id);
      if (p) { p.spec = a.plot; page.plots.splice(page.plots.indexOf(p), 1); page.plots.push(p); return { id: a.id }; }
    }
    const id = 'plot-' + (++plotSeq);
    page.plots.push({ id, spec: a.plot });
    return { id };
  };
  page.answers['plot.values'] = (a) => {
    const p = a.id ? page.plots.find((x) => x.id === a.id) : page.plots[page.plots.length - 1];
    if (!p) return { found: false };
    const s = p.spec.series[0] || { x: [], y: [] };
    return { found: true, id: p.id, title: p.spec.title, x: s.x, y: s.y, series: p.spec.series.map((x) => ({ label: x.label, x: x.x, y: x.y })) };
  };
  page.answers['plot.image'] = async (a) => {
    const n = a.width * a.height;
    const docId = await t.open({ name: a.title, width: a.width, height: a.height, bitDepth: 8, rgb: true,
      channels: [{ data: new Uint8Array(n).fill(255) }, { data: new Uint8Array(n).fill(255) }, { data: new Uint8Array(n).fill(255) }] });
    return { docId };
  };
  // Plot.show: the plot window's pixels (white, as an empty canvas reads back) and its closing (ij-cmds-ov.js plot.pixels / plot.close)
  page.closedPlots = [];
  page.answers['plot.pixels'] = (a) => ({ width: a.width, height: a.height, rgba: new Uint8ClampedArray(a.width * a.height * 4).fill(255) });
  page.answers['plot.close'] = (a) => { page.closedPlots.push(a.id); page.plots = page.plots.filter((x) => x.id !== a.id); return { closed: true }; };
  page.answers.run = async (a) => {
    const cur = a.current !== undefined && a.current !== null ? a.current : page.current;
    page.ran.push({ name: a.name, options: a.options, roi: cur !== null ? JSON.parse(JSON.stringify(page.selections[cur] || null)) : null });
    const out = (status, text) => ({ status, text: text || '', current: cur, created: [], closed: [] });
    if (a.name === 'Clear Results') {
      page.tables.Results = { name: 'Results', size: 0, headings: [], columns: {}, labels: null, rev: (page.tables.Results.rev || 0) + 1 };
      return out('ok');
    }
    if (a.name === 'Measure') {
      const T = page.tables.Results;
      const roi = page.selections[cur] || null;
      const st = await t.ok('doc.stats', { docId: cur, roi, channel: 0, measurements: ['area', 'mean'] });
      const s = st.row || {};
      for (const h of ['Area', 'Mean']) if (T.headings.indexOf(h) < 0) { T.headings.push(h); T.columns[h] = new Array(T.size).fill(0); }
      T.columns.Area.push(s.area);
      T.columns.Mean.push(s.mean);
      T.size++; T.rev++;
      return out('ok');
    }
    if (a.name === 'Select None') { page.selections[cur] = null; return out('ok'); }
    if (opts.run) { const r = await opts.run(a, page); if (r) return r; }
    return out('unrecognized', 'Unrecognized command: "' + a.name + '"');
  };
  return t;
}

/** The goldens of the jar (tests/fixtures/ij-macro/<name>-golden.json) and the source of one case. */
export function golden(name) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ij-macro', name + '-golden.json'), 'utf8'));
}
export function caseSource(name, id) {
  return fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ij-macro', name, id + '.ijm'), 'utf8');
}
/** The Log and the error of a run, in the golden's shape. */
export function asGolden(r) {
  const e = r.result && r.result.error ? r.result.error : null;
  return { log: r.log.slice(), error: e ? { message: String(e.message), line: e.line } : (r.error ? { message: 'RPC: ' + JSON.stringify(r.error), line: 0 } : null) };
}
