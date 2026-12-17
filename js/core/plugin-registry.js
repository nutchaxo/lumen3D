/* ============================================================
   IRIBHM Microscopy Platform — Plugin Registry  (v2)
   ============================================================
   Central registry for viewer modules.

   Module Structure:
     js/modules/<placement>/<module-id>/
       ├── plugin.json   — metadata (id, name, version, creator, placement, group, icon, …)
       └── index.js       — implementation (calls PluginRegistry.implement)

   Placements:
     'tools'    → toolbar buttons (tools, export, visuals, layouts, help)
     'channels' → per-channel sidebar controls (histogram, gaussian filter, …)
     'shaders'  → render mode entries (populate render-mode selector)
     'studio'   → modes of the Studio editor (e.g. an Advanced view); in-page trust
                  only, no toolbar button, mounted by the Studio through ctx.studio

   Loading Flow:
     1. viewer.js calls PluginRegistry.loadModules(basePath, listOfPaths)
     2. For each path, the registry fetches plugin.json → validates → injects <script> for index.js
     3. index.js calls PluginRegistry.implement(id, { init, activate, … })
        Optional hooks a module may also declare:
          getState()/setState(s) — workspace serialization
          reset()                — return to the freshly-opened-dataset state
                                   (PluginRegistry.resetAll, viewer "Reset workspace")
     4. viewer.js calls PluginRegistry.prepareAll(ctx) once the renderer exists but
        BEFORE the volume streams, for modules that set the scene's initial state
     5. viewer.js calls PluginRegistry.initAll(ctx) after the volume has loaded
     6. A placement named in loadModules `deferPlacements` ('studio') is not touched at
        boot: hasDeferred(placement) says plugins wait, loadLazy(placement, ctx) loads,
        verifies and initialises them on first use (the Studio opening).

   ============================================================ */

