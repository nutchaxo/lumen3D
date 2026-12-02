/* ij-cmds-thr.js — menu commands of package thr (wave 3): Image › Adjust › Auto Threshold / Auto Local Threshold,
 * Process › Binary › Make Binary / Median / Options.
 *
 * Page only, runs before IJApp.mount. Each command talks to the extension API (`api`) and nothing else; the operations
 * they call (autoThresholdLevel, autoThreshold, autoThresholdMask, autoThresholdTryAll, autoLocalThreshold,
 * autoLocalThresholdTryAll, binaryMedian, and the v1 `binary` op) are registered by ij-proc-thr.js / ij-engine.js.
 *
 * Dialogs are Fiji's (tests/fixtures/ij-wave3/fiji-dialogs.json): labels, choice lists and defaults as captured, "Try all"
 * the default method. Binary Options is ij.plugin.filter.Binary.showDialog (Binary.java:52-88): iterations, count, Black
 * background, Pad edges when eroding, EDM output, Do:, Preview. ImageJ keeps `iterations` in a static field (one run of the
 * program: `api.sessionData` here), `count`, Black background and Pad edges in Prefs (the settings `thr.count`,
 * `thr.blackBackground`, default TRUE as Fiji ships, `thr.padEdges`); the Process › Binary commands read them. EDM output is a
 * static field in ImageJ too, but the Process › Binary › EDM commands of package seg read the setting `thr.edmOutput`
 * (ij-cmds-seg.js `edmChoice`), so it stays a setting.
 *
 * API gaps and deviations (PLAN-wave3 rules 1 and 13), reported to the orchestrator:
 *  - "Show threshold values in log window": the values go to the Log (api.log), the status bar when there is none.
 *  - Fiji's dialog of a multichannel image adds "Stack" and "Use stack histogram" (fiji-dialogs.json); §10.2 says nothing about
 *    them, so none is offered: the active channel is thresholded.
 *  - "SetThreshold instead of Threshold" on a 16-bit image sets the range on the 16-bit image (Fiji first turns the image into 8-bit
 *    grey values and sets the range there): the 16-bit data are kept.
 */
