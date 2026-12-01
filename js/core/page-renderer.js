/* ============================================================
   Lumen3D — Page renderer (white-label page builder)
   ============================================================
   Renders a page authored in the admin "Pages" tab (stored in
   config/pages/<slug>.json) into a container.

   DATA MODEL (v2, Elementor-style):
     source = { sections: [ Section, … ] }
     Section = { id, props:{bg,padY,fullWidth,maxWidth,gap,vAlign,style}, columns:[ Column ] }
     Column  = { id, width(1–12), props:{vAlign,padding,style}, widgets:[ Widget ] }
     Widget  = { id, type, text, props }        // the former "block"

   STYLE OBJECT (v3.1, per widget/column/section — props.style, all optional):
     { color, textGradient, fontSize, fontWeight, lineHeight, letterSpacing, italic, uppercase, align,
       bg, bgImage, overlay, radius, borderWidth, borderColor, borderStyle, shadow, shadowColor, opacity,
       padTop, padRight, padBottom, padLeft, marginTop, marginBottom, marginLeft, marginRight,
       maxWidth, minHeight, hover, hideMobile, hideDesktop, css }
     color (since v1.16.2) accepts a plain color OR a gradient — a gradient is
     painted INTO the glyphs (background-clip:text). textGradient is the legacy
     v1.16.1 separate field, still honored (editor migrates it into color).
     Since v1.18.0: shadow gains a 'glow' preset (soft colored box-shadow) on top
     of sm/md/lg; shadowColor recolors sm/md/lg (keeping their offsets/blur) and
     supplies the glow color. hover ('lift'|'glow'|'zoom') adds a CSS class — no
     inline :hover is possible, so the class + its rule live in css/pages.css
     (styleClasses/applyStyleExtras below). hideMobile/hideDesktop likewise add
     responsive-visibility classes. css is a raw, sanitized inline-CSS escape
     hatch appended after everything else, regardless of which `groups` were
     requested.
   Compiled to sanitized inline CSS by styleCss(style, groups) — groups being
   'text' | 'surface' | 'spacing' | 'size' (hover/hide/css bypass the group
   filter — see styleClasses/applyStyleExtras). The editor (tab-pages.js) writes
   these fields; the edit frame (page-edit-frame.js) reuses sectionCss/
   columnCss/applyStyleExtras below so editor and live page can never drift.

   27 widget types: heading, richtext, image, button, divider, spacer, hero,
   gallery, icon, stat-grid, latest-datasets, html, feature-card, quote,
   accordion, timeline, cta-banner + (v1.18.0) badge, icon-list, profile,
   cite-block + (v1.22.0) tabs, counter, video + (v1.25.0) link-list,
   spec-list, logo-strip — the editorial trio (hairline-ruled link rows,
   label/value rows, contained logo row) that replaces "a grid of cards" as the
   default way to present links, metadata and partners. counter also gained the
   live catalog `source` that stat-grid already had (LIVE_STATS below).

   BACKWARD-COMPAT: a legacy flat source { blocks:[…] } (or a bare array) is
   normalized to a single full-width section with one 12-unit column whose
   widgets are those blocks — so old pages keep rendering (and stop showing a
   blank page). Legacy props (section.bg/padY, column.padding, hero.bg…) are
   still honored; props.style overrides them (appended last). Every field
   introduced by v1.18.0 is optional and defaults to the exact pre-v1.18.0
   markup/CSS — a stored v1.17 doc renders pixel-identical.

   Text fields are LOCALIZED objects ({en, fr, …}); _lv() picks the current
   locale (→ en → first). Rendering is injection-safe: text via textContent
   (the richtext bold/italic/link mini-markup — "**bold**", "*italic*",
   "[link](url)" — is parsed into strong/em/a/text DOM nodes, never innerHTML;
   see _appendRichInline); the "html" widget is
   sanitized; every CSS value flows through _sanitizeCss/_urlCss/_n; every
   widget-authored href flows through _safeHref (refuses javascript:/
   vbscript:/data:). CSS lives in inline styles + var() fallbacks so it renders
   even before the full stylesheet cascade and inside the CSP (no injected
   <style>) — except the small set of hover/visibility rules that genuinely
   need a stylesheet (:hover, @media), which live in the static, CSP-'self'
   css/pages.css. Classic IIFE singleton — bare name PageRenderer.
   ============================================================ */

