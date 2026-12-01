/* ============================================================
   IRIBHM Microscopy Platform — Internationalization (i18n)
   ============================================================
   Loads translation JSON files and provides t('key.path')
   lookup. Supports dynamic language switching.

   Two translation scopes share ONE per-language tree:
     • Platform strings      → lang/<code>.json            (top-level keys)
     • Plugin strings         → js/modules/.../<id>/lang/<code>.json
                                merged under  plugins.<id>.<key>

   Because plugin dictionaries live in the same per-language object as
   the platform ones, every existing mechanism (t(), data-i18n*,
   _applyTranslations, the English fallback in t()) works on plugin keys
   with zero special-casing. In particular the per-plugin "missing
   locale → English" rule is automatic: if a plugin ships en+fr but the
   UI is in 'es', _loaded.es.plugins[id] is undefined, so t() falls
   through to _loaded.en.plugins[id] — exactly the desired behaviour.

   The set of *selectable* languages is driven by what the PLATFORM
   ships (lang/*.json), discovered at runtime. A plugin that ships a
   locale the platform lacks simply never gets that locale loaded (it is
   not offered), and a platform locale a plugin lacks falls back to the
   plugin's English — see loadPluginLang / _ensurePluginLang.
   ============================================================ */

const I18n = (() => {
  let _translations = {};
  let _currentLang = 'en';
  let _fallbackLang = 'en';
  let _loaded = {};
  const _listeners = [];

  // Registered plugins awaiting their per-language dictionaries.
  //   id → { path: 'js/modules/<placement>/<id>', langs: string[]|null }
  // `langs` is the explicit list of shipped locales (plugin.json
  // `i18nLanguages`); null means "unknown" → we probe en + current lang
  // tolerantly (a 404 is swallowed, so drop-in authoring still works).
  const _plugins = {};

  // Display metadata for known locales. Adding lang/<code>.json for any
  // code listed here makes it appear in the switcher fully labelled. An
  // unknown code still works (it falls back to an uppercased code + a
  // neutral flag), this table only controls how nicely it is shown.
  const LANG_META = {
    en: { native: 'English',    english: 'English',    flag: '🇬🇧' },
    fr: { native: 'Français',   english: 'French',     flag: '🇫🇷' },
    es: { native: 'Español',    english: 'Spanish',    flag: '🇪🇸' },
    zh: { native: '中文',        english: 'Chinese',    flag: '🇨🇳' },
    de: { native: 'Deutsch',    english: 'German',     flag: '🇩🇪' },
    it: { native: 'Italiano',   english: 'Italian',    flag: '🇮🇹' },
    pt: { native: 'Português',  english: 'Portuguese', flag: '🇵🇹' },
    nl: { native: 'Nederlands', english: 'Dutch',      flag: '🇳🇱' },
    ja: { native: '日本語',      english: 'Japanese',   flag: '🇯🇵' },
    ko: { native: '한국어',      english: 'Korean',     flag: '🇰🇷' },
    ru: { native: 'Русский',    english: 'Russian',    flag: '🇷🇺' },
    ar: { native: 'العربية',     english: 'Arabic',     flag: '🇸🇦', rtl: true },
  };

  // Crash-proof floor: the locales that ship in-repo today. Discovery
  // (endpoint → lang/manifest.json) overrides this when available, so
  // dropping a new lang/<code>.json is picked up without code edits.
  const DEFAULT_LANGS = ['en', 'fr', 'es'];
  const _platformReady = new Set();
  const _languageInflight = new Map();
  let _tokenCache = null;

  // Dictionary codes and plugin ids come from files an operator or a plugin
  // author controls; they become property names of plain objects.
  function _isSafeKey(k) {
    return typeof k === 'string' && k !== '' && k !== '__proto__' && k !== 'constructor' && k !== 'prototype';
  }

  function _storageGet(key) {
    try { return localStorage.getItem(key); } catch (_) { return null; }
  }
  function _storageSet(key, value) {
    try { localStorage.setItem(key, value); } catch (_) { /* blocked or full: the switch still applies for this page */ }
  }
  let _available = DEFAULT_LANGS.slice();

  /**
   * Load a platform language file (idempotent / cached).
   * @param {string} lang - Language code (e.g. 'en', 'fr')
   * @returns {Promise<object|null>} The translations object, or null on failure
   */
  function loadLanguage(lang) {
    // _loaded[lang] can exist as a bare {plugins:{…}} stub (inline plugin
    // dictionaries register before the platform file is read), so "present"
    // is tracked separately from "the platform file was read".
    if (_platformReady.has(lang) && _loaded[lang]) return Promise.resolve(_loaded[lang]);
    if (!_isSafeKey(lang)) return Promise.resolve(null);
    // init() starts a file before discovery ends and asks for it again once the
    // language is chosen: both callers share the one request.
    if (_languageInflight.has(lang)) return _languageInflight.get(lang);
    const pending = _fetchLanguage(lang).finally(() => { _languageInflight.delete(lang); });
    _languageInflight.set(lang, pending);
    return pending;
  }

  async function _fetchLanguage(lang) {
    try {
      const basePath = _getBasePath();
      const resp = await fetch(`${basePath}lang/${lang}.json`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      // Preserve any plugin dictionaries already registered for this lang
      // before the platform file arrived (registration order is not
      // guaranteed relative to setLanguage).
      const existingPlugins = _loaded[lang] && _loaded[lang].plugins;
      if (existingPlugins) data.plugins = Object.assign(data.plugins || {}, existingPlugins);
      _loaded[lang] = data;
      _platformReady.add(lang);
      _tokenCache = null;
      if (lang === _currentLang) _translations = data;
      return data;
    } catch (err) {
      console.warn(`[i18n] Failed to load language "${lang}":`, err);
      return null;
    }
  }

  /**
   * Determine base path relative to current HTML file. Every entry page
   * lives at the repo root, so a relative './' resolves both lang/ and
   * js/modules/ correctly (including inside the compare iframes).
   */
  function _getBasePath() {
    return './';
  }

  // ─── Language discovery ───────────────────────────────────

  /**
   * Normalize one discovery payload to an array of language codes.
   * Accepts ["en","fr"], {languages:[…]}, or [{code:"en"}, …].
   */
  function _normalizeLangList(data) {
    const arr = Array.isArray(data) ? data : data?.languages;
    if (!Array.isArray(arr)) return null;
    const codes = arr
      .map(x => (typeof x === 'string' ? x : x?.code))
      .filter(c => typeof c === 'string' && /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(c));
    return codes.length ? codes : null;
  }

  /**
   * Resolve the platform's available locales with the same hybrid
   * strategy the plugin registry uses for folder discovery:
   *   1. live endpoint   (dev_server.py /api/languages)
   *   2. static manifest (lang/manifest.json — static/PHP hosts)
   *   3. embedded default (DEFAULT_LANGS — crash-proof floor)
   * 'en' is always guaranteed present (it is the fallback locale).
   * @returns {Promise<string[]>}
   */
  async function discoverLanguages() {
    const basePath = _getBasePath();
    // Try the .php route FIRST: it works on both the Python dev server (which
    // routes /api/languages.php) and PHP hosts. The extensionless /api/languages
    // only exists on the Python server, so requesting it first 404s (noisy) on an
    // Apache/PHP deployment before falling through.
    const candidates = ['api/languages.php', 'api/languages', `${basePath}lang/manifest.json`];
    for (const url of candidates) {
      try {
        const resp = await fetch(url, { cache: 'no-store' });
        if (!resp.ok) continue;
        const codes = _normalizeLangList(await resp.json());
        if (codes) {
          if (!codes.includes(_fallbackLang)) codes.unshift(_fallbackLang);
          _available = codes;
          return _available;
        }
      } catch (_) { /* fall through */ }
    }
    _available = DEFAULT_LANGS.slice();
    return _available;
  }

  /**
   * Display descriptor for one locale code.
   * @returns {{code,native,english,flag,rtl}}
   */
  function getLanguageMeta(code) {
    const m = LANG_META[code];
    return {
      code,
      native: m?.native || code.toUpperCase(),
      english: m?.english || code.toUpperCase(),
      flag: m?.flag || '🏳️',
      rtl: !!m?.rtl,
    };
  }

  /**
   * The languages a switcher should offer — exactly the platform's
   * discovered locales (a plugin-only locale is intentionally excluded).
   * @returns {Array<{code,native,english,flag,rtl}>}
   */
  function getAvailableLanguages() {
    return _available.map(getLanguageMeta);
  }

  function isAvailable(code) {
    return _available.includes(code);
  }

  // ─── Plugin translation loading ───────────────────────────

  /**
   * Register a plugin and load its dictionaries for the fallback locale
   * (English, always) plus the active locale. Safe to call repeatedly.
   * @param {string} id          plugin id (matches plugin.json id)
   * @param {string} path        'js/modules/<placement>/<id>'
   * @param {string[]} [langs]   shipped locales (plugin.json i18nLanguages)
   */
  async function loadPluginLang(id, path, langs) {
    if (!id || !path || !_isSafeKey(id)) return;
    _plugins[id] = { path, langs: Array.isArray(langs) ? langs.slice() : null };
    // PERF: fetch the fallback (en) and the active locale concurrently rather
    // than serially. 'en' is always loaded (per-plugin English fallback); the
    // active locale only when it differs.
    await Promise.all([
      _ensurePluginLang(id, _fallbackLang),
      ...(_currentLang !== _fallbackLang ? [_ensurePluginLang(id, _currentLang)] : [])
    ]);
  }

  /**
   * Synchronously register a plugin's translation dictionaries delivered inline
   * (e.g. embedded in the /api/plugins discovery payload), avoiding a per-plugin
   * per-locale network round-trip. Mirrors the graft in _ensurePluginLang. The
   * async loadPluginLang path remains the fallback for hosts that do not inline
   * dictionaries (static manifest / PHP / embedded default).
   *
   * Caller contract: `dicts` MUST include the fallback locale ('en') so the
   * per-plugin English fallback in t() is never missing; `langs` SHOULD match the
   * plugin's shipped locales (plugin.json i18nLanguages) so a later setLanguage
   * makes the same fetch/skip decisions; each dict MUST equal the on-disk file.
   * @param {string} id        plugin id
   * @param {string} path      'js/modules/<placement>/<id>'
   * @param {Object} dicts     { '<code>': {<translations>}, ... }, must contain 'en'
   * @param {string[]} [langs] shipped locales (plugin.json i18nLanguages)
   */
  function registerPluginLang(id, path, dicts, langs) {
    if (!id || !path || !dicts || typeof dicts !== 'object' || !_isSafeKey(id)) return;
    _plugins[id] = { path, langs: Array.isArray(langs) ? langs.slice() : null };
    _tokenCache = null;
    for (const [code, dict] of Object.entries(dicts)) {
      if (!dict || typeof dict !== 'object' || !_isSafeKey(code)) continue;
      _loaded[code] = _loaded[code] || {};
      _loaded[code].plugins = _loaded[code].plugins || {};
      _loaded[code].plugins[id] = dict;
      if (code === _currentLang) _translations = _loaded[_currentLang] || _translations;
    }
  }

  /**
   * Fetch (once) one plugin's dictionary for one locale and graft it into
   * _loaded[lang].plugins[id]. No-ops when the plugin does not ship that
   * locale (declared list) — the English fallback in t() then covers it.
   */
  async function _ensurePluginLang(id, lang) {
    const entry = _plugins[id];
    if (!entry) return;
    // Declared list known and excludes this locale → skip the fetch
    // entirely (avoids 404 noise); t() will fall back to English.
    if (entry.langs && !entry.langs.includes(lang)) return;
    if (_loaded[lang]?.plugins?.[id]) return; // already loaded
    try {
      const resp = await fetch(`${entry.path}/lang/${lang}.json`, { cache: 'no-store' });
      if (!resp.ok) return;
      const data = await resp.json();
      _loaded[lang] = _loaded[lang] || {};
      _loaded[lang].plugins = _loaded[lang].plugins || {};
      _loaded[lang].plugins[id] = data;
      if (lang === _currentLang) _translations = _loaded[_currentLang] || _translations;
    } catch (_) { /* tolerated: plugin simply stays English here */ }
  }

  // ─── Init / switch ────────────────────────────────────────

  /**
   * Initialize i18n with saved preference or browser language.
   * @returns {Promise<void>}
   */
  async function init() {
    const bootSeq = _langSeq;
    const saved = _storageGet('iribhm-lang');
    const browserLang = (navigator.language || 'en').split('-')[0];

    // Neither the English file nor the likely target depends on the discovery
    // answer, so they travel beside it instead of after it. The guess is the
    // saved choice (it was an available locale when it was stored) or a browser
    // language among the locales that ship in-repo; a wrong guess costs one file
    // and is never applied, since the choice below still goes through isAvailable.
    const fallbackReady = loadLanguage(_fallbackLang);
    const guess = _isSafeKey(saved) ? saved : (DEFAULT_LANGS.includes(browserLang) ? browserLang : null);
    if (guess && guess !== _fallbackLang) loadLanguage(guess);

    await discoverLanguages();

    let lang = _fallbackLang;
    if (saved && isAvailable(saved)) lang = saved;
    else if (isAvailable(browserLang)) lang = browserLang;

    await Promise.all([fallbackReady, lang !== _fallbackLang ? loadLanguage(lang) : null]);

    // A saved/target locale whose file failed to load must not strand the
    // UI on a half-applied language — fall back cleanly.
    if (!_platformReady.has(lang)) lang = _fallbackLang;

    // A setLanguage made while the boot was loading is the user's later choice.
    if (bootSeq === _langSeq) {
      _currentLang = lang;
      _translations = _loaded[lang] || _loaded[_fallbackLang] || {};
      _applyDocumentLang();
      _applyTranslations(document);
    } else {
      // The superseding setLanguage may have returned without applying anything
      // (same locale, refused, failed load): show the state as it stands.
      _translations = _loaded[_currentLang] || _loaded[_fallbackLang] || {};
      _applyDocumentLang();
      _applyTranslations(document);
    }

    // A language picked in another document of this origin (the Compare page over
    // its panels, a split-view host over its pane) reaches this one as a `storage`
    // event; follow it so every embedded page speaks the language of its host.
    if (!_storageBound && typeof window !== 'undefined' && window.addEventListener) {
      _storageBound = true;
      window.addEventListener('storage', e => {
        if (e.key !== 'iribhm-lang' || !e.newValue || e.newValue === _currentLang) return;
        setLanguage(e.newValue).catch(err => console.warn('[i18n] cross-document language switch failed:', err));
      });
    }
  }
  let _storageBound = false;

  /**
   * Switch language. Loads the platform file AND every registered
   * plugin's dictionary for the new locale before applying.
   * @param {string} lang - Language code
   * @returns {Promise<void>}
   */
  let _langSeq = 0;
  async function setLanguage(lang) {
    // Taken before the early return: a switch back to the current locale also
    // supersedes a slower switch still loading.
    const seq = ++_langSeq;
    if (lang === _currentLang) return;
    if (!isAvailable(lang)) {
      console.warn(`[i18n] setLanguage("${lang}") ignored — not an available platform locale.`);
      return;
    }
    await loadLanguage(lang);
    if (seq !== _langSeq) return;
    if (!_platformReady.has(lang)) return; // load failed → keep current language

    await Promise.all(Object.keys(_plugins).map(id => _ensurePluginLang(id, lang)));
    if (seq !== _langSeq) return;

    _currentLang = lang;
    _tokenCache = null;
    _translations = _loaded[lang] || _loaded[_fallbackLang] || {};
    _applyDocumentLang();
    _applyTranslations(document);
    _storageSet('iribhm-lang', lang);
    _notify();
  }

  function _applyDocumentLang() {
    document.documentElement.setAttribute('lang', _currentLang);
    document.documentElement.setAttribute('dir', getLanguageMeta(_currentLang).rtl ? 'rtl' : 'ltr');
  }

  /**
   * Get current language
   * @returns {string}
   */
  function getLanguage() {
    return _currentLang;
  }

  // ─── Lookup ───────────────────────────────────────────────

  /**
   * Translate a key path (e.g. 'nav.home', or 'plugins.measure-distance.noMeasure').
   * Falls back to English, then to the key itself.
   * @param {string} key - Dot-separated key path
   * @param {object} [params] - Replacement parameters {count: 5}
   * @returns {string}
   */
  function t(key, params) {
    let value = _resolve(key, _translations);
    if (value === undefined && _loaded[_fallbackLang]) {
      value = _resolve(key, _loaded[_fallbackLang]);
    }
    if (value === undefined) return key;
    // BUG-016: a non-leaf key (e.g. t('nav') where 'nav' is a sub-object) resolves
    // to an object/array; the .replace() below would throw. Treat a non-string
    // resolution like an unresolved key and return the key itself.
    if (typeof value !== 'string') return key;

    // White-label token substitution: every string may reference brand/specimen
    // tokens from the instance config ({brand}, {specimen}, {specimenPlural}, …)
    // so locale files stay domain-neutral. Explicit call-site params win over
    // instance tokens on a name clash. A function replacement avoids $-pattern
    // pitfalls in the replacement value.
    if (value.indexOf('{') === -1) return value;
    const tokens = _instanceTokens();
    return value.replace(/\{([A-Za-z0-9_]+)\}/g, (m, name) => {
      if (params && Object.prototype.hasOwnProperty.call(params, name)) return String(params[name]);
      return Object.prototype.hasOwnProperty.call(tokens, name) ? String(tokens[name]) : m;
    });
  }

  /**
   * Resolve a key WITHOUT white-label token interpolation.
   *
   * t() interpolates {brand}/{specimen}/{type3d}… from InstanceConfig.tokens(),
   * and tokens() asks Utils.datasetTypeLabel() for the default type names, which
   * live in this very dictionary under `types.*`. Reading them through t() would
   * make t() re-enter itself for every translated string, so that one path reads
   * the string raw. Same resolution order as t() (current locale → fallback).
   * @param {string} key
   * @returns {string|undefined} undefined when the key is missing or not a leaf
   */
  function raw(key) {
    let value = _resolve(key, _translations);
    if (value === undefined && _loaded[_fallbackLang]) {
      value = _resolve(key, _loaded[_fallbackLang]);
    }
    return typeof value === 'string' ? value : undefined;
  }

  /**
   * Brand/specimen tokens from the instance config (white-label). Guarded so
   * i18n keeps working if InstanceConfig is absent (e.g. a page that does not
   * load it) — tokens then simply resolve to nothing and any {token} stays literal.
   */
  function _instanceTokens() {
    try {
      if (typeof InstanceConfig !== 'undefined' && InstanceConfig && InstanceConfig.tokens) {
        // tokens() builds ~15 localized strings and resolves the type names back
        // through this dictionary: memoise per (language, config revision).
        const rev = typeof InstanceConfig.revision === 'function' ? InstanceConfig.revision() : 0;
        if (_tokenCache && _tokenCache.lang === _currentLang && _tokenCache.rev === rev) return _tokenCache.map;
        const map = Object.assign({}, InstanceConfig.tokens());
        _tokenCache = { lang: _currentLang, rev, map };
        return map;
      }
    } catch (_) { /* fall through */ }
    return {};
  }

  /**
   * Plugin-scoped lookup: resolve a plugin-local key under plugins.<id>.
   * @param {string} id   plugin id
   * @param {string} key  plugin-local key path
   * @param {object} [params]
   * @returns {string}
   */
  function tp(id, key, params) {
    return t(`plugins.${id}.${key}`, params);
  }

  /**
   * Scoped i18n façade handed to a plugin via ctx.i18n. `t` auto-namespaces
   * to the plugin id, so plugin code calls ctx.i18n.t('noMeasure').
   * @param {string} id  plugin id
   */
  function forPlugin(id) {
    return {
      t: (key, params) => tp(id, key, params),
      getLanguage,
      onLanguageChange,
    };
  }

  /**
   * Resolve a dot-separated path in an object
   */
  function _resolve(key, obj) {
    return key.split('.').reduce((o, k) => (o && o[k] !== undefined ? o[k] : undefined), obj);
  }

  // ─── DOM application ──────────────────────────────────────

  /**
   * Apply translations to all elements with data-i18n attribute, in the whole
   * document or only under `root` (a panel rebuilt after the page was
   * translated — its markup carries the keys but still holds the English
   * fallback text until someone translates it).
   */
  function _applyTranslations(root) {
    const scope = (root && typeof root.querySelectorAll === 'function') ? root : document;
    scope.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      const translated = t(key);
      if (translated !== key) {
        el.textContent = translated;
      }
    });

    // Handle placeholders
    scope.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      const key = el.getAttribute('data-i18n-placeholder');
      const translated = t(key);
      if (translated !== key) {
        el.setAttribute('placeholder', translated);
      }
    });

    // Handle titles/tooltips
    scope.querySelectorAll('[data-i18n-title]').forEach(el => {
      const key = el.getAttribute('data-i18n-title');
      const translated = t(key);
      if (translated !== key) {
        el.setAttribute('title', translated);
      }
    });

    // Handle aria-labels
    scope.querySelectorAll('[data-i18n-aria]').forEach(el => {
      const key = el.getAttribute('data-i18n-aria');
      const translated = t(key);
      if (translated !== key) {
        el.setAttribute('aria-label', translated);
      }
    });

    // Handle innerHTML targets (text containing markup, used sparingly)
    scope.querySelectorAll('[data-i18n-html]').forEach(el => {
      const key = el.getAttribute('data-i18n-html');
      const translated = t(key);
      if (translated !== key) {
        el.innerHTML = translated;
      }
    });

    // Dataset-type names are half translation, half operator setting, so they
    // have no [data-i18n] key — but they DO change with the language (the
    // translated default, and a per-locale custom name). Refresh them here so a
    // language switch never leaves a stale type name behind.
    try {
      if (typeof Utils !== 'undefined' && Utils.applyDatasetTypeLabels) Utils.applyDatasetTypeLabels(scope);
    } catch (_) { /* type labels are cosmetic: never break the translation pass */ }
  }

  /**
   * Register a listener for language changes
   * @param {function} fn - Callback receiving (lang)
   */
  function onLanguageChange(fn) {
    _listeners.push(fn);
    return () => {
      const i = _listeners.indexOf(fn);
      if (i !== -1) _listeners.splice(i, 1);
    };
  }

  function _notify() {
    _listeners.forEach(fn => {
      try { fn(_currentLang); } catch (err) { console.warn('[i18n] listener error:', err); }
    });
  }

  return {
    init,
    t,
    raw,
    tp,
    forPlugin,
    setLanguage,
    getLanguage,
    onLanguageChange,
    loadLanguage,
    loadPluginLang,
    registerPluginLang,
    discoverLanguages,
    getAvailableLanguages,
    getLanguageMeta,
    isAvailable,
    translateDOM: _applyTranslations,
  };
})();
