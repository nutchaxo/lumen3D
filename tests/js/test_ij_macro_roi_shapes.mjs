// The selection shapes of the Advanced Studio macros (FINISH.md §5.3, package PA) against ImageJ 1.54p: makeEllipse (EllipseRoi,
// type 3), makeRotatedRectangle (RotatedRectRoi, type 2), makeRectangle(…, arcSize) (a rounded rectangle, type 0 + cornerDiameter),
// makeArrow (an Arrow line), getSelectionCoordinates of a composite: every case of tests/fixtures/ij-macro/roi/shapes/*.ijm runs
// through the REAL worker runtime and must print what the jar printed (tests/fixtures/ij-macro/roi-golden.json,
// tools/ij_fixtures/macro/run_builtins.sh roi). The ROI fields are checked against the contract and IJRoi.validate.
//
// Run: node tests/js/test_ij_macro_roi_shapes.mjs [filter]
import assert from 'node:assert/strict';
import { rt, runGoldenSuite, okRun } from './ij_macro_rt_support.mjs';

export const ACCEPTED = {};
const only = process.argv[2] || null;
const r = await runGoldenSuite('roi', 'roi-golden.json', { only: only || 'shapes/', skip: ACCEPTED, rt: { packages: ['multi', 'geom', 'roi', 'ana', 'sel', 'io'] } });
for (const f of r.failed) console.log('FAIL ' + f.key + '\n   ' + f.why.join('\n   '));
for (const s of r.skipped) console.log('ACCEPTED ' + s);

// the rounded rectangle without its vertex count: everything else of the case
{
  const t = await rt({ packages: ['multi', 'geom', 'roi', 'ana', 'sel', 'io'] });
  const log = okRun(await t.run('setBatchMode(true); newImage("r","8-bit ramp",40,40,1); makeRectangle(2,3,20,10,6);\n' +
    'print(selectionType()+" "+Roi.getType+" "+getValue("Area")+" "+d2s(getValue("Perim."),4)+" "+getValue("Mean"));\n' +
    'setColor(255); fill(); s=""; for(y=3;y<8;y++) {for(x=2;x<8;x++) s=s+(getPixel(x,y)==255); s=s+"/";} print(s);\n' +
    'makeRectangle(1,1,10,10,20); print(getValue("Area")); makeRectangle(1,1,10,10,1); print(getValue("Area")); makeRectangle(0,0,8,6,3); print(getValue("Area"));'));
  assert.deepEqual(log, ['0 rectangle 196 54.8496 73.2041', '011111/111111/111111/111111/111111/', '80', '100', '48'], 'rounded rectangle = the jar (roi-golden shapes/rounded)');
  // §5.3 fields: what the page, the journal and the .roi codec read
  const roi = (src) => t.run('newImage("x","8-bit black",40,40,1);' + src).then((r) => { okRun(r, src); return JSON.parse(JSON.stringify(t.page.selections[t.page.current])); });
  let s = await roi('makeEllipse(5,10,25,10,0.5);');
  assert.equal(s.type, 'freehand'); assert.equal(s.points.length, 72); assert.deepEqual(s.ellipse, { x1: 5, y1: 10, x2: 25, y2: 10, aspectRatio: 0.5 });
  s = await roi('makeRotatedRectangle(5,5,25,15,6);');
  assert.equal(s.type, 'polygon'); assert.equal(s.points.length, 4); assert.deepEqual(s.rotRect, { x1: 5, y1: 5, x2: 25, y2: 15, width: 6 });
  s = await roi('makeRectangle(2,3,20,10,6);');
  assert.equal(s.type, 'rect'); assert.equal(s.cornerDiameter, 6);
  s = await roi('makeArrow(5,5,30,5,"notched double size=15");');
  assert.equal(s.type, 'line'); assert.deepEqual(s.arrow, { style: 'notched', headSize: 15, double: true, outline: false }); assert.equal(s.width, 2);
  for (const k of ['ellipse', 'rotRect', 'cornerDiameter', 'arrow']) void k;
  // IJRoi.validate accepts the new fields and refuses malformed ones
  const V = t.W.IJRoi;
  assert.ok(V.validate({ type: 'rect', x: 0, y: 0, w: 4, h: 4, cornerDiameter: 2, stroke: '#ff0000', fill: '#00ff0080', strokeWidth: 2, position: { c: 1, z: 2, t: 0 }, group: 3, props: { a: 'b' } }));
  for (const bad of [{ cornerDiameter: -1 }, { group: 300 }, { position: { c: -1, z: 0, t: 0 } }, { props: { a: 1 } }, { strokeWidth: -2 }, { fill: 5 }])
    assert.throws(() => V.validate(Object.assign({ type: 'rect', x: 0, y: 0, w: 4, h: 4 }, bad)), (e) => e.code === 'IJ_BAD_ROI', 'refused: ' + JSON.stringify(bad));
  assert.throws(() => V.validate({ type: 'line', x1: 0, y1: 0, x2: 1, y2: 1, arrow: { style: 'nope', headSize: 10, double: false, outline: false } }));
  assert.throws(() => V.validate({ type: 'freehand', points: [[0, 0], [1, 0], [1, 1]], ellipse: { x1: 0, y1: 0, x2: 'a', y2: 1, aspectRatio: 0.5 } }));
  t.close();
}
console.log(r.passed + ' passed, ' + r.failed.length + ' failed, ' + r.skipped.length + ' accepted deviations');
if (r.failed.length) process.exit(1);
console.log('test_ij_macro_roi_shapes: ok');