const PluginRegistry = (() => {
  // id → { meta, impl, instance, state }
  const _modules = new Map();
  // hookName → Set<callback>
  const _hooks = new Map();
  // ViewerContext provided by viewer.js
  let _ctx = null;
  // Trust epoch (from /api/plugins) — bumped server-side on approve/revoke. The
  // runtime-revocation watcher compares it to detect a live revocation.
  let _trustEpoch = null;
  let _trustWatchTimer = null;

  // ─── Discovery ────────────────────────────────────────────

  // Crash-proof floor (rule 1.1): if both the live endpoint and the generated
  // manifest are unavailable, the viewer still boots with the core plugin set.
  // This is the ONLY place the built-in list is enumerated; it is intentionally
  // a safety net, not the source of truth — real discovery is folder-driven.
  const _DEFAULT_MODULE_PATHS = [
    'tools/toggle-grid', 'tools/toggle-axes', 'tools/orientation-axes', 'tools/toggle-volume',
    'tools/screenshot', 'tools/presentation-mode', 'tools/download-center', 'tools/decompose-channels',
    'tools/zstack-browser', 'tools/slice-inspector',
    'tools/measure-distance', 'tools/chunk-debug',
    'shaders/fluorescence', 'shaders/natural-fluorescence', 'shaders/structure-dvr',
    'channels/histogram', 'channels/gaussian-filter'
  ];

  // Rich plugin metadata captured during discover() when a source provides it
  // inline. The live /api/plugins endpoint returns each plugin's full plugin.json
  // (plus an `i18n` map of its translation dictionaries); the static manifest
  // returns only {path,placement,id} triples and the embedded default only bare
  // paths. Keyed by module path ('<placement>/<id>'). loadModules() consults this
  // to skip the redundant per-plugin plugin.json fetch (and, when `i18n` is
  // present, the per-locale lang fetches). Empty ⇒ loadModules fetches plugin.json
  // as before, so static/PHP hosts are unaffected (no v0.12.45-class regression).
  const _discoveredMeta = new Map();

  // Trust vouches, kept SEPARATE from the metadata above and populated ONLY from an
  // authoritative discovery endpoint (/api/plugins, api/plugins.php) — never from a
  // static manifest and never from a plugin's own plugin.json.
  //
  // This separation is the security boundary. The vouch (tier/hash/mode/caps) is the
  // server's verdict on whether a plugin may run in-page; a plugin.json is a file the
  // plugin AUTHOR controls. Merging the two let a plugin approved as "sandboxed" grant
  // itself `dev` tier: by omitting name/subtype/i18n it failed _isRichMeta(), which
  // pushed loadModules() into fetching its own plugin.json — whose `trust` field was
  // then read as if the server had said it. A vouch absent from this map means "no
  // trust authority on this host", which PluginTrust already handles correctly (only
  // release-manifest-verified `bundled` plugins may run).
  const _discoveredVouch = new Map();

  // Quarantine ledger: every plugin rejected before/at load or failing init lands
  // here with an actionable reason, instead of silently vanishing from the UI.
  // Surfaced to the admin panel (and the console) via getQuarantined().
  // Keyed by module path ('<placement>/<id>') — reset on each discover().
  const _quarantined = new Map();

  // Plugins of a placement the page loads on first use (loadModules `deferPlacements`):
  // placement → { basePath, paths: string[], opts, promise }. Nothing of theirs — not a
  // plugin.json, not a script — is requested until loadLazy(placement) runs, so a page
  // that never needs them (the Studio never opened) pays no request for them at all.
  const _deferred = new Map();

  function _quarantine(modPath, reason, detail) {
    _quarantined.set(modPath, { path: modPath, reason, detail, at: Date.now() });
    console.warn(`[PluginRegistry] Quarantined "${modPath}" (${reason}): ${detail}`);
  }

  /** @returns {Array<{path, reason, detail, at}>} plugins rejected this session */
  function getQuarantined() {
    return Array.from(_quarantined.values());
  }

  // `dataTypes` in plugin.json is authoritative BOTH ways when present: the plugin
  // runs on the dataset types it names and on no other. Absent, the plugin predates
  // the field and was written against the volume viewer, so only a host that opts
  // those in (allowUndeclared) takes it. No dataset-type name is hardcoded here.
  function _acceptsDataType(meta, dataType, allowUndeclared) {
    if (!Array.isArray(meta.dataTypes)) return !!allowUndeclared;
    return meta.dataTypes.includes(dataType);
  }

  const _warnedDataTypes = new Set();

  /** A dataTypes entry that names no known type can never match a host, so the
   *  plugin would vanish from every page with nothing but a silent exclusion to
   *  show for it. Say so once per plugin+value, at load time. */
  function _warnUnknownDataTypes(meta, modPath) {
    if (!Array.isArray(meta.dataTypes)) return;
    if (typeof Utils === 'undefined' || !Utils.isDatasetType) return;
    meta.dataTypes.forEach(declared => {
      if (Utils.isDatasetType(declared)) return;
      const seen = `${modPath}|${declared}`;
      if (_warnedDataTypes.has(seen)) return;
      _warnedDataTypes.add(seen);
      console.warn(`[PluginRegistry] "${modPath}" declares dataTypes "${declared}", which is not a dataset type (${Utils.DATASET_TYPES.join(', ')}); it will never match a page.`);
    });
  }

  // ─── Hosting contexts ─────────────────────────────────────
  // A page hosts a plugin in one of two contexts, and `contexts` in plugin.json
  // says which the plugin was written for:
  //   'page'  — the standalone viewer / 2D page, with its own header and toolbar;
  //   'panel' — that same page embedded chrome-less by a host (a Compare panel,
  //             a split-view pane, the admin preview): no toolbar of its own, the
  //             host drives it by postMessage and shows the buttons it asks for.
  //   'compare' — the Compare page itself, which hosts no volume of its own: a
  //             plugin that declared it gets a host context (panels to ask, a
  //             toolbar button and a drawer to fill) and aggregates the panels.
  // A plugin declaring nothing predates the field and is taken on a page only:
  // an embedded page never runs a plugin that did not say it copes with being
  // driven from outside (a nested split view, a fullscreen request, a modal in a
  // 300 px panel). The vocabulary is closed and is the one plugin.json uses.
  const CONTEXTS = ['page', 'panel', 'compare'];

  function _acceptsContext(meta, context) {
    if (!context) return true;
    const declared = Array.isArray(meta.contexts) ? meta.contexts : null;
    if (context === 'page') return !declared || declared.includes('page');
    return Boolean(declared && declared.includes(context));
  }

  function _warnUnknownContexts(meta, modPath) {
    if (!Array.isArray(meta.contexts)) return;
    meta.contexts.forEach(declared => {
      if (!CONTEXTS.includes(declared)) {
        console.warn(`[PluginRegistry] "${modPath}" declares contexts "${declared}", which is not a hosting context (${CONTEXTS.join(', ')}); it will never match a page.`);
      }
    });
  }

  // A discovery entry is "rich" — a full plugin.json safe to use without a
  // separate fetch — only when it carries fields the {path,placement,id} manifest
  // triple never has. `name` is mandatory in every plugin.json; never trust the
  // triple as authoritative for toolbar fields (group/subtype/icon/order/i18n*).
  function _isRichMeta(p) {
    return !!p && typeof p === 'object'
      && (typeof p.name === 'string' || typeof p.subtype === 'string' || !!p.i18n);
  }

  /**
   * Fetch a plugin list from one source and normalize it to an array of paths.
   * Returns null on any failure (network, non-OK, non-JSON such as raw PHP
   * served statically, or wrong shape) so the caller can fall through. As a side
   * effect, captures any rich inline metadata into _discoveredMeta (see above).
   */
  async function _fetchPluginList(url, authoritative) {
    try {
      const resp = await fetch(url, { cache: 'no-store' });
      if (!resp.ok) return null;
      const data = await resp.json(); // throws on non-JSON body → caught below
      const plugins = Array.isArray(data) ? data : data?.plugins;
      if (!Array.isArray(plugins)) return null;
      // Capture the trust epoch so the runtime-revocation watcher can detect an
      // approve/revoke on the server and tear down a now-revoked sandboxed plugin.
      if (data && typeof data.trustEpoch === 'number') _trustEpoch = data.trustEpoch;
      // Capture rich inline meta as a side effect (no array allocation here).
      for (const p of plugins) {
        const mp = typeof p === 'string' ? p : p?.path;
        if (typeof mp !== 'string' || !mp.includes('/')) continue;
        if (_isRichMeta(p)) _discoveredMeta.set(mp, p);
        // The vouch is captured for EVERY entry, independently of _isRichMeta — a
        // plugin must not be able to opt out of the trust channel by shipping a
        // deliberately sparse plugin.json — and only from an authoritative source.
        if (authoritative && p && typeof p === 'object' && p.trust) _discoveredVouch.set(mp, p.trust);
      }
      const paths = plugins
        .map(p => (typeof p === 'string' ? p : p?.path))
        .filter(p => typeof p === 'string' && p.includes('/'));
      return paths.length ? paths : null;
    } catch (_) {
      return null;
    }
  }

  /**
   * Resolve the list of plugin module paths with a hybrid strategy so the
   * platform auto-detects folders dropped into js/modules/ without a hardcoded
   * manifest, while still booting on any host:
   *   1. live discovery endpoint  (dev_server.py /api/plugins, or PHP plugins.php)
   *   2. generated static manifest (js/modules/manifest.json — static/PHP hosts)
   *   3. embedded default list     (crash-proof floor)
   * @param {string} basePath  e.g. 'js/modules'
   * @returns {Promise<string[]>} module paths like ['tools/toggle-grid', …]
   */
  async function discover(basePath = 'js/modules') {
    _discoveredMeta.clear(); // drop any inline meta from a previous discover()
    _discoveredVouch.clear();
    _quarantined.clear();
    _deferred.clear();
    // `authoritative` marks the sources that speak for the SERVER's trust store. The
    // static manifest is a generated file sitting in the web root — it can carry the
    // plugin list, never the trust verdict.
    // The .php route comes FIRST: the Python dev server routes /api/plugins.php as
    // well as the extensionless form, so it is the one URL that resolves on BOTH
    // host types. Probing the extensionless one first cost every Apache/PHP
    // deployment a 404 in the operator's console on every page load, before falling
    // through to the route that was always going to answer. Same rationale (and same
    // ordering) as I18n.discoverLanguages().
    const candidates = [
      { url: 'api/plugins.php', authoritative: true },
      { url: 'api/plugins', authoritative: true },
      { url: `${basePath}/manifest.json`, authoritative: false },
    ];
    for (const { url, authoritative } of candidates) {
      const paths = await _fetchPluginList(url, authoritative);
      if (paths) {
        console.debug(`[PluginRegistry] Discovered ${paths.length} plugins via ${url}`);
        return paths;
      }
    }
    console.warn('[PluginRegistry] Discovery failed (endpoint + manifest unavailable) — using embedded default list.');
    return _DEFAULT_MODULE_PATHS.slice();
  }

  // ─── Module Loading ───────────────────────────────────────

  /**
   * Load modules from their directories.
   * @param {string} basePath  e.g. 'js/modules'
   * @param {string[]} modulePaths  e.g. ['tools/toggle-grid', 'shaders/fluorescence']
   */
  // version.json `files` map (release installs) — the content-addressed source of
  // truth for 'bundled' when no server vouches for a plugin. Null on dev/static.
  // 'no-cache': Compat.platformVersion() has just read the same file, so the
  // origin answers a revalidation (304) instead of sending the hash list again.
  async function _releaseManifest() {
    try {
      const resp = await fetch('version.json', { cache: 'no-cache' });
      if (!resp.ok) return null;
      const m = await resp.json();
      return (m && m.files && typeof m.files === 'object') ? m.files : null;
    } catch (_) { return null; }
  }

  async function loadModules(basePath, modulePaths, opts = {}) {
    // Resolved once for the whole batch: version.json (release installs) →
    // /api/health (dev server) → null (gate inert — see js/core/compat.js).
    const platformVer = (typeof Compat !== 'undefined' && Compat.platformVersion)
      ? await Compat.platformVersion()
      : null;
    const platformEd = (typeof Compat !== 'undefined' && Compat.platformEdition)
      ? await Compat.platformEdition()
      : null;
    // Only a plugin WITHOUT a server vouch (a static host) is checked against the
    // release manifest; on a Python/PHP host every plugin is vouched, and the
    // manifest (one hash per shipped file) is never needed. Fetched on first use,
    // shared by the whole batch.
    let releaseManifestPromise = null;
    const releaseManifest = () => (releaseManifestPromise ||= _releaseManifest());

    const deferred = new Set(Array.isArray(opts.deferPlacements) ? opts.deferPlacements : []);
    // Ids key the registry, i18n, toolbar buttons and workspace state, so two folders
    // of one id (in different placements) cannot both load: the first path wins.
    const firstPathOf = new Map();
    for (const p of modulePaths) {
      const fid = String(p).split('/')[1];
      if (!firstPathOf.has(fid)) firstPathOf.set(fid, p);
    }
    const loadPromises = modulePaths.map(async (modPath) => {
      try {
        const dupOf = firstPathOf.get(modPath.split('/')[1]);
        if (dupOf !== modPath) {
          _quarantine(modPath, 'duplicate-id', `id "${modPath.split('/')[1]}" is already used by ${dupOf}`);
          return;
        }
        const taken = _modules.get(modPath.split('/')[1]);
        if (taken && taken.meta && taken.meta._modPath && taken.meta._modPath !== modPath) {
          _quarantine(modPath, 'duplicate-id', `id "${modPath.split('/')[1]}" is already used by ${taken.meta._modPath}`);
          return;
        }
        if (deferred.has(modPath.split('/')[0]) && _defer(basePath, modPath, opts)) return;
        // Prefer rich metadata captured during discover() (live endpoint) to skip
        // a redundant plugin.json round-trip; otherwise fetch it (static manifest
        // / PHP / embedded-default hosts, or a direct loadModules(paths) call).
        let meta = _discoveredMeta.get(modPath) || null;
        let fetchedMetaText = null;
        if (!meta) {
          const jsonUrl = `${basePath}/${modPath}/plugin.json`;
          const resp = await fetch(jsonUrl);
          if (!resp.ok) {
            _quarantine(modPath, 'meta-unreachable', `plugin.json fetch failed (${resp.status})`);
            return;
          }
          try {
            meta = await resp.json();
            if (meta && typeof meta === 'object') {
              const copy = Object.assign({}, meta);
              delete copy.trust;
              fetchedMetaText = JSON.stringify(copy);
            }
          } catch (err) {
            _quarantine(modPath, 'invalid-meta', `plugin.json is not valid JSON (${err.message})`);
            return;
          }
        }
        // Whatever route the metadata arrived by, a `trust` field carried INSIDE it is
        // plugin-authored data, not a server verdict. Drop it so nothing downstream can
        // mistake the two; the real vouch is read from _discoveredVouch below.
        if (meta && typeof meta === 'object' && 'trust' in meta) delete meta.trust;

        // Hard meta validation BEFORE anything executes or gets keyed: an id-less
        // or mis-labelled plugin.json must never register (Map key `undefined`
        // would shadow/collide) and must never inject code.
        const [expectedPlacement, folderId] = modPath.split('/');
        if (!meta || typeof meta.id !== 'string' || !meta.id.trim()) {
          _quarantine(modPath, 'invalid-meta', 'plugin.json has no usable "id"');
          return;
        }
        if (meta.id !== folderId) {
          _quarantine(modPath, 'invalid-meta', `id "${meta.id}" ≠ folder "${folderId}"`);
          return;
        }
        if (meta.placement && meta.placement !== expectedPlacement) {
          _quarantine(modPath, 'invalid-meta',
            `declares placement="${meta.placement}" but lives in "${expectedPlacement}/"`);
          return;
        }

        // Compatibility gate (fail-closed) — an incompatible plugin's index.js is
        // NEVER injected; the viewer boots without it and the admin panel explains
        // why. Restored automatically once a core update satisfies the constraint.
        if (typeof Compat !== 'undefined') {
          const compat = Compat.satisfies(platformVer, meta.platformCompat);
          if (!compat.ok) {
            _quarantine(modPath, 'incompatible', compat.reason);
            return;
          }
          // Edition gate: a plugin of another edition (official on a fork, or the
          // reverse) runs only when the server vouches that the operator forced it.
          if (Compat.editionOk) {
            const forced = !!(_discoveredVouch.get(modPath)?.editionForced);
            const ed = Compat.editionOk(platformEd, meta.edition, forced);
            if (!ed.ok) {
              _quarantine(modPath, 'incompatible', ed.reason);
              return;
            }
          }
        }

        // `scripts` / `styles`: extra files a plugin runs lazily through
        // ctx.plugin.execScripts(). Paths are checked here, before anything runs.
        const assetsProblem = _assetListsProblem(meta);
        if (assetsProblem) {
          _quarantine(modPath, 'invalid-meta', assetsProblem);
          return;
        }

        // Data-type gate. A page hosting one dataset type keeps only the plugins
        // that cover it: those DECLARING it in plugin.json `dataTypes`, plus — when
        // the host opts in — those declaring nothing (legacy volume-viewer plugins).
        // A plugin that names other types only is left out, which is what keeps a
        // photograph-only tool off the volume viewer. Not a fault, so not a
        // quarantine. A page passing no dataType is unchanged.
        _warnUnknownDataTypes(meta, modPath);
        if (opts.dataType && !_acceptsDataType(meta, opts.dataType, opts.allowUndeclaredDataTypes)) {
          return;
        }
        // Context gate, same shape: an embedded page (opts.context 'panel') keeps
        // only the plugins that declared they can be driven from outside.
        _warnUnknownContexts(meta, modPath);
        if (opts.context && !_acceptsContext(meta, opts.context)) {
          return;
        }

        meta.placement = meta.placement || expectedPlacement;
        meta._path = `${basePath}/${modPath}`;
        meta._modPath = modPath;

        // ── Trust gate (Phase 2) — untrusted code must NOT run in-page ──────────
        // The vouch (tier + hash) comes from _discoveredVouch — the authoritative
        // discovery endpoint ONLY, never from the plugin's own plugin.json.
        // PluginTrust re-hashes the EXACT bytes it will execute (anti-TOCTOU, INV-2).
        //   untrusted → never injected (quarantined for operator approval);
        //   sandboxed → runs in a null-origin iframe via PluginSandbox (no ctx/DOM);
        //   bundled/dev/approved-trusted → executed IN-PAGE from the hashed bytes.
        if (typeof PluginTrust !== 'undefined') {
          const vouch = _discoveredVouch.get(modPath) || null;
          const verdict = await PluginTrust.evaluate(meta, vouch, basePath, modPath,
            vouch ? null : await releaseManifest());
          if (verdict.tier === 'untrusted') {
            _quarantine(modPath, 'untrusted', verdict.reason);
            return;
          }
          // The metadata that shaped the toolbar and the gates came from a separate
          // fetch of plugin.json; require it to be the document that was hashed.
          if (fetchedMetaText !== null && verdict.files && verdict.files['plugin.json']) {
            let hashedText = null;
            try {
              const hashed = JSON.parse(new TextDecoder('utf-8').decode(verdict.files['plugin.json']));
              if (hashed && typeof hashed === 'object') delete hashed.trust;
              hashedText = JSON.stringify(hashed);
            } catch (_) { /* leaves hashedText null → mismatch */ }
            if (hashedText !== fetchedMetaText) {
              _quarantine(modPath, 'invalid-meta', 'plugin.json changed while the plugin was being verified');
              return;
            }
          }
          meta._trust = { tier: verdict.tier, hash: verdict.hash };

          if (verdict.tier === 'sandboxed') {
            if (expectedPlacement !== 'tools' ||
                (meta.subtype !== 'action' && meta.subtype !== 'toggle')) {
              // By design, not a bug — see DOCS/plugin-sandbox/SPEC.md §"Placement scope".
              // shaders: a GLSL render mode compiles synchronously into the volume
              //   material and runs on the GPU every frame; there is no async RPC
              //   boundary a null-origin iframe could sit behind → in-page trust ONLY.
              // channels: the channel-panel API hands plugins the channel-item DOM
              //   element directly (getChannelUI/bindChannelUI) — the exact privilege
              //   the sandbox removes; a sandboxed channel would need a declarative
              //   schema + channel-effect capabilities that no plugin yet consumes.
              const why = expectedPlacement === 'shaders'
                ? 'shader plugins run GLSL on the GPU synchronously and cannot be sandboxed (in-page trust required)'
                : expectedPlacement === 'studio'
                  ? 'studio plugins run in the page (in-page trust only)'
                : expectedPlacement === 'channels'
                  ? 'sandboxed channel UI is not yet supported (declarative-schema path deferred — see SPEC.md)'
                  : `sandboxed plugins support only tools action/toggle (got ${expectedPlacement}/${meta.subtype})`;
              _quarantine(modPath, 'sandbox-unsupported-placement', why);
              return;
            }
            if (typeof PluginSandbox === 'undefined') {
              _quarantine(modPath, 'sandbox-unavailable', 'PluginSandbox not loaded on this page');
              return;
            }
            const code = new TextDecoder('utf-8').decode(verdict.bytes);
            try {
              const shim = await PluginSandbox.spawn(meta, verdict.hash, verdict.caps || [], code);
              _modules.set(meta.id, { meta, impl: shim, instance: shim, state: 'initialized' });
            } catch (e) {
              // Defense in depth: ensure no live/zombie frame survives a boot failure
              // (spawn() also self-cleans on timeout — this covers every reject path).
              try { PluginSandbox.kill(meta.id, 'boot-failed'); } catch (_) {}
              _quarantine(modPath, 'sandbox-boot-failed', String(e && e.message || e));
            }
            return;
          }
          // Trusted in-page: register + execute the exact hashed bytes (no re-fetch).
          // index.js is always kept (already fetched and hashed) so ctx.plugin.fileUrl('index.js')
          // can hand a worker the verified bytes of a plugin that declares no assets.
          const entryFiles = _declaresAssets(meta)
            ? verdict.files
            : (verdict.bytes ? { 'index.js': verdict.bytes } : null);
          const missing = _declaresAssets(meta) && entryFiles ? _missingAssetFile(meta, entryFiles) : null;
          if (missing) {
            _quarantine(modPath, 'invalid-meta', `declares "${missing}" in scripts/styles but the file is not part of the verified plugin`);
            return;
          }
          _modules.set(meta.id, { meta, impl: null, instance: null, state: 'registered', files: entryFiles });
          const [, execOk] = await Promise.all([_grafti18n(meta, verdict.files), _execTrustedInPage(meta, verdict.bytes)]);
          if (!execOk) {
            _modules.delete(meta.id);
            _quarantine(modPath, 'script-failed', 'index.js failed to load or parse');
          }
          return;
        }

        // FAIL CLOSED: PluginTrust is a mandatory security dependency. If it failed
        // to load, we must NOT inject unverified code — quarantine instead of
        // falling back to a trust-less URL injection (that would be fail-open).
        _quarantine(modPath, 'trust-unavailable',
          'plugin-trust.js not loaded — refusing to inject an unverified plugin');
        return;

      } catch (err) {
        _quarantine(modPath, 'load-error', String(err && err.message || err));
      }
    });
    await Promise.all(loadPromises);
  }

  /**
   * Set a path of a deferred placement aside for loadLazy(). The data-type and context
   * gates are applied here when discovery already carried the plugin's metadata, so
   * hasDeferred() does not announce a plugin no gate would let in; without that
   * metadata (a static host) they run at load time like any other plugin's.
   * @returns {boolean} true when the path was taken (deferred or gated out)
   */
  function _defer(basePath, modPath, opts) {
    const placement = modPath.split('/')[0];
    const known = _discoveredMeta.get(modPath);
    if (known && typeof known === 'object') {
      if (opts.dataType && !_acceptsDataType(known, opts.dataType, opts.allowUndeclaredDataTypes)) return true;
      if (opts.context && !_acceptsContext(known, opts.context)) return true;
    }
    let slot = _deferred.get(placement);
    if (!slot) {
      const lazyOpts = Object.assign({}, opts);
      delete lazyOpts.deferPlacements;
      slot = { basePath, paths: [], opts: lazyOpts, promise: null };
      _deferred.set(placement, slot);
    }
    if (!slot.paths.includes(modPath)) slot.paths.push(modPath);
    return true;
  }

  /** A quarantine caused by a request that did not get through, not by the plugin. */
  function _isTransientQuarantine(q) {
    if (q.reason === 'meta-unreachable' || q.reason === 'load-error') return true;
    return q.reason === 'untrusted' && (q.detail === 'fetch failed' || q.detail === 'hash-unavailable');
  }

  /** @returns {boolean} true while plugins of this placement wait for loadLazy() */
  function hasDeferred(placement) {
    const slot = _deferred.get(placement);
    return Boolean(slot && slot.paths.length && !slot.promise);
  }

  /**
   * Load, verify and initialise the plugins a page set aside for `placement`, once:
   * the same loadModules() options as the page used, then init() of just those
   * plugins with `ctx` (the page's own context when omitted). Every caller gets the
   * same promise; one that failed is dropped so the next call tries again.
   * Plugin-level failures are quarantined as at boot; a rejection means the loading
   * itself broke.
   * @param {string} placement  e.g. 'studio'
   * @param {object} [ctx]
   * @returns {Promise<{placement: string, ids: string[]}>} the ids now registered
   */
  function loadLazy(placement, ctx) {
    const slot = _deferred.get(placement);
    if (!slot) return Promise.resolve({ placement, ids: [] });
    if (slot.promise) return slot.promise;
    const promise = (async () => {
      const before = new Set(_modules.keys());
      const attempted = slot.paths.slice();
      attempted.forEach(p => _quarantined.delete(p));
      await loadModules(slot.basePath, attempted, slot.opts);
      const fresh = [..._modules.keys()].filter(id => !before.has(id));
      await _initEntries(ctx || _ctx, fresh);
      // loadModules quarantines a plugin instead of throwing, which would leave the caller
      // with a resolved promise and no plugin. A refusal is reported to the caller once; a
      // path that failed only for want of the network (a dropped request, a 429) is also
      // put back in the slot with its quarantine entry lifted, so the next call retries it.
      const failed = attempted.map(p => _quarantined.get(p)).filter(Boolean);
      if (failed.length) {
        const retry = new Set(failed.filter(_isTransientQuarantine).map(q => q.path));
        retry.forEach(p => _quarantined.delete(p));
        slot.paths = slot.paths.filter(p => retry.has(p));
        const err = new Error(`Plugins of placement "${placement}" could not be loaded: `
          + failed.map(q => `${q.path} (${q.reason}: ${q.detail})`).join('; '));
        err.code = 'PLUGIN_LOAD_FAILED';
        err.failed = failed;
        throw err;
      }
      _emit('lazy-loaded', { placement, ids: fresh });
      return { placement, ids: fresh };
    })();
    slot.promise = promise;
    promise.catch(() => { if (slot.promise === promise) slot.promise = null; });
    return promise;
  }

  // ─── Plugin scripts / styles (plugin.json `scripts`, `styles`) ──────
  // A plugin may keep heavy code out of index.js and run it on first use. The files
  // are named in plugin.json, live inside the plugin folder, and are executed from
  // the SAME bytes the trust pass hashed (no second fetch): scripts through the
  // blob + nonce path of _execTrustedInPage, styles as <style> elements this
  // registry creates (style-src-elem admits only nonced elements).
  const _ASSET_PATH_RX = /^[A-Za-z0-9_][A-Za-z0-9._-]*(\/[A-Za-z0-9_][A-Za-z0-9._-]*)*$/;

  /** A relative path that stays inside the plugin folder, or null. `exts` = allowed suffixes. */
  function _safeRel(rel, exts) {
    if (typeof rel !== 'string' || !rel || rel.length > 200) return null;
    if (!_ASSET_PATH_RX.test(rel)) return null;
    if (rel.split('/').some(seg => /^\.+$/.test(seg))) return null;
    if (exts && !exts.some(e => rel.toLowerCase().endsWith(e))) return null;
    return rel;
  }

  function _declaresAssets(meta) {
    return (Array.isArray(meta.scripts) && meta.scripts.length > 0)
        || (Array.isArray(meta.styles) && meta.styles.length > 0);
  }

  /** @returns {string|null} why plugin.json `scripts`/`styles` are unusable, null when fine/absent */
  function _assetListsProblem(meta) {
    for (const [field, exts] of [['scripts', ['.js']], ['styles', ['.css']]]) {
      const list = meta[field];
      if (list === undefined || list === null) continue;
      if (!Array.isArray(list)) return `"${field}" must be an array of relative file paths`;
      const seen = new Set();
      for (const rel of list) {
        if (!_safeRel(rel, exts)) {
          return `"${field}" entry ${JSON.stringify(rel)} is not a relative ${exts[0]} path inside the plugin folder`;
        }
        if (seen.has(rel)) return `"${field}" lists ${JSON.stringify(rel)} twice`;
        seen.add(rel);
      }
    }
    return null;
  }

  function _missingAssetFile(meta, files) {
    for (const rel of [].concat(meta.scripts || [], meta.styles || [])) {
      if (!files || !files[rel]) return rel;
    }
    return null;
  }

  function _pluginError(code, message) {
    return Object.assign(new Error(message), { code });
  }

  /**
   * The `ctx.plugin` object of one plugin: identity, the lazy script runner and
   * URL helpers over the verified bytes it was loaded from.
   */
  function _pluginApi(entry) {
    const meta = entry.meta;
    const blobUrls = new Map();
    let execPromise = null;

    const verifiedBytes = (rel) => {
      const safe = _safeRel(rel, null);
      const bytes = safe && entry.files && entry.files[safe];
      if (!bytes) throw _pluginError('PLUGIN_FILE_MISSING', `"${rel}" is not a verified file of plugin ${meta.id}`);
      return bytes;
    };

    function injectStyle(rel, bytes) {
      const style = document.createElement('style');
      style.setAttribute('data-plugin-style', `${meta.id}/${rel}`);
      if (_pageNonce) style.setAttribute('nonce', _pageNonce);
      style.appendChild(document.createTextNode(new TextDecoder('utf-8').decode(bytes)));
      document.head.appendChild(style);
    }

    async function run() {
      for (const rel of meta.styles || []) {
        try { injectStyle(rel, verifiedBytes(rel)); }
        catch (err) {
          console.error(`[PluginRegistry] style ${meta._modPath}/${rel} failed:`, err);
          throw _pluginError('PLUGIN_SCRIPT_FAILED', rel);
        }
      }
      for (const rel of meta.scripts || []) {
        let ok = false;
        try { ok = await _execTrustedInPage({ _modPath: `${meta._modPath}/${rel}` }, verifiedBytes(rel)); }
        catch (err) { console.error(`[PluginRegistry] script ${meta._modPath}/${rel} failed:`, err); }
        if (!ok) throw _pluginError('PLUGIN_SCRIPT_FAILED', rel);
      }
    }

    return Object.freeze({
      id: meta.id,
      base: meta._path,
      /** Inject `styles`, then run `scripts` in order; once per plugin (same promise). */
      execScripts() { return (execPromise ||= run()); },
      /** A blob: URL of a verified file's bytes (cached) — e.g. for a worker's importScripts. */
      fileUrl(rel) {
        const safe = _safeRel(rel, null);
        let url = safe ? blobUrls.get(safe) : null;
        if (!url) {
          const bytes = verifiedBytes(rel);
          const type = /\.css$/i.test(safe) ? 'text/css' : /\.json$/i.test(safe) ? 'application/json' : 'text/javascript';
          url = URL.createObjectURL(new Blob([bytes], { type }));
          blobUrls.set(safe, url);
        }
        return url;
      },
      /** The plain same-origin URL of a plugin file — for `new Worker(url)`. */
      assetUrl(rel) {
        const safe = _safeRel(rel, null);
        if (!safe) throw _pluginError('PLUGIN_BAD_PATH', `"${rel}" is not a path inside plugin ${meta.id}`);
        return `${meta._path}/${safe}`;
      },
      releaseUrls() {
        for (const url of blobUrls.values()) { try { URL.revokeObjectURL(url); } catch (_) {} }
        blobUrls.clear();
      }
    });
  }

  /**
   * Graft a plugin's own translation dictionaries into the i18n tree before UI is
   * built (preserves the v0.12.45 invariant). Sources, first that holds English:
   * the dictionaries inlined by the discovery endpoint (Python host), then the
   * lang/<code>.json bytes the trust pass already fetched and hashed (`files`,
   * every host), then a fetch per locale. Returns a promise for that last path.
   */
  function _grafti18n(meta, files) {
    if (typeof I18n === 'undefined') return Promise.resolve();
    if (meta.i18n && meta.i18n.en && I18n.registerPluginLang) {
      I18n.registerPluginLang(meta.id, meta._path, meta.i18n, meta.i18nLanguages);
      return Promise.resolve();
    }
    const fromFiles = _langDictsFromFiles(files, meta.i18nLanguages);
    if (fromFiles && I18n.registerPluginLang) {
      I18n.registerPluginLang(meta.id, meta._path, fromFiles, meta.i18nLanguages);
      return Promise.resolve();
    }
    if (I18n.loadPluginLang) return I18n.loadPluginLang(meta.id, meta._path, meta.i18nLanguages);
    return Promise.resolve();
  }

  /**
   * The plugin's dictionaries decoded from the verified bytes of its lang/ folder,
   * restricted to the locales it declares (plugin.json i18nLanguages) when it
   * declares any. A file that does not parse is left out (that locale then falls
   * back to English, as a failed fetch would). Null without a usable English one.
   */
  function _langDictsFromFiles(files, langs) {
    if (!files || typeof files !== 'object' || typeof TextDecoder === 'undefined') return null;
    const declared = Array.isArray(langs) ? langs : null;
    const decoder = new TextDecoder('utf-8');
    const dicts = {};
    for (const rel of Object.keys(files)) {
      const m = /^lang\/([A-Za-z0-9_-]+)\.json$/.exec(rel);
      if (!m) continue;
      const code = m[1];
      if (declared && code !== 'en' && !declared.includes(code)) continue;
      try {
        const dict = JSON.parse(decoder.decode(files[rel]));
        if (dict && typeof dict === 'object' && !Array.isArray(dict)) dicts[code] = dict;
      } catch (_) { /* unparsable locale: left to the English fallback */ }
    }
    return dicts.en ? dicts : null;
  }

  /**
   * Execute a TRUSTED plugin's index.js from the EXACT bytes that were hashed
   * (INV-2, anti-TOCTOU): a Blob URL of those bytes — never a re-fetch by the
   * plugin's URL, which would let the file change between hash and execution.
   * The Blob URL is same-origin-ish 'self' script for CSP purposes.
   */
  function _execTrustedInPage(meta, bytes) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(new Blob([bytes], { type: 'text/javascript' }));
      const script = document.createElement('script');
      script.src = url;
      if (_pageNonce) script.setAttribute('nonce', _pageNonce);
      script.onload = () => { URL.revokeObjectURL(url); resolve(true); };
      script.onerror = () => {
        URL.revokeObjectURL(url);
        console.error(`[PluginRegistry] Failed to execute plugin: ${meta._modPath}`);
        resolve(false);
      };
      document.body.appendChild(script);
    });
  }

  // Per-page nonce for the strict-CSP path: legitimate scripts (incl. trusted plugin
  // blob-URLs) carry it; plugin code can never read it. Sourced from THIS script tag's
  // own nonce (L9) — `document.currentScript.nonce`, captured synchronously at load
  // while currentScript is still valid. The browser hides the nonce from the DOM
  // (element.getAttribute('nonce')==='' post-parse) yet keeps the .nonce IDL property,
  // so it can't be exfiltrated via a CSS attribute-selector side channel the way a
  // world-readable <meta content> could. null when CSP isn't enforced (unsubstituted
  // placeholder on a static host → treated as absent).
  const _pageNonce = (() => {
    try {
      const s = document.currentScript;
      const n = s && s.nonce;
      return n && n !== '{{CSP_NONCE}}' ? n : null;
    } catch (_) { return null; }
  })();

  /**
   * Make sure a `<style id="…">` exists in <head> that style-src-elem admits.
   * A library that writes its CSS at runtime (Plotly's `plotly.js-style-global`)
   * creates that element itself and then finds `sheet` null under the nonce-locked
   * CSP; created HERE with the page nonce beforehand, the library reuses it. The
   * nonce never leaves this closure — plugins ask for the element, not the token.
   * @param {string} id
   * @returns {boolean} true when the element exists (created now or already)
   */
  function ensureNoncedStyle(id) {
    if (!id || typeof document === 'undefined') return false;
    if (document.getElementById(id)) return true;
    const style = document.createElement('style');
    style.id = id;
    if (_pageNonce) style.setAttribute('nonce', _pageNonce);
    style.appendChild(document.createTextNode(''));
    document.head.appendChild(style);
    return Boolean(style.sheet);
  }

  /**
   * Self-hosted libraries a plugin may ask for by name, with the SRI hash of the
   * vendored file. Kept here so a library update changes one place, and so two
   * plugins asking for the same library at once share one <script> and one parse.
   * `style`: the <style id> the library writes its CSS into (see ensureNoncedStyle).
   */
  const VENDOR_LIBS = Object.freeze({
    plotly: Object.freeze({
      src: 'js/vendor/plotly.min.js',
      sri: 'sha384-Hl48Kq2HifOWdXEjMsKo6qxqvRLTYqIGbvlENBmkHAxZKIGCXv43H6W1jA671RzC',
      global: 'Plotly',
      style: 'plotly.js-style-global'
    })
  });
  const _vendorLoads = new Map();   // name -> Promise of the library's global

  /**
   * Load a library of VENDOR_LIBS once for the page and resolve with its global.
   * A tag still in flight (`data-vendor-state="loading"`, also set by the inline
   * loaders plugins keep for older cores) is joined instead of appending another;
   * a failed tag is removed and the next call tries again.
   * @param {string} name  e.g. 'plotly'
   * @returns {Promise<any>}
   */
  function loadVendor(name) {
    const lib = Object.prototype.hasOwnProperty.call(VENDOR_LIBS, name) ? VENDOR_LIBS[name] : null;
    if (!lib) return Promise.reject(Object.assign(new Error(`unknown vendor library "${name}"`), { code: 'UNKNOWN_VENDOR' }));
    if (typeof window !== 'undefined' && window[lib.global]) return Promise.resolve(window[lib.global]);
    if (_vendorLoads.has(name)) return _vendorLoads.get(name);
    const promise = new Promise((resolve, reject) => {
      if (lib.style) ensureNoncedStyle(lib.style);
      let script = Array.from(document.querySelectorAll('script[data-vendor-state="loading"]'))
        .find(s => s.getAttribute('src') === lib.src) || null;
      if (!script) {
        script = document.createElement('script');
        script.src = lib.src;
        script.integrity = lib.sri;
        script.crossOrigin = 'anonymous';
        script.setAttribute('data-vendor-state', 'loading');
        document.head.appendChild(script);
      }
      const tag = script;
      tag.addEventListener('load', () => {
        tag.setAttribute('data-vendor-state', 'loaded');
        if (window[lib.global]) resolve(window[lib.global]);
        else reject(new Error(`${name} did not define itself`));
      });
      tag.addEventListener('error', () => {
        tag.remove();
        reject(new Error(`${name} failed to load`));
      });
    });
    _vendorLoads.set(name, promise);
    promise.catch(() => { if (_vendorLoads.get(name) === promise) _vendorLoads.delete(name); });
    return promise;
  }

  // ─── Implementation Binding ───────────────────────────────

  /**
   * Called by a module's index.js to provide its implementation.
   * The module must have been previously registered via loadModules().
   *
   * @param {string} id  Module id (must match plugin.json id)
   * @param {Object} impl  Implementation object with methods:
   *   init(ctx), activate(), deactivate(), getState(), setState(s), dispose()
   *   For channels: getChannelUI(idx, state), onChannelUIEvent(idx, e)
   *   For shaders: (activate sets the render mode)
   */
  function implement(id, impl) {
    const entry = _modules.get(id);
    if (!entry) {
      console.error(`[PluginRegistry] implement("${id}") called but no plugin.json was loaded for this id. Register it first via loadModules().`);
      return;
    }
    entry.impl = impl;
  }

  // ─── Lifecycle ────────────────────────────────────────────

  /**
   * Each plugin gets its own ctx whose `i18n` is bound to the plugin id
   * (ctx.i18n.t('key') → plugins.<id>.key). The shared ctx is the prototype, so
   * every other façade (viewer/dataset/ui/…) is inherited. Built once per plugin:
   * prepare() and init() must see the same object.
   */
  function _pluginCtx(entry, ctx, id) {
    if (entry.ctx) return entry.ctx;
    const pctx = Object.create(ctx);
    pctx.i18n = (typeof I18n !== 'undefined' && I18n.forPlugin)
      ? I18n.forPlugin(id)
      : { t: (k) => k, getLanguage: () => 'en', onLanguageChange: () => {} };
    pctx.plugin = _pluginApi(entry);
    entry.ctx = pctx;
    return pctx;
  }

  /**
   * Pre-load lane — dispatched by viewer.js between VolumeViewer.init() and the
   * first brick fetch, while the canvas is still empty.
   *
   * A module that must set the scene's INITIAL state (orientation-axes applies the
   * dataset's saved default view) cannot wait for init(), which runs once the
   * volume is already on screen: the specimen would appear in one pose and snap to
   * another mid-load. Everything else stays in init(), where ChannelPanel, the
   * volume and the tool mux exist.
   *
   * Deliberately synchronous — it sits on the boot critical path, so a prepare()
   * that returns a promise is NOT awaited.
   */
  function prepareAll(ctx) {
    _ctx = ctx;
    for (const [id, entry] of _modules) {
      if (!entry.impl || typeof entry.impl.prepare !== 'function') continue;
      try {
        entry.impl.prepare.call(entry.instance || entry.impl, _pluginCtx(entry, ctx, id));
      } catch (err) {
        // Same isolation rule as initAll: one plugin must never cost the boot.
        console.warn(`[PluginRegistry] prepare failed for "${id}":`, err);
      }
    }
  }

  /**
   * Provide the ViewerContext and initialize all loaded modules.
   */
  async function initAll(ctx) {
    _ctx = ctx;
    await _initEntries(ctx, null);
    _emit('modules-initialized');
  }

  /**
   * init() of the registered modules `ids` (all of them when null) that no earlier pass
   * has initialised: a module is initialised exactly once, whichever of initAll() and
   * loadLazy() reaches it first.
   */
  const INIT_TIMEOUT_MS = 15000;

  async function _initEntries(ctx, ids) {
    for (const [id, entry] of _modules) {
      if (ids && !ids.includes(id)) continue;
      if (entry.initStarted) continue;
      entry.initStarted = true;
      if (!entry.impl) {
        entry.state = 'quarantined';
        _quarantine(entry.meta._modPath || id, 'no-impl',
          'index.js loaded but never called implement()');
        continue;
      }
      try {
        if (typeof entry.impl.init === 'function') {
          const res = entry.impl.init(_pluginCtx(entry, ctx, id));
          if (res && typeof res.then === 'function') {
            let timer;
            try {
              const inst = await Promise.race([
                res,
                new Promise((_, rej) => {
                  timer = setTimeout(() => rej(new Error(`init() did not settle within ${INIT_TIMEOUT_MS / 1000} s`)), INIT_TIMEOUT_MS);
                })
              ]);
              if (entry.state !== 'quarantined') entry.instance = inst;
            } finally { clearTimeout(timer); }
          } else {
            entry.instance = res;
          }
        }
        entry.state = 'initialized';
      } catch (err) {
        // One plugin throwing in init() must never block the others (rule 1.1).
        entry.state = 'quarantined';
        _quarantine(entry.meta._modPath || id, 'init-failed', String(err && err.message || err));
      }
    }
    _bindLanguageChange();
  }

  // Re-render plugin-owned dynamic content on a language switch. Static
  // toolbar labels carry data-i18n-title and are handled by I18n itself;
  // this drives the runtime strings a plugin paints into its panels.
  let _langBound = false;
  function _bindLanguageChange() {
    if (_langBound || typeof I18n === 'undefined' || !I18n.onLanguageChange) return;
    _langBound = true;
    I18n.onLanguageChange(() => {
      for (const [id, entry] of _modules) {
        if (entry.state === 'disposed' || !entry.impl) continue;
        if (typeof entry.impl.onLanguageChange === 'function') {
          try {
            entry.impl.onLanguageChange.call(entry.instance || entry.impl);
          } catch (err) {
            console.warn(`[PluginRegistry] onLanguageChange failed for "${id}":`, err);
          }
        }
      }
    });
  }

  /**
   * Activate a module (toolbar toggle/action, shader switch, etc.).
   * Returns the result of the module's activate() call, if any.
   */
  function activate(id) {
    const entry = _modules.get(id);
    if (!entry || !entry.impl || entry.state === 'disposed' || entry.state === 'quarantined') return null;
    if (typeof entry.impl.activate === 'function') {
      try {
        const result = entry.impl.activate.call(entry.instance || entry.impl);
        entry.state = 'active';
        _emit('module-activated', { id, result });
        return result;
      } catch (err) {
        // A throwing activate() must not surface as an uncaught error on a
        // toolbar click, and must not flip the state to 'active'.
        console.error(`[PluginRegistry] activate failed for "${id}":`, err);
        return null;
      }
    }
    return null;
  }

  /**
   * Deactivate a module.
   */
  function deactivate(id) {
    const entry = _modules.get(id);
    if (!entry || !entry.impl || entry.state === 'quarantined') return;
    if (typeof entry.impl.deactivate === 'function') {
      try {
        entry.impl.deactivate.call(entry.instance || entry.impl);
      } catch (err) {
        console.error(`[PluginRegistry] deactivate failed for "${id}":`, err);
      }
    }
    if (entry.state === 'active') entry.state = 'initialized';
    _emit('module-deactivated', { id });
  }

  // ─── Queries ──────────────────────────────────────────────

  /**
   * Get a module entry by id.
   * @returns {{ meta, impl, instance, state } | null}
   */
  function getModule(id) {
    return _modules.get(id) || null;
  }

  /**
   * List all modules matching a placement.
   * @param {'tools'|'channels'|'shaders'|'studio'} placement
   * @returns {Array<Object>} Array of meta objects
   */
  function listByPlacement(placement) {
    const results = [];
    for (const [, entry] of _modules) {
      if (entry.meta.placement === placement) {
        results.push(entry.meta);
      }
    }
    results.sort((a, b) => {
      const oa = Number.isFinite(a.order) ? a.order : 999;
      const ob = Number.isFinite(b.order) ? b.order : 999;
      if (oa !== ob) return oa - ob;
      return (a.name || '').localeCompare(b.name || '');
    });
    return results;
  }

  /**
   * List all modules in a given group (for tools placement).
   * @param {string} group  e.g. 'visuals', 'export', 'layouts'
   * @returns {Array<Object>}
   */
  function listByGroup(group) {
    return listByPlacement('tools').filter(m => m.group === group);
  }

  // ─── Workspace State ──────────────────────────────────────

  /**
   * Collect workspace state from all modules.
   * @returns {Object} { moduleId: state, … }
   */
  function getWorkspaceState() {
    const state = {};
    for (const [id, entry] of _modules) {
      if (entry.state === 'disposed' || !entry.impl) continue;
      if (typeof entry.impl.getState === 'function') {
        try {
          const s = entry.impl.getState.call(entry.instance || entry.impl);
          if (s !== undefined && s !== null) {
            state[id] = s;
          }
        } catch (err) {
          console.warn(`[PluginRegistry] getState failed for "${id}":`, err);
        }
      }
    }
    return state;
  }

  /**
   * Ask every initialised module for an optional hook value — `getExports()`
   * (Download Center entries), `getGraph()` (a chart to export), … — and return
   * the non-empty answers in module order. A module without the hook, or one
   * that throws, contributes nothing: the host must never lose its own exports
   * to a plugin's bug.
   * @param {string} hook
   * @returns {Array}
   */
  function collect(hook) {
    const out = [];
    for (const [id, entry] of _modules) {
      if (!entry.impl || entry.state === 'disposed' || entry.state === 'quarantined'
          || entry.state === 'registered') continue;
      if (typeof entry.impl[hook] !== 'function') continue;
      try {
        const v = entry.impl[hook].call(entry.instance || entry.impl);
        if (v !== undefined && v !== null) out.push(v);
      } catch (err) {
        console.warn(`[PluginRegistry] ${hook} failed for "${id}":`, err);
      }
    }
    return out;
  }

  /**
   * Put every module back to the state a freshly opened dataset has.
   *
   * A module opts in with a `reset()` hook. One without it is left exactly as it
   * is: a third-party plugin holds state this registry cannot know the default of,
   * and forcing it through a guessed one is worse than leaving it alone.
   */
  function resetAll() {
    for (const [id, entry] of _modules) {
      if (entry.state === 'disposed' || entry.state === 'registered' || !entry.impl) continue;
      if (typeof entry.impl.reset !== 'function') continue;
      try {
        entry.impl.reset.call(entry.instance || entry.impl);
      } catch (err) {
        console.warn(`[PluginRegistry] reset failed for "${id}":`, err);
      }
    }
    _emit('modules-reset');
  }

  /**
   * Reflect a toggle's state on its generated toolbar button.
   *
   * A click gets this for free (bindToolbarButtons applies whatever activate()
   * returned); a state change nobody clicked — a workspace restore, a reset — has
   * to ask for it, or the button keeps advertising the state it used to be in.
   * @param {string} id
   * @param {{active?: boolean, icon?: string}} result
   */
  function syncToolbarButton(id, result = {}) {
    const selector = window.CSS && CSS.escape ? CSS.escape(id) : id;
    const btn = document.querySelector(`[data-plugin-id="${selector}"]`);
    if (btn) {
      if (typeof result.active === 'boolean') {
        btn.classList.toggle('btn-solid', result.active);
        btn.classList.toggle('btn-ghost', !result.active);
      }
      if (result.icon) {
        const iconEl = btn.querySelector('i[data-lucide], svg');
        if (iconEl) {
          const glyph = document.createElement('i');
          glyph.setAttribute('data-lucide', result.icon);
          iconEl.replaceWith(glyph);
          if (typeof Utils !== 'undefined' && Utils.renderIcons) Utils.renderIcons([btn]);
        }
      }
    }
    if (typeof result.active === 'boolean' || result.icon) {
      _toolbarStateListeners.forEach(fn => {
        try { fn({ id, active: result.active, icon: result.icon || null }); }
        catch (err) { console.warn('[PluginRegistry] toolbar-state listener failed:', err); }
      });
    }
  }

  // A host page embedding this one (Compare) draws the buttons of the plugins that
  // accepted the 'panel' context itself; it needs to know when one lights up.
  let _toolbarStateListeners = [];
  function onToolbarState(fn) {
    if (typeof fn !== 'function') return () => {};
    _toolbarStateListeners.push(fn);
    return () => { _toolbarStateListeners = _toolbarStateListeners.filter(f => f !== fn); };
  }

  // ─── Compare: keeping a toggle the same in every panel ─────
  // A plugin that says `"compareSync": "display"` in plugin.json has a state that means
  // the same thing in every panel (a grid, the axes, a hidden volume): the Compare host
  // relays what the operator did in one panel to the others. The state travels as the
  // plugin's own getState() / setState() — the pair the workspace already uses — so a
  // plugin needs nothing more than the two hooks it has, and its setState must be
  // silent about being driven (a workspace restore is the same call).
  const SYNC_GROUPS = ['display'];

  function syncGroupOf(meta) {
    const g = meta && typeof meta.compareSync === 'string' ? meta.compareSync : null;
    return g && SYNC_GROUPS.includes(g) ? g : null;
  }

  /**
   * The state of a toggle that takes part in a sync group, for the host to relay.
   * @returns {{ id: string, group: string, state: * } | null} null for a plugin that does not
   */
  function getSyncState(id) {
    const entry = _modules.get(id);
    if (!entry || !entry.impl || entry.state === 'disposed' || entry.state === 'quarantined' || entry.state === 'registered') return null;
    const group = syncGroupOf(entry.meta);
    if (!group || typeof entry.impl.getState !== 'function') return null;
    try {
      const state = entry.impl.getState.call(entry.instance || entry.impl);
      return state === undefined || state === null ? null : { id, group, state };
    } catch (err) {
      console.warn(`[PluginRegistry] getState failed for "${id}":`, err);
      return null;
    }
  }

  /**
   * Apply a sibling panel's state to a toggle of the same sync group. A plugin that is
   * absent here, is not in that group, or is not initialised yet is left alone.
   * @returns {boolean} whether the plugin took it
   */
  function applySyncState(id, group, state) {
    const entry = _modules.get(id);
    if (!entry || !entry.impl || entry.state === 'disposed' || entry.state === 'quarantined' || entry.state === 'registered') return false;
    if (syncGroupOf(entry.meta) !== group || typeof entry.impl.setState !== 'function') return false;
    try {
      entry.impl.setState.call(entry.instance || entry.impl, state);
      return true;
    } catch (err) {
      console.warn(`[PluginRegistry] setState failed for "${id}":`, err);
      return false;
    }
  }

  /**
   * What the generated toolbar offers, for a host that cannot see it: the
   * exclusive tools (chips the ToolManager multiplexes) and the toggles, in
   * toolbar order, with the `requires` visibility already decided and the
   * on/off state read back from the button itself. Actions (an export, a modal)
   * are left out on purpose — the host has its own.
   * @returns {{tools: Array, toggles: Array}}
   */
  function describeToolbar() {
    const tools = [];
    const toggles = [];
    const esc = (v) => (window.CSS && CSS.escape ? CSS.escape(v) : v);
    for (const meta of listByPlacement('tools')) {
      const entry = _modules.get(meta.id);
      if (!entry || !entry.impl || entry.state === 'quarantined' || entry.state === 'disposed') continue;
      const btn = meta.subtype === 'tool'
        ? document.querySelector(`[data-plugin-generated][data-tool="${esc(meta.tool || meta.id)}"]`)
        : document.querySelector(`[data-plugin-id="${esc(meta.id)}"]`);
      if (!btn || btn.style.display === 'none') continue;
      const base = {
        id: meta.id,
        icon: meta.icon || 'square',
        title: btn.title || meta.name || meta.id,
        group: meta.group || '',
        order: Number.isFinite(meta.order) ? meta.order : 999
      };
      if (meta.subtype === 'tool') {
        tools.push({ ...base, tool: meta.tool || meta.id, shortcut: meta.shortcut || null });
      } else if (meta.subtype === 'toggle') {
        const glyph = btn.querySelector('i[data-lucide]');
        toggles.push({
          ...base,
          active: btn.classList.contains('btn-solid'),
          icon: (glyph && glyph.getAttribute('data-lucide')) || base.icon,
          // 'display': the host keeps this toggle the same in every panel (plugin.json#compareSync)
          sync: syncGroupOf(meta)
        });
      }
    }
    return { tools, toggles };
  }

  /**
   * Restore workspace state for all modules.
   * @param {Object} state { moduleId: state, … }
   */
  function setWorkspaceState(state) {
    if (!state || typeof state !== 'object') return;
    for (const [id, moduleState] of Object.entries(state)) {
      const entry = _modules.get(id);
      if (!entry || entry.state === 'disposed' || !entry.impl) continue;
      // A module that is only 'registered' (index.js ran implement() but initAll()
      // hasn't called init(ctx) yet) has a null context — setState would throw.
      if (entry.state === 'registered') continue;
      if (typeof entry.impl.setState === 'function') {
        try {
          entry.impl.setState.call(entry.instance || entry.impl, moduleState);
        } catch (err) {
          console.warn(`[PluginRegistry] setState failed for "${id}":`, err);
        }
      }
    }
  }

  // ─── Toolbar Button Generation ────────────────────────────

  /**
   * Generate toolbar buttons for every 'tools' plugin from its plugin.json,
   * so the toolbar is driven by what is in js/modules/tools/ (drop-in / drop-out)
   * exactly the way the shader dropdown and per-channel controls already are.
   *
   * Per plugin.json: `group` selects the cluster, `order` the position,
   * `subtype` the kind (action/toggle → data-plugin-id wired by
   * bindToolbarButtons; tool → data-tool chip wired by ToolManager),
   * `icon`/`i18nTitle`/`i18nAria`/`buttonId` the presentation, and an optional
   * `requires` array gates visibility against the dataset's volumeSources.
   *
   * Idempotent: previously generated nodes are removed first, so re-running it
   * (or booting N compare iframes) never duplicates buttons.
   *
   * @param {Object} opts
   * @param {Array<{group:string, container:(HTMLElement|string)}>} opts.groups
   *        ordered cluster mapping (container is an element or a CSS selector)
   * @param {Object} [opts.dataset]  dataset meta, for `requires` predicates
   */
  function buildToolbarButtons(opts = {}) {
    const groups = Array.isArray(opts.groups) ? opts.groups : [];
    const sources = Array.isArray(opts.dataset?.volumeSources) ? opts.dataset.volumeSources : [];
    // `requires` names a volume source kind ('bricks', 'webstack', …) — or
    // 'tracking', satisfied when the dataset carries a cell-tracking block, so a
    // tracking tool hides itself on a timelapse that was never tracked; or
    // 'tracking-surface', satisfied when that block names an exported surface
    // model (tracking.surfacePath), which many tracked timelapses do not have.
    const tracking = opts.dataset?.tracking;
    const hasSource = (kind) => {
      if (kind === 'tracking') return Boolean(tracking && tracking.tracksPath);
      if (kind === 'tracking-surface') return Boolean(tracking && tracking.tracksPath && tracking.surfacePath);
      return sources.some(s => s && s.kind === kind && s.available !== false);
    };

    const containerFor = {};
    const touched = [];
    for (const g of groups) {
      const el = typeof g.container === 'string' ? document.querySelector(g.container) : g.container;
      if (!el) continue;
      // Remove buttons from a previous build (keeps static core chips like navigate).
      el.querySelectorAll('[data-plugin-generated]').forEach(n => n.remove());
      containerFor[g.group] = el;
      touched.push(el);
    }

    // Resolve a toolbar label preferring the plugin's OWN dictionary
    // (plugins.<id>.<key>) and falling back to a platform key (legacy
    // plugin.json values like 'tips.measureDist'), then to a literal
    // fallback. Returns the resolved text plus the key to stamp into
    // data-i18n-* so the label re-translates on a language switch.
    const resolveLabel = (id, key, fallback) => {
      if (!key || typeof I18n === 'undefined' || !I18n.t) {
        return { text: fallback || key || '', attrKey: null };
      }
      const nsKey = `plugins.${id}.${key}`;
      const ns = I18n.t(nsKey);
      if (ns !== nsKey) return { text: ns, attrKey: nsKey };
      const plat = I18n.t(key);
      if (plat !== key) return { text: plat, attrKey: key };
      return { text: fallback || key, attrKey: key };
    };

    for (const meta of listByPlacement('tools')) {
      try {
      const container = containerFor[meta.group];
      if (!container) {
        console.warn(`[PluginRegistry] Tool "${meta.id}" has group "${meta.group}" with no toolbar cluster — button skipped.`);
        continue;
      }

      const btn = document.createElement('button');
      btn.dataset.pluginGenerated = '1';
      // buttonId is plugin-authored: only a plain token that no other element owns.
      if (meta.buttonId && /^[A-Za-z][\w-]*$/.test(String(meta.buttonId)) && !document.getElementById(meta.buttonId)) {
        btn.id = meta.buttonId;
      }

      if (meta.subtype === 'tool') {
        // ToolManager-mux tool (exclusive): wired by ToolManager via [data-tool].
        btn.className = 'btn btn-icon btn-ghost tool-chip';
        btn.dataset.tool = meta.tool || meta.id;
      } else {
        // action / toggle: wired by bindToolbarButtons via [data-plugin-id].
        btn.className = 'btn btn-icon btn-ghost';
        btn.dataset.pluginId = meta.id;
      }

      const titleR = resolveLabel(meta.id, meta.i18nTitle, meta.name || meta.id);
      const ariaR = resolveLabel(meta.id, meta.i18nAria || meta.i18nTitle, titleR.text);
      btn.title = titleR.text;
      btn.setAttribute('aria-label', ariaR.text);
      if (titleR.attrKey) btn.setAttribute('data-i18n-title', titleR.attrKey);
      if (ariaR.attrKey) btn.setAttribute('data-i18n-aria', ariaR.attrKey);

      const icon = document.createElement('i');
      icon.setAttribute('data-lucide', meta.icon || 'square');
      btn.appendChild(icon);

      // Declarative visibility: hide until the dataset offers the required source(s).
      if (Array.isArray(meta.requires) && meta.requires.length && !meta.requires.every(hasSource)) {
        btn.style.display = 'none';
      }

      container.appendChild(btn);
      } catch (err) {
        // One malformed plugin.json must never cost the other plugins their
        // buttons — skip this one, keep building (rule 1.1).
        console.warn(`[PluginRegistry] Toolbar build failed for "${meta && meta.id}":`, err);
      }
    }

    if (touched.length && typeof Utils !== 'undefined' && Utils.renderIcons) Utils.renderIcons(touched);
    if (typeof I18n !== 'undefined' && I18n.translateDOM) I18n.translateDOM();
  }

  // ─── Toolbar Button Binding ───────────────────────────────

  /**
   * Connect toolbar modules to existing HTML buttons via data-plugin-id.
   */
  function bindToolbarButtons() {
    document.querySelectorAll('[data-plugin-id]').forEach(btn => {
      const pluginId = btn.dataset.pluginId;
      const entry = _modules.get(pluginId);
      if (!entry) return;

      const meta = entry.meta;

      btn.addEventListener('click', () => {
        const result = activate(pluginId);
        // Update visual state for toggles (one path with syncToolbarButton, so a
        // host page embedding this one hears about it the same way).
        if (meta.subtype === 'toggle' && result) {
          syncToolbarButton(pluginId, { active: !!result.active, icon: result.icon });
        }
      });
    });
  }

  // ─── Cleanup ──────────────────────────────────────────────

  /**
   * Dispose all modules.
   */
  function disposeAll() {
    for (const [id, entry] of _modules) {
      if (entry.impl && typeof entry.impl.dispose === 'function') {
        try {
          entry.impl.dispose.call(entry.instance || entry.impl);
        } catch (err) {
          console.warn(`[PluginRegistry] dispose failed for "${id}":`, err);
        }
      }
      entry.state = 'disposed';
      if (entry.ctx && entry.ctx.plugin) entry.ctx.plugin.releaseUrls();
    }
    _emit('modules-disposed');
  }

  // ─── Event System ─────────────────────────────────────────

  function on(hook, cb) {
    if (!_hooks.has(hook)) _hooks.set(hook, new Set());
    _hooks.get(hook).add(cb);
    return () => _hooks.get(hook)?.delete(cb);
  }

  function _emit(hook, data) {
    const listeners = _hooks.get(hook);
    if (!listeners) return;
    for (const cb of listeners) {
      try { cb(data); } catch (err) {
        console.warn(`[PluginRegistry] Hook "${hook}" listener error:`, err);
      }
    }
  }

  // ─── Runtime trust revocation ─────────────────────────────
  // An operator approve/revoke bumps the server's trustEpoch. This watcher notices
  // the change in an already-open viewer and tears down a now-revoked SANDBOXED
  // plugin (killing its iframe removes all its capabilities immediately). In-page
  // plugins (bundled/dev/approved-trusted) cannot be un-executed at runtime, so a
  // revocation of those still takes effect on the next reload (server excludes them
  // from discovery) — only the iframe lane supports live teardown.

  async function _revokeCheck() {
    // Bail BEFORE the request, not after. Discovery is the only thing that ever sets
    // _trustEpoch, and api/plugins.php does not emit one — so on a PHP host it stays
    // null for the life of the page and every probe is dead weight by construction.
    // Worse, api/health has no PHP twin, so each one is a 404 in the operator's console
    // every interval, drowning real errors during a 4D playback.
    if (_trustEpoch === null) return;
    let epoch;
    try {
      const h = await (await fetch('api/health', { cache: 'no-store' })).json();
      epoch = h && h.trustEpoch;
    } catch (_) { return; }
    if (typeof epoch !== 'number' || _trustEpoch === null || epoch === _trustEpoch) return;
    // Re-fetch the authoritative vouched set; anything sandboxed and no longer
    // vouched (revoked / made incompatible) is torn down.
    let vouched;
    try {
      const resp = await fetch('api/plugins', { cache: 'no-store' });
      if (!resp.ok) return;
      const data = await resp.json();
      // An error body is not an empty vouched set: only a real list may revoke.
      if (!data || !Array.isArray(data.plugins)) return;
      vouched = new Set(data.plugins.filter(p => p && typeof p.id === 'string').map(p => p.id));
    } catch (_) { return; }
    // Committed only once the vouched set is in hand: a failed second request leaves
    // the epoch unconsumed so the next poll retries instead of losing the revocation.
    _trustEpoch = epoch;
    for (const [id, entry] of _modules) {
      const sandboxed = typeof PluginSandbox !== 'undefined' && PluginSandbox.isSandboxed && PluginSandbox.isSandboxed(id);
      if (sandboxed && !vouched.has(id)) {
        try { PluginSandbox.kill(id, 'revoked'); } catch (_) {}
        _modules.delete(id);
        _quarantine(entry.meta._modPath || id, 'revoked', 'operator revoked approval (torn down live)');
        // Remove its toolbar button (action/toggle → data-plugin-id).
        document.querySelectorAll(`[data-plugin-id="${CSS.escape(id)}"]`).forEach(b => b.remove());
        console.debug(`[PluginRegistry] sandboxed plugin "${id}" revoked — iframe torn down`);
      }
    }
  }

  /** Start watching for live approve/revoke (poll + on tab focus). Idempotent. */
  function startTrustWatch(intervalMs = 8000) {
    if (_trustWatchTimer || typeof PluginSandbox === 'undefined') return;
    // A host that vouched no epoch has no live revocation to watch for; polling it
    // forever cannot ever change anything. Revocation still applies on the next reload.
    if (_trustEpoch === null) return;
    // Only a sandboxed plugin can be torn down live: with none loaded (the usual case, and
    // always so in a Compare panel, which runs four pages at once) the poll is a request
    // every few seconds that can change nothing.
    const sandboxed = (id) => typeof PluginSandbox !== 'undefined' && PluginSandbox.isSandboxed && PluginSandbox.isSandboxed(id);
    if (![..._modules.keys()].some(sandboxed)) return;
    _trustWatchTimer = setInterval(_revokeCheck, intervalMs);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) _revokeCheck(); });
  }

  // ─── Public API ───────────────────────────────────────────

  return {
    discover,
    loadModules,
    hasDeferred,
    loadLazy,
    implement,
    prepareAll,
    initAll,
    activate,
    deactivate,
    getModule,
    getQuarantined,
    listByPlacement,
    listByGroup,
    buildToolbarButtons,
    getWorkspaceState,
    setWorkspaceState,
    resetAll,
    collect,
    ensureNoncedStyle,
    loadVendor,
    syncToolbarButton,
    onToolbarState,
    describeToolbar,
    getSyncState,
    applySyncState,
    CONTEXTS,
    bindToolbarButtons,
    disposeAll,
    startTrustWatch,
    on
  };
})();
