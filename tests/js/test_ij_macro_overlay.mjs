// Overlay.* of ImageJ macros in the Advanced Studio (ij-macro-gfx.js, FINISH.md §1 package PB, §3 overlay.get / overlay.set, §5.1) against
// the real ij-1.54p.jar: tests/fixtures/ij-macro/overlay/<group>/*.ijm run by OverlayGolden.java (tools/ij_fixtures/macro/run_gfx.sh),
// tests/fixtures/ij-macro/overlay-golden.json. Each case runs in a fresh worker (ij_macro_gfx_support.mjs: the real runtime + the
// scripted page of the graphics protocol) and its Log and error must be the jar's, line for line, except what another package owns:
//   • getInfo("overlay") is ij-proc-macro.js's (PA): its text comes from IJMacroGfx.overlayInfo, checked here on its own;
//   • getValue("font.height" / "font.size") and getInfo("font.name") are PA's too: checked through IJMacroGfx (fontHeight, …);
//   • drawString writes pixels through the runtime's raster (M.fillMask, PA) and the browser's fonts: its placement is checked with a
//     stand-in canvas in test_ij_macro_text.mjs;
//   • Flatten is a page command (ij-cmds-ov.js): its drawing is checked with a recording canvas below.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { gfxRt, golden, caseSource, asGolden } from './ij_macro_gfx_support.mjs';
import { ROOT } from './harness.mjs';

const G = golden('overlay');
const PA_LINES = (id) => (id === 'ov/basic' ? [16, 18] : []);    // getInfo("overlay") lines (PA)
let n = 0;
async function check(id, opts) {
  const t = await gfxRt(opts);
  try {
    const r = await t.run(caseSource('overlay', id));
    const got = asGolden(r);
    const want = JSON.parse(JSON.stringify(G[id]));
    for (const i of PA_LINES(id)) { want.log[i] = '<PA>'; if (got.log[i] !== undefined) got.log[i] = '<PA>'; }
    assert.deepEqual(got, want, id);
    n++;
    return { t, r };
  } finally { t.close(); }
}

for (const id of ['ov/basic', 'ov/draw', 'ov/errors1', 'ov/errors2', 'ov/errors3', 'ov/errors4', 'ov/errors5', 'ov/position', 'ov/measure', 'text/drawstr']) await check(id);

// the overlay mirror: one overlay.get per image and request epoch, the whole list written once per epoch (consecutive changes coalesce)
{
  const t = await gfxRt();
  const r = await t.run('newImage("a", "8-bit black", 32, 32, 1); for (i = 0; i < 50; i++) Overlay.drawRect(i % 30, 1, 2, 2); Overlay.show; print(Overlay.size);');
  assert.deepEqual(r.log, ['50']);
  assert.equal(r.rpc.filter((m) => m === 'overlay.get').length, 1, 'one read');
  const sets = r.writes.filter((w) => w[0] === 'overlay.set');
  assert.equal(sets.length, 1, 'one overlay.set for the whole loop');
  const items = t.page.overlays.get(t.page.images[0].docId).items;
  assert.equal(items.length, 50);
  assert.equal(items[0].roi.ijShape, true, 'drawRect = a ShapeRoi (type 9)');
  // an operator edit between two runs is read again
  t.page.overlays.get(t.page.images[0].docId).items.splice(0, 10);
  const r2 = await t.run('print(Overlay.size);');
  assert.deepEqual(r2.log, ['40']);
  t.close();
}

