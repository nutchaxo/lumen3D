/* ij-cmds-ana.js — menu commands of package ana (wave 3): Process › Repeat Command, Plugins › Utilities › Find Commands, Edit › Options ›
 * Input/Output and Plots. Page only, before IJApp.mount; talks to the app through the documented extension API (IJApp.EXT_API_MEMBERS).
 *
 * The measuring commands themselves (Measure, Analyze Particles, Set Measurements, Histogram, Plot Profile, the Results window) are the rows of ij-app.js:
 * their code reads the settings this file writes (api.settings, prefix `ana.`):
 *   ana.ext (".csv")  ana.copyHeaders (false)  ana.copyRowNumbers (true)  ana.saveHeaders (true)  ana.saveRowNumbers (true)    Input/Output
 *   ana.fixedScale (false)  ana.ymin (0)  ana.ymax (0)  ana.vertical (false)  ana.interpolate (true)                              Plots
 * (ana.decimals and ana.particles belong to Set Measurements and Analyze Particles.)
 *
 *   Repeat Command   ij.Executer: "if (!(cmd.equals("Undo")||cmd.equals("Close"))) previousCommand = cmd;" — the last command runs again through
 *                    api.runCommand: its dialog comes back with the values of that run, nothing is replayed silently.
 *   Find Commands    ij.plugin.CommandFinder: a search field over api.commands(); every word must be part of the command name or of its menu path.
 *   Input/Output…    ij.plugin.Options.io: the Results table subset (the JPEG quality, the transparent index and the file chooser options have no meaning here).
 *   Plots…           ij.plugin.Profiler.doOptions: the Profile Plot subset (the plot size, font size, ticks, auto-close, list values and live plots have none here).
 */
