/* ij-cmds-ov.js — menu commands of package ov (wave 3): Image › Overlay (Add Selection, Hide, Show, From / To ROI Manager,
 * Remove, Toggle), Analyze › Tools › Grid… and Scale Bar…. Page only; talks to the app through the documented extension API
 * (IJApp.EXT_API_MEMBERS) and to the worker through the `paintMask` operation of ij-proc-ov.js.
 *
 * The overlay of ImageJ is the document's persistent annotations (api.annotations, PLAN-wave3 §2.5): not undo steps, kept in the
 * session, cleared with a warning by a size change. Every geometry, default and quirk is ij-proc-ov.js (IJOv), ported from
 * ij.plugin.OverlayCommands / Grid / ScaleBar and checked against the goldens of tests/fixtures/ij-wave3/ov.
 *
 * What the browser changes (listed in the About box):
 *   • Add Selection adds at once with the remembered style, as ImageJ does; its dialog (RoiProperties, reduced to the stroke / width /
 *     fill / New overlay fields that fit a stored selection) opens with Alt held (run(api, { alt }), the modifiers of the menu click). The point type / size fields of a point selection are not offered.
 *   • Grid and Scale Bar preview ONLY while the dialog's Preview box is ticked; Cancel puts the previous grid / bar back.
 *   • A grid's Bold width follows Grid.java:129-135 (2 px, widened by 1/mag when zoomed out) with the zoom of the moment the grid is made.
 *   • A vertical scale bar label is set horizontally beside its bar in the overlay (an annotation text has no rotation); a burnt-in
 *     bar keeps ImageJ's rotated text.
 *   • Text burnt into the pixels is rasterised by the browser's fonts and thresholded at half coverage (no anti-aliasing), where
 *     ImageJ's Java font anti-aliases; the bar rectangles are exact. Burn-in is available on multichannel images too (ImageJ forces
 *     the overlay on a composite): each channel gets the value of its own LUT.
 *   • Scale Bar's "Remove Scale Bar" button is a check box; the digits of the width are those of its number, not of the typed text
 *     (the dialog hands over numbers: "10.0" gives "10 µm", ImageJ "10.0 µm"; scientific notation is not offered).
 *   • The area per point of Grid is kept for the page session only, as ImageJ's static is kept for the session.
 *   • To ROI Manager keeps the overlay items that are not selections (text, scale bar, grid): ImageJ turns every overlay element
 *     into a manager entry and removes the overlay.
 *   • Random grid offsets draw from a journaled seed (api.sessionData), ImageJ from the clock.
 */
