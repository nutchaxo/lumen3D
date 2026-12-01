// Text into images in ImageJ macros (ij-macro-gfx.js, FINISH.md §1 package PB, item text-family): setFont / setJustification /
// getStringWidth / drawString / makeText, against the jar where the browser can match it (tests/fixtures/ij-macro/overlay-golden.json,
// groups text/*), and the documented deviation bounds where it cannot:
//   • getStringWidth: the AFM advance widths of the Java logical fonts, each glyph rounded (java.awt FontMetrics) — exact for SansSerif
//     12 / 14 (the jar: "abc" 20, "Hello World" 64, "abc" at 14 → 23); Serif / Monospaced within a few pixels (Java's hinted advances);
//   • drawString: the text box placed as ImageProcessor.drawString places it (y = the bottom of the line, the baseline y − descent; the
//     justification moves the anchor); the glyph pixels are the browser's fonts thresholded at half coverage (not compared). The pixels
//     are written by the runtime's raster (Run.fillMask of ij-proc-macro.js): without it drawString refuses by name.
import assert from 'node:assert/strict';
import { gfxRt, golden } from './ij_macro_gfx_support.mjs';

const G = golden('overlay');
let n = 0;

// setFont / setJustification: the run's font, the font.set write the page keeps
{
  const t = await gfxRt();
  const r = await t.run('setFont("Serif", 24, "bold italic"); setJustification("center"); setFont("SansSerif", 14, "non-antialiased"); setFont("user");');
  assert.equal(r.result.error, null, JSON.stringify(r.result.error));
  const fonts = JSON.parse(JSON.stringify(t.page.fonts));
  assert.deepEqual(fonts[0], { name: 'Serif', size: 24, style: 'bold italic', antialiased: true, justification: 'left' });
  assert.deepEqual(fonts[1], { name: 'SansSerif', size: 14, style: 'plain', antialiased: false, justification: 'center' });
  assert.deepEqual(fonts[2], { name: 'SansSerif', size: 18, style: 'plain', antialiased: true, justification: 'center' }, 'setFont("user") = TextRoi defaults');
  // ImageJ's argument errors
  let e = await t.run('setFont("Serif");');
  assert.equal(e.result.error.message, "',' expected");
  e = await t.run('setFont("user", 12);');
  assert.equal(e.result.error.message, "')' expected");
  t.close();
  n++;
}

// getStringWidth against the jar (text/font: SansSerif 12 "abc" 20, "Hello World" 64; SansSerif 14 "abc" 23)
{
  const t = await gfxRt();
  const r = await t.run('newImage("a", "8-bit black", 100, 50, 1); print(getStringWidth("abc") + " " + getStringWidth("Hello World")); setFont("SansSerif", 14); print(getStringWidth("abc"));'
    + ' setFont("Serif", 24, "bold"); print(getStringWidth("abc")); setFont("Monospaced", 10, "italic"); print(getStringWidth("abcdef"));');
  assert.equal(r.result.error, null, JSON.stringify(r.result.error));
  const jar = G['text/font'].log.map((l) => l.split(' '));
  assert.equal(r.log[0], jar[0][3] + ' ' + jar[0][4], 'SansSerif 12 exact');
  assert.equal(r.log[1], jar[2][3], 'SansSerif 14 exact');
  assert.ok(Math.abs(Number(r.log[2]) - Number(jar[1][3])) <= 2, 'Serif bold 24 within 2 px: ' + r.log[2] + ' / ' + jar[1][3]);
  assert.ok(Math.abs(Number(r.log[3]) - Number(jar[3][3])) <= 3, 'Monospaced 10 within 3 px: ' + r.log[3] + ' / ' + jar[3][3]);
  const e = await t.run('close("*"); print(getStringWidth("a"));');
  assert.equal(e.result.error.message, 'There are no images open', 'getStringWidth needs an image (getProcessor)');
  t.close();
  n++;
}

// makeText: a TextRoi selection (selectionType 0) of the jar's box (text/draw: makeText("Hello", 5, 6) → 5 6, height 18)
{
  const t = await gfxRt();
  const r = await t.run('newImage("a", "8-bit black", 60, 30, 1); makeText("Hello", 5, 6); print(selectionType()); getSelectionBounds(x, y, w, h); print(x + " " + y + " " + h);');
  assert.deepEqual(r.log, G['text/draw'].log.slice(2));
  const roi = t.page.selections[t.page.current];
  assert.equal(roi.type, 'rect');
  assert.equal(roi.text.text, 'Hello');
  assert.equal(roi.text.size, 12);
  t.close();
  n++;
}