const PageRenderer = (() => {
  'use strict';

  // Set by the edit frame so the canvas renders (and inline edits start from) the edit locale.
  let _locOverride = null;
  function setLocale(loc) { _locOverride = (typeof loc === 'string' && loc) ? loc : null; }
  function _loc() {
    if (typeof _locOverride === 'string' && _locOverride) return _locOverride;
    try { if (typeof I18n !== 'undefined' && I18n.getLanguage) return I18n.getLanguage(); } catch (_) {}
    return 'en';
  }
  // White-label token substitution ({brand}, {specimen}, {specimenPlural}, …),
  // mirroring I18n.t() so authored widget text and the built-in-page starter
  // templates read the operator's identity instead of a baked-in domain noun —
  // and so the editor iframe shows exactly what the live site renders.
  // One synchronous render pass shares one token map; it is dropped at the end of the
  // task so a later render (language switch, catalog load, new {time}) sees fresh values.
  let _tokCache = null;
  function _tokens() {
    if (_tokCache) return _tokCache;
    // Null-proto map: {constructor}, {toString}, {hasOwnProperty}… must NOT
    // resolve to inherited Object.prototype members (which would render
    // "function Object() { [native code] }" into public page text).
    const tk = Object.create(null);
    try { if (typeof InstanceConfig !== 'undefined' && InstanceConfig.tokens) Object.assign(tk, InstanceConfig.tokens()); } catch (_) {}
    // Page variables (dynamic builtins like {year}/{time} + operator-defined
    // fixed variables) — resolved after the brand tokens so they can win.
    try { if (typeof PageVars !== 'undefined' && PageVars.tokens) Object.assign(tk, PageVars.tokens()); } catch (_) {}
    _tokCache = tk;
    const drop = () => { _tokCache = null; };
    if (typeof queueMicrotask === 'function') queueMicrotask(drop); else Promise.resolve().then(drop);
    return tk;
  }
  function _interp(s) {
    if (typeof s !== 'string' || s.indexOf('{') === -1) return s;
    const tk = _tokens();
    if (!Object.keys(tk).length) return s;
    return s.replace(/\{(\w+)\}/g, (m, k) => (tk[k] != null ? String(tk[k]) : m));
  }
  function _lv(v) {
    let s;
    if (v == null) s = '';
    else if (typeof v === 'string') s = v;
    else if (typeof v === 'object' && !Array.isArray(v)) { const l = _loc(); s = v[l] || v.en || Object.values(v)[0] || ''; }
    else s = String(v);
    return _interp(s);
  }
  function _el(tag, style, text) {
    const e = document.createElement(tag);
    if (style) e.style.cssText = style;
    if (text != null) e.textContent = text;
    return e;
  }
  // Localized "no datasets" placeholder (I18n.t returns the key itself when a
  // string is missing, so fall back to a neutral default).
  function _emptyDatasetsLabel() {
    try {
      if (typeof I18n !== 'undefined' && I18n.t) {
        const s = I18n.t('pages.noDatasetsYet');
        if (s && s !== 'pages.noDatasetsYet') return s;
      }
    } catch (_) {}
    return 'No datasets to show yet.';
  }
  // A translated key, or `fallback` when the key is missing (I18n.t returns the key itself).
  function _tr(key, fallback) {
    try {
      if (typeof I18n !== 'undefined' && I18n.t) {
        const s = I18n.t(key);
        if (s && s !== key) return s;
      }
    } catch (_) {}
    return fallback;
  }
  // Coalesce the per-widget Lucide passes into ONE document scan per frame: a
  // content-rich page used to queue ~1 setTimeout+DOM-scan per icon-bearing
  // widget. createIcons() rebuilds every [data-lucide] in the document (it ignores
  // `nodes`), so a single global pass after the tree is built covers every widget.
  let _iconTimer = null;
  function _scheduleIcons() {
    if (_iconTimer) return;
    _iconTimer = setTimeout(() => { _iconTimer = null; try { if (window.lucide && window.lucide.createIcons) lucide.createIcons(); } catch (_) {} }, 0);
  }
  // Are we rendering inside the visual editor? (page-edit-frame sets this.) A
  // widget that throws should degrade to nothing on a LIVE page, but stay a
  // visible, selectable, fixable placeholder while editing.
  function _editMode() { try { return !!(document.body && document.body.dataset && document.body.dataset.editing); } catch (_) { return false; } }
  // `kind` is 'unknown' (no renderer for the type) or 'error' (the renderer threw).
  // The exception itself goes to the console, never into the page.
  function _errorBox(w, kind) {
    const box = _el('div', 'margin:0 0 10px');
    const inner = _el('div', 'padding:12px 14px;border:1px dashed var(--color-danger,#e5484d);border-radius:8px;' +
      'color:var(--color-danger,#e5484d);font-size:12px;background:color-mix(in srgb,var(--color-danger,#e5484d) 8%,transparent)');
    const reason = kind === 'unknown'
      ? _tr('pages.widgetUnknown', 'Unknown widget type: remove it or pick another.')
      : _tr('pages.widgetError', 'This widget could not be drawn: check its settings or remove it.');
    inner.textContent = '⚠ ' + ((w && w.type) || 'widget') + ' — ' + reason;
    box.appendChild(inner);
    return box;
  }
  // The page background. --bg-base is defined by no theme: it stays a widget-level
  // override hook (pages carry `--bg-base: …` in their custom CSS) and otherwise
  // falls back to the theme's real page background, so light and dark both resolve.
  const BG_PAGE = 'var(--bg-base, var(--bg-body,#0d0d1a))';
  // The editor's "site background" swatch used to write a bare var(--bg-base),
  // which resolved to nothing in either theme; stored values read it as BG_PAGE.
  function _legacyTokens(s) { return s.replace(/var\(\s*--bg-base\s*\)/g, 'var(--bg-base, var(--bg-body))'); }
  // One CSS *value* (color, gradient, …) — never a declaration: strip anything
  // that could close the property or smuggle extra ones in. 400 chars leaves
  // room for a 3-stop gradient whose stops are color-mix(...)-wrapped var()s.
  function _sanitizeCss(v) { return _legacyTokens(String(v == null ? '' : v).replace(/[<>;{}]/g, '').replace(/expression\s*\(/gi, '').slice(0, 400)); }
  function _urlCss(u) { return String(u == null ? '' : u).replace(/["'\\<>;{}()]/g, '').slice(0, 500); }
  // A raw CSS *block* (props.style.css power-user escape hatch) — unlike
  // _sanitizeCss this legitimately contains `;` (it separates declarations),
  // so only the genuinely dangerous constructs are stripped.
  function _sanitizeCssBlock(v) {
    return _legacyTokens(String(v == null ? '' : v)
      .replace(/[<>{}]/g, '')
      .replace(/expression\s*\(/gi, '')
      .replace(/javascript\s*:/gi, '')
      .slice(0, 600));
  }
  // Anchor href guard for widget-authored links: never let a javascript:/
  // vbscript:/data: URI reach an href. Used by the link-accepting fields
  // introduced/extended in v1.18.0 (richtext inline links, icon-list items,
  // feature-card card-level href, quote.link). '' means "don't render this
  // link" (callers fall back to plain text).
  // Allowlist, evaluated the way the URL parser reads the value: it drops ASCII
  // tab/newline anywhere and leading C0 controls/spaces, so `java\tscript:` and
  // `\u0001javascript:` are `javascript:` once navigated. Those characters (and the
  // invisible Unicode ones) are removed BEFORE the scheme is read. A value with no
  // scheme is a relative URL and passes.
  const _SAFE_SCHEMES = new Set(['http', 'https', 'mailto', 'tel']);
  function _schemeOf(u) {
    const flat = String(u == null ? '' : u).replace(/[\u0000-\u0020\u007f-\u009f\u00ad\u200b-\u200f\u2028\u2029\u2060\ufeff]/g, '');
    const m = /^([a-z][a-z0-9+.\-]*):/i.exec(flat);
    return m ? m[1].toLowerCase() : '';
  }
  function _safeHref(u) {
    const s = String(u == null ? '' : u).trim();
    if (!s) return '';
    const scheme = _schemeOf(s);
    return (scheme === '' || _SAFE_SCHEMES.has(scheme)) ? s : '';
  }
  // Same guard, but with a default for widgets that always render an anchor
  // (button/hero-CTA/cta-banner/feature-card link): an empty or dangerous href
  // collapses to '#' instead of reaching the DOM raw. Every authored href in the
  // renderer must pass through _safeHref/_hrefOr — no exceptions.
  function _hrefOr(u, dflt) { return _safeHref(u) || (dflt == null ? '#' : dflt); }
  const ALIGN = (a) => (a === 'center' || a === 'right' ? a : 'left');
  // Numeric style field: ''/null/undefined → unset (null); else clamped number.
  function _n(v, min, max) {
    if (v === '' || v == null || typeof v === 'boolean') return null;
    const x = +v;
    if (isNaN(x)) return null;
    return Math.max(min, Math.min(max, x));
  }

  // ── HTML widget sanitizer: an ALLOWLIST ──────────────────────────────────────
  // Only the listed elements and attributes survive. An element that is not listed
  // is unwrapped (its text stays); the ones that can execute or restyle the page
  // are removed with their content. Elements outside the HTML namespace (SVG,
  // MathML — mutation-XSS and style-injection carriers) are always removed.
  const _XHTML_NS = 'http://www.w3.org/1999/xhtml';
  const _HTML_ALLOW = new Set([
    'a', 'abbr', 'b', 'bdi', 'bdo', 'blockquote', 'br', 'caption', 'cite', 'code', 'col', 'colgroup', 'dd', 'del',
    'details', 'dfn', 'div', 'dl', 'dt', 'em', 'figcaption', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i',
    'img', 'ins', 'kbd', 'li', 'mark', 'ol', 'p', 'pre', 'q', 's', 'samp', 'small', 'span', 'strong', 'sub', 'summary',
    'sup', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'time', 'tr', 'u', 'ul', 'var', 'wbr',
    'section', 'article', 'aside', 'header', 'footer', 'nav', 'main', 'center', 'font', 'big', 'tt', 'strike',
    'video', 'audio', 'source', 'track',
  ]);
  const _HTML_DROP = new Set([
    'script', 'style', 'iframe', 'frame', 'frameset', 'object', 'embed', 'applet', 'link', 'meta', 'base', 'form',
    'input', 'button', 'select', 'option', 'optgroup', 'textarea', 'template', 'noscript', 'svg', 'math', 'title',
    'head', 'canvas', 'dialog', 'slot', 'portal', 'xmp', 'plaintext', 'listing',
  ]);
  // `id` stays: in-page anchors (`<a href="#methods">`) need their targets, and the
  // platform's singletons are lexical globals that named access cannot shadow.
  const _ATTR_GLOBAL = new Set(['id', 'class', 'title', 'lang', 'dir', 'role', 'style', 'align', 'valign']);
  const _ATTR_BY_TAG = {
    a: ['href', 'target', 'rel', 'hreflang'],
    img: ['src', 'alt', 'width', 'height', 'loading', 'decoding'],
    td: ['colspan', 'rowspan', 'headers'], th: ['colspan', 'rowspan', 'headers', 'scope', 'abbr'],
    col: ['span'], colgroup: ['span'], ol: ['start', 'reversed', 'type'], li: ['value'],
    time: ['datetime'], del: ['datetime', 'cite'], ins: ['datetime', 'cite'], blockquote: ['cite'], q: ['cite'],
    details: ['open'], font: ['color', 'size', 'face'],
    table: ['border', 'width', 'cellpadding', 'cellspacing'],
    video: ['src', 'poster', 'controls', 'autoplay', 'muted', 'loop', 'playsinline', 'preload', 'width', 'height'],
    audio: ['src', 'controls', 'autoplay', 'muted', 'loop', 'preload'],
    source: ['src', 'type', 'media'], track: ['src', 'kind', 'srclang', 'label', 'default'],
  };
  const _DATA_IMG = /^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]*$/i;

  // A style attribute is kept declaration by declaration. Anything that can lift
  // the content out of its box (fixed/sticky, z-index), load active content, or
  // hide behind a CSS escape is dropped.
  function _cleanInlineStyle(v) {
    const raw = String(v == null ? '' : v);
    if (/[\\<>{}]|\/\*|@import|expression\s*\(|behavio(?:u)?r\s*:|-moz-binding/i.test(raw)) return '';
    return raw.split(';').map((d) => d.trim()).filter((d) => {
      if (!d) return false;
      const i = d.indexOf(':');
      if (i < 1) return false;
      const prop = d.slice(0, i).trim().toLowerCase();
      const val = d.slice(i + 1).trim().toLowerCase();
      if (prop === 'z-index' || prop === 'behavior') return false;
      if (prop === 'position' && /fixed|sticky/.test(val)) return false;
      if (/url\s*\(/.test(val)) {
        const m = /url\s*\(\s*(['"]?)([^'")]*)\1\s*\)/.exec(val);
        if (!m) return false;
        const sch = _schemeOf(m[2]);
        if (sch !== '' && sch !== 'http' && sch !== 'https') return false;
      }
      return true;
    }).join('; ');
  }

  function _cleanAttrs(el, tag) {
    const allowed = _ATTR_BY_TAG[tag] || [];
    [...el.attributes].forEach((a) => {
      const n = a.name.toLowerCase();
      let keep = _ATTR_GLOBAL.has(n) || allowed.includes(n) || n.startsWith('aria-') || /^data-[a-z0-9_.:-]+$/.test(n);
      if (keep && (n === 'href' || n === 'cite')) keep = _safeHref(a.value) !== '';
      if (keep && (n === 'src' || n === 'poster')) {
        const sch = _schemeOf(a.value);
        keep = sch === '' || sch === 'http' || sch === 'https' || _DATA_IMG.test(a.value.trim());
      }
      if (keep && n === 'style') {
        const css = _cleanInlineStyle(a.value);
        if (css) el.setAttribute('style', css); else keep = false;
      }
      if (keep && n === 'target' && !/^_(blank|self)$/.test(a.value)) keep = false;
      if (!keep) el.removeAttribute(a.name);
    });
    // Any target=_blank link the author leaves in gets tab-nabbing protection.
    if (el.hasAttribute('target')) el.setAttribute('rel', 'noopener noreferrer');
  }

  function _cleanChildren(parent) {
    [...parent.childNodes].forEach((node) => {
      if (node.nodeType === 3) return;                       // text
      if (node.nodeType !== 1) { node.remove(); return; }    // comments, processing instructions
      const tag = node.localName;
      if (node.namespaceURI !== _XHTML_NS || _HTML_DROP.has(tag)) { node.remove(); return; }
      if (!_HTML_ALLOW.has(tag)) { _cleanChildren(node); node.replaceWith(...node.childNodes); return; }
      _cleanAttrs(node, tag);
      _cleanChildren(node);
    });
  }

  function _sanitizeHtml(html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = String(html || '');
    _cleanChildren(tpl.content);
    return tpl.innerHTML;
  }

  // ── Generic style engine (widgets, columns, sections) ──────────────────────
  // off/c split so shadowColor can recolor a preset while keeping its offsets/
  // blur (see styleCss 'surface' group below).
  const SHADOWS = {
    sm: { off: '0 1px 3px', c: 'rgba(0,0,0,.25)' },
    md: { off: '0 4px 16px', c: 'rgba(0,0,0,.28)' },
    lg: { off: '0 14px 36px', c: 'rgba(0,0,0,.38)' },
  };
  const BORDER_STYLES = ['solid', 'dashed', 'dotted'];

  // Text fill from a single value: a gradient paints INTO the glyphs
  // (background-clip:text + transparent color), anything else is a plain color.
  // Guarded — a non-gradient as background-image would be an invalid
  // declaration and color:transparent would blank the text.
  function _isGradientFill(v) { return /^(linear|radial|conic)-gradient\(/i.test(String(v == null ? '' : v).trim()); }
  function _textFillCss(v) {
    const s = String(v == null ? '' : v).trim();
    if (!s) return '';
    if (_isGradientFill(s)) {
      return `background-image:${_sanitizeCss(s)};-webkit-background-clip:text;background-clip:text;color:transparent;`;
    }
    return `color:${_sanitizeCss(s)};`;
  }
  // background-clip:text paints across the element BOX, so a full-width block
  // keeps the gradient centered on the box even when the text is aligned left
  // or right. Shrink the box onto the text and reposition it with margins.
  function _gradFitCss(align) {
    return 'width:fit-content;max-width:100%;' +
      (align === 'center' ? 'margin-left:auto;margin-right:auto;'
        : align === 'right' ? 'margin-left:auto;margin-right:0;'
        : 'margin-left:0;margin-right:auto;');
  }

  function styleCss(st, groups) {
    if (!st || typeof st !== 'object') return '';
    const has = (g) => !groups || groups.indexOf(g) !== -1;
    let c = '';
    if (has('text')) {
      // st.color accepts a plain color OR a gradient (painted into the glyphs).
      // st.textGradient is the legacy v1.16.1 field — still honored (it used to
      // win over color, and _textFillCss keeps that precedence).
      const fill = (st.textGradient && String(st.textGradient).trim()) || st.color;
      if (fill) c += _textFillCss(fill);
      const fs = _n(st.fontSize, 8, 220); if (fs != null) c += `font-size:${fs}px;`;
      const fw = _n(st.fontWeight, 100, 900); if (fw != null) c += `font-weight:${fw};`;
      const lh = _n(st.lineHeight, 0.7, 4); if (lh != null) c += `line-height:${lh};`;
      const ls = _n(st.letterSpacing, -5, 40); if (ls != null && ls !== 0) c += `letter-spacing:${ls}px;`;
      if (st.italic) c += 'font-style:italic;';
      if (st.uppercase) c += 'text-transform:uppercase;';
      if (st.align) c += `text-align:${ALIGN(st.align)};`;
    }
    if (has('surface')) {
      if (st.bg) c += `background:${_sanitizeCss(st.bg)};`;
      if (st.bgImage) c += `background-image:url("${_urlCss(st.bgImage)}");background-size:cover;background-position:center;`;
      const r = _n(st.radius, 0, 300); if (r != null) c += `border-radius:${r}px;`;
      const bw = _n(st.borderWidth, 0, 24);
      if (bw) c += `border:${bw}px ${BORDER_STYLES.includes(st.borderStyle) ? st.borderStyle : 'solid'} ${_sanitizeCss(st.borderColor || 'var(--border-subtle,#2a2a3a)')};`;
      if (st.shadow === 'glow') {
        const gc = st.shadowColor ? _sanitizeCss(st.shadowColor) : 'color-mix(in srgb, var(--color-primary,#00A654) 35%, transparent)';
        c += `box-shadow:0 8px 24px ${gc};`;
      } else if (SHADOWS[st.shadow]) {
        const sh = SHADOWS[st.shadow];
        c += `box-shadow:${sh.off} ${st.shadowColor ? _sanitizeCss(st.shadowColor) : sh.c};`;
      }
      const op = _n(st.opacity, 0, 100); if (op != null && op < 100) c += `opacity:${op / 100};`;
    }
    if (has('spacing')) {
      const MAP = { padTop: 'padding-top', padRight: 'padding-right', padBottom: 'padding-bottom', padLeft: 'padding-left', marginTop: 'margin-top', marginBottom: 'margin-bottom', marginLeft: 'margin-left', marginRight: 'margin-right' };
      for (const k in MAP) {
        const v = _n(st[k], k.indexOf('margin') === 0 ? -200 : 0, 500);
        if (v != null) c += `${MAP[k]}:${v}px;`;
      }
    }
    if (has('size')) {
      const mw = _n(st.maxWidth, 40, 1920); if (mw != null) c += `max-width:${mw}px;margin-left:auto;margin-right:auto;`;
      const mh = _n(st.minHeight, 0, 1600); if (mh != null) c += `min-height:${mh}px;`;
    }
    // Power-user raw CSS: group-independent (applied regardless of `groups`).
    if (st.css) {
      const cc = _sanitizeCssBlock(st.css);
      if (cc) c += cc;
    }
    return c;
  }

  // Hover/visibility can only be expressed with :hover / @media, which inline
  // styles can't do — these become classes resolved by the static css/pages.css.
  function styleClasses(st) {
    const classes = [];
    if (!st || typeof st !== 'object') return classes;
    if (st.hover === 'lift' || st.hover === 'glow' || st.hover === 'zoom') classes.push('pr-hov-' + st.hover);
    if (st.hideMobile) classes.push('pr-hide-mobile');
    if (st.hideDesktop) classes.push('pr-hide-desktop');
    return classes;
  }
  // Applies styleClasses() to `node` plus the inline --pr-glow custom property
  // the 'glow' hover class reads. Called on the WIDGET ROOT node (renderWidget),
  // and on the section/column root nodes (renderSection/renderColumn) — the
  // edit frame calls this too, on the section/column nodes it builds itself.
  function applyStyleExtras(node, st) {
    if (!node || !st || typeof st !== 'object') return;
    const classes = styleClasses(st);
    if (classes.length) node.classList.add(...classes);
    if (st.hover === 'glow') {
      const gc = st.shadowColor ? _sanitizeCss(st.shadowColor) : 'color-mix(in srgb, var(--color-primary,#00A654) 35%, transparent)';
      node.style.setProperty('--pr-glow', gc);
    }
  }

  // Tint layer over a bgImage/bg (style.overlay) — DOM, not CSS, so it needs a
  // positioned parent; consumers (section, hero) set position:relative.
  function overlayNode(st) {
    if (!st || typeof st !== 'object' || !st.overlay) return null;
    const r = _n(st.radius, 0, 300);
    return _el('div', `position:absolute;inset:0;pointer-events:none;background:${_sanitizeCss(st.overlay)};${r != null ? `border-radius:${r}px;` : ''}`);
  }

  // Live catalog counters, shared by stat-grid and counter: widget-facing source
  // name → Catalog.getStats() field. Returns null when the source isn't live or
  // the catalog isn't available, so callers fall back to their authored value.
  const LIVE_STATS = { datasetCount: 'totalDatasets', specimenCount: 'totalEmbryos', cellCount: 'totalCells', regionCount: 'totalRegions' };
  function _liveStat(source) {
    if (!LIVE_STATS[source]) return null;
    try {
      if (typeof Catalog !== 'undefined' && Catalog.getStats) {
        const s = Catalog.getStats();
        if (s) return s[LIVE_STATS[source]] ?? 0;
      }
    } catch (_) {}
    return null;
  }

  // Gallery automatic columns. `fit` tracks of ≥ GALLERY_MIN_TRACK px fit the
  // measured width (what auto-fill would draw). Returns 0 when the n images fit
  // on one row (auto-fill kept), else a column count c ≤ fit for n images: the
  // largest even split (n % c = 0) that keeps at least half the tracks, else the
  // largest c whose last row holds more than one image, else fit (n = 7 on 3
  // tracks has no layout without a lone image).
  const GALLERY_MIN_TRACK = 160;
  function galleryColumns(n, fit) {
    n = Math.max(0, Math.floor(+n) || 0);
    fit = Math.max(1, Math.floor(+fit) || 1);
    if (n <= fit) return 0;
    if (fit === 1) return 1;
    for (let c = fit; c >= Math.ceil(fit / 2); c--) if (n % c === 0) return c;
    for (let c = fit; c >= 2; c--) if (n % c !== 1) return c;
    return fit;
  }

  // ── Shared widget-rendering helpers ─────────────────────────────────────────
  // richtext mini-markup — **bold**, *italic*, [text](url) — parsed and built
  // as DOM nodes (never innerHTML). Plain text with no markup produces exactly
  // one text node, matching the pre-v1.18.0 textContent assignment byte-for-byte.
  const _RICH_RE = /\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\(([^)]+)\)/g;
  function _appendRichInline(container, text, linkCss) {
    _RICH_RE.lastIndex = 0;
    let last = 0, m;
    while ((m = _RICH_RE.exec(text))) {
      if (m.index > last) container.appendChild(document.createTextNode(text.slice(last, m.index)));
      if (m[1] !== undefined) container.appendChild(_el('strong', '', m[1]));
      else if (m[2] !== undefined) container.appendChild(_el('em', '', m[2]));
      else {
        const href = _safeHref(m[4]);
        if (href) { const a = document.createElement('a'); a.href = href; a.textContent = m[3]; if (linkCss) a.style.cssText = linkCss; container.appendChild(a); }
        else container.appendChild(document.createTextNode(m[3]));
      }
      last = _RICH_RE.lastIndex;
    }
    if (last < text.length) container.appendChild(document.createTextNode(text.slice(last)));
  }

  // Links of the text widgets (richtext, spec-list, icon-list) are coloured by
  // --color-accent, a cyan chosen for the dark theme (1.8:1 on white). Their root
  // carries LINKS_CLASS: in the light theme css/pages.css points --color-accent at
  // --color-accent-text (themes.css, ≥ 4.5:1) on that element. An inline
  // `--color-accent: …` in the widget's custom CSS outranks the class, so pages
  // that set their own accent keep it. props.linkColor colours the links directly.
  const LINKS_CLASS = 'pr-links';
  function _linkCss(p) { return p && p.linkColor ? _textFillCss(p.linkColor) : ''; }

  // feature-card media box: icon | image | monogram | none. `compact` selects
  // the fixed 64×64 sizing used by the horizontal (props.layout:'h') layout;
  // compact=false is the 'v' layout / legacy default, whose card is a flex
  // column: the media never shrinks there, and the inline icon badge sits in a
  // block of its own, the line box the block card used to give it (same height,
  // placed by the card's text-align).
  function _featureMedia(p, compact) {
    const media = p.media || 'icon';
    if (media === 'none') return null;
    const mb = compact ? '' : 'margin-bottom:14px;';
    const flexRule = 'flex:0 0 auto;';
    if (media === 'image') {
      if (!p.img) return null;
      const imgH = _n(p.imgH, 20, 800) || 96;
      const img = document.createElement('img');
      img.src = p.img; img.alt = ''; img.loading = 'lazy';
      if (p.plateBg) {
        const plateH = compact ? 64 : imgH + 32;
        const plate = _el('div', `${compact ? 'width:64px;' : 'width:100%;'}height:${plateH}px;border-radius:14px;display:flex;align-items:center;justify-content:center;padding:${compact ? '6px' : '16px'};box-sizing:border-box;${mb}${flexRule}background:${_sanitizeCss(p.plateBg)}`);
        img.style.cssText = 'max-height:100%;max-width:100%;object-fit:contain';
        plate.appendChild(img);
        return plate;
      }
      const h = compact ? 64 : imgH;
      img.style.cssText = `${compact ? 'width:64px;' : 'width:100%;'}height:${h}px;object-fit:cover;border-radius:14px;${mb}${flexRule}display:block`;
      return img;
    }
    if (media === 'monogram') {
      return _el('div', `${compact ? 'width:64px;' : 'width:100%;'}height:${compact ? 64 : 96}px;border-radius:14px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:1.5rem;letter-spacing:.06em;${mb}${flexRule}` +
        `background:${p.monoBg ? _sanitizeCss(p.monoBg) : 'linear-gradient(135deg, var(--color-primary,#00A654), var(--color-accent,#00D2FF))'};color:${p.monoColor ? _sanitizeCss(p.monoColor) : '#fff'}`,
        String(p.monogram || '').slice(0, 4));
    }
    // icon (default)
    const iconName = String(p.icon || '').replace(/[^a-z0-9-]/gi, '').slice(0, 60);
    if (!iconName) return null;
    const isz = _n(p.iconSize, 12, 120) || 34;
    const dim = compact ? 64 : isz + 26;
    const badge = _el('div', `display:inline-flex;align-items:center;justify-content:center;width:${dim}px;height:${dim}px;${mb}${flexRule}` +
      `border-radius:${p.iconShape === 'square' ? '12px' : '50%'};` +
      `background:${p.iconBg ? _sanitizeCss(p.iconBg) : 'color-mix(in srgb, var(--color-primary,#00A654) 14%, transparent)'};`);
    const i = document.createElement('i');
    i.setAttribute('data-lucide', iconName);
    i.style.cssText = `width:${isz}px;height:${isz}px;color:${p.iconColor ? _sanitizeCss(p.iconColor) : 'var(--color-primary,#00A654)'}`;
    badge.appendChild(i);
    if (compact) return badge;
    const line = _el('div', flexRule);
    line.appendChild(badge);
    return line;
  }

  // ── Widget renderers (the former block renderers; type names unchanged) ─────
  const RENDERERS = {
    heading(b) {
      const lvl = Math.min(4, Math.max(1, +(b.props?.level) || 2));
      return _el('h' + lvl, `text-align:${ALIGN(b.props?.align)};margin:0 0 12px;line-height:1.25`, _lv(b.text));
    },
    richtext(b) {
      const st = (b.props && b.props.style) || null;
      const align = ALIGN(b.props?.align);
      const wrap = _el('div', `text-align:${align}`);
      // The text style group must land on the PARAGRAPHS, not just the wrapper:
      // base.css pins `p { color; line-height }`, and an explicit rule beats an
      // inherited value — so a style.color set on the widget never reached the
      // text (same failure mode as the hero-title bug documented above). The raw
      // `css` escape hatch is stripped from the copy so it isn't applied once
      // per paragraph on top of the widget root.
      let pText = '';
      let gradFit = '';
      if (st) {
        const noRaw = Object.assign({}, st); delete noRaw.css;
        pText = styleCss(noRaw, ['text']);
        if (_isGradientFill(st.textGradient || st.color)) gradFit = _gradFitCss(ALIGN(st.align || align));
      }
      // props.markup opts INTO the inline mini-markup. It defaults off because
      // stored text predating v1.18.0 may legitimately contain asterisks (a
      // figure legend like "* p<0.05, ** p<0.01" would silently lose them), so
      // only content authored against the parser gets parsed. The editor sets
      // markup:true on newly created richtext widgets.
      const markup = !!(b.props && b.props.markup);
      const linkCss = _linkCss(b.props);
      wrap.classList.add(LINKS_CLASS);
      _lv(b.text).split(/\n{2,}/).forEach((para) => {
        const p = _el('p', 'line-height:1.7;margin:0 0 14px;white-space:pre-wrap;' + pText + gradFit);
        if (markup) _appendRichInline(p, para, linkCss);
        else p.textContent = para;
        wrap.appendChild(p);
      });
      return wrap;
    },
    image(b) {
      const p = b.props || {}, st = p.style || {};
      const hasCaption = !!_lv(p.caption);
      const align = ALIGN(p.align || 'center');
      const wrap = _el(hasCaption ? 'figure' : 'div', `text-align:${align};${hasCaption ? 'margin:0;' : ''}` + styleCss(st, ['spacing', 'text']));
      const img = document.createElement('img');
      img.src = p.src || ''; img.alt = _lv(p.alt) || ''; img.loading = 'lazy';
      const h = _n(p.height, 10, 2000);
      // base.css makes <img> a block, so the wrapper's text-align never moved it:
      // the side margins place it. style.maxWidth caps the image without ever
      // exceeding its column (min(100%, …)) — the generic size group would write
      // a bare px max-width, wider than a phone, and always centre the image.
      // The image goes where the wrapper's text goes: style.align (text group,
      // appended after props.align) wins there, so it wins here too.
      const place = st.align ? ALIGN(st.align) : align;
      const mw = _n(st.maxWidth, 40, 1920);
      const stImg = Object.assign({}, st); delete stImg.maxWidth;
      img.style.cssText = `max-width:${mw != null ? `min(100%, ${mw}px)` : '100%'};height:${h ? h + 'px' : 'auto'};` +
        `${(h || p.fit) ? `object-fit:${p.fit === 'contain' ? 'contain' : 'cover'};` : ''}` +
        `border-radius:var(--radius-md,10px);${p.width ? 'width:' + (parseInt(p.width) || 0) + 'px;' : ''}` +
        (place === 'center' ? 'margin-left:auto;margin-right:auto;' : place === 'right' ? 'margin-left:auto;margin-right:0;' : '') +
        styleCss(stImg, ['surface', 'size']);
      const imgHref = _safeHref(p.href);
      if (imgHref) { const a = document.createElement('a'); a.href = imgHref; a.appendChild(img); wrap.appendChild(a); }
      else wrap.appendChild(img);
      if (hasCaption) wrap.appendChild(_el('figcaption', 'font-size:.82rem;opacity:.65;margin-top:8px', _lv(p.caption)));
      return wrap;
    },
    button(b) {
      const p = b.props || {};
      // props.style is the generic style OBJECT. The button VARIANT lives in
      // props.variant; legacy docs stored it as the props.style STRING, so fall
      // back to that when style isn't an object (migrated in the editor's
      // _sanitizeSections; this keeps un-migrated live pages correct too).
      const st = (p.style && typeof p.style === 'object') ? p.style : {};
      const variant = p.variant || (typeof p.style === 'string' ? p.style : 'accent');
      const wrap = _el('div', `text-align:${ALIGN(p.align || 'left')};margin:6px 0;` + styleCss(st, ['spacing']));
      const a = document.createElement('a');
      a.href = _hrefOr(p.href);
      // variant 'lg' is the legacy (pre-v1.18.0) value: 'accent' + the existing
      // btn-lg class, ignoring props.size (spec-mandated back-compat).
      let cls = 'btn ';
      if (variant === 'ghost') cls += 'btn-ghost';
      else if (variant === 'lg') cls += 'btn-accent btn-lg';
      else if (variant === 'outline') cls += '';
      else cls += 'btn-accent';
      if (variant !== 'lg' && p.size === 'lg') cls += ' btn-lg';
      a.className = cls.trim();
      const iconName = String(p.icon || '').replace(/[^a-z0-9-]/gi, '').slice(0, 60);
      const label = _lv(b.text) || _tr('pages.block.button', 'Button');
      if (iconName) {
        const ic = document.createElement('i');
        ic.setAttribute('data-lucide', iconName);
        ic.style.cssText = 'width:16px;height:16px;flex:0 0 auto';
        const txt = document.createTextNode(label);
        a.style.cssText += ';display:inline-flex;align-items:center;gap:8px;';
        if (p.iconPos === 'right') { a.appendChild(txt); a.appendChild(ic); }
        else { a.appendChild(ic); a.appendChild(txt); }
        _scheduleIcons();
      } else {
        a.textContent = label;
      }
      let extra = styleCss(st, ['text', 'surface', 'size']);
      if (variant === 'outline') extra += 'background:transparent;border:1px solid var(--color-primary,#00A654);color:var(--color-primary,#00A654);';
      if (p.size === 'sm' && variant !== 'lg') extra += 'padding:7px 14px;font-size:.85rem;';
      if (p.fullWidth) extra += 'display:flex;width:100%;justify-content:center;box-sizing:border-box;';
      if (extra) a.style.cssText += ';' + extra;
      wrap.appendChild(a);
      return wrap;
    },
    divider(b) {
      const p = b.props || {};
      const th = _n(p.thickness, 1, 20) || 1;
      const wd = _n(p.width, 1, 100);
      const ls = BORDER_STYLES.includes(p.lineStyle) ? p.lineStyle : 'solid';
      const wdCss = wd != null ? `width:${wd}%;` : '';
      // A gradient color can't paint a border-top, so it renders as a filled
      // bar instead of the classic <hr> when props.color is a gradient.
      if (p.color && _isGradientFill(p.color)) {
        return _el('div', `height:${th}px;background:${_sanitizeCss(p.color)};border-radius:2px;margin:24px auto;${wdCss}`);
      }
      return _el('hr', `border:none;border-top:${th}px ${ls} ${p.color ? _sanitizeCss(p.color) : 'var(--border-subtle,#2a2a3a)'};margin:24px auto;${wdCss}`);
    },
    spacer(b) { return _el('div', `height:${Math.max(0, Math.min(400, +(b.props?.height) || 32))}px`); },
    hero(b) {
      const p = b.props || {}, st = p.style || {};
      const align = ALIGN(p.align || 'center');
      const mh = _n(st.minHeight, 0, 1600);
      // The text style group must land on the inner h1/p, NOT the root div:
      // base.css pins color/font-size on h1..h6, so inherited values from the
      // root never reach the title (the "hero text color does nothing" bug).
      const sec = _el('div', `position:relative;overflow:hidden;padding:56px 24px;text-align:${align};border-radius:var(--radius-lg,14px);` +
        `${p.bg ? 'background:' + _sanitizeCss(p.bg) + ';' : ''}` +
        (mh ? 'display:flex;flex-direction:column;justify-content:center;' : '') +
        styleCss(st, ['surface', 'spacing', 'size']));
      const ov = overlayNode(st); if (ov) sec.appendChild(ov);
      // Two soft radial glows behind the content (mirrors .about-hero::before).
      if (p.glow) {
        const g1 = p.glowColor1 ? _sanitizeCss(p.glowColor1) : 'color-mix(in srgb, var(--color-primary,#00A654) 24%, transparent)';
        const g2 = p.glowColor2 ? _sanitizeCss(p.glowColor2) : 'color-mix(in srgb, var(--color-accent,#00D2FF) 20%, transparent)';
        sec.appendChild(_el('div', `position:absolute;inset:-45% -10% auto -10%;height:150%;pointer-events:none;background:radial-gradient(55% 60% at 15% 0%, ${g1}, transparent 70%), radial-gradient(50% 55% at 88% 8%, ${g2}, transparent 72%)`));
      }
      const inner = _el('div', 'position:relative;max-width:760px;margin:0 auto;' +
        (align === 'left' ? 'margin-left:0;' : align === 'right' ? 'margin-right:0;' : ''));
      // Badge pill, above the title. Renders nothing when the text is empty.
      if (p.badge && _lv(p.badge.text)) {
        const badgeColor = p.badgeColor ? _sanitizeCss(p.badgeColor) : 'var(--text-secondary,#b8b8c8)';
        const pill = _el('span', `display:inline-flex;align-items:center;gap:8px;padding:5px 14px;border-radius:999px;` +
          `border:1px solid color-mix(in srgb, var(--color-primary,#00A654) 30%, transparent);` +
          `background:color-mix(in srgb, var(--color-primary,#00A654) 10%, transparent);font-size:13px;margin:0 0 16px;color:${badgeColor}`);
        if (p.badge.dot) {
          pill.appendChild(_el('span', 'width:7px;height:7px;border-radius:50%;flex:0 0 auto;background:linear-gradient(135deg, var(--color-primary,#00A654), var(--color-accent,#00D2FF))'));
        } else if (p.badge.icon) {
          const ic = document.createElement('i');
          ic.setAttribute('data-lucide', String(p.badge.icon).replace(/[^a-z0-9-]/gi, '').slice(0, 60));
          ic.style.cssText = 'width:14px;height:14px;flex:0 0 auto';
          pill.appendChild(ic);
        }
        pill.appendChild(_el('span', '', _lv(p.badge.text)));
        inner.appendChild(pill);
        _scheduleIcons();
      }
      const ts = _n(p.titleSize, 10, 200);
      // Style-panel text group is the shared base; the dedicated per-part fills
      // (props.titleColor / props.subColor — color OR gradient) are appended
      // after it so each part is adjustable independently.
      const titleFill = p.titleColor || st.textGradient || st.color;
      // min(…px, 11vw): an authored display size (50–80px reads well on a
      // desktop masthead) would otherwise overflow a phone. The px value wins
      // above ~9× the size in viewport width, so desktop rendering is unchanged.
      if (_lv(b.text)) inner.appendChild(_el('h1', 'margin:0 0 14px;' + (ts ? `font-size:min(${ts}px, 11vw);line-height:1.15;` : '') + styleCss(st, ['text']) + _textFillCss(p.titleColor) +
        (_isGradientFill(titleFill) ? _gradFitCss(align) : ''), _lv(b.text)));
      const ss = _n(p.subSize, 8, 80);
      // Subtitle follows the shared text style except size and the legacy
      // title-only textGradient field.
      const stSub = Object.assign({}, st, { fontSize: '', textGradient: '' });
      const subFill = p.subColor || st.color;
      if (_lv(p.subtitle)) inner.appendChild(_el('p', `font-size:${ss ? ss + 'px' : 'var(--text-lg,1.25rem)'};opacity:.85;margin:0 0 22px;` + styleCss(stSub, ['text']) + _textFillCss(p.subColor) +
        (_isGradientFill(subFill) ? _gradFitCss(align) : ''), _lv(p.subtitle)));
      const ctas = [];
      if (p.cta && _lv(p.cta.text)) ctas.push(['btn btn-accent btn-lg', p.cta]);
      if (p.cta2 && _lv(p.cta2.text)) ctas.push(['btn btn-ghost btn-lg', p.cta2]);
      if (ctas.length) {
        const row = _el('div', `display:flex;gap:12px;flex-wrap:wrap;justify-content:${align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start'}`);
        ctas.forEach(([cls, cta]) => { const a = document.createElement('a'); a.href = _hrefOr(cta.href); a.className = cls; a.textContent = _lv(cta.text); row.appendChild(a); });
        inner.appendChild(row);
      }
      sec.appendChild(inner);
      return sec;
    },
    gallery(b) {
      const p = b.props || {}, st = p.style || {};
      const cols = _n(p.cols, 1, 8);
      const gp = _n(p.gap, 0, 60);
      const h = _n(p.height, 40, 1000) || 160;
      const r = _n(st.radius, 0, 300);
      const radiusCss = r != null ? r + 'px' : 'var(--radius-md,10px)';
      const g = gp != null ? gp : 12;
      const AUTO_COLS = `repeat(auto-fill,minmax(${GALLERY_MIN_TRACK}px,1fr))`;
      const grid = _el('div', `display:grid;grid-template-columns:${cols ? `repeat(${cols},1fr)` : AUTO_COLS};gap:${g}px`);
      const images = Array.isArray(p.images) ? p.images : [];
      images.forEach((im) => {
        const img = document.createElement('img');
        img.src = im.src || ''; img.alt = _lv(im.alt) || ''; img.loading = 'lazy';
        const needWrap = !!(p.zoom || p.captions);
        if (p.zoom) {
          img.className = 'pr-gal-img';
          img.style.cssText = `width:100%;height:${h}px;object-fit:cover;display:block`;
        } else {
          img.style.cssText = `width:100%;height:${h}px;object-fit:cover;border-radius:${radiusCss}`;
        }
        if (!needWrap) { grid.appendChild(img); return; }
        const cell = _el('div', p.zoom && !p.captions ? `overflow:hidden;border-radius:${radiusCss}` : '');
        if (p.zoom) cell.className = 'pr-hov-parent';
        if (p.zoom && p.captions) {
          // The zoom clip belongs to the picture alone: on the whole cell its
          // rounded corner cut into the first letter of the caption.
          const frame = _el('div', `overflow:hidden;border-radius:${radiusCss}`);
          frame.appendChild(img);
          cell.appendChild(frame);
        } else {
          cell.appendChild(img);
        }
        if (p.captions) cell.appendChild(_el('div', 'font-size:.78rem;opacity:.6;margin-top:4px', _lv(im.alt)));
        grid.appendChild(cell);
      });
      // Automatic columns: auto-fill puts as many tracks as fit, so 6 images on a
      // 5-track width leave one alone on the last row. The column count is
      // re-chosen from the measured width (galleryColumns); a row that fits
      // everything keeps the auto-fill tracks untouched.
      if (!cols && images.length > 2 && typeof ResizeObserver !== 'undefined') {
        let applied = null;
        const ro = new ResizeObserver((entries) => {
          if (!grid.isConnected) { ro.disconnect(); return; }
          const w = entries[entries.length - 1].contentRect.width;
          if (!(w > 0)) return;
          const c = galleryColumns(images.length, Math.floor((w + g) / (GALLERY_MIN_TRACK + g)));
          if (c === applied) return;
          applied = c;
          grid.style.gridTemplateColumns = c ? `repeat(${c},minmax(0,1fr))` : AUTO_COLS;
        });
        ro.observe(grid);
      }
      return grid;
    },
    icon(b) {
      const p = b.props || {}, st = p.style || {};
      const wrap = _el('div', `text-align:${ALIGN(p.align || 'center')};` + styleCss(st, ['spacing', 'size']));
      const size = _n(p.size, 8, 200) || 32;
      const badge = _el('span', 'display:inline-flex;align-items:center;justify-content:center;vertical-align:middle;' + styleCss(st, ['surface', 'text']));
      const i = document.createElement('i');
      i.setAttribute('data-lucide', String(p.name || 'star').replace(/[^a-z0-9-]/gi, '').slice(0, 60) || 'star');
      i.style.cssText = `width:${size}px;height:${size}px;${p.color ? 'color:' + _sanitizeCss(p.color) + ';' : ''}`;
      badge.appendChild(i);
      wrap.appendChild(badge);
      // Lucide swaps <i data-lucide> for an inline <svg>; the node is attached
      // after this returns, so defer the scan one tick (container-scoped).
      _scheduleIcons();
      return wrap;
    },
    'stat-grid'(b) {
      const p = b.props || {};
      const cols = _n(p.cols, 1, 8);
      const grid = _el('div', `display:grid;grid-template-columns:${cols ? `repeat(${cols},1fr)` : 'repeat(auto-fit,minmax(130px,1fr))'};gap:16px;text-align:center`);
      const vs = _n(p.valueSize, 10, 120);
      const padPx = _n(p.pad, 0, 120);
      const radiusPx = _n(p.radius, 0, 300);
      const borderCss = p.borderColor ? `border:1px solid ${_sanitizeCss(p.borderColor)};` : '';
      (Array.isArray(p.stats) ? p.stats : []).forEach((st0) => {
        // Per-stat colors override the widget-wide defaults (bg / valueColor /
        // labelColor on the item), each accepting a color OR a gradient.
        const cardBg = st0.bg || p.cardBg;
        const vFill = st0.valueColor || p.valueColor;
        const lFill = st0.labelColor || p.labelColor;
        const card = _el('div', `padding:${padPx != null ? padPx : 20}px;background:${cardBg ? _sanitizeCss(cardBg) : 'var(--bg-surface,#161622)'};border-radius:${radiusPx != null ? radiusPx + 'px' : 'var(--radius-md,10px)'};${borderCss}`);
        let value = st0.value;
        // Live sources mirror the landing's counters (Catalog.getStats()); with
        // no catalog loaded the authored fixed value stands in.
        if (LIVE_STATS[st0.source]) { const live = _liveStat(st0.source); value = live != null ? live : (value || 0); }
        card.appendChild(_el('div', `font-size:${vs ? vs + 'px' : 'var(--text-3xl,2.5rem)'};font-weight:700;` +
          (vFill ? _textFillCss(vFill) + (_isGradientFill(vFill) ? _gradFitCss('center') : '') : 'color:var(--color-primary,#00A654);'), String(value ?? 0)));
        card.appendChild(_el('div', `opacity:.75;margin-top:4px;` +
          (lFill ? _textFillCss(lFill) + (_isGradientFill(lFill) ? _gradFitCss('center') : '') : ''), _lv(st0.label)));
        grid.appendChild(card);
      });
      return grid;
    },
    'latest-datasets'(b) {
      const p = b.props || {};
      const cols = _n(p.cols, 1, 6);
      const wrap = _el('div', `display:grid;grid-template-columns:${cols ? `repeat(${cols},1fr)` : 'repeat(auto-fill,minmax(200px,1fr))'};gap:16px`);
      let list = [];
      // The catalog exposes getAll() (NOT list()); mirror the landing's "featured"
      // ordering — newest first by date — then take `count`.
      try {
        if (typeof Catalog !== 'undefined' && Catalog.getAll) {
          list = [...Catalog.getAll()]
            .sort((a, c) => String(c.date || '').localeCompare(String(a.date || '')))
            .slice(0, Math.max(1, Math.min(12, +(p.count) || 4)));
        }
      } catch (_) {}
      if (!list.length) {
        wrap.style.gridTemplateColumns = '1fr';
        wrap.appendChild(_el('div', 'opacity:.55;padding:18px;text-align:center;border:1px dashed var(--border-subtle,#2a2a3a);border-radius:var(--radius-md,10px)', _emptyDatasetsLabel()));
        return wrap;
      }
      const th = _n(p.thumbHeight, 60, 320) || 120;
      const showMeta = p.showMeta !== false;
      const cardBg = p.cardBg ? _sanitizeCss(p.cardBg) : 'var(--bg-surface,#161622)';
      const borderColor = p.borderColor ? _sanitizeCss(p.borderColor) : 'var(--border-subtle,#2a2a3a)';
      const radiusN = _n(p.radius, 0, 300);
      const radiusCss = radiusN != null ? radiusN + 'px' : 'var(--radius-md,10px)';
      const titleColorCss = p.titleColor ? `;color:${_sanitizeCss(p.titleColor)}` : '';
      let needIcons = false;
      list.forEach((ds) => {
        const a = document.createElement('a');
        a.href = (typeof Utils !== 'undefined' && Utils.datasetUrl)
          ? Utils.datasetUrl(ds) : `viewer.html?id=${encodeURIComponent(ds.id)}`;
        a.style.cssText = `display:block;overflow:hidden;background:${cardBg};border-radius:${radiusCss};text-decoration:none;color:inherit;border:1px solid ${borderColor}`;
        if (p.hover) a.classList.add('pr-hov-lift');
        const thumb = _el('div', `height:${th}px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb, var(--color-primary,#00A654) 7%, transparent)`);
        if (ds.thumbnail) {
          const img = document.createElement('img');
          img.src = ds.thumbnail; img.alt = ds.name || ds.id; img.loading = 'lazy';
          img.style.cssText = 'width:100%;height:100%;object-fit:cover';
          thumb.appendChild(img);
        } else {
          const i = document.createElement('i');
          i.setAttribute('data-lucide', 'layers');
          i.style.cssText = 'width:30px;height:30px;color:var(--text-muted,#8a8a9a);opacity:.6';
          thumb.appendChild(i);
          needIcons = true;
        }
        a.appendChild(thumb);
        const body = _el('div', 'padding:12px 14px');
        body.appendChild(_el('div', 'font-weight:600;line-height:1.35' + titleColorCss, ds.name || ds.id));
        if (showMeta) {
          const meta = _el('div', 'display:flex;gap:10px;align-items:baseline;margin-top:5px;font-size:var(--text-sm,.8rem)');
          // The badge shows the operator-editable name of the type, never its id.
          const typeLabel = (typeof Utils !== 'undefined' && Utils.datasetTypeLabel)
            ? Utils.datasetTypeLabel(ds.type) : ds.type;
          if (typeLabel) meta.appendChild(_el('span', 'color:var(--color-primary,#00A654);font-weight:600;text-transform:uppercase;font-size:.7rem;letter-spacing:.05em', typeLabel));
          let dateStr = '';
          try { dateStr = (typeof Utils !== 'undefined' && Utils.formatDate) ? Utils.formatDate(ds.date) : String(ds.date || ''); } catch (_) { dateStr = String(ds.date || ''); }
          if (dateStr) meta.appendChild(_el('span', 'opacity:.55', dateStr));
          if (meta.childNodes.length) body.appendChild(meta);
        }
        a.appendChild(body);
        wrap.appendChild(a);
      });
      if (needIcons) _scheduleIcons();
      return wrap;
    },
    html(b) { const div = document.createElement('div'); div.innerHTML = _sanitizeHtml(_lv(b.props?.html)); return div; },
    'feature-card'(b) {
      const p = b.props || {};
      const align = ALIGN(p.align || 'left');
      const layout = p.layout === 'h' ? 'h' : 'v';
      // Whole-card link (v1.18.0): the card itself becomes an <a> when a valid
      // href is supplied; falls back to a plain <div> otherwise (unchanged).
      const href = p.href ? _safeHref(p.href) : '';
      // A flex column ('v'; the text column of 'h'), so the link can sit at the
      // bottom of a card taller than its content. height:100% takes effect in a
      // column holding this card alone (fillsColumn: the column and the widget
      // box become flex containers), which stretches every card of a row to the
      // row's height; anywhere else it resolves to auto, the card's own height.
      const card = href ? document.createElement('a') : document.createElement('div');
      card.style.cssText = `padding:26px;background:var(--bg-surface,#161622);border-radius:var(--radius-md,12px);text-align:${align};height:100%;box-sizing:border-box` +
        (href ? ';color:inherit;text-decoration:none' : '') +
        (layout === 'h' ? ';display:flex;align-items:flex-start;gap:18px' : ';display:flex;flex-direction:column');
      if (href) card.href = href;

      const mediaNode = _featureMedia(p, layout === 'h');
      if (mediaNode) _scheduleIcons();

      const textCol = layout === 'h' ? _el('div', 'flex:1 1 auto;min-width:0;align-self:stretch;display:flex;flex-direction:column;text-align:' + align) : null;
      const target = textCol || card;

      const titleSize = _n(p.titleSize, 10, 60);
      if (_lv(b.text)) target.appendChild(_el('h3', `margin:0 0 8px;font-size:${titleSize != null ? titleSize + 'px' : '1.15rem'};line-height:1.3;` +
        (p.titleColor ? `color:${_sanitizeCss(p.titleColor)}` : 'color:inherit'), _lv(b.text)));
      if (_lv(p.desc)) target.appendChild(_el('p', 'margin:0;opacity:.75;line-height:1.65;white-space:pre-wrap' +
        (p.descColor ? `;color:${_sanitizeCss(p.descColor)}` : ''), _lv(p.desc)));
      if (p.link && _lv(p.link.text)) {
        const a = document.createElement('a');
        a.href = _hrefOr(p.link.href);
        a.style.cssText = `display:inline-flex;align-items:center;gap:6px;margin-top:14px;color:${p.linkColor ? _sanitizeCss(p.linkColor) : 'var(--color-primary,#00A654)'};text-decoration:none;font-weight:600;font-size:.92rem`;
        a.textContent = _lv(p.link.text) + (p.linkArrow === false ? '' : ' →');
        // margin-top:auto takes the card's spare height; the link keeps its own
        // 14px margin inside the line box, as when it followed the text directly.
        const foot = _el('div', 'margin-top:auto');
        foot.appendChild(a);
        target.appendChild(foot);
      }

      if (layout === 'h') {
        if (mediaNode) card.appendChild(mediaNode);
        card.appendChild(textCol);
      } else if (mediaNode) {
        // Inserted first so a stored-without-media legacy card (mediaNode===null)
        // keeps appending h3/p/link directly to `card` in the exact original order.
        card.insertBefore(mediaNode, card.firstChild);
      }
      return card;
    },
    quote(b) {
      const p = b.props || {};
      const variant = (p.variant === 'card' || p.variant === 'big') ? p.variant : 'bar';
      const accent = p.accent ? _sanitizeCss(p.accent) : 'var(--color-primary,#00A654)';
      const root = _el('figure',
        variant === 'card' ? 'margin:0;position:relative;background:var(--bg-surface,#161622);border-radius:var(--radius-md,12px);padding:28px 28px 24px'
        : variant === 'big' ? 'margin:0;text-align:center;padding:8px 0'
        : `margin:0;border-left:4px solid ${accent};padding:6px 0 6px 20px`);
      if (_lv(p.label)) root.appendChild(_el('div', `font-size:.76rem;text-transform:uppercase;letter-spacing:.1em;font-weight:600;color:${accent};margin-bottom:7px`, _lv(p.label)));
      if (variant === 'card') root.appendChild(_el('div', `position:absolute;top:6px;left:16px;font-size:64px;line-height:1;font-family:Georgia,serif;color:${accent};opacity:.28;pointer-events:none`, '“'));
      if (variant === 'big') root.appendChild(_el('div', `font-size:56px;line-height:.9;font-family:Georgia,serif;color:${accent}`, '“'));
      const q = _el('blockquote', `margin:0;font-style:italic;line-height:1.7;white-space:pre-wrap;` +
        (variant === 'big' ? 'font-size:1.3rem;' : 'font-size:1.02rem;') + (variant === 'card' ? 'position:relative;' : ''), _lv(b.text));
      root.appendChild(q);
      if (_lv(p.author) || _lv(p.role) || p.avatar) {
        const cap = document.createElement('figcaption');
        cap.style.cssText = `display:flex;align-items:center;gap:11px;margin-top:16px;${variant === 'big' ? 'justify-content:center;' : ''}`;
        if (p.avatar) {
          const img = document.createElement('img');
          img.src = p.avatar; img.alt = _lv(p.author) || ''; img.loading = 'lazy';
          img.style.cssText = 'width:42px;height:42px;border-radius:50%;object-fit:cover;flex:0 0 auto';
          cap.appendChild(img);
        }
        const who = _el('div', 'text-align:left');
        if (_lv(p.author)) who.appendChild(_el('div', 'font-weight:700;font-style:normal;font-size:.95rem', _lv(p.author)));
        if (_lv(p.role)) who.appendChild(_el('div', 'opacity:.6;font-size:.82rem', _lv(p.role)));
        cap.appendChild(who);
        root.appendChild(cap);
      }
      if (p.link && _lv(p.link.text)) {
        const href = _safeHref(p.link.href);
        const linkEl = href ? document.createElement('a') : document.createElement('span');
        if (href) linkEl.href = href;
        linkEl.textContent = _lv(p.link.text);
        linkEl.style.cssText = `display:block;margin-top:10px;font-family:var(--font-mono,monospace);font-size:.78rem;color:${accent}`;
        root.appendChild(linkEl);
      }
      return root;
    },
    accordion(b) {
      const p = b.props || {};
      const items = Array.isArray(p.items) ? p.items : [];
      // `name` makes <details> mutually exclusive in modern browsers; elsewhere
      // items simply stay independently openable (graceful degradation).
      const group = p.single ? 'acc-' + String(b.id || Math.random().toString(36).slice(2, 8)).replace(/[^a-z0-9_-]/gi, '') : null;
      const accent = p.iconColor ? _sanitizeCss(p.iconColor) : 'var(--color-primary,#00A654)';
      const itemBg = p.itemBg ? _sanitizeCss(p.itemBg) : 'var(--bg-surface,#161622)';
      const borderColor = p.borderColor ? _sanitizeCss(p.borderColor) : 'var(--border-subtle,#2a2a3a)';
      const wrap = _el('div', 'display:flex;flex-direction:column;gap:10px');
      items.forEach((it, idx) => {
        const d = document.createElement('details');
        if (group) d.setAttribute('name', group);
        if (p.firstOpen && idx === 0) d.open = true;
        d.style.cssText = `background:${itemBg};border:1px solid ${borderColor};border-radius:10px;overflow:hidden`;
        const s = document.createElement('summary');
        s.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;cursor:pointer;font-weight:600;list-style:none;user-select:none';
        s.appendChild(_el('span', 'flex:1', _lv(it.q)));
        const chev = _el('span', `display:inline-flex;flex:0 0 auto;color:${accent};transition:transform .18s;${d.open ? 'transform:rotate(180deg);' : ''}`);
        const ic = document.createElement('i');
        ic.setAttribute('data-lucide', 'chevron-down');
        ic.style.cssText = 'width:18px;height:18px';
        chev.appendChild(ic);
        s.appendChild(chev);
        d.appendChild(s);
        d.appendChild(_el('div', 'padding:0 18px 16px;line-height:1.65;opacity:.85;white-space:pre-wrap', _lv(it.a)));
        d.addEventListener('toggle', () => { chev.style.transform = d.open ? 'rotate(180deg)' : ''; });
        wrap.appendChild(d);
      });
      _scheduleIcons();
      return wrap;
    },
    timeline(b) {
      const p = b.props || {};
      const items = Array.isArray(p.items) ? p.items : [];
      const accent = p.accent ? _sanitizeCss(p.accent) : 'var(--color-primary,#00A654)';
      const line = p.lineColor ? _sanitizeCss(p.lineColor) : 'var(--border-subtle,#2a2a3a)';
      const wrap = _el('div', 'position:relative;padding-left:30px');
      wrap.appendChild(_el('div', `position:absolute;left:9px;top:8px;bottom:8px;width:2px;border-radius:1px;background:${line}`));
      items.forEach((it, idx) => {
        const item = _el('div', `position:relative;${idx < items.length - 1 ? 'margin:0 0 26px;' : ''}`);
        item.appendChild(_el('div', `position:absolute;left:-27px;top:4px;width:12px;height:12px;border-radius:50%;background:${accent};box-shadow:0 0 0 4px color-mix(in srgb, ${accent} 22%, transparent)`));
        if (_lv(it.date)) item.appendChild(_el('div', `font-size:.76rem;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:${accent};margin-bottom:3px`, _lv(it.date)));
        if (_lv(it.title)) item.appendChild(_el('h4', 'margin:0 0 5px;font-size:1.04rem;color:inherit', _lv(it.title)));
        if (_lv(it.text)) item.appendChild(_el('p', 'margin:0;opacity:.72;line-height:1.6;white-space:pre-wrap', _lv(it.text)));
        wrap.appendChild(item);
      });
      return wrap;
    },
    'cta-banner'(b) {
      const p = b.props || {};
      const centered = p.align === 'center';
      const bg = p.bg ? _sanitizeCss(p.bg) : 'linear-gradient(135deg, var(--color-primary,#00A654) 0%, var(--color-accent,#00D2FF) 100%)';
      const root = _el('div', `position:relative;overflow:hidden;display:flex;align-items:center;gap:20px 28px;flex-wrap:wrap;padding:30px 34px;` +
        `border-radius:var(--radius-lg,14px);background:${bg};color:#fff;` +
        (centered ? 'flex-direction:column;text-align:center;justify-content:center;' : 'justify-content:space-between;'));
      const txt = _el('div', centered ? '' : 'flex:1;min-width:min(220px,100%)');
      if (_lv(b.text)) txt.appendChild(_el('h3', 'margin:0 0 6px;font-size:1.45rem;line-height:1.25;color:inherit', _lv(b.text)));
      // color:inherit: base.css gives every <p> the theme's secondary text colour,
      // grey on the coloured band in the light theme; the subtitle follows the band.
      if (_lv(p.subtitle)) txt.appendChild(_el('p', 'margin:0;opacity:.85;line-height:1.55;color:inherit', _lv(p.subtitle)));
      root.appendChild(txt);
      // Buttons and their row may shrink (flex 0 1, max-width 100%) and a label
      // may wrap: a line too narrow for them (a phone) wraps them instead of
      // clipping the second one at the band's edge. With room they stay as wide
      // as their one-line label, as before.
      const mkCta = (cta, ghost) => {
        const a = document.createElement('a');
        a.href = _hrefOr(cta.href);
        a.style.cssText = ghost
          ? 'flex:0 1 auto;max-width:100%;box-sizing:border-box;display:inline-block;padding:12px 24px;border-radius:10px;background:transparent;border:1px solid rgba(255,255,255,.5);color:#fff;font-weight:700;text-decoration:none;text-align:center'
          : 'flex:0 1 auto;max-width:100%;box-sizing:border-box;display:inline-block;padding:12px 24px;border-radius:10px;background:#fff;color:#14141f;font-weight:700;text-decoration:none;text-align:center;box-shadow:0 4px 14px rgba(0,0,0,.22)';
        a.textContent = _lv(cta.text);
        return a;
      };
      const hasCta1 = p.cta && _lv(p.cta.text);
      const hasCta2 = p.cta2 && _lv(p.cta2.text);
      if (hasCta1 && hasCta2) {
        // Two buttons: group them so they wrap/center together.
        const row = _el('div', 'flex:0 1 auto;max-width:100%;display:flex;gap:12px;flex-wrap:wrap;' + (centered ? 'justify-content:center;' : ''));
        row.appendChild(mkCta(p.cta, false));
        row.appendChild(mkCta(p.cta2, true));
        root.appendChild(row);
      } else if (hasCta1) {
        // Legacy single-CTA shape: appended directly to root, unchanged.
        root.appendChild(mkCta(p.cta, false));
      } else if (hasCta2) {
        root.appendChild(mkCta(p.cta2, true));
      }
      return root;
    },
    badge(b) {
      const p = b.props || {};
      const align = ALIGN(p.align);
      const items = Array.isArray(p.items) ? p.items : [];
      const pillBg = p.pillBg ? _sanitizeCss(p.pillBg) : `color-mix(in srgb, ${BG_PAGE} 65%, transparent)`;
      const pillColor = p.pillColor ? _sanitizeCss(p.pillColor) : 'var(--text-secondary,#b8b8c8)';
      const borderColor = p.borderColor ? _sanitizeCss(p.borderColor) : 'var(--border-default,#3a3a4a)';
      const size = _n(p.size, 8, 60) || 12.5;
      const gap = _n(p.gap, 0, 60);
      const gp = gap != null ? gap : 8;
      const mono = !!p.mono;
      const dot = p.dot !== false;
      const wrap = _el('div', `display:flex;flex-wrap:wrap;gap:${gp}px;justify-content:${align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start'}`);
      let needIcons = false;
      items.forEach((it) => {
        const pill = _el('span', `display:inline-flex;align-items:center;gap:7px;padding:5px 13px;border-radius:999px;border:1px solid ${borderColor};background:${pillBg};color:${pillColor};font-size:${size}px;` +
          (mono ? 'font-family:var(--font-mono,monospace);' : ''));
        const iconName = String(it.icon || '').replace(/[^a-z0-9-]/gi, '').slice(0, 60);
        if (iconName) {
          const i = document.createElement('i');
          i.setAttribute('data-lucide', iconName);
          i.style.cssText = `width:14px;height:14px;color:${pillColor};flex:0 0 auto`;
          pill.appendChild(i);
          needIcons = true;
        } else if (dot) {
          pill.appendChild(_el('span', 'width:7px;height:7px;border-radius:50%;flex:0 0 auto;background:linear-gradient(135deg, var(--color-primary,#00A654), var(--color-accent,#00D2FF))'));
        }
        pill.appendChild(_el('span', '', _lv(it.text)));
        wrap.appendChild(pill);
      });
      if (needIcons) _scheduleIcons();
      return wrap;
    },
    'icon-list'(b) {
      const p = b.props || {};
      const items = Array.isArray(p.items) ? p.items : [];
      const layout = p.layout === 'h' ? 'h' : 'v';
      const iconColor = p.iconColor ? _sanitizeCss(p.iconColor) : 'var(--color-accent,#00D2FF)';
      const iconSize = _n(p.iconSize, 8, 80) || 18;
      const gap = _n(p.gap, 0, 80);
      const gp = gap != null ? gap : 12;
      const textSize = _n(p.textSize, 8, 60);
      const wrap = _el('div', `display:flex;${layout === 'h' ? 'flex-direction:row;flex-wrap:wrap;' : 'flex-direction:column;'}gap:${gp}px`);
      wrap.classList.add(LINKS_CLASS);
      const linkCss = _linkCss(p) || 'color:var(--color-accent,#00D2FF);';
      let needIcons = false;
      items.forEach((it) => {
        const row = _el('div', `display:flex;align-items:center;gap:10px${textSize != null ? `;font-size:${textSize}px` : ''}`);
        const iconName = String(it.icon || 'check').replace(/[^a-z0-9-]/gi, '').slice(0, 60) || 'check';
        const ic = document.createElement('i');
        ic.setAttribute('data-lucide', iconName);
        ic.style.cssText = `width:${iconSize}px;height:${iconSize}px;flex:0 0 auto;color:${iconColor}`;
        row.appendChild(ic);
        needIcons = true;
        // mailto: is a normal safe scheme; only javascript:/vbscript:/data: are refused.
        const href = it.href ? _safeHref(it.href) : '';
        if (href) {
          const a = document.createElement('a');
          a.href = href; a.textContent = _lv(it.text);
          a.style.cssText = linkCss + 'text-decoration:none';
          row.appendChild(a);
        } else {
          row.appendChild(_el('span', '', _lv(it.text)));
        }
        wrap.appendChild(row);
      });
      if (needIcons) _scheduleIcons();
      return wrap;
    },
    profile(b) {
      const p = b.props || {};
      const layout = p.layout === 'v' ? 'v' : 'h';
      const mediaKind = ['monogram', 'image', 'icon', 'none'].includes(p.mediaKind) ? p.mediaKind : 'monogram';
      const mediaSize = _n(p.mediaSize, 24, 300) || 64;
      const mediaRadiusN = _n(p.mediaRadius, 0, 300);
      const mediaRadiusCss = mediaRadiusN != null ? mediaRadiusN + 'px' : '18px';
      const mediaBg = p.mediaBg ? _sanitizeCss(p.mediaBg) : 'linear-gradient(135deg, var(--color-primary,#00A654), var(--color-accent,#00D2FF))';
      const mediaColor = p.mediaColor ? _sanitizeCss(p.mediaColor) : '#fff';
      const roleColor = p.roleColor ? _sanitizeCss(p.roleColor) : 'var(--color-accent,#00D2FF)';
      const nameSize = _n(p.nameSize, 10, 80) || 22;
      const glowMedia = p.glowMedia !== false;

      const root = _el('div', layout === 'v' ? 'text-align:center' : '');
      const header = _el('div', layout === 'v' ? 'display:flex;flex-direction:column;align-items:center' : 'display:flex;align-items:center;gap:16px');

      let mediaNode = null;
      if (mediaKind === 'monogram') {
        mediaNode = _el('div', `width:${mediaSize}px;height:${mediaSize}px;border-radius:${mediaRadiusCss};display:flex;align-items:center;justify-content:center;flex:0 0 auto;font-weight:700;font-size:${mediaSize * 0.33}px;letter-spacing:.04em;background:${mediaBg};color:${mediaColor}`,
          String(p.monogram || 'AB').slice(0, 4));
      } else if (mediaKind === 'image' && p.img) {
        const img = document.createElement('img');
        img.src = p.img; img.alt = _lv(p.name) || ''; img.loading = 'lazy';
        img.style.cssText = `width:${mediaSize}px;height:${mediaSize}px;border-radius:${mediaRadiusCss};object-fit:cover;flex:0 0 auto;display:block`;
        mediaNode = img;
      } else if (mediaKind === 'icon') {
        const iconName = String(p.icon || 'user').replace(/[^a-z0-9-]/gi, '').slice(0, 60) || 'user';
        const box = _el('div', `width:${mediaSize}px;height:${mediaSize}px;border-radius:${mediaRadiusCss};display:flex;align-items:center;justify-content:center;flex:0 0 auto;background:${mediaBg};color:${mediaColor}`);
        const ic = document.createElement('i');
        ic.setAttribute('data-lucide', iconName);
        const iconPx = Math.round(mediaSize * 0.55);
        ic.style.cssText = `width:${iconPx}px;height:${iconPx}px`;
        box.appendChild(ic);
        mediaNode = box;
        _scheduleIcons();
      }
      if (mediaNode) {
        if (glowMedia) mediaNode.style.cssText += ';box-shadow:0 8px 24px color-mix(in srgb, var(--color-primary,#00A654) 35%, transparent)';
        if (layout === 'v') mediaNode.style.cssText += ';margin:0 auto 12px';
        header.appendChild(mediaNode);
      }

      const idBlock = _el('div', '');
      if (_lv(p.name)) idBlock.appendChild(_el('div', `font-size:${nameSize}px;font-weight:700;line-height:1.1`, _lv(p.name)));
      if (_lv(p.role)) idBlock.appendChild(_el('div', `margin-top:5px;font-size:.72rem;font-weight:600;text-transform:uppercase;letter-spacing:.12em;color:${roleColor}`, _lv(p.role)));
      header.appendChild(idBlock);

      root.appendChild(header);
      if (_lv(p.desc)) root.appendChild(_el('p', 'margin-top:10px;opacity:.75;line-height:1.6;white-space:pre-wrap', _lv(p.desc)));
      return root;
    },
    'cite-block'(b) {
      const p = b.props || {};
      const mono = p.mono !== false;
      const showCopy = p.copy !== false;
      const root = _el('div', 'border:1px solid var(--border-subtle,#2a2a3a);border-radius:18px;background:var(--bg-surface,#161622);overflow:hidden');
      const header = _el('div', 'display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 18px;border-bottom:1px solid var(--border-subtle,#2a2a3a)');
      if (_lv(p.title)) header.appendChild(_el('h3', 'font-size:.95rem;margin:0', _lv(p.title)));
      let copyBtn = null, copyLabelEl = null;
      if (showCopy) {
        copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.style.cssText = `display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 12px;font-size:.75rem;font-weight:600;background:${BG_PAGE};border:1px solid var(--border-default,#3a3a4a);border-radius:8px;cursor:pointer;color:var(--text-secondary,#b8b8c8)`;
        const ic = document.createElement('i');
        ic.setAttribute('data-lucide', 'copy');
        ic.style.cssText = 'width:14px;height:14px';
        copyLabelEl = document.createElement('span');
        let copyLabel = 'Copier';
        try { if (typeof I18n !== 'undefined' && I18n.t) { const s = I18n.t('pages.w.copy'); if (s && s !== 'pages.w.copy') copyLabel = s; } } catch (_) {}
        copyLabelEl.textContent = copyLabel;
        copyBtn.appendChild(ic); copyBtn.appendChild(copyLabelEl);
        header.appendChild(copyBtn);
      }
      root.appendChild(header);

      const body = _el('div', 'padding:18px');
      body.appendChild(_el('p', `margin:0;font-size:.82rem;line-height:1.7;color:var(--text-secondary,#b8b8c8);white-space:pre-wrap;word-break:break-word;${mono ? 'font-family:var(--font-mono,monospace)' : ''}`, _lv(p.text)));

      if (copyBtn) {
        // Clipboard access can be denied inside the editor iframe — fail silent.
        copyBtn.addEventListener('click', () => {
          try {
            navigator.clipboard.writeText(_lv(p.text)).then(() => {
              const prev = copyLabelEl.textContent;
              let copiedLabel = 'Copié ✓';
              try { if (typeof I18n !== 'undefined' && I18n.t) { const s = I18n.t('pages.w.copied'); if (s && s !== 'pages.w.copied') copiedLabel = s; } } catch (_) {}
              copyLabelEl.textContent = copiedLabel;
              setTimeout(() => { copyLabelEl.textContent = prev; }, 1600);
            }).catch(() => {});
          } catch (_) {}
        });
      }

      if (_lv(p.extra)) {
        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.style.cssText = 'background:none;border:none;font-family:var(--font-mono,monospace);font-size:.75rem;color:var(--text-muted,#8a8a9a);cursor:pointer;margin-top:10px;display:inline-flex;align-items:center;gap:6px;padding:0';
        const ic2 = document.createElement('i');
        ic2.setAttribute('data-lucide', 'braces');
        ic2.style.cssText = 'width:13px;height:13px';
        const toggleLabelEl = document.createElement('span');
        toggleLabelEl.textContent = _lv(p.extraLabel) || 'BibTeX';
        toggle.appendChild(ic2); toggle.appendChild(toggleLabelEl);
        const pre = document.createElement('pre');
        pre.style.cssText = `display:none;margin-top:10px;padding:14px;border:1px solid var(--border-subtle,#2a2a3a);border-radius:12px;background:${BG_PAGE};font-family:var(--font-mono,monospace);font-size:.75rem;overflow-x:auto`;
        pre.textContent = _lv(p.extra);
        toggle.addEventListener('click', () => { pre.style.display = pre.style.display === 'none' ? 'block' : 'none'; });
        body.appendChild(toggle);
        body.appendChild(pre);
      }

      root.appendChild(body);
      _scheduleIcons();
      return root;
    },
    tabs(b) {
      const p = b.props || {};
      const items = Array.isArray(p.items) ? p.items : [];
      const accent = p.accent ? _sanitizeCss(p.accent) : 'var(--color-primary,#00A654)';
      const wrap = _el('div', 'display:flex;flex-direction:column;gap:14px');
      const row = _el('div', 'display:flex;flex-wrap:wrap;gap:6px;border-bottom:1px solid var(--border-subtle,#2a2a3a)');
      const panels = _el('div', '');
      items.forEach((it, i) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = _lv(it.label) || ('Tab ' + (i + 1));
        btn.style.cssText = 'appearance:none;background:transparent;border:none;border-bottom:2px solid transparent;padding:8px 14px;cursor:pointer;font-weight:600;color:inherit;opacity:.7;margin-bottom:-1px';
        const panel = _el('div', 'line-height:1.7;white-space:pre-wrap;padding-top:4px' + (i === 0 ? '' : ';display:none'), _lv(it.content));
        if (i === 0) { btn.style.opacity = '1'; btn.style.borderBottomColor = accent; btn.style.color = accent; }
        btn.addEventListener('click', () => {
          [...row.children].forEach((x) => { x.style.opacity = '.7'; x.style.borderBottomColor = 'transparent'; x.style.color = 'inherit'; });
          [...panels.children].forEach((pn) => (pn.style.display = 'none'));
          btn.style.opacity = '1'; btn.style.borderBottomColor = accent; btn.style.color = accent;
          panel.style.display = '';
        });
        row.appendChild(btn); panels.appendChild(panel);
      });
      wrap.appendChild(row); wrap.appendChild(panels);
      return wrap;
    },
    counter(b) {
      const p = b.props || {};
      // props.source (v1.25.0) counts a LIVE catalog figure instead of the fixed
      // props.value — same source names as stat-grid.
      const live = _liveStat(p.source);
      const raw = live != null ? live : p.value;
      const target = parseFloat(raw);
      const val = isNaN(target) ? 0 : target;
      const prefix = p.prefix != null ? String(p.prefix) : '';
      const suffix = p.suffix != null ? String(p.suffix) : '';
      const sizeN = _n(p.size, 20, 240);
      const align = ALIGN(p.align || 'center');
      const wrap = _el('div', 'text-align:' + align);
      const num = _el('div', `font-size:${sizeN != null ? sizeN + 'px' : '3rem'};font-weight:800;line-height:1.1;` +
        (p.color ? '' : 'color:var(--color-primary,#00A654);'));
      if (p.color) { num.style.cssText += ';color:' + _sanitizeCss(p.color); if (_isGradientFill(p.color)) num.style.cssText += ';' + _textFillCss(p.color) + _gradFitCss(align); }
      const decimals = ((String(raw).split('.')[1]) || '').length;
      const fmt = (n) => prefix + (decimals ? n.toFixed(decimals) : Math.round(n).toLocaleString()) + suffix;
      num.textContent = fmt(0);
      wrap.appendChild(num);
      if (_lv(b.text)) wrap.appendChild(_el('div', 'margin-top:6px;opacity:.75;font-weight:500', _lv(b.text)));
      let done = false;
      const run = () => {
        if (done) return; done = true;
        const dur = 1100; let t0 = null;
        const step = (t) => { if (t0 == null) t0 = t; const k = Math.min(1, (t - t0) / dur); num.textContent = fmt(val * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
        requestAnimationFrame(step);
        // Safety net: rAF is paused in background tabs, so guarantee the final
        // value lands even if the animation frames never run (never stuck at 0).
        setTimeout(() => { num.textContent = fmt(val); }, dur + 250);
      };
      // Run on scroll-into-view; but if the widget is ALREADY in the viewport at
      // mount (above the fold — the common case), start right away instead of
      // waiting for an intersection that may never come.
      try {
        const io = new IntersectionObserver((ents) => ents.forEach((en) => { if (en.isIntersecting) { run(); io.disconnect(); } }), { threshold: 0.35 });
        setTimeout(() => {
          try {
            const r = wrap.getBoundingClientRect();
            const vh = window.innerHeight || document.documentElement.clientHeight || 0;
            if (r.height > 0 && r.top < vh && r.bottom > 0) run();   // already visible
            else io.observe(wrap);                                   // below fold → on scroll
          } catch (_) { run(); }
        }, 30);
      } catch (_) { run(); }
      return wrap;
    },
    video(b) {
      const p = b.props || {};
      const src = _safeHref(p.src);
      const align = ALIGN(p.align || 'center');
      const maxW = _n(p.width, 120, 1600);
      const radius = 'border-radius:var(--radius-md,10px);';
      const wrap = _el('div', 'text-align:' + align);
      const isFile = /\.(mp4|webm|ogg|mov)(\?|#|$)/i.test(src);
      if (src && isFile) {
        const v = document.createElement('video');
        v.src = src; v.controls = true;
        if (p.poster) { const ph = _safeHref(p.poster); if (ph) v.poster = ph; }
        if (p.autoplay) { v.autoplay = true; v.muted = true; v.loop = !!p.loop; v.setAttribute('playsinline', ''); }
        v.style.cssText = `max-width:100%;width:${maxW != null ? maxW + 'px' : '100%'};${radius}display:inline-block`;
        wrap.appendChild(v);
      } else if (src) {
        // External embed (YouTube/Vimeo…): the strict CSP forbids inline iframes,
        // so present a poster + play badge that opens the video in a new tab.
        const a = document.createElement('a');
        a.href = src; a.target = '_blank'; a.rel = 'noopener noreferrer';
        a.style.cssText = `position:relative;display:inline-block;max-width:100%;width:${maxW != null ? maxW + 'px' : '100%'};aspect-ratio:16/9;${radius}overflow:hidden;background:#000 center/cover no-repeat;text-decoration:none`;
        if (p.poster) { const ph = _urlCss(p.poster); if (ph) a.style.backgroundImage = `url("${ph}")`; }
        const badge = _el('span', 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center');
        badge.appendChild(_el('span', 'width:60px;height:60px;border-radius:50%;background:rgba(0,0,0,.55);color:#fff;font-size:22px;display:flex;align-items:center;justify-content:center', '▶'));
        a.appendChild(badge);
        wrap.appendChild(a);
      } else {
        wrap.appendChild(_el('div', 'opacity:.5;font-size:13px;padding:20px;border:1px dashed var(--border-subtle,#2a2a3a);border-radius:8px', _lv(b.text) || _tr('pages.block.video', 'Video')));
      }
      return wrap;
    },
    // Editorial navigation list: full-width rows separated by hairlines instead
    // of a grid of cards — the same links, without the "wall of boxes" look.
    // Hover affordances (title tint, arrow slide) need :hover → css/pages.css.
    'link-list'(b) {
      const p = b.props || {};
      const items = Array.isArray(p.items) ? p.items : [];
      // --border-default (10% in both themes), not --border-subtle (5–6%): the
      // rules ARE the structure here, and 5% black is nearly invisible on white.
      const line = p.lineColor ? _sanitizeCss(p.lineColor) : 'var(--border-default,#3a3a4a)';
      const rule = p.dividers === false ? '' : `border-top:1px solid ${line};`;
      const iconColor = p.iconColor ? _sanitizeCss(p.iconColor) : 'var(--color-primary,#00A654)';
      const iconSize = _n(p.iconSize, 10, 80) || 20;
      const titleSize = _n(p.titleSize, 10, 60);
      const pv = _n(p.padY, 0, 80); const padY = pv != null ? pv : 20;
      const showArrow = p.arrow !== false;
      const wrap = _el('div', 'display:flex;flex-direction:column');
      let needIcons = false;
      items.forEach((it) => {
        const href = _safeHref(it.href);
        const row = document.createElement(href ? 'a' : 'div');
        if (href) row.href = href;
        row.className = 'pr-linkrow';
        row.style.cssText = `display:flex;align-items:center;gap:18px;padding:${padY}px 2px;text-decoration:none;color:inherit;${rule}`;
        const iconName = String(it.icon || '').replace(/[^a-z0-9-]/gi, '').slice(0, 60);
        if (iconName) {
          const ic = document.createElement('i');
          ic.setAttribute('data-lucide', iconName);
          ic.style.cssText = `width:${iconSize}px;height:${iconSize}px;flex:0 0 auto;color:${iconColor}`;
          row.appendChild(ic);
          needIcons = true;
        }
        const txt = _el('div', 'flex:1 1 auto;min-width:0');
        if (_lv(it.title)) {
          const ttl = _el('div', `font-weight:600;line-height:1.35;${titleSize != null ? `font-size:${titleSize}px;` : 'font-size:1.05rem;'}`, _lv(it.title));
          ttl.className = 'pr-linkrow-t';
          txt.appendChild(ttl);
        }
        if (_lv(it.desc)) txt.appendChild(_el('div', 'margin-top:4px;opacity:.65;line-height:1.55;font-size:.9rem', _lv(it.desc)));
        row.appendChild(txt);
        if (showArrow && href) {
          const ar = document.createElement('i');
          ar.setAttribute('data-lucide', 'arrow-right');
          ar.className = 'pr-linkrow-a';
          ar.style.cssText = 'width:18px;height:18px;flex:0 0 auto;opacity:.45';
          row.appendChild(ar);
          needIcons = true;
        }
        wrap.appendChild(row);
      });
      // Closing hairline so the list reads as a finished table, not a cut-off one.
      if (items.length && p.dividers !== false) wrap.appendChild(_el('div', `border-top:1px solid ${line}`));
      if (needIcons) _scheduleIcons();
      return wrap;
    },
    // Label / value rows (affiliation, contact, licence…) — the typographic
    // alternative to stuffing metadata into a paragraph or an icon list.
    'spec-list'(b) {
      const p = b.props || {};
      const items = Array.isArray(p.items) ? p.items : [];
      const line = p.lineColor ? _sanitizeCss(p.lineColor) : 'var(--border-default,#3a3a4a)';
      const rule = p.dividers === false ? '' : `border-top:1px solid ${line};`;
      const lw = _n(p.labelWidth, 60, 400) || 150;
      const labelColor = p.labelColor ? _sanitizeCss(p.labelColor) : 'var(--text-muted,#8a8a9a)';
      const valueColor = p.valueColor ? _sanitizeCss(p.valueColor) : '';
      const pv = _n(p.padY, 0, 60); const padY = pv != null ? pv : 13;
      const mono = !!p.mono;
      const wrap = _el('div', 'display:flex;flex-direction:column');
      wrap.classList.add(LINKS_CLASS);
      const linkCss = _linkCss(p) || 'color:var(--color-accent,#00D2FF);';
      items.forEach((it) => {
        // flex-wrap (not a grid): on a narrow column the value drops under its
        // label instead of being squeezed into a few characters per line.
        const row = _el('div', `display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 24px;padding:${padY}px 0;${rule}`);
        row.appendChild(_el('div', `flex:0 0 ${lw}px;max-width:100%;font-size:.72rem;font-weight:600;text-transform:uppercase;letter-spacing:.11em;color:${labelColor}`, _lv(it.label)));
        const val = _el('div', `flex:1 1 200px;min-width:0;line-height:1.6;${mono ? 'font-family:var(--font-mono,monospace);font-size:.9rem;' : ''}${valueColor ? `color:${valueColor};` : ''}`);
        const href = _safeHref(it.href);
        if (href) {
          const a = document.createElement('a');
          a.href = href; a.textContent = _lv(it.value);
          a.style.cssText = linkCss + 'text-decoration:none';
          val.appendChild(a);
        } else {
          val.textContent = _lv(it.value);
        }
        row.appendChild(val);
        wrap.appendChild(row);
      });
      if (items.length && p.dividers !== false) wrap.appendChild(_el('div', `border-top:1px solid ${line}`));
      return wrap;
    },
    // Partner / institution logo row: contained (never cropped) logos on one
    // line, optionally on a light plate for dark themes. Desaturated by default
    // and colorised on hover — the class rule lives in css/pages.css.
    'logo-strip'(b) {
      const p = b.props || {};
      const items = Array.isArray(p.items) ? p.items : [];
      const h = _n(p.height, 16, 300) || 46;
      const gp = _n(p.gap, 0, 140); const gap = gp != null ? gp : 44;
      const align = ALIGN(p.align || 'center');
      const plate = !!p.plate;
      const plateBg = p.plateBg ? _sanitizeCss(p.plateBg) : '#ffffff';
      const desat = p.grayscale !== false;
      const labels = p.labels !== false;
      const wrap = _el('div', `display:flex;flex-wrap:wrap;align-items:center;gap:${gap}px;` +
        `justify-content:${align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start'}`);
      let needIcons = false;
      items.forEach((it) => {
        const href = _safeHref(it.href);
        const cell = document.createElement(href ? 'a' : 'div');
        if (href) { cell.href = href; cell.target = '_blank'; cell.rel = 'noopener noreferrer'; }
        cell.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:10px;max-width:230px;text-decoration:none;color:inherit';
        let media = null;
        if (it.img) {
          const img = document.createElement('img');
          img.src = it.img; img.alt = _lv(it.label) || ''; img.loading = 'lazy';
          img.style.cssText = `height:${h}px;max-width:190px;object-fit:contain;display:block`;
          media = img;
        } else if (it.monogram) {
          media = _el('div', `width:${h}px;height:${h}px;border-radius:14px;display:flex;align-items:center;justify-content:center;` +
            `font-weight:700;font-size:${Math.round(h * 0.34)}px;letter-spacing:.04em;` +
            `background:${p.monoBg ? _sanitizeCss(p.monoBg) : 'linear-gradient(135deg, var(--color-primary,#00A654), var(--color-accent,#00D2FF))'};` +
            `color:${p.monoColor ? _sanitizeCss(p.monoColor) : '#fff'}`, String(it.monogram).slice(0, 4));
        } else if (it.icon) {
          const box = _el('div', `height:${h}px;display:flex;align-items:center;justify-content:center`);
          const ic = document.createElement('i');
          ic.setAttribute('data-lucide', String(it.icon).replace(/[^a-z0-9-]/gi, '').slice(0, 60) || 'building-2');
          ic.style.cssText = `width:${h}px;height:${h}px;color:var(--text-secondary,#b8b8c8)`;
          box.appendChild(ic);
          media = box;
          needIcons = true;
        }
        if (media) {
          let holder = media;
          if (plate && it.img) {
            holder = _el('div', `display:flex;align-items:center;justify-content:center;padding:14px 22px;border-radius:16px;background:${plateBg}`);
            holder.appendChild(media);
          }
          if (desat && it.img) holder.classList.add('pr-logo-mono');
          cell.appendChild(holder);
        }
        if (labels && _lv(it.label)) {
          cell.appendChild(_el('div', 'font-size:.72rem;font-weight:600;text-transform:uppercase;letter-spacing:.1em;opacity:.6;text-align:center;line-height:1.4', _lv(it.label)));
        }
        wrap.appendChild(cell);
      });
      if (needIcons) _scheduleIcons();
      return wrap;
    },
  };

  const WIDGET_TYPES = Object.keys(RENDERERS);

  // These renderers place props.style on the right inner element themselves
  // (button → the <a>, image → the <img>, …); everyone else gets it on the root.
  const SELF_STYLED = new Set(['button', 'image', 'hero', 'icon']);

  // Text-only widgets where a gradient text fill must shrink-wrap onto the text
  // (see _gradFitCss); container widgets keep their natural full-width box.
  const GRAD_FIT = new Set(['heading', 'richtext']);

  function renderWidget(w) {
    const fn = RENDERERS[w && w.type];
    if (!fn) return _editMode() ? _errorBox(w, 'unknown') : null;
    try {
      const node = fn(w);
      if (!node) return null;
      const st = w.props && w.props.style;
      if (st && !SELF_STYLED.has(w.type)) {
        node.style.cssText += ';' + styleCss(st);
        const fill = st.textGradient || st.color;
        if (GRAD_FIT.has(w.type) && _isGradientFill(fill)) {
          node.style.cssText += ';' + _gradFitCss(ALIGN(st.align || (w.props && w.props.align) || 'left'));
        }
      }
      // Hover/hide classes + --pr-glow apply to the widget ROOT regardless of
      // SELF_STYLED (they're a visual affordance on the whole widget box, not
      // part of the text/surface/spacing/size groups).
      if (st) applyStyleExtras(node, st);
      const box = _el('div', 'margin:0 0 10px');
      box.appendChild(node);
      return box;
    } catch (e) {
      if (_editMode()) { try { console.warn('[PageRenderer] widget render failed:', w && w.type, e); } catch (_) {} return _errorBox(w, 'error'); }
      return null;
    }
  }

  // ── Normalization: accept sections / flat blocks / bare array ──────────────
  function _normalize(source) {
    let src = source;
    if (Array.isArray(src)) src = { blocks: src };
    src = src || {};
    if (Array.isArray(src.sections) && src.sections.length) return src.sections;
    const blocks = Array.isArray(src.blocks) ? src.blocks
      : (src.draft && Array.isArray(src.draft.blocks)) ? src.draft.blocks
      : (src.published && Array.isArray(src.published.blocks)) ? src.published.blocks : [];
    // Pin padY/gap to 0 so un-migrated legacy {blocks} pages render exactly as
    // before: the old renderSection produced `padding:NaNpx` (a precedence bug in
    // `+p.padY ?? 48`) which browsers dropped → 0. sectionCss now defaults a
    // MISSING padY to 48, so without this the same stored JSON would gain 48px
    // of vertical padding (violates the "legacy pages render identically" rule).
    if (blocks.length) return [{ props: { fullWidth: false, padY: 0, gap: 0 }, columns: [{ width: 12, widgets: blocks }] }];
    return [];
  }

  const VALIGN = (v) => ({ start: 'flex-start', center: 'center', end: 'flex-end', stretch: 'stretch' }[v] || 'stretch');

  // ── Shared section/column CSS (single source of truth for the edit frame) ──
  // The row declares row-gap only; the live renderer appends column-gap, the
  // edit frame instead materializes gaps as resize handles of exactly `gap`px.
  // Column basis subtracts the exact per-column gap share (gap·(n-1)/n) plus a
  // half-pixel of float slack — flex-grow:1 redistributes it — so n columns +
  // their gaps always fit one flex line (the old "- gap" bases plus the in-flow
  // 12px handles overflowed the line and stacked every column full-width).
  function sectionCss(p) {
    p = p || {};
    const st = p.style || {};
    const padY = _n(p.padY, 0, 600);
    const gap = _n(p.gap, 0, 80);
    const g = gap != null ? gap : 24;
    const outer = `position:relative;padding:${padY != null ? padY : 48}px 0;` +
      `${p.bg ? 'background:' + _sanitizeCss(p.bg) + ';' : ''}` + styleCss(st);
    const inner = (p.fullWidth
      ? 'width:100%;padding:0 24px;box-sizing:border-box;'
      : `max-width:${Math.max(480, Math.min(1600, +p.maxWidth || 1080))}px;margin:0 auto;padding:0 24px;box-sizing:border-box;`) +
      'position:relative';
    const row = `display:flex;flex-wrap:wrap;row-gap:${g}px;align-items:${VALIGN(p.vAlign)}`;
    return { outer, inner, row, gap: g };
  }

  // A column whose only widget is a card fills its row: the row stretches the
  // column (align-items: stretch, a definite height for its content), the column
  // becomes a flex column, its widget box takes the free height (FILL_ITEM, a
  // definite flex basis) and the card's height:100% resolves against it. So the
  // cards of one row line up, bottom edges and links included. Several widgets
  // in a column keep the block flow (and its collapsing margins) untouched.
  const FILL_TYPES = new Set(['feature-card']);
  const FILL_ITEM = 'flex:1 1 0%';
  function fillsColumn(col) {
    const ws = Array.isArray(col && col.widgets) ? col.widgets : [];
    return ws.length === 1 && !!ws[0] && FILL_TYPES.has(ws[0].type);
  }

  function columnCss(col, gap, n) {
    const width = Math.min(12, Math.max(1, +(col && col.width) || 12));
    const pct = (width / 12) * 100;
    const share = n > 1 ? (gap * (n - 1)) / n + 0.5 : 0;
    const p = (col && col.props) || {};
    let css = `flex:1 1 calc(${pct}% - ${share.toFixed(2)}px);min-width:min(100%,240px);box-sizing:border-box;`;
    if (fillsColumn(col)) css += 'display:flex;flex-direction:column;';
    if (p.padding) css += `padding:${parseInt(p.padding) || 0}px;`;
    if (p.vAlign && ['flex-start', 'center', 'flex-end'].includes(p.vAlign)) css += `align-self:${p.vAlign};`;
    css += styleCss(p.style);
    return css;
  }

  function renderColumn(col, gap, n) {
    const el = _el('div', columnCss(col, gap, n));
    applyStyleExtras(el, (col && col.props || {}).style);
    const widgets = Array.isArray(col && col.widgets) ? col.widgets : [];
    const fill = fillsColumn(col);
    widgets.forEach((w) => {
      const node = renderWidget(w);
      if (!node) return;
      if (fill) node.style.cssText += ';' + FILL_ITEM;
      el.appendChild(node);
    });
    if (!widgets.length) el.appendChild(_el('div', 'min-height:1px'));
    return el;
  }

  function renderSection(sec) {
    const p = (sec && sec.props) || {};
    const c = sectionCss(p);
    const outer = _el('section', c.outer);
    applyStyleExtras(outer, p.style);
    const ov = overlayNode(p.style); if (ov) outer.appendChild(ov);
    const inner = _el('div', c.inner);
    const row = _el('div', c.row + `;column-gap:${c.gap}px`);
    const cols = Array.isArray(sec && sec.columns) ? sec.columns : [];
    cols.forEach((col) => row.appendChild(renderColumn(col, c.gap, cols.length)));
    inner.appendChild(row);
    outer.appendChild(inner);
    return outer;
  }

  /**
   * Render a page source into `container`. Accepts the v2 {sections} model, the
   * legacy {blocks} / {draft} / {published} shapes, or a bare blocks array.
   * Returns the number of sections rendered (0 → caller shows an empty state).
   * `opts.wrap` is accepted for backward-compat (sections already self-wrap).
   */
  function renderSource(container, source, _opts) {
    if (!container) return 0;
    container.textContent = '';
    const sections = _normalize(source);
    sections.forEach((s) => container.appendChild(renderSection(s)));
    _scheduleIcons();
    return sections.length;
  }

  // Backward-compat: render(container, blocks[], {wrap}) — used by landing/about.
  function render(container, blocks, opts) { return renderSource(container, { blocks: Array.isArray(blocks) ? blocks : [] }, opts); }

  // Fetch a page doc's published (or draft) SOURCE object ({sections} or {blocks}).
  async function fetchSource(slug, useDraft) {
    // Drafts are NOT in the public config/ tree any more — they live under api/,
    // behind the admin session. Ask the API for them; an anonymous visitor gets a
    // published-only doc back and simply renders the published content.
    if (useDraft) {
      try {
        const resp = await fetch(`api/site.php?action=get&doc=pages/${encodeURIComponent(slug)}`,
                                 { cache: 'no-store', credentials: 'same-origin' });
        if (resp.ok) {
          const doc = await resp.json();
          const src = (doc && doc.draft) || (doc && doc.published) || {};
          if (src && typeof src === 'object') return src;
        }
      } catch (_) { /* fall through to the static published doc */ }
    }
    try {
      const resp = await fetch(`./config/pages/${encodeURIComponent(slug)}.json`, { cache: 'no-store' });
      if (!resp.ok) return { sections: [] };
      const doc = await resp.json();
      // `doc.draft` remains reachable here only for legacy pre-split documents.
      const src = (useDraft && doc && doc.draft) ? doc.draft : (doc && doc.published) || {};
      return src && typeof src === 'object' ? src : { sections: [] };
    } catch (_) { return { sections: [] }; }
  }

  // Legacy helper kept for callers that expect an array of blocks/sections.
  async function fetchBlocks(slug, useDraft) {
    const src = await fetchSource(slug, useDraft);
    if (Array.isArray(src.sections) && src.sections.length) return src.sections;
    return Array.isArray(src.blocks) ? src.blocks : [];
  }

  return {
    render, renderSource, renderWidget, renderSection,
    setLocale,
    styleCss, sectionCss, columnCss, overlayNode, styleClasses, applyStyleExtras, fillsColumn, FILL_ITEM,
    galleryColumns,
    fetchSource, fetchBlocks, normalize: _normalize, lv: _lv,
    sanitizeHtml: _sanitizeHtml, sanitizeNode: _cleanChildren, safeHref: _safeHref, schemeOf: _schemeOf, cleanInlineStyle: _cleanInlineStyle,
    WIDGET_TYPES, BLOCK_TYPES: WIDGET_TYPES,
  };
})();