(function () {
  'use strict';
  if (typeof IJApp === 'undefined' || typeof IJApp.extend !== 'function') return;

  const GRID_TAG = '|GRID|';          // Grid.GRID
  const SB_TAG = '|SB|';              // ScaleBar.SCALE_BAR
  const OV = () => (typeof IJOv !== 'undefined' ? IJOv : null);
  const G = typeof self !== 'undefined' ? self : globalThis;

  // ───────────────────────────── the browser's canvas, behind one replaceable door (the tests swap it) ─────────────────────────────

  const UI = {
    /** A 2D canvas context of w × h pixels, or null where the browser has none (tests, locked-down contexts). */
    canvas(w, h) {
      try {
        let c = null;
        if (typeof OffscreenCanvas !== 'undefined') c = new OffscreenCanvas(w, h);
        else if (typeof document !== 'undefined' && document && typeof document.createElement === 'function') { c = document.createElement('canvas'); c.width = w; c.height = h; }
        const ctx = c && typeof c.getContext === 'function' ? c.getContext('2d', { willReadFrequently: true }) : null;
        return ctx && typeof ctx.measureText === 'function' ? ctx : null;
      } catch (e) { return null; }
    },
    font: (size, bold, serif) => `${bold ? 'bold ' : ''}${size}px ${serif ? 'serif' : 'sans-serif'}`,
    /** ImageProcessor.getStringWidth: the advance of `text` in whole pixels. */
    measure(text, size, bold, serif) {
      const ctx = UI.canvas(8, 8);
      if (!ctx) return Math.round(text.length * size * (bold ? 0.62 : 0.56));
      ctx.font = UI.font(size, bold, serif);
      return Math.round(ctx.measureText(text).width);
    },
    /**
     * A label as a raster: { w, h, data } (data = w·h bytes, non-zero = painted, half coverage) and the offset of the anchor
     * inside it. angle 0: the anchor is the top left of the text; angle 90: ImageJ's TextRoi anchor, the bottom left of a text
     * that reads upwards. null when the browser has no canvas.
     */
    MAX_RASTER_PIXELS: 33554432,
    rasterText(text, size, bold, serif, angle, width) {
      const pad = 2;
      const horizontal = angle !== 90;
      const w = horizontal ? Math.ceil(width) + 2 * pad : Math.ceil(size * 1.5) + 2 * pad;
      const h = horizontal ? Math.ceil(size * 1.5) + 2 * pad : Math.ceil(width) + 2 * pad;
      // a label of this many pixels is read back and walked on the main thread: beyond ~32 Mpx it is refused (null is only "no canvas")
      if (!(w * h <= UI.MAX_RASTER_PIXELS)) throw ovError('IJ_OV_LABEL_TOO_LARGE');
      const ctx = UI.canvas(w, h);
      if (!ctx) return null;
      ctx.clearRect(0, 0, w, h);
      ctx.font = UI.font(size, bold, serif);
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff';
      if (horizontal) { ctx.fillText(text, pad, pad); } else { ctx.translate(pad, h - pad); ctx.rotate(-Math.PI / 2); ctx.fillText(text, 0, 0); }
      const px = ctx.getImageData(0, 0, w, h).data;
      const data = new Uint8Array(w * h);
      for (let i = 0; i < data.length; i++) data[i] = px[i * 4 + 3] >= 128 ? 1 : 0;
      return { w, h, data, ax: pad, ay: horizontal ? pad : h - pad };
    },
    /** A 31-bit seed for a random grid offset (ImageJ: Random(System.currentTimeMillis())). */
    seed() {
      try {
        if (G.crypto && typeof G.crypto.getRandomValues === 'function') { const a = new Uint32Array(1); G.crypto.getRandomValues(a); return a[0] & 0x7fffffff; }
      } catch (e) { /* the clock below */ }
      return Date.now() & 0x7fffffff;
    }
  };
  G.IJOvUi = UI;
  /** Grid.saveAreaPerPoint: a static of the session (0 = the default of the next image). */
  let sessionGridArea = 0;

  // ───────────────────────────── helpers ─────────────────────────────

  const idle = (st) => !!(st && st.doc) && !st.busy;
  const isPromise = (v) => !!v && typeof v.then === 'function';
  /** A stored object or {} (a recording api answers promises). */
  function stored(api, key) {
    const v = api.settings.get(key);
    return v && typeof v === 'object' && !Array.isArray(v) && !isPromise(v) ? v : {};
  }
  function ovError(code) { const e = new Error(code); e.code = code; return e; }
  /** `Foo Bar` → `fooBar`: the lang key of a choice's label. */
  const camel = (s) => s.replace(/\s+(\w)/g, (m, c) => c.toUpperCase()).replace(/^\w/, (c) => c.toLowerCase());
  const opts = (prefix, list) => list.map((v) => ({ value: v, labelKey: prefix + camel(v) }));
  const num = (v, fallback) => (typeof v === 'number' && isFinite(v) ? v : fallback);
  const bool = (v, fallback) => (typeof v === 'boolean' ? v : fallback);
  const pick = (v, list, fallback) => (typeof v === 'string' && list.indexOf(v) >= 0 ? v : fallback);

  const itemsOf = (api, docId) => {
    const a = api.annotations.get(docId);
    return a && Array.isArray(a.items) ? a.items : [];
  };
  const taggedItems = (api, docId, tag) => itemsOf(api, docId).filter((it) => it.tag === tag);

  /** The calibration an overlay command reads: pixel sizes (never 0) and the unit. */
  function calOf(info) {
    const c = info.calibration || {};
    return { pixelWidth: c.pixelWidth > 0 ? c.pixelWidth : 1, pixelHeight: c.pixelHeight > 0 ? c.pixelHeight : 1, unit: c.unit || 'pixel' };
  }
  const imageOf = (info) => { const c = calOf(info); return { width: info.width, height: info.height, pixelWidth: c.pixelWidth, pixelHeight: c.pixelHeight, unit: c.unit }; };

  // ───────────────────────────── Image › Overlay ─────────────────────────────

  /** OverlayCommands.addSelection, through the dialog of RoiProperties ("Stroke color", "Width", "Fill color", "New overlay"). */
  async function addSelection(api, mods) {
    const st = api.state(), info = st.doc;
    if (!info || !OV()) return;
    const docId = info.docId, roi = st.roi;
    // a macro's options string (run("Add Selection...", options)): `if (macroOptions!=null && macroOptions.indexOf("remove")!=-1) imp.setOverlay(null)`
    const macroOptions = mods && mods.source === 'macro' && typeof mods.macroOptions === 'string' ? mods.macroOptions : null;
    if (macroOptions !== null && macroOptions.indexOf('remove') !== -1) { api.annotations.set(docId, []); return; }
    if (!roi) {
      // `if (roi==null && imp.getOverlay()!=null)` the "No Selection" dialog; `if (roi==null) IJ.error("This command requires a selection.")`
      if (!itemsOf(api, docId).length) throw ovError('IJ_NEEDS_ROI');
      const v = await api.dialog({ title: api.tr('dlg.ov.noSelectionTitle'), okLabel: api.tr('dlg.ok'), fields: [
        { type: 'message', id: 'msg', labelKey: 'dlg.ov.noSelectionMsg' },
        { type: 'check', id: 'remove', labelKey: 'dlg.ov.removeExisting', value: false }] });
      if (v && v.remove) api.annotations.set(docId, []);
      return;
    }
    const memory = stored(api, 'ov.add');
    const sel = OV().decodeColor(api.settings.get('colors.selection'), null) || { rgb: [255, 255, 0], alpha: 255 };
    // `if (roi.getStrokeColor()==null) roi.setStrokeColor(defaultRoi.getStrokeColor())` …: the remembered style applies without a dialog
    let vals = {
      stroke: typeof memory.stroke === 'string' && memory.stroke ? memory.stroke : OV().colorName(sel.rgb, 255),
      width: num(memory.width, 0), fill: typeof memory.fill === 'string' && memory.fill ? memory.fill : 'none', newOverlay: false };
    // `if (IJ.altKeyDown() || …) { RoiProperties rp = new RoiProperties("Add to Overlay", roi); if (!rp.showDialog()) return; … }`
    // RoiProperties.showDialog: a point has the stroke colour only, a line has no fill, any other selection stroke, width and fill.
    const isPoint = roi.type === 'point', isLine = roi.type === 'line' || roi.type === 'polyline' || roi.type === 'freeline' || roi.type === 'angle';
    // `if (IJ.altKeyDown() || (IJ.macroRunning() && Macro.getOptions()!=null))` — in a macro RoiProperties offers fill "none" (IJ.isMacro())
    if ((mods && mods.alt) || macroOptions !== null) {
      if (macroOptions !== null) vals.fill = 'none';
      const fields = [{ type: 'string', id: 'stroke', ijKey: 'stroke', labelKey: isPoint ? 'dlg.ov.strokePoint' : 'dlg.ov.stroke', value: vals.stroke }];
      if (!isPoint) fields.push({ type: 'number', id: 'width', ijKey: 'width', labelKey: 'dlg.ov.width', value: vals.width, min: 0, step: 'any', decimals: Number.isInteger(vals.width) ? 0 : 1 });
      if (!isPoint && !isLine) fields.push({ type: 'string', id: 'fill', ijKey: 'fill', labelKey: 'dlg.ov.fill', value: vals.fill });
      fields.push({ type: 'check', id: 'newOverlay', ijKey: 'new', labelKey: 'dlg.ov.newOverlay', value: false });
      const v = await api.dialog({ title: api.tr('dlg.ov.addTitle'), okLabel: api.tr('dlg.ok'), fields });
      if (!v) return;
      vals = Object.assign({}, vals, v);
      if (isPoint) vals.width = 0;
      if (isPoint || isLine) vals.fill = 'none';
      api.settings.set('ov.add', { stroke: vals.stroke, width: vals.width, fill: vals.fill });
    }
    // Colors.decode(text, null): a text that is no colour is no colour; "none" leaves no fill
    const stroke = OV().decodeColor(vals.stroke, null);
    const fill = OV().decodeColor(vals.fill, null);
    let strokeCss = stroke ? OV().cssOpaque(stroke) : null, fillCss = fill ? OV().cssRgba(fill) : null;
    // `if (roi.getStrokeColor()==null && roi.getFillColor()==null) roi.setStrokeColor(Roi.getColor());`
    if (!strokeCss && !fillCss) strokeCss = OV().cssOpaque(sel);
    const item = { kind: 'roi', roi, stroke: strokeCss, width: vals.width, fill: fillCss };
    if (typeof roi.name === 'string' && roi.name) item.name = roi.name;
    // `if (overlay==null || newOverlay) overlay = OverlayLabels.createOverlay();`
    if (vals.newOverlay) api.annotations.set(docId, [item]); else api.annotations.add(docId, [item]);
    // `if (points || …) imp.deleteRoi();` — a multi-point selection leaves the image once it is in the overlay
    if (roi.type === 'point' && Array.isArray(roi.points) && roi.points.length > 1) api.setRoi(null, { docId });
  }

  /** OverlayCommands.fromRoiManager → RoiManager.moveRoisToOverlay: every entry of the manager is CLONED into the overlay (the list
   *  stays), `imp.deleteRoi()`. Here: the entries of this image. */
  async function fromRoiManager(api) {
    const st = api.state(), info = st.doc;
    if (!info) return;
    const docId = info.docId;
    const list = api.roiManager.list().filter((e) => e.docId === docId);
    if (!list.length) throw ovError('IJ_OV_MANAGER_EMPTY');
    const items = list.map((e) => {
      const it = { kind: 'roi', roi: e.roi, stroke: e.stroke || null, width: typeof e.width === 'number' ? e.width : 0, fill: e.fill ? (e.fill.length === 7 ? e.fill + 'ff' : e.fill) : null };
      if (e.name) it.name = e.name;
      return it;
    });
    api.annotations.add(docId, items);
    api.setRoi(null, { docId });
  }

  /** OverlayCommands.toRoiManager: `rm.setOverlay(overlay); imp.setOverlay(null);` — the manager is reset to the overlay's elements.
   *  Only the selections of an overlay can be manager entries here; text, scale bar and grid items stay in the overlay. */
  async function toRoiManager(api) {
    const st = api.state(), info = st.doc;
    if (!info) return;
    const docId = info.docId;
    const items = itemsOf(api, docId);
    if (!items.length) throw ovError('IJ_OV_NO_OVERLAY');                // IJ.error("Overlay required")
    const rois = items.filter((it) => it.kind === 'roi' && it.roi);
    if (!rois.length) throw ovError('IJ_OV_NO_ROI_ITEMS');
    const entries = rois.map((it) => {
      const e = { docId, roi: it.roi };
      if (it.name) e.name = it.name;
      if (it.stroke) e.stroke = it.stroke;
      if (typeof it.width === 'number' && it.width > 0) e.width = it.width;
      if (it.fill) e.fill = it.fill;
      return e;
    });
    // reset(): this image's entries are replaced, those of the other images are not touched
    const others = api.roiManager.list().filter((e) => e.docId !== docId);
    api.roiManager.set(others.concat(entries));
    api.annotations.remove(docId, { ids: rois.map((it) => it.id) });
    if (rois.length < items.length) api.toast('warn.ovKept', { n: items.length - rois.length });
  }

  // ───────────────────────────── Analyze › Tools › Grid ─────────────────────────────

  async function gridRun(api) {
    const st = api.state(), info = st.doc;
    const ov = OV();
    if (!info || !ov) return;
    const docId = info.docId;
    const cal = calOf(info), scaled = ov.isScaled(info.calibration);
    const img = { width: info.width, height: info.height, pixelWidth: scaled ? cal.pixelWidth : 1, pixelHeight: scaled ? cal.pixelHeight : 1 };
    const prefs = stored(api, 'ov.grid');
    // Grid.getSettings: the stored type ("None" comes back as Lines), colour, bold / centred / random; the static area (0 = the default)
    const type0 = pick(prefs.type, ov.GRID_TYPES, 'Lines') === 'None' ? 'Lines' : pick(prefs.type, ov.GRID_TYPES, 'Lines');
    let randomOffset0 = bool(prefs.randomOffset, false), centered0 = bool(prefs.centered, false);
    if (centered0) randomOffset0 = false;
    const area0 = sessionGridArea > 0 ? sessionGridArea : ov.gridDefaultArea(info.width, info.height, cal.pixelWidth, cal.pixelHeight);
    const places = scaled ? 2 : 0;
    const units = (scaled ? ov.pluralOf(cal.unit) : 'pixels') + '^2';      // Grid.java:159 cal.getUnits() + "^2"
    const previous = taggedItems(api, docId, GRID_TAG);
    const seed = UI.seed();
    const view0 = api.view(docId);
    const zoom0 = view0 && typeof view0.getView === 'function' && view0.getView() && view0.getView().zoom > 0 ? view0.getView().zoom : 1;
    const geometryOf = (v) => ov.gridGeometry({ type: v.type, area: v.area, color: v.color, bold: v.bold, centered: v.centered, randomOffset: v.randomOffset, seed, zoom: zoom0 }, img);
    const draw = (v) => {
      const g = geometryOf(v);
      if (!g.ok) return g;
      if (g.none) api.annotations.remove(docId, { tag: GRID_TAG });
      else api.annotations.set(docId, [ov.gridItem(g, v.color, GRID_TAG)], { tag: GRID_TAG });
      return g;
    };
    const v = await api.dialog({
      title: api.tr('dlg.ov.gridTitle'), okLabel: api.tr('dlg.ok'),
      fields: [
        { type: 'choice', id: 'type', labelKey: 'dlg.ov.gridType', value: type0, options: opts('dlg.ov.gt.', ov.GRID_TYPES) },
        { type: 'number', id: 'area', labelKey: 'dlg.ov.gridArea', value: area0, step: 'any', decimals: places, units },
        { type: 'choice', id: 'color', labelKey: 'dlg.ov.gridColor', value: pick(prefs.color, ov.GRID_COLORS, 'Cyan'), options: opts('dlg.ov.c.', ov.GRID_COLORS) },
        { type: 'check', id: 'bold', labelKey: 'dlg.ov.gridBold', value: bool(prefs.bold, false) },
        { type: 'check', id: 'centered', labelKey: 'dlg.ov.gridCenter', value: centered0 },
        { type: 'check', id: 'randomOffset', labelKey: 'dlg.ov.gridRandom', value: randomOffset0 }],
      // `if (randomOffset) { centered = false; centerCheckbox.setState(false); }`
      onChange(vals, set, changed) { if (changed === 'randomOffset' && vals.randomOffset) set({ centered: false }); },
      // Grid.dialogItemChanged: `"Area per Point" too small`
      validate(vals) { return vals.area / (img.pixelWidth * img.pixelHeight) < ov.gridMinArea(vals.type, img.width, img.height) ? { area: 'dlg.ov.gridTooSmall' } : null; },
      preview: {
        onChange(vals) {
          if (!vals) { api.annotations.set(docId, previous, { tag: GRID_TAG }); return; }
          draw(vals);
        }
      }
    });
    if (!v) { api.annotations.set(docId, previous, { tag: GRID_TAG }); return; }       // Cancel: the grid on entry comes back
    const g = draw(v);
    if (!g || !g.ok) { api.annotations.set(docId, previous, { tag: GRID_TAG }); return; }
    const centered = v.centered && !v.randomOffset;
    api.settings.set('ov.grid', { type: v.type, color: v.color, bold: v.bold, centered, randomOffset: v.randomOffset });
    sessionGridArea = v.area;
    // the seed of a random offset is part of the document's state, so the grid can be told again
    const cur = api.sessionData.get('ov');
    const data = cur && typeof cur === 'object' && !Array.isArray(cur) && !isPromise(cur) ? cur : {};
    const grids = data.grids && typeof data.grids === 'object' ? Object.assign({}, data.grids) : {};
    if (v.randomOffset && !g.none) grids[docId] = { seed, type: v.type, area: v.area, xstart: g.xstart, ystart: g.ystart }; else delete grids[docId];
    api.sessionData.set('ov', Object.assign({}, data, { grids }));
  }

  // ───────────────────────────── Analyze › Tools › Scale Bar ─────────────────────────────

  const CFG_KEYS = ['showHorizontal', 'showVertical', 'hBarWidth', 'vBarHeight', 'hDigits', 'vDigits', 'barThicknessInPixels', 'color', 'bcolor', 'boldText',
    'hideText', 'serifFont', 'useOverlay', 'fontSize'];
  /** The persisted configuration (ScaleBar.sConfig; its location is always Lower Right, `updateFrom` resets it). */
  function loadConfig(api) {
    const o = OV();
    const p = stored(api, 'ov.scaleBar');
    const d = o.scaleBarConfig();
    return o.scaleBarConfig({
      showHorizontal: bool(p.showHorizontal, d.showHorizontal), showVertical: bool(p.showVertical, d.showVertical),
      hBarWidth: num(p.hBarWidth, d.hBarWidth), vBarHeight: num(p.vBarHeight, d.vBarHeight),
      hDigits: Number.isInteger(p.hDigits) ? p.hDigits : 0, vDigits: Number.isInteger(p.vDigits) ? p.vDigits : 0,
      barThicknessInPixels: Number.isInteger(p.barThicknessInPixels) && p.barThicknessInPixels > 0 ? p.barThicknessInPixels : d.barThicknessInPixels,
      color: pick(p.color, o.SB_COLORS, d.color), bcolor: pick(p.bcolor, o.SB_BCOLORS, d.bcolor),
      boldText: bool(p.boldText, d.boldText), hideText: bool(p.hideText, d.hideText), serifFont: bool(p.serifFont, d.serifFont), useOverlay: bool(p.useOverlay, d.useOverlay),
      fontSize: Number.isInteger(p.fontSize) && p.fontSize > 0 ? p.fontSize : d.fontSize
    });
  }
  /** The width of a label in the configured font, the way ImageProcessor.getStringWidth measures it. */
  const measurerOf = (cfg) => (text) => UI.measure(text, cfg.fontSize, cfg.boldText, cfg.serifFont);

  /** The value of each channel for a colour: ImageJ's drawOverlayOnProcessor rule, with the channel's own LUT and display range. */
  function valuesFor(info, rgb) {
    const o = OV();
    return (info.channels || []).map((ch) => {
      const d = ch.display || {};
      let table;
      try { table = IJLuts.get(d.lut || 'Grays'); } catch (e) { table = IJLuts.get('Grays'); }
      if (d.invert) { const r = new Uint8Array(768); for (let i = 0; i < 256; i++) { const j = 255 - i; r[i * 3] = table[j * 3]; r[i * 3 + 1] = table[j * 3 + 1]; r[i * 3 + 2] = table[j * 3 + 2]; } table = r; }
      const isDefault = (!d.lut || d.lut === 'Grays') && !d.invert;
      return o.burnValue(rgb, info.bitDepth, table, isDefault, d);
    });
  }
  /** The paintMask parameters of a scale bar: the background box(es) under the bar and its text, then the bars and the text, each
   *  in its own colour and with the value of each channel. */
  function burnParams(info, cfg, res) {
    const o = OV();
    const box = (r) => ({ x: r.x, y: r.y, w: r.w, h: r.h });
    const backs = res.items.filter((it) => it.kind === 'rect' && it.role === 'background').map(box);
    const bars = res.items.filter((it) => it.kind === 'rect' && it.role === 'bar').map(box);
    const patches = [];
    for (const it of res.items) {
      if (it.kind !== 'text') continue;
      const patch = UI.rasterText(it.text, cfg.fontSize, cfg.boldText, cfg.serifFont, it.angle, it.width);
      if (!patch) throw ovError('IJ_OV_LABEL_CANVAS');          // no drawing surface: refused, never burnt without its text
      patches.push({ x: it.x - patch.ax, y: it.y - patch.ay, w: patch.w, h: patch.h, data: patch.data });
    }
    const layers = [];
    const bg = o.scaleBarBackground(cfg.bcolor);
    if (bg && backs.length) layers.push({ runs: o.buildMaskRuns(info.width, info.height, backs, []), values: valuesFor(info, bg) });
    layers.push({ runs: o.buildMaskRuns(info.width, info.height, bars, patches), values: valuesFor(info, o.scaleBarColor(cfg.color)) });
    return { w: info.width, h: info.height, layers };
  }

  async function scaleBarRun(api) {
    const st = api.state(), info = st.doc;
    const o = OV();
    if (!info || !o) return;
    const docId = info.docId;
    const img = imageOf(info);
    const previous = taggedItems(api, docId, SB_TAG);
    // `userRoiExists = parseCurrentROI()`: the bounds of the selection
    let roiBox = null;
    if (st.roi && typeof IJRoi !== 'undefined') { try { const b = IJRoi.bounds(st.roi); roiBox = { x: b.x, y: b.y, w: b.w, h: b.h }; } catch (e) { roiBox = null; } }
    const view = api.view(docId);
    const zoom = view && typeof view.getView === 'function' && view.getView() ? view.getView().zoom : 1;
    let cfg = loadConfig(api);
    if (roiBox) cfg.location = 'At Selection';                     // `if (currentROIExists) config.location = locations[AT_SELECTION];`
    if (o.scaleBarNeedsDefaults(cfg, img, !!roiBox) || !(cfg.hBarWidth > 0) || !(cfg.vBarHeight > 0)) cfg = o.scaleBarDefaults(cfg, img, zoom, roiBox);
    if (cfg.hDigits > 7) cfg.hDigits = 4;                          // BarDialog: `if (config.hDigits>7) config.hDigits=4;`
    if (cfg.vDigits > 7) cfg.vDigits = 4;
    const unit = o.unitsOf(img.unit);
    const digitsOf = (d) => (d >= 0 ? Math.min(d, 7) : 4);

    const fromValues = (v) => o.scaleBarConfig({
      showHorizontal: v.horizontal, showVertical: v.vertical, hBarWidth: v.width, vBarHeight: v.height,
      hDigits: o.getDigits(v.width), vDigits: o.getDigits(v.height), barThicknessInPixels: v.thickness, fontSize: v.fontSize,
      color: v.color, bcolor: v.background, location: v.location, boldText: v.bold, hideText: v.hideText, serifFont: v.serif, useOverlay: v.overlay
    });
    const geometry = (c) => o.scaleBarGeometry(c, img, measurerOf(c), roiBox);
    const show = (c) => {
      const res = geometry(c);
      if (!res) { api.annotations.remove(docId, { tag: SB_TAG }); return res; }
      api.annotations.set(docId, o.scaleBarItems(res, c, SB_TAG), { tag: SB_TAG });
      return res;
    };
    const had = previous.length > 0;
    const v = await api.dialog({
      title: api.tr('dlg.ov.sbTitle'), okLabel: api.tr('dlg.ok'),
      fields: [
        { type: 'number', id: 'width', label: api.tr('dlg.ov.sbWidth', { unit }), value: cfg.hBarWidth, step: 'any', decimals: digitsOf(cfg.hDigits) },
        { type: 'number', id: 'height', label: api.tr('dlg.ov.sbHeight', { unit }), value: cfg.vBarHeight, step: 'any', decimals: digitsOf(cfg.vDigits) },
        { type: 'number', id: 'thickness', labelKey: 'dlg.ov.sbThickness', value: cfg.barThicknessInPixels, min: 1, integer: true },
        { type: 'number', id: 'fontSize', labelKey: 'dlg.ov.sbFontSize', value: cfg.fontSize, min: 1, max: 2 * Math.max(img.width, img.height), integer: true },
        { type: 'choice', id: 'color', labelKey: 'dlg.ov.sbColor', value: cfg.color, options: opts('dlg.ov.c.', o.SB_COLORS) },
        { type: 'choice', id: 'background', labelKey: 'dlg.ov.sbBackground', value: cfg.bcolor, options: opts('dlg.ov.c.', o.SB_BCOLORS) },
        { type: 'choice', id: 'location', labelKey: 'dlg.ov.sbLocation', value: cfg.location, options: opts('dlg.ov.loc.', o.SB_LOCATIONS) },
        { type: 'check', id: 'horizontal', labelKey: 'dlg.ov.sbHorizontal', value: cfg.showHorizontal },
        { type: 'check', id: 'vertical', labelKey: 'dlg.ov.sbVertical', value: cfg.showVertical },
        { type: 'check', id: 'bold', labelKey: 'dlg.ov.sbBold', value: cfg.boldText },
        { type: 'check', id: 'hideText', labelKey: 'dlg.ov.sbHideText', value: cfg.hideText },
        { type: 'check', id: 'serif', labelKey: 'dlg.ov.sbSerif', value: cfg.serifFont },
        { type: 'check', id: 'overlay', labelKey: 'dlg.ov.sbOverlay', value: cfg.useOverlay },
        ...(had ? [{ type: 'check', id: 'removeBar', labelKey: 'dlg.ov.sbRemove', value: false }] : [])],
      validate(vals) {
        const bad = {};
        if (vals.removeBar) return null;
        if (vals.horizontal && !(vals.width > 0)) bad.width = 'dlg.ov.sbPositive';
        if (vals.vertical && !(vals.height > 0)) bad.height = 'dlg.ov.sbPositive';
        // "At Selection" without a selection: MissingRoiException, nothing is drawn
        if (vals.location === 'At Selection' && !roiBox) bad.location = 'dlg.ov.sbNeedsSelection';
        return Object.keys(bad).length ? bad : null;
      },
      preview: {
        onChange(vals) {
          if (!vals) { api.annotations.set(docId, previous, { tag: SB_TAG }); return; }
          if (vals.removeBar) { api.annotations.remove(docId, { tag: SB_TAG }); return; }
          show(fromValues(vals));
        }
      }
    });
    if (!v) { api.annotations.set(docId, previous, { tag: SB_TAG }); return; }       // Cancel: `removeScalebar(); restoreOverlayScaleBar();`
    if (v.removeBar) { api.annotations.remove(docId, { tag: SB_TAG }); return; }       // "Remove Scale Bar"
    const done = fromValues(v);
    const persisted = {};
    for (const k of CFG_KEYS) persisted[k] = done[k];
    api.settings.set('ov.scaleBar', persisted);                                       // persistConfiguration()
    if (done.useOverlay) {
      show(done);
      return;
    }
    // Overlay off: the bar is written into the pixels, every channel with the value of its own LUT
    const res = geometry(done);
    if (!res) return;
    const params = burnParams(info, done, res);
    const ran = await api.run('paintMask', params, { docId, channel: 'all', noRoi: true, labelKey: 'op.paintMask' });
    if (ran) api.annotations.remove(docId, { tag: SB_TAG });          // `removeScalebar()` first: a previous overlay bar goes
  }

  // ───────────────────────────── the overlay as ImageJ draws it into pixels (Flatten) ─────────────────────────────

  /**
   * burnItems(ctx, items, opts): the overlay items (and a selection) drawn at scale 1 the way ImageJ's Roi.drawOverlay does on a flattened
   * image: 1-pixel outlines on whole pixels (a rectangle w × h outlines w + 1 × h + 1 pixels, java.awt drawRect), fills inside, the
   * default stroke colour for items that have none, the stroke width of the item; text from its top-left anchor. opts = { selection,
   * selectionColor (css), labels ({ show, names, color, fontSize, bold }), plane ({ c, z, t } 1-based, the plane being flattened) }.
   * Antialiased ovals, polygons and text come from the browser's canvas: their edge pixels differ from Java2D's.
   */
  function burnItems(ctx, items, opts) {
    const o = opts || {};
    const selColor = o.selectionColor || '#ffff00';
    const onPlane = (pos) => {
      if (!pos || !o.plane) return true;
      if (pos.n > 0 && o.plane.n > 0) return pos.n === o.plane.n;
      return (!(pos.c > 0) || pos.c === o.plane.c) && (!(pos.z > 0) || pos.z === o.plane.z) && (!(pos.t > 0) || pos.t === o.plane.t);
    };
    const path = (roi) => {
      ctx.beginPath();
      switch (roi.type) {
        case 'rect': {
          const cd = roi.cornerDiameter > 0 ? roi.cornerDiameter : 0;
          if (cd > 0 && typeof ctx.roundRect === 'function') ctx.roundRect(roi.x + 0.5, roi.y + 0.5, roi.w, roi.h, Math.min(cd / 2, roi.w / 2, roi.h / 2));
          else ctx.rect(roi.x + 0.5, roi.y + 0.5, roi.w, roi.h);
          return true;
        }
        case 'oval': ctx.ellipse(roi.x + roi.w / 2, roi.y + roi.h / 2, Math.max(0, roi.w / 2), Math.max(0, roi.h / 2), 0, 0, Math.PI * 2); return true;
        case 'polygon': case 'freehand': case 'traced': {
          (roi.points || []).forEach(([x, y], i) => (i ? ctx.lineTo(x + 0.5, y + 0.5) : ctx.moveTo(x + 0.5, y + 0.5)));
          ctx.closePath();
          return true;
        }
        case 'line': ctx.moveTo(roi.x1 + 0.5, roi.y1 + 0.5); ctx.lineTo(roi.x2 + 0.5, roi.y2 + 0.5); return false;
        case 'polyline': case 'freeline': case 'angle':
          (roi.points || []).forEach(([x, y], i) => (i ? ctx.lineTo(x + 0.5, y + 0.5) : ctx.moveTo(x + 0.5, y + 0.5)));
          return false;
        default: return false;
      }
    };
    const arrowHead = (roi, color, width) => {
      const a = roi.arrow || {};
      if (a.style === 'headless') return;
      const head = (a.headSize > 0 ? a.headSize : 10) + width * 0.5;
      const one = (x1, y1, x2, y2) => {
        const ang = Math.atan2(y2 - y1, x2 - x1);
        const spread = a.style === 'bar' ? Math.PI / 2 : Math.PI / 7;
        ctx.beginPath();
        ctx.moveTo(x2 + 0.5, y2 + 0.5);
        ctx.lineTo(x2 + 0.5 - head * Math.cos(ang - spread), y2 + 0.5 - head * Math.sin(ang - spread));
        if (a.style === 'notched') ctx.lineTo(x2 + 0.5 - head * 0.6 * Math.cos(ang), y2 + 0.5 - head * 0.6 * Math.sin(ang));
        ctx.lineTo(x2 + 0.5 - head * Math.cos(ang + spread), y2 + 0.5 - head * Math.sin(ang + spread));
        if (a.style === 'open') { ctx.strokeStyle = color; ctx.stroke(); return; }
        ctx.closePath();
        ctx.fillStyle = color;
        if (a.outline) { ctx.strokeStyle = color; ctx.stroke(); } else ctx.fill();
      };
      one(roi.x1, roi.y1, roi.x2, roi.y2);
      if (a.double) one(roi.x2, roi.y2, roi.x1, roi.y1);
    };
    const drawText = (it) => {
      const size = it.size || 12;
      ctx.font = (it.bold ? 'bold ' : '') + size + 'px ' + (it.serif ? '"Times New Roman", serif' : 'Arial, sans-serif');
      ctx.textBaseline = 'top';
      ctx.textAlign = it.align === 'center' ? 'center' : it.align === 'right' ? 'right' : 'left';
      const lines = String(it.text).split('\n');
      const lh = Math.ceil(1.31 * size);
      if (it.background) {
        const w = Math.max(...lines.map((l) => ctx.measureText(l).width));
        const left = it.align === 'center' ? it.x - w / 2 : it.align === 'right' ? it.x - w : it.x;
        ctx.fillStyle = it.background; ctx.fillRect(left, it.y, w + 2, lh * lines.length + 2);
      }
      ctx.fillStyle = it.color || '#ffffff';
      lines.forEach((l, k) => ctx.fillText(l, it.x + (it.align === 'left' || !it.align ? 1 : 0), it.y + 1 + k * lh));
    };
    const drawRoi = (roi, stroke, width, fill) => {
      const color = stroke || (fill ? null : selColor);
      ctx.lineWidth = width > 1 ? width : 1;
      ctx.lineJoin = 'miter'; ctx.lineCap = 'butt';
      if (roi.type === 'point') {
        ctx.fillStyle = color || selColor;
        for (const [x, y] of roi.points || []) ctx.fillRect(Math.floor(x) - 1, Math.floor(y) - 1, 3, 3);
        return;
      }
      if (roi.type === 'mask') {
        if (!roi.rle || !(roi.w > 0)) return;
        ctx.fillStyle = fill || color || selColor;
        let pos = 0, on = false;
        for (const run of roi.rle) {
          if (on) { let p = pos, rem = run; while (rem > 0) { const row = Math.floor(p / roi.w), c = p % roi.w, len = Math.min(rem, roi.w - c); ctx.fillRect(roi.x + c, roi.y + row, len, 1); p += len; rem -= len; } }
          pos += run; on = !on;
        }
        return;
      }
      if (roi.type === 'rect' && roi.text && typeof roi.text === 'object') {
        const fn = String(roi.text.font || '');
        drawText({ x: roi.x, y: roi.y, text: roi.text.text, size: roi.text.size, bold: (roi.text.style & 1) === 1, serif: /serif/i.test(fn) && !/sans/i.test(fn),
          align: 'left', color: stroke || roi.text.color || '#ffffff' });
        return;
      }
      const closed = path(roi);
      if (closed && fill) {
        ctx.fillStyle = fill;
        if (roi.type === 'rect' && !(roi.cornerDiameter > 0)) ctx.fillRect(roi.x, roi.y, roi.w, roi.h); else ctx.fill();
        if (!stroke) return;
      }
      if (color) { ctx.strokeStyle = color; ctx.stroke(); }
      if (roi.type === 'line' && roi.arrow) arrowHead(roi, color || selColor, width > 1 ? width : 1);
    };
    const label = (it, i) => {
      const lab = o.labels;
      if (!lab || !lab.show) return;
      const roi = it.kind === 'roi' ? it.roi : null;
      let b = null;
      try { b = roi && typeof IJRoi !== 'undefined' ? IJRoi.bounds(roi) : null; } catch (e) { b = null; }
      if (!b) return;
      const text = lab.names && (it.name || (roi && roi.name)) ? String(it.name || roi.name) : String(i + 1);
      const size = lab.fontSize > 0 ? lab.fontSize : 12;
      ctx.font = (lab.bold ? 'bold ' : '') + size + 'px Arial, sans-serif';
      ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      ctx.fillStyle = lab.color || '#ffffff';
      ctx.fillText(text, b.x + b.w / 2, b.y + b.h / 2);
    };
    (items || []).forEach((it, i) => {
      if (!it || it.hidden || !onPlane(it.position)) return;
      ctx.save();
      try {
        if (it.kind === 'roi' && it.roi) { drawRoi(it.roi, it.stroke || null, it.width || it.roi.strokeWidth || 0, it.fill || null); label(it, i); }
        else if (it.kind === 'text') drawText(it);
        else if (it.kind === 'rect') { ctx.fillStyle = it.fill || 'rgba(255,255,0,0.25)'; ctx.fillRect(it.x, it.y, it.w, it.h); }
        else if (it.kind === 'marker') { ctx.fillStyle = it.color || '#ffff00'; ctx.fillRect(Math.floor(it.x) - 1, Math.floor(it.y) - 1, 3, 3); }
        else if (it.kind === 'shapes') {
          ctx.strokeStyle = it.stroke || selColor; ctx.fillStyle = it.stroke || selColor; ctx.lineWidth = it.width > 1 ? it.width : 1;
          const L = it.lines || [], Cc = it.circles || [], Pp = it.points || [];
          if (L.length >= 4) { ctx.beginPath(); for (let k = 0; k + 3 < L.length; k += 4) { ctx.moveTo(L[k] + 0.5, L[k + 1] + 0.5); ctx.lineTo(L[k + 2] + 0.5, L[k + 3] + 0.5); } ctx.stroke(); }
          if (Cc.length >= 3) { ctx.beginPath(); for (let k = 0; k + 2 < Cc.length; k += 3) { ctx.moveTo(Cc[k] + Cc[k + 2], Cc[k + 1]); ctx.arc(Cc[k], Cc[k + 1], Math.max(0, Cc[k + 2]), 0, Math.PI * 2); } ctx.stroke(); }
          for (let k = 0; k + 1 < Pp.length; k += 2) ctx.fillRect(Math.floor(Pp[k]), Math.floor(Pp[k + 1]), 1, 1);
        }
      } catch (e) { /* one bad item never stops the others */ }
      ctx.restore();
    });
    if (o.selection) { ctx.save(); try { drawRoi(o.selection, o.selection.stroke || selColor, o.selection.strokeWidth || 0, o.selection.fill || null); } catch (e) { /* skipped */ } ctx.restore(); }
  }
  G.IJOvBurn = burnItems;

  /** Overlay labels of a document (Overlay.drawLabels / useNamesAsLabels / setLabelColor / setLabelFontSize, Image › Overlay › Labels…): page
   *  session state, drawn by the view (IJView.setOverlayLabels). */
  const LABELS = new Map();
  function setLabels(api, docId, labels) {
    const clean = labels && typeof labels === 'object' ? {
      show: !!labels.show, names: !!labels.names, bold: !!labels.bold, background: !!labels.background, scale: !!labels.scale,
      color: typeof labels.color === 'string' && /^#[0-9a-f]{6}$/i.test(labels.color) ? labels.color : null,
      fontSize: Number.isFinite(labels.fontSize) && labels.fontSize > 0 && labels.fontSize < 1000 ? labels.fontSize : 12
    } : null;
    if (clean) LABELS.set(docId, clean); else LABELS.delete(docId);
    if (typeof IJView !== 'undefined' && typeof IJView.setOverlayLabels === 'function') IJView.setOverlayLabels(docId, clean);
    return clean;
  }

  /** A picture the page is about to draw at w × h: refused before any canvas exists when it is larger than a canvas may be (64 Mpx) or when the
   *  engine has no room for the RGB image it becomes (3 bytes a pixel) beside the RGBA read back (4 bytes a pixel, transferred to the worker). */
  const PICTURE_MAX_PIXELS = 64 * 1024 * 1024;
  function checkPicture(api, w, h) {
    if (!(w > 0 && h > 0) || w * h > PICTURE_MAX_PIXELS) throw ovError('IJ_TOO_LARGE');
    const free = api && typeof api.freeBytes === 'function' ? api.freeBytes() : Infinity;
    if (w * h * 7 > free) throw ovError('IJ_OVER_BUDGET');
  }
  /** A 2D canvas of w × h (OffscreenCanvas when the browser has it). */
  UI.surface = function (w, h) {
    try {
      let c = null;
      if (typeof OffscreenCanvas !== 'undefined') c = new OffscreenCanvas(w, h);
      else if (typeof document !== 'undefined' && document && typeof document.createElement === 'function') { c = document.createElement('canvas'); c.width = w; c.height = h; }
      const ctx = c && typeof c.getContext === 'function' ? c.getContext('2d', { willReadFrequently: true }) : null;
      return ctx ? { canvas: c, ctx } : null;
    } catch (e) { return null; }
  };
  /** The image as displayed (its LUTs and display range, the plane on screen) at scale 1, drawn on a fresh surface. */
  UI.displayed = async function (api, docId, w, h) {
    const s = UI.surface(w, h);
    if (!s) throw ovError('IJ_OV_LABEL_CANVAS');
    const blob = await api.renderPng(docId);
    const bmp = await createImageBitmap(blob);
    s.ctx.drawImage(bmp, 0, 0);
    if (typeof bmp.close === 'function') bmp.close();
    return s;
  };

  /** ImagePlus.flatten (Image › Overlay › Flatten, Overlay.flatten): a new RGB image with the overlay and the selection burned in, titled by
   *  WindowManager.getUniqueName. → the new document id. */
  async function flattenDoc(api, docId) {
    const st = api.state();
    const info = (st.docs || []).find((d) => d.docId === docId) || (st.doc && st.doc.docId === docId ? st.doc : null);
    if (!info) throw ovError('IJ_NEEDS_IMAGE');
    const w = info.width, h = info.height;
    checkPicture(api, w, h);
    const s = await UI.displayed(api, docId, w, h);
    const ann = api.annotations.get(docId);
    const roi = st.doc && st.doc.docId === docId ? st.roi : null;
    const sel = OV() ? OV().decodeColor(api.settings.get('colors.selection'), null) : null;
    const pos = typeof api.position === 'function' ? api.position(docId) : null;
    // `if (overlay2!=null && imp2.getRoi()!=null && !(imp2.getRoi() instanceof PointRoi)) imp2.deleteRoi();`
    const keepRoi = roi && (!(ann && ann.items.length) || roi.type === 'point');
    burnItems(s.ctx, ann && ann.visible !== false ? ann.items : [], { selection: keepRoi ? roi : null, selectionColor: sel ? OV().cssOpaque(sel) : '#ffff00',
      labels: LABELS.get(docId) || null, plane: pos ? { c: (pos.c | 0) + 1, z: (pos.z | 0) + 1, t: (pos.t | 0) + 1 } : null });
    const titles = (st.docs || []).map((d) => d.name);
    const name = typeof IJEdit !== 'undefined' ? IJEdit.makeUniqueName(info.name, titles) : info.name + '-1';
    // the RGBA pixels go to the worker as they are (transferred): the planes are split there, not on this thread
    return api.addDoc({ name, width: w, height: h, calibration: info.calibration, rgba: s.ctx.getImageData(0, 0, w, h).data });
  }

  /** A plot drawn into an image (Plot.makeHighResolution): white background, black axes, as ImageJ's plot images are. */
  function plotPicture(api, spec, w, h) {
    checkPicture(api, w, h);
    const s = UI.surface(w, h);
    if (!s || typeof IJPlot === 'undefined') throw ovError('IJ_OV_LABEL_CANVAS');
    const frameW = spec && spec.style && spec.style.frame && spec.style.frame.w > 0 ? spec.style.frame.w : 600;
    IJPlot.draw(s.canvas, spec, { fg: '#000000', grid: 'rgba(0,0,0,0.12)', bg: '#ffffff', dpr: Math.max(1, w / (frameW + 96)) });
    return s.ctx.getImageData(0, 0, w, h).data;
  }
  async function plotImage(api, spec, w, h, title) {
    return api.addDoc({ name: String(title || 'Plot'), width: w, height: h, rgba: plotPicture(api, spec, w, h) });
  }

  // ───────────────────────────── macro host extension (FINISH.md §3.4) ─────────────────────────────
  let macroPlotSeq = 0;
  const MACRO_FONT = { last: null };
  const MACRO_PLOTS = new Map();   // id → { spec, win, title }, when the app has no plots api yet
  function plotsApiOf(api) { return api && api.plots && typeof api.plots.list === 'function' ? api.plots : null; }
  /** The x / y values of a plot spec: the first series (Plot.getXValues of ImageJ: the main data set). */
  function valuesOfSpec(spec) {
    const ser = (spec && Array.isArray(spec.series) ? spec.series : []).filter((s) => s && s.x && s.y);
    const first = ser[0] || { x: [], y: [] };
    return { x: Array.from(first.x, Number), y: Array.from(first.y, Number), series: ser.map((s) => ({ label: s.label || null, x: Array.from(s.x, Number), y: Array.from(s.y, Number) })) };
  }
  const HOST = (G.IJMacroHostExt = Array.isArray(G.IJMacroHostExt) ? G.IJMacroHostExt : []);
  HOST.push({
    id: 'ov',
    rpc: {
      'overlay.get': async (api, x) => {
        const a = api.annotations.get(x.docId);
        return { visible: a.visible !== false, items: a.items, labels: LABELS.get(x.docId) || null };
      },
      'plot.show': async (api, x) => {
        const spec = x && x.plot && typeof x.plot === 'object' ? x.plot : null;
        if (!spec) throw ovError('IJ_BAD_ARGS');
        const P = plotsApiOf(api);
        if (x.id) {
          if (P && P.update(x.id, spec)) return { id: x.id };
          const m = MACRO_PLOTS.get(x.id);
          if (m) { m.spec = spec; m.title = spec.title; if (m.win && typeof m.win.redraw === 'function') m.win.redraw(); return { id: x.id }; }
        }
        const win = api.openPlot(spec, { kind: 'macro' });
        if (P) { const list = P.list(); const last = list[list.length - 1]; return { id: last ? last.id : null }; }
        const id = 'mplot-' + (++macroPlotSeq);
        MACRO_PLOTS.set(id, { spec, win, title: spec.title });
        return { id };
      },
      'plot.values': async (api, x) => {
        const P = plotsApiOf(api);
        let rec = null;
        if (P) {
          if (x && x.id) rec = P.get(x.id);
          else { const list = P.list(); const last = list[list.length - 1]; rec = last ? P.get(last.id) : null; }
        } else {
          const ids = Array.from(MACRO_PLOTS.keys());
          const id = x && x.id ? x.id : ids[ids.length - 1];
          const m = id ? MACRO_PLOTS.get(id) : null;
          if (m) rec = { id, title: m.title, spec: m.spec };
        }
        if (!rec || !rec.spec) return { found: false };
        return Object.assign({ found: true, id: rec.id, title: rec.title || '' }, valuesOfSpec(rec.spec));
      },
      'plot.image': async (api, x) => {
        const w = Math.round(Number(x.width)), h = Math.round(Number(x.height));
        if (!(w > 0 && h > 0 && w * h <= PICTURE_MAX_PIXELS)) throw ovError('IJ_BAD_ARGS');
        return { docId: await plotImage(api, x.plot, w, h, x.title) };
      },
      // the plot window as ImageJ's PlotWindow image (Plot.show): its pixels at the image size, RGBA, for the worker to make the image the
      // macro sees (title, size, pixels; ij-macro-gfx.js)
      'plot.pixels': async (api, x) => {
        const w = Math.round(Number(x.width)), h = Math.round(Number(x.height));
        if (!(w > 0 && h > 0 && w * h <= PICTURE_MAX_PIXELS) || !x.plot || typeof x.plot !== 'object') throw ovError('IJ_BAD_ARGS');
        return { width: w, height: h, rgba: plotPicture(api, x.plot, w, h) };
      },
      // close() of the image a shown plot is in a macro: its window goes too (ImageJ closes the PlotWindow)
      'plot.close': async (api, x) => {
        const id = x && typeof x.id === 'string' ? x.id : null;
        if (!id) return { closed: false };
        const m = MACRO_PLOTS.get(id);
        if (m) { MACRO_PLOTS.delete(id); if (m.win && typeof m.win.close === 'function') m.win.close(); return { closed: true }; }
        const P = plotsApiOf(api);
        return { closed: !!(P && typeof P.close === 'function' && P.close(id)) };
      },
      'image.flatten': async (api, x) => ({ docId: await flattenDoc(api, x.docId) })
    },
    write: {
      'overlay.set': (api, x) => {
        if (Array.isArray(x.items)) api.annotations.set(x.docId, x.items);
        if (typeof x.visible === 'boolean') api.annotations.setVisible(x.docId, x.visible);
        if (x.labels !== undefined) setLabels(api, x.docId, x.labels);
      },
      'font.set': (api, x) => {
        // the macro's last setFont, kept for this page session (Functions.setFont sets the macro's own font: the text tool's default font
        // follows Edit › Options › Fonts, not this); not a package setting
        if (x && typeof x.name === 'string') MACRO_FONT.last = { name: x.name, size: Number(x.size) || 12, style: String(x.style || 'plain'),
          antialiased: !!x.antialiased, justification: ['left', 'center', 'right'].indexOf(x.justification) >= 0 ? x.justification : 'left' };
      }
    }
  });

  // ───────────────────────────── Image › Overlay: Flatten, Labels…, List Elements, Measure Overlay, Overlay Options… ─────────────────────────────

  async function flattenRun(api) {
    const st = api.state();
    if (!st.doc) return;
    await flattenDoc(api, st.doc.docId);
  }

  /** OverlayLabels.showDialog: colour, font size, show labels, names, backgrounds, bold — applied to the image's overlay labels. */
  const LABEL_SIZES = ['7', '8', '9', '10', '12', '14', '18', '24', '28', '36', '48', '72'];
  const LABEL_COLORS = ['red', 'green', 'blue', 'magenta', 'cyan', 'yellow', 'orange', 'black', 'white', 'gray', 'lightgray', 'darkgray', 'pink'];
  async function labelsRun(api) {
    const st = api.state();
    if (!st.doc) return;
    const docId = st.doc.docId;
    const cur = LABELS.get(docId) || stored(api, 'ov.labels');
    const colorName = (() => {
      const c = typeof cur.color === 'string' ? cur.color.toLowerCase() : '#ffffff';
      for (const n of LABEL_COLORS) { const d = OV() && OV().decodeColor(n, null); if (d && OV().cssOpaque(d) === c) return n; }
      return 'white';
    })();
    const v = await api.dialog({ title: api.tr('dlg.ov.labelsTitle'), okLabel: api.tr('dlg.ok'), fields: [
      { type: 'choice', id: 'color', ijKey: 'color', labelKey: 'dlg.ov.labelsColor', value: colorName, options: LABEL_COLORS.map((c) => ({ value: c, label: c })) },
      { type: 'choice', id: 'fontSize', ijKey: 'font', labelKey: 'dlg.ov.labelsFont', value: String(cur.fontSize || 12), options: LABEL_SIZES.map((s) => ({ value: s, label: s })) },
      { type: 'check', id: 'show', ijKey: 'show', labelKey: 'dlg.ov.labelsShow', value: !!cur.show },
      { type: 'check', id: 'names', ijKey: 'use', labelKey: 'dlg.ov.labelsNames', value: !!cur.names },
      { type: 'check', id: 'background', ijKey: 'draw', labelKey: 'dlg.ov.labelsBackground', value: !!cur.background },
      { type: 'check', id: 'bold', ijKey: 'bold', labelKey: 'dlg.ov.labelsBold', value: !!cur.bold }] });
    if (!v) return;
    const d = OV() ? OV().decodeColor(v.color, null) : null;
    // `if ((showNames&&!showNames2) || colorChanged || sizeChanged) showLabels = true`
    const sizeChanged = Number(v.fontSize) !== (cur.fontSize || 12), colorChanged = v.color !== colorName;
    const show = v.show || (v.names && !cur.names) || colorChanged || sizeChanged;
    const labels = setLabels(api, docId, { show, names: v.names, background: v.background, bold: v.bold, fontSize: Number(v.fontSize) || 12,
      color: d ? OV().cssOpaque(d) : '#ffffff' });
    api.settings.set('ov.labels', labels);
  }

  /** OverlayCommands.listRois: a table "Overlay Elements of <title>", one row per element. */
  const TYPE_NAMES = { rect: 'Rectangle', oval: 'Oval', polygon: 'Polygon', freehand: 'Freehand', traced: 'Traced', line: 'Straight Line', polyline: 'Polyline',
    freeline: 'Freeline', angle: 'Angle', point: 'Point', mask: 'Composite' };
  /** Colors.colorToString of a stored css colour ('#rrggbb' / '#rrggbbaa'): a name, '#aarrggbb' with alpha, or 'none'. */
  function colorText(c) {
    if (!c || typeof c !== 'string' || !OV()) return 'none';
    const argb = c.length === 9 ? '#' + c.slice(7) + c.slice(1, 7) : c;
    const d = OV().decodeColor(argb, null);
    return d ? OV().colorName(d.rgb, d.alpha) : 'none';
  }
  function elementRows(items) {
    return items.map((it, i) => {
      const roi = it.kind === 'roi' ? it.roi : null;
      let b = null;
      try { b = roi && typeof IJRoi !== 'undefined' ? IJRoi.bounds(roi) : null; } catch (e) { b = null; }
      if (!b && it.kind === 'text') b = { x: Math.round(it.x), y: Math.round(it.y), w: 0, h: 0 };
      const type = roi ? (roi.type === 'line' && roi.arrow ? 'Arrow' : roi.type === 'rect' && roi.text ? 'Text' : TYPE_NAMES[roi.type] || roi.type)
        : it.kind === 'text' ? 'Text' : it.kind === 'shapes' ? 'Composite' : 'Rectangle';
      const width = it.width || (roi && roi.strokeWidth) || 0;
      const pos = it.position || {};
      const points = roi && Array.isArray(roi.points) ? roi.points.length : roi && roi.type === 'line' ? 2 : roi ? 4 : 0;
      return [i, it.name || (roi && roi.name) || '', type, roi && roi.group > 0 ? String(roi.group) : 'none', b ? b.x : 0, b ? b.y : 0, b ? b.w : 0, b ? b.h : 0, points,
        colorText(it.stroke || it.color || null), colorText(it.fill || null), OV() ? OV().d2s(width, width === Math.trunc(width) ? 0 : 1) : String(width),
        pos.n > 0 ? pos.n : 0, pos.c | 0, pos.z | 0, pos.t | 0];
    });
  }
  async function listRun(api) {
    const st = api.state();
    if (!st.doc) return;
    const items = itemsOf(api, st.doc.docId);
    if (!items.length) return;
    api.openTable('Overlay Elements of ' + st.doc.name, ['Index', 'Name', 'Type', 'Group', 'X', 'Y', 'Width', 'Height', 'Points', 'Color', 'Fill', 'LWidth', 'Pos', 'C', 'Z', 'T'],
      elementRows(items));
  }

  /** OverlayCommands.measure: every element measured as the selection (Analyze › Measure), the selection put back. */
  async function measureRun(api) {
    const st = api.state();
    if (!st.doc) return;
    const docId = st.doc.docId;
    const items = itemsOf(api, docId);
    if (!items.length) throw ovError('IJ_OV_NO_OVERLAY');
    const roi0 = st.roi || null;
    try {
      for (const it of items) {
        const roi = it.kind === 'roi' ? it.roi : null;
        if (!roi) continue;
        api.setRoi(roi, { docId });
        await api.runCommand('analyzeMeasure');
      }
    } finally { api.setRoi(roi0, { docId }); }
  }

  /** OverlayCommands.options → RoiProperties("Overlay Options"): the default stroke / width / fill of new overlay elements; Apply sets them on
   *  every element of the overlay; Show labels / Hide. */
  async function optionsRun(api) {
    const st = api.state();
    const docId = st.doc ? st.doc.docId : null;
    const memory = stored(api, 'ov.add');
    const items = docId !== null ? itemsOf(api, docId) : [];
    const fields = [
      { type: 'string', id: 'stroke', ijKey: 'stroke', labelKey: 'dlg.ov.stroke', value: typeof memory.stroke === 'string' && memory.stroke ? memory.stroke : 'none' },
      { type: 'number', id: 'width', ijKey: 'width', labelKey: 'dlg.ov.width', value: num(memory.width, 0), min: 0, step: 'any', decimals: 0 },
      { type: 'string', id: 'fill', ijKey: 'fill', labelKey: 'dlg.ov.fill', value: typeof memory.fill === 'string' && memory.fill ? memory.fill : 'none' },
      { type: 'check', id: 'setPositions', ijKey: 'set', labelKey: 'dlg.ov.setPositions', value: !!memory.setPositions }];
    if (items.length) fields.push({ type: 'check', id: 'apply', ijKey: 'apply', labelKey: 'dlg.ov.apply', value: false },
      { type: 'check', id: 'showLabels', ijKey: 'show', labelKey: 'dlg.ov.labelsShow', value: !!(LABELS.get(docId) || {}).show },
      { type: 'check', id: 'hide', ijKey: 'hide', labelKey: 'dlg.ov.hide', value: false });
    const v = await api.dialog({ title: api.tr('dlg.ov.optionsTitle'), okLabel: api.tr('dlg.ok'), fields });
    if (!v) return;
    api.settings.set('ov.add', { stroke: v.stroke, width: v.width, fill: v.fill, setPositions: !!v.setPositions });
    if (!items.length || docId === null) return;
    if (v.hide) { api.annotations.setVisible(docId, false); return; }
    setLabels(api, docId, Object.assign({}, LABELS.get(docId) || {}, { show: !!v.showLabels, background: true }));
    api.annotations.setVisible(docId, true);
    if (!v.apply) return;
    const stroke = OV() ? OV().decodeColor(v.stroke, null) : null, fill = OV() ? OV().decodeColor(v.fill, null) : null;
    api.annotations.set(docId, items.map((it) => {
      if (it.kind !== 'roi') return it;
      const out = Object.assign({}, it);
      if (stroke) out.stroke = OV().cssOpaque(stroke);
      out.width = v.width;
      out.fill = fill ? OV().cssRgba(fill) : null;
      if (!v.setPositions) delete out.position;
      return out;
    }));
  }

  const overlayOf = (fn) => async (api) => { const st = api.state(); if (st.doc) fn(api, st.doc.docId); };

  IJApp.extend({
    pkg: 'ov',
    errors: {
      IJ_OV_NO_OVERLAY: 'err.ovNoOverlay', IJ_OV_MANAGER_EMPTY: 'err.ovManagerEmpty', IJ_OV_NO_ROI_ITEMS: 'err.ovNoRoiItems',
      IJ_OV_LABEL_TOO_LARGE: 'err.ovLabelTooLarge', IJ_OV_LABEL_CANVAS: 'err.ovLabelCanvas', IJ_NEEDS_IMAGE: 'err.ovNoImage'
    },
    commands: [
      // Image › Overlay (IJ_Props.txt overlay01-14; Add Image… and Image to Selection… need an image element the Studio's overlay does not have)
      { id: 'overlayAddSelection', menu: ['Image', 'Overlay'], order: 10, shortcut: 'b', keys: ['b'], enabled: idle, run: addSelection },
      { id: 'ovFlatten', menu: ['Image', 'Overlay'], order: 25, enabled: idle, run: flattenRun },
      { id: 'overlayHide', menu: ['Image', 'Overlay'], order: 30, enabled: idle, run: overlayOf((api, id) => api.annotations.setVisible(id, false)) },
      { id: 'overlayShow', menu: ['Image', 'Overlay'], order: 40, enabled: idle, run: overlayOf((api, id) => api.annotations.setVisible(id, true)) },
      { id: 'overlayFromManager', menu: ['Image', 'Overlay'], order: 50, enabled: idle, run: fromRoiManager },
      { id: 'overlayToManager', menu: ['Image', 'Overlay'], order: 60, enabled: idle, run: toRoiManager },
      { id: 'overlayRemove', menu: ['Image', 'Overlay'], order: 70, enabled: idle, run: overlayOf((api, id) => api.annotations.set(id, [])) },
      { id: 'overlayToggle', menu: ['Image', 'Overlay'], order: 80, enabled: idle, run: overlayOf((api, id) => api.annotations.setVisible(id, 'toggle')) },
      { id: 'ovLabels', menu: ['Image', 'Overlay'], order: 90, separatorBefore: true, enabled: idle, run: labelsRun },
      { id: 'ovListElements', menu: ['Image', 'Overlay'], order: 100, enabled: idle, run: listRun },
      { id: 'ovMeasure', menu: ['Image', 'Overlay'], order: 110, enabled: idle, run: measureRun },
      { id: 'ovOptions', menu: ['Image', 'Overlay'], order: 120, enabled: (st) => !st.busy, run: optionsRun },
      // Analyze › Tools
      { id: 'toolsScaleBar', menu: ['Analyze', 'Tools'], order: 60, enabled: idle, run: scaleBarRun },
      { id: 'toolsGrid', menu: ['Analyze', 'Tools'], order: 90, enabled: idle, run: gridRun }
    ]
  });
})();