// style of Overlay.addSelection: stroke / width / fill → the annotation item; text selections (makeText) become text items
{
  const t = await gfxRt();
  await t.run('setBatchMode(true); newImage("a", "8-bit black", 64, 48, 1); makePolygon(40, 5, 60, 10, 50, 30); Overlay.addSelection("blue", 2, "#4000ff00");'
    + ' setFont("Serif", 18, "bold"); makeText("Hi", 5, 6); Overlay.addSelection("red"); makeLine(1, 1, 9, 9); Overlay.addSelection; Overlay.setPosition(0, 0, 0);');
  const items = t.page.overlays.get(t.page.images[0].docId).items;
  assert.equal(items[0].kind, 'roi');
  assert.equal(items[0].stroke, '#0000ff');
  assert.equal(items[0].width, 2);
  assert.equal(items[0].fill, '#00ff0040', 'Colors.decode("#4000ff00"): alpha 0x40');
  assert.equal(items[1].kind, 'text');
  assert.equal(items[1].text, 'Hi');
  assert.equal(items[1].size, 18);
  assert.equal(items[1].bold, true);
  assert.equal(items[1].serif, true);
  assert.equal(items[1].color, '#ff0000');
  assert.deepEqual(items[2].position, { c: 0, z: 0, t: 0 });
  t.close();
}

// getInfo("overlay") text (PA calls IJMacroGfx.overlayInfo): Overlay.toString of 1.54p
{
  const t = await gfxRt();
  const GFX = t.W.IJMacroGfx;
  const M = { gfx: { ov: new Map([['d', { has: true, items: [1, 2, 3], labels: null }], ['e', { has: true, items: [], labels: { scale: true, color: '#ff0000' } }], ['f', { has: false, items: [] }]]) } };
  assert.equal(GFX.overlayInfo(M, 'd'), 'Overlay[size=3  none]');
  assert.equal(GFX.overlayInfo(M, 'e'), 'Overlay[size=0 scale #ff0000]');
  assert.equal(GFX.overlayInfo(M, 'f'), null, 'no overlay: getInfo answers ""');
  assert.equal(G['ov/basic'].log[16], 'Overlay[size=3  none]');
  t.close();
}

// font metrics PA's getValue / getInfo read (the jar's text/metrics and text/font)
{
  const t = await gfxRt();
  const GFX = t.W.IJMacroGfx;
  for (const line of G['text/metrics'].log) {
    const [size, h, w, roiW, roiH, wb, hb] = line.split(' ').map(Number);
    assert.equal(GFX.fontHeight({ name: 'SansSerif', size, style: 0 }), h, 'font.height ' + size);
    assert.equal(GFX.fontHeight({ name: 'SansSerif', size, style: 1 }), hb, 'font.height bold ' + size);
    const sw = GFX.stringWidth({ name: 'SansSerif', size, style: 0 }, 'Hello, World 0123456789');
    const swb = GFX.stringWidth({ name: 'SansSerif', size, style: 1 }, 'Hello, World 0123456789');
    assert.ok(Math.abs(sw - w) <= 4, 'getStringWidth ' + size + ': ' + sw + ' / jar ' + w);
    assert.ok(Math.abs(swb - wb) <= 5, 'getStringWidth bold ' + size + ': ' + swb + ' / jar ' + wb);
    if (size === 12 || size === 14 || size === 48) assert.equal(sw, w, 'exact at ' + size);
    assert.equal(roiH, h + 2, 'TextRoi height = font height + 2');
    void roiW;
  }
  const [def] = G['text/font'].log;
  assert.equal(def, '12 16 SansSerif 20 64');
  assert.equal(GFX.fontSize({}), 12); assert.equal(GFX.fontName({}), 'SansSerif'); assert.equal(GFX.fontHeightOfRun({}), 16);
  t.close();
}

// makeText bounds (TextRoi box) within one pixel of the jar's, for every size of text/metrics
{
  const t = await gfxRt();
  for (const line of G['text/metrics'].log) {
    const [size, , , roiW, roiH] = line.split(' ').map(Number);
    const r = await t.run('setBatchMode(true); newImage("a", "8-bit black", 400, 200, 1); setFont("SansSerif", ' + size + '); makeText("Hi", 5, 6); getSelectionBounds(x, y, w, h); print(selectionType() + " " + x + " " + y + " " + w + " " + h);');
    const [type, x, y, w, h] = r.log[0].split(' ').map(Number);
    assert.deepEqual([type, x, y, h], [0, 5, 6, roiH], 'makeText ' + size);
    assert.ok(Math.abs(w - roiW) <= 1, 'makeText width ' + size + ': ' + w + ' / jar ' + roiW);
  }
  t.close();
}

