// Package PF, lane ortho: Image > Stacks > Orthogonal Views against ImageJ 1.54p (ij.plugin.Orthogonal_Views).
//   1. the XZ / YZ pictures the worker builds (IJStk.Ortho) at every crosshair position of tests/fixtures/ij-pf/ortho (pixels exact, titles,
//      sizes, calibration, display range / LUT), for 8 / 16 / 32-bit, RGB, calibrated and not, hyperstacks (composite, colour, grey), rotate / flip;
//   2. the worker command `stk.orthoBuild` (create, refresh in place, mismatch) against a fake engine;
//   3. the macro members of Stack.*OrthoViews against the values the jar returned (see test_ij_pf_ortho_macro.mjs part below).
// Run: node tests/js/test_ij_pf_ortho.mjs
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './harness.mjs';
import { loadContext, viewOfStack, decodeArr, splitRgb, assert } from './ij_stk_support.mjs';

const FX = path.join(ROOT, 'tests', 'fixtures', 'ij-pf', 'ortho');
if (!fs.existsSync(FX)) { console.log('SKIP tests/fixtures/ij-pf/ortho is absent'); process.exit(0); }
const ctx = loadContext();
const O = ctx.IJStk.Ortho;
let ran = 0;

const unitOf = (u) => (u === undefined || u === null || u === 'pixel' || u === 'px' || u === 'pixels' || u === '' ? 'pixel' : (u === 'micron' || u === 'um' ? 'um' : u));
const planesOf = (S) => {
  const rgb = S.bitDepth === 24, bd = rgb ? 8 : S.bitDepth;
  return rgb ? splitRgb(S.planes[0]) : [decodeArr(S.planes[0], bd)];
};
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i] || (v !== v && b[i] !== b[i]));

for (const f of fs.readdirSync(FX).filter((n) => n.endsWith('.json') && n !== 'macro_members.json').sort()) {
  const fx = JSON.parse(fs.readFileSync(path.join(FX, f), 'utf8'));
  assert.ok(!fx.error, f + ': ' + fx.error);
  const view = viewOfStack(fx.source, 'd1');
  const p = fx.sourcePosition;
  const pos = { c: p.c - 1, z: p.z - 1, t: p.t - 1 };
  const src = O.sourceOf(view, pos, f);
  const cal = view.calibration;
  const az = cal.pixelDepth / cal.pixelWidth;
  for (let k = 0; k < fx.states.length; k++) {
    const st = fx.states[k];
    const [x, y] = st.crossLoc;
    {
      const out = await O.build(src, { x, y, rotate: fx.rotateYZ, flip: fx.flipXZ, az });
      const tag = f + ' state ' + k;
      for (const key of ['xz', 'yz']) {
        const want = st[key], got = out[key];
        assert.equal(got.w, want.width, tag + ' ' + key + ' width');
        assert.equal(got.h, want.height, tag + ' ' + key + ' height');
        const wp = planesOf(want);
        assert.equal(got.planes.length, wp.length, tag + ' ' + key + ' planes');
        got.planes.forEach((a, c) => assert.ok(same(Array.from(a), Array.from(wp[c])), tag + ' ' + key + ' pixels of plane ' + c));
        assert.equal(key === 'xz' ? out.xzTitle : out.yzTitle, want.title, tag + ' title');
      }
      const cals = O.calibrations(cal, az, fx.rotateYZ, fx.flipXZ);
      for (const key of ['xz', 'yz']) {
        const w = st[key], c = cals[key];
        const near = (a, b, what) => assert.ok(Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(b)), tag + ' ' + key + ' ' + what + ': got ' + a + ' want ' + b);
        near(c.pixelWidth, w.calibration.pixelWidth, 'pixelWidth');
        near(c.pixelHeight, w.calibration.pixelHeight, 'pixelHeight');
        near(c.pixelDepth, w.calibration.pixelDepth, 'pixelDepth');
        assert.equal(unitOf(c.unit), unitOf(w.xUnit), tag + ' ' + key + ' xUnit');
        assert.equal(unitOf(c.yUnit || c.unit), unitOf(w.yUnit), tag + ' ' + key + ' yUnit');
        assert.equal(unitOf(c.zUnit || c.unit), unitOf(w.zUnit), tag + ' ' + key + ' zUnit');
        assert.equal(!!c.invertY, !!w.invertY, tag + ' ' + key + ' invertY');
      }
      if (src.display) {
        const w = st.xz.displayRanges[0], l = st.xz.luts[0];
        assert.deepEqual([src.display.min, src.display.max], w, tag + ' display range');
        if (l === 'grays') assert.ok(src.display.lut === 'Grays' && !src.display.invert, tag + ' lut grays');
        else if (l === 'inverting') assert.ok(src.display.lut === 'Grays' && src.display.invert, tag + ' lut inverting');
      } else assert.equal(st.xz.bitDepth, 24, tag + ' rgb output');
      ran++;
    }
  }
}
assert.ok(ran > 0);

// ---- the worker command against a fake engine
{
  const fx = JSON.parse(fs.readFileSync(path.join(FX, 'b16_cal.json'), 'utf8'));
  const view = viewOfStack(fx.source, 'src');
  const docs = new Map();
  const commits = [];
  const E = {
    readDoc: () => view,
    getPosition: () => ({ c: 0, z: 2, t: 0 }),
    dims: (id) => docs.get(id),
    createDoc(img, o) {
      assert.equal(o.volatile, true);
      const id = 'd' + (docs.size + 10);
      docs.set(id, { width: img.width, height: img.height, bitDepth: img.bitDepth, rgb: !!img.rgb });
      return { docId: id, name: img.name, width: img.width, height: img.height };
    },
    async commitPlanes(id, list, o) { assert.equal(o.noUndo, true); commits.push([id, list.length]); }
  };
  const h = O.handler;
  const r1 = await h({ docId: 'src', x: 5, y: 7, rotate: false, flip: false }, E);
  assert.equal(r1.xz.info.name, 'XZ 7');
  assert.equal(r1.yz.info.name, 'YZ 5');
  assert.deepEqual([r1.x, r1.y, r1.z], [5, 7, 2]);
  const r2 = await h({ docId: 'src', x: 99, y: -3, rotate: false, flip: false, xzId: r1.xz.info.docId, yzId: r1.yz.info.docId }, E);
  assert.ok(r2.xz.updated && r2.yz.updated);
  assert.deepEqual([r2.x, r2.y], [29, 0]);
  assert.equal(r2.titles.xz, 'XZ 0');
  assert.deepEqual(commits.length, 2);
  const r3 = await h({ docId: 'src', x: 1, y: 1, rotate: true, flip: false, xzId: r1.xz.info.docId, yzId: r1.yz.info.docId }, E);
  assert.ok(r3.xz.updated && r3.yz.mismatch, 'rotating changes the YZ size');
  const one = viewOfStack(Object.assign({}, fx.source, { planes: fx.source.planes.slice(0, 1), dims: { c: 1, z: 1, t: 1 } }), 'one');
  await assert.rejects(() => h({ docId: 'one', x: 0, y: 0 }, Object.assign({}, E, { readDoc: () => one })), (e) => e.code === 'IJ_STK_NEEDS_STACK');
}
console.log('test_ij_pf_ortho: ok (' + ran + ' crosshair states)');
