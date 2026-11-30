/* ij-macro-gfx.js — worker-only extension of package `macro`: the graphics namespaces of ImageJ macros (Overlay.*, Plot.*, Fit.*,
 * drawString / makeText / getStringWidth with setFont / setJustification, the label fill of newImage).
 *
 * Loaded by the worker only, as a PACKAGE_PRE file of package `macro` (ij-app.js), right before ij-proc-macro.js and in the same
 * try/catch: never a page script (plugin.json `scripts` does not list it). It registers itself in self.IJMacroExtensions; the runtime
 * calls install(KIT) once, when the first macro run installs the built-ins. Contract: DOCS/studio-advanced/macros/FINISH.md §2 (the
 * KIT, the hook point 'newImage.label'), §3 (RPC overlay.get / plot.show / plot.values / plot.image, write ops overlay.set / font.set)
 * and §5 (the overlay and plot mirrors). Reference: ImageJ 1.54p, ij.macro.Functions (overlay(), doPlot(), fit(), drawString(),
 * setFont(), makeText(), getStringWidth()), ij.gui.Overlay, ij.gui.Plot, ij.measure.CurveFitter, ij.gui.TextRoi,
 * ij.plugin.HyperStackMaker.labelHyperstack — checked against the jar (tests/fixtures/ij-macro/{overlay,plotfit}-golden.json).
 *
 * The overlay of an image IS the document's annotation list on the page (api.annotations, FINISH.md §5.1): read once per run and
 * image with overlay.get (again after any other request, which may have changed it), written whole with overlay.set (write-behind:
 * consecutive changes before the next request travel as one op). ImageJ overlay elements map to annotation items:
 *   Roi (rect, oval, polygon, line …, also EllipseRoi / rotated / rounded rectangles / arrows of FINISH.md §5.3)  → { kind:'roi', roi }
 *   TextRoi (Overlay.drawString, a makeText selection added to the overlay)                                  → { kind:'text' }
 *   ShapeRoi of Overlay.drawRect / drawEllipse → a rect / oval roi item; of moveTo / lineTo / drawLine          → { kind:'shapes', lines }
 * What the browser changes (documented deviations):
 *   • Text: widths follow the AFM advance widths of the Java logical fonts (SansSerif = Helvetica / Arial metrics, Serif = Times,
 *     Monospaced = Courier), each glyph rounded as java.awt's integer FontMetrics does: exact for SansSerif 12 and 14 against the jar,
 *     within 1–4 px elsewhere (Java's hinted advances); heights and ascents are the jar's measured composite-font metrics. Glyph pixels
 *     are drawn by the browser's fonts and thresholded at half coverage: they differ from Java2D.
 *   • A plot is a plot window of the Studio, never an image: Plot.show leaves the current image as it is (ImageJ makes the plot window
 *     the current image), Plot.makeHighResolution makes an RGB image (ImageJ an 8-bit one when the plot has no colour).
 *   • Overlay.cropAndSave, Overlay.fill, Plot.appendToStack, Plot.useTemplate / addFromPlot and Fit.showDialog's settings dialog are
 *     refused by name ("not in the Studio yet").
 */