// newImage(…, "8-bit label", c, z, t): HyperStackMaker.labelHyperstack through the hook, with a stand-in canvas (no glyph pixels
// compared): slice labels, the value boxes, their outline, the TextRoi overlay of every slice (+ the help text)
{
  const t = await gfxRt();
  t.W.IJMacroGfx.UI.canvas = (w, h) => fakeCanvas(w, h);
  const r = await t.run(caseSource('overlay', 'cmd/labelhs'));
  assert.deepEqual(asGolden(r), G['cmd/labelhs']);
  t.close();
}

// Flatten (page): the overlay drawn as ImageJ's ImagePlus.flatten does — outlines on whole pixels (w + 1 × h + 1), the default colour,
// the selection kept only without an overlay — with a recording 2D context
{
  const ctx = vm.createContext({ console, setTimeout, clearTimeout, Map, Set, WeakMap });
  ctx.self = ctx;
  for (const f of ['ij-core.js', 'ij-proc-shared.js', 'ij-proc-ov.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'modules', 'studio', 'advanced-studio', f), 'utf8'), ctx, { filename: f });
  // ij-cmds-ov.js registers its commands through IJApp.extend: a stand-in that keeps them
  vm.runInContext('var IJApp = { extend(spec) { this.spec = spec; } };', ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'modules', 'studio', 'advanced-studio', 'ij-cmds-ov.js'), 'utf8'), ctx, { filename: 'ij-cmds-ov.js' });
  const burn = ctx.IJOvBurn;
  assert.equal(typeof burn, 'function');
  const rec = recordingContext();
  burn(rec, [
    { kind: 'roi', roi: { type: 'rect', x: 5, y: 6, w: 10, h: 8 }, stroke: '#ff0000', width: 0, fill: null },
    { kind: 'roi', roi: { type: 'line', x1: 2, y1: 25, x2: 30, y2: 25 }, stroke: '#00ff00', width: 0, fill: null },
    { kind: 'roi', roi: { type: 'rect', x: 1, y: 1, w: 3, h: 3 }, stroke: null, width: 0, fill: '#0000ff80' },
    { kind: 'roi', roi: { type: 'oval', x: 1, y: 1, w: 3, h: 3 }, stroke: null, width: 0, fill: null, position: { c: 0, z: 2, t: 0 } }
  ], { selectionColor: '#ffff00', plane: { c: 1, z: 1, t: 1 } });
  const ops = rec.ops;
  assert.ok(ops.some((o) => o[0] === 'rect' && o[1] === 5.5 && o[2] === 6.5 && o[3] === 10 && o[4] === 8), 'drawRect on whole pixels: x + 0.5 … x + w + 0.5');
  assert.ok(ops.some((o) => o[0] === 'stroke' && o[1] === '#ff0000'));
  assert.ok(ops.some((o) => o[0] === 'moveTo' && o[1] === 2.5 && o[2] === 25.5) && ops.some((o) => o[0] === 'lineTo' && o[1] === 30.5 && o[2] === 25.5));
  assert.ok(ops.some((o) => o[0] === 'fillRect' && o[1] === 1 && o[2] === 1 && o[3] === 3 && o[4] === 3 && o[5] === '#0000ff80'), 'a fill alone: no outline');
  assert.ok(!ops.some((o) => o[0] === 'ellipse'), 'an element of another plane is not drawn');
  const titles = ctx.IJApp.spec.commands.map((c) => c.id);
  for (const id of ['ovFlatten', 'ovLabels', 'ovListElements', 'ovMeasure', 'ovOptions']) assert.ok(titles.includes(id), id + ' is registered');
  // the host extension answers the closed protocol names only
  const host = ctx.IJMacroHostExt.find((e) => e.id === 'ov');
  assert.deepEqual(Object.keys(host.rpc).sort(), ['image.flatten', 'overlay.get', 'plot.close', 'plot.image', 'plot.pixels', 'plot.show', 'plot.values']);
  assert.deepEqual(Object.keys(host.write).sort(), ['font.set', 'overlay.set']);
  const calls = [];
  const api = { annotations: { get: (id) => ({ visible: false, items: [{ kind: 'roi', id: 'a1' }] }), set: (id, items) => calls.push(['set', id, items.length]), setVisible: (id, v) => calls.push(['vis', id, v]) },
    settings: { set: (k, v) => calls.push(['setting', k, v.name]) } };
  assert.deepEqual(JSON.parse(JSON.stringify(await host.rpc['overlay.get'](api, { docId: 7 }))), { visible: false, items: [{ kind: 'roi', id: 'a1' }], labels: null });
  host.write['overlay.set'](api, { docId: 7, items: [{}, {}], visible: true, labels: { show: true, color: '#ff0000', fontSize: 14 } });
  host.write['font.set'](api, { name: 'Serif', size: 24, style: 'bold', antialiased: true, justification: 'center' });
  // setFont is the macro's own font: no package setting (ov.macroFont was refused by the settings of package macro and logged an error)
  assert.deepEqual(calls, [['set', 7, 2], ['vis', 7, true]]);
  assert.deepEqual(JSON.parse(JSON.stringify((await host.rpc['overlay.get'](api, { docId: 7 })).labels)),
    { show: true, names: false, bold: false, background: false, scale: false, color: '#ff0000', fontSize: 14 });
  n++;
}