(function () {
  'use strict';
  if (typeof IJApp === 'undefined' || typeof IJApp.extend !== 'function') return;

  const has = (st) => !!st.doc && !st.busy;
  const is8 = (st) => has(st) && st.doc.bitDepth === 8;
  const thrError = (code) => { const e = new Error(code); e.code = code; return e; };

  const FIJI_METHODS = ['Default', 'Huang', 'Huang2', 'Intermodes', 'IsoData', 'Li', 'MaxEntropy', 'Mean', 'MinError(I)', 'Minimum',
    'Moments', 'Otsu', 'Percentile', 'RenyiEntropy', 'Shanbhag', 'Triangle', 'Yen'];
  const LOCAL_METHODS = ['Bernsen', 'Contrast', 'Mean', 'Median', 'MidGrey', 'Niblack', 'Otsu', 'Phansalkar', 'Sauvola'];
  const TRY_ALL = 'Try all';

  // ImageJ keeps the last dialog values in static fields (here: for the session; Repeat Command re-opens the dialog with them).
  const last = {
    at: { method: TRY_ALL, ignoreBlack: false, ignoreWhite: false, white: true, setThreshold: false, showValues: false },
    alt: { method: TRY_ALL, radius: 15, parameter1: 0, parameter2: 0, white: true }
  };

  const methodOptions = (names) => [{ value: TRY_ALL, labelKey: 'dlg.thr.tryAll' }].concat(names.map((m) => ({ value: m, label: m })));

  // "Try all": a labelled montage, one panel per method. The layout is the op's (IJThr.tryAllLayout); the name of each panel is a text item of the
  // image's annotations (page-drawn: crisp at any zoom, no font burned into pixels), tagged so a second run replaces it.
  function labelPanels(api, docId, srcDoc, names) {
    if (typeof IJThr === 'undefined' || !docId) return;
    const L = IJThr.tryAllLayout(srcDoc.width, srcDoc.height, names.length, 4096);
    const size = Math.max(9, Math.round(L.ph / 10));
    const items = names.map((text, i) => {
      const o = L.cell(i);
      return { kind: 'text', x: o.x + 3, y: o.y + 3, text, size, color: '#ffff00', background: '#000000', bold: false, serif: false, align: 'left', tag: 'thr.tryall' };
    });
    api.annotations.set(docId, items, { tag: 'thr.tryall' });
  }

  // ── Image › Adjust › Auto Threshold (Fiji, fiji.threshold.Auto_Threshold) ──
  async function autoThreshold(api) {
    const st = api.state();
    const doc = st.doc;
    if (!doc) return;
    if (doc.bitDepth === 32) throw thrError('IJ_THR_32BIT');
    const dims = typeof api.dims === 'function' ? api.dims(doc.docId) : { nZ: 1, nT: 1 };
    const stackSize = (dims.nZ || 1) * (dims.nT || 1);
    const v = await api.dialog({
      titleKey: 'cmd.adjustAutoThreshold', okLabel: api.tr('dlg.ok'),
      fields: [
        { type: 'choice', id: 'method', labelKey: 'dlg.thr.method', value: last.at.method, options: methodOptions(FIJI_METHODS) },
        { type: 'check', id: 'ignoreBlack', labelKey: 'dlg.thr.ignoreBlack', value: last.at.ignoreBlack },
        { type: 'check', id: 'ignoreWhite', labelKey: 'dlg.thr.ignoreWhite', value: last.at.ignoreWhite },
        { type: 'check', id: 'white', labelKey: 'dlg.thr.white', value: last.at.white },
        { type: 'check', id: 'setThreshold', labelKey: 'dlg.thr.setThreshold', value: last.at.setThreshold, enabledIf: (x) => x.method !== TRY_ALL },
        { type: 'check', id: 'showValues', labelKey: 'dlg.thr.showValues', value: last.at.showValues },
        // Fiji's Auto Threshold on a stack: "Stack" (every slice, each with its own level) and "Use stack histogram" (one level for all)
        ...(stackSize > 1 ? [{ type: 'check', id: 'stack', labelKey: 'dlg.thr.stack', value: !!last.at.stack, enabledIf: (x) => x.method !== TRY_ALL },
          { type: 'check', id: 'useStack', labelKey: 'dlg.thr.useStackHistogram', value: !!last.at.useStack, enabledIf: (x) => x.method !== TRY_ALL }] : [])
      ]
    });
    if (!v) return;
    // the dialog is non-modal elsewhere (menus stay usable): the run belongs to the image it was opened on
    const now = api.state();
    if (!now.doc || now.doc.docId !== doc.docId) return;
    last.at = { method: v.method, ignoreBlack: !!v.ignoreBlack, ignoreWhite: !!v.ignoreWhite, white: !!v.white, setThreshold: !!v.setThreshold, showValues: !!v.showValues,
      stack: !!v.stack, useStack: !!v.useStack };
    const ch = st.activeChannel;
    const flags = { ignoreBlack: !!v.ignoreBlack, ignoreWhite: !!v.ignoreWhite, white: !!v.white };
    if (v.method === TRY_ALL) {
      // "Show threshold values": Fiji logs the level of every method; the levels are computed here (one cancellable step each) and
      // handed to the montage, which then draws exactly what was logged
      let levels;
      if (v.showValues) {
        levels = [];
        for (const m of FIJI_METHODS) {
          const lv = await api.compute('autoThresholdLevel', Object.assign({ method: m }, flags), { docId: doc.docId, channel: ch, labelKey: 'op.autoThreshold' });
          if (!lv) return;
          levels.push(lv.level);
        }
        if (typeof api.log === 'function') api.log(FIJI_METHODS.map((m, i) => m + ': ' + levels[i]));
        else api.toast('dlg.thr.levelsStatus', { list: FIJI_METHODS.map((m, i) => m + ': ' + levels[i]).join(', ') });
      }
      const res = await api.run('autoThresholdTryAll', levels ? Object.assign({ levels }, flags) : flags, { docId: doc.docId, channel: ch, labelKey: 'op.autoThreshold' });
      if (res && res.newDocIds && res.newDocIds.length) labelPanels(api, res.newDocIds[0], doc, FIJI_METHODS);
      return;
    }
    // "Show threshold values in log window": the Log (api.log), else the status bar
    const show = (method, level) => {
      if (typeof api.log === 'function') api.log([method + ': ' + level]);
      else api.toast('dlg.thr.levelStatus', { method, level });
    };
    if (stackSize > 1 && (v.stack || v.useStack)) {
      if (doc.bitDepth !== 8 && !v.setThreshold) throw thrError('IJ_THR_STACK_16');
      if (v.useStack) {
        // one level from the stack histogram, applied to every slice
        const sl = await api.compute('autoThresholdStackLevel', Object.assign({ method: v.method }, flags), { docId: doc.docId, channel: ch, labelKey: 'op.autoThreshold' });
        if (!sl) return;
        if (v.showValues) show(v.method, sl.level);
        if (v.setThreshold) { await api.setThreshold(doc.docId, ch, { lower: sl.lower, upper: sl.upper, dark: !!v.white }); return; }
        await api.run('autoThreshold', { method: v.method, level: sl.level, white: !!v.white }, { docId: doc.docId, channel: ch, planes: 'all', labelKey: 'op.autoThreshold' });
        return;
      }
      // every slice with its own level
      for (let t = 0; t < (dims.nT || 1); t++) {
        for (let z = 0; z < (dims.nZ || 1); z++) {
          const pl = await api.compute('autoThresholdLevel', Object.assign({ method: v.method }, flags), { docId: doc.docId, channel: ch, pos: { z, t }, labelKey: 'op.autoThreshold' });
          if (!pl) return;
          if (v.showValues) show(v.method, pl.level);
          if (v.setThreshold) continue;
          const r = await api.run('autoThreshold', { method: v.method, level: pl.level, white: !!v.white }, { docId: doc.docId, channel: ch, planes: { z: [z, z], t: [t, t] }, labelKey: 'op.autoThreshold' });
          if (!r) return;
        }
      }
      return;
    }
    const lv = await api.compute('autoThresholdLevel', Object.assign({ method: v.method }, flags), { docId: doc.docId, channel: ch, labelKey: 'op.autoThreshold' });
    if (!lv) return;
    if (v.showValues) show(v.method, lv.level);
    if (v.setThreshold) { await api.setThreshold(doc.docId, ch, { lower: lv.lower, upper: lv.upper, dark: !!v.white }); return; }
    if (doc.bitDepth === 8) await api.run('autoThreshold', { method: v.method, level: lv.level, white: !!v.white }, { docId: doc.docId, channel: ch, labelKey: 'op.autoThreshold' });
    else await api.run('autoThresholdMask', { method: v.method, level: lv.level, white: !!v.white }, { docId: doc.docId, channel: ch, labelKey: 'op.autoThreshold' });
  }

  // ── Image › Adjust › Auto Local Threshold (Fiji, fiji.threshold.Auto_Local_Threshold) ──
  async function autoLocalThreshold(api) {
    const st = api.state();
    const doc = st.doc;
    if (!doc) return;
    if (doc.bitDepth !== 8) throw thrError('IJ_THR_8BIT');
    const v = await api.dialog({
      titleKey: 'cmd.adjustAutoLocalThreshold', okLabel: api.tr('dlg.ok'),
      fields: [
        { type: 'choice', id: 'method', labelKey: 'dlg.thr.method', value: last.alt.method, options: methodOptions(LOCAL_METHODS) },
        { type: 'number', id: 'radius', labelKey: 'dlg.thr.radius', value: last.alt.radius, min: 1, max: 1000, step: 1, decimals: 0 },
        { type: 'message', id: 'special', labelKey: 'dlg.thr.special' },
        { type: 'number', id: 'parameter1', labelKey: 'dlg.thr.parameter1', value: last.alt.parameter1, step: 'any' },
        { type: 'number', id: 'parameter2', labelKey: 'dlg.thr.parameter2', value: last.alt.parameter2, step: 'any' },
        { type: 'check', id: 'white', labelKey: 'dlg.thr.white', value: last.alt.white },
        { type: 'message', id: 'alwaysWhite', labelKey: 'dlg.thr.alwaysWhite' }
      ]
    });
    if (!v) return;
    const now = api.state();
    if (!now.doc || now.doc.docId !== doc.docId) return;
    last.alt = { method: v.method, radius: Math.round(Number(v.radius)), parameter1: Number(v.parameter1), parameter2: Number(v.parameter2), white: !!v.white };
    const params = { radius: last.alt.radius, parameter1: last.alt.parameter1, parameter2: last.alt.parameter2, white: last.alt.white };
    const ch = st.activeChannel;
    if (v.method === TRY_ALL) {
      const res = await api.run('autoLocalThresholdTryAll', params, { docId: doc.docId, channel: ch, labelKey: 'op.autoLocalThreshold' });
      if (res && res.newDocIds && res.newDocIds.length) labelPanels(api, res.newDocIds[0], doc, LOCAL_METHODS);
      return;
    }
    await api.run('autoLocalThreshold', Object.assign({ method: v.method }, params), { docId: doc.docId, channel: ch, labelKey: 'op.autoLocalThreshold' });
  }

  // ── Process › Binary › Median (Binary.java:47-48: IJ.getNumber("Radius:", medianRadius), static, 3 at the start) ──
  async function binaryMedian(api) {
    const v = await api.dialog({
      titleKey: 'cmd.binMedian', okLabel: api.tr('dlg.ok'),
      fields: [{ type: 'number', id: 'radius', labelKey: 'dlg.thr.medianRadius', value: last.medianRadius === undefined ? 3 : last.medianRadius, min: 0, max: 1000, step: 'any' }]
    });
    if (!v) return;
    last.medianRadius = Number(v.radius);
    await api.run('binaryMedian', { radius: last.medianRadius }, { channel: 'all', labelKey: 'op.binaryMedian' });
  }

  // ── Process › Binary › Options (Binary.java:52-112) ──
  const OPERATIONS = [['nothing', 'dlg.thr.opNothing'], ['erode', 'dlg.thr.opErode'], ['dilate', 'dlg.thr.opDilate'], ['open', 'dlg.thr.opOpen'],
    ['close', 'dlg.thr.opClose'], ['outline', 'dlg.thr.opOutline'], ['fillHoles', 'dlg.thr.opFillHoles'], ['skeletonize', 'dlg.thr.opSkeletonize']];
  const DO_COMMAND = { erode: 'binErode', dilate: 'binDilate', open: 'binOpen', close: 'binClose', outline: 'binOutline', fillHoles: 'binFillHoles', skeletonize: 'binSkeletonize' };
  const clampInt = (x, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(x))));
  const objectValue = (blackBackground, inverted) => (inverted ? 255 - (blackBackground ? 255 : 0) : (blackBackground ? 255 : 0));

  // The preview of "Do:" (KEEP_PREVIEW): the chosen operation drawn over the image with the dialog's values, without keeping them.
  function binaryPreview(api, doc) {
    const channels = (doc.channels || []).length;
    let noted = false;
    return {
      onChange(values, ctl) {
        if (!values) { api.cancelPreview(); return; }
        const op = values.operation;
        // the operation chosen under Do: is what is drawn; Nothing and Skeletonize (a whole-image pass) draw nothing
        if (!op || op === 'nothing' || op === 'skeletonize') { api.cancelPreview(); if (ctl) { noted = true; ctl.note(api.tr('dlg.thr.previewNone')); } return; }
        if (noted && ctl) { noted = false; ctl.note(null); }
        const fg = [];
        for (let c = 0; c < channels; c++) fg.push(objectValue(values.blackBackground, !!(doc.channels[c].display && doc.channels[c].display.invert)));
        if (op === 'outline') {
          api.preview('segOutline', { invert: fg.map((f) => f === 0) }, { docId: doc.docId, channel: 'all' }).catch(() => {});
          return;
        }
        api.preview('binary', { op, iterations: clampInt(values.iterations, 1, 100), count: clampInt(values.count, 1, 8), padEdges: !!values.padEdges, foreground: fg },
          { docId: doc.docId, channel: 'all' }).catch(() => {});
      }
    };
  }

  // `static int iterations = 1` (Binary.java:22) lives for the run of the program: the package's session data here
  const sessionIterations = (api) => { const d = api.sessionData.get('thr'); return d && Number.isInteger(d.iterations) ? d.iterations : 1; };

  async function binaryOptions(api) {
    const st = api.state();
    let doc = st.doc && st.doc.bitDepth === 8 ? st.doc : null;
    // Binary.setup: any image that is not binary (0 and 255 only) gets NO_IMAGE_REQUIRED — no "Do:", no Preview
    if (doc) {
      const r = await api.compute('thrIsBinary', {}, { docId: doc.docId, channel: st.activeChannel, labelKey: 'cmd.binOptions' });
      if (!r || !r.binary) doc = null;
    }
    const get = (k, d) => { const x = api.settings.get(k); return x === undefined ? d : x; };
    const fields = [
      { type: 'number', id: 'iterations', labelKey: 'dlg.thr.iterations', value: clampInt(sessionIterations(api), 1, 100), min: 1, max: 100, step: 1, decimals: 0 },
      { type: 'number', id: 'count', labelKey: 'dlg.thr.count', value: clampInt(get('thr.count', 1), 1, 8), min: 1, max: 8, step: 1, decimals: 0 },
      { type: 'check', id: 'blackBackground', labelKey: 'dlg.thr.blackBackground', value: get('thr.blackBackground', true) !== false },
      { type: 'check', id: 'padEdges', labelKey: 'dlg.thr.padEdges', value: get('thr.padEdges', false) === true },
      { type: 'choice', id: 'edmOutput', labelKey: 'dlg.thr.edmOutput', value: ['overwrite', 'byte', 'short', 'float'].includes(get('thr.edmOutput', 'overwrite')) ? get('thr.edmOutput', 'overwrite') : 'overwrite',
        options: [{ value: 'overwrite', labelKey: 'dlg.seg.outOverwrite' }, { value: 'byte', labelKey: 'dlg.seg.out8' }, { value: 'short', labelKey: 'dlg.seg.out16' }, { value: 'float', labelKey: 'dlg.seg.out32' }] }
    ];
    // "if (imp!=null)": the Do: choice and the preview exist only when an image can take the operation
    if (doc) fields.push({ type: 'choice', id: 'operation', labelKey: 'dlg.thr.do', value: 'nothing', options: OPERATIONS.map(([value, labelKey]) => ({ value, labelKey })) });
    const v = await api.dialog({ titleKey: 'dlg.thr.optionsTitle', okLabel: api.tr('dlg.ok'), fields, preview: doc ? binaryPreview(api, doc) : undefined });
    if (!v) return;
    api.sessionData.set('thr', Object.assign({}, api.sessionData.get('thr') || {}, { iterations: clampInt(v.iterations, 1, 100) }));
    api.settings.set('thr.count', clampInt(v.count, 1, 8));
    api.settings.set('thr.blackBackground', !!v.blackBackground);
    api.settings.set('thr.padEdges', !!v.padEdges);
    api.settings.set('thr.edmOutput', v.edmOutput);
    if (doc && v.operation && v.operation !== 'nothing' && DO_COMMAND[v.operation]) {
      const now = api.state();
      if (now.doc && now.doc.docId === doc.docId) await api.runCommand(DO_COMMAND[v.operation]);
    }
  }

  // ── Image › Adjust › Color Threshold (PF-adjust): ij.plugin.frame.ColorThresholder ──────────────────────────────────────────────────────
  // The window keeps the three bands, their ranges and Pass / Stop boxes; the filtered picture is a live preview of the worker op
  // `colorThreshold` (ImageJ rewrites the pixels at every move and keeps them when the window closes: closing with the filtered view
  // showing commits it as one undo step). Original shows the picture again, Filtered / a slider move the filtered one.
  const CT_NAMES = [['Hue', 'Saturation', 'Brightness'], ['Red', 'Green', 'Blue'], ['L*', 'a*', 'b*'], ['Y', 'U', 'V']];
  const CT_MODES = ['Red', 'White', 'Black', 'B&W'];
  const CT_IJ_VERSION = '1.54p';
  const mk = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const k of Object.keys(attrs || {})) {
      if (k === 'on') for (const ev of Object.keys(attrs.on)) e.addEventListener(ev, attrs.on[ev]);
      else if (k === 'text') e.textContent = attrs.text;
      else if (k === 'class') e.className = attrs.class;
      else e[k] = attrs[k];
    }
    for (const c of kids) if (c) e.appendChild(c);
    return e;
  };
  function buildColorThreshold(el, papi) {
    const T = { space: 0, method: 'Default', dark: papi.settings.get('thr.ctDark') !== false, mode: 0, ranges: [0, 255, 0, 255, 0, 255], pass: [true, true, true], hists: null,
      docId: null, filtered: false, token: 0 };
    const blackBg = () => papi.settings.get('thr.blackBackground') !== false;
    const params = () => ({ space: T.space, ranges: T.ranges.slice(), pass: T.pass.slice(), mode: T.mode, blackBackground: blackBg() });
    const note = mk('p', { class: 'ij-note' });
    const canvases = [0, 1, 2].map(() => mk('canvas', { width: 256, height: 64, class: 'ij-hist' }));
    const names = [0, 1, 2].map(() => mk('div', { class: 'ij-field-label' }));
    const passBox = [0, 1, 2].map((b) => mk('input', { type: 'checkbox', checked: true, on: { change: (e) => { T.pass[b] = e.target.checked; changed(); } } }));
    const sliders = [], outs = [];
    for (let k = 0; k < 6; k++) {
      sliders.push(mk('input', { type: 'range', min: 0, max: 255, step: 1, value: k % 2 ? 255 : 0, class: 'ij-slider', on: { input: (e) => {
        const v = Number(e.target.value), band = k >> 1;
        // adjustMin / adjustMax: the other end follows when they would cross
        T.ranges[k] = v;
        if (k % 2 === 0 && T.ranges[k + 1] < v) T.ranges[k + 1] = v;
        if (k % 2 === 1 && T.ranges[k - 1] > v) T.ranges[k - 1] = v;
        T.filtered = true; changed(band);
      } } }));
      outs.push(mk('span', { class: 'ij-readout' }));
    }
    const methodSel = mk('select', { on: { change: (e) => { T.method = e.target.value; auto(); } } });
    for (const m of (typeof IJThreshold !== 'undefined' ? IJThreshold.methods() : ['Default'])) methodSel.appendChild(mk('option', { value: m, text: m }));
    const modeSel = mk('select', { on: { change: (e) => { T.mode = Number(e.target.value); changed(); } } });
    CT_MODES.forEach((m, i) => modeSel.appendChild(mk('option', { value: String(i), text: m })));
    const spaceSel = mk('select', { on: { change: (e) => { T.space = Number(e.target.value); T.ranges = [0, 255, 0, 255, 0, 255]; T.pass = [true, true, true]; T.filtered = false; auto(true); } } });
    CT_SPACES.forEach((m, i) => spaceSel.appendChild(mk('option', { value: String(i), text: m })));
    const darkBox = mk('input', { type: 'checkbox', checked: T.dark, on: { change: (e) => { T.dark = e.target.checked; papi.settings.set('thr.ctDark', T.dark); auto(); } } });

    function draw() {
      for (let b = 0; b < 3; b++) {
        const g = canvases[b].getContext('2d');
        g.clearRect(0, 0, 256, 64);
        g.fillStyle = '#8c9890'; g.fillRect(0, 0, 256, 64);
        const hist = T.hists && T.hists[b];
        if (hist) {
          const max = Math.max(1, ...hist) * 1.15;
          g.fillStyle = b === 0 && T.space === 0 ? '#c33' : '#333';
          for (let i = 0; i < 256; i++) { const hh = Math.floor((64 * hist[i]) / max); g.fillRect(i, 58 - hh, 1, hh + 6 - 6 > 0 ? hh : 0); }
        }
        g.strokeStyle = '#000'; g.strokeRect(T.ranges[b * 2] + 0.5, 1.5, T.ranges[b * 2 + 1] - T.ranges[b * 2], 55);
        names[b].textContent = CT_NAMES[T.space][b];
        if (b === 0) drawStrips();
        passBox[b].checked = T.pass[b];
        sliders[b * 2].value = T.ranges[b * 2]; sliders[b * 2 + 1].value = T.ranges[b * 2 + 1];
        outs[b * 2].textContent = String(T.ranges[b * 2]); outs[b * 2 + 1].textContent = String(T.ranges[b * 2 + 1]);
      }
    }
    const docNow = () => { const st = papi.state(); return st.doc && st.doc.rgb ? st.doc : null; };
    async function preview() {
      const d = docNow();
      if (!d || !T.filtered) return;
      try { await papi.preview('colorThreshold', params(), { docId: d.docId, channel: 'all', noRoi: true }); } catch (err) { console.error('[advanced-studio] color threshold preview', err); }
    }
    function changed() { draw(); preview(); }
    async function analyze(extra) {
      const d = docNow();
      if (!d) return null;
      return papi.compute('colorThresholdAnalyze', Object.assign({ space: T.space, dark: T.dark, ranges: T.ranges.slice(), pass: T.pass.slice() }, extra), { docId: d.docId, labelKey: 'cmd.enhColorThreshold' });
    }
    async function auto(fresh) {
      const d = docNow();
      note.textContent = d ? '' : papi.tr('dlg.thr.ctNeedRgb');
      if (!d) { draw(); return; }
      papi.cancelPreview();
      const r = await analyze({ method: T.method });
      if (!r) return;
      T.hists = r.hists; T.ranges = r.ranges; T.docId = d.docId;
      if (fresh) T.filtered = false;
      changed();
    }
    const btn = (key, fn) => mk('button', { type: 'button', class: 'ij-btn', text: papi.tr(key), on: { click: () => { Promise.resolve(fn()).catch((err) => papi.error(err)); } } });
    const onOriginal = () => { T.filtered = false; papi.cancelPreview(); };
    const onFiltered = () => { T.filtered = true; return preview(); };
    const onSelect = async () => {
      const d = docNow(); if (!d) return;
      const r = await analyze({ mask: true });
      if (!r || !r.mask) return;
      const roi = typeof IJShared !== 'undefined' ? IJShared.maskToRoi(r.mask, d.width, d.height) : null;
      papi.setRoi(roi, { docId: d.docId });
    };
    const onSample = async () => {
      const d = docNow(); if (!d) return;
      if (!papi.state().roi) { note.textContent = papi.tr('dlg.thr.ctNeedSelection'); return; }
      const r = await analyze({ sample: true });
      if (!r) return;
      T.ranges = r.ranges; T.pass = r.pass; T.filtered = true;
      papi.setRoi(null, { docId: d.docId });
      changed();
    };
    const onStack = async () => { const d = docNow(); if (!d) return; await papi.run('colorThreshold', params(), { docId: d.docId, channel: 'all', noRoi: true, planes: 'all', labelKey: 'cmd.enhColorThreshold' }); T.filtered = false; };
    const onMacro = () => IJApp.recordText(IJColorThr.ctMacro(T.space, T.ranges, T.pass, CT_IJ_VERSION));
    // ColorThresholder's layout: the band's name, the histogram with its colour strip under it and Pass at its left, then the two sliders full width
    const strips = [0, 1, 2].map(() => mk('canvas', { width: 256, height: 6, class: 'ij-ct-strip' }));
    function drawStrips() {
      // BandPlot.setHistogram: the colour under each band's histogram, per space (HSB hue spectrum; RGB the channel; Lab / YUV as ImageJ)
      for (let b = 0; b < 3; b++) {
        const g = strips[b].getContext('2d');
        for (let i = 0; i < 256; i++) {
          let c;
          if (T.space === 1) c = [[i, 0, 0], [0, i, 0], [0, 0, i]][b];
          else if (T.space === 0) c = b === 0 ? hueColor(i) : b === 1 ? [255, 255 - i, 255 - i] : [i, i, i];
          else if (T.space === 2) c = [[i, i, i], [i, 255 - i, 0], [i, i, 255 - i]][b];
          else c = [[i, i, i], [Math.trunc(36 + (255 - i) / 1.4) & 255, 255 - i, i], [i, 255 - i, Math.trunc(83 + (255 - i) / 2.87) & 255]][b];
          g.fillStyle = 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
          g.fillRect(i, 0, 1, 6);
        }
      }
    }
    const hueColor = (i) => {   // java.awt.Color.getHSBColor(i / 255, 1, 1)
      const h = (i / 255) % 1 * 6, f = h - Math.floor(h), q = Math.round(255 * (1 - f)), t = Math.round(255 * f);
      return [[255, t, 0], [q, 255, 0], [0, 255, t], [0, q, 255], [t, 0, 255], [255, 0, q]][Math.floor(h) % 6];
    };
    const bandBox = (b) => mk('div', { class: 'ij-ct-band' }, mk('div', { class: 'ij-ct-name' }, names[b]),
      mk('label', { class: 'ij-check ij-ct-pass' }, passBox[b], mk('span', { text: papi.tr('dlg.thr.ctPass') })),
      mk('div', { class: 'ij-ct-plot' }, canvases[b], strips[b]),
      mk('div', { class: 'ij-ct-slide' }, sliders[b * 2], outs[b * 2]), mk('div', { class: 'ij-ct-slide' }, sliders[b * 2 + 1], outs[b * 2 + 1]));
    el.appendChild(mk('div', { class: 'ij-panel' }, note, bandBox(0), bandBox(1), bandBox(2),
      mk('label', { class: 'ij-field' }, mk('span', { class: 'ij-field-label', text: papi.tr('dlg.thr.ctMethod') }), methodSel),
      mk('label', { class: 'ij-field' }, mk('span', { class: 'ij-field-label', text: papi.tr('dlg.thr.ctColor') }), modeSel),
      mk('label', { class: 'ij-field' }, mk('span', { class: 'ij-field-label', text: papi.tr('dlg.thr.ctSpace') }), spaceSel),
      mk('label', { class: 'ij-check' }, darkBox, mk('span', { text: papi.tr('dlg.thr.ctDark') })),
      mk('div', { class: 'ij-row' }, btn('dlg.thr.ctOriginal', onOriginal), btn('dlg.thr.ctFiltered', onFiltered), btn('dlg.thr.ctSelect', onSelect), btn('dlg.thr.ctSample', onSample),
        btn('dlg.thr.ctStack', onStack), btn('dlg.thr.ctMacro', onMacro))));
    let timer = 0;
    auto(true);
    return {
      refresh(kind) {
        if (kind !== 'doc') return;
        const d = docNow();
        // the window follows the image in front (setup(): a new image gets its bands, histograms and automatic range)
        if (!d || d.docId !== T.docId) { clearTimeout(timer); timer = setTimeout(() => { T.filtered = false; auto(true); }, 30); }
      },
      dispose() {
        clearTimeout(timer);
        const d = docNow();
        // closing with the filtered picture on screen keeps it (ColorThresholder.close does not restore)
        if (d && T.filtered && d.docId === T.docId) { papi.run('colorThreshold', params(), { docId: d.docId, channel: 'all', noRoi: true, labelKey: 'cmd.enhColorThreshold' }).catch(() => {}); }
        else papi.cancelPreview();
      }
    };
  }
  const CT_SPACES = ['HSB', 'RGB', 'Lab', 'YUV'];

  // ── Image › Color › Edit LUT: ij.plugin.LUT_Editor (the 16 × 16 palette) ──
  function buildLutEditor(el, papi) {
    const A = IJAdjust;
    let docId = null, state = null, origin = null, picked = null, applied = 0;
    const canvas = mk('canvas', { width: 192, height: 192, class: 'ij-lutpalette' });
    const status = mk('p', { class: 'ij-note' });
    const colorIn = mk('input', { type: 'color', value: '#000000' });
    const hex = (r, g, b) => '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
    const rgbOf = (h) => parseInt(h.slice(1), 16);
    function paint() {
      const g = canvas.getContext('2d');
      g.clearRect(0, 0, 192, 192);
      for (let i = 0; i < 256; i++) {
        const x = (i % 16) * 12, y = Math.floor(i / 16) * 12;
        if (!state || i >= state.mapSize) g.fillStyle = '#c0c0c0'; else g.fillStyle = hex(state.reds[i], state.greens[i], state.blues[i]);
        g.fillRect(x, y, 12, 12);
        if (picked && i >= Math.min(picked.a, picked.b) && i <= Math.max(picked.a, picked.b)) { g.strokeStyle = '#fff'; g.strokeRect(x + 0.5, y + 0.5, 11, 11); }
      }
    }
    // LUT_Editor.applyLUT: the (scaled) table becomes the colour model of the image's active channel
    async function apply() {
      if (docId === null) return;
      const st = papi.state();
      const t = A.lutTable(state);
      // two alternating names: registering a name again replaces its table, and the display must see a change
      const name = 'Edited ' + docId + ' ' + (applied++ % 2);
      await papi.registerLut(name, t);
      await papi.setDisplay(docId, st.activeChannel, { lut: name, invert: false });
    }
    function fresh() {
      const st = papi.state();
      docId = null;
      if (!st.doc || st.doc.rgb) { state = null; status.textContent = papi.tr(st.doc ? 'dlg.thr.lutRgb' : 'dlg.thr.lutNoImage'); paint(); return; }
      docId = st.doc.docId; status.textContent = '';
      const ch = (st.doc.channels || [])[st.activeChannel] || {};
      const d = ch.display || {};
      // the table of the image's colour model: the channel's look-up table as it is displayed (inverted when its LUT is)
      state = A.lutState(IJEdit.effectiveTable(d.lut, !!d.invert, ch.color));
      origin = A.lutState(A.lutTable(state));
      paint();
    }
    const cell = (e) => { const r = canvas.getBoundingClientRect(); return Math.floor((e.clientY - r.top) / 12) * 16 + Math.floor((e.clientX - r.left) / 12); };
    canvas.addEventListener('pointerdown', (e) => { if (state) { const i = cell(e); picked = { a: i, b: i, down: true }; canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId); paint(); } });
    canvas.addEventListener('pointermove', (e) => {
      if (!state) return;
      const i = cell(e);
      if (picked && picked.down) { picked.b = i; paint(); }
      status.textContent = i >= 0 && i < state.mapSize ? 'index=' + i + ', color=' + state.reds[i] + ',' + state.greens[i] + ',' + state.blues[i] : '';
    });
    canvas.addEventListener('pointerup', async (e) => {
      if (!state || !picked) return;
      let a = picked.a, b = cell(e);
      picked = null;
      if (a >= state.mapSize && b >= state.mapSize) { paint(); return; }
      if (a >= state.mapSize) a = state.mapSize - 1;
      if (b >= state.mapSize) b = state.mapSize - 1;
      if (b < 0) b = 0;
      // ColorChooser: one colour for a click, a start and an end colour for a drag
      const pick = (title, idx) => new Promise((res) => {
        colorIn.value = hex(state.reds[idx], state.greens[idx], state.blues[idx]);
        const done = () => { colorIn.removeEventListener('change', done); res(rgbOf(colorIn.value)); };
        colorIn.addEventListener('change', done);
        colorIn.click();
      });
      const c0 = await pick('', a);
      const c1 = a === b ? c0 : await pick('', b);
      A.lutRamp(state, a, b, c0, c1);
      paint(); apply();
    });
    const setDlg = async () => {
      const v = await papi.dialog({ titleKey: 'dlg.thr.lutSetTitle', okLabel: papi.tr('dlg.ok'), fields: [
        { type: 'number', id: 'n', labelKey: 'dlg.thr.lutColors', value: state.mapSize, min: 2, max: 256, integer: true, decimals: 0 },
        { type: 'choice', id: 'method', labelKey: 'dlg.thr.lutScale', value: state.method || 'Interpolation', options: ['Replication', 'Interpolation', 'Spline Fitting'].map((m) => ({ value: m, label: m })) }] });
      if (!v) return;
      const n = Math.max(2, Math.min(256, Math.trunc(v.n)));
      state.method = v.method;
      A.lutScale(state, n, v.method); state.mapSize = n;
      paint(); apply();
    };
    const b = (key, fn) => mk('button', { type: 'button', class: 'ij-btn', text: papi.tr(key), on: { click: () => { Promise.resolve(fn()).catch((err) => papi.error(err)); } } });
    el.appendChild(mk('div', { class: 'ij-panel' }, canvas, status, mk('div', { class: 'ij-row' },
      b('dlg.thr.lutOpen', async () => { await papi.runCommand('fileImportLut'); fresh(); }),
      b('dlg.thr.lutSave', () => papi.runCommand('fileSaveLut')),
      b('dlg.thr.lutSet', setDlg),
      b('dlg.thr.lutInvert', () => { if (state) { A.lutInvert(state); paint(); return apply(); } return null; })),
      mk('div', { class: 'ij-row' }, b('dlg.ok', () => { papi.closePanel('lutEditor'); }), b('dlg.cancel', async () => {
        if (state && origin) { state = A.lutState(A.lutTable(origin)); await apply(); }
        papi.closePanel('lutEditor');
      })), colorIn));
    colorIn.style.position = 'absolute'; colorIn.style.opacity = '0'; colorIn.style.pointerEvents = 'none';
    fresh();
    return { refresh(kind) { if (kind === 'doc' && !picked) fresh(); } };
  }

  IJApp.extend({
    pkg: 'thr',
    panels: {
      colorThreshold: { titleKey: 'cmd.enhColorThreshold', build: buildColorThreshold, defaultSize: { w: 330, h: 640 } },
      lutEditor: { titleKey: 'dlg.thr.lutTitle', build: buildLutEditor, defaultSize: { w: 320, h: 440 } }
    },
    errors: { IJ_THR_32BIT: 'err.thr32bit', IJ_THR_8BIT: 'err.thr8bit', IJ_THR_NOT_BINARY: 'err.thrNotBinary', IJ_THR_STACK_16: 'err.thrStack16' },
    commands: [
      // Image › Adjust: ImageJ's order is B&C, Window/Level, Color Balance, Threshold, Color Threshold, Size…; each window answers "image needed" itself
      { id: 'enhWindowLevel', menu: ['Image', 'Adjust'], order: 14, enabled: has, run: (api) => api.openTool('wl') },
      { id: 'enhColorBalance', menu: ['Image', 'Adjust'], order: 16, enabled: has, run: (api) => api.openTool('balance') },
      { id: 'enhColorThreshold', menu: ['Image', 'Adjust'], order: 25, enabled: has, run: async (api) => { await api.openPanel('colorThreshold', { focus: true }); } },
      { id: 'lutEdit', menu: ['Image', 'Color'], order: 70, enabled: has, run: async (api) => { await api.openPanel('lutEditor', { focus: true }); } },
      { id: 'adjustAutoLocalThreshold', menu: ['Image', 'Adjust'], order: 50, separatorBefore: true, run: autoLocalThreshold },
      { id: 'adjustAutoThreshold', menu: ['Image', 'Adjust'], order: 60, run: autoThreshold },
      { id: 'binMakeBinary', menu: ['Process', 'Binary'], order: 5, run: (api) => api.runCommand('binMask') },
      { id: 'binMedian', menu: ['Process', 'Binary'], order: 55, enabled: is8, run: binaryMedian },
      { id: 'binOptions', menu: ['Process', 'Binary'], order: 130, separatorBefore: true, enabled: (st) => !st.busy, run: binaryOptions }
    ]
  });
})();