(function (root) {
  'use strict';

  // ════════════════════════════════════════ fonts and text metrics ════════════════════════════════════════
  /* AFM advance widths (1/1000 em) of the PostScript base fonts whose metrics the Java logical fonts share on the platforms ImageJ
   * runs on (Arial = Helvetica, Times New Roman = Times, Courier New = Courier), characters 32..126. */
  const W_HELV = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
    278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667,
    944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500,
    278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
  const W_HELV_B = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
    333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667,
    944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556,
    333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
  const W_TIMES = [250, 333, 408, 500, 500, 833, 778, 180, 333, 333, 500, 564, 250, 333, 250, 278, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500,
    278, 278, 564, 564, 564, 444, 921, 722, 667, 667, 722, 611, 556, 722, 722, 333, 389, 722, 611, 889, 722, 722, 556, 722, 667, 556, 611, 722, 722,
    944, 722, 722, 611, 333, 278, 333, 469, 500, 333, 444, 500, 444, 500, 444, 333, 500, 500, 278, 278, 500, 278, 778, 500, 500, 500, 500, 333, 389,
    278, 500, 500, 722, 500, 500, 444, 480, 200, 480, 541];
  const W_TIMES_B = [250, 333, 555, 500, 500, 1000, 833, 278, 333, 333, 500, 570, 250, 333, 250, 278, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500,
    333, 333, 570, 570, 570, 500, 930, 722, 667, 722, 722, 667, 611, 778, 778, 389, 500, 778, 667, 944, 722, 778, 611, 778, 722, 556, 667, 722, 722,
    1000, 722, 722, 667, 333, 278, 333, 581, 500, 333, 500, 556, 444, 556, 444, 333, 500, 556, 278, 333, 556, 278, 833, 556, 500, 556, 556, 444, 389,
    333, 556, 500, 722, 500, 500, 444, 394, 220, 394, 520];

  /** The family class of a Java font name: 'sans' | 'serif' | 'mono' | null (a named font the browser has to measure). */
  function familyOf(name) {
    const n = String(name || '').toLowerCase();
    if (n === 'sansserif' || n === 'sans-serif' || n === 'dialog' || n === 'arial' || n === 'helvetica' || n === 'sanserif') return 'sans';
    if (n === 'serif' || n === 'times' || n === 'times new roman' || n === 'timesroman') return 'serif';
    if (n === 'monospaced' || n === 'monospace' || n === 'dialoginput' || n === 'courier' || n === 'courier new') return 'mono';
    return null;
  }
  const BOLD = 1, ITALIC = 2;
  /** The CSS font of a Java font { name, size, style }. */
  function cssFont(font) {
    const fam = familyOf(font.name);
    const css = fam === 'sans' ? 'Arial, Helvetica, sans-serif' : fam === 'serif' ? '"Times New Roman", Times, serif'
      : fam === 'mono' ? '"Courier New", Courier, monospace' : '"' + String(font.name).replace(/["\\]/g, '') + '", Arial, sans-serif';
    return ((font.style & ITALIC) ? 'italic ' : '') + ((font.style & BOLD) ? 'bold ' : '') + font.size + 'px ' + css;
  }
  /** The browser's drawing surface, behind one replaceable door (tests swap it): a 2D context of w × h or null. */
  const UI = {
    canvas(w, h) {
      try {
        if (typeof OffscreenCanvas === 'undefined') return null;
        const c = new OffscreenCanvas(Math.max(1, w), Math.max(1, h));
        const ctx = c.getContext('2d', { willReadFrequently: true });
        return ctx && typeof ctx.fillText === 'function' ? ctx : null;
      } catch (e) { return null; }
    }
  };
  /** java.awt FontMetrics.stringWidth of the font (integer advances, each glyph rounded). */
  function stringWidth(font, text) {
    const s = String(text);
    const fam = familyOf(font.name);
    const table = fam === 'serif' ? ((font.style & BOLD) ? W_TIMES_B : W_TIMES) : ((font.style & BOLD) ? W_HELV_B : W_HELV);
    let ctx = null;
    let w = 0;
    for (let i = 0; i < s.length; i++) {
      const code = s.charCodeAt(i);
      if (code === 10 || code === 13) continue;
      if (fam === 'mono') { w += Math.round(0.6 * font.size); continue; }
      if (fam && code >= 32 && code <= 126) { w += Math.round(table[code - 32] * font.size / 1000); continue; }
      if (!ctx) { ctx = UI.canvas(8, 8); if (ctx) ctx.font = cssFont(font); }
      w += ctx ? Math.round(ctx.measureText(s.charAt(i)).width) : Math.round(556 * font.size / 1000);
    }
    return w;
  }
  /* FontMetrics of the Java composite logical fonts (the same for SansSerif, Serif and Monospaced, plain or bold), measured on the jar
   * (tests/fixtures/ij-macro/overlay-golden.json text/metrics, text/drawstr): getHeight() per size below, about 1.27 · size + 1 between
   * them; getAscent() = size + 1; the descent and leading are what is left. */
  const JAR_HEIGHT = { 8: 10, 9: 12, 10: 14, 11: 15, 12: 16, 13: 18, 14: 19, 16: 21, 18: 24, 20: 26, 24: 32, 28: 37, 36: 47, 48: 62, 72: 92 };
  const fontHeight = (font) => (Object.prototype.hasOwnProperty.call(JAR_HEIGHT, font.size) ? JAR_HEIGHT[font.size] : Math.max(1, Math.round(1.27 * font.size + 0.9)));
  const fontAscent = (font) => font.size + 1;
  const fontDescent = (font) => Math.max(0, fontHeight(font) - fontAscent(font));
  const DEFAULT_FONT = Object.freeze({ name: 'SansSerif', size: 12, style: 0 });
  /** TextRoi's default font (setFont("user")): Edit › Options › Fonts, SansSerif 18 plain on a fresh ImageJ. */
  const USER_FONT = Object.freeze({ name: 'SansSerif', size: 18, style: 0 });

  /**
   * The text as a mask: { x, y, w, h, data } (data = w·h bytes, 1 = painted at half coverage or more) placed as ImageProcessor.drawString
   * places it (x = left / centre / right by `just`, y = the bottom of the line: the baseline is y − descent). Multi-line text goes
   * downwards line by line. null when the browser has no drawing surface.
   */
  function textMask(font, text, x, y, just) {
    const lines = String(text).split('\n');
    const H = fontHeight(font), D = fontDescent(font);
    const widths = lines.map((l) => stringWidth(font, l));
    const maxW = Math.max(1, ...widths);
    const pad = Math.ceil(font.size / 2) + 2;
    const w = maxW + 2 * pad, h = H * lines.length + 2 * pad;
    if (w * h > 64 * 1024 * 1024) return null;
    const ctx = UI.canvas(w, h);
    if (!ctx) return null;
    ctx.clearRect(0, 0, w, h);
    ctx.font = cssFont(font);
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    lines.forEach((l, k) => {
      const dx = just === 'center' ? (maxW - widths[k]) / 2 : just === 'right' ? maxW - widths[k] : 0;
      ctx.fillText(l, pad + dx, pad + H * (k + 1) - D);
    });
    const px = ctx.getImageData(0, 0, w, h).data;
    const data = new Uint8Array(w * h);
    for (let i = 0; i < data.length; i++) data[i] = px[i * 4 + 3] >= 128 ? 1 : 0;
    const left = just === 'center' ? x - Math.trunc(maxW / 2) : just === 'right' ? x - maxW : x;
    return { x: left - pad, y: y - H - pad, w, h, data };
  }

  // ════════════════════════════════════════ colours ════════════════════════════════════════
  const hex2 = (v) => (v < 16 ? '0' : '') + v.toString(16);
  const cssOf = (rgb) => '#' + hex2(rgb[0] & 255) + hex2(rgb[1] & 255) + hex2(rgb[2] & 255);
  /** Colors.decode(text, dflt) with its alpha: '#aarrggbb' (ImageJ's ARGB text) → { rgb, alpha }, a name / '#rrggbb' → alpha 255. */
  function decodeColor(KIT, s, dflt) {
    if (s === null || s === undefined) return dflt;
    const t = String(s).trim().toLowerCase();
    if (/^#[0-9a-f]{8}$/.test(t)) { const v = parseInt(t.slice(1), 16); return { rgb: [(v >>> 16) & 255, (v >>> 8) & 255, v & 255], alpha: (v >>> 24) & 255 }; }
    const c = KIT.colorOf(t);
    return c ? { rgb: c, alpha: 255 } : dflt;
  }
  const cssRgba = (c) => cssOf(c.rgb) + (c.alpha === 255 ? '' : hex2(c.alpha));
  const cssOpaque = (c) => cssOf(c.rgb);

  // ════════════════════════════════════════ the extension ════════════════════════════════════════
  let overlayClipboard = null;   // Functions.overlayClipboard is static: it outlives the macro
  let overlayReader = null;      // (M, docId) → Promise<the overlay record>, once installed

  const EXT = {
    id: 'gfx',
    install(KIT) {
      const C = KIT.consts();
      const LP = C.LP, RP = C.RP, COMMA = C.COMMA;
      const tr = (M, k, p) => KIT.tr(M, k, p);
      const notYet = (M, name) => KIT.macroError(tr(M, 'err.macRefused', { command: name, reason: tr(M, 'err.macReasonNotYet') }));
      /** The same refusal from a plain (non-waiting) member: through the interpreter, at the current line. */
      const refuse = (f, M, name) => { f.interp.error(tr(M, 'err.macRefused', { command: name, reason: tr(M, 'err.macReasonNotYet') })); return null; };
      const IJRoi = () => root.IJRoi;

      /** The per-run graphics state (Functions' instance fields of 1.54p). */
      function G(M) {
        if (!M.gfx) {
          M.gfx = {
            font: null,               // Functions.font: null until setFont
            antialiased: false, nonScalable: false,
            justification: 'left',    // Functions.justification
            offscreen: null,          // Functions.offscreenOverlay: items waiting for Overlay.show
            path: null,               // Functions.overlayPath: [x1, y1, x2, y2, …] segments, plus the pen
            pen: null,
            ov: new Map(),            // docId → { items, visible, labels, has, at }
            pending: new Map(),       // docId → { args, at }: the overlay.set still in the write queue
            plot: null,               // the plot under construction
            shown: null,              // { id, plot }: the last plot this run showed
            fit: null,                // the fitter of the last Fit.doFit
            showFitDialog: false, logFitResults: false
          };
        }
        return M.gfx;
      }
      const fontOf = (M) => G(M).font || DEFAULT_FONT;

      // ──────────────────────────── the overlay mirror ────────────────────────────
      /** The overlay of an image (read again after any request that did not come from here). */
      async function ovOf(M, docId) {
        const g = G(M);
        const rec = g.ov.get(docId);
        if (rec && rec.at === M.rpcCount) return rec;
        const pend = g.pending.get(docId);
        if (rec && pend && pend.at === M.rpcCount) return rec;
        const r = await KIT.rpc(M, 'overlay.get', { docId });
        let items = r && Array.isArray(r.items) ? r.items : [];
        // the TextRoi overlay labelHyperstack gives a new "… label" image: set once the document exists (its first overlay read)
        const lab = g.labelOverlays ? g.labelOverlays.find((x) => { const im = M.images.get(docId); return im && im.title === x.name; }) : null;
        if (lab && !items.length) {
          g.labelOverlays.splice(g.labelOverlays.indexOf(lab), 1);
          items = lab.items;
          const fresh = { items, visible: true, labels: null, has: true, empty: false, at: M.rpcCount };
          g.ov.set(docId, fresh);
          ovWrite(M, docId, fresh);
          return fresh;
        }
        const was = g.ov.get(docId);
        const fresh = { items, visible: !r || r.visible !== false, labels: r && r.labels && typeof r.labels === 'object' ? r.labels : (was ? was.labels : null),
          has: items.length > 0 || !!(was && was.has && was.empty), empty: !!(was && was.empty && !items.length), at: M.rpcCount };
        g.ov.set(docId, fresh);
        return fresh;
      }
      /** Sends the overlay of an image (the whole list): one write op until the next request leaves. */
      function ovWrite(M, docId, rec, what) {
        const g = G(M);
        rec.at = M.rpcCount;
        const pend = g.pending.get(docId);
        const args = { docId };
        if (!what || what.items) args.items = rec.items.slice();
        if (!what || what.visible) args.visible = rec.visible;
        if (what && what.labels) args.labels = rec.labels;
        if (pend && pend.at === M.rpcCount) { Object.assign(pend.args, args); return; }
        g.pending.set(docId, { args, at: M.rpcCount });
        KIT.write(M, 'overlay.set', args);
      }
      const roiItem = (it) => !!it && it.kind === 'roi' && !!it.roi;
      /** The image of the macro (getImage()). */
      const imageOf = (f, M) => KIT.img(f, M);
      /** The overlay of the current image, or the "No overlay" error. */
      async function needOverlay(f, M) {
        const im = imageOf(f, M);
        const rec = await ovOf(M, im.docId);
        if (!rec.has) throw KIT.macroError('No overlay');
        return { im, rec };
      }
      function checkIndex(index, lo, hi) {
        if (index < lo || index > hi) throw KIT.macroError('Index (' + index + ') is outside of the ' + lo + '-' + hi + ' range');
      }
      const strokeWidthOf = (M) => (M.draw && M.draw.lineWidth > 0 ? M.draw.lineWidth : (M.lineWidth > 0 ? M.lineWidth : 1));

      /** ImageJ's Roi of an overlay item: a Studio selection (with its style fields kept). */
      function roiOfItem(it, M) {
        if (!it) return null;
        if (it.kind === 'roi') {
          const roi = JSON.parse(JSON.stringify(it.roi));
          if (it.name && !roi.name) roi.name = it.name;
          // the element IS the Roi in ImageJ: its stroke colour, stroke width and fill come back with it (Overlay.activateSelection)
          // (a line keeps its width in `width`, an area or point selection in `strokeWidth`; Roi.setFillColor leaves no stroke colour)
          const LINE = roi.type === 'line' || roi.type === 'polyline' || roi.type === 'angle';
          if (typeof it.stroke === 'string' && it.stroke) roi.stroke = it.stroke;
          if (typeof it.width === 'number' && Number.isFinite(it.width) && it.width > 0) roi[LINE ? 'width' : 'strokeWidth'] = it.width;
          if (typeof it.fill === 'string' && it.fill) { roi.fill = it.fill; delete roi.stroke; } else if (it.fill === null) delete roi.fill;
          return roi;
        }
        if (it.kind === 'text') {
          const font = { name: it.font || (it.serif ? 'Serif' : 'SansSerif'), size: it.size || 12, style: it.bold ? BOLD : 0 };
          const lines = String(it.text).split('\n');
          const sw = Math.max(...lines.map((l) => stringWidth(font, l)));
          const w = Math.max(12, sw + 2);
          const h = fontHeight(font) * lines.length + 2;
          const x = it.align === 'center' ? it.x - Math.trunc(sw / 2) : it.align === 'right' ? it.x - sw - 1 : it.x;
          return { type: 'rect', x, y: it.y, w, h, text: { text: it.text, font: font.name, size: font.size, style: font.style, justification: it.align || 'left', color: it.color || null } };
        }
        if (it.kind === 'rect') return { type: 'rect', x: it.x, y: it.y, w: it.w, h: it.h };
        if (it.kind === 'marker') return { type: 'point', points: [[it.x, it.y]] };
        if (it.kind === 'shapes') {
          const b = shapesBounds(it);
          return b ? { type: 'rect', x: b.x, y: b.y, w: b.w, h: b.h } : null;
        }
        return null;
      }
      function shapesBounds(it) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        const add = (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
        const L = it.lines || [], Ci = it.circles || [], P = it.points || [];
        for (let k = 0; k + 3 < L.length; k += 4) { add(L[k], L[k + 1]); add(L[k + 2], L[k + 3]); }
        for (let k = 0; k + 2 < Ci.length; k += 3) { add(Ci[k] - Ci[k + 2], Ci[k + 1] - Ci[k + 2]); add(Ci[k] + Ci[k + 2], Ci[k + 1] + Ci[k + 2]); }
        for (let k = 0; k + 1 < P.length; k += 2) add(P[k], P[k + 1]);
        return x0 <= x1 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
      }
      /** Roi.getType of an item: RECTANGLE 0, OVAL 1, POLYGON 2, FREEROI 3, LINE 5, POLYLINE 6, FREELINE 7, ANGLE 8, COMPOSITE 9, POINT 10. */
      function typeOfItem(it) {
        if (!it) return -1;
        if (it.kind === 'text' || it.kind === 'rect') return 0;
        if (it.kind === 'marker') return 10;
        if (it.kind === 'shapes') return 9;
        const r = it.roi;
        if (r.ijShape) return 9;   // a ShapeRoi of Overlay.drawRect / drawEllipse
        switch (r.type) {
          case 'rect': return 0;
          case 'oval': return 1;
          case 'polygon': return r.rotRect ? 2 : 2;
          case 'freehand': return r.ellipse ? 3 : 3;
          case 'traced': return 4;
          case 'line': return 5;
          case 'polyline': return 6;
          case 'freeline': return 7;
          case 'angle': return 8;
          case 'mask': return 9;
          case 'point': return 10;
          default: return -1;
        }
      }
      /** Roi.getFloatBounds of an item (a line: the box of its end points; a point set: the box of its points). */
      function boundsOfItem(it) {
        if (!it) return null;
        if (it.kind === 'shapes') return shapesBounds(it);
        const roi = roiOfItem(it);
        if (!roi) return null;
        switch (roi.type) {
          case 'rect': case 'oval': case 'mask': return { x: roi.x, y: roi.y, w: roi.w, h: roi.h };
          case 'line': return { x: Math.min(roi.x1, roi.x2), y: Math.min(roi.y1, roi.y2), w: Math.abs(roi.x2 - roi.x1), h: Math.abs(roi.y2 - roi.y1) };
          default: {
            let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
            for (const p of roi.points || []) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
            return x0 <= x1 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
          }
        }
      }
      /** Overlay.contains(roi, x, y): a line is the 10-pixel-wide polygon around it (Line.getFloatPolygon(10)). */
      function itemContains(it, x, y) {
        if (it.kind === 'shapes') { const b = shapesBounds(it); return !!b && x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h; }
        const roi = roiOfItem(it);
        if (!roi) return false;
        if (roi.type === 'line') {
          const dx = roi.x2 - roi.x1, dy = roi.y2 - roi.y1, len = Math.hypot(dx, dy);
          if (!(len > 0)) return false;
          const t = ((x - roi.x1) * dx + (y - roi.y1) * dy) / (len * len);
          if (t < 0 || t > 1) return false;
          const d = Math.abs((x - roi.x1) * dy - (y - roi.y1) * dx) / len;
          return d <= 5;
        }
        if (roi.type === 'point') return roi.points.some((p) => Math.floor(p[0]) === x && Math.floor(p[1]) === y);
        if (roi.type === 'polyline' || roi.type === 'angle' || roi.type === 'freeline') {
          const b = boundsOfItem(it);
          return !!b && x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h;
        }
        return IJRoi().contains(roi, x, y);
      }
      /** An overlay item from the selection (Roi → overlay element), with ImageJ's style arguments. */
      function itemOfSelection(roi, style) {
        if (roi.text && typeof roi.text === 'object' && roi.type === 'rect') {
          const t = roi.text;
          const font = { name: t.font || 'SansSerif', size: t.size || 12, style: t.style | 0 };
          const it = { kind: 'text', x: t.justification === 'center' ? roi.x + roi.w / 2 : t.justification === 'right' ? roi.x + roi.w : roi.x, y: roi.y,
            text: String(t.text), size: font.size, color: (style && style.stroke) || t.color || '#ffffff', bold: !!(font.style & BOLD),
            serif: familyOf(font.name) === 'serif', align: t.justification || 'left' };
          if (roi.position) it.position = roi.position;
          return it;
        }
        const clean = Object.assign({}, roi);
        const it = { kind: 'roi', roi: clean, stroke: (style && style.stroke) || roi.stroke || null, width: style && style.width !== undefined ? style.width : (roi.strokeWidth || 0),
          fill: (style && style.fill) || roi.fill || null };
        if (typeof roi.name === 'string' && roi.name) it.name = roi.name;
        if (roi.position) it.position = roi.position;
        return it;
      }

      /** Functions.addRoi: to the image's overlay, else to the offscreen one; the drawing colour and line width of the processor. */
      async function addRoi(f, M, item) {
        const g = G(M);
        if (M.draw && Array.isArray(M.draw.color)) { if (item.kind === 'text') item.color = cssOf(M.draw.color); else item.stroke = cssOf(M.draw.color); }
        if (item.kind === 'roi' || item.kind === 'shapes') item.width = strokeWidthOf(M);
        const im = imageOf(f, M);
        const rec = await ovOf(M, im.docId);
        if (rec.has) { rec.items.push(item); ovWrite(M, im.docId, rec, { items: true }); return; }
        if (!g.offscreen) g.offscreen = [];
        g.offscreen.push(item);
      }
      /** Functions.addDrawingToOverlay: the pending path becomes one element. */
      async function flushPath(f, M) {
        const g = G(M);
        if (!g.path) return;
        const lines = g.path;
        g.path = null; g.pen = null;
        if (lines.length) await addRoi(f, M, { kind: 'shapes', lines, stroke: null, width: 0 });
      }
      /** imp.setOverlay(items): the list becomes the image's overlay, shown. */
      async function setOverlay(M, docId, items) {
        const rec = await ovOf(M, docId);
        rec.items = items; rec.has = true; rec.empty = items.length === 0; rec.visible = true;
        ovWrite(M, docId, rec);
      }

      const fr = Math.fround;
      const num = (v) => (typeof v === 'number' ? v : Number(v));
      const rint = (v) => Math.round(v);   // Math.round of Java for the values here (float casts of drawRect / drawEllipse)

      // Overlay.addSelection([stroke[, width[, fill]]]) — optional parentheses, ImageJ's own argument walk
      function* addSelectionArgs(f) {
        const it = f.interp;
        const out = { stroke: null, width: NaN, fill: null };
        if (it.nextToken() === LP) {
          it.getLeftParen();
          if (f.isStringArg()) {
            out.stroke = yield* f.getString();
            if (it.nextToken() === COMMA) {
              it.getComma();
              out.width = yield* it.getExpression();
              if (it.nextToken() === COMMA) { it.getComma(); out.fill = yield* f.getString(); }
            }
          }
          it.getRightParen();
        }
        return out;
      }
      function addSelectionArgs$s(f) {
        const it = f.interp;
        const out = { stroke: null, width: NaN, fill: null };
        if (it.nextToken() === LP) {
          it.getLeftParen();
          if (f.isStringArg()) {
            out.stroke = f.getString$s();
            if (it.nextToken() === COMMA) {
              it.getComma();
              out.width = it.getExpression$s();
              if (it.nextToken() === COMMA) { it.getComma(); out.fill = f.getString$s(); }
            }
          }
          it.getRightParen();
        }
        return out;
      }
      async function addSelection(f, M, a) {
        const im = imageOf(f, M);
        const roi = KIT.selectionOf(M, im.docId);
        if (!roi) throw KIT.macroError('No selection');
        const g = G(M);
        const rec = await ovOf(M, im.docId);
        if (g.offscreen) { rec.items = g.offscreen; g.offscreen = null; rec.has = true; rec.visible = true; }
        const style = {};
        // roi.setFillColor(null); roi.setStrokeColor(Colors.decode(strokeColor, Color.black))
        if (a.stroke !== null && a.stroke !== '') { style.fill = null; const c = decodeColor(KIT, a.stroke, { rgb: [0, 0, 0], alpha: 255 }); style.stroke = cssOpaque(c); }
        if (!Number.isNaN(a.width)) style.width = a.width;
        if (a.fill !== null && a.fill !== '') { const c = decodeColor(KIT, a.fill, { rgb: [0, 0, 0], alpha: 255 }); style.fill = cssRgba(c); }
        const item = itemOfSelection(roi, style);
        if (style.fill === null && 'fill' in style) item.fill = null;
        if (item.kind === 'roi' && item.fill && item.fill.length === 7) item.fill += 'ff';
        rec.items.push(item); rec.has = true;
        ovWrite(M, im.docId, rec);
        return null;
      }

      const OVERLAY = {
        // ── drawing (Functions.overlayMoveTo / LineTo / DrawLine / DrawRectOrEllipse / DrawString, addDrawing)
        moveTo: { sig: 'nn', sync: (f, a, M) => { imageOf(f, M); const g = G(M); if (!g.path) g.path = []; g.pen = [fr(a[0]), fr(a[1])]; return null; } },
        lineTo: { sig: 'nn', sync: (f, a, M) => {
          imageOf(f, M);
          const g = G(M);
          if (!g.path) { g.path = []; g.pen = [0, 0]; }
          if (!g.pen) g.pen = [0, 0];
          const x = fr(a[0]), y = fr(a[1]);
          g.path.push(g.pen[0], g.pen[1], x, y); g.pen = [x, y];
          return null;
        } },
        drawLine: { sig: 'nnnn', sync: (f, a, M) => {
          imageOf(f, M);
          const g = G(M);
          if (!g.path) g.path = [];
          g.path.push(fr(a[0]), fr(a[1]), fr(a[2]), fr(a[3])); g.pen = [fr(a[2]), fr(a[3])];
          return null;
        } },
        drawRect: { sig: 'nnnn', async: async (f, a, M) => {
          await flushPath(f, M);
          await addRoi(f, M, { kind: 'roi', roi: { type: 'rect', x: rint(a[0]), y: rint(a[1]), w: rint(a[2]), h: rint(a[3]), ijShape: true }, stroke: null, width: 0, fill: null });
          return null;
        } },
        drawEllipse: { sig: 'nnnn', async: async (f, a, M) => {
          await flushPath(f, M);
          await addRoi(f, M, { kind: 'roi', roi: { type: 'oval', x: rint(a[0]), y: rint(a[1]), w: rint(a[2]), h: rint(a[3]), ijShape: true }, stroke: null, width: 0, fill: null });
          return null;
        } },
        drawString: { sig: 'snn?n', async: async (f, a, M) => {
          await flushPath(f, M);
          const g = G(M);
          const font = g.font || DEFAULT_FONT;
          const text = String(a[0]);
          const x = Math.trunc(a[1]), y = Math.trunc(a[2]);
          // TextRoi(text, x, y, font): the drawString-compatible constructor, y = the bottom of the text
          const item = { kind: 'text', x, y: y - fontAscent(font), text, size: font.size, color: '#ffffff', bold: !!(font.style & BOLD),
            serif: familyOf(font.name) === 'serif', align: g.justification };
          await addRoi(f, M, item);
          return null;
        } },
        add: { sig: '', async: async (f, a, M) => { await flushPath(f, M); return null; } },
        show: { sig: '', async: async (f, a, M) => {
          await flushPath(f, M);
          const g = G(M);
          const im = imageOf(f, M);
          if (g.offscreen) { const items = g.offscreen; g.offscreen = null; await setOverlay(M, im.docId, items); return null; }
          const rec = await ovOf(M, im.docId);
          rec.visible = true;
          ovWrite(M, im.docId, rec, { visible: true });
          return null;
        } },
        hide: { sig: '', async: async (f, a, M) => {
          const im = imageOf(f, M);
          const rec = await ovOf(M, im.docId);
          rec.visible = false;
          ovWrite(M, im.docId, rec, { visible: true });
          return null;
        } },
        hidden: { sig: '', async: async (f, a, M) => { const im = imageOf(f, M); const rec = await ovOf(M, im.docId); return rec.has && !rec.visible ? 1 : 0; } },
        selectable: { sig: 'b', sync: () => null },
        remove: { sig: '', async: async (f, a, M) => {
          const im = imageOf(f, M);
          const rec = await ovOf(M, im.docId);
          G(M).offscreen = null;
          rec.items = []; rec.has = false; rec.empty = false; rec.visible = true;
          ovWrite(M, im.docId, rec);
          return null;
        } },
        clear: { sig: '', async: async (f, a, M) => {
          const im = imageOf(f, M);
          G(M).offscreen = null;
          const rec = await ovOf(M, im.docId);
          if (rec.has) { rec.items = []; rec.empty = true; ovWrite(M, im.docId, rec, { items: true }); }
          return null;
        } },
        paste: { sig: '', async: async (f, a, M) => {
          if (overlayClipboard === null) throw KIT.macroError('Overlay clipboard empty');
          await setOverlay(M, imageOf(f, M).docId, JSON.parse(JSON.stringify(overlayClipboard)));
          return null;
        } },
        pasteAndMerge: { sig: '', sync: () => null },
        drawLabels: { sig: 'b', async: async (f, a, M) => labelsChange(f, M, { show: !!a[0] }) },
        useNamesAsLabels: { sig: 'b', async: async (f, a, M) => labelsChange(f, M, { names: !!a[0] }) },
        size: { sig: '', async: async (f, a, M) => { const im = imageOf(f, M); const rec = await ovOf(M, im.docId); return rec.has ? rec.items.length : 0; } },
        getSize: { sig: '', async: async (f, a, M) => { const { rec } = await needOverlay(f, M); return rec.items.length; } },
        addSelection: { rawAsync: (f, M) => addSelection(f, M, addSelectionArgs$s(f)) },
        addRoi: { rawAsync: (f, M) => addSelection(f, M, addSelectionArgs$s(f)) },
        setPosition: { rawAsync: (f, M) => {
          const it = f.interp;
          it.getLeftParen();
          const n = Math.trunc(it.getExpression$s());
          let c = 0, z = 0, t = 0, nargs = 1;
          if (it.nextToken() === COMMA) { nargs = 3; c = n; it.getComma(); z = Math.trunc(it.getExpression$s()); it.getComma(); t = Math.trunc(it.getExpression$s()); }
          it.getRightParen();
          return (async () => {
            await flushPath(f, M);
            const g = G(M);
            const im = imageOf(f, M);
            const rec = await ovOf(M, im.docId);
            const list = rec.has ? rec.items : g.offscreen;
            if (!list) throw KIT.macroError('No overlay');
            if (!list.length) return null;
            const last = Object.assign({}, list[list.length - 1]);
            if (nargs === 1) last.position = n > 0 ? positionOfIndex(M, im.docId, n) : { c: 0, z: 0, t: 0 };
            else last.position = { c: Math.max(0, c), z: Math.max(0, z), t: Math.max(0, t) };
            if (last.kind === 'roi') last.roi = Object.assign({}, last.roi, { position: last.position });
            list[list.length - 1] = last;
            if (rec.has) ovWrite(M, im.docId, rec, { items: true });
            return null;
          })();
        } },
        setFillColor: { rawAsync: (f, M) => {
          const it = f.interp;
          it.getLeftParen();
          const col = readColor$s(f);
          it.getRightParen();
          return (async () => {
            const g = G(M);
            const im = imageOf(f, M);
            const rec = await ovOf(M, im.docId);
            const list = rec.has ? rec.items : g.offscreen;
            if (!list) throw KIT.macroError('No overlay');
            if (list.length) {
              const last = Object.assign({}, list[list.length - 1]);
              if (last.kind === 'roi') last.fill = cssRgba(col).length === 7 ? cssRgba(col) + 'ff' : cssRgba(col);
              else if (last.kind === 'text') last.background = cssOpaque(col);
              list[list.length - 1] = last;
              if (rec.has) ovWrite(M, im.docId, rec, { items: true });
            }
            return null;
          })();
        } },
        indexAt: { sig: 'nn', async: async (f, a, M) => {
          const x = Math.trunc(a[0]), y = Math.trunc(a[1]);
          const im = imageOf(f, M);
          const rec = await ovOf(M, im.docId);
          if (!rec.has) return -1;
          for (let i = rec.items.length - 1; i >= 0; i--) if (itemContains(rec.items[i], x, y)) return i;
          return -1;
        } },
        getType: { sig: 'n', async: async (f, a, M) => {
          const index = Math.trunc(a[0]);
          const im = imageOf(f, M);
          const rec = await ovOf(M, im.docId);
          if (!rec.has || index === -1) return -1;
          checkIndex(index, 0, rec.items.length - 1);
          return typeOfItem(rec.items[index]);
        } },
        copy: { sig: '', async: async (f, a, M) => { const { rec } = await needOverlay(f, M); overlayClipboard = JSON.parse(JSON.stringify(rec.items)); return null; } },
        update: { sig: 'n', async: async (f, a, M) => {
          const { im, rec } = await needOverlay(f, M);
          const index = Math.trunc(a[0]);
          checkIndex(index, 0, rec.items.length - 1);
          const roi = KIT.selectionOf(M, im.docId);
          if (roi) { rec.items[index] = itemOfSelection(roi, null); ovWrite(M, im.docId, rec, { items: true }); }
          return null;
        } },
        removeSelection: { sig: 'n', async: async (f, a, M) => removeAt(f, M, Math.trunc(a[0])) },
        removeRoi: { sig: 'n', async: async (f, a, M) => removeAt(f, M, Math.trunc(a[0])) },
        activateSelection: { sig: 'n', async: async (f, a, M) => activate(f, M, Math.trunc(a[0])) },
        activateSelectionAndWait: { sig: 'n', async: async (f, a, M) => activate(f, M, Math.trunc(a[0])) },
        activateRoi: { sig: 'n', async: async (f, a, M) => activate(f, M, Math.trunc(a[0])) },
        moveSelection: { sig: 'nnn', async: async (f, a, M) => {
          const { im, rec } = await needOverlay(f, M);
          const index = Math.trunc(a[0]);
          checkIndex(index, 0, rec.items.length - 1);
          const b = boundsOfItem(rec.items[index]);
          if (!b) return null;
          rec.items[index] = translateItem(rec.items[index], Math.trunc(a[1]) - b.x, Math.trunc(a[2]) - b.y);
          ovWrite(M, im.docId, rec, { items: true });
          return null;
        } },
        measure: { sig: '', async: async (f, a, M) => {
          const { im, rec } = await needOverlay(f, M);
          // Overlay.measure: a new table, one Analyzer.measure per element with the element as the selection; in a macro it is the Results
          await runCmd(M, 'Clear Results', '');
          for (const it of rec.items) {
            const roi = roiOfItem(it, M);
            if (!roi) continue;
            KIT.setSelectionOf(M, im.docId, roi);
            await runCmd(M, 'Measure', '');
          }
          KIT.setSelectionOf(M, im.docId, null);
          return null;
        } },
        fill: { raw: function* (f, M) { yield* KIT.readArgs(f, 'x?x'); refuse(f, M, 'Overlay.fill'); }, raw$s: (f, M) => { KIT.readArgs$s(f, 'x?x'); refuse(f, M, 'Overlay.fill'); } },
        flatten: { sig: '', async: async (f, a, M) => { await needOverlay(f, M); await runCmd(M, 'Flatten', ''); return null; } },
        setLabelFontSize: { sig: 'n?s', async: async (f, a, M) => {
          const { rec, im } = await needOverlay(f, M);
          const o = a.length > 1 ? String(a[1]).toLowerCase() : '';
          rec.labels = Object.assign({}, rec.labels || {}, { fontSize: Math.trunc(a[0]), scale: o.indexOf('scale') >= 0, bold: o.indexOf('bold') >= 0,
            background: o.indexOf('back') >= 0, show: true });
          ovWrite(M, im.docId, rec, { labels: true });
          return null;
        } },
        setLabelColor: { rawAsync: (f, M) => {
          const it = f.interp;
          it.getLeftParen();
          const col = readColor$s(f);
          let back = false;
          if (it.nextToken() === COMMA) { it.getComma(); readColor$s(f); back = true; }
          it.getRightParen();
          return (async () => {
            const { rec, im } = await needOverlay(f, M);
            rec.labels = Object.assign({}, rec.labels || {}, { color: cssOpaque(col), show: true }, back ? { background: true } : null);
            ovWrite(M, im.docId, rec, { labels: true });
            return null;
          })();
        } },
        setStrokeColor: { rawAsync: (f, M) => {
          const it = f.interp;
          it.getLeftParen();
          const col = readColor$s(f);
          it.getRightParen();
          return (async () => {
            const { rec, im } = await needOverlay(f, M);
            rec.items = rec.items.map((x) => (x.kind === 'text' ? Object.assign({}, x, { color: cssOpaque(col) }) : Object.assign({}, x, { stroke: cssOpaque(col) })));
            ovWrite(M, im.docId, rec, { items: true });
            return null;
          })();
        } },
        setStrokeWidth: { sig: 'n', async: async (f, a, M) => {
          const { rec, im } = await needOverlay(f, M);
          rec.items = rec.items.map((x) => (x.kind === 'roi' || x.kind === 'shapes' ? Object.assign({}, x, { width: a[0] }) : x));
          ovWrite(M, im.docId, rec, { items: true });
          return null;
        } },
        removeRois: { sig: 's', async: async (f, a, M) => {
          const { rec, im } = await needOverlay(f, M);
          const name = String(a[0]);
          rec.items = rec.items.filter((x) => !(x.name === name || (x.roi && x.roi.name === name)));
          ovWrite(M, im.docId, rec, { items: true });
          return null;
        } },
        getBounds: { sig: 'nvvvv', async: async (f, a, M) => {
          const { rec } = await needOverlay(f, M);
          const index = Math.trunc(a[0]);
          const it = index >= 0 && index < rec.items.length ? rec.items[index] : null;
          const b = boundsOfItem(it);
          if (!b) return null;
          a[1].setValue(b.x); a[2].setValue(b.y); a[3].setValue(b.w); a[4].setValue(b.h);
          return null;
        } },
        cropAndSave: { raw: function* (f, M) { yield* KIT.readArgs(f, 'ss'); refuse(f, M, 'Overlay.cropAndSave'); }, raw$s: (f, M) => { KIT.readArgs$s(f, 'ss'); refuse(f, M, 'Overlay.cropAndSave'); } },
        xor: { sig: 'a', async: async (f, a, M) => {
          const { im, rec } = await needOverlay(f, M);
          const sd = KIT.stackDims(M, im.docId);
          const W = sd.W, H = sd.H;
          const acc = new Uint8Array(W * H);
          for (const v of a[0]) {
            const i = Math.trunc(v);
            checkIndex(i, 0, rec.items.length - 1);
            const roi = roiOfItem(rec.items[i], M);
            if (!roi || !IJRoi().isArea(roi)) continue;
            const m = IJRoi().mask(roi, W, H);
            for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.data[y * m.w + x]) acc[(m.y + y) * W + m.x + x] ^= 1;
          }
          const out = IJRoi().fromMask(acc, W, H);
          KIT.setSelectionOf(M, im.docId, out || null);
          return null;
        } }
      };
      function readColor$s(f) {
        // Functions.getColor: a name or "#rrggbb" string, or a number (an RGB int), else ImageJ's error
        const it = f.interp;
        if (f.isStringArg()) {
          const s = f.getString$s();
          const c = decodeColor(KIT, s, null);
          if (!c) it.error("'red', 'green', or '#0000ff' etc. expected");
          return c;
        }
        const v = Math.trunc(it.getExpression$s());
        return { rgb: [(v >>> 16) & 255, (v >>> 8) & 255, v & 255], alpha: 255 };
      }
      function positionOfIndex(M, docId, n) {
        const sd = KIT.stackDims(M, docId);
        const p = root.IJStack.position(sd, n);
        // Roi.setPosition(n) on a plain stack keeps n; on a hyperstack ImageJ converts it to (c, z, t)
        return { c: (p.c | 0) + 1, z: (p.z | 0) + 1, t: (p.t | 0) + 1, n };
      }
      function translateItem(it, dx, dy) {
        const out = Object.assign({}, it);
        if (it.kind === 'roi') out.roi = IJRoi().translate(it.roi, dx, dy);
        else if (it.kind === 'text' || it.kind === 'rect' || it.kind === 'marker') { out.x = it.x + dx; out.y = it.y + dy; }
        else if (it.kind === 'shapes') {
          out.lines = (it.lines || []).map((v, i) => v + (i % 2 ? dy : dx));
          out.points = (it.points || []).map((v, i) => v + (i % 2 ? dy : dx));
          out.circles = (it.circles || []).map((v, i) => v + (i % 3 === 0 ? dx : i % 3 === 1 ? dy : 0));
        }
        return out;
      }
      async function removeAt(f, M, index) {
        const { im, rec } = await needOverlay(f, M);
        checkIndex(index, 0, rec.items.length - 1);
        rec.items.splice(index, 1);
        ovWrite(M, im.docId, rec, { items: true });
        return null;
      }
      async function activate(f, M, index) {
        const { im, rec } = await needOverlay(f, M);
        checkIndex(index, 0, rec.items.length - 1);
        const it = rec.items[index];
        const roi = roiOfItem(it, M);
        if (!roi) return null;
        const sd = KIT.stackDims(M, im.docId);
        const size = sd.nC * sd.nZ * sd.nT;
        const pos = it.position || roi.position;
        if (size > 1 && pos) {
          // Functions.activateSelection: a hyperstack position (0 = keep the current one), else the stack slice of Roi.getPosition()
          const hyper = (sd.nC > 1 ? 1 : 0) + (sd.nZ > 1 ? 1 : 0) + (sd.nT > 1 ? 1 : 0) >= 2;
          const cur = M.E.getPosition(im.docId);
          if (hyper && (pos.c > 0 || pos.z > 0 || pos.t > 0) && !(pos.n > 0)) {
            const c = pos.c > 0 ? Math.min(pos.c, sd.nC) - 1 : cur.c, z = pos.z > 0 ? Math.min(pos.z, sd.nZ) - 1 : cur.z, t = pos.t > 0 ? Math.min(pos.t, sd.nT) - 1 : cur.t;
            M.E.setPosition(im.docId, sd.rgb ? { z, t } : { c, z, t });
          } else {
            const n = pos.n > 0 ? pos.n : (pos.c > 0 && !(pos.z > 0) && !(pos.t > 0) ? pos.c : 0);
            if (n > 0) { const p = root.IJStack.position(sd, Math.min(size, n)); M.E.setPosition(im.docId, sd.rgb ? { z: p.z, t: p.t } : p); }
          }
          M.P = null;
        }
        KIT.setSelectionOf(M, im.docId, roi);
        return null;
      }
      async function labelsChange(f, M, change) {
        const im = imageOf(f, M);
        const rec = await ovOf(M, im.docId);
        if (!rec.has) return null;
        rec.labels = Object.assign({}, rec.labels || {}, change);
        ovWrite(M, im.docId, rec, { labels: true });
        return null;
      }
      /** run(name, options) through the page, as Functions.doRun does (a status other than ok stops the macro with its text). */
      async function runCmd(M, name, options) {
        const r = await KIT.rpc(M, 'run', { name, options, vars: {}, current: M.current, alt: false, shift: false, rgbWeights: null });
        M.P = null;
        if (r && r.current !== undefined && r.current !== null) M.current = r.current;
        if (r && r.status === 'ok') return r;
        if (r && r.status === 'cancelled') throw new C.MacroCancel('abort');
        throw KIT.macroError(r && typeof r.text === 'string' && r.text ? r.text : 'Unrecognized command: "' + name + '"');
      }
      KIT.defNamespace('num', 'Overlay', OVERLAY, 'Unrecognized function name');
      overlayReader = (M, docId) => ovOf(M, docId);

      // ──────────────────────────── text into images ────────────────────────────
      // setFont(name, size[, style]) / setFont("user")
      KIT.defSync('do', 'setFont', 's?ns', (f, a, M) => {
        const g = G(M);
        let name = String(a[0]), size = 0, style = 0;
        if (name === 'user') {
          if (a.length > 1) f.interp.error("')' expected");
          name = USER_FONT.name; size = USER_FONT.size; style = USER_FONT.style; g.antialiased = true;
        } else {
          if (a.length < 2) f.interp.error("',' expected");
          size = Math.trunc(a[1]);
          g.antialiased = size >= 14;
          if (a.length > 2) {
            const s = String(a[2]).toLowerCase();
            if (s.indexOf('bold') >= 0) style += BOLD;
            if (s.indexOf('italic') >= 0) style += ITALIC;
            if (s.indexOf('nonscal') >= 0) g.nonScalable = true;
            if (s.indexOf('anti') >= 0) g.antialiased = true;
            if (s.indexOf('non-') >= 0 || s.indexOf('no-') >= 0) g.antialiased = false;
          }
        }
        g.font = { name, size, style };
        KIT.write(M, 'font.set', { name, size, style: style === 3 ? 'bold italic' : style === 2 ? 'italic' : style === 1 ? 'bold' : 'plain', antialiased: g.antialiased,
          justification: g.justification });
        return null;
      });
      KIT.defSync('do', 'setJustification', 's', (f, a, M) => {
        const s = String(a[0]).toLowerCase();
        G(M).justification = s === 'center' ? 'center' : s === 'right' ? 'right' : 'left';
        return null;
      });
      KIT.defSync('num', 'getStringWidth', 's', (f, a, M) => { imageOf(f, M); return stringWidth(fontOf(M), a[0]); });
      // drawString(text, x, y[, background]): the text in the foreground colour, ImageProcessor.drawString's placement
      LANG_drawString();
      function LANG_drawString() {
        KIT.defSync('do', 'drawString', 'snn?x', (f, a, M) => {
          const text = String(a[0]);
          const x = Math.trunc(a[1] + 0.5), y = Math.trunc(a[2] + 0.5);
          imageOf(f, M);
          const g = G(M);
          const mask = textMask(fontOf(M), text, x, y, g.justification);
          if (!mask) { f.interp.error(tr(M, 'err.macRefused', { command: 'drawString', reason: tr(M, 'err.macReasonNotYet') })); return null; }
          if (typeof M.fillMask !== 'function') { f.interp.error(tr(M, 'err.macNotInBrowser', { name: 'drawString' })); return null; }
          if (a.length > 3) {
            // ip.drawString(s, x, y, background): the box of the text is filled with the background first
            const bg = typeof a[3] === 'object' && a[3] && 's' in a[3] ? decodeColor(KIT, a[3].s, null) : null;
            if (bg && typeof M.fillMask === 'function') {
              const font = fontOf(M);
              const lines = text.split('\n');
              const w = Math.max(...lines.map((l) => stringWidth(font, l)));
              const left = g.justification === 'center' ? x - Math.trunc(w / 2) : g.justification === 'right' ? x - w : x;
              const box = { x: left, y: y - fontHeight(font) * lines.length, w, h: fontHeight(font) * lines.length };
              const data = new Uint8Array(Math.max(0, box.w * box.h)).fill(1);
              M.fillMask(f, Object.assign(box, { data }), { color: bg.rgb });
            }
          }
          M.fillMask(f, mask);
          return null;
        });
      }
      // makeText(text, x, y): a TextRoi selection (selectionType 0), its box from the font
      KIT.defSync('do', 'makeText', 'snn', (f, a, M) => {
        const im = imageOf(f, M);
        const g = G(M);
        const font = g.font || DEFAULT_FONT;
        const text = String(a[0]);
        const lines = text.split('\n');
        const w = Math.max(12, Math.max(...lines.map((l) => stringWidth(font, l))) + 2);
        const h = fontHeight(font) * lines.length + 2;
        KIT.setSelectionOf(M, im.docId, { type: 'rect', x: Math.trunc(a[1]), y: Math.trunc(a[2]), w, h,
          text: { text, font: font.name, size: font.size, style: font.style, justification: 'left', antialiased: g.font ? g.antialiased : true } });
        return null;
      });

      // ──────────────────────────── newImage(…, "… label", c, z, t): HyperStackMaker.labelHyperstack ────────────────────────────
      KIT.hook('newImage.label', (x) => {
        const items = [];
        const v = labelHyperstack(x, items);
        if (v === true) { const g = G(x.M); (g.labelOverlays = g.labelOverlays || []).push({ name: x.image.name, items }); }
        return v;
      });

      // ──────────────────────────── Plot.* ────────────────────────────
      installPlot(KIT, G, tr, notYet, runCmd, refuse);
      // ──────────────────────────── Fit.* ────────────────────────────
      installFit(KIT, G, tr, notYet, refuse);
    }
  };

  // ════════════════════════════════════════ labelHyperstack ════════════════════════════════════════
  /* HyperStackMaker.labelHyperstack(imp) of 1.54p, on the planes before the document exists: every slice cleared to black above
   * y 30 and below y 55, its "c=001, z=001, t=001, i=0001" text (SansSerif 24, white; on RGB the channel's composite colour) drawn
   * at (5, 57), and on a non-RGB image four 20 × 20 boxes holding c, z, t and i as values with a white outline; the slice label is
   * "c,z,t" in quotes. The overlay of TextRois ImageJ adds is set when the macro first reads the new image's overlay (the document does not
   * exist when the hook runs). */
  const COMPOSITE_RGB = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255], [0, 255, 255], [255, 0, 255], [255, 255, 0]];
  function labelHyperstack(x, overlay) {
    const { image, nC, nZ, nT } = x;
    const W = image.width, H = image.height, rgb = !!image.rgb, bd = image.bitDepth;
    const font = { name: 'SansSerif', size: 24, style: 0 };
    const white = bd === 8 ? 255 : bd === 16 ? 65535 : 1;
    const n = nC * nZ * nT;
    const hyper = (nC > 1 ? 1 : 0) + (nZ > 1 ? 1 : 0) + (nT > 1 ? 1 : 0) >= 2 && image.hyperstack !== false;
    const pad = (v, k) => String(v).padStart(k, '0');
    const labels = new Array(n);
    // every plane gets its own array: the fill shares one plane between slices
    const planeOf = (ci, pi) => {
      const ch = image.channels[ci];
      const cur = ch.planes[pi];
      const copy = cur.slice();
      ch.planes[pi] = copy;
      return copy;
    };
    let channel = 1, slice = 1, frame = 1;
    for (let i = 1; i <= n; i++) {
      labels[i - 1] = '"' + channel + ',' + slice + ',' + frame + '"';
      const pi = (frame - 1) * nZ + (slice - 1);
      const text = hyper ? 'c=' + pad(channel, 3) + ', z=' + pad(slice, 3) + ', t=' + pad(frame, 3) + ', i=' + pad(i, 4) : pad(i, 4);
      const mask = textMask(font, text, 5, 57, 'left');
      if (!mask) return undefined;
      const targets = rgb ? [0, 1, 2].map((k) => planeOf(k, pi)) : [planeOf(channel - 1, pi)];
      const color = rgb ? (channel <= COMPOSITE_RGB.length ? COMPOSITE_RGB[channel - 1] : [255, 255, 255]) : null;
      const fillRect = (x0, y0, w, h, valueOf) => {
        for (let yy = Math.max(0, y0); yy < Math.min(H, y0 + h); yy++) for (let xx = Math.max(0, x0); xx < Math.min(W, x0 + w); xx++) {
          targets.forEach((p, k) => { p[yy * W + xx] = valueOf(k); });
        }
      };
      fillRect(0, 0, W, 30, () => 0);
      fillRect(0, 55, W, H - 55, () => 0);
      for (let yy = 0; yy < mask.h; yy++) for (let xx = 0; xx < mask.w; xx++) {
        if (!mask.data[yy * mask.w + xx]) continue;
        const X = mask.x + xx, Y = mask.y + yy;
        if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        targets.forEach((p, k) => { p[Y * W + X] = rgb ? color[k] : white; });
      }
      // TextRoi(5, yloc - 28, text, SansSerif 24), white, at the slice's position
      if (overlay) overlay.push({ kind: 'text', x: 5, y: 2, text, size: 24, color: '#ffffff', bold: false, serif: false, align: 'left',
        position: hyper || nC > 1 ? { c: channel, z: slice, t: frame } : { c: 0, z: 0, t: 0, n: i } });
      if (!rgb) {
        const size = 20, yloc = 60;
        const box = (bx, v) => {
          fillRect(bx, yloc, size, size, () => (bd === 32 ? v : Math.min(v, white)));
          // ip.drawRect(x, y, w, h): the outline of the box, w × h pixels
          fillRect(bx, yloc, size, 1, () => white); fillRect(bx, yloc + size - 1, size, 1, () => white);
          fillRect(bx, yloc, 1, size, () => white); fillRect(bx + size - 1, yloc, 1, size, () => white);
        };
        box(size, channel); box(size * 3, slice); box(size * 5, frame); box(size * 7, i);
      }
      channel++;
      if (channel > nC) { channel = 1; slice++; if (slice > nZ) { slice = 1; frame++; if (frame > nT) frame = 1; } }
    }
    // the help text of a non-RGB hyperstack, on c=0, z=1, t=1 (TextRoi(25, 90, msg, SansSerif 14 / 12))
    if (overlay && hyper && !rgb) overlay.push({ kind: 'text', x: 25, y: 90, size: W > 399 ? 14 : 12, color: '#ffffff', bold: false, serif: false, align: 'left',
      text: ['Press shift-z (Image>Color>Channels Tool)', 'to open the "Channels" window, which will', 'allow you switch to composite color mode',
        'and to enable/disable channels.', ''].join('\n'),
      position: { c: 0, z: 1, t: 1 } });
    image.labels = labels;
    return true;
  }

  // ════════════════════════════════════════ Plot.* ════════════════════════════════════════
  const LINE = 2, CIRCLE = 0, X_SHAPE = 1, BOX = 3, TRIANGLE = 4, CROSS = 5, DOT = 6, CONNECTED = 7, DIAMOND = 8, FILLED = 10, BAR = 11, SEP_BAR = 12;
  const SHAPE_NAMES = { 0: 'circle', 1: 'x', 2: 'line', 3: 'box', 4: 'triangle', 5: 'cross', 6: 'dot', 7: 'connected circle', 8: 'diamond', 10: 'filled', 11: 'bar', 12: 'separated bar' };
  /** Plot.toShape(str) of 1.54p. */
  function toShape(str) {
    const s = String(str).toLowerCase();
    if (s.indexOf('curve') >= 0 || s.indexOf('line') >= 0) return LINE;
    if (s.indexOf('connected') >= 0) return CONNECTED;
    if (s.indexOf('filled') >= 0) return FILLED;
    if (s.indexOf('circle') >= 0) return CIRCLE;
    if (s.indexOf('box') >= 0) return BOX;
    if (s.indexOf('triangle') >= 0) return TRIANGLE;
    if (s.indexOf('cross') >= 0 || s.indexOf('+') >= 0) return CROSS;
    if (s.indexOf('diamond') >= 0) return DIAMOND;
    if (s.indexOf('dot') >= 0) return DOT;
    if (s.indexOf('xerror') >= 0) return -2;
    if (s.indexOf('error') >= 0) return -1;
    if (s.indexOf('x') >= 0) return X_SHAPE;
    if (s.indexOf('separate') >= 0) return SEP_BAR;
    if (s.indexOf('bar') >= 0) return BAR;
    return CIRCLE;
  }
  const NO_ENLARGE = 0, USUALLY = 1, ALWAYS = 2;
  const DEFAULT_FRAME = { w: 600, h: 340 };   // PlotWindow.plotWidth / plotHeight (696 × 405 image with the margins)
  const MARGIN = { left: 75, right: 21, top: 17, bottom: 48 };   // the jar: getFrameBounds 75 17 w h, image = frame + 96 × 65

  function newPlot(title, xLabel, yLabel) {
    return { title, xLabel, yLabel, objects: [], labels: [], legend: null, color: '#000000', color2: null, lineWidth: 1,
      frame: Object.assign({}, DEFAULT_FRAME), current: [NaN, 0, NaN, 0], defaults: [NaN, 0, NaN, 0], drawn: false, logX: false, logY: false,
      background: null, enlarge: null };
  }
  /** Plot.getMinAndMax(allObjects, both axes) with enlargeRange flags (Plot.java:2167-2315). */
  function minAndMax(plot, allObjects) {
    const mm = [Number.MAX_VALUE, -Number.MAX_VALUE, Number.MAX_VALUE, -Number.MAX_VALUE];
    const en = [0, 0, 0, 0];
    const one = (data, err, axis, suggested) => {
      let nMinEqual = 0, nMaxEqual = 0;
      const lo = axis, hi = axis + 1;
      for (let i = 0; i < data.length; i++) {
        let v1 = data[i], v2 = data[i];
        if (err && i < err.length) { v1 -= err[i]; v2 += err[i]; }
        if (v1 < mm[lo] && Number.isFinite(v1)) { mm[lo] = v1; nMinEqual = 1; en[lo] = suggested; if (suggested === 0 && ((i > 0 && i < data.length - 1) || v2 !== v1)) en[lo] = USUALLY; }
        else if (v1 === mm[lo]) nMinEqual++;
        if (v2 > mm[hi] && Number.isFinite(v1)) { mm[hi] = v2; nMaxEqual = 1; en[hi] = suggested; if (suggested === 0 && ((i > 0 && i < data.length - 1) || v2 !== v1)) en[hi] = USUALLY; }
        else if (v2 === mm[hi]) nMaxEqual++;
      }
      if (en[lo] === 0 && nMinEqual > 2 && nMinEqual * 10 > data.length) en[lo] = USUALLY;
      if (en[hi] === 0 && nMaxEqual > 2 && nMaxEqual * 10 > data.length) en[hi] = USUALLY;
      if (nMinEqual === data.length) en[lo] = ALWAYS;
      if (nMaxEqual === data.length) en[hi] = ALWAYS;
      if (nMinEqual > 0 && en[lo] < suggested) en[lo] = suggested;
      if (nMaxEqual > 0 && en[hi] < suggested) en[hi] = suggested;
    };
    for (const o of plot.objects) {
      if (o.type !== 'xy' || o.hidden) continue;
      const lineLike = o.shape === LINE || o.shape === FILLED;
      one(o.x, o.xe, 0, !lineLike || o.ye ? ALWAYS : NO_ENLARGE);
      if ((o.shape === BAR || o.shape === SEP_BAR) && o.x.length > 1) {
        const k = o.x.length;
        mm[0] -= 0.5 * Math.abs(o.x[1] - o.x[0]);
        mm[1] += 0.5 * Math.abs(o.x[k - 1] - o.x[k - 2]);
      }
      one(o.y, o.ye, 2, o.shape === DOT || o.xe ? ALWAYS : !lineLike ? USUALLY : NO_ENLARGE);
      if ((o.shape === BAR || o.shape === SEP_BAR) && mm[2] > 0 && mm[3] / mm[2] >= 2 && !plot.logY) mm[2] = 0;
      if (!allObjects) break;
    }
    if (mm[0] === Number.MAX_VALUE && mm[1] === -Number.MAX_VALUE) { mm[0] = plot.defaults[0]; mm[1] = plot.defaults[1]; }
    if (mm[2] === Number.MAX_VALUE && mm[3] === -Number.MAX_VALUE) { mm[2] = plot.defaults[2]; mm[3] = plot.defaults[3]; }
    return { mm, en };
  }
  /** Plot.enlargeRange (1.5 % of the range; 'usually' never crosses zero). */
  function enlarge(mm, en, plot) {
    for (let a = 0; a < 4; a += 2) {
      const log = a === 0 ? plot.logX : plot.logY;
      if (log) { mm[a] = Math.log10(mm[a]); mm[a + 1] = Math.log10(mm[a + 1]); }
      const range = mm[a + 1] - mm[a];
      const tmpMin = mm[a] - 0.015 * range;
      if (en[a] === USUALLY && !log) mm[a] = tmpMin * mm[a] <= 0 ? 0 : tmpMin;
      else if (en[a] === ALWAYS) mm[a] = tmpMin;
      const tmpMax = mm[a + 1] + 0.015 * range;
      if (en[a + 1] === USUALLY && !log) mm[a + 1] = tmpMax * mm[a + 1] <= 0 ? 0 : tmpMax;
      else if (en[a + 1] === ALWAYS) mm[a + 1] = tmpMax;
      if (log) { mm[a] = Math.pow(10, mm[a]); mm[a + 1] = Math.pow(10, mm[a + 1]); }
    }
  }
  /** Plot.getInitialMinAndMax when the plot is first drawn: the first data set only (compatibility rule of ImageJ). */
  function drawPlotLimits(plot) {
    if (plot.drawn) return;
    if (Number.isNaN(plot.defaults[0]) || Number.isNaN(plot.defaults[2])) {
      const { mm, en } = minAndMax(plot, false);
      const keep = plot.defaults.slice();
      if (!Number.isNaN(keep[0])) { mm[0] = keep[0]; mm[1] = keep[1]; en[0] = en[1] = 0; }
      if (!Number.isNaN(keep[2])) { mm[2] = keep[2]; mm[3] = keep[3]; en[2] = en[3] = 0; }
      enlarge(mm, en, plot);
      plot.defaults = mm;
    }
    plot.current = plot.defaults.slice();
    plot.drawn = true;
  }
  const PALETTE_NAMES = { black: '#000000', white: '#ffffff', red: '#ff0000', green: '#00ff00', blue: '#0000ff', cyan: '#00ffff', magenta: '#ff00ff',
    yellow: '#ffff00', orange: '#ffc800', pink: '#ffafaf', gray: '#808080', lightgray: '#c0c0c0', darkgray: '#404040' };
  /** The IJPlot spec of a plot (FINISH.md §5.2): what the page draws and keeps. */
  function specOf(plot) {
    const series = [];
    for (const o of plot.objects) {
      if (o.type !== 'xy' || o.hidden) continue;
      const kind = o.shape === BAR || o.shape === SEP_BAR ? 'bars' : o.shape === LINE || o.shape === FILLED ? 'line' : 'points';
      series.push({ kind, shape: SHAPE_NAMES[o.shape] || 'circle', x: Array.from(o.x), y: Array.from(o.y), color: o.color, color2: o.color2 || null,
        lineWidth: o.lineWidth, label: o.label || null, xe: o.xe ? Array.from(o.xe) : null, ye: o.ye ? Array.from(o.ye) : null });
    }
    const overlays = plot.objects.filter((o) => o.type === 'line').map((o) => ({ kind: 'line', x1: o.x1, y1: o.y1, x2: o.x2, y2: o.y2, color: o.color, normalized: !!o.normalized, width: o.lineWidth }));
    const spec = { title: plot.title, xLabel: plot.xLabel, yLabel: plot.yLabel, series, overlays,
      labels: plot.labels.map((l) => Object.assign({}, l)), legend: plot.legend ? Object.assign({}, plot.legend) : null,
      style: { frame: Object.assign({}, plot.frame), background: plot.background, logX: plot.logX, logY: plot.logY, ijColors: true } };
    if (plot.drawn) { spec.xRange = [plot.current[0], plot.current[1]]; spec.yRange = [plot.current[2], plot.current[3]]; }
    return spec;
  }
  /** A worker plot made from the values of a page plot window (plot.values), for Plot.* on a plot this run did not make. */
  function plotOfValues(r) {
    const p = newPlot(r.title || '', '', '');
    const series = Array.isArray(r.series) && r.series.length ? r.series : [{ label: null, x: r.x || [], y: r.y || [] }];
    for (const s of series) p.objects.push({ type: 'xy', shape: LINE, x: Array.from(s.x || [], Math.fround), y: Array.from(s.y || [], Math.fround), color: '#000000', lineWidth: 1, label: s.label || null });
    drawPlotLimits(p);
    p.fromPage = true;
    return p;
  }

  // the image a shown plot gives the macro (installPlot defines it, Fit.plot of installFit uses it too)
  const PLOT_IMAGE = { make: null };
  function installPlot(KIT, G, tr, notYet, runCmd, refuse) {
    const C = KIT.consts();
    const RP = C.RP, LP = C.LP, COMMA = C.COMMA;
    const err = (t) => KIT.macroError(t);
    const fround = Math.fround;
    const colorCss = (s) => {
      const c = KIT.colorOf(String(s));
      if (!c) return null;
      return '#' + c.map((v) => (v < 16 ? '0' : '') + v.toString(16)).join('');
    };
    function readColor$s(f) {
      const it = f.interp;
      if (f.isStringArg()) {
        const s = f.getString$s();
        const c = colorCss(s);
        if (!c) it.error("'red', 'green', or '#0000ff' etc. expected");
        return c;
      }
      const v = Math.trunc(it.getExpression$s());
      return '#' + [(v >>> 16) & 255, (v >>> 8) & 255, v & 255].map((x) => (x < 16 ? '0' : '') + x.toString(16)).join('');
    }
    /** The plot a member works on: the one under construction, else the last plot this run showed when it is still the front window,
     *  else the front plot window of the page (its values). */
    async function currentPlot(f, M) {
      const g = G(M);
      if (g.plot) return g.plot;
      if (g.shown && M.front && M.front.kind === 'plot' && (!M.front.title || M.front.title === g.shown.plot.title)) return g.shown.plot;
      if (g.shown && (!M.front || M.front.kind !== 'plot')) {
        // no front information from the page: the plot of this run stays the one Plot.* talks to
        if (!M.front) return g.shown.plot;
      }
      const r = await KIT.rpc(M, 'plot.values', { id: null });
      if (r && r.found) {
        const p = plotOfValues(r);
        p.id = r.id || null;
        return p;
      }
      throw err('No plot window and no plot under construction');
    }
    /** After a change of a shown plot: Plot.updateImage (the window is drawn again). */
    async function redraw(M, plot) {
      const g = G(M);
      if (plot === g.plot) return;
      const id = plot.id || (g.shown && g.shown.plot === plot ? g.shown.id : null);
      if (!id) return;
      await KIT.rpc(M, 'plot.show', { id, plot: specOf(plot), kind: 'macro' });
      if (g.shown && g.shown.plot === plot) await plotImageUpdate(M, plot);
    }
    async function show(M, plot) {
      drawPlotLimits(plot);
      const g = G(M);
      const r = await KIT.rpc(M, 'plot.show', { id: null, plot: specOf(plot), kind: 'macro' });
      plot.id = r && r.id ? r.id : null;
      g.shown = { id: plot.id, plot, docId: null };
      g.plot = null;
      g.shown.docId = await plotImageNew(M, plot);
    }
    // ImageJ's PlotWindow is an ImagePlus: after Plot.show the plot is the current image (getTitle, getWidth, close, saveAs, selectImage,
    // nImages see it). The Studio keeps its interactive plot window and gives the macro an image of the same pixels: the run's own document
    // (hidden, ephemeral: the page drops it when the run ends, the window stays), 8-bit grey when the plot has no colour (ImageJ's plot of
    // black on white is a ByteProcessor), RGB otherwise. Size = frame + margins (getFrameBounds 75 17 w h, image = frame + 96 × 65).
    function plotImageSize(plot) { return { w: plot.frame.w + MARGIN.left + MARGIN.right, h: plot.frame.h + MARGIN.top + MARGIN.bottom }; }
    async function plotPixels(M, plot) {
      const { w, h } = plotImageSize(plot);
      const free = typeof M.E.freeBytes === 'function' ? Number(M.E.freeBytes()) : Infinity;
      if (w * h * 7 > free) throw KIT.macroError(tr(M, 'err.macNoMemory'));
      const r = await KIT.rpc(M, 'plot.pixels', { plot: specOf(plot), width: w, height: h });
      const px = r && r.rgba;
      if (!px || px.length !== w * h * 4) return null;
      const n = w * h, R = new Uint8Array(n), Gp = new Uint8Array(n), B = new Uint8Array(n);
      let grey = true;
      for (let i = 0, k = 0; i < n; i++, k += 4) {
        // a transparent pixel (nothing drawn) is the white background of ImageJ's plot
        const a = px[k + 3];
        const rr = a ? px[k] : 255, gg = a ? px[k + 1] : 255, bb = a ? px[k + 2] : 255;
        R[i] = rr; Gp[i] = gg; B[i] = bb;
        if (rr !== gg || gg !== bb) grey = false;
      }
      return { w, h, grey, planes: grey ? [R] : [R, Gp, B] };
    }
    async function plotImageNew(M, plot) {
      const pic = await plotPixels(M, plot);
      if (!pic) return null;
      const title = String(plot.title || 'Plot');
      const display = { min: 0, max: 255, lut: 'Grays' };
      const image = pic.grey
        ? { name: title, width: pic.w, height: pic.h, bitDepth: 8, channels: [{ data: pic.planes[0], name: title, display }] }
        : { name: title, width: pic.w, height: pic.h, bitDepth: 8, rgb: true,
          channels: [{ data: pic.planes[0], name: 'Red' }, { data: pic.planes[1], name: 'Green' }, { data: pic.planes[2], name: 'Blue' }] };
      await M.commitAll();
      const prev = M.current;
      const info = M.E.createDoc(image, { hidden: true, ephemeral: true, provenance: { macro: { plot: true } } });
      if (!M.plotDocs) M.plotDocs = new Map();
      M.plotDocs.set(info.docId, { plotId: plot.id || null, prev });
      await KIT.adopt(M, info);
      M.front = { kind: 'plot', title };
      return info.docId;
    }
    PLOT_IMAGE.make = plotImageNew;
    /** A shown plot drawn again (a Plot.* member after Plot.show): its image takes the new pixels; another size or colour = a new image. */
    async function plotImageUpdate(M, plot) {
      const g = G(M);
      const id = g.shown && g.shown.docId;
      if (id === null || id === undefined || !M.images.has(id)) return;
      const pic = await plotPixels(M, plot);
      if (!pic) return;
      const sd = KIT.stackDims(M, id);
      if (sd.W === pic.w && sd.H === pic.h && !!sd.rgb === !pic.grey) {
        for (let c = 0; c < pic.planes.length; c++) M.writable(id, c, 0, 0, 1).data.set(pic.planes[c]);
        M.P = null;
        return;
      }
      const wasCurrent = M.current === id;
      const r = await KIT.rpc(M, 'image.close', { docIds: [id] });
      for (const x of (r && r.closed) || []) { M.images.delete(x); M.order = M.order.filter((y) => y !== x); if (M.plotDocs) M.plotDocs.delete(x); }
      const before = M.current;
      g.shown.docId = await plotImageNew(M, plot);
      if (!wasCurrent && before !== null && M.images.has(before)) { M.current = before; M.P = null; }
    }
    const arrOf = (a) => Array.from(a, fround);
    const member = (sig, fn) => ({ sig, async: fn });
    const PLOT = {
      create: { raw: null },
      getValues: member('VV', async (f, a, M) => {
        const g = G(M);
        let xs, ys;
        if (g.shown && !g.plot && (!M.front || (M.front.kind === 'plot' && M.front.title === g.shown.plot.title))) {
          const o = g.shown.plot.objects.find((x) => x.type === 'xy');
          xs = o ? o.x : []; ys = o ? o.y : [];
        } else {
          const r = await KIT.rpc(M, 'plot.values', { id: null });
          if (!r || !r.found) throw err('No plot or histogram window');
          xs = arrOf(r.x || []); ys = arrOf(r.y || []);
        }
        a[0].setArray(Array.from(xs, (v) => C.Variable.num(v)));
        a[1].setArray(Array.from(ys, (v) => C.Variable.num(v)));
        return null;
      }),
      showValues: { rawAsync: (f, M) => showValues(f, M, false) },
      showValuesWithLabels: { rawAsync: (f, M) => showValues(f, M, true) },
      setFrameSize: member('nn', async (f, a, M) => { const p = await currentPlot(f, M); p.frame = { w: Math.trunc(a[0]), h: Math.trunc(a[1]) }; await redraw(M, p); return null; }),
      setLimits: member('nnnn', async (f, a, M) => {
        const p = await currentPlot(f, M);
        setLimits(p, a[0], a[1], a[2], a[3]);
        await redraw(M, p);
        return null;
      }),
      setLimitsToFit: member('', async (f, a, M) => {
        const p = await currentPlot(f, M);
        const { mm, en } = minAndMax(p, true);
        enlarge(mm, en, p);
        p.current = mm; p.defaults = mm.slice();
        await redraw(M, p);
        return null;
      }),
      setLogScaleX: { rawAsync: (f, M) => logScale(f, M, 'logX') },
      setLogScaleY: { rawAsync: (f, M) => logScale(f, M, 'logY') },
      getLimits: member('vvvv', async (f, a, M) => {
        const p = await currentPlot(f, M);
        for (let i = 0; i < 4; i++) a[i].setValue(p.current[i]);
        return null;
      }),
      freeze: member('b', async (f, a, M) => { await currentPlot(f, M); return null; }),
      removeNaNs: member('', async (f, a, M) => {
        const p = await currentPlot(f, M);
        for (const o of p.objects) {
          if (o.type !== 'xy') continue;
          const keep = [];
          for (let i = 0; i < o.y.length; i++) if (!Number.isNaN(o.x[i]) && !Number.isNaN(o.y[i])) keep.push(i);
          o.x = keep.map((i) => o.x[i]); o.y = keep.map((i) => o.y[i]);
        }
        await redraw(M, p);
        return null;
      }),
      addLegend: member('s?s', async (f, a, M) => legend(f, M, a)),
      setLegend: member('s?s', async (f, a, M) => legend(f, M, a)),
      setStyle: member('ns', async (f, a, M) => {
        const p = await currentPlot(f, M);
        const index = Math.trunc(a[0]);
        if (index < 0 || index >= p.objects.length) throw err('Index out of bounds');
        // Plot.setStyle(index, "color1,color2,lineWidth,symbol[,hidden]")
        const parts = String(a[1]).split(',').map((s) => s.trim());
        const o = p.objects[index];
        if (parts[0]) { const c = colorCss(parts[0]); if (c) o.color = c; }
        if (parts.length > 1) o.color2 = parts[1] && parts[1].toLowerCase() !== 'none' ? colorCss(parts[1]) : null;
        if (parts.length > 2 && Number.isFinite(Number(parts[2]))) o.lineWidth = Number(parts[2]);
        if (parts.length > 3 && parts[3] && o.type === 'xy') o.shape = toShape(parts[3]);
        o.hidden = parts.slice(4).some((s) => s.toLowerCase() === 'hidden');
        await redraw(M, p);
        return null;
      }),
      makeHighResolution: member('sn?s', async (f, a, M) => {
        const p = await currentPlot(f, M);
        drawPlotLimits(p);
        const scale = Math.fround(a[1]);
        const w = Math.round((p.frame.w + MARGIN.left + MARGIN.right) * scale), h = Math.round((p.frame.h + MARGIN.top + MARGIN.bottom) * scale);
        const r = await KIT.rpc(M, 'plot.image', { plot: specOf(p), width: w, height: h, title: String(a[0]) });
        if (r && r.docId !== undefined && r.docId !== null && M.images.has(r.docId)) M.current = r.docId;
        M.P = null;
        return null;
      }),
      setColor: { rawAsync: (f, M) => {
        const it = f.interp;
        it.getLeftParen();
        const c1 = readColor$s(f);
        let c2 = null;
        if (it.nextToken() !== RP) { it.getComma(); c2 = readColor$s(f); }
        it.getRightParen();
        return (async () => { const p = await currentPlot(f, M); p.color = c1; p.color2 = c2; return null; })();
      } },
      setBackgroundColor: { rawAsync: (f, M) => {
        const it = f.interp;
        it.getLeftParen(); const c = readColor$s(f); it.getRightParen();
        return (async () => { const p = await currentPlot(f, M); p.background = c; await redraw(M, p); return null; })();
      } },
      setFontSize: member('n?s', async (f, a, M) => { const p = await currentPlot(f, M); p.fontSize = a[0]; await redraw(M, p); return null; }),
      setAxisLabelSize: member('n?s', async (f, a, M) => { const p = await currentPlot(f, M); p.axisLabelSize = a[0]; await redraw(M, p); return null; }),
      setXYLabels: member('ss', async (f, a, M) => { const p = await currentPlot(f, M); p.xLabel = String(a[0]); p.yLabel = String(a[1]); await redraw(M, p); return null; }),
      setFormatFlags: member('s', async (f, a, M) => {
        const p = await currentPlot(f, M);
        if (!/^[01]+$/.test(String(a[0]))) throw err('Plot format flags not binary');
        p.formatFlags = parseInt(String(a[0]), 2);
        await redraw(M, p);
        return null;
      }),
      useTemplate: { raw: function* (f, M) { yield* KIT.readArgs(f, 'x'); return refuse(f, M, 'Plot.useTemplate'); }, raw$s: (f, M) => { KIT.readArgs$s(f, 'x'); return refuse(f, M, 'Plot.useTemplate'); } },
      addFromPlot: { raw: function* (f, M) { yield* KIT.readArgs(f, 'xn'); return refuse(f, M, 'Plot.addFromPlot'); }, raw$s: (f, M) => { KIT.readArgs$s(f, 'xn'); return refuse(f, M, 'Plot.addFromPlot'); } },
      setOptions: member('s', async (f, a, M) => { const p = await currentPlot(f, M); p.options = String(a[0]); await redraw(M, p); return null; }),
      getFrameBounds: member('vvvv', async (f, a, M) => {
        const p = await currentPlot(f, M);
        a[0].setValue(MARGIN.left); a[1].setValue(MARGIN.top); a[2].setValue(p.frame.w); a[3].setValue(p.frame.h);
        return null;
      }),
      // Plot.objectCount / getNumObjects: the number, WITHOUT reading parentheses (Functions.doPlot returns at once)
      objectCount: { rawAsync: (f, M) => currentPlot(f, M).then((p) => p.objects.length) },
      getNumObjects: { rawAsync: (f, M) => currentPlot(f, M).then((p) => p.objects.length) },
      add: { rawAsync: (f, M) => addToPlot(f, M) },
      replace: member('nsaa', async (f, a, M) => {
        const p = await currentPlot(f, M);
        const index = Math.trunc(a[0]);
        const xy = p.objects.filter((o) => o.type === 'xy');
        if (index < 0 || index >= xy.length) throw err('Index out of bounds');
        Object.assign(xy[index], { shape: toShape(a[1]), x: arrOf(a[2]), y: arrOf(a[3]) });
        await redraw(M, p);
        return null;
      }),
      addText: member('snn', async (f, a, M) => addText(f, M, a)),
      drawLabel: member('snn', async (f, a, M) => addText(f, M, a)),
      enableLive: member('b', async (f, a, M) => { await currentPlot(f, M); return null; }),
      update: member('', async (f, a, M) => {
        const g = G(M);
        const p = await currentPlot(f, M);
        if (p === g.plot) {
          drawPlotLimits(p);
          if (g.shown && g.shown.id) {
            await KIT.rpc(M, 'plot.show', { id: g.shown.id, plot: specOf(p), kind: 'macro' });
            g.shown = { id: g.shown.id, plot: p, docId: g.shown.docId };
            g.plot = null;
            await plotImageUpdate(M, p);
          }
          else await show(M, p);
        } else await redraw(M, p);
        g.plot = null;
        return null;
      }),
      // — the members that need a plot under construction
      show: { underConstruction: true, sig: '', async: async (f, a, M) => { await show(M, G(M).plot); return null; } },
      drawLine: { underConstruction: true, sig: 'nnnn', async: async (f, a, M) => { lineObj(M, a, false); return null; } },
      drawNormalizedLine: { underConstruction: true, sig: 'nnnn', async: async (f, a, M) => { lineObj(M, a, true); return null; } },
      drawVectors: { underConstruction: true, sig: 'aaaa', async: async (f, a, M) => {
        const p = G(M).plot;
        const n = Math.min(a[0].length, a[1].length, a[2].length, a[3].length);
        for (let i = 0; i < n; i++) p.objects.push({ type: 'line', x1: a[0][i], y1: a[1][i], x2: a[2][i], y2: a[3][i], color: p.color, lineWidth: p.lineWidth, arrow: true });
        return null;
      } },
      drawShapes: { underConstruction: true, raw: function* (f, M) { return refuse(f, M, 'Plot.drawShapes'); }, raw$s: (f, M) => refuse(f, M, 'Plot.drawShapes') },
      drawGrid: { underConstruction: true, sig: '', async: async () => null },
      // name.startsWith("setLineWidth") / startsWith("setJustification") in doPlot: plain members (the plot under construction only)
      setLineWidth: { sig: 'n', sync: (f, a, M) => { const g = needBuilding(f, M); if (g) g.plot.lineWidth = Math.fround(a[0]); return null; } },
      setJustification: { sig: 's', sync: (f, a, M) => {
        const g = needBuilding(f, M);
        const s = String(a[0]).toLowerCase();
        if (g) g.justification = s === 'center' ? 'center' : s === 'right' ? 'right' : 'left';
        return null;
      } },
      addHistogram: { underConstruction: true, rawAsync: (f, M) => {
        const it = f.interp;
        it.getLeftParen();
        const vals = f.getNumericArray$s();
        it.getComma();
        const binWidth = it.getExpression$s();
        let binCenter = 0;
        if (it.nextToken() === COMMA) { it.getComma(); binCenter = it.getExpression$s(); }
        it.getRightParen();
        return (async () => { histogram(G(M).plot, vals, binWidth, binCenter); return null; })();
      } },
      appendToStack: { underConstruction: true, sig: '', async: async (f, a, M) => { throw notYet(M, 'Plot.appendToStack'); } }
    };
    // Plot.create(title, xLabel, yLabel[, x[, y]])
    PLOT.create = { sig: 'sss?aa', async: async (f, a, M) => {
      let x = null, y = null;
      if (a.length > 3) {
        if (a.length === 4) { y = a[3]; x = y.map((v, i) => i); } else { x = a[3]; y = a[4]; }
      }
      const p = newPlot(String(a[0]), String(a[1]), String(a[2]));
      if (x) p.objects.push({ type: 'xy', shape: LINE, x: arrOf(x), y: arrOf(y), color: '#000000', lineWidth: 1, label: null });
      G(M).plot = p;
      return null;
    } };
    // wrap: every member except the four first needs a plot; the 'underConstruction' ones need the plot under construction
    const wrapped = {};
    for (const [name, m] of Object.entries(PLOT)) {
      if (!m.underConstruction || !m.async) { wrapped[name] = m; continue; }
      const fn = m.async;
      wrapped[name] = Object.assign({}, m, { async: async (f, a, M) => {
        const g = G(M);
        if (!g.plot) { await currentPlot(f, M); throw err('No plot defined'); }
        return fn(f, a, M);
      } });
    }
    for (const name of ['addHistogram']) {
      const m = PLOT[name];
      const raw = m.rawAsync;
      wrapped[name] = { rawAsync: (f, M) => {
        const g = G(M);
        if (!g.plot) return currentPlot(f, M).then(() => { throw err('No plot defined'); });
        return raw(f, M);
      } };
    }
    /** The plot under construction for a plain member: "No plot window and no plot under construction" / "No plot defined" otherwise. */
    function needBuilding(f, M) {
      const g = G(M);
      if (g.plot) return g;
      f.interp.error(g.shown ? 'No plot defined' : 'No plot window and no plot under construction');
      return null;
    }
    // members ImageJ matches by prefix (Functions.doPlot: name.startsWith("setLineWidth"), startsWith("setJustification"))
    const PREFIXED = ['setLineWidth', 'setJustification'];
    const prefixOf = (k) => (typeof k === 'string' && !Object.prototype.hasOwnProperty.call(wrapped, k) ? PREFIXED.find((x) => k.startsWith(x)) : undefined);
    const members = new Proxy(wrapped, {
      get: (tgt, k) => (prefixOf(k) ? tgt[prefixOf(k)] : tgt[k]),
      has: (tgt, k) => k in tgt || !!prefixOf(k),
      getOwnPropertyDescriptor: (tgt, k) => (prefixOf(k) ? { value: tgt[prefixOf(k)], writable: false, enumerable: false, configurable: true } : Object.getOwnPropertyDescriptor(tgt, k))
    });
    KIT.defNamespace('num', 'Plot', members, 'Unrecognized plot function');

    function setLimits(p, xMin, xMax, yMin, yMax) {
      const range = [xMin, xMax, yMin, yMax];
      const hasNaN = range.some((v) => Number.isNaN(v));
      if (hasNaN) {
        if (!p.objects.some((o) => o.type === 'xy')) return;
        const { mm, en } = minAndMax(p, true);
        const auto = range.map((v) => Number.isNaN(v));
        for (let i = 0; i < 4; i++) if (auto[i]) range[i] = mm[i];
        for (let i = 0; i < 4; i++) if (!auto[i]) en[i] = 0;
        enlarge(range, en, p);
      }
      p.current = range.slice();
      p.defaults = range.slice();
      if (!p.drawn) p.drawnLimits = true;
    }
    async function logScale(f, M, key) {
      const it = f.interp;
      let v = true;
      if (it.nextNextToken() === RP) it.getParens();
      else { it.getLeftParen(); const b = it.getBooleanExpression$s(); it.checkBoolean(b); v = b !== 0; it.getRightParen(); }
      const p = await currentPlot(f, M);
      p[key] = v;
      await redraw(M, p);
      return null;
    }
    async function legend(f, M, a) {
      const p = await currentPlot(f, M);
      p.color = '#000000'; p.lineWidth = 1;
      p.legend = { labels: String(a[0]).split(/\t|\n/), options: a.length > 1 ? String(a[1]) : 'auto' };
      const xy = p.objects.filter((o) => o.type === 'xy');
      p.legend.labels.forEach((l, i) => { if (xy[i]) xy[i].label = l; });
      await redraw(M, p);
      return null;
    }
    async function addText(f, M, a) {
      const p = await currentPlot(f, M);
      p.labels.push({ text: String(a[0]), x: a[1], y: a[2], color: p.color, justification: G(M).justification });
      await redraw(M, p);
      return null;
    }
    function lineObj(M, a, normalized) {
      const p = G(M).plot;
      p.objects.push({ type: 'line', x1: a[0], y1: a[1], x2: a[2], y2: a[3], color: p.color, lineWidth: p.lineWidth, normalized });
    }
    function histogram(p, values, binWidth, binCenter) {
      // Plot.addHistogram: counts in bins of binWidth centred on binCenter + k·binWidth, drawn as a separated-bar style line
      const finite = values.filter((v) => Number.isFinite(v));
      if (!finite.length || !(binWidth > 0)) return;
      let lo = Infinity, hi = -Infinity;
      for (const v of finite) { if (v < lo) lo = v; if (v > hi) hi = v; }
      const first = Math.floor((lo - binCenter) / binWidth + 0.5), last = Math.floor((hi - binCenter) / binWidth + 0.5);
      const n = last - first + 1;
      const counts = new Array(n).fill(0);
      for (const v of finite) counts[Math.floor((v - binCenter) / binWidth + 0.5) - first]++;
      const xs = counts.map((c, i) => fround(binCenter + (first + i) * binWidth)), ys = counts.map((c) => fround(c));
      p.objects.push({ type: 'xy', shape: BAR, x: xs, y: ys, color: p.color, lineWidth: p.lineWidth, label: null });
    }
    // Plot.add(shape, x[, y[, errorBars | label]])
    function addToPlot(f, M) {
      const it = f.interp;
      it.getLeftParen();
      const shapeName = f.getString$s();
      it.getComma();
      let x = f.getNumericArray$s();
      let y, errorBars = null, label = null;
      if (it.nextToken() === RP) { y = x; x = y.map((v, i) => i); }
      else {
        it.getComma();
        y = f.getNumericArray$s();
        if (it.nextToken() !== RP) {
          it.getComma();
          if (f.isArrayArg()) errorBars = f.getNumericArray$s(); else label = f.getString$s();
        }
      }
      it.getRightParen();
      return (async () => {
        const p = await currentPlot(f, M);
        const what = toShape(shapeName);
        const xy = p.objects.filter((o) => o.type === 'xy');
        if (what === -1 || what === -2) {
          const last = xy[xy.length - 1];
          if (last) { if (what === -1) last.ye = arrOf(y); else last.xe = arrOf(y); }
        } else {
          const o = { type: 'xy', shape: what, x: arrOf(x), y: arrOf(y), color: p.color, color2: p.color2, lineWidth: p.lineWidth, label };
          if (errorBars) o.ye = arrOf(errorBars);
          p.objects.push(o);
          if (p.drawn) {
            // Plot.fitRangeToLastPlotObject once the plot is drawn
            const tmp = newPlot('', '', ''); tmp.objects = [o]; tmp.logX = p.logX; tmp.logY = p.logY; tmp.defaults = p.defaults;
            const { mm, en } = minAndMax(tmp, true);
            const cur = p.current.slice();
            const merged = [Math.min(cur[0], mm[0]), Math.max(cur[1], mm[1]), Math.min(cur[2], mm[2]), Math.max(cur[3], mm[3])];
            for (let i = 0; i < 4; i++) if (merged[i] === cur[i]) en[i] = 0;
            enlarge(merged, en, p);
            p.current = merged;
          }
        }
        await redraw(M, p);
        return null;
      })();
    }
    // Plot.showValues([title]): the data of the front plot as a table (Plot.getResultsTable)
    function showValues(f, M, withLabels) {
      const it = f.interp;
      let title = 'Results';
      if (it.nextToken() === LP) {
        it.getLeftParen();
        if (it.nextToken() !== RP) title = f.getString$s();
        it.getRightParen();
      }
      it.getParens();
      return (async () => {
        const g = G(M);
        let series;
        if (g.shown && !g.plot) series = g.shown.plot.objects.filter((o) => o.type === 'xy').map((o) => ({ x: o.x, y: o.y, label: o.label }));
        else {
          const r = await KIT.rpc(M, 'plot.values', { id: null });
          if (!r || !r.found) throw err('No plot window');
          series = Array.isArray(r.series) && r.series.length ? r.series : [{ x: r.x || [], y: r.y || [], label: null }];
        }
        // ResultsTable of Plot.getResultsTable: X / Y for one data set, else X0 Y0 X1 Y1 … (a shared x column once)
        const t = { size: 0, headings: [], columns: {}, labels: null };
        const cols = {};
        const headings = [];
        const sameX = series.length > 1 && series.every((s) => s.x.length === series[0].x.length && s.x.every((v, i) => v === series[0].x[i]));
        series.forEach((s, k) => {
          const lx = series.length === 1 || sameX ? 'X' : 'X' + k;
          const ly = series.length === 1 ? 'Y' : (withLabels && s.label ? s.label : 'Y' + k);
          if (!cols[lx]) { cols[lx] = Array.from(s.x); headings.push(lx); }
          cols[ly] = Array.from(s.y); headings.push(ly);
        });
        const size = Math.max(0, ...headings.map((h) => cols[h].length));
        t.headings = headings; t.columns = {};
        for (const h of headings) t.columns[h] = Array.from({ length: size }, (_, i) => (i < cols[h].length ? cols[h][i] : NaN));
        t.size = size;
        KIT.showTable(M, t, title, true);
        return null;
      })();
    }
  }

  // ════════════════════════════════════════ Fit.* ════════════════════════════════════════
  function installFit(KIT, G, tr, notYet, refuse) {
    const err = (t) => KIT.macroError(t);
    const CF = () => root.IJCurveFit;
    const L = () => (typeof IJMacro !== 'undefined' ? IJMacro : null);
    /** CurveFitter.getNumParams(customFormula): the macro words a … f the equation uses, when it uses y and x. */
    function customParamCount(eq) {
      const lang = L();
      const pgm = lang.tokenize(String(eq));
      if (!lang.hasWord(pgm, 'y') || !lang.hasWord(pgm, 'x')) return 0;
      let n = 0;
      for (const p of ['a', 'b', 'c', 'd', 'e', 'f']) if (lang.hasWord(pgm, p)) n++;
      return n;
    }
    async function customFitter(x, y, eq, initial, M) {
      const lang = L();
      const nP = customParamCount(eq);
      if (!nP) return null;
      // "var x, a, b, c, d, e, f; function dummy() {} <equation>;" — pixelProgram declares v,x,y,z,w,h,d,a; the other words come first
      const prog = await lang.pixelProgram('var b, c, e, f;\n' + String(eq), { host: null, signal: M.ctrl ? M.ctrl.signal : null });
      if (!prog || !prog.ok) return null;
      const PARAMS = ['a', 'b', 'c', 'd', 'e', 'f'];
      const Base = CF().CurveFitter;
      class CustomFitter extends Base {
        getNumParams() { return this.fitType === 100 ? nP : super.getNumParams(); }
        f(p, xv) {
          if (this.fitType !== 100) return super.f(p, xv);
          prog.set('x', xv);
          for (let i = 0; i < nP; i++) prog.set(PARAMS[i], p[i]);
          const e = prog.runSync();
          if (e) return NaN;
          return prog.get('y');
        }
        async doFit(t) {
          if (t !== 100) return super.doFit(t);
          this.fitType = 100;
          this.numParams = nP;
          this.offsetParam = -1; this.factorParam = -1; this.numRegressionParams = 0; this.hasSlopeParam = false;
          this.calculateSumYandY2();
          this.minimizer.setFunction(this, nP);
          this.minimizer.setExtraArrayElements(0);
          this.minimizer.setMaximumThreads(1);   // CurveFitter.doFit: "if (macro != null) minimizer.setMaximumThreads(1)"
          // CurveFitter.makeInitialParamsAndVariations, CUSTOM: 1.0 for each parameter unless given, a variation of 10 % (0.01 for 0)
          if (!this.initialParams) this.initialParams = new Array(nP).fill(1.0);
          this.initialParamVariations = this.initialParams.map((v) => (0.1 * v === 0 ? 0.01 : 0.1 * v));
          this.minimizerInitialParams = this.initialParams; this.minimizerInitialParamVariations = this.initialParamVariations;
          const maxAbsError = Math.min(1e-6, this.maxRelError) * Math.sqrt(this.sumY2);
          this.minimizer.setMaxError(this.maxRelError, maxAbsError);
          this.minimizerStatus = await this.minimizer.minimize(this.minimizerInitialParams, this.minimizerInitialParamVariations);
          this.finalParams = this.minimizer.getParams();
        }
      }
      const cf = new CustomFitter(x, y);
      cf.customFormula = String(eq);
      cf.prog = prog;
      if (initial) cf.initialParams = Array.from(initial);
      return cf;
    }
    async function doFit(f, M, withWeights) {
      const it = f.interp;
      it.getLeftParen();
      let fit = -1, name = null;
      const list = CF().FIT_LIST;
      if (f.isStringArg()) {
        name = f.getString$s();
        if (name.indexOf('Math.') < 0) name = name.toLowerCase();
        for (let i = 0; i < list.length; i++) if (name === list[i].toLowerCase()) { fit = i; break; }
        const isCustom = name.indexOf('y=') !== -1 || name.indexOf('y =') !== -1;
        if (fit === -1 && !isCustom) it.error('Unrecognized fit');
      } else fit = Math.trunc(it.getExpression$s());
      it.getComma();
      const x = f.getNumericArray$s();
      it.getComma();
      const y = f.getNumericArray$s();
      let weights = null, initial = null;
      if (withWeights) { it.getComma(); weights = f.getNumericArray$s(); }
      if (it.nextToken() === KIT.consts().COMMA) { it.getComma(); initial = f.getNumericArray$s(); }
      it.getRightParen();
      if (x.length !== y.length) it.error('Arrays not same length');
      if (x.length === 0) it.error('Zero length array');
      const g = G(M);
      let cf;
      if (fit === -1 && name !== null) {
        cf = await customFitter(x, y, name, initial, M);
        if (!cf) throw err('Invalid custom function');
        if (withWeights) setWeights(cf, weights);
        cf.minimizer.setRandomSeed(0);
        await cf.doFit(100);
      } else {
        cf = new (CF().CurveFitter)(x, y);
        if (withWeights) setWeights(cf, weights);
        if (initial) cf.initialParams = Array.from(initial);
        cf.minimizer.setRandomSeed(0);
        try { await cf.doFit(fit); } catch (e) { if (e && e.code === 'IJ_BAD_ARGS') it.error('Invalid fit type'); else throw e; }
      }
      g.fit = cf;
      if (g.logFitResults) { M.log(resultString(cf)); g.logFitResults = false; }
      g.showFitDialog = false;
      return null;
    }
    function setWeights(cf, w) {
      // CurveFitter.setWeights: the weights of the points kept (NaN pairs were removed by the constructor)
      const ws = Array.from(w);
      cf.weights = ws.length === cf.numPoints ? ws : ws.slice(0, cf.numPoints);
    }
    function nameOf(cf) { return cf.fitType === 100 ? 'User-defined' : CF().FIT_LIST[cf.fitType]; }
    function formulaOf(cf) { return cf.fitType === 100 ? cf.customFormula : CF().F_LIST[cf.fitType]; }
    /** CurveFitter.getResultString (the lines Fit.logResults prints), parameters with IJ.d2s(·, 5, 9). */
    function resultString(cf) {
      const p = cf.getParams();
      const n = cf.getNumParams();
      const d2s = root.IJShared && root.IJShared.d2s ? root.IJShared.d2s : (v, k) => v.toFixed(k);
      const sig = (v) => { const a = Math.abs(v); return a !== 0 && (a < 1e-4 || a >= 1e9) ? d2s(v, -5) : d2s(v, 5); };
      let s = 'Formula: ' + formulaOf(cf) + '\nStatus: ' + cf.getStatusString();
      s += '\nNumber of completed minimizations: ' + (cf.linearRegressionUsed ? 0 : cf.minimizer.numCompletedMinimizations);
      s += '\nNumber of iterations: ' + cf.getIterations();
      s += '\nSum of residuals squared: ' + sig(cf.getSumResidualsSqr());
      s += '\nStandard deviation: ' + sig(cf.getSD());
      s += '\nR^2: ' + d2s(cf.getRSquared(), 5);
      s += '\nParameters:';
      for (let i = 0; i < n; i++) s += '\n  ' + 'abcdefghi'.charAt(i) + ' = ' + sig(p[i]);
      return s;
    }
    const needFit = (f, M) => { const g = G(M); if (!g.fit) { f.interp.error('No fit'); return null; } return g.fit; };
    KIT.defNamespace('num', 'Fit', {
      doFit: { rawAsync: (f, M) => doFit(f, M, false) },
      doWeightedFit: { rawAsync: (f, M) => doFit(f, M, true) },
      getEquation: { raw: function* (f, M) { return getEquation(f, KIT.readArgs$s ? f : f); }, raw$s: (f, M) => getEquation(f) },
      nEquations: { sig: '', sync: () => CF().FIT_LIST.length },
      showDialog: { sig: null, sync: (f, a, M) => { G(M).showFitDialog = true; return null; } },
      logResults: { sig: null, sync: (f, a, M) => { G(M).logFitResults = true; return null; } },
      f: { sig: 'n', sync: (f, a, M) => { const cf = needFit(f, M); return cf.f(cf.getParams(), a[0]); } },
      plot: { sig: '', async: async (f, a, M) => { const g = G(M); if (!g.fit) throw err('No fit'); return plotFit(f, M, g.fit); } },
      nParams: { sig: '', sync: (f, a, M) => needFit(f, M).getNumParams() },
      p: { sig: 'n', sync: (f, a, M) => {
        const cf = needFit(f, M);
        const index = Math.trunc(a[0]);
        const n = cf.getNumParams();
        if (index < 0 || index > n - 1) f.interp.error('Index (' + index + ') is outside of the 0-' + (n - 1) + ' range');
        const p = cf.getParams();
        return index < p.length ? p[index] : NaN;
      } },
      rSquared: { sig: '', sync: (f, a, M) => needFit(f, M).getRSquared() }
    }, 'Unrecognized Fit function', (v) => (v === null || v === undefined ? NaN : v));
    function getEquation(f) {
      const it = f.interp;
      it.getLeftParen();
      const index = Math.trunc(it.getExpression$s());
      it.getComma();
      const name = f.getVariable$s();
      it.getComma();
      const formula = f.getVariable$s();
      let code = null;
      it.getToken();
      if (it.token === KIT.consts().COMMA) { code = f.getVariable$s(); it.getToken(); }
      if (it.token !== KIT.consts().RP) it.error("')' expected");
      const list = CF().FIT_LIST;
      if (index < 0 || index > list.length - 1) it.error('Index (' + index + ') is outside of the 0-' + (list.length - 1) + ' range');
      name.setString(list[index]);
      formula.setString(CF().F_LIST[index]);
      if (code) code.setString(CF().F_MACRO ? CF().F_MACRO[index] : CF().F_LIST[index]);
      return NaN;
    }
    /** Fitter.plot(cf): the data as circles, the fitted curve as a line over 100 points, in a new plot window. */
    async function plotFit(f, M, cf) {
      const x = cf.xData, y = cf.yData;
      let xmin = Infinity, xmax = -Infinity;
      for (const v of x) { if (v < xmin) xmin = v; if (v > xmax) xmax = v; }
      const npoints = Math.max(100, x.length);
      const inc = (xmax - xmin) / (npoints - 1);
      const px = [], py = [];
      const params = cf.getParams();
      for (let i = 0, t = xmin; i < npoints; i++, t += inc) { px.push(Math.fround(t)); py.push(Math.fround(cf.f(params, px[i]))); }
      const p = newPlot(formulaOf(cf), 'X', 'Y');
      p.objects.push({ type: 'xy', shape: LINE, x: px, y: py, color: '#0000ff', lineWidth: 1, label: null });
      p.objects.push({ type: 'xy', shape: CIRCLE, x: Array.from(x, Math.fround), y: Array.from(y, Math.fround), color: '#ff0000', lineWidth: 1, label: null });
      drawPlotLimits(p);
      const r = await KIT.rpc(M, 'plot.show', { id: null, plot: specOf(p), kind: 'macro' });
      p.id = r && r.id ? r.id : null;
      const g = G(M);
      g.shown = { id: p.id, plot: p, docId: null };
      g.shown.docId = PLOT_IMAGE.make ? await PLOT_IMAGE.make(M, p) : null;   // a PlotWindow: the current image
      return null;
    }
  }

  (root.IJMacroExtensions = root.IJMacroExtensions || []).push(EXT);
  /* For the tests and the runtime's getValue("font.size" | "font.height") / getInfo("font.name") (FINISH.md report: PA reads them). */
  root.IJMacroGfx = Object.freeze({
    UI, stringWidth, fontHeight, fontAscent, fontDescent, textMask, toShape, specOf, newPlot, minAndMax, enlarge, drawPlotLimits, labelHyperstack,
    fontOfRun: (M) => (M && M.gfx && M.gfx.font) || DEFAULT_FONT,
    fontSize: (M) => ((M && M.gfx && M.gfx.font) || DEFAULT_FONT).size,
    fontName: (M) => ((M && M.gfx && M.gfx.font) || DEFAULT_FONT).name,
    fontHeightOfRun: (M) => fontHeight((M && M.gfx && M.gfx.font) || DEFAULT_FONT),
    /** getInfo("overlay") of 1.54p, reading the overlay first when this run has not: Promise<string> ("" without an overlay). */
    async overlayInfoAsync(M, docId) {
      if (overlayReader) await overlayReader(M, docId);
      const t = this.overlayInfo(M, docId);
      return t === null ? '' : t;
    },
    /** getInfo("overlay") of 1.54p: Overlay.toString, null without an overlay (the run's mirror of that image, as last read). */
    overlayInfo(M, docId) {
      const rec = M && M.gfx && M.gfx.ov ? M.gfx.ov.get(docId) : null;
      if (!rec || !rec.has) return null;
      const lab = rec.labels || {};
      return 'Overlay[size=' + rec.items.length + ' ' + (lab.scale ? 'scale' : '') + ' ' + (lab.color ? lab.color : 'none') + ']';
    }
  });
})(typeof self !== 'undefined' ? self : globalThis);