(function () {
  'use strict';
  if (typeof IJApp === 'undefined' || typeof IJApp.extend !== 'function') return;

  const idle = (st) => !!st && !st.busy;

  /** A tiny element builder (the panel is built with the DOM of the page). */
  function el(tag, props) {
    const e = document.createElement(tag);
    if (props) {
      for (const k of Object.keys(props)) {
        const v = props[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else if (k === 'on') { for (const ev of Object.keys(v)) e.addEventListener(ev, v[ev]); }
        else if (k === 'attrs') { for (const a of Object.keys(v)) e.setAttribute(a, v[a]); }
        else e[k] = v;
      }
    }
    for (let i = 2; i < arguments.length; i++) {
      const kids = Array.isArray(arguments[i]) ? arguments[i] : [arguments[i]];
      for (const kid of kids) if (kid !== null && kid !== undefined && kid !== false) e.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid);
    }
    return e;
  }

  // ── Find Commands ────────────────────────────────────────────────────────────────────────────────────────────────
  /**
   * CommandFinder.populateList: "String[] words = matchingSubstring.toLowerCase().split("\s+"); … if (!(command.contains(word) || menuPath.contains(word)))" —
   * IJAna.searchWords / IJAna.rankMatches. The list is "Arrays.sort(commands)" (CommandFinder.java:472): a plain String sort, upper case before
   * lower case, which is the comparison of two JS strings. → rows { id, label, path, shortcut, enabled }.
   */
  function findMatches(list, text) {
    const A = typeof IJAna !== 'undefined' ? IJAna : null;
    if (!A) return [];
    const words = A.searchWords(text);
    const out = list.filter((c) => A.rankMatches(words, c.label, (c.path || []).join('>')));
    out.sort((a, b) => (String(a.label) < String(b.label) ? -1 : String(a.label) > String(b.label) ? 1 : 0));
    return out;
  }

  function buildFinder(root, papi) {
    const input = el('input', { type: 'text', class: 'ij-search', attrs: { 'aria-label': papi.tr('dlg.ana.findPlaceholder'), placeholder: papi.tr('dlg.ana.findPlaceholder') } });
    const list = el('div', { class: 'ij-list', attrs: { role: 'listbox' } });
    let rows = [], selected = -1;
    const closeBox = el('input', { type: 'checkbox' });
    closeBox.checked = papi.settings.get('ana.findClose') === true;
    function paint() {
      list.textContent = '';
      rows.forEach((c, i) => {
        const item = el('div', {
          class: 'ij-list-row' + (i === selected ? ' is-selected' : '') + (c.enabled ? '' : ' is-disabled'), attrs: { role: 'option', 'aria-selected': i === selected ? 'true' : 'false' },
          on: { click: () => { selected = i; paint(); }, dblclick: () => run(i) }
        },
        el('span', { text: c.label }), el('span', { class: 'ij-note', text: (c.path || []).join(' › ') }), el('span', { class: 'ij-note', text: c.shortcut || '' }));
        item.__row = c;
        list.appendChild(item);
      });
      if (!rows.length) list.appendChild(el('p', { class: 'ij-note', text: papi.tr('dlg.ana.findNone') }));
    }
    function refreshList() {
      rows = findMatches(papi.commands(), input.value);
      if (selected >= rows.length) selected = rows.length - 1;
      paint();
    }
    function run(i) {
      const c = rows[i];
      if (!c || !c.enabled) return;
      papi.settings.set('ana.findClose', !!closeBox.checked);
      papi.toast('dlg.ana.findRunning', { name: c.label });
      Promise.resolve(papi.runCommand(c.id)).catch((err) => papi.error(err));
      if (closeBox.checked) papi.closePanel('findCommands');
    }
    function move(delta) {
      if (!rows.length) return;
      selected = selected < 0 ? (delta > 0 ? 0 : rows.length - 1) : (selected + delta + rows.length) % rows.length;
      paint();
    }
    // CommandFinder.keyPressed: Enter in the field runs the only match; the arrows move into the list; Enter in the list runs the selection; Escape closes
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { if (rows.length === 1) run(0); else if (selected >= 0) run(selected); e.preventDefault && e.preventDefault(); }
      else if (e.key === 'ArrowDown') { move(1); e.preventDefault && e.preventDefault(); }
      else if (e.key === 'ArrowUp') { move(-1); e.preventDefault && e.preventDefault(); }
      else if (e.key === 'Escape') { papi.closePanel('findCommands'); e.stopPropagation && e.stopPropagation(); }
    });
    input.addEventListener('input', () => { selected = -1; refreshList(); });
    root.appendChild(el('div', { class: 'ij-panel-ext' }, input, list,
      el('label', { class: 'ij-check' }, closeBox, el('span', { text: papi.tr('dlg.ana.findCloseAfter') })),
      el('div', { class: 'ij-row' },
        el('button', { type: 'button', class: 'ij-btn ij-btn--primary', text: papi.tr('dlg.ana.findRun'), on: { click: () => run(selected >= 0 ? selected : (rows.length === 1 ? 0 : -1)) } }),
        el('button', { type: 'button', class: 'ij-btn', text: papi.tr('dlg.ana.findCloseButton'), on: { click: () => papi.closePanel('findCommands') } }))));
    refreshList();
    if (typeof input.focus === 'function') input.focus();
    return {
      // the enabled state of the commands follows the images, the selection and the results
      refresh() { refreshList(); },
      dispose() {},
      // for the tests
      _state: () => ({ rows: rows.slice(), selected, input })
    };
  }

  const commands = [
    {
      // Menus.java:207 addItem(process, "Repeat Command", KeyEvent.VK_R, false). Ctrl+R reloads the page: the plain key (PLAN-wave3 §1.1).
      id: 'procRepeatCommand', menu: ['Process'], order: 120, shortcut: 'r', repeatable: false,
      enabled: idle,
      async run(api) {
        const last = api.lastCommand();
        if (!last || !last.id) { api.toast('dlg.ana.repeatNone'); return; }
        await api.runCommand(last.id);
      }
    },
    {
      id: 'utilFindCommands', menu: ['Plugins', 'Utilities'], order: 10, shortcut: 'l',
      enabled: () => true,
      async run(api) { await api.openPanel('findCommands', { focus: true }); }
    },
    {
      // Options.io(): "File extension for tables (.csv, .tsv or .txt):" + the four Results Table Options
      id: 'optInputOutput', menu: ['Edit', 'Options'], order: 80,
      enabled: () => true,
      async run(api) {
        const s = api.settings;
        const v = await api.dialog({
          title: api.tr('dlg.ana.ioTitle'), okLabel: api.tr('dlg.ok'),
          fields: [
            // Options.io(): "JPEG quality (0-100):", "GIF and PNG transparent index:" (the JPEG writer of the macros reads io.jpegQuality)
            { type: 'number', id: 'jpeg', labelKey: 'dlg.ana.ioJpeg', value: Number(s.get('io.jpegQuality') || 85), min: 0, max: 100, integer: true, decimals: 0 },
            { type: 'number', id: 'gif', labelKey: 'dlg.ana.ioGif', value: Number(s.get('ana.transparentIndex') === undefined || s.get('ana.transparentIndex') === null ? -1 : s.get('ana.transparentIndex')), min: -1, max: 255, integer: true, decimals: 0 },
            { type: 'string', id: 'ext', labelKey: 'dlg.ana.ioExt', value: String(s.get('ana.ext') || '.csv') },
            { type: 'check', id: 'useFile', labelKey: 'dlg.ana.ioUseFile', value: s.get('ana.useFileChooser') === true },
            { type: 'check', id: 'intel', labelKey: 'dlg.ana.ioIntel', value: s.get('ana.intelByteOrder') === true },
            { type: 'message', id: 'tableOptions', labelKey: 'dlg.ana.ioTableOptions' },
            { type: 'check', id: 'copyHeaders', labelKey: 'dlg.ana.ioCopyHeaders', value: s.get('ana.copyHeaders') === true },
            { type: 'check', id: 'copyRowNumbers', labelKey: 'dlg.ana.ioCopyRowNumbers', value: s.get('ana.copyRowNumbers') !== false },
            { type: 'check', id: 'saveHeaders', labelKey: 'dlg.ana.ioSaveHeaders', value: s.get('ana.saveHeaders') !== false },
            { type: 'check', id: 'saveRowNumbers', labelKey: 'dlg.ana.ioSaveRowNumbers', value: s.get('ana.saveRowNumbers') !== false }
          ]
        });
        if (!v) return;
        // "if (!extension.startsWith(".")) extension = "." + extension;" — an empty field becomes "." (Options.java:148-151), nothing else is added
        let ext = String(v.ext === undefined || v.ext === null ? '' : v.ext);
        if (!ext.startsWith('.')) ext = '.' + ext;
        s.set('ana.ext', ext);
        // FileSaver.setJpegQuality: "if (quality<0) quality = 0; if (quality>100) quality = 100"
        const q = Math.max(0, Math.min(100, Math.trunc(Number(v.jpeg))));
        try { s.set('io.jpegQuality', q); } catch (err) { console.error('[advanced-studio] io.jpegQuality', err); }
        s.set('ana.jpegQuality', q);
        s.set('ana.transparentIndex', Math.max(-1, Math.min(255, Math.trunc(Number(v.gif)))));
        s.set('ana.useFileChooser', !!v.useFile);
        s.set('ana.intelByteOrder', !!v.intel);
        s.set('ana.copyHeaders', !!v.copyHeaders);
        s.set('ana.copyRowNumbers', !!v.copyRowNumbers);
        s.set('ana.saveHeaders', !!v.saveHeaders);
        s.set('ana.saveRowNumbers', !!v.saveRowNumbers);
      }
    },
    {
      // Profiler.doOptions(): the Profile Plot options of "Plot Defaults"
      id: 'optPlots', menu: ['Edit', 'Options'], order: 120,
      enabled: () => true,
      async run(api) {
        const s = api.settings;
        const lo0 = Number(s.get('ana.ymin') || 0), hi0 = Number(s.get('ana.ymax') || 0);
        // "boolean fixedScale = ymin!=0.0 || ymax!=0.0; boolean wasFixedScale = fixedScale;"
        const was = lo0 !== 0 || hi0 !== 0;
        const v = await api.dialog({
          title: api.tr('dlg.ana.plotsTitle'), okLabel: api.tr('dlg.ok'),
          fields: [
            // PlotWindow / Profiler options of "Plot Defaults" (1.54p): the size and font of new plot windows, ticks, auto-close, list values, live
            { type: 'number', id: 'width', labelKey: 'dlg.ana.plotsWidth', value: Number(s.get('ana.plotWidth') || 530), min: 100, max: 10000, integer: true, decimals: 0 },
            { type: 'number', id: 'height', labelKey: 'dlg.ana.plotsHeight', value: Number(s.get('ana.plotHeight') || 300), min: 100, max: 10000, integer: true, decimals: 0 },
            { type: 'number', id: 'font', labelKey: 'dlg.ana.plotsFont', value: Number(s.get('ana.plotFont') || 12), min: 6, max: 72, integer: true, decimals: 0 },
            { type: 'check', id: 'drawTicks', labelKey: 'dlg.ana.plotsTicks', value: s.get('ana.drawTicks') !== false },
            { type: 'check', id: 'autoClose', labelKey: 'dlg.ana.plotsAutoClose', value: s.get('ana.autoClose') === true },
            { type: 'check', id: 'list', labelKey: 'dlg.ana.plotsList', value: s.get('ana.listValues') === true },
            { type: 'check', id: 'fixedScale', labelKey: 'dlg.ana.plotsFixed', value: was },
            { type: 'number', id: 'ymin', labelKey: 'dlg.ana.plotsYMin', value: lo0, step: 'any', decimals: 2 },
            { type: 'number', id: 'ymax', labelKey: 'dlg.ana.plotsYMax', value: hi0, step: 'any', decimals: 2 },
            { type: 'check', id: 'vertical', labelKey: 'dlg.ana.plotsVertical', value: s.get('ana.vertical') === true },
            { type: 'check', id: 'interpolate', labelKey: 'dlg.ana.plotsInterpolate', value: s.get('ana.interpolate') !== false },
            { type: 'check', id: 'live', labelKey: 'dlg.ana.plotsLive', value: s.get('ana.liveProfile') === true }
          ]
        });
        if (!v) return;
        let fixed = !!v.fixedScale, lo = Number(v.ymin), hi = Number(v.ymax);
        // "if (!fixedScale && !wasFixedScale && (ymin!=0.0 || ymax!=0.0)) fixedScale = true;
        //  if (!fixedScale) { ymin = 0.0; ymax = 0.0; } else if (ymin>ymax) { swap }"
        if (!fixed && !was && (lo !== 0 || hi !== 0)) fixed = true;
        if (!fixed) { lo = 0; hi = 0; } else if (lo > hi) { const t = lo; lo = hi; hi = t; }
        s.set('ana.fixedScale', fixed);
        s.set('ana.ymin', lo);
        s.set('ana.ymax', hi);
        s.set('ana.vertical', !!v.vertical);
        s.set('ana.interpolate', !!v.interpolate);
        s.set('ana.plotWidth', Math.trunc(v.width)); s.set('ana.plotHeight', Math.trunc(v.height)); s.set('ana.plotFont', Math.trunc(v.font));
        s.set('ana.drawTicks', !!v.drawTicks); s.set('ana.autoClose', !!v.autoClose); s.set('ana.listValues', !!v.list); s.set('ana.liveProfile', !!v.live);
      }
    }
  ];

  // ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
  // PF-gel: Analyze › Gels, Analyze Line Graph, Surface Plot, Image › Stacks › Tools › Plot XY Profile
  // ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════

  const A = () => (typeof IJAna !== 'undefined' ? IJAna : null);
  const errCode = (code) => Object.assign(new Error(code), { code });
  const MAX_PEAKS = 200, MAX_LANES = 100;

  /* GelAnalyzer's statics: the first lane, the lanes picked so far, the gel, the plots and the peaks measured on them. The operator's
   * options (Gel Analyzer Options…) are kept in the settings (ana.gel), like Prefs "gel.options" / "gel.vscale" / "gel.hscale". */
  const GEL = { docId: null, nLanes: 0, x: [], firstRect: null, vertical: false, saveNLanes: 0, gelDoc: null, showLaneDialog: true, plotsDoc: null, plotHeight: 0,
    counter: 0, measured: [], rects: [], tool: null, hooked: false, busy: false, overlay: null, chain: Promise.resolve() };

  function gelOptions(api) {
    const s = api.settings.get('ana.gel');
    // GelAnalyzer: "options = (int)Prefs.get(OPTIONS, PERCENT+INVERT)", both scale factors 1.0
    return Object.assign({ vscale: 1.0, hscale: 1.0, od: false, percent: true, invert: true }, s && typeof s === 'object' && !Array.isArray(s) ? s : {});
  }

  /** The 1-based lane rectangles as annotation items (the overlay GelAnalyzer.updateRoiList builds: outlines with their number). */
  function gelOverlay(api, docId) {
    const items = [];
    GEL.overlay.forEach((r, i) => {
      items.push({ kind: 'roi', roi: { type: 'rect', x: r.x, y: r.y, w: r.w, h: r.h }, stroke: '#ffff00', width: 1, tag: 'gel' });
      items.push({ kind: 'text', x: r.x + 2, y: r.y + 12, text: String(i + 1), size: 12, color: '#ffffff', background: '#ffff00', tag: 'gel' });
    });
    api.annotations.set(docId, items, { tag: 'gel' });
  }
  function gelClearOverlay(api) {
    if (GEL.gelDoc !== null) { try { api.annotations.remove(GEL.gelDoc, { tag: 'gel' }); } catch (_) { /* the image is gone */ } }
    GEL.overlay = null;
  }

  const rectOfRoi = (r) => ({ x: r.x, y: r.y, w: r.w, h: r.h });

  function gelHook(api) {
    if (GEL.hooked) return;
    GEL.hooked = true;
    api.on('tool', (id) => { GEL.tool = id; });
    api.on('doc', (e) => { if (e && e.kind === 'closed' && e.docId === GEL.plotsDoc) GEL.plotsDoc = null; });
    // PlotsCanvas.mouseReleased / mousePressed: a straight line drawn on the plots is burnt into them, the wand measures the area under a peak
    api.on('roi', (e) => {
      if (!e || e.docId !== GEL.plotsDoc || e.docId === null || !e.final || !e.roi) return;
      const roi = e.roi;
      // one at a time, in the order drawn: a selection of the operator's next gesture waits for the previous burn / measurement
      if (roi.type === 'line') GEL.chain = GEL.chain.then(() => gelBurnLine(api, e.docId, roi)).catch((err) => api.error(err));
      else if (GEL.tool === 'wand' && ((roi.type === 'polygon' && roi.traced) || roi.type === 'mask')) GEL.chain = GEL.chain.then(() => gelMeasurePeak(api, e.docId, roi)).catch((err) => api.error(err));
    });
  }

  async function gelBurnLine(api, docId, roi) {
    await api.run('gelDrawLine', { x1: roi.x1, y1: roi.y1, x2: roi.x2, y2: roi.y2 }, { docId, noRoi: true });
    api.setRoi(null, { docId });
  }

  async function gelMeasurePeak(api, docId, roi) {
    if (GEL.counter >= MAX_PEAKS) return;
    {
      const r = await api.compute('gelPeak', {}, { docId, roi });
      if (!r) return;
      const lib = A();
      const area = lib.gelPeakArea(r.pixelCount, r.perimeter, 1, 1);
      const b = IJRoi.bounds(roi);
      GEL.rects[GEL.counter] = { x: b.x, y: b.y, w: b.w, h: b.h };
      GEL.measured[GEL.counter] = area;
      // "if (counter==0) { rt = ResultsTable.getResultsTable(); rt.reset(); }"
      api.addResults([{ gelArea: area }], { show: true, replace: GEL.counter === 0 });
      GEL.counter++;
    }
  }

  function gelMeasuredList() { return GEL.measured.slice(0, GEL.counter); }

  async function gelDisplayPercentages(api) {
    // PlotsCanvas.displayPercentages: the table is rebuilt with every measured peak and its share of the total
    const list = gelMeasuredList();
    let total = 0.0;
    for (const v of list) total += v;
    api.addResults(list.map((m) => ({ gelArea: m, gelPercent: (m / total) * 100 })), { show: true, replace: true });
  }

  async function gelPlotLanes(api, docId, replot) {
    const info = api.state().docs.find((d) => d.docId === docId);
    if (!info) throw errCode('IJ_GEL_NO_DATA');
    const o = gelOptions(api);
    const n = replot ? GEL.saveNLanes : GEL.nLanes;
    const params = { vertical: GEL.vertical, firstRect: GEL.firstRect, lanes: GEL.x.slice(1, n + 1), uncalibratedOD: !!o.od, invertPeaks: !!o.invert,
      vscale: Number(o.vscale), hscale: Number(o.hscale), title: info.name, screenWidth: typeof screen !== 'undefined' && screen && screen.width ? screen.width : 1920,
      fullRange16: api.settings.get('conv.fullRange16') === true };
    const res = await api.run('gelPlot', params, { docId, noRoi: true, labelKey: 'op.gelPlot' });
    if (!res || !res.newDocIds || !res.newDocIds.length) return;
    const plots = res.newDocIds[0];
    GEL.plotHeight = A().gelGeometry(params).plotHeight;
    GEL.saveNLanes = n;
    GEL.nLanes = 0;
    GEL.docId = null;
    GEL.plotsDoc = plots;
    GEL.counter = 0; GEL.measured = []; GEL.rects = [];
    // "ip.setThreshold(0,0,ImageProcessor.NO_LUT_UPDATE)": the wand works better with the black pixels thresholded
    try { api.setQuietThreshold(plots, 0, { lower: 0, upper: 0 }); } catch (err) { console.error('[advanced-studio] gel threshold', err); }
    // "toolbar.setColor(Color.black); toolbar.setTool(Toolbar.LINE);"
    api.setTool('line');
    GEL.tool = 'line';
    gelHook(api);
  }

  /** GelAnalyzer.selectFirstLane. */
  async function gelFirst(api, rect, mods) {
    // rect.width/rect.height are ints: the quotient truncates
    if (Math.trunc(rect.w / rect.h) >= 2 || (mods && mods.alt)) {
      if (GEL.showLaneDialog) {
        const v = await api.dialog({ title: api.tr('dlg.gel.title'), okLabel: api.tr('dlg.yes'), fields: [{ type: 'message', id: 'msg', labelKey: 'dlg.gel.horizontalAsk' }] });
        if (!v) return;
        GEL.showLaneDialog = false;
      }
      GEL.vertical = false;
    } else GEL.vertical = true;
    api.toast(GEL.vertical ? 'status.gelLaneVertical' : 'status.gelLaneHorizontal', { n: 1 });
    GEL.firstRect = rect;
    GEL.nLanes = 1; GEL.saveNLanes = 0;
    GEL.x[1] = GEL.vertical ? rect.x : rect.y;
    GEL.gelDoc = api.state().doc.docId;
    GEL.docId = GEL.gelDoc;
    GEL.overlay = [rect];
    gelOverlay(api, GEL.gelDoc);
  }

  /** GelAnalyzer.selectNextLane. */
  async function gelNext(api, rect) {
    const f = GEL.firstRect;
    if (rect.w !== f.w || rect.h !== f.h) throw errCode('IJ_GEL_SIZE');
    if (GEL.nLanes < MAX_LANES) GEL.nLanes += 1;
    api.toast('status.gelLane', { n: GEL.nLanes });
    GEL.x[GEL.nLanes] = GEL.vertical ? rect.x : rect.y;
    if (GEL.x[GEL.nLanes] === GEL.x[GEL.nLanes - 1]) { GEL.nLanes--; return; }
    let r = rect;
    if (GEL.vertical && rect.y !== f.y) { r = { x: rect.x, y: f.y, w: rect.w, h: rect.h }; api.setRoi({ type: 'rect', x: r.x, y: r.y, w: r.w, h: r.h }, { docId: GEL.gelDoc }); }
    else if (!GEL.vertical && rect.x !== f.x) { r = { x: f.x, y: rect.y, w: rect.w, h: rect.h }; api.setRoi({ type: 'rect', x: r.x, y: r.y, w: r.w, h: r.h }, { docId: GEL.gelDoc }); }
    GEL.overlay = (GEL.overlay || []).concat([r]);
    gelOverlay(api, GEL.gelDoc);
  }

  /** The head of GelAnalyzer.run after the image is known: returns the active image's rectangle (or throws the message ImageJ shows). */
  function gelRect(api) {
    const st = api.state();
    const roi = st.roi;
    if (!roi || roi.type !== 'rect') throw errCode('IJ_GEL_RECT');
    return rectOfRoi(roi);
  }
  function gelSync(api) {
    // "if (imp.getID()!=saveID) { nLanes=0; ipLanes = null; saveID = 0; }"
    const id = api.state().doc.docId;
    if (id !== GEL.docId) { GEL.nLanes = 0; GEL.docId = null; }
    return id;
  }
  const gelPlotsAlive = (api) => GEL.plotsDoc !== null && api.state().docs.some((d) => d.docId === GEL.plotsDoc);

  async function gelLabelPeaks(api) {
    api.setRoi(null, { docId: GEL.plotsDoc });
    const list = gelMeasuredList();
    const total = list.reduce((a, b) => a + b, 0);
    const o = gelOptions(api);
    const entries = list.map((m, i) => ({ measured: m, rect: GEL.rects[i] }));
    await api.run('gelLabel', { entries, percent: !!o.percent, plotHeight: GEL.plotHeight, total }, { docId: GEL.plotsDoc, noRoi: true, labelKey: 'op.gelLabel' });
    await gelDisplayPercentages(api);
    GEL.counter = 0;
  }

  const gelCommands = [
    {
      id: 'gelFirstLane', menu: ['Analyze', 'Gels'], order: 10, shortcut: '1',
      async run(api, mods) {
        gelSync(api);
        const rect = gelRect(api);
        await gelFirst(api, rect, mods);
      }
    },
    {
      id: 'gelNextLane', menu: ['Analyze', 'Gels'], order: 20, shortcut: '2',
      async run(api) {
        gelSync(api);
        const rect = gelRect(api);
        if (GEL.nLanes === 0) throw errCode('IJ_GEL_FIRST');
        await gelNext(api, rect);
      }
    },
    {
      id: 'gelPlotLanes', menu: ['Analyze', 'Gels'], order: 30, shortcut: '3',
      async run(api) {
        const id = gelSync(api);
        const rect = gelRect(api);
        if (GEL.nLanes === 0) throw errCode('IJ_GEL_FIRST');
        // "if (isVertical && rect.x!=x[nLanes] || !isVertical && rect.y!=x[nLanes]) selectNextLane(rect)": a refused size still plots
        if ((GEL.vertical && rect.x !== GEL.x[GEL.nLanes]) || (!GEL.vertical && rect.y !== GEL.x[GEL.nLanes])) {
          try { await gelNext(api, rect); } catch (err) { if (err && err.code === 'IJ_GEL_SIZE') await api.error(err); else throw err; }
        }
        await gelPlotLanes(api, GEL.gelDoc === null ? id : GEL.gelDoc, false);
      }
    },
    {
      id: 'gelReplotLanes', menu: ['Analyze', 'Gels'], order: 40,
      async run(api) {
        gelSync(api);
        if (GEL.saveNLanes === 0 || GEL.gelDoc === null) throw errCode('IJ_GEL_REPLOT');
        GEL.nLanes = GEL.saveNLanes;
        await gelPlotLanes(api, GEL.gelDoc, true);
      }
    },
    {
      id: 'gelReset', menu: ['Analyze', 'Gels'], order: 50,
      async run(api) {
        // GelAnalyzer "reset": nLanes = 0; saveNLanes = 0; saveID = 0; plotsCanvas.reset(); overlay removed
        if (!api.state().doc) return;
        GEL.nLanes = 0; GEL.saveNLanes = 0; GEL.docId = null;
        GEL.counter = 0;
        gelClearOverlay(api);
      }
    },
    {
      id: 'gelLabelPeaks', menu: ['Analyze', 'Gels'], order: 60,
      async run(api) {
        // "if (arg.equals("label") && plotsCanvas!=null)": the plots window; without one the command is a lane command like the others
        if (gelPlotsAlive(api)) {
          if (GEL.counter === 0) throw errCode('IJ_GEL_NO_PEAKS');
          await gelLabelPeaks(api);
          return;
        }
        gelSync(api);
        gelRect(api);
        if (GEL.nLanes === 0) throw errCode('IJ_GEL_FIRST');
      }
    },
    {
      id: 'gelOptions', menu: ['Analyze', 'Gels'], order: 70, separatorBefore: true,
      async run(api) {
        const o = gelOptions(api);
        const v = await api.dialog({ title: api.tr('dlg.gel.title'), okLabel: api.tr('dlg.ok'), fields: [
          { type: 'number', id: 'vertical', labelKey: 'dlg.gel.vertical', value: o.vscale, decimals: 1, step: 'any' },
          { type: 'number', id: 'horizontal', labelKey: 'dlg.gel.horizontal', value: o.hscale, decimals: 1, step: 'any' },
          { type: 'check', id: 'uncalibrated', labelKey: 'dlg.gel.od', value: !!o.od },
          { type: 'check', id: 'label', labelKey: 'dlg.gel.percent', value: !!o.percent },
          { type: 'check', id: 'invert', labelKey: 'dlg.gel.invert', value: !!o.invert }] });
        if (!v) return;
        // "if (verticalScaleFactor==0.0) verticalScaleFactor=1.0;"
        api.settings.set('ana.gel', { vscale: Number(v.vertical) === 0 ? 1.0 : Number(v.vertical), hscale: Number(v.horizontal) === 0 ? 1.0 : Number(v.horizontal),
          od: !!v.uncalibrated, percent: !!v.label, invert: !!v.invert });
      }
    }
  ];

  // ── Analyze › Tools › Analyze Line Graph ───────────────────────────────────────────────────────────────────────────

  /** WindowManager.getUniqueName: "name-1", "name-2", … the first not taken by an open plot or image. */
  function uniqueName(api, base) {
    const taken = new Set(api.plots.list().map((p) => p.title).concat(api.state().docs.map((d) => d.name)));
    for (let i = 1; i <= 99; i++) if (!taken.has(base + '-' + i)) return base + '-' + i;
    return base;
  }
  const unitsOf = (u) => (u === 'pixel' ? 'pixels' : u === 'micron' ? 'microns' : u === 'inch' ? 'inches' : u);

  /** The picture of a plot window as a hidden image named after it (8-bit, black on white), for the macro that made the plot. */
  async function macroPlotImage(api, spec) {
    const W = 696, H = 405;
    const px = rasterPlot(spec, W, H) || A().rasterProfile(spec.series[0].x, spec.series[0].y.map((v) => (Number.isNaN(v) ? 0 : v)), null, W, H);
    await api.addDoc({ name: spec.title, width: W, height: H, bitDepth: 8, calibration: { pixelWidth: 1, pixelHeight: 1, pixelDepth: 1, unit: 'pixel' },
      channels: [{ data: px, name: spec.title, color: '#ffffff', display: { min: 0, max: 255, lut: 'Grays', invert: false } }] }, { placement: 'tab', hidden: true });
  }

  const toolsCommands = [
    {
      id: 'anaLineGraph', menu: ['Analyze', 'Tools'], order: 125,
      async run(api, mods) {
        const st = api.state(), info = st.doc;
        if (!info) return;
        const cal = info.calibration || {};
        const thr = st.threshold && st.threshold.docId === info.docId && st.threshold.channel === st.activeChannel ? { lower: st.threshold.lower, upper: st.threshold.upper } : null;
        const unit = cal.unit || 'pixel';
        const pw = cal.pixelWidth > 0 ? cal.pixelWidth : 1, ph = cal.pixelHeight > 0 ? cal.pixelHeight : 1;
        const calibration = { pixelWidth: pw, pixelHeight: ph, xOrigin: cal.xOrigin || 0, yOrigin: cal.yOrigin || 0, invertY: !!cal.invertY,
          // Calibration.scaled(): pixel size, depth or unit differ from the defaults
          scaled: pw !== 1 || ph !== 1 || (cal.pixelDepth > 0 && cal.pixelDepth !== 1) || unit !== 'pixel' };
        const res = await api.compute('lineGraph', { threshold: thr, calibration }, { docId: info.docId, labelKey: 'op.lineGraph' });
        if (!res || !res.x.length) return;
        const xs = res.x;
        const series = res.curves.map((c, k) => {
          const y = c.map((v) => (v === null ? NaN : v));
          return { kind: 'line', x: xs.slice(0, y.length), y, label: 'y' + (k + 1) };
        });
        const rows = xs.map((x, i) => [x].concat(res.curves.map((c) => (i < c.length && c[i] !== null ? c[i] : ''))));
        const xLabel = 'X (' + unitsOf(unit) + ')', yLabel = 'Y (' + (cal.yUnit || unit) + ')';
        const title = uniqueName(api, 'Line Graph');
        const spec = { title, xLabel, yLabel, series, csv: { columns: [xLabel].concat(series.map((s) => s.label)), rows } };
        api.openPlot(spec);
        // Plot.show(): the PlotWindow is an ImagePlus and the current image. In a macro the plot's picture stands in as a hidden image of the run,
        // so getTitle(), getWidth(), close() … answer the "Line Graph-N" window like ImageJ's
        if (mods && mods.source === 'macro') await macroPlotImage(api, spec);
      }
    }
  ];

  // ── Analyze › Surface Plot ─────────────────────────────────────────────────────────────────────────────────────────

  function surfaceState(api, invertedLut) {
    const s = api.settings.get('ana.surface');
    const base = { polygon: 100, wireframe: false, shade: true, axis: true, whiteBackground: false, blackFill: false, oneToOne: false, smooth: true };
    // "if (firstTime) { if (invertedLut) whiteBackground = true; firstTime = false; }"
    if (!s || typeof s !== 'object' || Array.isArray(s)) return Object.assign(base, { whiteBackground: !!invertedLut, fresh: true });
    return Object.assign(base, s);
  }

  const surfaceCommands = [
    {
      id: 'anaSurfacePlot', menu: ['Analyze'], order: 95,
      async run(api) {
        const st = api.state(), info = st.doc;
        if (!info) return;
        if (info.rgb) throw errCode('IJ_SURFACE_RGB');
        const ch = st.activeChannel, disp = (info.channels[ch] && info.channels[ch].display) || {};
        const invertedLut = !!disp.invert;
        const s = surfaceState(api, invertedLut);
        const v = await api.dialog({ title: api.tr('dlg.surface.title'), okLabel: api.tr('dlg.ok'), fields: [
          { type: 'number', id: 'polygon', labelKey: 'dlg.surface.polygon', value: s.polygon, decimals: 0, step: 1 },
          { type: 'check', id: 'wireframe', labelKey: 'dlg.surface.wireframe', value: !!s.wireframe },
          { type: 'check', id: 'shade', labelKey: 'dlg.surface.shade', value: !!s.shade },
          { type: 'check', id: 'axis', labelKey: 'dlg.surface.axis', value: !!s.axis },
          { type: 'check', id: 'source', labelKey: 'dlg.surface.source', value: !!s.whiteBackground },
          { type: 'check', id: 'fill', labelKey: 'dlg.surface.fill', value: !!s.blackFill },
          { type: 'check', id: 'one', labelKey: 'dlg.surface.one', value: !!s.oneToOne },
          { type: 'check', id: 'smooth', labelKey: 'dlg.surface.smooth', value: !!s.smooth }] });
        if (!v) return;
        // the dialog's own clamps
        let polygon = Math.trunc(Number(v.polygon));
        let blackFill = !!v.fill;
        if (v.wireframe && !v.shade) blackFill = false;
        if (polygon > 400) polygon = 400;
        if (polygon < 10) polygon = 10;
        api.settings.set('ana.surface', { polygon, wireframe: !!v.wireframe, shade: !!v.shade, axis: !!v.axis, whiteBackground: !!v.source, blackFill, oneToOne: !!v.one, smooth: !!v.smooth });
        // IJ.setupDialog(img, 0): a stack asks "Process all N images?"
        let planes = null;
        const d = api.dims();
        if (d.nZ * d.nT > 1) {
          const answer = await api.askStack({ docId: info.docId });
          if (answer === null) return;
          if (answer === 'all') { planes = []; for (let i = 0; i < d.nZ * d.nT; i++) planes.push(i); }
        }
        const cal = info.calibration || {};
        const params = { polygon, wireframe: !!v.wireframe, shade: !!v.shade, axis: !!v.axis, whiteBackground: !!v.source, blackFill, oneToOne: !!v.one, smooth: !!v.smooth,
          invertedLut, calibration: { pixelWidth: cal.pixelWidth > 0 ? cal.pixelWidth : 1, pixelHeight: cal.pixelHeight > 0 ? cal.pixelHeight : 1, unit: cal.unit || 'pixel', yUnit: cal.yUnit || null, valueUnit: 'Gray Value' } };
        if (planes) params.planes = planes;
        await api.run('surfacePlot', params, { docId: info.docId, labelKey: 'op.surfacePlot' });
      }
    }
  ];

  // ── Image › Stacks › Tools › Plot XY Profile ───────────────────────────────────────────────────────────────────────

  /** The plot of one profile, drawn the way the Plot Profile window draws it, into the 8-bit picture of a stack slice. */
  function rasterPlot(spec, width, height) {
    const canvas = typeof document !== 'undefined' && document.createElement ? document.createElement('canvas') : null;
    const ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d', { willReadFrequently: true }) : null;
    if (!ctx || typeof IJPlot === 'undefined') return null;
    canvas.width = width; canvas.height = height;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, width, height);
    IJPlot.draw(canvas, spec, { fg: '#000000', grid: 'rgba(0,0,0,0.25)', bg: '#ffffff', dpr: 1 });
    const px = ctx.getImageData(0, 0, width, height).data, out = new Uint8Array(width * height);
    // ColorProcessor → ByteProcessor.convertToByte(false): (r+g+b)/3
    for (let i = 0; i < out.length; i++) out[i] = Math.trunc((px[4 * i] + px[4 * i + 1] + px[4 * i + 2]) / 3);
    return out;
  }
  const PLOT_W = 696, PLOT_H = 405;

  const xyCommands = [
    {
      id: 'anaPlotXY', menu: ['Image', 'Stacks', 'Tools'], order: 110,
      async run(api) {
        const st = api.state(), info = st.doc;
        if (!info) return;
        const roi = st.roi;
        // StackPlotter.run: "if (imp.getRoi() == null) … Line or rectangular selection required"; "dim < 3 … This plugin requires a stack"
        if (!roi) throw errCode('IJ_XY_NEEDS_ROI');
        const d = api.dims();
        const dim = 2 + (d.nC > 1 ? 1 : 0) + (d.nZ > 1 ? 1 : 0) + (d.nT > 1 ? 1 : 0);
        if (dim < 3) throw errCode('IJ_XY_NEEDS_STACK');
        if (!(roi.type === 'line' || roi.type === 'polyline' || roi.type === 'rect')) throw errCode('IJ_XY_NEEDS_ROI');
        const pos = api.position();
        const cal = info.calibration || {};
        // the planes plotted: a stack of one dimension along it; else over the frames (or over the slices of a z-stack without frames), at the current channel / slice
        let along;
        if (dim === 3) along = d.nC > 1 ? 'c' : d.nZ > 1 ? 'z' : 't';
        else if (dim === 4 && d.nT === 1) along = 'z';
        else along = 't';
        const length = along === 'c' ? d.nC : along === 'z' ? d.nZ : d.nT;
        const res = await api.compute('plotXYProfiles', { roi, along, length, c: pos.c, z: pos.z, t: pos.t, calibration: { pixelWidth: cal.pixelWidth > 0 ? cal.pixelWidth : 1, pixelHeight: cal.pixelHeight > 0 ? cal.pixelHeight : 1 },
          interpolate: api.settings.get('ana.interpolate') !== false }, { docId: info.docId, roi: null, labelKey: 'op.plotXY' });
        if (!res) return;
        // ProfilePlot.setMinAndMax(ymin, ymax) over the whole stack (ymin, ymax start at 0); (0, 0) autoscales
        const unit = cal.unit || 'pixel';
        const xLabel = api.tr('plot.distance') + ' (' + unitsOf(unit) + ')';
        const fixed = res.ymin !== 0 || res.ymax !== 0;
        const name = String(info.name || '').replace(/\.[A-Za-z0-9]{1,4}$/, '');
        const pictures = [];
        let w = PLOT_W, h = PLOT_H;
        for (let i = 0; i < res.profiles.length; i++) {
          const y = res.profiles[i], x = y.map((_, k) => k * res.step);
          const spec = { title: api.tr('plot.profileTitle', { name }), xLabel, yLabel: api.tr('plot.value'), series: [{ kind: 'line', x, y, label: api.tr('plot.value') }] };
          if (fixed) spec.yRange = [res.ymin, res.ymax];
          const px = rasterPlot(spec, w, h);
          pictures.push(px || A().rasterProfile(x, y, fixed ? [res.ymin, res.ymax] : null, w, h));
        }
        const id = await api.addDoc({ name: 'Profile Plots', width: w, height: h, bitDepth: 8, calibration: { pixelWidth: 1, pixelHeight: 1, pixelDepth: 1, unit: 'pixel' },
          nZ: pictures.length, nT: 1, hyperstack: false, channels: [{ planes: pictures, name: '', color: '#ffffff', display: { min: 0, max: 255, lut: 'Grays', invert: false } }] });
        // "output.setSlice(slice)": the current slice of the source (the position along a one-dimensional stack, else the z slice), when the output has it
        const sliceNo = dim === 3 ? (along === 'c' ? pos.c : along === 'z' ? pos.z : pos.t) + 1 : pos.z + 1;
        if (id !== undefined && id !== null && sliceNo > 1 && sliceNo <= pictures.length) await api.setPosition({ z: sliceNo - 1 }, { docId: id });
      }
    }
  ];

  IJApp.extend({
    pkg: 'ana',
    commands: commands.concat(gelCommands, toolsCommands, surfaceCommands, xyCommands),
    // the two columns of the gel analyzer's Results (PlotsCanvas: rt.addValue("Area", …) and displayPercentages' "Percent")
    columns: [['gelArea', 'Area'], ['gelPercent', 'Percent', 'gelArea']],
    errors: {
      IJ_GEL_RECT: 'err.gelRect', IJ_GEL_FIRST: 'err.gelFirst', IJ_GEL_SIZE: 'err.gelSize', IJ_GEL_REPLOT: 'err.gelReplot', IJ_GEL_NO_PEAKS: 'err.gelNoPeaks',
      IJ_GEL_NO_DATA: 'err.gelReplot', IJ_SURFACE_RGB: 'err.surfaceRgb', IJ_XY_NEEDS_ROI: 'err.xyNeedsRoi', IJ_XY_NEEDS_STACK: 'err.xyNeedsStack'
    },
    panels: { findCommands: { titleKey: 'dlg.ana.findTitle', build: buildFinder, defaultSize: { w: 520, h: 360 } } }
  });
})();