// drawString: the text mask placed as ImageProcessor.drawString places it, written through the runtime's Run.fillMask
{
  const t = await gfxRt();
  const GFX = t.W.IJMacroGfx;
  GFX.UI.canvas = (w, h) => standInCanvas(w, h);
  // 'I' in SansSerif 12 at (10, 20): the jar paints rows 8..16 (text/draw: "9 11 11 8 16 200") — the line's bottom is y, the baseline y − 3
  const m = GFX.textMask({ name: 'SansSerif', size: 12, style: 0 }, 'I', 10, 20, 'left');
  let maxY = -1, minY = 1e9, minX = 1e9;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.data[y * m.w + x]) { maxY = Math.max(maxY, m.y + y); minY = Math.min(minY, m.y + y); minX = Math.min(minX, m.x + x); }
  assert.equal(maxY, 16, 'the glyph sits on the baseline y − descent');
  assert.ok(minY >= 7 && minY <= 9, 'cap height of a 12-point glyph');
  assert.ok(minX >= 10 && minX <= 11);
  const right = GFX.textMask({ name: 'SansSerif', size: 12, style: 0 }, 'II', 40, 20, 'right');
  let rmax = -1;
  for (let y = 0; y < right.h; y++) for (let x = 0; x < right.w; x++) if (right.data[y * right.w + x]) rmax = Math.max(rmax, right.x + x);
  assert.ok(rmax <= 40 && rmax >= 36, 'right justification: the text ends at x');
  // without the runtime's raster: refused by name, never a silent no-op
  const texts = { 'err.macNotInBrowser': '{name} is not available in the browser.' };
  let r = await t.run('newImage("a", "8-bit black", 60, 30, 1); setColor(200); drawString("I", 10, 20);', { texts });
  // (once the runtime has its raster the run succeeds; until then the refusal names the function)
  if (r.result.error) assert.equal(r.result.error.message, 'drawString is not available in the browser.');
  // the runtime's raster (Run.fillMask): the glyph is painted with the drawing value, above the baseline, from x = 10
  assert.equal(r.result.error, null, JSON.stringify(r.result.error));
  r = await t.run('newImage("b", "8-bit black", 60, 30, 1); setColor(200); drawString("I", 10, 20); n = 0; x0 = 60; y1 = 0;'
    + ' for (y = 0; y < 30; y++) for (x = 0; x < 60; x++) if (getPixel(x, y) == 200) { n++; x0 = minOf(x0, x); y1 = maxOf(y1, y); } print(n); print(x0); print(y1);', { texts });
  assert.equal(r.result.error, null, JSON.stringify(r.result.error));
  const [np, x0, y1] = r.log.slice(-3).map(Number);
  assert.ok(np > 0 && x0 >= 10 && y1 <= 20, 'glyph pixels: ' + JSON.stringify(r.log.slice(-3)));
  t.close();
  n++;
}

console.log('test_ij_macro_text: ok (' + n + ' groups)');

/** A canvas whose glyphs are boxes: 0.55 em pitch, 0.25 em wide, 0.75 em tall above the baseline (shape, not Java's glyphs). */
function standInCanvas(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  return {
    font: '', textBaseline: '', textAlign: '', fillStyle: '',
    clearRect() { data.fill(0); },
    fillText(text, x, y) {
      const size = Number(/(\d+)px/.exec(this.font)[1]);
      for (let k = 0; k < text.length; k++) {
        for (let yy = Math.round(y - size * 0.75); yy < Math.round(y); yy++) {
          for (let xx = Math.round(x + k * size * 0.3 + size * 0.05); xx < Math.round(x + k * size * 0.3 + size * 0.15); xx++) if (xx >= 0 && yy >= 0 && xx < w && yy < h) data[(yy * w + xx) * 4 + 3] = 255;
        }
      }
    },
    measureText(s) { return { width: s.length * 6 }; },
    getImageData() { return { data }; }
  };
}
