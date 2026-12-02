/* ij-cmds-bg.js — menu commands of package P1 (bg): Subtract Background, Enhance Contrast.
 *
 * Runs on the page only, before IJApp.mount. Every call goes through the documented extension API (ij-app.js).
 *
 *   Process > Subtract Background…   BackgroundSubtracter.showDialog: Rolling ball radius [50, pixels], Light
 *        background [off here, on in ImageJ (Prefs "bs.background"): see `last` below], Create background (don't subtract), Sliding
 *        paraboloid, Disable smoothing, Preview. "Separate colors" is for RGB images (not offered). A selection is
 *        ignored (the plugin has no SUPPORTS_MASKING flag).
 *   Process > Enhance Contrast…      ContrastEnhancer.showDialog: Saturated pixels [0.35 %], Normalize (not on a
 *        multi-channel image: it is a CompositeImage there), Update all when normalizing (area selection, not
 *        composite), Equalize histogram; plus the "Classic equalization" choice ImageJ takes from the Alt key.
 *        Without Normalize the result is the display range of the channel (api.setDisplay), the pixels are not touched.
 *
 * The dialog values of the last run are kept for the session (ImageJ's static fields): radius, light background,
 * create background, sliding paraboloid, smoothing; saturated pixels and equalize. ImageJ resets `normalize` and
 * `entireImage` on every run (instance fields): so do we.
 */
