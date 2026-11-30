/* ============================================================
   Lumen3D — 2D page controller
   ============================================================
   One calibrated photograph per dataset, with the whole collection a
   keystroke away: a contact-sheet browser over every `2d` dataset of
   the catalog, filterable by stage / line / text, opens any of them in
   place — no page reload, the preview paints from the browser's own
   cache and the native image follows.

   Plugins are opt-in here. PluginRegistry.loadModules() is asked for
   dataType '2d', so only a plugin whose plugin.json declares it in
   `dataTypes` is injected. The context they receive mirrors the volume
   viewer's (dataset / viewer / measurements / ui / workspace), so a
   plugin written for both pages needs no branching.
   ============================================================ */

const App2D = (() => {
  const TYPE = '2d';
  const LOAD_STATE_LINGER_MS = 900;

  let _collection = [];
  let _meta = null;
  let _id = null;
  let _basePath = '';
  let _filters = { stage: 'all', line: 'all', search: '' };
  let _moduleCtx = null;
  let _stateTimer = 0;
  let _lastLoadState = null;
  let _isAdmin = false;
  let _panelIndex = null;           // set when this page is one pane of a split view or a Compare panel
  let _headless = false;            // hideHeader=true: embedded chrome-less by a host page
  let _suppressSync = false;        // a view pushed by the parent must not echo back
  let _suppressToolSync = false;    // a tool pushed by the host must not echo back
  let _suppressSidebarSync = false; // a sidebar closed on the host's order must not echo back
  let _pendingWorkspaceState = null; // APPLY_WORKSPACE_STATE that arrived before the photograph
  let _datasetListeners = [];
  let _browserBuilt = false;        // the contact sheet is built the first time it is opened
  let _prefetchTimer = 0;
  let _viewPostRaf = 0;
  let _lastZoomText = '';

  const $ = (id) => document.getElementById(id);
  const t = (key, params) => I18n.t(key, params);
  const esc = (s) => Utils.escapeHtml(s == null ? '' : String(s));

  // ── Boot ───────────────────────────────────────────────────────────────────
  // A throw during boot must reach the host: a Compare panel that never says
  // anything keeps its load slot for minutes.
  async function init() {
    try {
      await _init();
    } catch (err) {
      console.error('[App2D] The page could not start.', err);
      let message;
      try { message = t('2d.errorTitle'); } catch (_) { message = 'Could not open this photograph.'; }
      let why = '';
      try { why = Utils.friendlyErrorText(err); } catch (_) { why = ''; }
      // The technical cause is for the operator previewing the dataset, never the reader.
      const detail = _isAdmin && err && err.message ? ` (${err.message})` : '';
      _showError([message, why].filter(Boolean).join(' ') + detail);
    }
  }

  async function _init() {
    // The catalog needs neither the instance config nor the translations: its
    // request runs beside them (Catalog.load() never rejects).
    const catalogReady = Catalog.load();
    await InstanceConfig.load();
    Theme.init();
    await I18n.init();
    I18n.onLanguageChange(_onLanguageChange);
    InstanceConfig.applyHead();
    InstanceConfig.applyDom();
    await catalogReady;
    if (typeof Utils !== 'undefined' && Utils.renderIcons) Utils.renderIcons();
    _updateThemeIcon();
    Theme.onChange(_updateThemeIcon);

    _collection = _sortedCollection();
    const params = new URLSearchParams(window.location.search);
    _isAdmin = params.get('mode') === 'admin';
    _panelIndex = params.get('panelIndex');
    _headless = params.get('hideHeader') === 'true';
    if (_headless) document.body.classList.add('p2d-headless');
    if (_panelIndex !== null) _bindPanelSync();
    const requested = params.get('id');
    const first = await _resolveDataset(requested, params.get('path'));
    if (!first) {
      _showError(t(requested ? 'viewer.errNotFound' : 'viewer.errNoDataset'));
      return;
    }

    await _loadPlugins(first);
    Viewer2D.init($('p2d-canvas'));
    Viewer2D.onLoadState(_renderLoadState);
    Viewer2D.onViewChange(_renderZoom);
    Viewer2D.onLabelMove((id, offset) => MeasurementStore.update(_id, 'viewer', id, { labelOffset: offset }));
    _moduleCtx = _buildModuleCtx();
    if (typeof PluginRegistry !== 'undefined') {
      await PluginRegistry.initAll(_moduleCtx);
      PluginRegistry.bindToolbarButtons();
      // The Studio's own plugins (placement 'studio') are not part of the boot: they are
      // fetched, verified and initialised the first time the Studio needs them.
      if (typeof StudioEditor !== 'undefined' && StudioEditor.setModeLoader) {
        StudioEditor.setModeLoader({
          pending: () => PluginRegistry.hasDeferred('studio'),
          load: () => PluginRegistry.loadLazy('studio', _moduleCtx)
        });
      }
      $('measure-section').hidden = !PluginRegistry.getModule('measure-distance');
    }
    ToolManager.init({
      defaultTool: 'navigate',
      onChange: (tool) => {
        // A tool picked here (keyboard shortcut) becomes the host's tool for every
        // panel; one the host pushed down (SET_TOOL) is not echoed back.
        if (_panelIndex !== null && _meta && !_suppressToolSync) _postToHost({ type: 'TOOL_CHANGED', tool });
      }
    });
    _bindControls();
    if (_panelIndex !== null) {
      _suppressSidebarSync = true;    // the pane simply opens collapsed; nothing was closed
      _setSidebarHidden(true);
      _suppressSidebarSync = false;
      _bindPaneNav();
    } else if (!_headless && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 700px)').matches) {
      // On a phone the 320 px sidebar leaves the photograph a strip about 55 px wide:
      // the picture gets the screen first and the hamburger button brings the
      // controls back (same threshold as the volume viewer). A restored workspace,
      // applied after the load, still decides last. Headless (the admin preview, a
      // narrow iframe on a laptop) hides the header and its hamburger, so folding
      // there would leave the controls with no way back.
      _setSidebarHidden(true);
    }
    // A host must not be told the panel is ready before the photograph is on
    // screen, or its Studio would capture the upscaled preview. A photograph
    // that never decodes still has to bring the panel up.
    try { await _openDataset(first, { history: 'replace' }); }
    catch (_) { /* the load-state pill already shows the failure */ }
    $('viewer-loader')?.classList.add('hidden');
    if (_pendingWorkspaceState) {
      const pending = _pendingWorkspaceState;
      _pendingWorkspaceState = null;
      _applyWorkspaceState(pending);
    }
    _bindHost();
  }

  async function _loadPlugins(meta) {
    if (typeof PluginRegistry === 'undefined') return;
    try {
      const paths = await PluginRegistry.discover('js/modules');
      // Embedded chrome-less (a Compare panel, a split-view pane, the admin
      // preview), the page keeps only the plugins that declared they can be
      // driven from outside — no nested split view inside a panel.
      await PluginRegistry.loadModules('js/modules', paths, { dataType: TYPE, context: _headless ? 'panel' : 'page', deferPlacements: ['studio'] });
      PluginRegistry.buildToolbarButtons({
        dataset: meta,
        groups: [
          { group: 'tools',   container: '[data-tool-group="tools"]' },
          { group: 'export',  container: '[data-tool-group="export"]' },
          { group: 'visuals', container: '[data-tool-group="visuals"]' },
          { group: 'layouts', container: '[data-tool-group="layouts"]' }
        ]
      });
    } catch (err) {
      console.error('[App2D] Plugin subsystem failed — the page boots without plugins.', err);
    }
  }

  // Same shape as the volume viewer's module context; every accessor is lazy so
  // a dataset switch is invisible to the plugins.
  function _buildModuleCtx() {
    return {
      dataset: {
        getMeta: () => _meta,
        getId: () => _id,
        getBasePath: () => _basePath,
        getCollection: () => _collection.slice(),
        fileUrl: (ds, file) => _fileUrl(_datasetBase(ds.path), file),
        open: (id) => { const ds = Catalog.getById(id); if (ds && ds.type === TYPE) _openDataset(ds, { history: 'push' }); },
        onChange: (cb) => { _datasetListeners.push(cb); return () => { _datasetListeners = _datasetListeners.filter(f => f !== cb); }; }
      },
      viewer: {
        setMeasurements: (m) => Viewer2D.setMeasurements(m),
        onMeasurePoint: (cb) => Viewer2D.onMeasurePoint(cb),
        getPhysicalCalibration: () => Viewer2D.getPhysicalCalibration(),
        resize: () => Viewer2D.resize(),
        fit: () => Viewer2D.fit(),
        getView: () => Viewer2D.getView(),
        setView: (v) => Viewer2D.setView(v),
        onViewChange: (cb) => Viewer2D.onViewChange(cb),
        getViewport: () => Viewer2D.getViewport(),
        getImageSize: () => Viewer2D.getImageSize(),
        getPixelSizeUm: () => Viewer2D.getPixelSizeUm(),
        addOverlay: (fn) => Viewer2D.addOverlay(fn),
        redraw: () => Viewer2D.redraw(),
        setOrientation: (o) => Viewer2D.setOrientation(o),
        getOrientation: () => Viewer2D.getOrientation(),
        setAdjustments: (a) => Viewer2D.setAdjustments(a),
        getAdjustments: () => Viewer2D.getAdjustments(),
        getPhysicalView: () => Viewer2D.getPhysicalView(),
        setPhysicalView: (pv) => Viewer2D.setPhysicalView(pv),
        getNativeCanvas: () => Viewer2D.getNativeCanvas()
      },
      measurements: {
        list: (scope) => MeasurementStore.list(_id, scope || 'viewer'),
        add: (scope, data) => MeasurementStore.add(_id, scope || 'viewer', data),
        update: (scope, id, patch) => MeasurementStore.update(_id, scope || 'viewer', id, patch),
        remove: (scope, id) => MeasurementStore.remove(_id, scope || 'viewer', id),
        clear: (scope) => MeasurementStore.clear(_id, scope || 'viewer'),
        setAll: (scope, arr) => MeasurementStore.setAll(_id, scope || 'viewer', arr)
      },
      ui: {
        toast: (msg) => { if (typeof ExportManager !== 'undefined') ExportManager.toast(msg); },
        scheduleResize: () => requestAnimationFrame(() => Viewer2D.resize()),
        escapeHtml: (s) => Utils.escapeHtml(s),
        createIcons: (opts) => { if (typeof Utils !== 'undefined' && Utils.renderIcons) Utils.renderIcons(opts && opts.nodes ? opts.nodes : undefined); },
        getCanvas: () => Viewer2D.getCanvas(),
        openStudio: () => _openStudio(),
        openStudioWith: (sliceResult) => { if (typeof StudioEditor !== 'undefined') StudioEditor.open(sliceResult); },
        addSidebarSection: _addSidebarSection,
        addCanvasPanel: _addCanvasPanel,
        getStage: () => $('p2d-canvas').parentElement
      },
      iframe: {
        isIframe: () => _panelIndex !== null,
        panelIndex: () => _panelIndex,
        postMessage: (data) => { if (_panelIndex !== null) window.parent.postMessage(data, Utils.trustedTargetOrigin()); }
      },
      workspace: {
        getState: _getWorkspaceState,
        applyState: _applyWorkspaceState
      },
      getCanvasBlob: (opts) => Viewer2D.toBlob(opts),
      getCustomExports: () => [],
      _state: { get currentTimepoint() { return 0; } }
    };
  }

  /** Um per pixel from the metadata, or null: a missing, zero, negative or non-numeric value is "uncalibrated", never 1. */
  function _pixelSize(meta) {
    const v = Number(meta?.pixelSizeUm?.x);
    return Number.isFinite(v) && v > 0 ? v : null;
  }

  // ── Dataset resolution ─────────────────────────────────────────────────────
  async function _resolveDataset(id, path) {
    // A published dataset is in the catalog under '<type>/<folder>', which is
    // both its id and its path. The admin preview passes only ?path= (it can
    // name a dataset the catalog does not list), so try that too.
    const listed = (id ? Catalog.getById(id) : null) || (path ? Catalog.getById(path) : null);
    if (listed && listed.type === TYPE) return listed;
    if (!_isAdmin || !path) return null;
    return _fetchAdminMeta(path);
  }

  // The admin panel previews datasets the public catalog does not list — a staged
  // import, a hidden dataset — through the session-gated datasets API.
  async function _fetchAdminMeta(path) {
    try {
      const resp = await fetch(`api/datasets.php?action=get&id=${encodeURIComponent(path)}`, { credentials: 'same-origin' });
      if (!resp.ok) return null;
      const meta = await resp.json();
      return meta && meta.type === TYPE ? { ...meta, id: path, path } : null;
    } catch (_) {
      return null;
    }
  }

  // Published bytes live under DATA_WEB/; a staged import is read through the
  // admin blob proxy, whose `path` query parameter takes the file name.
  function _datasetBase(path) {
    return Utils.datasetBaseUrl(path);
  }

  function _fileUrl(base, file) {
    return base.endsWith('=') ? base + encodeURIComponent(file) : `${base}/${file}`;
  }

  // ── Dataset switching ──────────────────────────────────────────────────────
  /** Usage telemetry, as in viewer.js: one view per photograph per browser tab,
   *  never for an admin preview (editing a dataset must not inflate its count). */
  function _countView(meta) {
    if (_isAdmin || !meta || typeof meta.path !== 'string' || meta.path.startsWith('staging:')) return;
    try {
      const key = `lumen_view_${meta.path}`;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
      if (navigator.sendBeacon) navigator.sendBeacon(`api/telemetry.php?action=view&id=${encodeURIComponent(meta.path)}`);
    } catch (_) { /* private mode / no beacon: not counted */ }
  }

  /** @returns {Promise<void>} resolves when the native photograph is on screen (never rejects) */
  function _openDataset(meta, opts = {}) {
    _meta = meta;
    _id = meta.id;
    _basePath = _datasetBase(meta.path);
    if (!_isAdmin && _panelIndex === null) _syncUrl(opts.history);
    _countView(meta);
    _renderHeader();
    _renderInfo();
    _renderGallery();
    _renderRelated();
    _initExportManager();

    Viewer2D.setOrientation(meta.orientation2d || null);
    const image = meta.image || {};
    const loaded = Viewer2D.load({
      previewUrl: _fileUrl(_basePath, image.preview || 'preview.webp'),
      nativeUrl: _fileUrl(_basePath, image.native || 'image.webp'),
      width: image.width || meta.dimensions?.x || 1,
      height: image.height || meta.dimensions?.y || 1,
      pixelSizeUm: _pixelSize(meta),
      deferNative: Boolean(opts.deferNative)
    }).catch(() => {});

    _restoreMeasurements();
    _markActiveCard();
    clearTimeout(_prefetchTimer);
    for (const cb of _datasetListeners) cb(meta);
    // The host keeps a title and an id per panel; a photograph switched from the
    // pane's own previous / next / browse controls must reach it.
    if (_panelIndex !== null && opts.history) _postToHost({ type: 'PANEL_DATASET', id: _id, name: meta.name || _id, datasetType: TYPE, calibrated: Boolean(_pixelSize(meta)) });
    return loaded;
  }

  // ── Split-view pane: this page inside another 2D page ─────────────────────
  // The parent shares its PHYSICAL view (µm per screen pixel + physical centre);
  // both photographs then show the same field at the same magnification
  // whatever their pixel sizes. Each side suppresses the echo of a view it was
  // given, so the two never chase each other.
  function _bindPanelSync() {
    window.addEventListener('message', (e) => {
      if (!Utils.isTrustedMessageOrigin(e) || e.source !== window.parent) return;
      const type = e.data?.type;
      if (type === 'WM_SET_PHYSICAL_VIEW') {
        _suppressSync = true;
        Viewer2D.setPhysicalView(e.data.view);
        _suppressSync = false;
      } else if (type === 'WM_OPEN_DATASET') {
        const ds = Catalog.getById(e.data.id);
        // `history` makes the page announce the switch (PANEL_DATASET), so a parent
        // that linked the two views can push its view again onto the new photograph.
        if (ds && ds.type === TYPE && ds.id !== _id) _openDataset(ds, { history: 'replace' });
      } else if (type === 'TOGGLE_SIDEBAR') {   // the Compare page's per-panel settings button
        _suppressSidebarSync = true;
        try { _setSidebarHidden(!e.data.value); }
        finally { _suppressSidebarSync = false; }
      } else if (type === 'SET_TOOL') {          // the Compare page's tool chips
        _applyHostTool(e.data.tool);
      } else if (type === 'PLUGIN_ACTIVATE') {   // a per-panel toggle drawn by the host
        _activateHostPlugin(e.data.id);
      } else if (type === 'PANEL_HELLO') {
        if (_meta) _postPanelReady();
      } else if (typeof type === 'string' && type.startsWith('REQUEST_')) {
        _answerHostRequest(e.data);
      }
    });
    // Only a gesture made inside this pane travels: a fit, a layout resize or a
    // view the parent itself pushed would otherwise cancel the other panes' zoom.
    // A pointer can move a thousand times a second; the siblings need the view once per frame.
    Viewer2D.onViewChange((view, reason) => {
      if (_suppressSync || reason !== 'user' || _viewPostRaf) return;
      _viewPostRaf = requestAnimationFrame(() => {
        _viewPostRaf = 0;
        const physical = Viewer2D.getPhysicalView();
        if (!physical) return;      // uncalibrated: there is no physical view to share
        window.parent.postMessage({ type: 'WM_PHYSICAL_VIEW', sourceIndex: _panelIndex, panelIndex: _panelIndex, id: _id, view: physical }, Utils.trustedTargetOrigin());
      });
    });
  }

  function _bindPaneNav() {
    $('p2d-pane-nav').hidden = false;
    $('pane-prev').addEventListener('click', () => _step(-1));
    $('pane-next').addEventListener('click', () => _step(1));
    $('pane-browse').addEventListener('click', () => _setBrowserOpen($('p2d-browser').hidden));
    $('pane-fit').addEventListener('click', () => Viewer2D.fit());
  }

  /** A floating panel over the photograph's stage (Utils.mountPluginPanel, as in the volume viewer). */
  function _addCanvasPanel(def = {}) {
    return Utils.mountPluginPanel($('p2d-canvas')?.parentElement, def);
  }

  /**
   * A plugin panel at the end of the sidebar (Utils.mountPluginSection: {id, title,
   * html, hidden, bind} in, {root, section, body, setTitle, setHtml, show, hide,
   * remove} out). The id is optional here and kept as the plugin gave it (sanitised),
   * without the volume viewer's prefix.
   */
  function _addSidebarSection(def = {}) {
    return Utils.mountPluginSection($('viewer-sidebar'), def,
      { idPrefix: '', requireId: false, bodyClass: 'p2d-plugin-body' });
  }

  function _syncUrl(mode) {
    if (!mode) return;
    const url = `2d.html?id=${encodeURIComponent(_id)}`;
    if (mode === 'push') history.pushState({ id: _id }, '', url);
    else history.replaceState({ id: _id }, '', url);
  }

  // The store is the source of truth; the measure plugin re-reads it through
  // setState so its list and the canvas show the same items.
  function _restoreMeasurements() {
    const items = MeasurementStore.list(_id, 'viewer');
    Viewer2D.setMeasurements(items);
    if (typeof PluginRegistry !== 'undefined') {
      PluginRegistry.setWorkspaceState({ 'measure-distance': { measurements: items } });
    }
  }

  // Once this photograph is fully on screen and the page is idle, warm the cache
  // for the two next ones. A pane inside Compare or a split view never does: it
  // would multiply the downloads by the number of panes.
  function _scheduleNeighbourPrefetch() {
    if (_panelIndex !== null || _isAdmin) return;
    clearTimeout(_prefetchTimer);
    _prefetchTimer = setTimeout(() => {
      for (const ds of [_neighbour(-1), _neighbour(1)]) {
        if (!ds || ds.id === _id) continue;
        const image = ds.image || {};
        Viewer2D.prefetch(`DATA_WEB/${ds.path}/${image.preview || 'preview.webp'}`);
        Viewer2D.prefetch(`DATA_WEB/${ds.path}/${image.native || 'image.webp'}`);
      }
    }, 400);
  }

  function _neighbour(delta) {
    const list = _visibleCollection();
    if (!list.length) return null;
    const idx = list.findIndex(d => d.id === _id);
    // Outside the filtered list: step in at its first item, or its last one going back.
    if (idx < 0) return delta > 0 ? list[0] : list[list.length - 1];
    return list[(idx + delta + list.length) % list.length];
  }

  function _step(delta) {
    const next = _neighbour(delta);
    if (next && next.id !== _id) _openDataset(next, { history: 'push', deferNative: true });
  }

  function _initExportManager() {
    if (typeof ExportManager === 'undefined') return;
    ExportManager.init({
      dataset: _meta,
      scope: 'viewer',
      getCanvas: () => Viewer2D.getCanvas(),
      getCanvasBlob: (opts) => Viewer2D.toBlob(opts),
      getMeasurements: () => MeasurementStore.list(_id, 'viewer'),
      getWorkspaceState: _getWorkspaceState,
      applyWorkspaceState: _applyWorkspaceState
    });
  }

  // ── Header & sidebar ───────────────────────────────────────────────────────
  function _renderHeader() {
    const brand = InstanceConfig.get('brand.name', 'Lumen3D');
    document.title = `${_meta.name || _id} — ${brand}`;
    $('dataset-title').textContent = _meta.name || _id;
    $('dataset-subtitle').textContent = [
      Utils.formatStage(_meta.stage), _meta.line, _meta.staining,
      _meta.acquisition?.dissectionDate ? Utils.formatDate(_meta.acquisition.dissectionDate) : null
    ].filter(Boolean).join(' · ');
  }

  function _renderInfo() {
    const box = $('p2d-info');
    box.replaceChildren();
    for (const [label, value] of _infoRows()) {
      if (value == null || value === '') continue;
      box.append(Utils.el('dt', {}, label), Utils.el('dd', {}, String(value)));
    }
  }

  function _infoRows() {
    const acq = _meta.acquisition || {};
    const px = _pixelSize(_meta);
    const field = _meta.physicalSizeUm;
    const zoom = acq.zoom ?? acq.zoomNominal;
    return [
      [t('2d.stage'), Utils.formatStage(_meta.stage)],
      [t('2d.line'), _meta.line],
      [t('2d.staining'), _meta.staining],
      [t('2d.dissection'), acq.dissectionDate ? Utils.formatDate(acq.dissectionDate) : null],
      [t('2d.zoom'), Number.isFinite(zoom) ? `×${zoom.toFixed(2)}` : null],
      [t('2d.pixelSize'), px ? `${px.toFixed(3)} µm/px` : t('2d.uncalibrated')],
      [t('2d.imageSize'), `${_meta.image?.width ?? _meta.dimensions?.x} × ${_meta.image?.height ?? _meta.dimensions?.y} px`],
      [t('2d.field'), Number(field?.x) > 0 && Number(field?.y) > 0 ? `${(Number(field.x) / 1000).toFixed(2)} × ${(Number(field.y) / 1000).toFixed(2)} mm` : null],
      [t('2d.microscope'), acq.microscope],
      [t('2d.camera'), acq.camera],
      [t('2d.exposure'), Number.isFinite(acq.exposureMs) ? `${acq.exposureMs.toFixed(1)} ms` : null],
      [t('2d.gain'), Number.isFinite(acq.gain) ? acq.gain.toFixed(1) : null],
      [t('2d.source'), acq.sourceFile]
    ];
  }

  function _renderGallery() {
    if (typeof DatasetGallery === 'undefined') return;
    DatasetGallery.init({
      basePath: _basePath,
      items: _meta.gallery
    });
  }

  function _renderRelated() {
    const panel = $('related-panel');
    const list = $('related-datasets');
    const related = Catalog.getRelated(_id).filter(d => d.type !== TYPE);
    panel.hidden = related.length === 0;
    list.replaceChildren(...related.map(ds => Utils.el('a', { class: 'related-link', href: Utils.datasetUrl(ds) },
      Utils.el('div', { class: 'related-link-title' }, ds.name || ds.id),
      Utils.el('div', { class: 'related-link-meta' }, `${Utils.datasetTypeLabel(ds.type)} · ${Utils.formatStage(ds.stage)}`)
    )));
  }

  function _onLanguageChange() {
    if (_meta) { _renderHeader(); _renderInfo(); _renderRelated(); }
    const pill = $('p2d-load-state');
    if (pill && !pill.hidden && _lastLoadState) {
      if (_lastLoadState === 'native') pill.textContent = t('2d.nativeReady');
      else if (_lastLoadState === 'nativeError') {
        const text = t('2d.nativeError');
        pill.textContent = text === '2d.nativeError' ? t('2d.loadError') : text;
      } else pill.textContent = t({ loading: '2d.loadingPreview', preview: '2d.loadingNative', error: '2d.loadError' }[_lastLoadState]);
    }
    if (_browserBuilt) _renderBrowserFilters();
    _postPanelReady();
  }

  function _renderLoadState(state) {
    _lastLoadState = state;
    const pill = $('p2d-load-state');
    clearTimeout(_stateTimer);
    pill.hidden = false;
    pill.classList.toggle('is-error', state === 'error');
    if (state === 'native') {
      pill.textContent = t('2d.nativeReady');
      _stateTimer = setTimeout(() => { pill.hidden = true; }, LOAD_STATE_LINGER_MS);
      _scheduleNeighbourPrefetch();
      return;
    }
    if (state === 'nativeError') {
      // The preview is up; only the full-resolution image failed.
      pill.classList.add('is-error');
      const text = t('2d.nativeError');
      pill.textContent = text === '2d.nativeError' ? t('2d.loadError') : text;
      return;
    }
    pill.textContent = t({ loading: '2d.loadingPreview', preview: '2d.loadingNative', error: '2d.loadError' }[state]);
  }

  // Zoom as a percentage of native (one image pixel per device pixel) and the
  // physical size of one screen pixel at that zoom.
  function _renderZoom(view) {
    const px = _pixelSize(_meta);
    const pct = Math.round(view.scale * (window.devicePixelRatio || 1) * 100);
    const perScreenPx = px ? ` · ${(px / view.scale).toFixed(2)} µm/px` : '';
    const text = `${pct} %${perScreenPx}`;
    if (text === _lastZoomText) return;
    _lastZoomText = text;
    $('p2d-zoom').textContent = text;
  }

  // ── Contact-sheet browser ──────────────────────────────────────────────────
  function _sortedCollection() {
    return Catalog.getAll()
      .filter(d => d.type === TYPE)
      .sort((a, b) => (a.stageNumeric || 0) - (b.stageNumeric || 0)
        || String(a.acquisition?.dissectionDate || '').localeCompare(String(b.acquisition?.dissectionDate || ''))
        || String(a.name).localeCompare(String(b.name)));
  }

  function _visibleCollection() {
    const q = _filters.search.trim().toLowerCase();
    return _collection.filter(d =>
      (_filters.stage === 'all' || d.stage === _filters.stage) &&
      (_filters.line === 'all' || d.line === _filters.line) &&
      (!q || [d.name, d.stage, d.line, d.staining, d.description, d.acquisition?.dissectionDate]
        .some(v => String(v || '').toLowerCase().includes(q)))
    );
  }

  function _renderBrowserFilters() {
    _renderChips($('p2d-filter-stage'), 'stage', [...new Set(_collection.map(d => d.stage).filter(Boolean))]
      .sort((a, b) => _stageOf(a) - _stageOf(b)), Utils.formatStage);
    _renderChips($('p2d-filter-line'), 'line', [...new Set(_collection.map(d => d.line).filter(Boolean))].sort(), s => s);
    _renderBrowserGrid();
  }

  function _stageOf(stage) {
    return _collection.find(d => d.stage === stage)?.stageNumeric || 0;
  }

  function _renderChips(container, key, values, format) {
    const chip = (value, label) => Utils.el('button', {
      type: 'button', class: `p2d-chip${_filters[key] === value ? ' is-active' : ''}`,
      'data-filter': key, 'data-value': value
    }, label);
    container.replaceChildren(chip('all', t('2d.all')), ...values.map(v => chip(v, format(v))));
    container.parentElement.hidden = values.length < 2;
  }

  function _renderBrowserGrid() {
    const grid = $('p2d-grid');
    const visible = _visibleCollection();
    $('p2d-count').textContent = t('2d.count', { count: visible.length });
    grid.replaceChildren(...visible.map(_browserCard));
    if (!visible.length) grid.append(Utils.el('div', { class: 'p2d-empty' }, t('2d.noPhotos')));
    _markActiveCard();
  }

  function _browserCard(ds) {
    const image = ds.image || {};
    const zoom = ds.acquisition?.zoom ?? ds.acquisition?.zoomNominal;
    const meta = [
      ds.acquisition?.dissectionDate ? Utils.formatDate(ds.acquisition.dissectionDate) : null,
      Number.isFinite(zoom) ? `×${zoom.toFixed(1)}` : null,
      ds.line
    ].filter(Boolean).join(' · ');
    return Utils.el('button', { type: 'button', class: 'p2d-card', 'data-id': ds.id, title: ds.name },
      Utils.el('img', { src: `DATA_WEB/${ds.path}/${image.preview || 'preview.webp'}`, alt: ds.name, decoding: 'async', loading: 'lazy' }),
      Utils.el('div', { class: 'p2d-card-body' },
        Utils.el('span', { class: `badge ${Utils.datasetTypeBadgeClass(TYPE)}` }, Utils.formatStage(ds.stage)),
        Utils.el('div', { class: 'p2d-card-name' }, ds.name),
        Utils.el('div', { class: 'p2d-card-meta' }, meta)
      ));
  }

  function _markActiveCard() {
    document.querySelectorAll('.p2d-card').forEach(card => {
      const active = card.dataset.id === _id;
      card.classList.toggle('is-active', active);
      if (active && !$('p2d-browser').hidden) card.scrollIntoView({ block: 'nearest' });
    });
  }

  function _setBrowserOpen(open) {
    $('p2d-browser').hidden = !open;
    $('btn-browse').classList.toggle('btn-solid', open);
    $('btn-browse').classList.toggle('btn-ghost', !open);
    if (open && !_browserBuilt) { _browserBuilt = true; _renderBrowserFilters(); }
    if (open) { _markActiveCard(); $('p2d-search').focus(); }
  }

  // ── Controls ───────────────────────────────────────────────────────────────
  function _bindControls() {
    $('btn-fit').addEventListener('click', () => Viewer2D.fit());
    $('btn-native').addEventListener('click', () => Viewer2D.zoomNative());
    $('btn-isolate').addEventListener('click', () => _setIsolate(!Viewer2D.isIsolateStain()));
    $('btn-browse').addEventListener('click', () => _setBrowserOpen($('p2d-browser').hidden));
    $('btn-browse-close').addEventListener('click', () => _setBrowserOpen(false));
    $('btn-prev').addEventListener('click', () => _step(-1));
    $('btn-next').addEventListener('click', () => _step(1));
    $('btn-collapse-sidebar').addEventListener('click', () => _setSidebarHidden(true));
    $('btn-studio').addEventListener('click', _openStudio);
    $('measure-text-size').addEventListener('input', (e) => Viewer2D.setMeasurementTextSize(Number(e.target.value)));
    $('toggle-measure-labels').addEventListener('change', (e) => Viewer2D.setShowMeasurementLabels(e.target.checked));
    $('btn-hamburger').addEventListener('click', () => _setSidebarHidden(false));

    $('p2d-search').addEventListener('input', (e) => { _filters.search = e.target.value; if (_browserBuilt) _renderBrowserGrid(); });
    $('p2d-browser').addEventListener('click', _onBrowserClick);
    document.addEventListener('keydown', _onKey);
    window.addEventListener('popstate', _onPopState);
  }

  function _onBrowserClick(e) {
    const chip = e.target.closest('[data-filter]');
    if (chip) {
      _filters[chip.dataset.filter] = chip.dataset.value;
      _renderBrowserFilters();
      return;
    }
    const card = e.target.closest('.p2d-card');
    if (!card) return;
    const ds = Catalog.getById(card.dataset.id);
    if (ds && ds.id !== _id) _openDataset(ds, { history: 'push' });
    _setBrowserOpen(false);
  }

  function _onKey(e) {
    // Ctrl+F, Alt+Left, Cmd+B and the like belong to the browser.
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (typeof StudioEditor !== 'undefined' && StudioEditor.isOpen?.()) return;
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) {
      if (e.key === 'Escape') { e.target.blur(); _setBrowserOpen(false); }
      return;
    }
    const action = {
      ArrowLeft: () => _step(-1),
      ArrowRight: () => _step(1),
      Escape: () => _setBrowserOpen(false),
      b: () => _setBrowserOpen($('p2d-browser').hidden),
      f: () => Viewer2D.fit()
    }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!action) return;
    e.preventDefault();   // the search box takes focus on open; the key must not land in it
    action();
  }

  function _onPopState() {
    const id = new URLSearchParams(window.location.search).get('id');
    const ds = id ? Catalog.getById(id) : null;
    if (ds && ds.type === TYPE && ds.id !== _id) _openDataset(ds);
  }

  // The Studio annotates the photograph at native resolution; what it gets is
  // exactly what is on screen (plain or stain-isolated), calibrated in µm/px.
  function _openStudio() {
    if (typeof StudioEditor === 'undefined') return;
    const sr = _studioSliceResult();
    if (sr) StudioEditor.open(sr);
  }

  function _setIsolate(on) {
    Viewer2D.setIsolateStain(on);
    $('btn-isolate').classList.toggle('btn-solid', on);
    $('btn-isolate').classList.toggle('btn-ghost', !on);
  }

  function _setSidebarHidden(hidden) {
    $('viewer-sidebar').classList.toggle('sidebar-hidden', hidden);
    // A pane is folded from the first paint by `panel-boot` (theme-boot.js), whose rule
    // outranks the bare sidebar: once this class carries the fold, the boot one must go
    // or the sidebar can never open again.
    document.documentElement.classList.remove('panel-boot');
    $('btn-hamburger').hidden = !hidden;
    // The host keeps a highlighted settings button per panel: a close made from
    // inside the pane (its own collapse button) has to reach it. One the host
    // asked for (TOGGLE_SIDEBAR), or the boot-time collapse, is not news to it.
    if (hidden && _panelIndex !== null && _meta && !_suppressSidebarSync) _postToHost({ type: 'SIDEBAR_CLOSED' });
  }

  // ── Workspace state ────────────────────────────────────────────────────────
  function _getWorkspaceState() {
    return {
      ui: { sidebarHidden: $('viewer-sidebar').classList.contains('sidebar-hidden') },
      viewer: {
        view: Viewer2D.getView(),
        viewport: Viewer2D.getViewport(),
        fitted: Viewer2D.isFitted(),
        isolate: Viewer2D.isIsolateStain(),
        measureTextSize: Viewer2D.getMeasurementTextSize(),
        showLabels: $('toggle-measure-labels').checked,
        plugins: typeof PluginRegistry !== 'undefined' ? PluginRegistry.getWorkspaceState() : {}
      }
    };
  }

  function _applyWorkspaceState(state) {
    const v = state?.viewer || {};
    if (v.fitted === true) Viewer2D.fit('set');
    else if (v.view) {
      let view = v.view;
      const vp = v.viewport, cur = Viewer2D.getViewport();
      // Offsets are pixels of the saved viewport: keep the same image point at its centre.
      if (vp && Number.isFinite(vp.width) && Number.isFinite(vp.height) && vp.width > 0 && vp.height > 0 && cur.width && cur.height) {
        view = { ...view, tx: (Number(view.tx) || 0) + (cur.width - vp.width) / 2, ty: (Number(view.ty) || 0) + (cur.height - vp.height) / 2 };
      }
      Viewer2D.setView(view);
    }
    if (typeof v.isolate === 'boolean') _setIsolate(v.isolate);
    if (Number.isFinite(v.measureTextSize)) {
      $('measure-text-size').value = v.measureTextSize;
      Viewer2D.setMeasurementTextSize(v.measureTextSize);
    }
    if (typeof v.showLabels === 'boolean') {
      $('toggle-measure-labels').checked = v.showLabels;
      Viewer2D.setShowMeasurementLabels(v.showLabels);
    }
    if (v.plugins && typeof PluginRegistry !== 'undefined') PluginRegistry.setWorkspaceState(v.plugins);
    if (typeof state?.ui?.sidebarHidden === 'boolean') _setSidebarHidden(state.ui.sidebarHidden);
  }

  // ── Hosted panel (Compare page, split view) ────────────────────────────────
  // The host cannot see this page's toolbar (the header is hidden): it is told
  // what the toolbar offers (PANEL_READY), drives the toggles (PLUGIN_ACTIVATE)
  // and the tool (SET_TOOL), and hears every state change back (PLUGIN_STATE,
  // TOOL_CHANGED, PANEL_DATASET). Same wire as the volume viewer's.
  function _postToHost(msg, transfer) {
    if (_panelIndex === null) return;
    const message = { ...msg, sourceIndex: _panelIndex };
    if (Array.isArray(transfer) && transfer.length) window.parent.postMessage(message, Utils.trustedTargetOrigin(), transfer);
    else window.parent.postMessage(message, Utils.trustedTargetOrigin());
  }

  // The host never calls into this document: it asks (REQUEST_*, with a requestId)
  // and the page answers with the same requestId — pictures as transferred
  // ImageBitmaps, data as plain values (ok: false and an error when it cannot).
  function _answerHostRequest(data) {
    const requestId = typeof data?.requestId === 'string' ? data.requestId : null;
    if (!requestId) return;
    const failure = (err) => String(err?.message || err || 'unavailable');
    const plain = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
    if (data.type === 'REQUEST_CAPTURE') {
      // Snapshot in this task, like the volume page (whose WebGL buffer is not kept).
      let pending = null;
      try {
        const canvas = _meta && typeof Viewer2D !== 'undefined' ? Viewer2D.getCanvas() : null;
        if (canvas && canvas.width && canvas.height && typeof createImageBitmap === 'function') pending = createImageBitmap(canvas);
      } catch (err) {
        _postToHost({ type: 'CAPTURE', requestId, ok: false, error: failure(err) });
        return;
      }
      if (!pending) {
        _postToHost({ type: 'CAPTURE', requestId, ok: false, error: 'nothing to capture' });
        return;
      }
      pending.then(
        (bitmap) => _postToHost({ type: 'CAPTURE', requestId, ok: true, bitmap, width: bitmap.width, height: bitmap.height }, [bitmap]),
        (err) => _postToHost({ type: 'CAPTURE', requestId, ok: false, error: failure(err) })
      );
    } else if (data.type === 'REQUEST_STUDIO_SLICE') {
      let sr = null;
      try { sr = _studioSliceResult(); } catch (err) { sr = null; }
      if (!sr?.canvas || typeof createImageBitmap !== 'function') {
        _postToHost({ type: 'STUDIO_SLICE', requestId, ok: false, error: 'no photograph to hand over' });
        return;
      }
      const { canvas, ...rest } = sr;
      createImageBitmap(canvas).then(
        (bitmap) => {
          const result = { ...plain(rest), bitmap, raw: null, histograms: null };
          _postToHost({ type: 'STUDIO_SLICE', requestId, ok: true, result }, [bitmap]);
        },
        (err) => _postToHost({ type: 'STUDIO_SLICE', requestId, ok: false, error: failure(err) })
      );
    } else if (data.type === 'REQUEST_WORKSPACE_STATE') {
      try {
        _postToHost({ type: 'WORKSPACE_STATE', requestId, ok: true, state: _meta ? plain(_getWorkspaceState()) : null });
      } catch (err) {
        _postToHost({ type: 'WORKSPACE_STATE', requestId, ok: false, error: failure(err) });
      }
    } else if (data.type === 'REQUEST_CHANNEL_STATE') {
      // A photograph has no channels to decompose.
      _postToHost({ type: 'CHANNEL_STATE', requestId, ok: true, channels: [] });
    }
  }

  /**
   * The admin's "set the preview" button (REQUEST_SCREENSHOT): the view on screen,
   * letterboxed into a 512 px square, as the volume viewer answers it. Any host of
   * the page may ask, a Compare panel or the admin preview (which has no panel index).
   * Errors travel as codes; `requestId` is echoed.
   */
  function _answerScreenshot(data) {
    const requestId = typeof data?.requestId === 'string' ? data.requestId : null;
    const reply = (msg) => window.parent.postMessage({ type: 'SCREENSHOT_RESPONSE', sourceIndex: _panelIndex, requestId, ...msg }, Utils.trustedTargetOrigin());
    const canvas = _meta && typeof Viewer2D !== 'undefined' ? Viewer2D.getCanvas() : null;
    if (!canvas) { reply({ success: false, error: 'not_ready' }); return; }
    if (!canvas.width || !canvas.height) { reply({ success: false, error: 'no_canvas' }); return; }
    try {
      const size = 512;
      const thumb = document.createElement('canvas');
      thumb.width = size;
      thumb.height = size;
      const g = thumb.getContext('2d');
      g.fillStyle = '#080a12';
      g.fillRect(0, 0, size, size);
      const scale = Math.min(size / canvas.width, size / canvas.height);
      const w = canvas.width * scale;
      const h = canvas.height * scale;
      g.drawImage(canvas, (size - w) / 2, (size - h) / 2, w, h);
      reply({ success: true, dataUrl: thumb.toDataURL('image/webp', 0.9) });
    } catch (err) {
      console.error('[App2D] Thumbnail capture failed:', err);
      reply({ success: false, error: 'capture_failed' });
    }
  }

  function _postPanelReady() {
    if (_panelIndex === null || !_meta) return;
    const toolbar = (typeof PluginRegistry !== 'undefined' && PluginRegistry.describeToolbar)
      ? PluginRegistry.describeToolbar()
      : { tools: [], toggles: [] };
    _postToHost({
      type: 'PANEL_READY',
      id: _id,
      name: _meta.name || _id,
      datasetType: TYPE,
      toolbar,
      features: { volume: false, timeline: false, channels: 0, tracking: false, photo: true, calibrated: Boolean(_pixelSize(_meta)) },
      quality: 'native',
      tool: typeof ToolManager !== 'undefined' ? ToolManager.current() : 'navigate'
    });
  }

  function _bindHost() {
    if (_panelIndex === null) return;
    if (typeof PluginRegistry !== 'undefined' && PluginRegistry.onToolbarState) {
      PluginRegistry.onToolbarState(({ id, active, icon }) => _postToHost({ type: 'PLUGIN_STATE', id, active, icon }));
    }
    _postPanelReady();
  }

  /** The host's tool for every panel; one this page does not offer falls back to navigate. */
  function _applyHostTool(tool) {
    if (typeof ToolManager === 'undefined') return;
    const wanted = String(tool || 'navigate');
    const sel = window.CSS && CSS.escape ? CSS.escape(wanted) : wanted;
    const available = wanted === 'navigate' || Boolean(document.querySelector(`[data-tool="${sel}"]`));
    _suppressToolSync = true;
    try { ToolManager.activate(available ? wanted : 'navigate'); }
    finally { _suppressToolSync = false; }
  }

  function _activateHostPlugin(id) {
    if (typeof PluginRegistry === 'undefined' || !id) return;
    const entry = PluginRegistry.getModule(id);
    if (!entry) return;
    const result = PluginRegistry.activate(id);
    if (entry.meta?.subtype === 'toggle' && result) {
      PluginRegistry.syncToolbarButton(id, { active: !!result.active, icon: result.icon });
    }
  }

  /** The photograph as the Studio takes it: native pixels, calibrated in µm/px. */
  function _studioSliceResult() {
    if (!_meta) return null;
    const canvas = Viewer2D.getNativeCanvas();
    if (!canvas) return null;
    // No calibration in the metadata means none here either: the Studio is told
    // so (pixelSizeUm null, calibrated false) instead of being handed 1 um/px.
    const px = _pixelSize(_meta);
    const py = Number(_meta.pixelSizeUm?.y) > 0 ? Number(_meta.pixelSizeUm.y) : px;
    return {
      canvas, width: canvas.width, height: canvas.height,
      // Before the native image has decoded, the capture is the 640 px preview
      // upscaled — say so rather than pass it off as the photograph's own pixels.
      source: '2d', quality: Viewer2D.hasNative?.() ? 'native' : 'preview', timepoint: 0,
      pixelSizeUm: px ? { x: px, y: py } : null,
      calibrated: Boolean(px),
      dataset: _meta, channelState: []
    };
  }

  /** Public entry: buffered until the photograph is mounted (a host restores early). */
  function applyWorkspaceState(state) {
    if (!_meta) { _pendingWorkspaceState = state || null; return; }
    _applyWorkspaceState(state || {});
  }

  // ── Chrome ─────────────────────────────────────────────────────────────────
  function _updateThemeIcon() {
    const btn = $('theme-toggle');
    if (!btn) return;
    btn.innerHTML = `<i data-lucide="${Theme.isDark() ? 'moon' : 'sun'}" style="width:20px;height:20px"></i>`;
    if (typeof Utils !== 'undefined' && Utils.renderIcons) Utils.renderIcons([btn]);
  }

  function _showError(message) {
    _postToHost({ type: 'PANEL_ERROR', message: String(message || '') });
    const loader = $('viewer-loader');
    if (!loader) return;
    loader.classList.remove('hidden');
    loader.replaceChildren(
      Utils.el('i', { 'data-lucide': 'alert-triangle', style: 'width:48px;height:48px;color:var(--color-error)' }),
      Utils.el('h3', {}, t('2d.errorTitle')),
      Utils.el('p', { class: 'text-muted' }, message),
      Utils.el('a', { href: 'explorer.html', class: 'btn btn-primary' }, t('nav.back'))
    );
    if (typeof Utils !== 'undefined' && Utils.renderIcons) Utils.renderIcons([loader]);
  }

  return {
    init,
    getDatasetMeta: () => (_meta ? JSON.parse(JSON.stringify(_meta)) : null),
    getWorkspaceState: () => (_meta ? _getWorkspaceState() : null),
    applyWorkspaceState,
    getStudioSliceResult: _studioSliceResult,
    getCaptureCanvas: () => (_meta && typeof Viewer2D !== 'undefined' ? Viewer2D.getCanvas() : null),
    _answerScreenshot,
    _isReady: () => Boolean(_meta)
  };
})();

// A host restores a workspace as soon as the frame has loaded (before init() is
// through its awaits), like the volume viewer: catch it here, App2D buffers it.
if (typeof window.addEventListener === 'function') window.addEventListener('message', (e) => {
  if (!Utils.isTrustedMessageOrigin(e) || e.source !== window.parent) return;
  const data = e.data;
  if (!data || data.type !== 'APPLY_WORKSPACE_STATE' || !data.state) return;
  App2D.applyWorkspaceState(data.state);
});

// The thumbnail request of the admin preview is answered from boot on (`not_ready`
// until the photograph is up), so its button never waits on a page that cannot answer.
if (typeof window.addEventListener === 'function') window.addEventListener('message', (e) => {
  if (!Utils.isTrustedMessageOrigin(e) || e.source !== window.parent || window.parent === window) return;
  if (e.data?.type === 'REQUEST_SCREENSHOT') App2D._answerScreenshot(e.data);
});

document.addEventListener('DOMContentLoaded', App2D.init);

// Reachable from a hosting page (Compare, split view) through iframe.contentWindow, like ViewerApp.
window.App2D = App2D;
