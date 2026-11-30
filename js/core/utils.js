/* ============================================================
   IRIBHM Microscopy Platform — Shared Utilities
   ============================================================
   Helper functions used across the platform.
   ============================================================ */

const Utils = (() => {

  /**
   * Format file size in human-readable form
   * @param {number} bytes
   * @returns {string}
   */
  function _uiLanguage() {
    try {
      return (typeof I18n !== 'undefined' && I18n.getLanguage && I18n.getLanguage()) || 'en';
    } catch (e) {
      return 'en';
    }
  }

  /**
   * A number with a fixed count of decimals in the reader's language ("0,50" in French,
   * "0.50" in English), no digit grouping so the English output matches `toFixed`.
   * '—' for a value that is not finite.
   */
  function formatNumber(value, digits = 1) {
    const n = Number(value);
    if (!Number.isFinite(n)) return '—';
    try {
      return new Intl.NumberFormat(_uiLanguage(), {
        minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false
      }).format(n);
    } catch (e) {
      return n.toFixed(digits);
    }
  }

  /** Unit symbols B / KB / MB / GB / TB in the reader's language: French says o / Ko / Mo / Go / To. */
  function byteUnits() {
    return _uiLanguage().slice(0, 2).toLowerCase() === 'fr'
      ? ['o', 'Ko', 'Mo', 'Go', 'To']
      : ['B', 'KB', 'MB', 'GB', 'TB'];
  }

  function formatFileSize(bytes) {
    if (bytes === 0) return `0 ${byteUnits()[0]}`;
    // EDGE-043: Math.log of a negative/NaN size is NaN and Math.log(Infinity) is
    // Infinity, so the unit index goes out of range and the output degrades to
    // 'NaN undefined'. Reject non-finite/negative sizes, and clamp the index so a
    // value larger than 1 PB still reports in TB rather than indexing past the array.
    if (!Number.isFinite(bytes) || bytes < 0) return '—';
    const units = byteUnits();
    const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
    return formatNumber(bytes / Math.pow(1024, i), i > 0 ? 1 : 0) + ' ' + units[i];
  }

  /**
   * Format a date string to locale
   * @param {string} dateStr - ISO date string or DDMMYYYY
   * @returns {string}
   */
  function formatDate(dateStr) {
    if (!dateStr) return '—';
    dateStr = String(dateStr);
    // Eight digits are DDMMYYYY (the lab's file-name convention) or YYYYMMDD. The two are
    // told apart by digits 5-6: a month (01-12) only in YYYYMMDD, a century (19/20) only in
    // DDMMYYYY, so they never both match.
    if (/^\d{8}$/.test(dateStr) && /^(19|20)\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.test(dateStr)) {
      return `${dateStr.slice(6, 8)}/${dateStr.slice(4, 6)}/${dateStr.slice(0, 4)}`;
    }
    if (/^\d{8}$/.test(dateStr)) {
      const d = dateStr.slice(0, 2);
      const m = dateStr.slice(2, 4);
      const y = dateStr.slice(4, 8);
      return `${d}/${m}/${y}`;
    }
    try {
      const date = new Date(dateStr);
      if (isNaN(date.getTime())) return '—';
      // A date-only string parses as UTC midnight: format it in UTC or it lands a day early west of UTC.
      const opts = { year: 'numeric', month: 'short', day: 'numeric' };
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) opts.timeZone = 'UTC';
      return date.toLocaleDateString(I18n.getLanguage(), opts);
    } catch {
      return dateStr;
    }
  }

  /**
   * Format embryonic stage for display
   * @param {string} stage - e.g. "E75"
   * @returns {string} e.g. "E7.5"
   */
  function formatStage(stage) {
    if (!stage) return '—';
    stage = String(stage);
    const match = stage.match(/^E(\d+)$/i);
    if (!match) return stage;
    return `E${_stageDigitsToDecimal(match[1])}`;
  }

  /**
   * "75" → "7.5", "775" → "7.75", "105" → "10.5", "10" → "10". Stages run from E7 to E18, so
   * the integer part is one digit or two: three or more digits starting with 10-20 carry a
   * two-digit integer part, two digits are a decimal only from 50 up (E75 = 7.5; E10 = 10).
   * The one client-side copy of the rule (formatStage, stageNumber and through it the
   * catalog's stage sort); the pipeline's reference is 4-catalog_generator._parse_stage.
   */
  function _stageDigitsToDecimal(digits) {
    if (digits.length <= 1) return digits;
    if (digits.length === 2) return parseInt(digits, 10) >= 50 ? `${digits[0]}.${digits[1]}` : digits;
    const firstTwo = parseInt(digits.slice(0, 2), 10);
    if (firstTwo >= 10 && firstTwo <= 20) return `${digits.slice(0, 2)}.${digits.slice(2)}`;
    return `${digits[0]}.${digits.slice(1)}`;
  }

  /**
   * Numeric embryonic day of a stage, for ordering: a number is returned as is, "E8.5" is
   * read as written, compact digits ("E75", "E105") follow _stageDigitsToDecimal, so the
   * value is always the one formatStage displays. Anything else is 0.
   * @param {string|number} stage
   * @returns {number}
   */
  function stageNumber(stage) {
    if (typeof stage === 'number') return Number.isFinite(stage) ? stage : 0;
    const match = stage && String(stage).match(/^E(\d+)(?:\.(\d+))?$/i);
    if (!match) return 0;
    if (match[2]) return parseFloat(`${match[1]}.${match[2]}`);
    return parseFloat(_stageDigitsToDecimal(match[1]));
  }

  /**
   * Debounce a function
   * @param {function} fn
   * @param {number} delay - ms
   * @returns {function}
   */
  function debounce(fn, delay = 300) {
    let timer;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  /**
   * Throttle a function
   * @param {function} fn
   * @param {number} limit - ms
   * @returns {function}
   */
  function throttle(fn, limit = 100) {
    let inThrottle = false;
    let pending = null;
    const open = () => {
      if (pending) {
        // The last call made inside the window is not lost: it runs when the window ends.
        const { ctx, args } = pending;
        pending = null;
        fn.apply(ctx, args);
        setTimeout(open, limit);
      } else {
        inThrottle = false;
      }
    };
    return function (...args) {
      if (!inThrottle) {
        fn.apply(this, args);
        inThrottle = true;
        setTimeout(open, limit);
      } else {
        pending = { ctx: this, args };
      }
    };
  }

  /**
   * DEAD-035: shared navbar dropdown toggle (was duplicated verbatim in
   * landing.js and explorer.js). Toggles `.open` on the target dropdown and
   * installs a one-shot outside-click listener that removes itself once it
   * closes the menu — so no listener leaks across repeated toggles.
   * @param {string} id - element id of the dropdown container
   */
  // The open dropdowns and what to unhook when each one closes: one outside-click and one
  // Escape listener per open menu, removed on every way of closing it.
  const _openDropdowns = new Map();

  function _dropdownTrigger(dropdown) {
    return Array.from(dropdown.children || []).find(c => c.tagName === 'BUTTON') || null;
  }

  function _setDropdownOpen(dropdown, open, { restoreFocus = false } = {}) {
    if (open) dropdown.classList.add('open');
    else dropdown.classList.remove('open');
    const trigger = _dropdownTrigger(dropdown);
    // Only the navbar language switcher (data-action trigger) is kept in sync here: other
    // dropdowns (admin) toggle their own class and own their ARIA.
    if (trigger && trigger.getAttribute('data-action') === 'lang-dropdown') {
      trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    if (open) return;
    const teardown = _openDropdowns.get(dropdown);
    if (teardown) {
      _openDropdowns.delete(dropdown);
      teardown();
    }
    if (restoreFocus && trigger && typeof trigger.focus === 'function') trigger.focus();
  }

  function toggleDropdown(id) {
    const dropdown = document.getElementById(id);
    if (!dropdown) return;
    if (dropdown.classList.contains('open')) {
      _setDropdownOpen(dropdown, false);
      return;
    }
    _setDropdownOpen(dropdown, true);

    const onClick = (e) => { if (!dropdown.contains(e.target)) _setDropdownOpen(dropdown, false); };
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      _setDropdownOpen(dropdown, false, { restoreFocus: true });
    };
    // The opening click is still bubbling: attach on the next turn so it does not close it.
    const timer = setTimeout(() => document.addEventListener('click', onClick), 0);
    document.addEventListener('keydown', onKey);
    _openDropdowns.set(dropdown, () => {
      clearTimeout(timer);
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
    });
  }

  /**
   * DEAD-035: close every open navbar dropdown. Shared between the page-level
   * switchLanguage handlers, whose only common step is closing the menus before
   * each page repopulates its own dynamic content.
   */
  function closeDropdowns() {
    document.querySelectorAll('.dropdown').forEach(d => _setDropdownOpen(d, false));
  }

  const _FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), '
    + 'select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  /**
   * Keep keyboard focus inside a modal container while it is open: focus moves in now
   * (`initialFocus`, else the first control, else the container itself), Tab / Shift+Tab
   * wrap around the visible controls, and the returned function releases the trap and puts
   * focus back where it was (when that node is still on the page). Escape stays the
   * caller's: each modal already closes in its own way.
   * @param {HTMLElement} container
   * @param {{ initialFocus?: HTMLElement|null }} [options]
   * @returns {function({restore?: boolean}=):void} release
   */
  function trapFocus(container, { initialFocus = null } = {}) {
    const previous = document.activeElement;
    const focusables = () => Array.from(container.querySelectorAll(_FOCUSABLE))
      .filter(n => n.getClientRects().length > 0);
    const onKeydown = (e) => {
      if (e.key !== 'Tab') return;
      const items = focusables();
      if (!items.length) { e.preventDefault(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!container.contains(active)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeydown, true);
    const start = initialFocus || focusables()[0] || container;
    if (start === container && !container.hasAttribute('tabindex')) container.setAttribute('tabindex', '-1');
    if (typeof start.focus === 'function') start.focus();
    let released = false;
    return function release({ restore = true } = {}) {
      if (released) return;
      released = true;
      document.removeEventListener('keydown', onKeydown, true);
      if (restore && previous && previous !== document.body && previous.isConnected
          && typeof previous.focus === 'function') {
        try { previous.focus(); } catch (_) { /* focus refused: leave it where it is */ }
      }
    };
  }

  /**
   * Build the navbar language switcher from the platform's *discovered*
   * locales (I18n.getAvailableLanguages()) instead of a hardcoded en/fr/es
   * list. Dropping a new lang/<code>.json therefore adds a menu entry with
   * no HTML edit, and a locale the platform does not ship is never offered.
   *
   * Each item shows the locale's flag + native name and calls the page's
   * onSwitch(code) (which forwards to I18n.setLanguage plus any page-local
   * re-render). The active locale is marked. Idempotent: it fully rebuilds
   * the menu, so it can be re-run after a language change.
   *
   * @param {function(string):void} onSwitch  invoked with the chosen code
   * @param {string} [dropdownId='lang-dropdown']
   */
  function populateLanguageMenu(onSwitch, dropdownId = 'lang-dropdown') {
    if (typeof I18n === 'undefined' || !I18n.getAvailableLanguages) return;
    const dropdown = document.getElementById(dropdownId);
    const menu = dropdown && dropdown.querySelector('.dropdown-menu');
    if (!menu) return;

    const trigger = _dropdownTrigger(dropdown);
    if (trigger && trigger.getAttribute('data-action') === 'lang-dropdown') {
      trigger.setAttribute('aria-haspopup', 'true');
      trigger.setAttribute('aria-expanded', dropdown.classList.contains('open') ? 'true' : 'false');
    }

    // Marks the entry of the language now in force (also after an async switch settles).
    const markActive = () => {
      const now = I18n.getLanguage();
      menu.querySelectorAll('.dropdown-item').forEach((item) => {
        const on = item.dataset.lang === now;
        item.classList.toggle('active', on);
        if (on) item.setAttribute('aria-current', 'true');
        else item.removeAttribute('aria-current');
      });
    };

    menu.textContent = '';
    for (const lang of I18n.getAvailableLanguages()) {
      const btn = document.createElement('button');
      btn.className = 'dropdown-item';
      btn.type = 'button';
      btn.dataset.lang = lang.code;
      btn.setAttribute('lang', lang.code);
      const flag = document.createElement('span');
      flag.textContent = lang.flag;
      btn.appendChild(flag);
      btn.appendChild(document.createTextNode(' ' + lang.native));
      btn.addEventListener('click', () => {
        _setDropdownOpen(dropdown, false, { restoreFocus: true });
        if (typeof onSwitch !== 'function') return;
        const result = onSwitch(lang.code);
        // A failed switch still refreshes the highlight, and stays an error for the page.
        if (result && typeof result.then === 'function') {
          result.then(markActive, (err) => { markActive(); throw err; });
        }
        else markActive();
      });
      menu.appendChild(btn);
    }
    markActive();
  }

  /**
   * Create an HTML element with attributes and children
   * @param {string} tag
   * @param {object} attrs
   * @param {...(string|HTMLElement)} children
   * @returns {HTMLElement}
   */
  function el(tag, attrs = {}, ...children) {
    const element = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key === 'class' || key === 'className') {
        element.className = value;
      } else if (key === 'style' && typeof value === 'object') {
        Object.assign(element.style, value);
      } else if (key.startsWith('on') && typeof value === 'function') {
        element.addEventListener(key.slice(2).toLowerCase(), value);
      } else if (key.startsWith('data-')) {
        element.setAttribute(key, value);
      } else {
        element.setAttribute(key, value);
      }
    }
    for (const child of children) {
      if (typeof child === 'string' || typeof child === 'number') {
        element.appendChild(document.createTextNode(String(child)));
      } else if (child instanceof Node) {
        element.appendChild(child);
      }
    }
    return element;
  }

  /**
   * Animated counter
   * @param {HTMLElement} element
   * @param {number} target
   * @param {number} duration - ms
   */
  function animateCounter(element, target, duration = 2000) {
    const start = performance.now();
    const initial = parseInt(element.textContent) || 0;

    function update(now) {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(initial + (target - initial) * eased);
      element.textContent = current.toLocaleString();
      if (progress < 1) requestAnimationFrame(update);
    }
    requestAnimationFrame(update);
  }

  /**
   * Wait for next animation frame (promisified)
   * @returns {Promise<number>}
   */
  function nextFrame() {
    return new Promise(resolve => requestAnimationFrame(resolve));
  }

  /**
   * Sleep
   * @param {number} ms
   * @returns {Promise<void>}
   */
  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Clamp a value between min and max
   */
  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  /**
   * Linear interpolation
   */
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  /**
   * Nearest 1-2-5 × 10ⁿ at or below `target` — a scale-bar length that reads as a
   * round number (1, 2, 5, 10, 20, 50 …). 0 for a target that is not positive.
   */
  function niceScaleLength(target) {
    if (!Number.isFinite(target) || !(target > 0)) return 0;
    const exp = Math.pow(10, Math.floor(Math.log10(target)));
    const m = target / exp;
    return Number(((m >= 5 ? 5 : m >= 2 ? 2 : 1) * exp).toPrecision(3));
  }

  /**
   * A length in µm as a label: "500 µm", "2 mm", "1.5 mm", "0.5 µm" (no trailing zeros).
   */
  function formatMicrons(um) {
    if (!Number.isFinite(um)) return '—';
    const trim = (v) => String(Number(v.toFixed(3)));
    return um >= 1000 ? `${trim(um / 1000)} mm` : `${trim(um)} µm`;
  }

  /**
   * Map a value from one range to another
   */
  function mapRange(value, inMin, inMax, outMin, outMax) {
    return outMin + (outMax - outMin) * ((value - inMin) / (inMax - inMin));
  }

  /**
   * Generate a unique ID
   */
  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  /**
   * Escape text before inserting it into an HTML template.
   */
  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Whether a postMessage event originates from this page's own origin.
   * Cross-panel sync (compare.html ↔ its same-origin viewer iframes) is strictly
   * same-origin, so messages from any other origin must be ignored.
   * @param {MessageEvent} event
   * @returns {boolean}
   */
  function isTrustedMessageOrigin(event) {
    if (!event) return false;
    const here = (typeof window !== 'undefined' && window.location) ? window.location.origin : null;
    return here !== null && event.origin === here;
  }

  /**
   * SEC-012: the targetOrigin for outbound postMessage. Cross-panel sync targets are
   * strictly same-origin (compare.html ↔ its own viewer iframes), so we post to this
   * page's exact origin instead of the wildcard '*' (which would leak study state to
   * any parent that framed the page). Falls back to '*' only outside a browser.
   * @returns {string}
   */
  // ── Dataset types ──────────────────────────────────────────────────────────
  // ONE vocabulary, everywhere: the directory under DATA_WEB/, the first segment
  // of a dataset id, metadata.json "type", plugin.json "dataTypes", the staging
  // id and the admin filters all spell a type the same way.
  //   '3d'        volumes of fixed specimens   DATA_WEB/3d/        viewer.html
  //   '2d'        calibrated photographs       DATA_WEB/2d/        2d.html
  //   'live'      4D timelapse volumes         DATA_WEB/live/      viewer.html
  // Cell tracking is not a type: a tracked timelapse is a 'live' dataset whose
  // metadata carries a `tracking` block, drawn as a layer of the same viewer.
  // What the operator SEES is never hardcoded — see datasetTypeLabel().
  const DATASET_TYPES = ['3d', '2d', 'live'];

  // Types whose bytes stream as 64³ bricks. A '2d' dataset is one photograph:
  // no bricks, no LOD pyramid, no channels.
  const VOLUME_DATASET_TYPES = ['3d', 'live'];

  const _TYPE_PAGE = { '3d': 'viewer.html', '2d': '2d.html', live: 'viewer.html' };
  const _TYPE_ICON = { '3d': 'layers', '2d': 'camera', live: 'video' };
  const _TYPE_GRADIENT = {
    '3d': 'linear-gradient(135deg, #00D2FF22, #0F346044)',
    '2d': 'linear-gradient(135deg, #8B7CFF22, #1A1A2E44)',
    live: 'linear-gradient(135deg, #FFA72622, #16213E44)'
  };

  function isDatasetType(type) { return DATASET_TYPES.indexOf(type) !== -1; }

  /** The type segment of a dataset id ('3d/Foo' → '3d'); null if not a type. */
  function datasetTypeOfId(id) {
    const seg = String(id || '').split('/')[0];
    return isDatasetType(seg) ? seg : null;
  }

  /**
   * Short display name of a type — badges, filter chips, selects, stats.
   * Resolution order:
   *   1. the operator's own name, config/instance.json datasetTypes.<type>.label
   *      (a flat string, or a per-locale object like `specimen`);
   *   2. the translated default types.<type>.label in lang/<code>.json;
   *   3. the type id, so a page that loaded neither InstanceConfig nor I18n
   *      still renders a name instead of an empty badge.
   */
  function datasetTypeLabel(type) { return _typeText(type, 'label'); }

  /** Long display name of a type — the landing page's type cards. */
  function datasetTypeTitle(type) { return _typeText(type, 'title') || _typeText(type, 'label'); }

  function _typeText(type, field) {
    if (!type) return '';
    try {
      if (typeof InstanceConfig !== 'undefined' && InstanceConfig.localized) {
        const v = InstanceConfig.localized(InstanceConfig.get(`datasetTypes.${type}.${field}`));
        if (v) return v;
      }
    } catch (_) { /* fall through to the translated default */ }
    try {
      // I18n.raw, never I18n.t: t() interpolates {type3d}… through
      // InstanceConfig.tokens(), which resolves them right back through here.
      if (typeof I18n !== 'undefined' && I18n.raw) {
        const v = I18n.raw(`types.${type}.${field}`);
        if (v) return v;
      }
    } catch (_) { /* fall through */ }
    return field === 'label' ? type : '';
  }

  /**
   * Fill every [data-dataset-type] (short label) and [data-dataset-type-title]
   * (long title) from the resolved type name — the twin of I18n's [data-i18n]
   * sweep and of InstanceConfig's [data-instance] sweep, for text that is NEITHER
   * a fixed translation NOR a plain config value but the combination of the two.
   * The inline markup stays the pre-script fallback. Called by both triggers
   * (a language switch and a config reload), so a page needs no wiring of its own.
   * @param {ParentNode} [root=document]
   */
  function applyDatasetTypeLabels(root) {
    root = root || (typeof document !== 'undefined' ? document : null);
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('[data-dataset-type]').forEach(el => {
      const v = datasetTypeLabel(el.getAttribute('data-dataset-type'));
      if (v) el.textContent = v;
    });
    root.querySelectorAll('[data-dataset-type-title]').forEach(el => {
      const v = datasetTypeTitle(el.getAttribute('data-dataset-type-title'));
      if (v) el.textContent = v;
    });
  }

  function datasetTypeIcon(type) { return _TYPE_ICON[type] || 'box'; }
  function datasetTypeBadgeClass(type) { return isDatasetType(type) ? `badge-${type}` : 'badge-3d'; }
  function datasetTypeGradient(type) { return _TYPE_GRADIENT[type] || _TYPE_GRADIENT['3d']; }

  /** The page that opens a dataset — takes a dataset record or a bare type. */
  function datasetPage(dataset) {
    const type = (dataset && typeof dataset === 'object') ? dataset.type : dataset;
    return _TYPE_PAGE[type] || 'viewer.html';
  }

  function datasetUrl(dataset) {
    return `${datasetPage(dataset)}?id=${encodeURIComponent(dataset.id)}`;
  }

  // A staged import is read through the admin blob proxy, whose `path` query parameter
  // absorbs the tail: both forms answer `<base>/<relative path>` (or `<base><name>` for
  // the proxy), so every URL built on them works unchanged.
  const STAGING_PREFIX = 'staging:';

  /** Where a dataset's bytes are served from: DATA_WEB/<type>/<folder>, or the blob proxy. */
  function datasetBaseUrl(datasetPath) {
    const p = String(datasetPath || '');
    if (!p.startsWith(STAGING_PREFIX)) return `DATA_WEB/${p}`;
    return `api/upload.php?action=blob&ds=${encodeURIComponent(p.slice(STAGING_PREFIX.length))}&path=`;
  }

  // ─── Plugin-mounted UI ──────────────────────────────────────────────────────
  // A marketplace plugin is not shipped with the page's markup, so it asks the page
  // for a surface: a sidebar section or a floating panel over the canvas. Each page
  // picks the container; these build the node and the handle that owns it, so a
  // plugin written for several pages gets one contract.

  function _pluginDomId(prefix, id) {
    const safe = String(id ?? '').replace(/[^A-Za-z0-9_-]/g, '');
    return safe ? `${prefix}${safe}` : '';
  }

  // Same rule as the admin panel's refreshIcons: an <svg> already drawn for its data-lucide name is kept,
  // anything else (a fresh <i>, or an <svg> whose data-lucide changed) is rebuilt in place.
  function renderIcons(root) {
    try {
      const L = typeof window !== 'undefined' ? window.lucide : null;
      if (!L || typeof L.createIcons !== 'function') return;
      if (Array.isArray(root)) { root.forEach(renderIcons); return; }
      if (!root) root = document;
      if (typeof L.createElement !== 'function' || !L.icons || typeof root.querySelectorAll !== 'function') {
        L.createIcons(root === document ? undefined : { nodes: [root] });
        return;
      }
      const found = Array.from(root.querySelectorAll('[data-lucide]'));
      if (typeof root.getAttribute === 'function' && root.getAttribute('data-lucide') != null) found.unshift(root);
      for (const node of found) {
        const name = node.getAttribute('data-lucide');
        const isSvg = String(node.tagName).toLowerCase() === 'svg';
        const cls = String(node.getAttribute('class') || '').split(/\s+/).filter(Boolean);
        if (isSvg && cls.includes('lucide-' + name)) continue;
        const icon = L.icons[String(name).replace(/(\w)(\w*)(_|-|\s*)/g, (m, a, b) => a.toUpperCase() + b.toLowerCase())];
        if (!icon || !node.parentNode) continue;
        const svg = L.createElement(icon);
        for (const attr of Array.from(node.attributes)) {
          if (attr.name !== 'class') svg.setAttribute(attr.name, attr.value);
        }
        svg.setAttribute('data-lucide', name);
        const kept = cls.filter((c) => c !== 'lucide' && !c.startsWith('lucide-'));
        svg.setAttribute('class', ['lucide', 'lucide-' + name, ...kept].join(' '));
        node.parentNode.replaceChild(svg, node);
      }
    } catch (_) { /* lucide optional */ }
  }

  function _refreshIcons(node) { renderIcons(node); }

  /**
   * A plugin section in a sidebar. def = {id, title, html, hidden, bind(body, handle)};
   * returns {root, section (alias of root), body, setTitle, setHtml, show, hide, remove},
   * null without a container (or without an id when `requireId`). The id is sanitised
   * and prefixed (`idPrefix`); a section the plugin added earlier under the same id is
   * replaced, and an id already held by a node that is not a plugin section is left off.
   */
  function mountPluginSection(container, def = {}, options = {}) {
    const { idPrefix = 'plugin-section-', requireId = true, bodyClass = 'plugin-section-body' } = options;
    if (!container || (requireId && !def.id)) return null;
    const domId = _pluginDomId(idPrefix, def.id);
    if (requireId && !domId) return null;
    const doc = container.ownerDocument || document;
    const previous = domId ? doc.getElementById(domId) : null;
    if (previous && previous.classList.contains('plugin-section')) previous.remove();
    const root = doc.createElement('div');
    root.className = 'panel-section plugin-section';
    if (domId && !doc.getElementById(domId)) root.id = domId;
    const title = doc.createElement('div');
    title.className = 'panel-title';
    const label = doc.createElement('span');
    label.textContent = def.title == null ? '' : String(def.title);
    title.appendChild(label);
    const body = doc.createElement('div');
    body.className = bodyClass;
    body.innerHTML = def.html || '';
    root.appendChild(title);
    root.appendChild(body);
    if (def.hidden) root.hidden = true;
    container.appendChild(root);
    _refreshIcons(root);
    const handle = {
      root, section: root, body,
      setTitle(text) { label.textContent = text == null ? '' : String(text); },
      setHtml(html) { body.innerHTML = html || ''; _refreshIcons(body); },
      show() { root.hidden = false; },
      hide() { root.hidden = true; },
      remove() { root.remove(); }
    };
    if (typeof def.bind === 'function') def.bind(body, handle);
    return handle;
  }

  /**
   * A floating panel over a canvas. def = {id, className, style, html, bind(root, handle)};
   * returns {root, setHtml, show, hide, toggle, isVisible, remove}, null without a
   * container or an id. A panel added earlier under the same id is replaced.
   */
  function mountPluginPanel(container, def = {}) {
    const domId = _pluginDomId('plugin-panel-', def.id);
    if (!container || !domId) return null;
    const doc = container.ownerDocument || document;
    doc.getElementById(domId)?.remove();
    const root = doc.createElement('div');
    root.className = `scientific-panel ${def.className || ''}`.trim();
    root.id = domId;
    if (def.style) root.style.cssText = def.style;
    root.innerHTML = def.html || '';
    container.appendChild(root);
    _refreshIcons(root);
    const handle = {
      root,
      setHtml(html) { root.innerHTML = html || ''; _refreshIcons(root); },
      show() { root.classList.add('visible'); },
      hide() { root.classList.remove('visible'); },
      toggle(force) { return root.classList.toggle('visible', force); },
      isVisible() { return root.classList.contains('visible'); },
      remove() { root.remove(); }
    };
    if (typeof def.bind === 'function') def.bind(root, handle);
    return handle;
  }

  function trustedTargetOrigin() {
    return (typeof window !== 'undefined' && window.location && window.location.origin)
      ? window.location.origin
      : '*';
  }

  // ─── Errors shown to a reader ───────────────────────────────────────────────
  // What reaches the screen is one translated sentence per category; the raw text
  // (URLs, HTTP statuses, parser messages) stays in the console. `null` = silent.
  const _ERROR_TEXT = {
    cancelled: null,
    network: ['app.errNetwork', 'The server could not be reached. Check the connection and try again.'],
    notFound: ['app.errNotFound', 'Some of this dataset\'s files are missing on the server.'],
    access: ['app.errAccess', 'The server refused access to this dataset.'],
    server: ['app.errServer', 'The server ran into a problem. Try again in a moment.'],
    damaged: ['app.errDamaged', 'This dataset\'s files are damaged or incomplete. Its administrator needs to check it.'],
    metadata: ['app.errMetadata', 'This dataset\'s description is invalid.'],
    gpuMemory: ['app.errGpuMemory', 'Not enough GPU memory for this quality. Choose a lower quality or close other tabs.'],
    gpuLost: ['app.errGpuLost', 'The graphics card stopped responding. Reload the page.'],
    webgl: ['viewer.errNoWebgl', 'This browser refused to give the page a 3D (WebGL) context. Restart the browser completely and open the page again; if it persists, check that hardware acceleration is on.'],
    noBricks: ['app.errNoBricks', 'No part of the volume could be loaded at this quality.'],
    readFailed: ['app.errReadFailed', 'Part of the dataset could not be read. Check the connection and try again.'],
    timepoint: ['app.errTimepoint', 'This time point could not be loaded.'],
    busy: ['app.errBusy', 'Another operation is still running. Try again when it has finished.'],
    saveRefused: ['app.errSaveRefused', 'The browser refused to save the file. Choose another location or allow downloads for this site.'],
    diskFull: ['app.errDiskFull', 'There is not enough free disk space to save the file.'],
    unknown: ['app.errUnknown', 'Something went wrong. Try again; if it keeps happening, reload the page.'],
  };

  const _ERROR_CODES = {
    cancelled: 'cancelled', aborted: 'cancelled', ABORTED: 'cancelled', BRICKS_MOUNT_CHANGED: 'cancelled',
    BRICKS_MANIFEST_INVALID: 'damaged', BRICKS_INDEX_INVALID: 'damaged', BRICKS_COLUMN_UNKNOWN: 'damaged',
    BRICKS_HASH_MISMATCH: 'damaged', BRICKS_READ_FAILED: 'damaged', BRICKS_DECODE_FAILED: 'damaged',
    READ_FAILED: 'readFailed',
    BRICKS_RANGE_INVALID: 'server',
    METADATA_INVALID: 'metadata', METADATA_MISSING: 'metadata', DATASET_INVALID: 'metadata',
    SVR_OVER_BUDGET: 'gpuMemory', SVR_ALLOC_FAILED: 'gpuMemory', GPU_MEMORY: 'gpuMemory',
    'gpu-memory': 'gpuMemory', 'vram-budget': 'gpuMemory', 'alloc-failed': 'gpuMemory', budget: 'gpuMemory',
    'context-lost': 'gpuLost', CONTEXT_LOST: 'gpuLost',
    BRICKS_NONE_LOADED: 'noBricks', TIMEPOINT_MISSING: 'timepoint',
    busy: 'busy',
  };

  // Ordered: the first pattern that matches wins. Conservative on purpose — an
  // unrecognised message falls to `unknown`, never to a guessed category.
  const _ERROR_PATTERNS = [
    [/creating WebGL context|WebGL.*(not supported|unavailable|disabled)/i, 'webgl'],
    [/context (was )?lost|CONTEXT_LOST_WEBGL/i, 'gpuLost'],
    [/Insufficient GPU memory|out of GPU memory|SVR_OVER_BUDGET|SVR_ALLOC_FAILED|GL_OUT_OF_MEMORY/i, 'gpuMemory'],
    [/No brick payload/i, 'noBricks'],
    [/No bricks for requested timepoint/i, 'timepoint'],
    [/Failed to fetch|NetworkError|Load failed|network error|ERR_[A-Z_]+|timed out|fetch stalled/i, 'network'],
    [/Unexpected token|Unexpected end of (JSON|input)|is not valid JSON|JSON\.parse/i, 'damaged'],
    [/hash mismatch|Manifest rejected|Invalid brick manifest|index(\.bin)? rejected|bad magic|corrupt|BRICKS_INDEX_/i, 'damaged'],
  ];

  function _categoryForStatus(status) {
    const s = Number(status);
    if (!Number.isFinite(s)) return null;
    if (s === 0) return 'network';
    if (s === 404 || s === 410) return 'notFound';
    if (s === 401 || s === 403) return 'access';
    if (s === 408 || s === 429 || s >= 500) return 'server';
    if (s >= 400) return 'damaged';
    return null;
  }

  /**
   * An error meant for a reader, built where the failure is understood. The message
   * stays technical (logs); the UI reads `i18nKey` through friendlyError.
   */
  function userError(code, key, fallback, detail, params) {
    return Object.assign(new Error(detail || fallback || code), {
      code, i18nKey: key, i18nFallback: fallback, i18nParams: params || null,
    });
  }

  /**
   * err (Error, DOMException, loader result `{ reason, code, status }` or a bare
   * reason string) → `{ category, key, fallback, params, silent, detail }`. `key` /
   * `fallback` are null for a silent category. `options.context === 'save'` reads a
   * SecurityError / NotAllowedError as the browser refusing the file picker.
   */
  function friendlyError(err, options = {}) {
    const isObj = err && typeof err === 'object';
    const name = isObj ? String(err.name || '') : '';
    const code = isObj ? (err.code != null ? String(err.code) : '') : String(err || '');
    const message = isObj ? String(err.message || err.reason || '') : String(err || '');
    const detail = [name && name !== 'Error' ? name : '', code && code !== message ? code : '', message]
      .filter(Boolean).join(': ');
    const build = (category, key, fallback, params) => {
      const known = key ? null : _ERROR_TEXT[category];
      return {
        category,
        key: key || (known ? known[0] : null),
        fallback: fallback || (known ? known[1] : null),
        params: params || {},
        silent: !key && known === null,
        detail,
      };
    };
    if (isObj && typeof err.i18nKey === 'string' && err.i18nKey) {
      return build(err.category || _ERROR_CODES[code] || 'known', err.i18nKey, err.i18nFallback || null, err.i18nParams || null);
    }
    if (name === 'AbortError' || (isObj && (err.cancelled === true || err.stale === true))) return build('cancelled');
    if (code && _ERROR_CODES[code]) return build(_ERROR_CODES[code]);
    if (name === 'QuotaExceededError') return build('diskFull');
    if ((name === 'SecurityError' || name === 'NotAllowedError') && options.context === 'save') return build('saveRefused');
    const byStatus = _categoryForStatus(isObj ? err.status : undefined);
    if (byStatus) return build(byStatus);
    const http = /\bHTTP[\s/]*(\d{3})\b/i.exec(message) || /\bmanifest \((\d{3})\)/i.exec(message);
    if (http) {
      const c = _categoryForStatus(http[1]);
      if (c) return build(c);
    }
    for (const [rx, category] of _ERROR_PATTERNS) {
      if (rx.test(message) || rx.test(code)) return build(category);
    }
    if (name === 'TypeError' && /fetch/i.test(message)) return build('network');
    return build('unknown');
  }

  /** The translated sentence for err ('' when its category is silent). */
  function friendlyErrorText(err, options = {}) {
    const f = friendlyError(err, options);
    if (f.silent || !f.key) return '';
    if (typeof I18n !== 'undefined' && typeof I18n.t === 'function') {
      const text = I18n.t(f.key, f.params);
      if (text && text !== f.key) return text;
    }
    const fallback = f.fallback || _ERROR_TEXT.unknown[1];
    return fallback.replace(/\{([A-Za-z0-9_]+)\}/g, (m, k) => (Object.prototype.hasOwnProperty.call(f.params, k) ? String(f.params[k]) : m));
  }

  return {
    renderIcons,
    formatFileSize,
    formatNumber,
    byteUnits,
    formatDate,
    formatStage,
    stageNumber,
    debounce,
    throttle,
    toggleDropdown,
    closeDropdowns,
    trapFocus,
    populateLanguageMenu,
    el,
    animateCounter,
    nextFrame,
    sleep,
    clamp,
    lerp,
    niceScaleLength,
    formatMicrons,
    mapRange,
    uid,
    escapeHtml,
    isTrustedMessageOrigin,
    trustedTargetOrigin,
    userError,
    friendlyError,
    friendlyErrorText,
    DATASET_TYPES,
    VOLUME_DATASET_TYPES,
    isDatasetType,
    datasetTypeOfId,
    datasetTypeLabel,
    datasetTypeTitle,
    applyDatasetTypeLabels,
    datasetTypeIcon,
    datasetTypeBadgeClass,
    datasetTypeGradient,
    datasetPage,
    datasetUrl,
    datasetBaseUrl,
    mountPluginSection,
    mountPluginPanel
  };
})();