(function () {
  'use strict';
  if (typeof IJApp === 'undefined' || typeof IJApp.extend !== 'function') return;

  const AREA = { rect: 1, oval: 1, polygon: 1, freehand: 1, mask: 1 };
  // Deliberate departure from ImageJ (Prefs bs.background = true): this platform shows fluorescence, a dark background, and the default inverted such images.
  const last = { radius: 50, light: false, separate: false, create: false, sliding: false, noSmooth: false, saturated: 0.35, equalize: false };

  function codeError(code) { return Object.assign(new Error(code), { code }); }

  /* The bounding rectangle of an area selection, clipped to the image: ImagePlus.getProcessor() hands
   * equalize() `ip.setRoi(roi.getBounds())`. null when there is no area selection (the whole image). */
  function boundsRect(roi, info) {
    if (!roi || !AREA[roi.type] || typeof IJRoi === 'undefined') return null;
    // every area type: IJRoi.bounds (a polygon / freehand / mask carries points or runs, not x / y / w / h)
    const bb = IJRoi.bounds(roi);
    const x0 = Math.max(0, bb.x), y0 = Math.max(0, bb.y);
    const x1 = Math.min(info.width, bb.x + bb.w), y1 = Math.min(info.height, bb.y + bb.h);
    if (!(x1 > x0 && y1 > y0)) return null;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  async function subtractBackground(api) {
    const st = api.state();
    const info = st.doc;
    if (!info) return;
    const multi = (info.channels || []).length > 1;
    const fields = [
      { type: 'number', id: 'radius', labelKey: 'dlg.bg.radius', value: last.radius, step: 5, decimals: 1, unitsKey: 'dlg.pixels' },
      { type: 'check', id: 'light', labelKey: 'dlg.bg.light', value: last.light },
      // BackgroundSubtracter: "if (isRGB) gd.addCheckbox("Separate colors", separateColors)" — without it the HSB brightness is processed
      ...(info.rgb ? [{ type: 'check', id: 'separate', labelKey: 'dlg.bg.separate', value: !!last.separate }] : []),
      { type: 'check', id: 'create', labelKey: 'dlg.bg.create', value: last.create },
      { type: 'check', id: 'sliding', labelKey: 'dlg.bg.sliding', value: last.sliding },
      { type: 'check', id: 'noSmooth', labelKey: 'dlg.bg.noSmooth', value: last.noSmooth }
    ];
    if (multi) fields.push({ type: 'check', id: 'all', labelKey: 'dlg.allChannels', value: false });
    // radius <= 0.0001 || gd.invalidNumber() → the dialog refuses (dialogItemChanged returns false)
    const params = (v) => ({ radius: Number(v.radius), light: !!v.light, createBackground: !!v.create, sliding: !!v.sliding, disableSmoothing: !!v.noSmooth, correctCorners: true });
    const values = await api.dialog({
      title: api.tr('cmd.procSubtractBackground'),
      okLabel: api.tr('dlg.ok'),
      fields,
      validate: (v) => (Number(v.radius) > 0.0001 && Number(v.radius) <= 10000 ? null : { radius: 'err.badArgs' }),
      preview: { op: 'subtractBackground', params, channel: (v) => (v.all ? 'all' : st.activeChannel) } // the run's channel, captured once: a non-modal dialog must not follow a later switch
    });
    if (!values) return;
    last.radius = Number(values.radius); last.light = !!values.light; last.create = !!values.create;
    last.sliding = !!values.sliding; last.noSmooth = !!values.noSmooth;
    if (info.rgb) last.separate = !!values.separate;
    if (info.rgb && !values.separate) {
      // rollingBallBrightnessBackground: the brightness of the slice on screen
      const pos = api.position(info.docId) || { z: 0, t: 0 };
      const nZ = info.nZ || 1;
      await api.run('subtractBackgroundHsb', Object.assign(params(values), { n: (pos.t || 0) * nZ + (pos.z || 0) }), { docId: info.docId, noRoi: true, labelKey: 'op.subtractBackground' });
      return;
    }
    await api.run('subtractBackground', params(values), { docId: info.docId, channel: values.all ? 'all' : st.activeChannel, noRoi: true, labelKey: 'op.subtractBackground' });
  }

  async function enhanceContrast(api, o) {
    const st = api.state();
    const info = st.doc;
    if (!info) return;
    // an RGB image is three colour planes of ONE image, not a composite: it has the Normalize box and is remapped as a whole
    const composite = (info.channels || []).length > 1 && !info.rgb;
    const roi = st.roi;
    const areaRoi = !!roi && !!AREA[roi.type] && !composite;
    const ch = st.activeChannel;
    // ContrastEnhancer.showDialog on a stack ("if (composite) stackSize = 1"): "Process_all N slices" (not on a composite) and "Use stack histogram"
    const d = typeof api.dims === 'function' ? api.dims(info.docId) : { nZ: 1, nT: 1 };
    const nZ = d.nZ || 1, nT = d.nT || 1, stackSize = composite ? 1 : nZ * nT;
    const fields = [{ type: 'number', id: 'saturated', labelKey: 'dlg.bg.saturated', value: last.saturated, min: 0, max: 100, step: 0.1, decimals: 2, units: '%' }];
    if (!composite) fields.push({ type: 'check', id: 'normalize', labelKey: 'dlg.bg.normalize', value: false });
    if (areaRoi) fields.push({ type: 'check', id: 'entire', labelKey: 'dlg.bg.entire', value: false });
    fields.push({ type: 'check', id: 'equalize', labelKey: 'dlg.bg.equalize', value: last.equalize });
    fields.push({ type: 'check', id: 'classic', labelKey: 'dlg.bg.classic', value: false, enabledIf: (v) => !!v.equalize });
    if (stackSize > 1) {
      fields.push({ type: 'check', id: 'processAll', label: api.tr('dlg.bg.processAll', { n: stackSize }), value: false });
      fields.push({ type: 'check', id: 'useStack', labelKey: 'dlg.bg.useStack', value: false });
    }
    // a macro's options may say normalize_all (ImageJ's former name of process_all)
    const v = await api.dialog({ title: api.tr('cmd.procEnhanceContrast'), okLabel: api.tr('dlg.ok'), fields });
    if (!v) return;
    // the dialog is non-modal: the image it was opened for must still be the active one
    const now = api.state();
    if (!now.doc || now.doc.docId !== info.docId) return;
    const selRoi = roi || null;
    last.saturated = Number(v.saturated);
    last.equalize = !!v.equalize;
    const processAll = stackSize > 1 && !!v.processAll;
    // "if (processStack && !equalize) normalize = true"
    const normalize = !composite && (!!v.normalize || (processAll && !v.equalize));
    const maxValue = info.bitDepth === 32 ? 1 : info.bitDepth === 16 ? 65535 : 255;
    if (stackSize > 1 && (v.useStack || (processAll && v.equalize))) {
      // ContrastEnhancer.stretchHistogram / equalize with "Use stack histogram" (StackStatistics) or an equalized stack (slice 1's histogram)
      const sat = Math.min(100, Math.max(0, Number(v.saturated)));
      const st2 = await api.compute('enhanceStackHistogram', { saturated: sat, first: !v.useStack }, Object.assign({ docId: info.docId, channel: ch, labelKey: 'op.saturatedRange' }, v.useStack ? { roi: selRoi } : { noRoi: true }));
      if (!st2) return;
      const planes = processAll ? 'all' : 'current';
      if (v.equalize) {
        if (info.bitDepth === 32) { api.error(codeError('IJ_BG_EQUALIZE_32')); return; }
        const res = await api.run('enhanceEqualize', { classic: !!v.classic, histogram: st2.histogram }, { docId: info.docId, channel: ch, noRoi: true, planes, labelKey: 'op.enhanceEqualize' });
        if (!res) return;
        // equalize(imp) ends with resetMinAndMax (8-bit: 0-255; a 16-bit stack keeps the range the display had, the Studio's own rule)
        if (info.bitDepth === 8) await api.setDisplay(info.docId, ch, { min: 0, max: 255 });
        return;
      }
      if (!st2.valid) { if (normalize) await api.setDisplay(info.docId, ch, { min: 0, max: maxValue }); return; }
      if (!normalize) { await api.setDisplay(info.docId, ch, { min: st2.displayMin, max: st2.displayMax }); return; }
      const res = await api.run('enhanceNormalize', { min: st2.min, max: st2.max }, { docId: info.docId, channel: info.rgb ? 'all' : ch, noRoi: true, planes, labelKey: 'op.enhanceNormalize' });
      if (!res) return;
      await api.setDisplay(info.docId, ch, { min: 0, max: maxValue });
      return;
    }
    if (processAll) {
      // stretchHistogram over the stack: each slice with its own statistics, normalised (8 / 16 / 32-bit tables of enhanceNormalize)
      for (let t = 0; t < nT; t++) {
        for (let z = 0; z < nZ; z++) {
          const range = await api.compute('saturatedRange', { saturated: Math.min(100, Math.max(0, Number(v.saturated))) },
            { docId: info.docId, channel: ch, roi: selRoi, pos: { z, t }, labelKey: 'op.saturatedRange' });
          if (!range) return;
          if (!range.valid) continue;
          const res = await api.run('enhanceNormalize', { min: range.min, max: range.max },
            { docId: info.docId, channel: info.rgb ? 'all' : ch, noRoi: true, planes: { z: [z, z], t: [t, t] }, labelKey: 'op.enhanceNormalize' });
          if (!res) return;
        }
      }
      await api.setDisplay(info.docId, ch, { min: 0, max: maxValue });
      return;
    }

    if (v.equalize) {
      // ContrastEnhancer.equalize(imp): "Equalization of 32-bit images not supported."
      if (info.bitDepth === 32) { api.error(codeError('IJ_BG_EQUALIZE_32')); return; }
      const res = await api.run('enhanceEqualize', { classic: !!v.classic, rect: boundsRect(roi, info) }, { docId: info.docId, channel: ch, noRoi: true, labelKey: 'op.enhanceEqualize' });
      if (!res) return;
      if (normalize) await api.setDisplay(info.docId, ch, { min: 0, max: maxValue }); // run(): ip.setMinAndMax(0, maxValue)
      return;
    }

    // stretchHistogram: the statistics of the selection (a line / point: its bounding rectangle, as ImageJ does)
    const range = await api.compute('saturatedRange', { saturated: Math.min(100, Math.max(0, Number(v.saturated))) }, { docId: info.docId, channel: ch, roi: selRoi, labelKey: 'op.saturatedRange' });
    if (!range) return;
    if (!range.valid) {
      // hmax <= hmin: stretchHistogram does nothing, but run() still ends with
      //   "if (normalize) { ... ip.setMinAndMax(0, ip.getBitDepth()==32?1.0:ip.maxValue()); }"
      if (normalize) await api.setDisplay(info.docId, ch, { min: 0, max: maxValue });
      api.toast('res.enhanceNoChange');
      return;
    }
    if (!normalize) {
      await api.setDisplay(info.docId, ch, { min: range.displayMin, max: range.displayMax });
      return;
    }
    // updateSelectionOnly = areaRoi && !entireImage (&& normalize): only the selection is remapped on 8 / 16 bits;
    // a 32-bit image is always normalised whole (normalizeFloat loops over every pixel, applyTable is a no-op).
    const selectionOnly = areaRoi && !v.entire && info.bitDepth !== 32;
    const res = await api.run('enhanceNormalize', { min: range.min, max: range.max }, { docId: info.docId, channel: info.rgb ? 'all' : ch, ...(selectionOnly ? { roi: selRoi } : { noRoi: true }), labelKey: 'op.enhanceNormalize' });
    if (!res) return;
    await api.setDisplay(info.docId, ch, { min: 0, max: maxValue }); // run(): ip.setMinAndMax(0, 1.0 | maxValue())
  }

  IJApp.extend({
    pkg: 'bg',
    commands: [
      { id: 'procEnhanceContrast', menu: ['Process'], order: 50, separatorBefore: true, run: enhanceContrast },
      { id: 'procSubtractBackground', menu: ['Process'], order: 110, long: true, run: subtractBackground }
    ],
    errors: { IJ_BG_TOO_SMALL: 'err.bgTooSmall', IJ_BG_EQUALIZE_32: 'err.bgEqualize32' }
  });
})();