console.log('test_ij_macro_overlay: ok (' + n + ' jar cases and contracts)');

// ───────────── stand-ins ─────────────
function fakeCanvas(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  return {
    font: '', textBaseline: '', textAlign: '', fillStyle: '',
    clearRect() { data.fill(0); },
    // a glyph box per character: 0.5 em wide, the cap height above the baseline (shape only, not Java's glyphs)
    fillText(text, x, y) {
      const size = Number(/(\d+)px/.exec(this.font)[1]);
      for (let k = 0; k < text.length; k++) {
        if (text[k] === ' ') continue;
        for (let yy = Math.round(y - size * 0.7); yy < Math.round(y); yy++) for (let xx = Math.round(x + k * size * 0.55); xx < Math.round(x + k * size * 0.55 + size * 0.3); xx++) {
          if (xx >= 0 && yy >= 0 && xx < w && yy < h) data[(yy * w + xx) * 4 + 3] = 255;
        }
      }
    },
    measureText(s) { return { width: s.length * 6 }; },
    getImageData() { return { data }; }
  };
}
function recordingContext() {
  const ops = [];
  const c = { ops, strokeStyle: '', fillStyle: '', lineWidth: 1, lineJoin: '', lineCap: '', font: '', textBaseline: '', textAlign: '' };
  for (const m of ['beginPath', 'closePath', 'save', 'restore']) c[m] = () => ops.push([m]);
  for (const m of ['rect', 'moveTo', 'lineTo', 'ellipse', 'arc', 'roundRect']) c[m] = (...a) => ops.push([m, ...a]);
  c.stroke = () => ops.push(['stroke', c.strokeStyle, c.lineWidth]);
  c.fill = () => ops.push(['fill', c.fillStyle]);
  c.fillRect = (...a) => ops.push(['fillRect', ...a, c.fillStyle]);
  c.fillText = (...a) => ops.push(['fillText', ...a]);
  c.measureText = (s) => ({ width: s.length * 6 });
  return c;
}
