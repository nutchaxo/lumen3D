/* ij-cmds-macro.js — page side of package `macro`: Plugins › Macros › Run… / Edit…, Window › Log, the Macro Editor, Log, Macro Error and
 * text windows, and the RPC host a running macro talks to (DOCS/studio-advanced/macros/INTEGRATION.md §3, §4, §7).
 *
 * Page only, loaded after ij-app.js like every ij-cmds-<pkg>.js. The interpreter runs in the engine worker (ij-macro-lang.js +
 * ij-proc-macro.js); this file starts a run through the package's own `api.macro` (ij-app.js), answers the worker's `ext:macro.rpc`
 * requests with `macro.reply`, applies the write-behind queue that comes with each request, and shows the Log the worker streams
 * (`ext:macro.log`). It reaches the page only through the extension API: never ctx.studio, the dataset library or the network.
 *
 * Texts: ImageJ's own macro error texts are data and are shown verbatim (English, as ImageJ prints them); every sentence the platform
 * adds goes through the plugin lang keys (cmd.mac*, dlg.mac.*, err.mac*, warn.mac*).
 *
 * Macro preferences (call("ij.Prefs.get/set"), CALL-WHITELIST.md §6): localStorage 'lumen3d.studio.macroPrefs' = { v: 1, prefs }; a
 * snapshot goes to the worker at the start of a run and only the keys the run changed are merged back at its end, so two Studio tabs
 * never wipe each other's keys. A blocked store is an in-memory map for the page session.
 *
 * Files (DOCS/studio-advanced/macros/FILES.md): every file operation runs in the worker; this side only grants folders (a picker opens
 * inside the click that asked for it, never otherwise), keeps the grants and aliases in IndexedDB 'lumen3d-ij-macro', answers the
 * worker's pickers from the pre-run queue or by pausing the run, asks the overwrite / permission questions, shows the Files section of
 * the Macro Editor and hands the browser workspace's results over as downloads. A macro only ever sees virtual paths (/<Root>/…).
 */
(function (root) {
  'use strict';
  if (typeof IJApp === 'undefined' || typeof IJApp.extend !== 'function') return;
  if (!Array.isArray(IJApp.PACKAGE_NAMES) || IJApp.PACKAGE_NAMES.indexOf('macro') < 0) return;

  const PREFS_KEY = 'lumen3d.studio.macroPrefs';
  const EDITOR_SETTING = 'mac.editorText';
  const EDITOR_MAX = 60000;          // characters kept in the setting (contract §7)
  const SETTING_JSON_MAX = 65536;    // api.settings refuses a value whose JSON is longer
  const LINE_PX = 16;                // the editor's line height (ij-style.css .ij-mac-text / .ij-mac-gutter)
  const PERSIST_MS = 400;
  const RENDER_MS = 100;
  const NBSP = ' ';

  // Tool windows a macro names by their ImageJ title (selectWindow): ContrastAdjuster "B&C", ThresholdAdjuster "Threshold", Channels "Channels".
  const TOOL_TITLES = { 'Results': 'results', 'ROI Manager': 'roiManager', 'B&C': 'bc', 'Threshold': 'threshold', 'Channels': 'channels' };

  // Files (FILES.md §3.4): the store holds grants, aliases and settings; `macros` / `params` exist for later phases (no version bump then)
  const DB_NAME = 'lumen3d-ij-macro';
  const DB_VERSION = 1;
  const DB_STORES = { roots: 'id', aliases: 'literal', settings: 'key', macros: 'id', params: 'id' };
  const MODES = ['readonly', 'ask', 'allow'];
  const DOWNLOADS_ID = 'downloads';
  const SCAN_MS = 500;
  const LINK_TTL_MS = 60000;
  const MODE_KEYS = { readonly: 'dlg.mac.files.modeReadonly', ask: 'dlg.mac.files.modeAsk', allow: 'dlg.mac.files.modeAllow' };
  const KIND_KEYS = { fsa: 'dlg.mac.files.kindFolder', snapshot: 'dlg.mac.files.kindFolder', files: 'dlg.mac.files.kindFiles', downloads: 'dlg.mac.files.kindDownloads' };
  const STATE_KEYS = { ready: 'dlg.mac.files.stateReady', prompt: 'dlg.mac.files.statePrompt', stale: 'dlg.mac.files.stateStale' };
  const CONFIRM_KEYS = { overwrite: 'dlg.mac.pause.confirmOverwrite', delete: 'dlg.mac.pause.confirmDelete', rename: 'dlg.mac.pause.confirmRename', mkdir: 'dlg.mac.pause.confirmMkdir' };
  // the archive's README is written by the worker in the operator's language
  const README_KEYS = ['dlg.mac.files.readme', 'dlg.mac.files.readmeManual', 'dlg.mac.files.readmeDelete', 'dlg.mac.files.readmeRename'];

  // ───────────────────────────── pure helpers (exposed for the tests) ─────────────────────────────

  /** Offsets of the first character of each line. */
  function lineStarts(text) {
    const out = [0];
    for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) out.push(i + 1);
    return out;
  }
  /** 1-based line n of text → { start, end } (end excludes the newline); null when the text has no such line. */
  function lineRange(text, n) {
    const s = lineStarts(String(text));
    if (!(n >= 1 && n <= s.length)) return null;
    const start = s[n - 1];
    const end = n < s.length ? s[n] - 1 : String(text).length;
    return { start, end };
  }
  /** 1-based line of a character offset. */
  function lineOfOffset(text, offset) {
    let n = 1;
    const lim = Math.min(Math.max(0, offset | 0), String(text).length);
    for (let i = 0; i < lim; i++) if (text.charCodeAt(i) === 10) n++;
    return n;
  }
  /** What Run selection runs: the selected text, or the line of the caret (ImageJ's Evaluate Line) when nothing is selected.
   *  lineOffset = editor line of the snippet's line 1, minus one (an error at snippet line L is editor line L + lineOffset). */
  function runSlice(text, selStart, selEnd) {
    const t = String(text);
    let a = Math.max(0, Math.min(selStart | 0, selEnd | 0)), b = Math.min(t.length, Math.max(selStart | 0, selEnd | 0));
    if (a === b) {
      const r = lineRange(t, lineOfOffset(t, a));
      a = r.start; b = r.end;
    }
    return { source: t.slice(a, b), lineOffset: lineOfOffset(t, a) - 1 };
  }
  /** The editor's own keys (PLAN D12): Run = Ctrl+Enter, Run selection = Ctrl+Shift+Enter, Abort = Escape. */
  function editorAction(e) {
    if (!e) return null;
    const mod = !!(e.ctrlKey || e.metaKey);
    if (e.key === 'Enter' && mod && !e.altKey) return e.shiftKey ? 'runSelection' : 'run';
    if (e.key === 'Escape' && !mod && !e.altKey && !e.shiftKey) return 'abort';
    return null;
  }
  /** Whether the editor text fits the setting that keeps it across a reload. */
  function persistable(text) {
    const t = String(text);
    return t.length <= EDITOR_MAX && JSON.stringify(t).length <= SETTING_JSON_MAX;
  }
  /** The Macro Error window's text: ImageJ's dialog text verbatim; an internal failure of the interpreter (a JS exception, whose text is
   *  technical) becomes the platform's sentence. → { text, line, message } */
  function errorDisplay(error, tr) {
    if (!error) return null;
    const line = Number.isFinite(Number(error.line)) ? Number(error.line) : 0;
    let message = String(error.message === undefined || error.message === null ? '' : error.message);
    if (/^Internal error/.test(message)) message = tr('err.unknown');
    const text = typeof error.dialogText === 'string' && error.dialogText ? error.dialogText : message + '\n' + tr('dlg.mac.line', { n: line });
    return { text, line, message };
  }
  /** A multi-line message as dialog rows (a message row shows one line: ij-view writes it with textContent). style = { fontSize, color, bold }
   *  of Dialog.addMessage(text, fontSize, color) (FINISH.md §4.1), copied onto every row. */
  function messageFields(text, idBase, style) {
    const lines = String(text === undefined || text === null ? '' : text).split('\n');
    return lines.map((l, k) => Object.assign({ type: 'message', id: idBase + ':' + k, label: l === '' ? NBSP : l }, style || null));
  }
  const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
  /** The layout hints a wire field may carry (FINISH.md §4.1): Dialog.addToSameRow, Dialog.setInsets, addCheckboxGroup's grid. */
  function layoutOf(f) {
    const o = {};
    if (f.sameRow === true) o.sameRow = true;
    const ins = f.insets;
    if (ins && typeof ins === 'object') {
      const n = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-100, Math.min(400, Math.round(v))) : 0);
      o.insets = { top: n(ins.top), left: n(ins.left), bottom: n(ins.bottom) };
    }
    const g = f.grid;
    if (g && typeof g === 'object' && typeof g.group === 'string' && Number.isInteger(g.columns) && g.columns > 0) o.grid = { group: g.group, columns: Math.min(g.columns, 64) };
    return o;
  }
  /** The worker's DlgField list (INTEGRATION.md §4.1, FILES.md §6.6) → IJViewPure fields. Labels are macro data: plain `label`, never a
   *  key. o.pathField(f, label) builds a `path` field (Dialog.addDirectory / addFile) with its Browse button; without it the field is
   *  a plain path text. */
  function viewFields(fields, o) {
    const out = [];
    for (const f of Array.isArray(fields) ? fields : []) {
      if (!f || typeof f.id !== 'string' || !f.id) throw macroError('dialog field without id');
      const label = f.label === undefined || f.label === null || f.label === '' ? NBSP : String(f.label);
      const opts = () => (Array.isArray(f.options) ? f.options : []).map((o) => (o && typeof o === 'object'
        ? { value: o.value, label: String(o.label === undefined || o.label === null ? o.value : o.label) }
        : { value: o, label: String(o) }));
      const fin = (x) => typeof x === 'number' && Number.isFinite(x);
      const lay = layoutOf(f);
      const start = out.length;
      switch (f.type) {
        case 'message': {
          const style = {};
          if (fin(f.fontSize) && f.fontSize > 0) style.fontSize = Math.min(f.fontSize, 96);
          if (typeof f.color === 'string' && HEX_COLOR.test(f.color)) style.color = f.color;
          if (f.bold === true) style.bold = true;
          out.push(...messageFields(f.label !== undefined ? f.label : f.value, f.id, style));
          break;
        }
        // Dialog.addImage: the bytes the worker read from a granted file, or an open image (o.image turns either into { blob })
        case 'image': {
          const img = o && typeof o.image === 'function' ? o.image(f) : null;
          if (img && img.blob) out.push({ type: 'image', id: f.id, label, blob: img.blob });
          break;
        }
        case 'date': out.push({ type: 'date', id: f.id, label, value: typeof f.value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f.value) ? f.value : '' }); break;
        case 'number': {
          const g = { type: 'number', id: f.id, label, value: Number(f.value) };
          if (fin(f.decimals)) g.decimals = f.decimals;
          if (fin(f.min)) g.min = f.min;
          if (fin(f.max)) g.max = f.max;
          // Dialog.addNumber(label, value, decimals, columns, units): the units are macro data, shown as given
          if (typeof f.units === 'string' && f.units !== '') g.units = f.units;
          out.push(g); break;
        }
        case 'slider': {
          const g = { type: 'slider', id: f.id, label, value: Number(f.value), min: fin(f.min) ? f.min : 0, max: fin(f.max) ? f.max : 100 };
          if (fin(f.step)) g.step = f.step;
          if (fin(f.decimals)) g.decimals = f.decimals;
          out.push(g); break;
        }
        case 'check': out.push({ type: 'check', id: f.id, label, value: !!f.value }); break;
        case 'choice':
        case 'radio': {
          const g = { type: f.type, id: f.id, label, value: f.value, options: opts() };
          if (fin(f.columns)) g.columns = f.columns;
          out.push(g); break;
        }
        case 'string': {
          const g = { type: 'string', id: f.id, label, value: String(f.value === undefined || f.value === null ? '' : f.value) };
          // a password field (#@ String style=password, Dialog.addString with a masked echo): masked, never remembered nor recorded
          if (f.password === true) g.password = true;
          out.push(g); break;
        }
        case 'textarea': {
          const g = { type: 'textarea', id: f.id, label, value: String(f.value === undefined || f.value === null ? '' : f.value) };
          if (fin(f.rows)) g.rows = f.rows;
          out.push(g); break;
        }
        case 'doc': out.push({ type: 'doc', id: f.id, label, value: f.value, options: opts() }); break;
        case 'path':
          if (f.pathKind === 'files') {
            // #@ File[] (FINISH.md §4.1): a list of files of the granted folders
            const g = { type: 'path', id: f.id, label, pathKind: 'files', value: (Array.isArray(f.value) ? f.value : []).map(String) };
            if (o && typeof o.filesBrowse === 'function') g.browse = o.filesBrowse(f);
            out.push(g);
          } else out.push(o && typeof o.pathField === 'function' ? o.pathField(f, label)
            : { type: 'path', id: f.id, label, value: String(f.value === undefined || f.value === null ? '' : f.value), pathKind: f.pathKind === 'file' ? 'file' : 'directory' });
          break;
        default: throw macroError('dialog field type ' + String(f.type));
      }
      if (Object.keys(lay).length) for (let k = start; k < out.length; k++) Object.assign(out[k], k === start ? lay : (lay.grid ? { grid: lay.grid } : {}));
    }
    return out;
  }
  /** The spec-level parts of a dialog.show (FINISH.md §4.1): the help (ImageJ HTML text and / or a URL the operator may open), the
   *  location, and Dialog.enableYesNoCancel's three buttons. Copied onto the view spec; the view (ij-view.js) renders them. */
  function dialogExtras(x, spec) {
    const h = x && x.help;
    if (h && typeof h === 'object') {
      const help = {};
      if (typeof h.text === 'string' && h.text) help.text = h.text.slice(0, 65536);
      // only a web page link (an operator's click opens it in a new tab, noopener); never anything a macro could use to send data
      if (typeof h.url === 'string' && /^https?:\/\/[^\s]+$/i.test(h.url)) help.url = h.url;
      if (help.text || help.url) spec.help = help;
    }
    const l = x && x.location;
    if (l && typeof l === 'object' && Number.isFinite(l.x) && Number.isFinite(l.y)) spec.location = { x: Math.round(l.x), y: Math.round(l.y) };
    const b = x && x.buttons;
    if (b && typeof b === 'object' && b.kind === 'yesNoCancel') spec.buttons = { kind: 'yesNoCancel', yes: strOf(b.yes) || 'Yes', no: strOf(b.no) || 'No' };
    return spec;
  }
  /** Dialog.addImage of an open image (src.docId) or of file bytes (src.bytes): a PNG Blob for the view. */
  async function imageBlobs(a, fields) {
    const out = new Map();
    for (const f of Array.isArray(fields) ? fields : []) {
      if (!f || f.type !== 'image' || !f.src || typeof f.src !== 'object' || typeof f.id !== 'string') continue;
      try {
        if (f.src.bytes && (f.src.bytes instanceof Uint8Array || ArrayBuffer.isView(f.src.bytes))) {
          const mime = typeof f.src.mime === 'string' && /^image\/[a-z0-9.+-]+$/i.test(f.src.mime) ? f.src.mime : 'image/png';
          out.set(f.id, { blob: new Blob([f.src.bytes], { type: mime }) });
        } else if (f.src.docId !== undefined && f.src.docId !== null && typeof a.renderPng === 'function') {
          const blob = await a.renderPng(f.src.docId);
          if (blob) out.set(f.id, { blob });
        }
      } catch (err) { console.error('[advanced-studio] macro dialog image', err); }
    }
    return out;
  }
  /** The macro preference map of the stored entry (CALL-WHITELIST §6): anything else = empty. */
  function parsePrefs(raw) {
    let o = null;
    try { o = typeof raw === 'string' ? JSON.parse(raw) : null; } catch (_) { o = null; }
    const out = {};
    if (!o || typeof o !== 'object' || o.v !== 1 || !o.prefs || typeof o.prefs !== 'object' || Array.isArray(o.prefs)) return out;
    for (const k of Object.keys(o.prefs)) if (typeof o.prefs[k] === 'string') out[k] = o.prefs[k];
    return out;
  }
  /** stored map + this run's changed keys (string values only) → the new map; the stored map is not modified. */
  function mergePrefs(stored, writes) {
    const out = Object.assign({}, stored || {});
    if (writes && typeof writes === 'object') for (const k of Object.keys(writes)) if (typeof writes[k] === 'string') out[k] = writes[k];
    return out;
  }
  /** FNV-1a (32 bits) of a byte table, hex: the name of a LUT a macro made (setLut). */
  function fnvHex(bytes) {
    let h = 0x811c9dc5;
    for (let i = 0; i < bytes.length; i++) { h ^= bytes[i] & 255; h = Math.imul(h, 16777619) >>> 0; }
    return h.toString(16);
  }
  const DROPPED = Object.freeze({ dropped: true });
  const emptyTable = (name) => ({ name, size: 0, headings: [], columns: {}, labels: null, rev: 0 });
  function macroError(text) { return Object.assign(new Error(text), { code: 'IJ_BAD_ARGS' }); }
  const docIdsOf = (x) => (Array.isArray(x) ? x.filter((v) => v !== null && v !== undefined) : []);
  /** Whether a raw Log line opens the Log window (\\Clear and \\Close do not: ImageJ's IJ.log). */
  const opensLog = (raw) => !(typeof raw === 'string' && (raw === '\\Close' || raw.indexOf('\\Clear') === 0));

  /** The Log magic of ImageJ through the shared pure implementation (ij-proc-macro.js), so the page and the worker agree. */
  function applyLogLines(lines, raw) {
    const P = typeof IJMacroProto !== 'undefined' && IJMacroProto && IJMacroProto.log && typeof IJMacroProto.log.apply === 'function' ? IJMacroProto.log : null;
    if (P && typeof P.applyInPlace === 'function') return P.applyInPlace(lines, raw, P.SLACK);
    if (P) return P.apply(lines, raw);
    // the package's page copy is absent: plain lines (the macro commands are disabled in that case, this only keeps a stray event harmless)
    return lines.concat(raw.filter((r) => typeof r === 'string' && opensLog(r)));
  }
  const isDropMarker = (l) => !!l && typeof l === 'object' && Number.isFinite(l.dropped);
  /** The lines a list shows: a list kept in place holds up to SLACK text lines past the cap, whose oldest are folded into the drop marker. */
  function shownLines(list, tr) {
    const P = typeof IJMacroProto !== 'undefined' && IJMacroProto && IJMacroProto.log ? IJMacroProto.log : null;
    const max = P && P.MAX_LINES > 0 ? P.MAX_LINES : 100000;
    let dropped = 0, n = 0;
    for (const l of list) { if (isDropMarker(l)) dropped += l.dropped; else n++; }
    let skip = n > max ? n - max : 0;
    const out = [];
    if (dropped + skip > 0) out.push(tr('dlg.mac.linesDropped', { n: dropped + skip }));
    for (const l of list) {
      if (isDropMarker(l)) continue;
      if (skip > 0) { skip--; continue; }
      out.push(String(l));
    }
    return out;
  }

  // ───────────────────────────── state ─────────────────────────────

  const M = {
    seq: 0,
    log: [],                       // the Log, raw lines as IJMacroProto.log.apply keeps them (a { dropped } marker first when capped)
    texts: new Map(),              // [Title] text windows: title → lines (every write must bump textRev: the panel repaints on it)
    textRev: new Map(),            // [Title] → count of changes to its lines
    activeText: null,
    editorText: null,              // loaded from the setting on first use
    editorFile: null,              // name of the .ijm / .txt file last opened in the editor (Save suggests it)
    persisted: null,               // the value last written to the setting
    notPersisted: false,
    persistTimer: 0,
    lastError: null,               // { text, line, editorLine | null }
    errorLine: 0,                  // editor line marked as the error line (0 = none)
    run: null,                     // { runId, lineOffset } while a run started here is in progress
    status: { kind: 'idle', text: '' },
    memPrefs: null,                // the preferences when localStorage is unusable
    panels: { editor: new Set(), log: new Set(), error: new Set(), text: new Set() },
    renderTimer: 0
  };

  const apiOf = () => IJApp.apiFor('macro');
  const trOf = (a) => (k, p) => a.tr(k, p);
  function notify(kind) { for (const inst of M.panels[kind]) { try { inst.render(); } catch (err) { console.error('[advanced-studio] macro panel', err); } } }
  function scheduleRender() {
    if (M.renderTimer) return;
    M.renderTimer = setTimeout(() => { M.renderTimer = 0; notify('log'); notify('text'); }, RENDER_MS);
  }
  // Opening a panel is asynchronous: opens and closes go through one chain so a \Close right after a line closes what the line opened.
  let windowOps = Promise.resolve();
  function windowOp(id, fn) { windowOps = windowOps.then(fn).catch((err) => console.error('[advanced-studio] macro panel ' + id, err)); return windowOps; }
  const openQuiet = (a, id, focus) => windowOp(id, () => a.openPanel(id, { focus: !!focus }));
  const closeQuiet = (a, id) => windowOp(id, () => a.closePanel(id));

  // ── Log ──
  function logLines() {
    const a = apiOf();
    return shownLines(M.log, (k, p) => a.tr(k, p));
  }
  function bumpText(t) { M.textRev.set(t, (M.textRev.get(t) || 0) + 1); }
  function receiveLog(a, raw) {
    if (!Array.isArray(raw) || !raw.length) return;
    let show = null;
    for (const r of raw) { if (r === '\\Close') show = false; else if (opensLog(r)) show = true; }
    M.log = applyLogLines(M.log, raw.map(String));
    if (show === true) openQuiet(a, 'macroLog');
    else if (show === false) closeQuiet(a, 'macroLog');
    scheduleRender();
  }
  // ── [Title] text windows (print("[Title]", …), String.show) ──
  /** A new, empty text window of that title (NewPlugin's Editor.create(name, "")), in front. */
  function openTextWindow(a, title) {
    const t = strOf(title);
    M.texts.set(t, []);
    bumpText(t);
    M.activeText = t;
    openQuiet(a, 'macroText', true);
    noteFront(a, 'text', t);
    scheduleRender();
  }
  function printToWindow(a, title, text) {
    const t = String(title);
    if (text === '\\Close') { M.texts.delete(t); M.textRev.delete(t); if (M.activeText === t) M.activeText = M.texts.size ? Array.from(M.texts.keys())[0] : null; if (!M.texts.size) closeQuiet(a, 'macroText'); scheduleRender(); return; }
    M.texts.set(t, applyLogLines(M.texts.get(t) || [], [String(text)]));
    bumpText(t);
    // a window already in front and open needs neither another open nor another front note per print
    const inFront = M.activeText === t && M.panels.text.size > 0;
    M.activeText = t;
    if (!inFront) { openQuiet(a, 'macroText'); noteFront(a, 'text', t); }
    scheduleRender();
  }

  // ── macro preferences ──
  function readPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      return parsePrefs(raw);
    } catch (_) { return Object.assign({}, M.memPrefs || {}); }
  }
  function writePrefsBack(writes) {
    if (!writes || typeof writes !== 'object' || !Object.keys(writes).length) return;
    let stored;
    let usable = true;
    try { stored = parsePrefs(localStorage.getItem(PREFS_KEY)); } catch (_) { usable = false; stored = M.memPrefs || {}; }
    const next = mergePrefs(stored, writes);
    M.memPrefs = next;
    if (!usable) return;
    try { localStorage.setItem(PREFS_KEY, JSON.stringify({ v: 1, prefs: next })); } catch (err) { console.error('[advanced-studio] macro preferences', err); }
  }

  // ── editor text ──
  function editorText(a) {
    if (M.editorText === null) {
      let v = '';
      try { v = a.settings.get(EDITOR_SETTING); } catch (err) { console.error('[advanced-studio] macro editor text', err); }
      M.editorText = typeof v === 'string' ? v : '';
      M.persisted = M.editorText;
    }
    return M.editorText;
  }
  function persistEditor(a) {
    clearTimeout(M.persistTimer);
    M.persistTimer = 0;
    const text = M.editorText === null ? '' : M.editorText;
    const ok = persistable(text);
    const value = ok ? text : '';
    if (value !== M.persisted) {
      try { a.settings.set(EDITOR_SETTING, value); M.persisted = value; } catch (err) { console.error('[advanced-studio] macro editor text', err); }
    }
    if (M.notPersisted !== !ok) { M.notPersisted = !ok; notify('editor'); }
  }
  function schedulePersist(a) {
    clearTimeout(M.persistTimer);
    M.persistTimer = setTimeout(() => persistEditor(a), PERSIST_MS);
  }

  // ───────────────────────────── the RPC host ─────────────────────────────

  /*
   * Host extensions (DOCS/studio-advanced/macros/FINISH.md §3.4): a page file that owns the state behind a method or a write op of
   * IJMacroProto (ij-cmds-ov.js: overlays, plots, Flatten; ij-cmds-edit.js: paste mode …) pushes
   *   { id, rpc: { <method>: async (api, x, host) => result }, write: { <op>: (api, x, host) => void | Promise } }
   * into self.IJMacroHostExt when it loads (before this file or after it: the array is shared). The built-in tables RPC / WRITES win;
   * an extension answers only a name of the closed lists (IJMacroProto.RPC_METHODS / WRITE_OPS), the first registered one wins, and a
   * name nobody answers is refused as before (err.macNotInBrowser). `host` = { dialogSpec(spec), DROPPED, strOf, macroError }.
   */
  const HOST_EXT = (root.IJMacroHostExt = Array.isArray(root.IJMacroHostExt) ? root.IJMacroHostExt : []);
  const hasOwn = (o, k) => !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);
  function protoHas(kind, name) {
    const P = typeof IJMacroProto !== 'undefined' && IJMacroProto ? IJMacroProto : null;
    if (!P) return false;
    return kind === 'rpc' ? hasOwn(P.RPC_METHODS, name) : Array.isArray(P.WRITE_OPS) && P.WRITE_OPS.indexOf(name) >= 0;
  }
  /** The extension handler of an RPC method ('rpc') or a write op ('write') the built-in tables do not answer, or null. */
  function extHandler(kind, name) {
    if (typeof name !== 'string' || !protoHas(kind, name)) return null;
    for (const e of HOST_EXT) {
      const t = e && e[kind];
      if (hasOwn(t, name) && typeof t[name] === 'function') return t[name];
    }
    return null;
  }
  let HOST_KIT = null;
  const hostKit = (a) => {
    if (!HOST_KIT) HOST_KIT = Object.freeze({ dialogSpec: (spec) => dialogSpec(a, spec), DROPPED, strOf, macroError });
    return HOST_KIT;
  };

  /** Write-behind ops (§4.2): each one changes page state, returns nothing to the macro. */
  const WRITES = {
    'roi.set': (a, x) => a.setRoi(x.roi || null, { docId: x.docId }),
    'display.set': (a, x) => a.setDisplay(x.docId, x.c, { min: x.min, max: x.max }),
    'display.lut': async (a, x) => {
      if (x.table !== undefined && x.table !== null) {
        const t = Uint8Array.from(x.table);
        if (t.length !== 768) throw macroError('display.lut: table');
        const name = 'macro-' + fnvHex(t);
        await a.registerLut(name, t);
        return a.setDisplay(x.docId, x.c, { lut: name });
      }
      return a.setDisplay(x.docId, x.c, { lut: String(x.name) });
    },
    'display.mode': (a, x) => a.setDisplayMode(x.docId, x.mode),
    'display.visible': (a, x) => a.macro.setVisible(x.docId, Array.isArray(x.visible) ? x.visible.map(Boolean) : []),
    'thr.set': (a, x) => a.macro.thresholds.set(x.docId, x.c, { lower: x.lower, upper: x.upper, dark: !!x.dark }),
    'thr.reset': (a, x) => a.macro.thresholds.reset(x.docId, x.c),
    'thr.mode': (a, x) => a.macro.thresholdMode(x.mode),
    'table.replace': (a, x) => (x.name === 'Results' ? a.macro.results.replace(x.table) : a.macro.tables.replace(String(x.name), x.table)),
    'table.remove': (a, x) => (x.name === 'Results' ? a.macro.results.replace(emptyTable('Results')) : a.macro.tables.remove(String(x.name))),
    // IJ.renameResults: the Results table moves to a named table and back
    'table.rename': async (a, x) => {
      const from = String(x.from), to = String(x.to);
      if (from === to) return undefined;
      if (from === 'Results') {
        await a.macro.tables.replace(to, Object.assign({}, a.macro.results.get(), { name: to }));
        return a.macro.results.replace(emptyTable('Results'));
      }
      if (to === 'Results') {
        const t = a.macro.tables.get(from);
        if (!t) return undefined;
        await a.macro.results.replace(Object.assign({}, t, { name: 'Results' }));
        return a.macro.tables.remove(from);
      }
      return a.macro.tables.rename(from, to);
    },
    'table.show': (a, x) => (x.name === 'Results' ? a.openTool('results') : a.macro.tables.show(String(x.name))),
    'rm.set': (a, x) => a.roiManager.set(Array.isArray(x.list) ? x.list : []),
    'rm.select': (a, x) => a.roiManager.select(Array.isArray(x.indices) ? x.indices : []),
    'rm.show': (a, x) => a.macro.roiManagerShow({ showAll: !!x.showAll, labels: !!x.labels }),
    'setting.set': (a, x) => a.macro.settings.set(x.key, x.value),
    'measurements.set': (a, x) => {
      const p = {};
      if (x.groups !== undefined) p.groups = x.groups;
      if (x.decimals !== undefined) p.decimals = x.decimals;
      return a.macro.measurements.set(p);
    },
    'colors.set': (a, x) => {
      const p = {};
      for (const k of ['foreground', 'background', 'selection']) if (x[k] !== undefined) p[k] = x[k];
      return a.macro.colors.set(p);
    },
    'tool.set': (a, x) => a.setTool(x.id),
    // FINISH.md §3.2: an image property (key Info = the Info property), page state kept with the session, never an undo step
    'property.set': (a, x) => a.macro.properties.set(x.docId, strOf(x.key), x.value === null || x.value === undefined ? null : strOf(x.value)),
    'status.show': (a, x) => a.macro.status(String(x.text === undefined || x.text === null ? '' : x.text)),
    'progress.show': (a, x) => a.macro.progress(x.fraction === null || x.fraction === undefined ? null : Number(x.fraction))
  };

  /** A write that fails (an image closed in between, a range the page refuses) is logged and the next one runs: the reply's mirror
   *  hands the page's real state back to the worker. An op outside the closed list is a bug of the worker side → the request fails. */
  async function applyWrites(a, writes) {
    if (!Array.isArray(writes)) return null;
    for (const w of writes) {
      const op = Array.isArray(w) ? w[0] : undefined;
      const fn = typeof op === 'string' && Object.prototype.hasOwnProperty.call(WRITES, op) ? WRITES[op] : extHandler('write', op);
      if (!fn) return a.tr('err.macNotInBrowser', { name: String(op) });
      try { await fn(a, (w[1] && typeof w[1] === 'object') ? w[1] : {}, hostKit(a)); } catch (err) { console.error('[advanced-studio] macro write ' + op, err); }
    }
    return null;
  }

  /** Dialogs the macro opens close when the run ends (abort, crash, unmount): the lane's signal goes into each spec. */
  function dialogSpec(a, spec) { return Object.assign(spec, { signal: a.macro.signal() }); }
  const strOf = (v) => String(v === undefined || v === null ? '' : v);

  async function messageBox(a, title, text, okLabel) {
    return a.dialog(dialogSpec(a, { title: strOf(title), fields: messageFields(text, 'm'), okLabel: okLabel || a.tr('dlg.ok') }));
  }

  /** getBoolean: ImageJ's YesNoCancelDialog (Yes, No, Cancel) as a Studio modal (api.choose, FINISH.md §6.1): the run's end closes exactly
   *  that modal (its signal), never another question on screen. Escape = Cancel. */
  async function askBoolean(a, x) {
    const yes = strOf(x.yes).trim() || a.tr('dlg.yes');
    const no = strOf(x.no).trim() || a.tr('dlg.no');
    const signal = a.macro.signal();
    if (signal && signal.aborted) return { cancelled: true };
    if (typeof a.choose === 'function') {
      const id = await a.choose({ title: strOf(x.title), message: strOf(x.message), dismissId: 'cancel', signal: signal || undefined,
        buttons: [{ id: 'yes', label: yes, primary: true }, { id: 'no', label: no }, { id: 'cancel', label: a.tr('dlg.cancel') }] }).promise;
      return id === 'yes' ? { value: true } : id === 'no' ? { value: false } : { cancelled: true };
    }
    const v = await a.dialog(dialogSpec(a, { title: strOf(x.title), okLabel: a.tr('dlg.ok'), fields: messageFields(x.message, 'm').concat([
      { type: 'radio', id: 'answer', label: NBSP, value: 'yes', options: [{ value: 'yes', label: yes }, { value: 'no', label: no }] }]) }));
    return v ? { value: v.answer === 'yes' } : { cancelled: true };
  }

  function selectableTitle(a, t) {
    if (Object.prototype.hasOwnProperty.call(TOOL_TITLES, t)) return 'tool';
    if (t === 'Log') return 'log';
    if (a.macro.tables.list().indexOf(t) >= 0) return 'table';
    if (M.texts.has(t)) return 'text';
    return null;
  }

  /** List.setCommands: the commands a macro can name, with the Studio package as ImageJ's "class" (PLAN §9.2). */
  function commandList(a) {
    const C = typeof IJMacroCmds !== 'undefined' ? IJMacroCmds : null;
    if (!C || !C.MACRO_COMMANDS) return [];
    const live = new Set(a.commands().map((c) => c.id));
    const pkgOf = new Map((IJApp.COMMANDS || []).map((c) => [c.id, c.pkg || 'core']));
    const out = [];
    for (const id of Object.keys(C.MACRO_COMMANDS)) {
      if (!live.has(id)) continue;
      const name = typeof C.nameOf === 'function' ? C.nameOf(id) : (C.MACRO_COMMANDS[id] && C.MACRO_COMMANDS[id].name);
      if (typeof name === 'string' && name) out.push([name, pkgOf.get(id) || 'core']);
    }
    return out;
  }

  /* The front window the worker's writers read (FILES.md §5.5 mirror.front): the Log and text windows are the page's own panels. */
  function noteFront(a, kind, title) {
    try { if (a.macro && typeof a.macro.noteFront === 'function') a.macro.noteFront(kind, title); } catch (err) { console.error('[advanced-studio] macro front window', err); }
  }

  /** RPC methods (§4.1), one handler each. */
  const RPC = {
    run: (a, x) => a.macro.runCommand(strOf(x.name), x.options === undefined ? null : x.options,
      { current: x.current === undefined ? null : x.current, vars: x.vars && typeof x.vars === 'object' ? x.vars : {}, alt: !!x.alt, shift: !!x.shift,
        rgbWeights: Array.isArray(x.rgbWeights) ? x.rgbWeights : null }),
    'dialog.show': async (a, x) => {
      // the folders and files a path field took (queued answers, Browse…): the worker adds them before it reads the values
      const grants = [];
      if (Array.isArray(x.fields) && x.fields.some((f) => f && f.type === 'path')) await ensureLoaded();
      const images = await imageBlobs(a, x.fields);
      const spec = dialogExtras(x, { title: strOf(x.title), fields: viewFields(x.fields, { pathField: (f, label) => pathField(f, label, grants),
        image: (f) => images.get(f.id) || null,
        filesBrowse: () => () => choose('file', {}).then((r) => { if (r.cancelled || r.writeRefused) return null; grants.push(r.grant); return r.vpath; }) }),
      okLabel: x.okLabel ? String(x.okLabel) : a.tr('dlg.ok') });
      // GenericDialog.hideCancelButton (Dialog.create has a Cancel button by default)
      if (x.cancel === false) spec.noCancel = true;
      const v = await a.dialog(dialogSpec(a, spec));
      if (!v) return { cancelled: true };
      const values = {};
      for (const f of x.fields || []) if (f && f.type !== 'message' && f.type !== 'image' && Object.prototype.hasOwnProperty.call(v, f.id)) values[f.id] = v[f.id];
      // Dialog.enableYesNoCancel: which of Yes / No closed the dialog (Cancel = cancelled above)
      if (spec.buttons && (v.__button === 'yes' || v.__button === 'no')) values.__button = v.__button;
      return grants.length ? { values, grants: uniqueGrants(grants) } : { values };
    },
    'dialog.message': async (a, x) => { await messageBox(a, x.title, x.text); return {}; },
    'dialog.messageCancel': async (a, x) => ({ ok: (await messageBox(a, x.title, x.text)) !== null }),
    // WaitForUserDialog: non-modal; the lane is paused, so the operator may use the menus and tools meanwhile
    'dialog.waitForUser': async (a, x) => {
      const resume = a.macro.pause();
      try {
        const v = await a.dialog(dialogSpec(a, { title: strOf(x.title), fields: messageFields(x.text, 'm'), okLabel: a.tr('dlg.ok'), nonModal: true }));
        return { ok: v !== null };
      } finally { resume(); }
    },
    // Functions.getNumber: "int decimalPlaces = (int)defaultValue==defaultValue?0:2;"
    'dialog.number': async (a, x) => {
      const value = Number(x.value);
      const v = await a.dialog(dialogSpec(a, { title: strOf(x.title), okLabel: a.tr('dlg.ok'),
        fields: [{ type: 'number', id: 'value', label: strOf(x.prompt) || NBSP, value, decimals: Number.isInteger(value) ? 0 : 2 }] }));
      return v && typeof v.value === 'number' ? { value: v.value } : { cancelled: true };
    },
    'dialog.string': async (a, x) => {
      const v = await a.dialog(dialogSpec(a, { title: strOf(x.title), okLabel: a.tr('dlg.ok'),
        fields: [{ type: 'string', id: 'value', label: strOf(x.prompt) || NBSP, value: strOf(x.value) }] }));
      return v ? { value: strOf(v.value) } : { cancelled: true };
    },
    'dialog.boolean': askBoolean,
    'error.show': async (a, x) => { await messageBox(a, a.tr('dlg.mac.errorTitle'), x.text); return {}; },
    'image.select': async (a, x) => { await a.macro.selectImage(x.docId); return { current: x.docId }; },
    'image.close': async (a, x) => ({ closed: (await a.macro.closeImages(docIdsOf(x.docIds))) || [] }),
    'image.show': async (a, x) => { await a.macro.showImages(docIdsOf(x.docIds)); return {}; },
    // local: a hidden batch image the worker keeps to itself (an id only: no page document, no mirror entry)
    'image.adopt': async (a, x) => ({ id: x.local === true ? await a.macro.adopt(x.docId, { local: true }) : await a.macro.adopt(x.docId) }),
    'window.select': async (a, x) => {
      const t = strOf(x.title);
      const kind = selectableTitle(a, t);
      if (kind === 'tool') await a.openTool(TOOL_TITLES[t]);
      else if (kind === 'log') { await a.openPanel('macroLog', { focus: true }); noteFront(a, 'log', 'Log'); }
      else if (kind === 'table') await a.macro.tables.show(t);
      else if (kind === 'text') { M.activeText = t; await a.openPanel('macroText', { focus: true }); notify('text'); noteFront(a, 'text', t); }
      return { found: kind !== null };
    },
    // Functions.close(pattern): a TextWindow titled "Results" runs "Clear Results" first; the Log's lines go with its window
    'window.close': async (a, x) => {
      const t = strOf(x.title);
      if (t === 'Log') { M.log = []; closeQuiet(a, 'macroLog'); notify('log'); return { closed: true }; }
      if (t === 'Results') { await a.macro.results.replace(emptyTable('Results')); if (a.macro.closeTool) a.macro.closeTool('results'); return { closed: true }; }
      if (M.texts.has(t)) { printToWindow(a, t, '\\Close'); return { closed: true }; }
      if (a.macro.tables.list().indexOf(t) >= 0) { await a.macro.tables.remove(t); return { closed: true }; }
      if (Object.prototype.hasOwnProperty.call(TOOL_TITLES, t) && a.macro.closeTool) return { closed: !!a.macro.closeTool(TOOL_TITLES[t]) };
      return { closed: false };
    },
    'clipboard.copy': async (a, x) => {
      try { await a.copyText(strOf(x.text)); return { ok: true }; } catch (err) { console.error('[advanced-studio] macro clipboard', err); return { ok: false }; }
    },
    flush: () => ({}),
    // ImagePlus.setTitle: any string (a blank title included) when the worker asks for it as given
    'image.rename': async (a, x) => { if (x.exact === true) await a.rename(x.docId, strOf(x.title), { exact: true }); else await a.rename(x.docId, strOf(x.title)); return {}; },
    'window.print': (a, x) => { printToWindow(a, strOf(x.title), strOf(x.text)); return {}; },
    'command.list': (a) => ({ commands: commandList(a) }),
    // FILES.md §5.4
    'vfs.pick': vfsPick,
    'vfs.confirm': vfsConfirm,
    'vfs.regrant': vfsRegrant,
    // open() of an Editor file type (F20): a text window titled with the file name, never the Macro Editor that runs the macro
    'text.open': (a, x) => {
      const t = strOf(x.title);
      M.texts.set(t, strOf(x.text).split('\n'));
      bumpText(t);
      M.activeText = t;
      openQuiet(a, 'macroText');
      noteFront(a, 'text', t);
      scheduleRender();
      return {};
    },
    'window.text': windowText,
    // FINISH.md §3.1: roiManager("…") commands the page runs on its list, Image › Show Info text, the view's geometry
    'rm.action': async (a, x) => {
      const r = await a.macro.rmAction({ docId: x.docId === undefined ? null : x.docId, cmd: strOf(x.cmd), indices: Array.isArray(x.indices) ? x.indices : [],
        arg: x.arg === undefined ? null : x.arg });
      return r && r.ok ? (Array.isArray(r.created) && r.created.length ? { ok: true, created: r.created } : { ok: true }) : { ok: false, text: strOf(r && r.text) };
    },
    'image.info': async (a, x) => ({ text: await a.macro.imageInfo(x.docId, { batch: typeof x.batch === 'boolean' ? x.batch : undefined }) }),
    'view.geometry': (a, x) => a.macro.viewGeometry(x.docId),
    // Stack.startOrthoViews / stopOrthoViews / getOrthoViews… (the controller of Orthogonal Views lives in ij-cmds-stk.js)
    'ortho.views': (a, x) => (typeof IJOrthoViews !== 'undefined' ? IJOrthoViews.rpc(a, x) : { running: false, ids: [0, 0, 0], loc: [0, 0, 0] })
  };

  /** Lines as TextPanel.save writes them: each line followed by the (POSIX) line separator. */
  function linesText(lines, a) {
    return shownLines(lines, (k, p) => a.tr(k, p)).map((l) => l + '\n').join('');
  }
  /** window.text: a text window, the Log, or a table as TextPanel.saveAs writes it (ResultsTable.saveAs: tab-delimited here, the
   *  headings and row numbers as the I/O options say). */
  function windowText(a, x) {
    const t = strOf(x.title);
    if (M.texts.has(t)) return { found: true, text: linesText(M.texts.get(t), a) };
    if (t === 'Log') return { found: true, text: linesText(M.log, a) };
    const table = t === 'Results' ? a.macro.results.get() : (a.macro.tables.list().indexOf(t) >= 0 ? a.macro.tables.get(t) : null);
    if (!table || (t === 'Results' && !table.size)) return { found: false, text: '' };
    if (typeof IJTextIo === 'undefined' || !IJTextIo || typeof IJTextIo.tableText !== 'function') throw macroError('window.text: no table writer');
    const headers = a.settings.get('ana.saveHeaders') !== false;
    const rowNumbers = a.settings.get('ana.saveRowNumbers') === true;
    return { found: true, text: IJTextIo.tableText(table, { sep: '\t', headers, rowNumbers }) };
  }

  /** The text a failed method sends back: the platform sentence of a known error code, never the exception's message. */
  function failText(a, err) {
    const key = err && typeof IJApp.errorKey === 'function' ? IJApp.errorKey(err) : '';
    return key ? a.tr(key) : a.tr('err.unknown');
  }

  /**
   * The host of one run: listens to the run's ext:macro.rpc / ext:macro.log events, serves one request at a time in arrival order and
   * drops whatever arrives once the lane is gone (abort, crash, unmount: no reply, §3.2).
   */
  function makeHost(a, runId) {
    let chain = Promise.resolve();
    let disposed = false;
    const alive = () => { const r = a.macro.running(); return !disposed && !!r && r.runId === runId; };
    async function serve(ev) {
      if (!alive()) return;
      let reply;
      try {
        const bad = await applyWrites(a, ev.writes);
        if (bad !== null) reply = { ok: false, error: { text: bad } };
        else if (!alive()) return;
        else {
          const fn = typeof ev.method === 'string' && Object.prototype.hasOwnProperty.call(RPC, ev.method) ? RPC[ev.method] : extHandler('rpc', ev.method);
          if (!fn) reply = { ok: false, error: { text: a.tr('err.macNotInBrowser', { name: strOf(ev.method) }) } };
          else {
            if (typeof a.macro.takeError === 'function') a.macro.takeError();
            const result = await fn(a, ev.args && typeof ev.args === 'object' ? ev.args : {}, hostKit(a));
            // a question the run's end closed (abort, crash, unmount): the request is dropped, as every request of a gone lane
            if (result === DROPPED) return;
            // a page method that reported its error instead of throwing (rename …): the request fails with it
            const reported = typeof a.macro.takeError === 'function' ? a.macro.takeError() : null;
            reply = reported ? { ok: false, error: { text: failText(a, reported) } } : { ok: true, result };
          }
        }
      } catch (err) {
        console.error('[advanced-studio] macro request ' + strOf(ev.method), err);
        reply = { ok: false, error: { text: failText(a, err) } };
      }
      if (!alive()) return;
      const msg = Object.assign({ runId, reqId: ev.reqId }, reply);
      // a flush (the write-behind batch) needs no mirror: the worker drops it
      if (reply.ok && ev.method !== 'flush') msg.mirror = a.macro.mirror();
      await a.call('macro.reply', msg);
    }
    const offs = [
      a.on('ext:macro.rpc', (ev) => {
        if (!ev || ev.runId !== runId || disposed) return;
        chain = chain.then(() => serve(ev)).catch((err) => console.error('[advanced-studio] macro reply', err));
      }),
      a.on('ext:macro.log', (ev) => { if (ev && ev.runId === runId && !disposed) receiveLog(a, ev.lines); }),
      a.on('ext:macro.vfs', (ev) => { if (ev && ev.runId === runId && !disposed) vfsEvent(ev); })
    ];
    return {
      dispose() { disposed = true; for (const off of offs) { try { off(); } catch (_) { /* the view is gone */ } } },
      idle: () => chain
    };
  }

  // ───────────────────────────── runs ─────────────────────────────

  function setStatus(kind, text) { M.status = { kind, text }; notify('editor'); }
  function textsFor(a) {
    const out = {};
    const keys = typeof IJMacroProto !== 'undefined' && IJMacroProto && Array.isArray(IJMacroProto.TEXT_KEYS) ? IJMacroProto.TEXT_KEYS : [];
    for (const k of keys) out[k] = a.tr(k);
    return out;
  }

  /**
   * Runs a macro text. o = { name, arg, lineOffset } — lineOffset: the editor line of the source's line 1 minus one when the text comes
   * from the editor (the error line is then marked there); null otherwise. → RunResult (§3.1).
   */
  async function startRun(source, o) {
    const opt = o || {};
    const a = apiOf();
    if (!a.macro) throw Object.assign(new Error('package macro is not available'), { code: 'IJ_MODULE_MISSING' });
    if (M.run || a.macro.running()) throw Object.assign(new Error('a macro is running'), { code: 'IJ_MACRO_BUSY' });
    // the Files section's own read of the workspace changes (macro.vfs) holds the busy state for a moment: a run waits for it
    if (V.refreshing) {
      await V.refreshing;
      if (M.run || a.macro.running()) throw Object.assign(new Error('a macro is running'), { code: 'IJ_MACRO_BUSY' });
    }
    // the operator's own long step still runs (api.macro.start refuses it too)
    if (typeof a.state === 'function' && a.state().busy) throw Object.assign(new Error('a step is running'), { code: 'IJ_MACRO_STEP_BUSY' });
    if (M.persistTimer) persistEditor(a);
    const runId = 'r' + (++M.seq);
    if (X.batchRun && opt.batch) X.batchRun.runId = runId;
    const lineOffset = Number.isInteger(opt.lineOffset) ? opt.lineOffset : null;
    const host = makeHost(a, runId);
    M.run = { runId, lineOffset };
    if (lineOffset !== null && M.errorLine) { M.errorLine = 0; notify('editor'); }
    setStatus('running', a.tr('dlg.mac.running'));
    let result = null;
    try {
      await ensureLoaded();
      if (V.refreshing) await V.refreshing;
      touchRoots();
      const args = {
        runId, source: String(source), name: opt.name ? String(opt.name) : 'Macro', arg: strOf(opt.arg),
        texts: textsFor(a), prefs: readPrefs(), log: logLines(), options: { fastPath: true, syncLoops: false, syncRecursion: false },
        vfs: vfsRunArgs()
      };
      // EXTRAS.md §10.1: an entry of an installed set, a batch, the variables Fiji shows as outputs
      if (opt.entry) args.entry = opt.entry;
      if (opt.batch) args.batch = opt.batch;
      if (Array.isArray(opt.readVars) && opt.readVars.length) args.readVars = opt.readVars.slice();
      result = await a.macro.start(args);
    } catch (err) {
      setStatus('idle', '');
      throw err;
    } finally {
      host.dispose();
      M.run = null;
    }
    finishRun(a, result, lineOffset);
    return result;
  }

  function finishRun(a, result, lineOffset) {
    const r = result || {};
    writePrefsBack(r.prefsWrites);
    const undo = r.undo && Array.isArray(r.undo.dropped) ? r.undo.dropped : [];
    if (undo.length) {
      const docs = (a.state() && a.state().docs) || [];
      for (const id of undo) { const d = docs.find((x) => x.docId === id); a.toast('warn.macUndoDropped', { title: d && d.name ? d.name : String(id) }); }
    }
    const tr = trOf(a);
    if (r.error && !r.error.silent) {
      const d = errorDisplay(r.error, tr);
      if (/^Internal error/.test(String(r.error.message))) console.error('[advanced-studio] macro', r.error.message);
      M.lastError = { text: d.text, line: d.line, editorLine: lineOffset !== null && d.line > 0 ? d.line + lineOffset : null };
      if (M.lastError.editorLine) M.errorLine = M.lastError.editorLine;
      setStatus('error', tr('dlg.mac.line', { n: d.line }) + ': ' + d.message.split('\n')[0]);
      notify('error');
      openQuiet(a, 'macroError', true);
    } else if (r.aborted) setStatus('aborted', tr('dlg.mac.aborted'));
    else setStatus('finished', tr('dlg.mac.finished'));
    vfsAfterRun(a, r.vfs);
  }

  function abortRun() {
    const a = apiOf();
    if (a.macro && a.macro.running()) a.macro.abort();
  }

  // ───────────────────────────── files (FILES.md) ─────────────────────────────

  const VFS = () => (typeof IJMacroVFS !== 'undefined' && IJMacroVFS ? IJMacroVFS : null);
  /** Feature detection of the File System Access pickers (Chromium); never the user agent. */
  const hasFn = (name) => { try { return typeof root[name] === 'function'; } catch (_) { return false; } };
  const storageApi = () => { try { const n = root.navigator; return n && n.storage ? n.storage : null; } catch (_) { return null; } };

  function hex16() {
    const b = new Uint8Array(8);
    const c = root.crypto;
    if (c && typeof c.getRandomValues === 'function') c.getRandomValues(b);
    else for (let i = 0; i < 8; i++) b[i] = Math.floor(Math.random() * 256);
    let s = '';
    for (let i = 0; i < 8; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16);
    return s;
  }

  const V = {
    mountId: hex16(),              // FILES.md F13 / F14: the worker's /tmp/ and dialog statics live as long as this id
    dbP: null, mem: { roots: new Map(), aliases: new Map(), settings: new Map(), macros: new Map(), params: new Map() },
    loaded: false, loading: null,
    roots: [],                     // granted roots: the stored record + `snapshot` (this page session only)
    aliases: [],                   // AliasRecord
    perm: new Map(),               // rootId → 'granted' | 'prompt' | 'denied' (FSA queryPermission for the mode the root needs)
    settings: { defaultMode: 'ask', collapsed: false },
    queue: { folders: [], files: [] },   // answers picked before (or during) a run: { vpath, rootId }
    scan: null, scanTimer: 0, scanSeq: 0,
    needs: [],                     // machine paths without an alias: { literal, prefixes }
    levels: new Map(),             // literal → the alias level chosen in its row
    changes: new Map(), dirty: new Set(), deliveries: new Map(), changesLoaded: false, refreshing: null,
    estimate: null, persisted: null, persistAsked: false, writeRefusedNote: false,
    pause: null, pauseSeq: 0, ver: 0
  };
  function filesChanged() { V.ver++; notify('editor'); }

  // ── IndexedDB 'lumen3d-ij-macro' (an in-memory copy keeps the page session working when the store is blocked) ──
  function idbRequest(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('indexedDB request'));
    });
  }
  function openDb() {
    return new Promise((resolve) => {
      let idb = null;
      try { idb = root.indexedDB || null; } catch (_) { idb = null; }
      if (!idb || typeof idb.open !== 'function') { resolve(null); return; }
      let req;
      try { req = idb.open(DB_NAME, DB_VERSION); } catch (err) { console.error('[advanced-studio] macro files store', err); resolve(null); return; }
      req.onupgradeneeded = (e) => {
        const db = req.result || (e && e.target && e.target.result);
        for (const name of Object.keys(DB_STORES)) {
          const names = db.objectStoreNames;
          if (names && typeof names.contains === 'function' && names.contains(name)) continue;
          db.createObjectStore(name, { keyPath: DB_STORES[name] });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { console.error('[advanced-studio] macro files store', req.error); resolve(null); };
      req.onblocked = () => resolve(null);
    });
  }
  const dbOpen = () => { if (!V.dbP) V.dbP = openDb(); return V.dbP; };
  async function dbAll(store) {
    const db = await dbOpen();
    if (db) {
      try { return await idbRequest(db.transaction([store], 'readonly').objectStore(store).getAll()) || []; } catch (err) { console.error('[advanced-studio] macro files store', err); }
    }
    return Array.from(V.mem[store].values());
  }
  async function dbPut(store, rec) {
    V.mem[store].set(rec[DB_STORES[store]], rec);
    const db = await dbOpen();
    if (!db) return;
    try { await idbRequest(db.transaction([store], 'readwrite').objectStore(store).put(rec)); } catch (err) { console.error('[advanced-studio] macro files store', err); }
  }
  async function dbDelete(store, key) {
    V.mem[store].delete(key);
    const db = await dbOpen();
    if (!db) return;
    try { await idbRequest(db.transaction([store], 'readwrite').objectStore(store).delete(key)); } catch (err) { console.error('[advanced-studio] macro files store', err); }
  }

  // ── roots ──
  const fsaFilesRoot = (r) => r.kind === 'files' && Array.isArray(r.entries);
  /** Whether the root's writes land in the browser workspace (the overlay of FILES.md §4.4). */
  const isOverlay = (r) => r.kind === 'downloads' || r.kind === 'snapshot' || (r.kind === 'files' && !Array.isArray(r.entries)) || (r.kind === 'fsa' && r.target === 'overlay');
  /** The FSA permission a root needs: writing in place needs readwrite, anything else reads. */
  const neededMode = (r) => (r.kind === 'fsa' && r.target === 'inplace' && r.mode !== 'readonly' ? 'readwrite' : 'read');
  /** The handles whose permission a root needs, with the mode each needs: a folder, or each file of a Files root of handles (a save
   *  picker's file is written in place). */
  function permTargets(r) {
    if (r.kind === 'fsa') return r.handle ? [{ handle: r.handle, mode: neededMode(r) }] : [];
    if (fsaFilesRoot(r)) return r.entries.map((e) => ({ handle: e.handle, mode: e.writable && r.mode !== 'readonly' ? 'readwrite' : 'read' }));
    return [];
  }
  const handleRoot = (r) => r.kind === 'fsa' || fsaFilesRoot(r);
  function rootState(r) {
    if (handleRoot(r)) return V.perm.get(r.id) === 'granted' ? 'ready' : 'prompt';
    if (r.kind === 'snapshot' || (r.kind === 'files' && !Array.isArray(r.entries))) return r.snapshot ? 'ready' : 'stale';
    return 'ready';
  }
  const downloadsGrant = () => ({ id: DOWNLOADS_ID, name: 'Downloads', kind: 'downloads', target: 'overlay', mode: 'allow', folderName: 'Downloads' });
  /** RootGrant (FILES.md §3.2), structured-cloned to the worker: handles and File objects travel as they are. */
  function grantOf(r) {
    if (!r) return null;
    if (r.kind === 'downloads') return downloadsGrant();
    const g = { id: r.id, name: r.name, kind: r.kind, target: isOverlay(r) ? 'overlay' : 'inplace', mode: r.mode, folderName: r.folderName };
    if (r.kind === 'fsa') g.handle = r.handle;
    if (fsaFilesRoot(r)) g.entries = r.entries.map((e) => ({ name: e.name, handle: e.handle, writable: !!e.writable }));
    else if (r.kind === 'snapshot' || r.kind === 'files') g.snapshot = r.snapshot ? { rels: r.snapshot.rels.slice(), files: r.snapshot.files.slice(), dirs: r.snapshot.dirs.slice() } : null;
    if (r.writeRefused) g.writeRefused = true;
    return g;
  }
  const rootById = (id) => V.roots.find((r) => r.id === id) || null;
  const grantById = (id) => (id === DOWNLOADS_ID ? downloadsGrant() : grantOf(rootById(id)));
  const grantsList = () => V.roots.map(grantOf).concat([downloadsGrant()]);
  function uniqueGrants(list) { const seen = new Set(); return list.filter((g) => g && !seen.has(g.id) && seen.add(g.id)); }
  const aliasesList = () => V.aliases.map((x) => ({ literal: x.literal, rootId: x.rootId, ci: !!x.ci, createdAt: x.createdAt }));

  /** The names a folder copy holds (FNV-1a of the sorted relative paths): a workspace goes back only onto the folder it was made
   *  over, never onto another folder of the same name (FILES.md §3.1). */
  function snapshotPrint(snap) {
    const rels = (snap && Array.isArray(snap.rels) ? snap.rels.map(String) : []).sort();
    const text = rels.join('\n');
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i) & 0xffff; h = Math.imul(h, 16777619) >>> 0; }
    return rels.length + ':' + h.toString(16);
  }
  /** The stored form: never the snapshot's File objects (that would copy the user's folder into the browser). */
  function recordOf(r) {
    const o = { v: 1, id: r.id, name: r.name, kind: r.kind, target: r.target, mode: r.mode, folderName: r.folderName, createdAt: r.createdAt, lastUsedAt: r.lastUsedAt };
    if (typeof r.snapPrint === 'string') o.snapPrint = r.snapPrint;
    if (r.kind === 'fsa') o.handle = r.handle;
    if (fsaFilesRoot(r)) o.entries = r.entries.map((e) => ({ name: e.name, handle: e.handle, writable: !!e.writable }));
    if (r.writeRefused) o.writeRefused = true;
    return o;
  }
  function rootFromRecord(o) {
    if (!o || o.v !== 1 || typeof o.id !== 'string' || !/^[0-9a-f]{16}$/.test(o.id) || typeof o.name !== 'string' || !o.name) return null;
    if (['fsa', 'snapshot', 'files'].indexOf(o.kind) < 0) return null;
    if (o.kind === 'fsa' && !(o.handle && typeof o.handle === 'object')) return null;
    const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
    const r = {
      id: o.id, name: o.name, kind: o.kind, mode: MODES.indexOf(o.mode) >= 0 ? o.mode : 'ask',
      target: o.kind === 'fsa' && o.target === 'inplace' && !o.writeRefused ? 'inplace' : 'overlay',
      folderName: typeof o.folderName === 'string' && o.folderName ? o.folderName : o.name, writeRefused: !!o.writeRefused,
      createdAt: num(o.createdAt), lastUsedAt: num(o.lastUsedAt), snapshot: null
    };
    if (o.kind === 'snapshot' && typeof o.snapPrint === 'string') r.snapPrint = o.snapPrint;
    if (o.kind === 'fsa') r.handle = o.handle;
    if (o.kind === 'files' && Array.isArray(o.entries)) r.entries = o.entries.filter((e) => e && typeof e.name === 'string' && e.handle).map((e) => ({ name: e.name, handle: e.handle, writable: !!e.writable }));
    return r;
  }
  const saveRoot = (r) => dbPut('roots', recordOf(r));
  async function refreshPermission(r) {
    if (!handleRoot(r)) return;
    let st = 'granted';
    for (const t of permTargets(r)) {
      let one = 'prompt';
      try { one = typeof t.handle.queryPermission === 'function' ? await t.handle.queryPermission({ mode: t.mode }) : 'granted'; }
      catch (err) { console.error('[advanced-studio] macro folder permission', err); }
      if (one !== 'granted') { st = one === 'denied' ? 'denied' : 'prompt'; if (st === 'prompt') break; }
    }
    V.perm.set(r.id, st);
  }
  /** requestPermission on every handle of a root, all called inside the click that asked (the browser's prompt needs the gesture).
   *  → Promise<'granted' | 'prompt' | 'denied'>. */
  function requestRootPermission(r, mode) {
    const asks = permTargets(r).map((t) => {
      const m = mode === 'readwrite' && t.mode === 'readwrite' ? 'readwrite' : t.mode;
      try { return typeof t.handle.requestPermission === 'function' ? Promise.resolve(t.handle.requestPermission({ mode: m })) : Promise.resolve('granted'); }
      catch (err) { return Promise.reject(err); }
    });
    return Promise.all(asks).then((states) => (states.every((x) => x === 'granted') ? 'granted' : states.indexOf('denied') >= 0 ? 'denied' : 'prompt'));
  }

  function ensureLoaded() {
    if (V.loaded) return Promise.resolve();
    if (V.loading) return V.loading;
    V.loading = (async () => {
      try {
        const [recs, als, sets] = await Promise.all([dbAll('roots'), dbAll('aliases'), dbAll('settings')]);
        V.roots = recs.map(rootFromRecord).filter(Boolean).sort((p, q) => p.createdAt - q.createdAt);
        V.aliases = als.filter((x) => x && typeof x.literal === 'string' && x.literal && typeof x.rootId === 'string')
          .map((x) => ({ literal: x.literal, rootId: x.rootId, ci: !!x.ci, createdAt: typeof x.createdAt === 'number' ? x.createdAt : 0 }));
        for (const s of sets) {
          if (!s || typeof s.key !== 'string') continue;
          if (s.key === 'defaultMode' && MODES.indexOf(s.value) >= 0) V.settings.defaultMode = s.value;
          else if (s.key === 'collapsed') V.settings.collapsed = !!s.value;
        }
        for (const r of V.roots) await refreshPermission(r);
      } catch (err) { console.error('[advanced-studio] macro files store', err); }
      V.loaded = true;
      V.loading = null;
      filesChanged();
    })();
    return V.loading;
  }
  function touchRoots() {
    const now = Date.now();
    for (const r of V.roots) if (rootState(r) === 'ready') { r.lastUsedAt = now; saveRoot(r); }
  }
  function newRoot(kind, folderName, extra) {
    const now = Date.now();
    let id = hex16();
    while (rootById(id)) id = hex16();
    const name = VFS().rootName(V.roots.map((x) => x.name), folderName);
    return Object.assign({ id, name, kind, target: 'overlay', mode: V.settings.defaultMode, folderName, writeRefused: false, createdAt: now, lastUsedAt: now, snapshot: null }, extra);
  }
  /** A folder handle (picker or drop): the same folder granted again keeps its root (FILES.md §3.1). */
  async function addFsaRoot(handle, writeRefused) {
    await ensureLoaded();
    for (const r of V.roots) {
      if (r.kind !== 'fsa') continue;
      let same = false;
      try { same = !!(await r.handle.isSameEntry(handle)); } catch (_) { same = false; }
      if (!same) continue;
      if (writeRefused) { r.writeRefused = true; r.target = 'overlay'; }
      else if (r.writeRefused) { r.writeRefused = false; r.target = 'inplace'; }
      r.handle = handle;
      r.lastUsedAt = Date.now();
      await saveRoot(r);
      await refreshPermission(r);
      filesChanged();
      return r;
    }
    const r = newRoot('fsa', String(handle.name), { handle, target: writeRefused ? 'overlay' : 'inplace', writeRefused: !!writeRefused });
    // the row shows its permission state from the start
    await refreshPermission(r);
    if (!rootById(r.id)) V.roots.push(r);
    await saveRoot(r);
    filesChanged();
    return r;
  }
  /** A folder read as a copy (webkitdirectory, a dropped folder): a stale root of the same folder name takes it back, keeping its
   *  workspace and aliases (folders are chosen again at each visit in these browsers). */
  async function addSnapshotRoot(s) {
    await ensureLoaded();
    const print = snapshotPrint(s.snapshot);
    // the same name AND the same files (a root stored before the print existed is taken on its name)
    let r = V.roots.find((x) => x.kind === 'snapshot' && !x.snapshot && x.folderName === s.folderName && (x.snapPrint === undefined || x.snapPrint === print));
    if (r) { r.snapshot = s.snapshot; r.snapPrint = print; r.lastUsedAt = Date.now(); }
    else { r = newRoot('snapshot', s.folderName, { snapshot: s.snapshot, snapPrint: print }); V.roots.push(r); }
    await saveRoot(r);
    filesChanged();
    return r;
  }
  /** A folder copy as a root of its own, even when a stale root has its name. */
  async function addNewSnapshotRoot(s, print) {
    const r = newRoot('snapshot', s.folderName, { snapshot: s.snapshot, snapPrint: print });
    V.roots.push(r);
    await saveRoot(r);
    filesChanged();
    return r;
  }
  /** Loose files (open / save pickers, a dropped file) share one root, `Files` (FILES.md §3.2). */
  async function addLooseFile(item) {
    await ensureLoaded();
    let r = V.roots.find((x) => x.kind === 'files') || null;
    if (!r) {
      r = newRoot('files', 'Files', item.handle ? { entries: [] } : { snapshot: { rels: [], files: [], dirs: [] } });
      V.roots.push(r);
    }
    let name;
    if (item.handle) {
      const base = String(item.handle.name);
      if (!Array.isArray(r.entries)) { r.entries = []; r.snapshot = null; }
      let same = null;
      for (const e of r.entries) {
        if (e.name !== base && !sameStem(e.name, base)) continue;
        let isSame = false;
        try { isSame = e.handle === item.handle || (typeof e.handle.isSameEntry === 'function' && await e.handle.isSameEntry(item.handle)); } catch (_) { isSame = false; }
        if (isSame) { same = e; break; }
      }
      if (same) {
        name = same.name;
        same.handle = item.handle;
        same.writable = !!item.writable;
      } else {
        name = uniqueName(base, r.entries.map((e) => e.name));
        r.entries.push({ name, handle: item.handle, writable: !!item.writable });
      }
    } else {
      if (Array.isArray(r.entries)) throw macroError('a file without a handle in a root of handles');
      const base = String(item.file.name);
      const s = r.snapshot || { rels: [], files: [], dirs: [] };
      const i = s.rels.findIndex((rel, k) => (rel === base || sameStem(rel, base)) && sameFile(s.files[k], item.file));
      if (i >= 0) { s.files[i] = item.file; name = s.rels[i]; }
      else { name = uniqueName(base, s.rels); s.rels.push(name); s.files.push(item.file); }
      r.snapshot = s;
    }
    r.lastUsedAt = Date.now();
    await saveRoot(r);
    await refreshPermission(r);
    filesChanged();
    return { root: r, name };
  }
  const splitExt = (n) => { const d = n.lastIndexOf('.'); return d > 0 ? [n.slice(0, d), n.slice(d)] : [n, '']; };
  /** `name-2.ext` of a pick whose bare name another pick of the same root already holds. */
  function sameStem(have, base) {
    const [hs, he] = splitExt(have), [bs, be] = splitExt(base);
    return he === be && new RegExp('^' + bs.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '-\\d+$').test(hs);
  }
  function uniqueName(base, taken) {
    if (taken.indexOf(base) < 0) return base;
    const [stem, ext] = splitExt(base);
    for (let k = 2; ; k++) { const n = stem + '-' + k + ext; if (taken.indexOf(n) < 0) return n; }
  }
  const sameFile = (a, b) => !!a && !!b && a === b || (!!a && !!b && a.size === b.size && a.lastModified === b.lastModified);
  async function removeRoot(papi, r) {
    if (running()) return;
    if (isOverlay(r)) {
      await refreshChanges(papi, [r.id]);
      const ch = V.changes.get(r.id);
      if (ch && changeCount(ch) > 0) { if (!(await discardRoot(papi, r))) return; }
      // a workspace known to be empty goes with its root; one whose content could not be read is left alone
      else if (ch) await papi.call('macro.vfs', Object.assign(vfsBase(papi), { op: 'discard', rootId: r.id }));
    }
    V.roots = V.roots.filter((x) => x !== r);
    V.perm.delete(r.id); V.changes.delete(r.id); V.deliveries.delete(r.id); V.dirty.delete(r.id);
    V.queue.folders = V.queue.folders.filter((q) => q.rootId !== r.id);
    V.queue.files = V.queue.files.filter((q) => q.rootId !== r.id);
    await dbDelete('roots', r.id);
    filesChanged();
    scheduleScan(0);
  }

  // ── aliases (FILES.md §3.3) ──
  const ciLiteral = (l) => /^[A-Za-z]:\//.test(l) || l.indexOf('//') === 0;
  function covered(literal) {
    return V.aliases.some((al) => {
      if (!rootById(al.rootId)) return false;
      return al.ci ? literal.toLowerCase().indexOf(al.literal.toLowerCase()) === 0 : literal.indexOf(al.literal) === 0;
    });
  }
  function prefixesOf(literal, given) {
    if (Array.isArray(given) && given.length && given.every((p) => typeof p === 'string' && p)) return given.slice();
    const F = VFS();
    return F ? F.aliasPrefixes(literal) : [literal];
  }
  function addNeed(literal, prefixes) {
    const l = String(literal);
    if (!l || V.needs.some((n) => n.literal === l)) return;
    V.needs.push({ literal: l, prefixes: prefixesOf(l, prefixes) });
  }
  /** Machine paths without an alias: the last runs' and the scan's, in that order. */
  function pendingNeeds() {
    const out = [];
    const seen = new Set();
    const scanned = V.scan ? V.scan.machinePaths.map((l) => ({ literal: String(l), prefixes: prefixesOf(String(l)) })) : [];
    for (const n of V.needs.concat(scanned)) {
      if (seen.has(n.literal) || covered(n.literal)) continue;
      seen.add(n.literal);
      out.push(n);
    }
    return out;
  }
  async function setAlias(literal, rootId) {
    const rec = { literal, rootId, ci: ciLiteral(literal), createdAt: Date.now() };
    // stored first: the alias the Files section shows is the one a reload will find
    await dbPut('aliases', rec);
    V.aliases = V.aliases.filter((x) => x.literal !== literal).concat([rec]);
    V.needs = V.needs.filter((n) => !covered(n.literal));
    filesChanged();
    scheduleScan(0);
  }
  async function removeAlias(literal) {
    V.aliases = V.aliases.filter((x) => x.literal !== literal);
    await dbDelete('aliases', literal);
    filesChanged();
    scheduleScan(0);
  }

  // ── pickers: each opens inside the click that called it (the browser refuses a picker without a gesture) ──
  function inputPicker(o) {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      if (o.directory) { input.webkitdirectory = true; input.setAttribute('webkitdirectory', ''); }
      if (o.multiple) input.multiple = true;
      let done = false;
      const finish = (v) => { if (!done) { done = true; resolve(v); } };
      input.addEventListener('change', () => { const f = Array.from(input.files || []); finish(f.length ? f : null); });
      input.addEventListener('cancel', () => finish(null));
      input.click();
    });
  }
  /** Files of <input webkitdirectory>: webkitRelativePath = '<folder>/<rel>'. Directories are only known through their files. */
  function snapshotOfFiles(files) {
    let folderName = '';
    const rels = [], list = [], dirs = new Set();
    for (const f of files) {
      const segs = String(f.webkitRelativePath || '').split('/').filter((s) => s !== '');
      if (segs.length < 2) continue;
      if (!folderName) folderName = segs[0];
      if (segs[0] !== folderName) continue;
      rels.push(segs.slice(1).join('/'));
      list.push(f);
      for (let i = 2; i < segs.length; i++) dirs.add(segs.slice(1, i).join('/') + '/');
    }
    return folderName ? { folderName, snapshot: { rels, files: list, dirs: Array.from(dirs).sort() } } : null;
  }
  function readAllEntries(dir) {
    return new Promise((resolve, reject) => {
      const reader = dir.createReader();
      const out = [];
      const next = () => reader.readEntries((batch) => { if (!batch || !batch.length) resolve(out); else { for (const e of batch) out.push(e); next(); } }, reject);
      next();
    });
  }
  const entryFile = (e) => new Promise((resolve, reject) => e.file(resolve, reject));
  /** A dropped folder (webkitGetAsEntry), walked here: the worker gets the File list, entries do not clone. */
  async function snapshotOfEntry(dirEntry) {
    const rels = [], files = [], dirs = [];
    async function walk(d, prefix) {
      for (const k of await readAllEntries(d)) {
        if (k.isDirectory) { dirs.push(prefix + k.name + '/'); await walk(k, prefix + k.name + '/'); }
        else if (k.isFile) {
          try { files.push(await entryFile(k)); rels.push(prefix + k.name); } catch (err) { console.error('[advanced-studio] macro dropped file', err); }
        }
      }
    }
    await walk(dirEntry, '');
    return { folderName: String(dirEntry.name), snapshot: { rels, files, dirs } };
  }
  function pickFailure(err, kind, o) {
    // Chromium: write permission refused for a readwrite folder → the folder can still be read (writes then go to the workspace)
    if (err && err.name === 'NotAllowedError' && kind === 'directory' && !o.readOnly) return { writeRefused: true };
    if (!err || err.name !== 'AbortError') console.error('[advanced-studio] macro picker', err);
    return { cancelled: true };
  }
  /** Starts the browser picker synchronously (call it first in a click handler) → Promise of what was picked. */
  function startPicker(kind, o) {
    const opt = o || {};
    const fail = (err) => pickFailure(err, kind, opt);
    try {
      if (kind === 'directory') {
        if (hasFn('showDirectoryPicker')) {
          return Promise.resolve(root.showDirectoryPicker({ mode: opt.readOnly ? 'read' : 'readwrite' }))
            .then((handle) => (handle ? { fsa: handle, readOnly: !!opt.readOnly } : { cancelled: true }), fail);
        }
        return inputPicker({ directory: true }).then((files) => { const s = files ? snapshotOfFiles(files) : null; return s ? { snap: s } : { cancelled: true }; });
      }
      if (kind === 'save') {
        if (!hasFn('showSaveFilePicker')) return Promise.resolve({ cancelled: true });
        return Promise.resolve(root.showSaveFilePicker({ suggestedName: opt.suggested || undefined }))
          .then((handle) => (handle ? { fileHandle: handle, writable: true } : { cancelled: true }), fail);
      }
      if (hasFn('showOpenFilePicker')) {
        return Promise.resolve(root.showOpenFilePicker({ multiple: false }))
          .then((hs) => (hs && hs[0] ? { fileHandle: hs[0], writable: false } : { cancelled: true }), fail);
      }
      return inputPicker({}).then((files) => (files ? { file: files[0] } : { cancelled: true }));
    } catch (err) { return Promise.resolve(fail(err)); }
  }
  /** What a picker returned → the root it went into: { vpath, grant } | { cancelled } | { writeRefused }. */
  async function adoptPick(res) {
    if (!res || res.cancelled) return { cancelled: true };
    if (res.fsa) { const r = await addFsaRoot(res.fsa, res.readOnly); return { vpath: '/' + r.name + '/', grant: grantOf(r) }; }
    if (res.writeRefused) return { writeRefused: true };
    if (res.snap) { const r = await addSnapshotRoot(res.snap); return { vpath: '/' + r.name + '/', grant: grantOf(r) }; }
    if (res.fileHandle) { const l = await addLooseFile({ handle: res.fileHandle, writable: res.writable }); return { vpath: '/' + l.root.name + '/' + l.name, grant: grantOf(l.root) }; }
    if (res.file) { const l = await addLooseFile({ file: res.file }); return { vpath: '/' + l.root.name + '/' + l.name, grant: grantOf(l.root) }; }
    return { cancelled: true };
  }
  const choose = (kind, o) => startPicker(kind, o).then(adoptPick);

  // ── the worker's pickers, questions and permission requests (FILES.md §6.3, §6.4): one pause strip at a time ──
  /** p = { state, text, actions, … } → the reply its buttons give; DROPPED when the run ends first (the strip closes, nothing is sent). */
  function pauseFor(a, p) {
    const fallback = DROPPED;
    return new Promise((resolve) => {
      const signal = a.macro.signal();
      if (signal && signal.aborted) { resolve(fallback); return; }
      const resume = a.macro.pause();
      let settled = false;
      const onAbort = () => finish(fallback);
      function finish(v) {
        if (settled) return;
        settled = true;
        if (signal) signal.removeEventListener('abort', onAbort);
        if (V.pause === p) V.pause = null;
        try { resume(); } catch (err) { console.error('[advanced-studio] macro resume', err); }
        notify('editor');
        resolve(v);
      }
      p.seq = ++V.pauseSeq;
      p.finish = finish;
      p.settled = () => settled;
      if (signal) signal.addEventListener('abort', onAbort);
      V.pause = p;
      openQuiet(a, 'macroEditor', true);
      notify('editor');
    });
  }
  function suggestedName(defaultName, ext) {
    const d = strOf(defaultName), e = strOf(ext);
    return !e || d.toLowerCase().endsWith(e.toLowerCase()) ? d : d + e;
  }
  /** A name typed for /Downloads/: one path segment. */
  function cleanFileName(s) {
    const n = strOf(s).trim().replace(/[\\/]+/g, '_');
    return n && n !== '.' && n !== '..' && n.indexOf('\u0000') < 0 ? n : '';
  }
  async function vfsPick(a, x) {
    await ensureLoaded();
    const kind = x.kind === 'file' || x.kind === 'save' ? x.kind : 'directory';
    if (kind !== 'save') {
      const q = kind === 'file' ? V.queue.files : V.queue.folders;
      while (q.length) {
        const ans = q.shift();
        const g = grantById(ans.rootId);
        filesChanged();
        if (g) return { vpath: ans.vpath, grant: g };
      }
    }
    const fsaDir = kind === 'directory' && hasFn('showDirectoryPicker');
    const suggested = suggestedName(x.defaultName, x.ext);
    const p = { kind, state: kind === 'save' && !hasFn('showSaveFilePicker') ? 'saveName' : 'pick', text: strOf(x.prompt), value: suggested,
      hint: fsaDir ? 'dlg.mac.files.blockedHint' : null, readOnlyOption: fsaDir };
    p.actions = {
      choose(readOnly) {
        const pr = choose(kind, { readOnly: !!readOnly, suggested });
        pr.then((r) => {
          if (p.settled()) return;
          if (r.writeRefused) { p.state = 'pickReadOnly'; notify('editor'); return; }
          if (!r.cancelled) p.finish({ vpath: r.vpath, grant: r.grant });
        }).catch((err) => console.error('[advanced-studio] macro picker', err));
      },
      save(name) {
        const n = cleanFileName(name);
        if (n) p.finish({ vpath: '/Downloads/' + n, grant: downloadsGrant() });
      },
      cancel: () => p.finish({ cancelled: true })
    };
    return pauseFor(a, p);
  }
  function vfsConfirm(a, x) {
    const key = Object.prototype.hasOwnProperty.call(CONFIRM_KEYS, x.action) ? CONFIRM_KEYS[x.action] : CONFIRM_KEYS.overwrite;
    const p = { state: 'confirm', text: a.tr(key, { path: strOf(x.path), to: strOf(x.to) }) };
    p.actions = { allow: () => p.finish({ choice: 'allow' }), refuse: () => p.finish({ choice: 'refuse' }), abort: () => p.finish({ choice: 'abort' }) };
    return pauseFor(a, p);
  }
  async function vfsRegrant(a, x) {
    await ensureLoaded();
    const r = rootById(x.rootId);
    const targets = r && handleRoot(r) ? permTargets(r) : [];
    if (!targets.length || !targets.every((t) => t.handle && typeof t.handle.requestPermission === 'function')) return { ok: false };
    // one question for a folder written in place: readwrite (it covers read), not a read prompt then a write prompt
    const mode = x.mode === 'readwrite' || neededMode(r) === 'readwrite' ? 'readwrite' : 'read';
    const p = { state: 'regrant', text: a.tr('dlg.mac.pause.regrant', { name: strOf(x.root) || r.name }) };
    p.actions = {
      allow() {
        requestRootPermission(r, mode).then((state) => {
          V.perm.set(r.id, state);
          filesChanged();
          if (!p.settled()) p.finish(state === 'granted' ? { ok: true, grant: grantOf(r) } : { ok: false });
        }, (err) => console.error('[advanced-studio] macro folder permission', err));
      },
      cancel: () => p.finish({ ok: false })
    };
    return pauseFor(a, p);
  }
  /** A Dialog.addDirectory / addFile field: an empty default takes the next queued answer; Browse… picks without pausing (its cancel
   *  leaves the field as it was, as GenericDialog's Browse button does). */
  function pathField(f, label, grants) {
    const kind = f.pathKind === 'file' ? 'file' : 'directory';
    let value = strOf(f.value);
    if (value === '') {
      const q = kind === 'file' ? V.queue.files : V.queue.folders;
      while (q.length && value === '') {
        const ans = q.shift();
        const g = grantById(ans.rootId);
        if (g) { value = ans.vpath; grants.push(g); }
      }
      filesChanged();
    }
    return {
      type: 'path', id: f.id, label, value, pathKind: kind,
      browse: () => choose(kind, {}).then((r) => {
        if (r.cancelled || r.writeRefused) return null;
        grants.push(r.grant);
        return r.vpath;
      })
    };
  }

  // ── worker events, runs ──
  function vfsEvent(ev) {
    if (ev.type === 'firstOverlayWrite') askPersist();
    else if (ev.type === 'changed' && typeof ev.rootId === 'string') { V.dirty.add(ev.rootId); filesChanged(); }
  }
  /** navigator.storage.persist() once per page session, at the first write to the browser workspace (FILES.md §5.3). */
  function askPersist() {
    if (V.persistAsked) return;
    V.persistAsked = true;
    const s = storageApi();
    let p = null;
    try { if (s && typeof s.persist === 'function') p = s.persist(); } catch (err) { console.error('[advanced-studio] macro storage', err); }
    Promise.resolve(p).catch((err) => console.error('[advanced-studio] macro storage', err)).then(() => refreshEstimate());
  }
  async function refreshEstimate() {
    const s = storageApi();
    if (!s || typeof s.estimate !== 'function') return;
    try {
      const e = await s.estimate();
      if (e && Number.isFinite(e.usage) && Number.isFinite(e.quota)) { V.estimate = { usage: e.usage, quota: e.quota }; filesChanged(); }
    } catch (err) { console.error('[advanced-studio] macro storage', err); }
    try {
      if (typeof s.persisted === 'function') { const was = V.persisted; V.persisted = (await s.persisted()) === true; if (was !== V.persisted) filesChanged(); }
    } catch (err) { console.error('[advanced-studio] macro storage', err); }
  }
  function vfsTexts(a) {
    const out = textsFor(a);
    for (const k of README_KEYS) out[k] = a.tr(k);
    return out;
  }
  /** The mount id of this Studio open: a new one each time the Studio is opened afresh (api.macro.mountSeq), so /tmp/ starts empty. */
  function mountIdNow() {
    let seq = null;
    try { const a = apiOf(); seq = a && a.macro && typeof a.macro.mountSeq === 'function' ? a.macro.mountSeq() : null; } catch (_) { seq = null; }
    if (seq !== null && seq !== V.mountSeq) { if (V.mountSeq !== undefined) V.mountId = hex16(); V.mountSeq = seq; }
    return V.mountId;
  }
  const vfsBase = (a) => ({ roots: grantsList(), aliases: aliasesList(), mountId: mountIdNow(), texts: vfsTexts(a) });
  const vfsRunArgs = () => ({ roots: grantsList(), aliases: aliasesList(), mountId: mountIdNow(), queue: { folders: V.queue.folders.length, files: V.queue.files.length } });
  const changeCount = (ch) => (ch ? ch.files.length + ch.deleted.length + ch.renamed.length : 0);
  const overlayIds = () => V.roots.filter(isOverlay).map((r) => r.id).concat([DOWNLOADS_ID]);
  function vfsAfterRun(a, fv) {
    const ids = new Set(V.dirty);
    if (fv && typeof fv === 'object') {
      for (const n of Array.isArray(fv.needs) ? fv.needs : []) if (n && n.kind === 'alias' && typeof n.literal === 'string') addNeed(n.literal, n.prefixes);
      // a root the run changed again: the links built before no longer hold its results
      for (const id of Array.isArray(fv.changedRoots) ? fv.changedRoots : []) if (typeof id === 'string') { ids.add(id); V.deliveries.delete(id); }
      if (Array.isArray(fv.needs) && fv.needs.length) {
        if (V.settings.collapsed) { V.settings.collapsed = false; dbPut('settings', { key: 'collapsed', value: false }); }
        openQuiet(a, 'macroEditor', false);
      }
    }
    filesChanged();
    if (ids.size) refreshChanges(a, Array.from(ids)).then(() => refreshEstimate());
  }
  /** Workspace changes, read one root after the other; a run started meanwhile waits for the read (macro.vfs holds the busy state). */
  function refreshChanges(a, ids) {
    const p = (V.refreshing || Promise.resolve()).then(() => readChanges(a, ids)).catch((err) => console.error('[advanced-studio] macro workspace', err));
    V.refreshing = p;
    p.then(() => { if (V.refreshing === p) V.refreshing = null; });
    return p;
  }
  async function readChanges(a, ids) {
    if (running()) return;
    await ensureLoaded();
    for (const id of ids || overlayIds()) {
      if (!grantById(id)) { V.changes.delete(id); continue; }
      let res = null;
      try { res = await a.call('macro.vfs', Object.assign(vfsBase(a), { op: 'changes', rootId: id })); } catch (err) { console.error('[advanced-studio] macro workspace', err); return; }
      if (res && Array.isArray(res.files) && Array.isArray(res.deleted) && Array.isArray(res.renamed)) { V.changes.set(id, res); V.dirty.delete(id); }
    }
    filesChanged();
  }
  async function deliverRoot(papi, id) {
    if (running()) return;
    const res = await papi.call('macro.vfs', Object.assign(vfsBase(papi), { op: 'deliver', rootId: id }), { labelKey: 'op.macZip' });
    if (!res || typeof res !== 'object') return;
    if (res.kind === 'zip' && res.file) V.deliveries.set(id, [{ name: strOf(res.name), file: res.file }]);
    else if (res.kind === 'files' && Array.isArray(res.files)) V.deliveries.set(id, res.files.filter((f) => f && f.file).map((f) => ({ name: strOf(f.name), file: f.file })));
    else { V.deliveries.delete(id); await refreshChanges(papi, [id]); }
    filesChanged();
    refreshEstimate();
  }
  /** One download per click, so the browser never asks about multiple downloads. */
  function downloadFile(file, name) {
    const url = URL.createObjectURL(file);
    const link = el('a', { href: url, download: name });
    document.body.appendChild(link);
    link.click();
    if (link.parentNode) link.parentNode.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), LINK_TTL_MS);
  }
  async function discardRoot(papi, r) {
    const n = changeCount(V.changes.get(r.id));
    const ok = await papi.dialog({ title: papi.tr('dlg.mac.files.discard'), okLabel: papi.tr('dlg.mac.files.discard'),
      fields: messageFields(papi.tr('dlg.mac.files.discardConfirm', { n, name: '/' + r.name + '/' }), 'm') });
    if (!ok) return false;
    const res = await papi.call('macro.vfs', Object.assign(vfsBase(papi), { op: 'discard', rootId: r.id }));
    if (res === null || res === undefined) return false;
    V.changes.delete(r.id); V.deliveries.delete(r.id); V.dirty.delete(r.id);
    filesChanged();
    refreshEstimate();
    return true;
  }

  // ── the pre-run scan (FILES.md §6.1, §6.2) ──
  function scheduleScan(ms) {
    clearTimeout(V.scanTimer);
    V.scanTimer = setTimeout(() => { V.scanTimer = 0; runScan().catch((err) => console.error('[advanced-studio] macro scan', err)); }, ms === undefined ? SCAN_MS : ms);
  }
  async function runScan() {
    const a = apiOf();
    const seq = ++V.scanSeq;
    const source = M.editorText === null ? '' : M.editorText;
    let res = null;
    if (source.trim()) {
      try { await ensureLoaded(); res = await a.call('macro.scan', { source, aliases: aliasesList() }); } catch (err) { console.error('[advanced-studio] macro scan', err); res = null; }
    }
    if (seq !== V.scanSeq) return;
    const arr = (v) => (Array.isArray(v) ? v : []);
    V.scan = res && typeof res === 'object' ? { folders: arr(res.folders), files: arr(res.files), machinePaths: arr(res.machinePaths).filter((l) => typeof l === 'string') } : null;
    filesChanged();
  }
  /** The editor opened: the grants are read, the storage estimate and (once) the workspace changes refreshed. */
  function filesOpened(papi) {
    ensureLoaded().then(() => {
      refreshEstimate();
      if (!V.changesLoaded && !running()) { V.changesLoaded = true; return refreshChanges(papi); }
      return null;
    }).catch((err) => console.error('[advanced-studio] macro files', err));
    scheduleScan(0);
  }

  // ───────────────────────────── windows ─────────────────────────────

  function el(tag, props) {
    const e = document.createElement(tag);
    if (props) {
      for (const k of Object.keys(props)) {
        const v = props[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else if (k === 'on') { for (const ev of Object.keys(v)) e.addEventListener(ev, v[ev]); }
        else if (k === 'attrs') { for (const at of Object.keys(v)) e.setAttribute(at, v[at]); }
        else e[k] = v;
      }
    }
    for (let i = 2; i < arguments.length; i++) {
      const kids = Array.isArray(arguments[i]) ? arguments[i] : [arguments[i]];
      for (const kid of kids) if (kid) e.appendChild(kid);
    }
    return e;
  }
  const button = (label, onClick, cls, attrs) => el('button', { type: 'button', class: 'ij-btn' + (cls ? ' ' + cls : ''), text: label, attrs, on: { click: onClick } });
  const stop = (e) => { if (e.preventDefault) e.preventDefault(); if (e.stopPropagation) e.stopPropagation(); };
  // a run started here counts from the click: api.macro.start commits a pending paste before the lane exists
  const running = () => { if (M.run) return true; const a = apiOf(); return !!(a.macro && a.macro.running()); };

  // ── the pause strip and the Files section of the Macro Editor (FILES.md §6.5, §11, §3) ──
  /** Interactive elements carry a key so a rebuilt section gives the keyboard focus back to the same control. */
  function keyed(node, k) { node.setAttribute('data-fkey', k); return node; }
  function focusedKey(container) {
    let ae = null;
    try { ae = document.activeElement || null; } catch (_) { ae = null; }
    if (!ae || typeof ae.getAttribute !== 'function') return null;
    if (typeof container.contains === 'function' && !container.contains(ae)) return null;
    return ae.getAttribute('data-fkey');
  }
  function findKeyed(n, k) {
    if (n.getAttribute && n.getAttribute('data-fkey') === k) return n;
    for (const c of Array.from(n.children || [])) { const hit = findKeyed(c, k); if (hit) return hit; }
    return null;
  }
  function refocus(container, k) {
    if (!k) return;
    const hit = findKeyed(container, k);
    if (hit && typeof hit.focus === 'function') hit.focus();
  }
  function selectField(labelText, value, options, onChange, fkey) {
    const sel = keyed(el('select', { class: 'ij-mac-files-select' }, options.map((o) => el('option', { value: o.value, text: o.label, selected: o.value === value }))), fkey);
    sel.value = value;
    sel.addEventListener('change', () => onChange(sel.value));
    return el('label', { class: 'ij-mac-files-field' }, el('span', { text: labelText }), sel);
  }

  const CONFIRM_GUARD_MS = 500;
  function buildPause(papi) {
    const tr = (k, p) => papi.tr(k, p);
    const box = el('div', { class: 'ij-mac-pause', hidden: true, attrs: { role: 'group', 'aria-live': 'assertive' } });
    let key = '';
    function render() {
      const p = V.pause;
      const k = p ? p.seq + ':' + p.state : '';
      if (k === key) return;
      key = k;
      box.hidden = !p;
      if (!p) { box.replaceChildren(); return; }
      const text = (s) => el('p', { class: 'ij-mac-pause-text', text: s });
      const kids = [], acts = [];
      let input = null;
      switch (p.state) {
        case 'pick':
          // the worker's prompt is macro data: verbatim
          kids.push(text(p.text));
          if (p.hint) kids.push(el('p', { class: 'ij-mac-pause-hint', text: tr(p.hint) }));
          acts.push(button(tr('dlg.mac.pause.choose'), () => p.actions.choose(false), 'ij-btn--primary'));
          if (p.readOnlyOption) acts.push(button(tr('dlg.mac.files.chooseReadOnly'), () => p.actions.choose(true)));
          acts.push(button(tr('dlg.cancel'), () => p.actions.cancel()));
          break;
        case 'pickReadOnly':
          kids.push(text(p.text), el('p', { class: 'ij-mac-pause-hint', text: tr('dlg.mac.files.writeRefused') }));
          acts.push(button(tr('dlg.mac.files.chooseReadOnly'), () => p.actions.choose(true), 'ij-btn--primary'));
          acts.push(button(tr('dlg.cancel'), () => p.actions.cancel()));
          break;
        case 'saveName': {
          kids.push(text(p.text));
          const field = el('input', { type: 'text', class: 'ij-mac-pause-input', value: p.value, attrs: { spellcheck: 'false', autocomplete: 'off' } });
          field.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { stop(e); p.actions.save(field.value); } else if (e.key === 'Escape') { stop(e); p.actions.cancel(); }
          });
          input = field;
          kids.push(el('label', { class: 'ij-mac-pause-field' }, el('span', { text: tr('dlg.mac.pause.saveName') }), field));
          acts.push(button(tr('dlg.mac.pause.save'), () => p.actions.save(field.value), 'ij-btn--primary'));
          acts.push(button(tr('dlg.cancel'), () => p.actions.cancel()));
          break;
        }
        case 'confirm': {
          kids.push(text(p.text));
          const shownAt = Date.now();
          // a keyboard activation (detail 0) in the strip's first half second is a key pressed for something else
          acts.push(button(tr('dlg.mac.pause.allowRun'), (e) => { if (e && e.detail === 0 && Date.now() - shownAt < CONFIRM_GUARD_MS) return; p.actions.allow(); }, 'ij-btn--primary'));
          acts.push(button(tr('dlg.mac.pause.refuse'), () => p.actions.refuse()));
          acts.push(button(tr('dlg.mac.pause.abort'), () => p.actions.abort(), 'ij-btn--danger'));
          break;
        }
        case 'regrant':
          kids.push(text(p.text));
          acts.push(button(tr('dlg.mac.pause.allow'), () => p.actions.allow(), 'ij-btn--primary'));
          acts.push(button(tr('dlg.cancel'), () => p.actions.cancel()));
          break;
        default: break;
      }
      box.replaceChildren(...kids, el('div', { class: 'ij-mac-pause-actions' }, acts));
      // a key already on its way (the Enter that closed a waitForUser) must not grant a whole root: the confirmation focuses Refuse
      const target = input || (p.state === 'confirm' ? acts[1] : acts[0]);
      if (target && typeof target.focus === 'function') target.focus();
    }
    return { el: box, render };
  }

  function setMode(papi, r, v) {
    if (MODES.indexOf(v) < 0) return;
    r.mode = v;
    saveRoot(r).then(() => refreshPermission(r)).then(() => filesChanged()).catch((err) => papi.error(err));
  }
  function setTarget(papi, r, v) {
    if (v !== 'inplace' && v !== 'overlay') return;
    r.target = v;
    saveRoot(r).then(() => refreshPermission(r)).then(() => filesChanged()).catch((err) => papi.error(err));
  }
  function addFolderClick(papi, readOnly) {
    const pr = choose('directory', { readOnly });
    pr.then((r) => {
      V.writeRefusedNote = !!r.writeRefused;
      filesChanged();
      if (!r.cancelled && !r.writeRefused) scheduleScan(0);
    }).catch((err) => papi.error(err));
  }
  function aliasClick(papi, levelOf) {
    const pr = choose('directory', {});
    pr.then((r) => {
      if (r.writeRefused) { V.writeRefusedNote = true; filesChanged(); return null; }
      if (r.cancelled) return null;
      return setAlias(levelOf(), r.grant.id);
    }).catch((err) => papi.error(err));
  }
  function queueClick(papi, kind) {
    const pr = choose(kind, {});
    pr.then((r) => {
      if (r.writeRefused) { V.writeRefusedNote = true; filesChanged(); return; }
      if (r.cancelled) return;
      (kind === 'file' ? V.queue.files : V.queue.folders).push({ vpath: r.vpath, rootId: r.grant.id });
      filesChanged();
    }).catch((err) => papi.error(err));
  }
  function regrantClick(papi, r) {
    requestRootPermission(r, neededMode(r)).then((state) => { V.perm.set(r.id, state); filesChanged(); }, (err) => papi.error(err));
  }
  /** A root read as a copy comes back stale after a reload: the folder (or the files) chosen again refill it. */
  function rechooseClick(papi, r) {
    const pr = r.kind === 'files' ? inputPicker({ multiple: true }) : inputPicker({ directory: true });
    pr.then(async (files) => {
      if (!files) return;
      if (r.kind === 'files') r.snapshot = { rels: files.map((f) => String(f.name)), files: files.slice(), dirs: [] };
      else {
        const s = snapshotOfFiles(files);
        if (!s) return;
        const print = snapshotPrint(s.snapshot);
        if (r.snapPrint !== undefined && r.snapPrint !== print) {
          // another folder (or this one with other files): its workspace goes onto it only when the operator says so
          await refreshChanges(papi, [r.id]);
          const n = changeCount(V.changes.get(r.id));
          const attach = n === 0 || await papi.dialog({ title: papi.tr('dlg.mac.files.rechoose'), okLabel: papi.tr('dlg.mac.files.attach'),
            fields: messageFields(papi.tr('dlg.mac.files.otherFolder', { name: '/' + r.name + '/', folder: s.folderName, n }), 'm') });
          if (!attach) { await addNewSnapshotRoot(s, print); return; }
        }
        r.snapshot = s.snapshot;
        r.snapPrint = print;
        r.folderName = s.folderName;
      }
      r.lastUsedAt = Date.now();
      await saveRoot(r);
      filesChanged();
    }).catch((err) => papi.error(err));
  }
  function onDrop(papi, e) {
    const dt = e.dataTransfer;
    const items = dt && dt.items ? Array.from(dt.items) : [];
    const jobs = [];
    // every item is read inside the drop event: the browser empties the list once it returns
    for (const it of items) {
      if (!it || it.kind !== 'file') continue;
      if (hasFn('showDirectoryPicker') && typeof it.getAsFileSystemHandle === 'function') {
        jobs.push(Promise.resolve(it.getAsFileSystemHandle()).then((h) => (h ? { handle: h } : null)));
        continue;
      }
      const entry = typeof it.webkitGetAsEntry === 'function' ? it.webkitGetAsEntry() : null;
      if (entry && entry.isDirectory) jobs.push(snapshotOfEntry(entry).then((s) => ({ snap: s })));
      else if (entry && entry.isFile) jobs.push(entryFile(entry).then((f) => ({ file: f })));
      else {
        const f = typeof it.getAsFile === 'function' ? it.getAsFile() : null;
        if (f) jobs.push(Promise.resolve({ file: f }));
      }
    }
    if (!jobs.length) return;
    Promise.all(jobs.map((j) => j.catch((err) => { console.error('[advanced-studio] macro drop', err); return null; }))).then(async (res) => {
      for (const x of res) {
        if (!x) continue;
        if (x.handle) { if (x.handle.kind === 'directory') await addFsaRoot(x.handle, false); else await addLooseFile({ handle: x.handle, writable: false }); }
        else if (x.snap) await addSnapshotRoot(x.snap);
        else if (x.file) await addLooseFile({ file: x.file });
      }
      scheduleScan(0);
    }).catch((err) => papi.error(err));
  }
  function dropZone(papi) {
    const base = 'ij-mac-files-drop';
    const z = el('div', { class: base, text: papi.tr('dlg.mac.files.drop') });
    z.addEventListener('dragover', (e) => { stop(e); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; z.className = base + ' ij-mac-files-drop-over'; });
    z.addEventListener('dragleave', () => { z.className = base; });
    z.addEventListener('drop', (e) => { stop(e); z.className = base; onDrop(papi, e); });
    return z;
  }
  function changesBlock(papi, r, busy) {
    const ch = V.changes.get(r.id);
    const n = changeCount(ch);
    const got = V.deliveries.get(r.id);
    const kids = [];
    if (ch && n) kids.push(el('span', { class: 'ij-mac-files-meta', text: papi.tr('dlg.mac.files.changes', { n }) }));
    if (n) { const b = keyed(button(papi.tr('dlg.mac.files.download'), () => { deliverRoot(papi, r.id).catch((err) => papi.error(err)); }), 'deliver:' + r.id); b.disabled = busy; kids.push(b); }
    if (got) {
      got.forEach((it, i) => kids.push(keyed(button(papi.tr('dlg.mac.files.downloadLink', { name: it.name }), () => downloadFile(it.file, it.name), 'ij-mac-files-link'), 'link:' + r.id + ':' + i)));
      if (n) { const d = keyed(button(papi.tr('dlg.mac.files.discard'), () => { discardRoot(papi, r).catch((err) => papi.error(err)); }, 'ij-btn--danger'), 'discard:' + r.id); d.disabled = busy; kids.push(d); }
    }
    return kids.length ? el('div', { class: 'ij-mac-files-changes' }, kids) : null;
  }
  function rootRow(papi, r, busy) {
    const tr = (k, p) => papi.tr(k, p);
    const st = rootState(r);
    const head = el('div', { class: 'ij-mac-files-head' },
      el('span', { class: 'ij-mac-files-name', text: '/' + r.name + '/' }),
      el('span', { class: 'ij-mac-files-meta', text: tr(KIND_KEYS[r.kind]) }),
      el('span', { class: 'ij-mac-files-state' + (st === 'ready' ? '' : ' ij-mac-files-warn'), text: tr(STATE_KEYS[st]) }));
    const ctl = [selectField(tr('dlg.mac.files.mode'), r.mode, MODES.map((m) => ({ value: m, label: tr(MODE_KEYS[m]) })), (v) => setMode(papi, r, v), 'mode:' + r.id)];
    if (r.kind === 'fsa' && !r.writeRefused) {
      ctl.push(selectField(tr('dlg.mac.files.target'), r.target, [{ value: 'inplace', label: tr('dlg.mac.files.targetInplace') }, { value: 'overlay', label: tr('dlg.mac.files.targetOverlay') }],
        (v) => setTarget(papi, r, v), 'target:' + r.id));
    } else if (!fsaFilesRoot(r)) {
      ctl.push(el('span', { class: 'ij-mac-files-field' }, el('span', { text: tr('dlg.mac.files.target') }), el('span', { class: 'ij-mac-files-meta', text: tr('dlg.mac.files.targetOverlay') })));
    }
    if (st === 'prompt') ctl.push(keyed(button(tr('dlg.mac.files.regrant'), () => regrantClick(papi, r), 'ij-btn--primary'), 'regrant:' + r.id));
    if (st === 'stale') ctl.push(keyed(button(tr('dlg.mac.files.rechoose'), () => rechooseClick(papi, r), 'ij-btn--primary'), 'rechoose:' + r.id));
    const rm = keyed(button(tr('dlg.mac.files.remove'), () => { removeRoot(papi, r).catch((err) => papi.error(err)); }, 'ij-btn--danger'), 'remove:' + r.id);
    rm.disabled = busy;
    ctl.push(rm);
    const kids = [head, el('div', { class: 'ij-mac-files-controls' }, ctl)];
    if (r.writeRefused) kids.push(el('p', { class: 'ij-mac-files-note', text: tr('dlg.mac.files.writeRefused') }));
    const ch = changesBlock(papi, r, busy);
    if (ch) kids.push(ch);
    return el('li', { class: 'ij-mac-files-row ij-mac-files-root' }, kids);
  }
  function filesContent(papi, busy) {
    const tr = (k, p) => papi.tr(k, p);
    const F = VFS();
    const fsa = hasFn('showDirectoryPicker');
    const out = [];
    const note = (text, warn) => el('p', { class: 'ij-mac-files-note' + (warn ? ' ij-mac-files-warn' : ''), text });
    if (!fsa) out.push(note(tr('dlg.mac.files.browserNote')));
    // WebKit may delete a site's storage after 7 days without a visit unless it is persistent (PLAN §10.6)
    if (!fsa && V.persisted !== true) out.push(note(tr('dlg.mac.files.evictNote')));
    const acts = [keyed(button(tr('dlg.mac.files.addFolder'), () => addFolderClick(papi, false), 'ij-btn--primary'), 'add')];
    if (fsa) acts.push(keyed(button(tr('dlg.mac.files.chooseReadOnly'), () => addFolderClick(papi, true)), 'add-ro'));
    if (!F) for (const b of acts) b.disabled = true;
    out.push(el('div', { class: 'ij-mac-files-actions' }, acts, F ? dropZone(papi) : null));
    if (fsa) out.push(note(tr('dlg.mac.files.blockedHint')));
    if (V.writeRefusedNote) out.push(note(tr('dlg.mac.files.writeRefused'), true));
    // granted roots, then /Downloads/ while it holds results
    const rows = V.roots.map((r) => rootRow(papi, r, busy));
    const dl = changesBlock(papi, { id: DOWNLOADS_ID, name: 'Downloads', kind: 'downloads' }, busy);
    if (dl) {
      rows.push(el('li', { class: 'ij-mac-files-row ij-mac-files-root' },
        el('div', { class: 'ij-mac-files-head' }, el('span', { class: 'ij-mac-files-name', text: '/Downloads/' }), el('span', { class: 'ij-mac-files-meta', text: tr('dlg.mac.files.kindDownloads') })), dl));
    }
    if (!V.roots.length) out.push(note(tr('dlg.mac.files.empty')));
    if (rows.length) out.push(el('ul', { class: 'ij-mac-files-list' }, rows));
    // paths written in macros (aliases), and the machine paths that still need one
    const aliasRows = [];
    for (const al of V.aliases) {
      const r = rootById(al.rootId);
      const rm = keyed(button(tr('dlg.mac.files.remove'), () => { removeAlias(al.literal).catch((err) => papi.error(err)); }), 'alias-rm:' + al.literal);
      if (r) aliasRows.push(el('li', { class: 'ij-mac-files-row' }, el('span', { class: 'ij-mac-files-path', text: tr('dlg.mac.files.aliasRow', { literal: al.literal, name: '/' + r.name + '/' }) }), rm));
      else {
        const ch = keyed(button(tr('dlg.mac.files.aliasChoose', { literal: al.literal }), () => aliasClick(papi, () => al.literal), 'ij-btn--primary'), 'alias-ch:' + al.literal);
        ch.disabled = !F;
        aliasRows.push(el('li', { class: 'ij-mac-files-row' }, el('span', { class: 'ij-mac-files-path', text: al.literal }), ch, rm));
      }
    }
    for (const n of pendingNeeds()) {
      const level = V.levels.get(n.literal);
      const cur = n.prefixes.indexOf(level) >= 0 ? level : n.prefixes[0];
      const holder = { value: cur };
      const lvl = selectField(tr('dlg.mac.files.aliasLevel'), cur, n.prefixes.map((x) => ({ value: x, label: x })), (v) => { holder.value = v; V.levels.set(n.literal, v); }, 'need-lvl:' + n.literal);
      const ch = keyed(button(tr('dlg.mac.files.aliasChoose', { literal: n.literal }), () => aliasClick(papi, () => holder.value), 'ij-btn--primary'), 'need:' + n.literal);
      ch.disabled = !F;
      aliasRows.push(el('li', { class: 'ij-mac-files-row ij-mac-files-need' }, ch, lvl));
    }
    if (aliasRows.length) out.push(el('p', { class: 'ij-mac-files-sub', text: tr('dlg.mac.files.aliases') }), el('ul', { class: 'ij-mac-files-list' }, aliasRows));
    // the pickers the macro text asks for, answered one click each before Run
    const sc = V.scan;
    const nFolders = sc ? sc.folders.length : 0, nFiles = sc ? sc.files.length : 0;
    const ready = V.queue.folders.length + V.queue.files.length;
    if (nFolders || nFiles || ready) {
      const items = [];
      const pickRow = (pick, i, kind, answers) => {
        const ans = answers[i];
        const b = keyed(button(tr('dlg.mac.files.queuePick', { prompt: strOf(pick && pick.prompt) }), () => queueClick(papi, kind)), 'q:' + kind + ':' + i);
        // answers are a FIFO: only the next unanswered pick of each kind is offered
        b.disabled = !F || !!ans || i !== answers.length;
        return el('li', { class: 'ij-mac-files-row' }, b, ans ? el('span', { class: 'ij-mac-files-path', text: ans.vpath }) : null);
      };
      if (sc) {
        sc.folders.forEach((p, i) => items.push(pickRow(p, i, 'directory', V.queue.folders)));
        sc.files.forEach((p, i) => items.push(pickRow(p, i, 'file', V.queue.files)));
      }
      const foot = [el('span', { class: 'ij-mac-files-meta', text: tr('dlg.mac.files.queueReady', { n: ready }) })];
      if (ready) foot.push(keyed(button(tr('dlg.mac.files.queueClear'), () => { V.queue.folders = []; V.queue.files = []; filesChanged(); }), 'q-clear'));
      out.push(el('div', { class: 'ij-mac-files-queue' },
        el('p', { class: 'ij-mac-files-sub', text: tr('dlg.mac.files.queue', { folders: nFolders, files: nFiles }) }),
        items.length ? el('ul', { class: 'ij-mac-files-list' }, items) : null,
        el('div', { class: 'ij-mac-files-actions' }, foot)));
    }
    if (V.estimate && F) out.push(el('p', { class: 'ij-mac-files-storage', text: tr('dlg.mac.files.storage', { used: F.formatBytes(V.estimate.usage), quota: F.formatBytes(V.estimate.quota) }) }));
    return out;
  }
  function buildFiles(papi) {
    const toggle = el('button', { type: 'button', class: 'ij-mac-files-toggle', text: papi.tr('dlg.mac.files.title'), attrs: { 'aria-expanded': 'true' } });
    const body = el('div', { class: 'ij-mac-files-body' });
    toggle.addEventListener('click', () => {
      V.settings.collapsed = !V.settings.collapsed;
      dbPut('settings', { key: 'collapsed', value: V.settings.collapsed });
      if (!V.settings.collapsed) refreshEstimate();
      filesChanged();
    });
    const box = el('section', { class: 'ij-mac-files', attrs: { 'aria-label': papi.tr('dlg.mac.files.title') } }, toggle, body);
    let key = '';
    function render() {
      const busy = running();
      const k = V.ver + ':' + (busy ? 1 : 0);
      if (k === key) return;
      key = k;
      toggle.setAttribute('aria-expanded', V.settings.collapsed ? 'false' : 'true');
      body.hidden = V.settings.collapsed;
      if (V.settings.collapsed) { body.replaceChildren(); return; }
      const fk = focusedKey(body);
      body.replaceChildren(...filesContent(papi, busy));
      refocus(body, fk);
    }
    return { el: box, render };
  }

  /** Macro Editor: a plain textarea with line numbers; keyboard only works (the Tab key keeps moving the focus). */
  function buildEditor(rootEl, papi) {
    const text = editorText(papi);
    const ta = el('textarea', { class: 'ij-mac-text', wrap: 'off', value: text,
      attrs: { spellcheck: 'false', 'aria-label': papi.tr('dlg.mac.editorTitle'), autocomplete: 'off', autocapitalize: 'off', 'aria-keyshortcuts': 'Control+Enter Control+Shift+Enter Escape' } });
    const gutter = el('div', { class: 'ij-mac-gutter', attrs: { 'aria-hidden': 'true' } });
    const status = el('span', { class: 'ij-mac-status', attrs: { role: 'status', 'aria-live': 'polite' } });
    const note = el('p', { class: 'ij-note', text: papi.tr('dlg.mac.notPersisted') });
    const runBtn = button(papi.tr('dlg.mac.run'), () => runFrom(false), 'ij-btn--primary', { title: papi.tr('dlg.mac.run') + ' (Ctrl+Enter)', 'aria-keyshortcuts': 'Control+Enter' });
    const selBtn = button(papi.tr('dlg.mac.runSelection'), () => runFrom(true), '', { title: papi.tr('dlg.mac.runSelection') + ' (Ctrl+Shift+Enter)', 'aria-keyshortcuts': 'Control+Shift+Enter' });
    const abortBtn = button(papi.tr('dlg.mac.abort'), () => abortRun(), 'ij-btn--danger', { title: papi.tr('dlg.mac.abort') + ' (Esc)', 'aria-keyshortcuts': 'Escape' });
    const openBtn = button(papi.tr('dlg.mac.open'), () => openMacroFile());
    const saveBtn = button(papi.tr('dlg.mac.save'), () => saveMacroFile());
    // Editor › Macros › Install Macros: the text becomes the installed set, named after the editor's file (an operator install: AutoRun runs)
    const installBtn = button(papi.tr('dlg.mac.editor.install'), () => {
      if (running()) { papi.toast('err.macBusy'); return; }
      installSet(papi, ta.value, { fileName: M.editorFile || 'Macro.ijm', set: 'installed', origin: 'editor', autoRun: true, persist: true, boxes: true })
        .catch((err) => papi.error(err));
    });
    const pause = buildPause(papi);
    const files = buildFiles(papi);
    let gutterKey = '';

    function paintGutter() {
      const n = lineStarts(ta.value).length;
      const key = n + ':' + M.errorLine;
      if (key === gutterKey) return;
      gutterKey = key;
      const frag = document.createDocumentFragment();
      for (let i = 1; i <= n; i++) frag.appendChild(el('div', { class: 'ij-mac-gutter-line' + (i === M.errorLine ? ' ij-mac-err' : ''), text: String(i) }));
      gutter.replaceChildren(frag);
      gutter.scrollTop = ta.scrollTop;
    }
    function render() {
      const busy = running();
      runBtn.disabled = busy; selBtn.disabled = busy; abortBtn.disabled = !busy; installBtn.disabled = busy || !PAR();
      status.textContent = V.pause ? papi.tr('dlg.mac.paused') : M.status.text;
      status.className = 'ij-mac-status' + (M.status.kind === 'error' && !V.pause ? ' ij-mac-status-err' : '');
      note.hidden = !M.notPersisted;
      paintGutter();
      pause.render();
      files.render();
    }
    // Open / Save: the picker opens in the click itself (pickFile / saveFile need its user activation)
    function openMacroFile() {
      const pr = papi.pickFile({ accept: '.ijm,.txt' });
      Promise.resolve(pr).then(async (list) => {
        const f = list && list[0];
        if (!f) return;
        if (Number(f.size) > STORE_MAX) { await infoBox(papi, papi.tr('dlg.mac.open'), papi.tr('err.macFileTooLarge', { path: String(f.name || '') })); return; }
        const t = await f.text();
        ta.value = t;
        M.editorText = ta.value;
        M.editorFile = String(f.name || '');
        if (M.errorLine) M.errorLine = 0;
        schedulePersist(papi);
        paintGutter();
        scheduleScan();
      }).catch((err) => papi.error(err));
    }
    function saveMacroFile() {
      const base = String(M.editorFile || 'Macro').replace(/\.(ijm|txt)$/i, '') || 'Macro';
      const t = ta.value;
      Promise.resolve(papi.saveFile(base + '.ijm', 'text/plain', '.ijm', 'dlg.mac.ijmFiles', async () => new Blob([t], { type: 'text/plain' })))
        .catch((err) => papi.error(err));
    }
    function showLine(n) {
      const r = lineRange(ta.value, n);
      if (!r) return;
      if (typeof ta.focus === 'function') ta.focus();
      if (typeof ta.setSelectionRange === 'function') ta.setSelectionRange(r.start, r.end);
      ta.scrollTop = Math.max(0, (n - 3) * LINE_PX);
      gutter.scrollTop = ta.scrollTop;
    }
    function runFrom(selection) {
      if (running()) { papi.toast('err.macBusy'); return; }
      const st = typeof papi.state === 'function' ? papi.state() : null;
      if (st && st.busy) { papi.toast('err.macStepBusy'); return; }
      let source = ta.value, lineOffset = 0;
      if (selection) {
        const s = runSlice(ta.value, ta.selectionStart || 0, ta.selectionEnd || 0);
        source = s.source; lineOffset = s.lineOffset;
      }
      if (!source.trim()) { papi.toast('dlg.mac.empty'); return; }
      // Editor.runMacro: "if (text.startsWith("#include ") || text.startsWith("// include ")) text = doInclude(text);" (line 1 becomes "//", the
      // included text goes at the end, so the line numbers stay the editor's)
      withIncludes(papi, source).then((text) => runMacroText(papi, text, { name: 'Macro', lineOffset, identity: M.editorFile || 'Macro.ijm' }))
        .catch((err) => papi.error(err));
      render();
    }
    ta.addEventListener('keydown', (e) => {
      const act = editorAction(e);
      if (act === 'run' || act === 'runSelection') { stop(e); runFrom(act === 'runSelection'); }
      else if (act === 'abort' && running()) { stop(e); abortRun(); }
    });
    ta.addEventListener('input', () => { M.editorText = ta.value; schedulePersist(papi); paintGutter(); scheduleScan(); });
    ta.addEventListener('scroll', () => { gutter.scrollTop = ta.scrollTop; });
    rootEl.appendChild(el('div', { class: 'ij-mac-editor' },
      el('div', { class: 'ij-mac-toolbar' }, runBtn, selBtn, abortBtn, openBtn, saveBtn, installBtn, status),
      pause.el,
      el('div', { class: 'ij-mac-body' }, gutter, ta),
      note,
      files.el));
    // the Recorder's Create hands its text over while the editor is open
    function setText(t) { ta.value = strOf(t); paintGutter(); scheduleScan(); }
    const inst = { render, showLine, setText, _state: () => ({ ta, gutter, status, note, runBtn, selBtn, abortBtn, openBtn, saveBtn, installBtn, pause: pause.el, files: files.el }) };
    M.panels.editor.add(inst);
    render();
    // a question of the worker keeps the focus on its strip
    if (!V.pause && typeof ta.focus === 'function') ta.focus();
    filesOpened(papi);
    return {
      refresh() { render(); },
      dispose() { M.panels.editor.delete(inst); if (M.persistTimer) persistEditor(papi); },
      showLine, _state: inst._state
    };
  }

  /** A text pane for the Log and the [Title] windows: one <pre>, kept scrolled to the end while it was at the end. */
  function textPane() {
    const pre = el('pre', { class: 'ij-mac-pre', tabIndex: 0 });
    return {
      pre,
      set(text) {
        const atEnd = pre.scrollTop + pre.clientHeight >= pre.scrollHeight - 4;
        pre.textContent = text;
        if (atEnd) pre.scrollTop = pre.scrollHeight;
      }
    };
  }
  async function copyFromClick(papi, text) {
    try { await papi.copyText(text); } catch (err) { console.error('[advanced-studio] macro clipboard', err); papi.toast('err.macClipboard'); }
  }

  function buildLog(rootEl, papi) {
    const pane = textPane();
    pane.pre.setAttribute('aria-label', papi.tr('dlg.mac.logTitle'));
    const text = () => logLines().join('\n');
    rootEl.appendChild(el('div', { class: 'ij-mac-logwin' },
      el('div', { class: 'ij-mac-toolbar' },
        button(papi.tr('dlg.mac.clear'), () => { M.log = []; notify('log'); }),
        button(papi.tr('dlg.mac.copy'), () => { copyFromClick(papi, text()); })),
      pane.pre));
    const inst = { render() { pane.set(text()); }, _state: () => ({ pre: pane.pre }) };
    M.panels.log.add(inst);
    inst.render();
    return {
      refresh() {},
      // ImageJ: the Log's lines go with its window
      dispose() { M.panels.log.delete(inst); M.log = []; },
      _state: inst._state
    };
  }

  function buildError(rootEl, papi) {
    const pane = textPane();
    pane.pre.setAttribute('aria-label', papi.tr('dlg.mac.errorTitle'));
    const line = el('span', { class: 'ij-mac-status' });
    const show = button(papi.tr('dlg.mac.showLine'), () => {
      const e = M.lastError;
      if (!e || !e.editorLine) return;
      Promise.resolve(papi.openPanel('macroEditor', { focus: true })).then(() => {
        M.errorLine = e.editorLine;
        for (const inst of M.panels.editor) { inst.render(); inst.showLine(e.editorLine); }
      }).catch((err) => papi.error(err));
    });
    rootEl.appendChild(el('div', { class: 'ij-mac-errwin' }, pane.pre, el('div', { class: 'ij-mac-toolbar' }, show, line)));
    const inst = {
      render() {
        const e = M.lastError;
        pane.set(e ? e.text : '');
        line.textContent = e && e.line > 0 ? papi.tr('dlg.mac.line', { n: e.line }) : '';
        show.hidden = !(e && e.editorLine);
      },
      _state: () => ({ pre: pane.pre, line, show })
    };
    M.panels.error.add(inst);
    inst.render();
    // reopened after a reload (persist) with nothing to show: the window goes away again
    if (!M.lastError) setTimeout(() => { if (!M.lastError) closeQuiet(papi, 'macroError'); }, 0);
    return { refresh() {}, dispose() { M.panels.error.delete(inst); }, _state: inst._state };
  }

  function buildText(rootEl, papi) {
    const tabs = el('div', { class: 'ij-mac-tabs', attrs: { role: 'tablist' } });
    const pane = textPane();
    pane.pre.setAttribute('role', 'tabpanel');
    const lines = () => shownLines(M.activeText !== null && M.texts.has(M.activeText) ? M.texts.get(M.activeText) : [], (k, p) => papi.tr(k, p)).join('\n');
    rootEl.appendChild(el('div', { class: 'ij-mac-textwin' }, tabs, pane.pre,
      el('div', { class: 'ij-mac-toolbar' },
        button(papi.tr('dlg.mac.clear'), () => { if (M.activeText !== null && M.texts.has(M.activeText)) { M.texts.set(M.activeText, []); bumpText(M.activeText); notify('text'); } }),
        button(papi.tr('dlg.mac.copy'), () => { copyFromClick(papi, lines()); }))));
    let tabKey = null;
    let paneKey = null;
    const inst = {
      render() {
        if (M.activeText === null || !M.texts.has(M.activeText)) M.activeText = M.texts.size ? Array.from(M.texts.keys())[0] : null;
        const key = Array.from(M.texts.keys()).join('\u0001') + '\u0002' + M.activeText;
        if (key !== tabKey) {
          tabKey = key;
          tabs.replaceChildren(...Array.from(M.texts.keys()).map((t) => {
            const on = t === M.activeText;
            return el('button', { type: 'button', class: 'ij-mac-tab' + (on ? ' ij-mac-tab-active' : ''), text: t,
              attrs: { role: 'tab', 'aria-selected': on ? 'true' : 'false' }, on: { click: () => { M.activeText = t; notify('text'); } } });
          }));
        }
        // the text is rebuilt only when the shown window, its content or the language of the drop marker changed
        const pk = M.activeText === null ? '' : M.activeText + '\u0002' + (M.textRev.get(M.activeText) || 0) + '\u0002' + papi.tr('dlg.mac.linesDropped', { n: 0 });
        if (pk !== paneKey) { paneKey = pk; pane.set(lines()); }
      },
      _state: () => ({ tabs, pre: pane.pre })
    };
    M.panels.text.add(inst);
    inst.render();
    if (!M.texts.size) setTimeout(() => { if (!M.texts.size) closeQuiet(papi, 'macroText'); }, 0);
    // the text of a [Title] window goes with its window, as the Log's
    return { refresh() {}, dispose() { M.panels.text.delete(inst); M.texts.clear(); M.textRev.clear(); M.activeText = null; }, _state: inst._state };
  }

  // ───────────────────────────── extras: Recorder, #@ parameters, Install / Startup, Batch, Math (EXTRAS.md) ─────────────────────────────

  const REC = () => (typeof IJMacroRec !== 'undefined' && IJMacroRec ? IJMacroRec : null);
  const PAR = () => (typeof IJMacroParams !== 'undefined' && IJMacroParams ? IJMacroParams : null);
  const MCMDS = () => (typeof IJMacroCmds !== 'undefined' && IJMacroCmds ? IJMacroCmds : null);
  const STORE_MAX = 1048576;            // EXTRAS.md §12: a text longer than this is not kept across a reload
  const BATCH_OPEN_MAX = 30000;         // BatchProcessor.openMacro: "File is too large"
  const MATH_DEFAULT = 'v=v+50*sin(d/10)';
  // the formats the Studio has no writer for (FILES.md F18): shown, never chosen — none since the GIF / PGM / BMP / FITS writers of ij-macro-io.js
  const BATCH_NO_WRITER = new Set([]);
  // BatchProcessor.itemStateChanged (BatchProcessor.java:313-340), verbatim. "Label" and "Timestamp" (the jar's macros/TimeStamp.ijm) are left
  // out: both draw text with drawString, which the Studio's macros do not have ("drawString is not available in the browser").
  const BATCH_SNIPPET_CODE = {
    'Add Border': 'border=25;\nw=getWidth+border*2; h=getHeight+border*2;\nrun("Canvas Size...", "width=w height=h position=Center zero");\n',
    'Convert to RGB': 'run("RGB Color");\n',
    Crop: 'makeRectangle(getWidth/4, getHeight/4, getWidth/2, getHeight/2);\nrun("Crop");\n',
    'Gaussian Blur': 'run("Gaussian Blur...", "sigma=2");\n',
    Invert: 'run("Invert");\n',
    'Max Dimension': 'max=2048;\nw=getWidth; h=getHeight;\nsize=maxOf(w,h);\nif (size>max) {\n  scale = max/size;\n  w*=scale; h*=scale;\n  run("Size...", "width=w height=h interpolation=Bicubic average");\n}',
    Measure: 'run("Measure");\n',
    'Print Index and Title': 'if (i==0) print("\\\\Clear"); print(IJ.pad(i,4)+": "+getTitle());\n',
    Resize: 'run("Size...", "width=512 height=512 interpolation=Bicubic");\n',
    Scale: 'scale=1.5;\nw=getWidth*scale; h=getHeight*scale;\nrun("Size...", "width=w height=h interpolation=Bilinear");\n',
    'Show File Info': 'path=File.directory+File.name;\ndate=File.dateLastModified(path);\nsize=File.length(path);\nprint(i+", "+getTitle+", "+date+", "+size);\n',
    'Unsharp Mask': 'run("Unsharp Mask...", "radius=1 mask=0.60");\n'
  };
  const SNIPPET_KEYS = { '[Select from list]': 'dlg.mac.batch.snippetSelect', 'Add Border': 'dlg.mac.batch.snippetAddBorder', 'Convert to RGB': 'dlg.mac.batch.snippetToRgb', Crop: 'dlg.mac.batch.snippetCrop', 'Gaussian Blur': 'dlg.mac.batch.snippetGaussian', Invert: 'dlg.mac.batch.snippetInvert',
    Label: 'dlg.mac.batch.snippetLabel', Timestamp: 'dlg.mac.batch.snippetTimestamp', 'Max Dimension': 'dlg.mac.batch.snippetMaxDim', Measure: 'dlg.mac.batch.snippetMeasure', 'Print Index and Title': 'dlg.mac.batch.snippetPrintIndex', Resize: 'dlg.mac.batch.snippetResize', Scale: 'dlg.mac.batch.snippetScale',
    'Show File Info': 'dlg.mac.batch.snippetFileInfo', 'Unsharp Mask': 'dlg.mac.batch.snippetUnsharp' };
  const BATCH_FORMATS = () => { const C = MCMDS(); return C && Array.isArray(C.BATCH_FORMATS) ? C.BATCH_FORMATS : ['TIFF', '8-bit TIFF', 'JPEG', 'GIF', 'PNG', 'PGM', 'BMP', 'FITS', 'Text Image', 'ZIP', 'Raw']; };
  const BATCH_SNIPPETS = () => ['[Select from list]'].concat(Object.keys(BATCH_SNIPPET_CODE));
  // Edit › Options › Startup… "Add code" items that mean something in the Studio (ij.plugin.Startup 1.54p)
  const STARTUP_ITEMS = [
    { value: 'select', labelKey: 'dlg.mac.startupCode.itemSelect', code: null },
    { value: 'black', labelKey: 'dlg.mac.startupCode.itemBlack', code: 'setOption("BlackBackground", true);\n' },
    { value: 'dir', labelKey: 'dlg.mac.startupCode.itemDir', code: 'File.setDefaultDir(getDir("downloads"));\n' },
    { value: 'overlay', labelKey: 'dlg.mac.startupCode.itemOverlay', code: 'setOption("Add to overlay", true);\n' }
  ];

  const X = {
    rec: null, recOffs: [],               // the Recorder model and its event subscriptions while its window is open
    installed: null,                      // { set: 'installed' | 'startup', name, source, hash, plan, rows }
    batch: null,                          // the Batch Process window's values { input, output, format, filter, code } (read from the store once)
    batchRun: null,                       // { runId } while a batch started here runs
    batchTestDoc: null,                   // the image the last Test showed
    batchStatus: '',
    outputs: [],                          // the rows of the Outputs window
    panels: { startup: new Set(), batch: new Set(), outputs: new Set() }
  };
  function notifyX(kind) { for (const inst of X.panels[kind]) { try { inst.render(); } catch (err) { console.error('[advanced-studio] macro panel', err); } } }

  async function settingRead(key) {
    const all = await dbAll('settings');
    const r = all.find((x) => x && x.key === key);
    return r && typeof r.value === 'string' ? r.value : null;
  }
  async function settingWrite(a, key, value) {
    const v = strOf(value);
    if (v.length > STORE_MAX) { if (a) a.toast('warn.macNotStored'); return false; }
    await dbPut('settings', { key, value: v });
    return true;
  }
  async function macroRecord(id) {
    const all = await dbAll('macros');
    return all.find((x) => x && x.id === id) || null;
  }
  async function infoBox(a, title, text) {
    return a.dialog({ title: strOf(title), fields: messageFields(text, 'm'), okLabel: a.tr('dlg.ok'), noCancel: true });
  }
  /** MacroInstaller.open: BufferedReader lines, each followed by "\n" (a non-UTF-8 file is refused rather than guessed). */
  function decodeMacroBytes(buf) {
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (_) { throw Object.assign(new Error('not utf-8'), { code: 'IJ_MACRO_INSTALL' }); }
    const parts = text.split(/\r\n|\r|\n/);
    if (parts.length && parts[parts.length - 1] === '') parts.pop();
    return parts.map((l) => l + '\n').join('');
  }
  const hashOf = (text) => fnvHex(new TextEncoder().encode(strOf(text)));

  // ── #@ script parameters (Fiji): one dialog before the run, values injected as the IJ1 macro engine does (EXTRAS.md §6) ──
  const paramItems = (parsed) => {
    for (const k of ['inputs', 'items', 'params']) if (parsed && Array.isArray(parsed[k])) return parsed[k];
    return [];
  };
  /** The stored values by input name: Fiji shares one value between every script with an input of that name (the latest write wins). */
  async function persistedParams() {
    const out = {}, at = {};
    for (const r of await dbAll('params')) {
      if (!r || typeof r.name !== 'string' || r.id !== PAR().persistId(r.name)) continue;
      const t = typeof r.at === 'number' ? r.at : 0;
      if (at[r.name] === undefined || t >= at[r.name]) { out[r.name] = r.value; at[r.name] = t; }
    }
    return out;
  }
  async function persistParams(parsed, identity, values) {
    const P = PAR();
    const items = paramItems(parsed);
    const keep = typeof P.persistable === 'function' ? new Set(P.persistable(parsed)) : null;
    for (const name of Object.keys(values || {})) {
      const it = items.find((x) => x && x.name === name);
      if (keep ? !keep.has(name) : !(it && it.persist !== false && it.visibility === 'NORMAL' && it.kind !== 'image')) continue;
      const v = values[name];
      if (!(typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean')) continue;
      try { await dbPut('params', { id: P.persistId(name), identity, name, type: it ? it.kind : typeof v, value: v, at: Date.now() }); } catch (err) { console.error('[advanced-studio] macro parameters store', err); }
    }
  }
  /** One output value as the Outputs window shows it (IJMacroParams.formatOutput: Java's toString of the declared type). */
  function formatOutput(parsed, name, v) {
    const P = PAR();
    if (P && typeof P.formatOutput === 'function' && parsed) { try { return strOf(P.formatOutput(parsed, name, v)); } catch (err) { console.error('[advanced-studio] macro output', err); } }
    if (!v || typeof v !== 'object') return '';
    if (typeof v.n === 'number') return String(v.n);
    if (typeof v.s === 'string') return v.s;
    if (Array.isArray(v.a)) return '[' + v.a.map(strOf).join(', ') + ']';
    return '';
  }
  function showOutputs(a, parsed, outs, result) {
    const vars = (result && result.vars) || {};
    const rows = outs.map((name) => ({ name, value: formatOutput(parsed, name, vars[name]) }));
    // the script's own return value as the implicit "result" output when none is declared
    if (parsed && parsed.implicitResult !== false && outs.indexOf('result') < 0 && result && typeof result.returnValue === 'string' && result.returnValue !== '') {
      rows.push({ name: 'result', value: result.returnValue });
    }
    if (!rows.length) return;
    X.outputs = rows;
    notifyX('outputs');
    openQuiet(a, 'macroOutputs', true);
  }
  /**
   * Runs a macro text as Fiji runs a script with #@ inputs: the parameters are asked in one dialog first (Cancel = no run), persisted, then
   * injected (EXTRAS.md §6.4–6.7). Without #@ lines (or without ij-macro-params.js) the text runs as it is. o = startRun's options + identity.
   */
  async function runMacroText(a, source, o) {
    const opt = o || {};
    const P = PAR();
    let parsed = null;
    if (P && typeof P.parse === 'function') {
      try { parsed = P.parse(String(source)); } catch (err) { console.error('[advanced-studio] macro parameters', err); parsed = null; }
    }
    if (!parsed || !parsed.hasParams || typeof parsed.stripped !== 'string') return startRun(source, opt);
    const st = typeof a.state === 'function' ? a.state() : {};
    const docs = (st && st.docs) || [];
    const images = docs.map((d) => ({ docId: d.docId, title: strOf(d.name) }));
    const refusals = P.check(parsed, { images }) || [];
    if (refusals.length) {
      await infoBox(a, a.tr('dlg.mac.params.title'), refusals.map((r) => a.tr(r.key, r.params)).join('\n'));
      return null;
    }
    const identity = strOf(opt.identity) || 'Macro';
    const grants = [];
    const spec = P.dialogSpec(parsed, {
      title: strOf(opt.name) || 'Macro', persisted: await persistedParams(identity),
      images, current: st && st.doc ? st.doc.docId : null,
      grants: grantsList().map((g) => '/' + g.name + '/').concat(['/tmp/']),
      pathField: (f, label) => pathField(f, label, grants)
    });
    let answers = {};
    if (spec && Array.isArray(spec.fields) && spec.fields.some((f) => f && f.type !== 'message')) {
      answers = await a.dialog(Object.assign({ okLabel: a.tr('dlg.ok') }, spec));
      if (!answers) return null;
    }
    const got = P.valuesOf(parsed, answers || {});
    if (got.problems && got.problems.length) {
      await infoBox(a, a.tr('dlg.mac.params.title'), got.problems.map((p) => a.tr(p.key, { name: p.name })).join('\n'));
      return null;
    }
    await persistParams(parsed, identity, got.values);
    const imageIds = {};
    for (const it of paramItems(parsed)) {
      if (!it || it.kind !== 'image' || got.values[it.name] === undefined || got.values[it.name] === null) continue;
      try {
        imageIds[it.name] = a.macro.ijId(got.values[it.name]);
        // the image a parameter names is the current image of the run (the IJ1 engine hands the script its ImagePlus)
        await a.macro.selectImage(got.values[it.name]);
      } catch (err) { console.error('[advanced-studio] macro image parameter', err); }
    }
    const text = P.inject(parsed, got.values, { imageIds });
    const outs = (P.outputs(parsed) || []).filter((n) => typeof n === 'string');
    const result = await startRun(text, Object.assign({}, opt, { readVars: outs.length ? outs : null }));
    showOutputs(a, parsed, outs, result);
    return result;
  }

  function buildOutputs(rootEl, papi) {
    const body = el('div', { class: 'ij-mac-outputs', attrs: { role: 'table', 'aria-label': papi.tr('dlg.mac.outputs.title') } });
    rootEl.appendChild(body);
    const inst = {
      render() {
        const head = el('div', { class: 'ij-mac-out-row ij-mac-out-head', attrs: { role: 'row' } },
          el('span', { text: papi.tr('dlg.mac.outputs.name'), attrs: { role: 'columnheader' } }), el('span', { text: papi.tr('dlg.mac.outputs.value'), attrs: { role: 'columnheader' } }));
        body.replaceChildren(head, ...X.outputs.map((r) => el('div', { class: 'ij-mac-out-row', attrs: { role: 'row' } },
          el('span', { text: r.name, attrs: { role: 'cell' } }), el('span', { class: 'ij-mac-out-value', text: r.value, attrs: { role: 'cell' } }))));
      },
      _state: () => ({ body, rows: X.outputs.slice() })
    };
    X.panels.outputs.add(inst);
    inst.render();
    return { refresh() {}, dispose() { X.panels.outputs.delete(inst); }, _state: inst._state };
  }

  // ── Install (MacroInstaller): one set at a time, its rows under Plugins › Macros (EXTRAS.md §7) ──
  function macrosOf(source) {
    const P = PAR();
    try { return P && typeof P.scanMacros === 'function' ? P.scanMacros(source) || [] : []; } catch (err) { console.error('[advanced-studio] macro scan', err); return []; }
  }
  /** The entry of the installed set that run("<name>") names (MacroInstaller.runMacroCommand: the full name, brackets included). */
  function installedEntry(name) {
    const set = X.installed;
    if (!set || typeof name !== 'string') return null;
    const row = set.plan.rows.find((r) => r && r.kind === 'menu' && r.name === name);
    if (row) return { set: set.set, hash: set.hash, source: set.source, name: row.name, index: row.index };
    if (set.plan.anonymous && set.plan.anonymous.name === name) return { set: set.set, hash: set.hash, source: set.source, name, index: 0 };
    return null;
  }
  /** Runs one entry of a set in its own lane (start -1 = only its globals, null = the entry `index`, 0 = the whole anonymous set). */
  async function runEntry(a, set, index, name, start) {
    if (running()) {
      // MacroInstaller.runMacro: a run that waits for the operator is aborted first; a run that is working keeps the menus off anyway
      const r = a.macro && a.macro.running();
      if (!(r && r.paused)) { a.toast('err.macBusy'); return null; }
      abortRun();
      const t0 = Date.now();
      while (running() && Date.now() - t0 < 2000) await new Promise((res) => setTimeout(res, 20));
      if (running()) { a.toast('err.macBusy'); return null; }
    }
    return startRun(set.source, { name: name || set.name || 'Macro', lineOffset: null,
      entry: { kind: 'installed', set: set.set, hash: set.hash, source: set.source, name: strOf(name), index: index === null || index === undefined ? null : index, start } });
  }
  /**
   * Installs `source` as THE installed set: rows replace the previous ones, the boxes ImageJ shows, the globals prepared, then the AutoRun
   * entry for an operator install. o = { fileName, set, origin, autoRun, persist, boxes, prepare, isMacro }. → the set (with its plan).
   */
  async function installSet(a, source, o) {
    const P = PAR();
    if (!P || !a.macro || typeof a.macro.setInstalled !== 'function') throw Object.assign(new Error('package macro is not available'), { code: 'IJ_MODULE_MISSING' });
    const text = strOf(source);
    const plan = P.installPlan(text, { fileName: o.fileName === undefined ? null : o.fileName, origin: o.origin || null, path: typeof o.path === 'string' ? o.path : null,
      isMacro: !!o.isMacro, shortcutUse: (spec) => a.macro.shortcutUse(spec) });
    const set = { set: o.set || 'installed', name: strOf(o.fileName) || (o.set === 'startup' ? 'StartupMacros' : 'Macro.ijm'), source: text, hash: hashOf(text), plan, rows: [] };
    const rows = [];
    let k = 0, sepNext = true;
    for (const r of plan.rows || []) {
      if (!r) continue;
      if (r.kind === 'separator') { sepNext = true; continue; }
      const rowEntry = r;
      rows.push({ id: 'macInst' + k, label: r.parent ? strOf(r.child || r.label) : strOf(r.label), menu: r.parent ? ['Plugins', 'Macros', strOf(r.parent)] : ['Plugins', 'Macros'],
        order: 1000 + k, separatorBefore: sepNext, shortcut: r.shortcut || null,
        run: () => { runEntry(a, set, rowEntry.index, rowEntry.name, null).catch((err) => a.error(err)); } });
      k++; sepNext = false;
    }
    if (plan.anonymous) {
      rows.push({ id: 'macInst' + k, label: strOf(plan.anonymous.name), menu: ['Plugins', 'Macros'], order: 1000 + k, separatorBefore: sepNext, shortcut: null,
        run: () => { runEntry(a, set, 0, plan.anonymous.name, 0).catch((err) => a.error(err)); } });
    }
    a.macro.setInstalled(rows);
    set.rows = rows.map((r) => ({ id: r.id, label: r.label, menu: r.menu.slice(), shortcut: r.shortcut }));
    X.installed = set;
    setInstalledTools(plan);
    // a set that brings tools shows them (MacroInstaller puts them on the toolbar)
    if ((TOOLS.list.length || TOOLS.popup) && o.origin !== 'macro') { try { await a.openPanel('macroTools', { focus: false }); } catch (err) { console.error('[advanced-studio] macro tools', err); } }
    if (o.boxes) {
      const inUse = plan.keysInUse || [];
      if (inUse.length) {
        await infoBox(a, a.tr('dlg.mac.install.title'), a.tr(inUse.length === 1 ? 'dlg.mac.install.keyInUse' : 'dlg.mac.install.keysInUse') + '\n \n'
          + inUse.map((n) => '\t  ' + n).join('\n'));
      }
      const reserved = plan.keysReserved || [];
      if (reserved.length) await infoBox(a, a.tr('dlg.mac.install.title'), a.tr('dlg.mac.install.keysReserved') + '\n' + reserved.map((x) => x.name + ' (' + x.key + ')').join('\n'));
      for (const n of plan.notices || []) a.toast(n.key, n.params);
      if (plan.count > 0) a.toast(plan.count === 1 ? 'dlg.mac.install.installedOne' : 'dlg.mac.install.installed', { n: plan.count });
    }
    if (o.persist) {
      if (text.length > STORE_MAX) a.toast('warn.macNotStored');
      else await dbPut('macros', { id: 'installed', name: set.name, source: text, at: Date.now(), origin: o.origin || 'file' });
    }
    if (o.prepare !== false && !running()) {
      try { await runEntry(a, set, null, '', -1); } catch (err) { console.error('[advanced-studio] installed macros', err); }
    }
    if (o.autoRun && !o.isMacro && plan.autoRun !== null && plan.autoRun !== undefined) await runAutoRun(a, set);
    return set;
  }
  async function runAutoRun(a, set) {
    const idx = set.plan.autoRun;
    const m = macrosOf(set.source).find((x) => x.index === idx);
    try { await runEntry(a, set, idx, m ? m.name : 'AutoRun', null); } catch (err) { console.error('[advanced-studio] AutoRun', err); }
  }
  async function installFromFile(a, f) {
    const name = strOf(f && f.name);
    // MacroInstaller.showDialog: only .txt and .ijm files
    if (!(name.endsWith('.txt') || name.endsWith('.ijm'))) { await infoBox(a, a.tr('dlg.mac.install.title'), a.tr('err.macInstallExt')); return null; }
    if (Number(f.size) > STORE_MAX) { await infoBox(a, a.tr('dlg.mac.install.title'), a.tr('err.macFileTooLarge', { path: name })); return null; }
    const text = decodeMacroBytes(new Uint8Array(await f.arrayBuffer()));
    return installSet(a, text, { fileName: name, set: 'installed', origin: 'file', autoRun: true, persist: true, boxes: true });
  }
  async function removeInstalled(a) {
    await dbDelete('macros', 'installed');
    const st = await macroRecord('startup');
    if (st && st.source) await installSet(a, st.source, { fileName: null, set: 'startup', autoRun: false, persist: false, boxes: false });
    else { const mac = apiOf().macro; if (mac && typeof mac.setInstalled === 'function') mac.setInstalled([]); X.installed = null; }
  }

  // ── startup (StartupRunner + Startup.run): at each fresh Studio open (EXTRAS.md §7.6) ──
  async function runStartup(a) {
    if (!a.macro || !PAR()) return;
    let st = null, inst = null, code = null;
    try { [st, inst, code] = await Promise.all([macroRecord('startup'), macroRecord('installed'), settingRead('startup.code')]); } catch (err) { console.error('[advanced-studio] startup macros', err); return; }
    let deferred = null;
    if (st && typeof st.source === 'string' && st.source) {
      try {
        const set = await installSet(a, st.source, { fileName: null, set: 'startup', autoRun: false, persist: false, boxes: false });
        if (set.plan.autoRun !== null && set.plan.autoRun !== undefined) deferred = set;
      } catch (err) { console.error('[advanced-studio] startup macros', err); }
    }
    // StartupRunner.run: "if (macro.length()>4)"
    if (code && code.length > 4) {
      try { await startRun(code, { name: 'RunAtStartup.ijm', lineOffset: null }); } catch (err) { console.error('[advanced-studio] RunAtStartup', err); }
    }
    // the restored set runs no code until the operator picks a row (its globals are prepared by that first entry run); a set a macro
    // stored before macro installs stopped being kept is not restored
    if (inst && typeof inst.source === 'string' && inst.source && inst.origin !== 'macro') {
      try { await installSet(a, inst.source, { fileName: inst.name || null, set: 'installed', autoRun: false, persist: false, boxes: false, prepare: false }); } catch (err) { console.error('[advanced-studio] installed macros', err); }
    }
    if (deferred) await runAutoRun(a, deferred);
  }

  function buildStartup(rootEl, papi) {
    const ta = el('textarea', { class: 'ij-mac-text ij-mac-startup-text', wrap: 'off', value: '',
      attrs: { spellcheck: 'false', 'aria-label': papi.tr('dlg.mac.startup.title'), autocomplete: 'off', autocapitalize: 'off' } });
    const note = el('p', { class: 'ij-note', text: papi.tr('dlg.mac.startup.note') });
    let stored = '';
    const load = () => macroRecord('startup').then((r) => { stored = r && typeof r.source === 'string' ? r.source : ''; ta.value = stored; }).catch((err) => console.error('[advanced-studio] startup macros', err));
    async function save() {
      const text = ta.value;
      if (text.length > STORE_MAX) { papi.toast('warn.macNotStored'); return; }
      await dbPut('macros', { id: 'startup', source: text, at: Date.now() });
      stored = text;
      if (text.trim()) await installSet(papi, text, { fileName: null, set: 'startup', autoRun: false, persist: false, boxes: true });
      else if (!(await macroRecord('installed'))) { papi.macro.setInstalled([]); X.installed = null; }
    }
    const saveBtn = button(papi.tr('dlg.mac.startup.save'), () => { save().catch((err) => papi.error(err)); }, 'ij-btn--primary');
    const revertBtn = button(papi.tr('dlg.mac.startup.revert'), () => { load(); });
    rootEl.appendChild(el('div', { class: 'ij-mac-startup' }, note, ta, el('div', { class: 'ij-mac-toolbar' }, saveBtn, revertBtn)));
    const inst = { render() {}, _state: () => ({ ta, note, saveBtn, revertBtn }), ready: load() };
    X.panels.startup.add(inst);
    return { refresh() {}, dispose() { X.panels.startup.delete(inst); }, _state: inst._state, ready: inst.ready };
  }

  /** Edit › Options › Startup… (ij.plugin.Startup): the RunAtStartup code, run now and kept only when it runs without an error. */
  async function startupCodeDialog(api) {
    const stored = (await settingRead('startup.code')) || '';
    const v = await api.dialog({
      title: api.tr('dlg.mac.startupCode.title'), okLabel: api.tr('dlg.ok'),
      fields: [
        { type: 'message', id: 'note', labelKey: 'dlg.mac.startupCode.note' },
        { type: 'textarea', id: 'text1', label: NBSP, value: stored, rows: 15, monospace: true, remember: false },
        { type: 'choice', id: 'add', labelKey: 'dlg.mac.startupCode.add', value: 'select', options: STARTUP_ITEMS.map((x) => ({ value: x.value, labelKey: x.labelKey })), remember: false }
      ],
      // the dialog has no caret to insert at: the item's code goes at the end, and the choice goes back to its first item
      onChange(values, set, changed) {
        if (changed !== 'add') return;
        const item = STARTUP_ITEMS.find((x) => x.value === values.add);
        if (!item || !item.code) return;
        const cur = strOf(values.text1);
        set({ text1: cur + (cur && !cur.endsWith('\n') ? '\n' : '') + item.code, add: 'select' });
      }
    });
    if (!v) return;
    const code = strOf(v.text1);
    if (code === stored) return;
    // Startup.run: the new code runs first; an error keeps the old one
    if (code.trim()) {
      const r = await startRun(code, { name: 'RunAtStartup.ijm', lineOffset: null });
      if (!r || r.error) return;
    }
    await settingWrite(api, 'startup.code', code);
  }

  // ── Process › Batch › Macro… (BatchProcessor): a tool window, the loop in the worker (EXTRAS.md §8) ──
  async function batchValues() {
    if (X.batch) return X.batch;
    const [input, output, format, code] = await Promise.all(['batch.input', 'batch.output', 'batch.format', 'batch.macro'].map((k) => settingRead(k).catch(() => null)));
    // BatchProcessor.validateFormat: an unknown stored format is TIFF
    const fmt = BATCH_FORMATS().indexOf(format) >= 0 && !BATCH_NO_WRITER.has(format) ? format : 'TIFF';
    X.batch = { input: input || '', output: output || '', format: fmt, filter: '', code: code || '' };
    return X.batch;
  }
  async function storeBatch(a, v, withInput) {
    if (withInput !== false) await settingWrite(a, 'batch.input', v.input);
    await settingWrite(a, 'batch.output', v.output);
    await settingWrite(a, 'batch.format', v.format);
    if (strOf(v.code) !== '') await settingWrite(a, 'batch.macro', v.code);
  }
  const vpathOf = (s) => strOf(s).trim();
  const ensureSlash = (p) => (p === '' || p.endsWith('/') ? p : p + '/');
  /** The granted root a vpath lies in (or /tmp/), else null: the Batch window refuses a folder no macro may reach. */
  function rootOfVpath(p) {
    if (p === '/tmp' || p.startsWith('/tmp/')) return { name: 'tmp', mode: 'allow' };
    const m = /^\/([^/]+)(\/|$)/.exec(p);
    if (!m) return null;
    return grantsList().find((g) => g && g.name === m[1]) || null;
  }
  /** BatchProcessor.run's checks (BatchProcessor.java:80-104), the texts in its message box. → error text or null. */
  function batchProblem(a, v, test) {
    const input = vpathOf(v.input);
    if (input === '') return a.tr('dlg.mac.batch.noInput');
    if (!rootOfVpath(input)) return a.tr('dlg.mac.batch.badInput', { path: ensureSlash(input) });
    const output = vpathOf(v.output);
    if (!test && output !== '') {
      const g = rootOfVpath(output);
      if (!g || g.mode === 'readonly') return a.tr('dlg.mac.batch.badOutput', { path: ensureSlash(output) });
    }
    if (strOf(v.code) === '') return a.tr('dlg.mac.batch.noCode');
    return null;
  }
  async function runBatch(a, v, test) {
    const problem = batchProblem(a, v, test);
    if (problem) { await infoBox(a, a.tr('dlg.mac.batch.errTitle'), problem); return null; }
    if (running()) { a.toast('err.macBusy'); return null; }
    const vals = { input: ensureSlash(vpathOf(v.input)), output: vpathOf(v.output) === '' ? '' : ensureSlash(vpathOf(v.output)), format: v.format, filter: strOf(v.filter), test: !!test };
    if (!test && a.macro && typeof a.macro.recordCommand === 'function') {
      // ImageJ records the GenericDialog part of the Batch Process dialog that showDialog reads: output_format, file, text1 (the Add macro code
      // choice is never read with getNextChoice, so it leaves no option: golden batch/recorded)
      const fields = [
        { type: 'choice', id: 'output_format', label: 'Output format:', value: 'TIFF', options: BATCH_FORMATS().map((x) => ({ value: x, label: x })) },
        { type: 'choice', id: 'add', label: 'Add macro code:', value: '[Select from list]', options: BATCH_SNIPPETS().map((x) => ({ value: x, label: x })) },
        { type: 'string', id: 'file', label: 'File name contains:', value: '' },
        { type: 'textarea', id: 'text1', label: NBSP, value: '' }];
      const entry = { ij: null, title: 'Batch Process', keys: { output_format: 'output_format', add: 'add', file: 'file', text1: 'text1' } };
      try {
        a.macro.recordCommand({ id: 'batchMacro', steps: [{ kind: 'dialog', index: 0, spec: { title: 'Batch Process', fields }, entry,
          offered: { output_format: 'TIFF', add: '[Select from list]', file: '', text1: '' }, values: { output_format: v.format, file: strOf(v.filter), text1: strOf(v.code) } }] });
      } catch (err) { console.error('[advanced-studio] batch record', err); }
    }
    let result = null;
    const off = a.on('ext:macro.batch', (ev) => {
      if (!ev || typeof ev.total !== 'number' || !X.batchRun || (ev.runId !== undefined && ev.runId !== X.batchRun.runId)) return;
      X.batchStatus = a.tr('dlg.mac.batch.progress', { n: (ev.index | 0) + 1, total: ev.total, name: strOf(ev.name) });
      if (ev.total > 0 && a.macro && typeof a.macro.progress === 'function') a.macro.progress(((ev.index | 0) + 1) / ev.total);
      notifyX('batch');
    });
    X.batchRun = { runId: 'r' + (M.seq + 1) };
    X.batchStatus = '';
    notifyX('batch');
    try {
      result = await startRun(v.code, { name: 'BatchMacro.ijm', lineOffset: null, batch: vals });
    } finally {
      off();
      X.batchRun = null;
      if (!test) await storeBatch(a, v).catch((err) => console.error('[advanced-studio] batch settings', err));
      notifyX('batch');
    }
    const b = result && result.batch;
    if (test && b && b.testDocId !== null && b.testDocId !== undefined) {
      // BatchProcessor.run(): the previous test image is closed without asking
      const prev = X.batchTestDoc;
      X.batchTestDoc = b.testDocId;
      if (prev !== null && prev !== undefined && prev !== b.testDocId) { try { await a.macro.closeImages([prev]); } catch (err) { console.error('[advanced-studio] batch test', err); } }
    }
    return result;
  }

  function buildBatch(rootEl, papi) {
    const inputEl = el('input', { type: 'text', class: 'ij-mac-batch-path', attrs: { 'aria-label': papi.tr('dlg.mac.batch.input'), spellcheck: 'false' } });
    const outputEl = el('input', { type: 'text', class: 'ij-mac-batch-path', attrs: { 'aria-label': papi.tr('dlg.mac.batch.output'), spellcheck: 'false' } });
    const formatEl = el('select', { attrs: { 'aria-label': papi.tr('dlg.mac.batch.format') } },
      BATCH_FORMATS().map((f) => el('option', { value: f, text: f, disabled: BATCH_NO_WRITER.has(f), attrs: BATCH_NO_WRITER.has(f) ? { title: papi.tr('dlg.mac.batch.formatNo') } : null })));
    const addEl = el('select', { attrs: { 'aria-label': papi.tr('dlg.mac.batch.addCode') } },
      BATCH_SNIPPETS().map((s) => el('option', { value: s, text: papi.tr(SNIPPET_KEYS[s]) })));
    const filterEl = el('input', { type: 'text', class: 'ij-mac-batch-filter', attrs: { 'aria-label': papi.tr('dlg.mac.batch.filter'), spellcheck: 'false' } });
    const codeEl = el('textarea', { class: 'ij-mac-text ij-mac-batch-code', wrap: 'off', attrs: { spellcheck: 'false', 'aria-label': papi.tr('dlg.mac.batch.title'), autocomplete: 'off', autocapitalize: 'off' } });
    const status = el('span', { class: 'ij-mac-status', attrs: { role: 'status', 'aria-live': 'polite' } });
    const values = () => ({ input: inputEl.value, output: outputEl.value, format: formatEl.value, filter: filterEl.value, code: codeEl.value });
    const keep = () => { if (X.batch) Object.assign(X.batch, values()); };
    // Input… / Output…: the folder picker opens in the click (FILES.md §6.5); the folder becomes a granted root and its path is written
    function chooseFolder(target, writable) {
      choose('directory', writable ? {} : { readOnly: true }).then((r) => {
        if (!r || r.cancelled || r.writeRefused || typeof r.vpath !== 'string') return;
        target.value = ensureSlash(r.vpath); keep();
      }).catch((err) => papi.error(err));
    }
    const inBtn = button(papi.tr('dlg.mac.batch.input'), () => chooseFolder(inputEl, false));
    const outBtn = button(papi.tr('dlg.mac.batch.output'), () => chooseFolder(outputEl, true));
    const testBtn = button(papi.tr('dlg.mac.batch.test'), () => { keep(); runBatch(papi, values(), true).catch((err) => papi.error(err)); });
    const openBtn = button(papi.tr('dlg.mac.batch.open'), () => {
      const pr = papi.pickFile({ accept: '.ijm,.txt' });
      Promise.resolve(pr).then(async (list) => {
        const f = list && list[0];
        if (!f) return;
        const t = await f.text();
        if (t.length > BATCH_OPEN_MAX) { await infoBox(papi, papi.tr('dlg.mac.batch.errTitle'), papi.tr('dlg.mac.batch.tooLarge')); return; }
        codeEl.value = t; keep();
      }).catch((err) => papi.error(err));
    });
    const saveBtn = button(papi.tr('dlg.mac.batch.save'), () => {
      const t = codeEl.value;
      Promise.resolve(papi.saveFile('BatchMacro.ijm', 'text/plain', '.ijm', 'dlg.mac.ijmFiles', async () => new Blob([t], { type: 'text/plain' }))).catch((err) => papi.error(err));
    });
    const processBtn = button(papi.tr('dlg.mac.batch.process'), () => { keep(); runBatch(papi, values(), false).catch((err) => papi.error(err)); }, 'ij-btn--primary');
    const cancelBtn = button(papi.tr('dlg.cancel'), () => { if (X.batchRun) abortRun(); papi.closePanel('batchProcess'); });
    addEl.addEventListener('change', () => {
      const code = BATCH_SNIPPET_CODE[addEl.value];
      if (!code) return;
      // TextArea.insert(code, caret): at the caret; the chosen item stays chosen, as ImageJ's Choice
      const at = typeof codeEl.selectionStart === 'number' ? codeEl.selectionStart : codeEl.value.length;
      if (typeof codeEl.setRangeText === 'function') codeEl.setRangeText(code, at, at, 'end');
      else codeEl.value = codeEl.value.slice(0, at) + code + codeEl.value.slice(at);
      keep();
    });
    for (const e of [inputEl, outputEl, filterEl, codeEl]) e.addEventListener('input', keep);
    formatEl.addEventListener('change', keep);
    codeEl.addEventListener('keydown', (e) => { if (e.key === 'Escape' && X.batchRun) { stop(e); abortRun(); } });
    const row = (...kids) => el('div', { class: 'ij-mac-batch-row' }, ...kids);
    const lab = (key, ctl) => el('label', { class: 'ij-mac-batch-field' }, el('span', { text: papi.tr(key) }), ctl);
    rootEl.appendChild(el('div', { class: 'ij-mac-batch' },
      row(inBtn, inputEl), row(outBtn, outputEl),
      row(lab('dlg.mac.batch.format', formatEl), lab('dlg.mac.batch.addCode', addEl)),
      row(lab('dlg.mac.batch.filter', filterEl)),
      codeEl,
      el('div', { class: 'ij-mac-toolbar' }, testBtn, openBtn, saveBtn, status),
      el('div', { class: 'ij-mac-toolbar ij-mac-batch-end' }, processBtn, cancelBtn)));
    const inst = {
      render() {
        const busy = running();
        testBtn.disabled = busy; processBtn.disabled = busy;
        status.textContent = X.batchStatus;
      },
      _state: () => ({ inputEl, outputEl, formatEl, addEl, filterEl, codeEl, status, inBtn, outBtn, testBtn, openBtn, saveBtn, processBtn, cancelBtn })
    };
    X.panels.batch.add(inst);
    const ready = batchValues().then((v) => {
      inputEl.value = v.input; outputEl.value = v.output; formatEl.value = v.format; filterEl.value = v.filter; codeEl.value = v.code; inst.render();
    }).catch((err) => console.error('[advanced-studio] batch settings', err));
    inst.render();
    return { refresh() { inst.render(); }, dispose() { X.panels.batch.delete(inst); }, _state: inst._state, ready };
  }

  // ── Process › Math › Macro… (ImageMath "macro"): the registry op macroMath, its code a journaled parameter (EXTRAS.md §9) ──
  /** ImageMath.applyMacro: a code without '=' is the right-hand side of "v=". */
  const finalMathCode = (code) => { const c = strOf(code); return c.indexOf('=') === -1 ? 'v=' + c : c; };
  /** An error of the per-pixel program (op macroMath, IJ_MACRO_MATH): the Macro Error window, as ImageJ's nested interpreter shows it. */
  function showMacroError(error) {
    const a = apiOf();
    const d = errorDisplay(error && typeof error === 'object' ? error : { message: strOf(error), line: 0 }, trOf(a));
    if (!d) return false;
    M.lastError = { text: d.text, line: d.line, editorLine: null };
    notify('error');
    openQuiet(a, 'macroError', true);
    return true;
  }
  async function mathMacroCommand(api) {
    const st = api.state();
    const info = st && st.doc;
    if (!info) return;
    const stored = await settingRead('math.macro').catch(() => null);
    const multi = (info.channels || []).length > 1 && !info.rgb;
    const fields = [
      { type: 'string', id: 'code', labelKey: 'dlg.mac.math.code', value: stored || MATH_DEFAULT, remember: true, columns: 42 },
      ...messageFields(api.tr('dlg.mac.math.help'), 'help')
    ];
    if (multi) fields.push({ type: 'check', id: 'all', labelKey: 'dlg.allChannels', value: false });
    const v = await api.dialog({ title: api.tr('dlg.mac.math.title'), okLabel: api.tr('dlg.ok'), fields,
      preview: { op: 'macroMath', params: (vals) => ({ code: finalMathCode(vals.code) }) } });
    if (!v) return;
    const code = finalMathCode(v.code);
    const res = await api.run('macroMath', { code }, { channel: v.all && multi ? 'all' : undefined, labelKey: 'op.mathMacro' });
    // ImageMath.applyMacro runs the code in an Interpreter whose print() is IJ.log: the lines reach the Log window (opened as IJ.log does)
    if (res && Array.isArray(res.log) && res.log.length) receiveLog(api, res.log.map(String));
    // ImageMath: Prefs.set(MACRO_KEY, macro) once the step ran
    if (res) await settingWrite(api, 'math.macro', code);
  }

  // ── Recorder (ij-macro-rec.js): the window, fed by the page's command / action events while it is open (EXTRAS.md §5.9) ──
  function recorderModel() {
    const R = REC();
    if (!R) return null;
    if (!X.rec) X.rec = R.create();
    return X.rec;
  }
  function recorderPapi(a) {
    return {
      tr: (k, p) => a.tr(k, p),
      model: X.rec,
      create: (name, text) => createFromRecorder(a, name, text),
      run: (text) => startRun(strOf(text), { name: X.rec ? X.rec.name() : 'Macro.ijm', lineOffset: null }).catch((err) => a.error(err)),
      message: (titleKey, textKey) => infoBox(a, a.tr(titleKey), a.tr(textKey)),
      isRunning: () => running()
    };
  }
  /** Create: the recorded text becomes the Macro Editor's (asking first when the editor holds other text). */
  async function createFromRecorder(a, name, text) {
    const cur = editorText(a);
    if (cur.trim() && cur !== text) {
      const v = await a.dialog({ title: a.tr('dlg.mac.rec.title'), okLabel: a.tr('dlg.mac.rec.replace'), fields: messageFields(a.tr('dlg.mac.rec.replaceEditor'), 'm') });
      if (!v) return false;
    }
    M.editorText = strOf(text);
    M.editorFile = strOf(name) || 'Macro.ijm';
    if (M.errorLine) M.errorLine = 0;
    schedulePersist(a);
    for (const inst of M.panels.editor) if (typeof inst.setText === 'function') inst.setText(M.editorText);
    await a.openPanel('macroEditor', { focus: true });
    return true;
  }
  function buildRecorder(rootEl, papi) {
    const R = REC();
    const model = recorderModel();
    if (!R || !model) return { refresh() {}, dispose() {} };
    for (const off of X.recOffs.splice(0)) { try { off(); } catch (_) { /* gone */ } }
    model.open();
    X.recOffs.push(papi.on('command', (ev) => model.onCommand(ev)), papi.on('action', (ev) => model.onAction(ev)));
    const box = el('div', { class: 'ij-mac-rec' });
    rootEl.appendChild(box);
    const inst = R.buildPanel(box, recorderPapi(papi)) || {};
    return {
      refresh(kind) { if (typeof inst.refresh === 'function') inst.refresh(kind); },
      controls: inst.controls,
      dispose() {
        for (const off of X.recOffs.splice(0)) { try { off(); } catch (_) { /* the view is gone */ } }
        try { if (typeof inst.dispose === 'function') inst.dispose(); } finally { model.close(); }
      }
    };
  }

  // ── the worker's extras requests (EXTRAS.md §10.2, §10.3) ──
  RPC['batch.prefs'] = async () => {
    const v = await batchValues();
    return { input: v.input, output: v.output, format: v.format, macro: v.code };
  };
  // install.set is a non-interactive request (the worker's page timeout runs): no modal box inside it, the keys in use go back to the macro;
  // the globals are prepared by the first run of an entry (the lane is the calling macro's). A macro's install lasts for this Studio open
  // only (never stored): what runs at a later open is only what the operator installed.
  RPC['install.set'] = async (a, x) => {
    const set = await installSet(a, strOf(x.source), { fileName: strOf(x.name) || null, path: typeof x.path === 'string' ? x.path : null, set: 'installed',
      origin: 'macro', autoRun: false, isMacro: true, persist: false, boxes: false, prepare: false });
    return { count: set.plan.count | 0, keysInUse: (set.plan.keysInUse || []).slice() };
  };
  WRITES['batch.save'] = async (a, x) => {
    const v = await batchValues();
    if (typeof x.input === 'string') v.input = x.input;
    if (typeof x.output === 'string') v.output = x.output;
    if (typeof x.format === 'string') v.format = x.format;
    if (typeof x.macro === 'string' && x.macro !== '') v.code = x.macro;
    await storeBatch(a, v, typeof x.input === 'string');
    notifyX('batch');
  };

  // ── #include (Editor.doInclude, IJMacroParams.doInclude): the included file is read from the granted folders, never the network ──
  /** The bytes of a granted file by its virtual path '/<Root>/rel' (the folder's own files as granted; null when absent or not readable here). */
  async function readGranted(vpath) {
    await ensureLoaded();
    const p = strOf(vpath);
    const m = /^\/([^/]+)\/(.+)$/.exec(p);
    if (!m) return null;
    const r = V.roots.find((x) => x.name === m[1]);
    if (!r) return null;
    const rel = m[2];
    try {
      if (r.kind === 'fsa' && r.handle) {
        const segs = rel.split('/').filter((s) => s && s !== '.');
        if (segs.some((s) => s === '..')) return null;
        let dir = r.handle;
        for (let i = 0; i < segs.length - 1; i++) dir = await dir.getDirectoryHandle(segs[i]);
        const fh = await dir.getFileHandle(segs[segs.length - 1]);
        return new Uint8Array(await (await fh.getFile()).arrayBuffer());
      }
      if (Array.isArray(r.entries)) {
        const e = r.entries.find((x) => x.name === rel);
        return e && e.handle ? new Uint8Array(await (await e.handle.getFile()).arrayBuffer()) : null;
      }
      const s = r.snapshot;
      if (s && Array.isArray(s.rels)) {
        const i = s.rels.indexOf(rel);
        return i >= 0 && s.files[i] ? new Uint8Array(await s.files[i].arrayBuffer()) : null;
      }
    } catch (err) { return null; }
    return null;
  }
  /** Macro_Runner / Editor read a macro file as ISO-8859-1 text (one byte = one char). */
  const latin1 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192)); return s; };
  /** Editor.doInclude when the text starts with "#include " or "// include " (PC's IJMacroParams.doInclude); the text as it is otherwise. */
  async function withIncludes(a, source) {
    const text = strOf(source);
    if (!(text.startsWith('#include ') || text.startsWith('// include '))) return text;
    const P = PAR();
    if (!P || typeof P.doInclude !== 'function') return text;
    const res = await P.doInclude(text, async (path) => {
      const ps = strOf(path);
      // an include from the network is never read (macros never reach the network): the include is "not found"
      if (/^[a-z][a-z0-9+.-]*:\/\//i.test(ps) && !/^file:/i.test(ps)) return null;
      const bytes = await readGranted(ps);
      return bytes ? latin1(bytes) : null;
    });
    return res && typeof res.text === 'string' ? res.text : text;
  }

  // ── tool macros of the installed set (MacroInstaller: "Name Tool - icon", Action Tool, Menu Tool, Tool Options, Tool Selected, Popup Menu) ──
  // They live in the Macro Tools window (the Studio's toolbar is fixed): an Action Tool runs on a click, a drawing tool is selected and its macro
  // runs at every press of the mouse in an image (getCursorLoc reads the pointer), a Menu Tool offers its items (the item is the argument).
  const TOOLS = { list: [], popup: null, active: null, panels: new Set() };
  function toolEntryOf(t) {
    const e = t && t.entry;
    if (e && typeof e === 'object') return { index: Number.isInteger(e.index) ? e.index : null, name: strOf(e.name || t.name) };
    return { index: Number.isInteger(e) ? e : null, name: strOf(t && t.name) };
  }
  function setInstalledTools(plan) {
    TOOLS.list = Array.isArray(plan && plan.tools) ? plan.tools.filter((t) => t && typeof t.name === 'string') : [];
    TOOLS.popup = plan && plan.popup && Array.isArray(plan.popup.items) ? plan.popup : null;
    if (TOOLS.active && !TOOLS.list.includes(TOOLS.active)) TOOLS.active = null;
    for (const inst of TOOLS.panels) { try { inst.render(); } catch (err) { console.error('[advanced-studio] macro tools', err); } }
  }
  function runToolEntry(a, t, entry, arg) {
    const set = X.installed;
    if (!set || !entry) return;
    const e = toolEntryOf(Object.assign({}, t, { entry }));
    // an argument (a Menu Tool's item) reaches the macro as getArgument()
    const go = arg === undefined ? runEntry(a, set, e.index, e.name, null)
      : startRun(set.source, { name: e.name || set.name, lineOffset: null, arg: strOf(arg),
        entry: { kind: 'installed', set: set.set, hash: set.hash, source: set.source, name: e.name, index: e.index, start: null } });
    Promise.resolve(go).catch((err) => a.error(err));
  }
  function toolIcon(t, size) {
    const TI = typeof IJToolIcon !== 'undefined' && IJToolIcon ? IJToolIcon : null;
    if (TI && typeof TI.render === 'function' && typeof t.icon === 'string' && t.icon) {
      try { const c = TI.render(t.icon, { size: size || 20 }); if (c) return c; } catch (err) { console.error('[advanced-studio] tool icon', err); }
    }
    return el('span', { class: 'ij-mac-files-name', text: strOf(t.name).slice(0, 2) });
  }
  function buildMacroTools(rootEl, papi) {
    const body = el('div', { class: 'ij-mac-toolbar', attrs: { role: 'toolbar', 'aria-label': papi.tr('dlg.mac.tools.title') } });
    const menuBox = el('div', { class: 'ij-mac-rec-row', attrs: { role: 'menu' } });
    rootEl.appendChild(body);
    rootEl.appendChild(menuBox);
    const showMenu = (t) => {
      menuBox.textContent = '';
      for (const item of t.menu || []) {
        menuBox.appendChild(button(strOf(item), () => { menuBox.textContent = ''; runToolEntry(papi, t, t.entry, item); }, null, { role: 'menuitem' }));
      }
    };
    const inst = {
      render() {
        body.textContent = '';
        if (!TOOLS.list.length && !TOOLS.popup) { body.appendChild(el('p', { class: 'ij-mac-files-note', text: papi.tr('dlg.mac.tools.none') })); return; }
        for (const t of TOOLS.list) {
          const b = el('button', { type: 'button', class: 'ij-btn ij-mac-rec-btn' + (TOOLS.active === t ? ' is-active' : ''),
            attrs: { title: strOf(t.name), 'aria-label': strOf(t.name), 'aria-pressed': TOOLS.active === t ? 'true' : 'false' } });
          b.appendChild(toolIcon(t, 20));
          b.addEventListener('click', () => {
            if (t.kind === 'action') { runToolEntry(papi, t, t.entry); return; }
            if (t.kind === 'menu') { showMenu(t); return; }
            // a drawing tool: selected (the Studio's pointer goes to it), "Tool Selected" runs once
            TOOLS.active = t;
            try { papi.setTool('macroTool'); } catch (err) { console.error('[advanced-studio] macro tool', err); }
            if (t.selected) runToolEntry(papi, t, t.selected);
            inst.render();
          });
          // a double click: the tool's "Tool Options" macro
          b.addEventListener('dblclick', () => { if (t.options) runToolEntry(papi, t, t.options); });
          body.appendChild(b);
        }
        if (TOOLS.popup) {
          const pb = button(papi.tr('dlg.mac.tools.popup'), () => {
            menuBox.textContent = '';
            for (const item of TOOLS.popup.items) menuBox.appendChild(button(strOf(item), () => { menuBox.textContent = ''; runToolEntry(papi, { name: 'Popup Menu' }, TOOLS.popup.entry, item); }, null, { role: 'menuitem' }));
          });
          body.appendChild(pb);
        }
      },
      dispose() { TOOLS.panels.delete(inst); }
    };
    TOOLS.panels.add(inst);
    inst.render();
    return inst;
  }
  /** The pointer of an image while the macro tool is selected: a press runs the tool's macro (MacroInstaller.runMacroTool). */
  function macroToolPointer(api, ev) {
    const t = TOOLS.active;
    if (!t || !ev || ev.type !== 'down' || (ev.button !== undefined && ev.button !== 0)) return;
    if (running()) return;
    runToolEntry(api, t, t.entry);
  }

  // ───────────────────────────── commands ─────────────────────────────

  // Image > Stacks > Tools > Magic Montage Tools (SimpleCommands "magic" -> MacroInstaller.installFromIJJar("/macros/MagicMontageTools.txt")): the toolset
  // ImageJ 1.54p ships inside ij-1.54p.jar (macros/MagicMontageTools.txt, public domain, J. Mutterer), byte for byte; the Studio installs it like any set
  const MAGIC_MONTAGE_TOOLS = "//--version--1.6\n// 1.6 adds the '?' button that points to the wiki page\n//     panel labels are now drawn on an overlay\n//     added overlay commands and copy to system clipboard to the rightclick menu\n// Montage tools for easy montage manipulation\n// jerome.mutterer at ibmp.fr\n\nvar str=\"ABCDEFGHIJKLMNOPQRSTUVWXYZ\";\nvar lcas=false;\nvar antialiasedLabels = true;\nvar n=0;\nvar xoffset=0.05;\nvar yoffset=0.05;\nvar pos=\"Clicked quadrant\";\n\nvar commands = newArray(\"Copy\", \"Paste\",\"-\", \"Scale Bar...\", \n    \"Brightness/Contrast...\", \"-\", \"Extract Selected Panels\",\"Crop Montage [F3]\",\"-\",\n    \"Add Panel to Manager [F1]\",\"Selected panels to stack [F2]\", \"Montage to Stack\", \"-\",\n    \"Fit Clipboard content into panel [F4]\",\"Fill Panel with Clipboard content [F5]\",\"-\",\n    \"Set Montage Layout\",\"Change Montage Layout\",\"-\",\n    \"Hide Overlay\",\"Show Overlay\", \"Remove Overlay\", \"Flatten\", \"-\",\n    \"Copy to System\"));\n\nvar toolCmds = newMenu(\"Magic Montage Menu Tool\",commands);\nvar pmCmds = newMenu(\"Popup Menu\",commands);\n \nmacro \"Popup Menu\" {\n   runCommand();\n}\n\nmacro \"Auto Montage Action Tool - C66fF0077C6f6F9977Cf66F9077C888F0977\" {\n    setBatchMode(true);\n    b=bitDepth;\n    if ((b!=24)&&(nSlices==1)) \t{ exit(\"Stack, Composite, or RGB image required.\");}\n    if ((b==24)&&(nSlices==1)) \t{ run(\"Make Composite\"); b=8;}\n    Stack.getDimensions(width, height, channels, slices, frames);\n    getVoxelSize(xp,yp,zp,unit);\n    if (channels==1) { channels = channels* frames*slices; Stack.setDimensions(channels,1,1); }\n    id=getImageID;\n    t=getTitle;\n    if (b!=24) {\n        newImage(\"tempmont\", \"RGB\", width, height,channels);\n        id2=getImageID;\n        for (i=1;i<=channels;i++) {\n            setPasteMode(\"copy\");\n            selectImage(id);\n            Stack.setChannel(i);\n            getLut(r,g,b);\n            run(\"Duplicate...\", \"title=temp\"+i);\n            setLut(r,g,b);\n            run(\"RGB Color\");\n            run(\"Copy\");\n            selectImage(id2);\n            setSlice(i);\n            run(\"Paste\");\n        }\n    }\n    run(\"Make Montage...\", \"scale=1 border=0\");\n    rename(getTitle+\" of \"+t);\n    setVoxelSize(xp,yp,zp,unit);\n    setBatchMode(false);\n}\n\nmacro \"Select Panels Tool - Cf44R0077R9077C888R9977R0977\"{\n    run(\"Select None\");\n    setPasteMode(\"copy\");\n    w = getWidth;\n    h = getHeight;\n    getCursorLoc(x, y, z, flags);\n    id=getImageID;\n    t=getTitle;\n    selectImage(id);\n    xn = info(\"xMontage\");\n    yn = info(\"yMontage\");\n    if ((xn==0)||(yn==0))\n       exit;\n    xc = floor(x/(w/xn));\n    yc = floor(y/(h/yn));\n    makeRectangle(xc*(w/xn),yc*(h/yn),(w/xn),(h/yn));\n    xstart = x; ystart = y;\n    x2=x; y2=y;\n    x2c=xc;y2c=yc;\n    while (flags&16 !=0) {\n        getCursorLoc(x, y, z, flags);\n        if (x!=x2 || y!=y2) {\n            x2c = floor(x/(w/xn));\n            y2c = floor(y/(h/yn));\n            makeRectangle(xc*(w/xn),yc*(h/yn),(w/xn)*(x2c-xc+1),(h/yn)*(y2c-yc+1));\n            x2=x; y2=y;\n            wait(10);\n        }\n    }\n    setPasteMode(\"add\");\n}\n\nmacro \"Extract Selected Panels\"{\n    t=getTitle;\n    xn = info(\"xMontage\");\n    yn = info(\"yMontage\");\n    pw = getWidth/xn;\n    ph = getHeight/yn;\n    run(\"Duplicate...\", \"title=[Extract of \"+t+\"]\");\n    setMetadata(\"Info\",\"xMontage=\"+getWidth/pw+\"\\nyMontage=\"+getHeight/ph+\"\\n\");\n}\n\nmacro \"Montage Shuffler Tool - C888R0077R9977C44fR0977R9077\"{\n    id=getImageID;\n    run(\"Select None\");\n    setPasteMode(\"copy\");\n    w = getWidth;\n    h = getHeight;\n    getCursorLoc(x, y, z, flags);\n    xn = info(\"xMontage\");\n    yn = info(\"yMontage\");\n    if ((xn==0)||(yn==0))\n       exit;\n    xstart = x; ystart = y;\n    x2=x; y2=y;\n    while (flags&16 !=0) {\n        getCursorLoc(x, y, z, flags);\n        if (x!=x2 || y!=y2) spring(xstart, ystart, x, y);\n        x2=x; y2=y;\n        wait(10);\n    }\n    if (x!=xstart || y!=ystart) {\n        xext=0;\n        yext=0;\n        if (x>w) xext=1;\n        if (y>h) yext=1;\n        if ((xext>0)||(yext>0)) {\n            run(\"Canvas Size...\", \"width=\"+w+xext*(w/xn)+\" height=\"+h+yext*(h/yn)+\" position=Top-Left zero\");\n            setMetadata(\"Info\",\"xMontage=\"+(parseInt(xn)+parseInt(xext))+\"\\nyMontage=\"+(parseInt(yn)+parseInt(yext))+\"\\n\");\n            exit;\n        }\n        sc = floor(xstart/(w/xn));\n        tc = floor(x/(w/xn));\n        sr = floor(ystart/(h/yn));\n        tr = floor(y/(h/yn));\n        swap(sc,sr,tc,tr);\n\n    }\n}\n\nmacro \"Annotation Tool - C700 T2709A T8709B T1f09C T8f09D\" {\n    xn = info(\"xMontage\");\n    yn = info(\"yMontage\");\n    \n    getCursorLoc(x, y, z, flags);\n    iw = getWidth/xn;\n    ih = getHeight/yn;\n    \n    co = floor(x/iw);\n    li = floor(y/ih);\n\n    fontsize = ih/10;\n    if (fontsize<12) fontsize=12;\n    marque = substring(str,n,n+1);\n    if (lcas==1) marque= toLowerCase(marque);\n    opt=\"\";\n\n    if (pos == \"Clicked quadrant\") {\n    xoffset=0.05; yoffset=0.05; \n    if (x>((co+0.5)*iw)) xoffset=0.90; \n    if (y<((li+0.5)*ih)) yoffset=0.85; \n    }\n\n    if (antialiasedLabels==true) opt=opt+\"antialiased\";\n    setFont(\"SanSerif\",fontsize, opt);\n    fg = getValue(\"rgb.foreground\");\n    makeText(marque ,co*iw+xoffset*iw,(li+1)*ih-yoffset*ih-getValue(\"font.height\"));\n    Roi.setStrokeColor(fg&0xff0000>>16,fg&0x00ff00>>8,fg&0x0000ff);\n    Overlay.addSelection(\"\",0);\n    run(\"Select None\");\n    n++; if (n>lengthOf(str)) n=0;\n}\n\nmacro \"Annotation Tool Options\" {\n    if (nImages>0) setupUndo;\n    Dialog.create(\"Annotation - Options\");\n    Dialog.addString(\"Labels\",str);\n    Dialog.addCheckbox(\"Lowercase labels\",lcas);\n    Dialog.addCheckbox(\"Reset label counter\",true);\n    Dialog.addCheckbox(\"Antialiased\",true);\n    Dialog.addChoice(\"Position\",newArray(\"Clicked quadrant\",\"Lower left\",\"Lower right\",\"Upper right\",\"Upper left\"),pos);\n    Dialog.show;\n    str  = Dialog.getString;\n    lcas = Dialog.getCheckbox;\n    resetCounter = Dialog.getCheckbox;\n    if (resetCounter==true)\tn=0;\n    antialiasedLabels = Dialog.getCheckbox;\n    pos=Dialog.getChoice();\n    if (pos==\"Lower left\") {xoffset=0.05; yoffset=0.05;}\n    else if (pos==\"Lower right\") {xoffset=0.90; yoffset=0.05;}\n    else if (pos==\"Upper left\") {xoffset=0.05; yoffset=0.85;}\n    else if (pos==\"Upper right\") {xoffset=0.90; yoffset=0.85;}\n\n}\n\nmacro \"Montage Sync Tool - C800L07f7L707fG\" {\n    w=getWidth;\n    h= getHeight;\n    getCursorLoc(x,y,z,flags);\n    xn = info(\"xMontage\");\n    yn = info(\"yMontage\");\n    if ((xn==0)||(yn==0)) {\n       run(\"Set Montage Layout\");\n       exit;\n    }\n    xc = floor(x/(w/xn));\n    yc = floor(y/(h/yn));\n    x0 = x-xc*w/xn;\n    y0 = y-yc*h/yn;\n    np = 1*xn*yn;\n    xp =newArray(np);\n    yp =newArray(np);\n    for (i=0;i<xn;i++) {\n        for (j=0;j<yn;j++) {\n            xp[j*xn+i] = x0+i*(w/xn);\n            yp[j*xn+i] = y0+j*(h/yn);\n        }\n    }\n    makeSelection(\"point yellow large hybred\",xp,yp);\n}\n\nmacro \"Magic Montage Menu Tool - C800G027ff200\" {\n   runCommand();\n}\n\nfunction runCommand() {\n   cmd = getArgument();\n    if (cmd==\"Scale Bar...\")\n       doCommand(cmd);\n    else\n       run(getArgument());\n}\n\nmacro \"Magic Montage Help Action Tool - C911T4e18?\"{\n     run(\"URL...\", \"url=http://wsr.imagej.net/macros/toolsets/MagicMontage.pdf\");\n      //run(\"URL...\", \"url=http://imagejdocu.tudor.lu/doku.php?id=howto:working:work_with_magic_montage\");     \n}\n\n// Returns numeric value associated with 'key' or 0 if not found. \nfunction info(key) {\n   value = getInfo(key);\n   if (value==\"\")\n      return 0;\n   else\n      return parseInt(value);\n}\n\nfunction swap(a,b,c,d) {\n    setupUndo;\n    setBatchMode(true);\n    makeRectangle(a*(w/xn),b*(h/yn),(w/xn),(h/yn));\n    run(\"Duplicate...\", \"title=tmp\");\n    selectImage(id);\n    makeRectangle(c*(w/xn),d*(h/yn),(w/xn),(h/yn));\n    run(\"Copy\");\n    makeRectangle(a*(w/xn),b*(h/yn),(w/xn),(h/yn));\n    run(\"Paste\");\n    selectWindow(\"tmp\");\n    run(\"Select All\");\n    run(\"Copy\");\n    selectImage(id);\n    makeRectangle(c*(w/xn),d*(h/yn),(w/xn),(h/yn));\n    run(\"Paste\");\n    run(\"Select None\");\n    setBatchMode(false);\n}\n\nfunction spring(x0,y0,x1,y1) {\n    d = sqrt((y1-y0)*(y1-y0)+(x1-x0)*(x1-x0));\n    step=3;\n    r=15;\n    xa = newArray(floor(d/step));\n    ya = newArray(xa.length);\n    for (i=0;i<xa.length;i++) {\n        j=i*step;\n        xa[i]=x0+j*(x1-x0)/d+sin(j/7)*r;\n        ya[i]=y0+j*(y1-y0)/d+cos(j/7)*r;\n    }\n    if (xa.length>1) {\n        xa[0]=x0;\n        ya[0]=y0;\n        xa[xa.length-1]=x1;\n        ya[ya.length-1]=y1;\n    }\n    makeSelection(\"freeline\",xa,ya);\n}\n\nmacro \"Add Panel to Manager [F1]\" {\n    roiManager(\"Add\");\n    setOption(\"Show All\",true);\n}\n\nmacro \"Montage to Stack\" {\n   columns = info(\"xMontage\");\n   rows = info(\"yMontage\");\n   if (rows==0 || columns==0) {\n       run(\"Set Montage Layout\");\n       columns = info(\"xMontage\");\n       rows = info(\"yMontage\");\n    }\n   run(\"Montage to Stack...\", \"columns=&columns rows=&rows\");\n}\n\nmacro \"Selected panels to stack [F2]\" {\n    id=getImageID;\n    t=getTitle;\n    selectImage(id);\n    roiManager(\"select\",0);\n    getSelectionBounds(x,y,sw,sh);\n    setBatchMode(true);\n    newImage(\"Extracted Panels of \"+t, \"RGB\", sw,sh,roiManager(\"count\"));\n    id2=getImageID;\n    setPasteMode(\"copy\");\n    for (i=0;i<roiManager(\"count\");i++) {\n        selectImage(id);\n        roiManager(\"select\",i);\n        run(\"Copy\");\n        selectImage(id2);\n        setSlice(i+1);\n        run(\"Paste\");\n    }\n    setBatchMode(false);\n}\n\nmacro \"Crop Montage [F3]\" {\n    setBatchMode(true);\n    setPasteMode(\"copy\");\n    w=getWidth;\n    h= getHeight;\n    b=bitDepth;\n    getSelectionBounds(x,y,sw,sh);\n    t=getTitle;\n    id=getImageID;\n    getVoxelSize(xp,yp,zp,unit);\n    xn = info(\"xMontage\");\n    yn = info(\"yMontage\");\n    xc = floor(x/(w/xn));\n    yc = floor(y/(h/yn));\n    xpa = x-xc*(w/xn);\n    ypa= y-yc*(h/yn);\n    newImage(\"Crop of \"+t,b+\"RGB\",sw,sh,(xn)*(yn));\n    id2=getImageID;\n    for (j=0;j<yn;j++) {\n        for (i=0;i<xn;i++) {\n            selectImage(id);\n            makeRectangle(i*(w/xn)+xpa,j*(h/yn)+ypa,sw,sh);\n            run(\"Copy\");\n            selectImage(id2);\n            setSlice(j*(xn)+i+1);\n            run(\"Paste\");\n        }\n    }\n    setVoxelSize(xp,yp,zp,unit);\n    setBatchMode(false);\n    setSlice(nSlices);\n    setSlice(1);\n}\n\nmacro \"Fit Clipboard content into panel [F4]\" {\n    getSelectionBounds(x,y,sw,sh);\n    id=getImageID;\n    setBatchMode(true);\n    ffp=sw/sh;\n    run(\"Internal Clipboard\");\n    run(\"RGB Color\");\n    ffc=getWidth/getHeight;\n    if (ffc>ffp) {\n        run(\"Size...\", \"width=\"+sw+\" height=\"+sw/ffc+\" constrain interpolate\");\n        run(\"Canvas Size...\", \"width=\"+sw+\" height=\"+sh+\" position=Center zero\");\n    } else {\n        run(\"Size...\", \"width=\"+sh*ffc+\" height=\"+sh+\" constrain interpolate\");\n        run(\"Canvas Size...\", \"width=\"+sw+\" height=\"+sh+\" position=Center zero\");\n    }\n    run(\"Copy\");\n    close;\n    selectImage(id);\n    setBatchMode(false);\n    setPasteMode(\"Copy\");\n    run(\"Paste\");\n}\n\nmacro \"Fill Panel with Clipboard content [F5]\" {\n    getSelectionBounds(x,y,sw,sh);\n    id=getImageID;\n    setBatchMode(true);\n    ffp=sw/sh;\n    run(\"Internal Clipboard\");\n    run(\"RGB Color\");\n    ffc=getWidth/getHeight;\n    if (ffc>ffp) {\n        run(\"Size...\", \"width=\"+sw*ffc+\" height=\"+sh+\" constrain interpolate\");\n        run(\"Canvas Size...\", \"width=\"+sw+\" height=\"+sh+\" position=Center zero\");\n    } else {\n        run(\"Size...\", \"width=\"+sw+\" height=\"+sh/ffc+\" constrain interpolate\");\n        run(\"Canvas Size...\", \"width=\"+sw+\" height=\"+sh+\" position=Center zero\");\n    }\n    run(\"Copy\");\n    close;\n    selectImage(id);\n    setBatchMode(false);\n    setPasteMode(\"Copy\");\n    run(\"Paste\");\n    \n}\n\nmacro \"Set Montage Layout\" {\n    columns = info(\"xMontage\");\n    rows = info(\"yMontage\");\n    if (columns>0 && rows>0)\n       exit(\"Layout (\"+columns+\"x\"+rows+\") is already set\");\n    Dialog.create(\"Set Montage Layout\");\n    Dialog.addNumber(\"Width:\", 2);\n    Dialog.addNumber(\"Height:\", 2);\n    Dialog.show;\n    mw = Dialog.getNumber;\n    mh = Dialog.getNumber;\n    setMetadata(\"Info\",\"xMontage=\"+mw+\"\\nyMontage=\"+mh+\"\\n\");\n}\n\nmacro \"Change Montage Layout\" {\n   columns = info(\"xMontage\");\n   rows = info(\"yMontage\");\n   if (rows==0 || columns==0) {\n       run(\"Set Montage Layout\");\n       columns = info(\"xMontage\");\n       rows = info(\"yMontage\");\n    }\n    id1 = getImageID;\n    title = getTitle;\n    getVoxelSize(xp,yp,zp,unit);\n    Dialog.create(\"Change Montage Layout\");\n    Dialog.addNumber(\"Columns:\", columns);\n    Dialog.addNumber(\"Rows:\", rows);\n    Dialog.show;\n    columns2 = Dialog.getNumber;\n    rows2 = Dialog.getNumber;\n    run(\"Montage to Stack...\", \"columns=&columns rows=&rows\");\n    id2 = getImageID;\n    run(\"Make Montage...\", \"columns=&columns2 rows=&rows2 scale=1.0\");\n    rename(title);\n    setVoxelSize(xp,yp,zp,unit);\n    selectImage(id1); close;\n    selectImage(id2); close;\n}\n\n";

  const commands = [
    {
      // SimpleCommands.installMagicMontageTools: "if (IJ.shiftKeyDown()) Toolbar.showCode(name, text) else mi.installFromIJJar(path)"
      id: 'magicMontage', menu: ['Image', 'Stacks', 'Tools'], order: 120,
      enabled: (st) => !(st && st.busy) && !!PAR(),
      async run(api, mods) {
        if (api.state().busy) { api.toast('err.macBusy'); return; }
        if (mods && mods.shift) { openTextWindow(api, 'MagicMontageTools.txt'); printToWindow(api, 'MagicMontageTools.txt', MAGIC_MONTAGE_TOOLS); return; }
        await installSet(api, MAGIC_MONTAGE_TOOLS, { fileName: null, set: 'installed', origin: 'file', autoRun: true, persist: false, boxes: false });
      }
    },
    {
      // Plugins › Macros › Run… (Macro_Runner with no argument): the OpenDialog "Run Macro…" in the click, then runMacroFile — the file goes into
      // the granted folders and the run takes it through File.openDialog, so File.directory / File.name and getInfo("macro.filepath") are the
      // file's and #include is read as runMacro reads it (run("Run...", "run=<path>") inside a macro is a file command of the worker)
      id: 'macRun', menu: ['Plugins', 'Macros'], order: 20, gesture: true,
      enabled: (st) => !(st && st.busy),
      run(api) {
        const st = api.state();
        if (running() || (st && st.busy)) { api.toast('err.macBusy'); return undefined; }
        return choose('file', {}).then(async (r) => {
          if (!r || r.cancelled || r.writeRefused || !r.grant) return;
          const name = strOf(r.vpath).replace(/^.*\//, '');
          V.queue.files.push({ vpath: r.vpath, rootId: r.grant.id });
          filesChanged();
          await startRun('runMacro(File.openDialog("Run Macro..."));\n', { name: name || 'Macro', lineOffset: null });
        });
      }
    },
    {
      // the code box the Studio offered under Run… before: the text to run, prefilled with the editor's
      id: 'macRunCode', menu: ['Plugins', 'Macros'], order: 21,
      enabled: (st) => !(st && st.busy),
      async run(api) {
        const initial = editorText(api);
        const v = await api.dialog({ title: api.tr('dlg.mac.runTitle'), okLabel: api.tr('dlg.mac.run'),
          fields: [{ type: 'textarea', id: 'code', labelKey: 'dlg.mac.runPrompt', value: initial, rows: 14, monospace: true, remember: false }] });
        if (!v) return;
        const code = strOf(v.code);
        if (!code.trim()) { api.toast('dlg.mac.empty'); return; }
        const fromEditor = code === M.editorText;
        const text = await withIncludes(api, code);
        await runMacroText(api, text, { name: 'Macro', lineOffset: fromEditor ? 0 : null, identity: fromEditor ? (M.editorFile || 'Macro.ijm') : 'Macro' });
      }
    },
    {
      // Plugins › Macros › Install… (MacroInstaller): the browser's file picker opens in the click itself
      id: 'macInstall', menu: ['Plugins', 'Macros'], order: 10, gesture: true,
      enabled: (st) => !(st && st.busy) && !!PAR(),
      run(api) {
        const pr = api.pickFile({ accept: '.ijm,.txt' });
        return Promise.resolve(pr).then(async (list) => {
          const f = list && list[0];
          if (!f) return;
          await installFromFile(api, f);
        });
      }
    },
    {
      id: 'macStartup', menu: ['Plugins', 'Macros'], order: 40,
      enabled: () => !!PAR(),
      async run(api) { await api.openPanel('macroStartup', { focus: true }); }
    },
    {
      // IJ_Props: Record...[u] (the Studio's table leaves u free)
      id: 'macRecord', menu: ['Plugins', 'Macros'], order: 60, shortcut: 'u',
      enabled: () => !!REC(),
      async run(api) { await api.openPanel('macroRecorder', { focus: true }); }
    },
    {
      id: 'macRemoveInstalled', menu: ['Plugins', 'Macros'], order: 70,
      enabled: () => !!X.installed && X.installed.set === 'installed',
      async run(api) {
        const st = api.state();
        if ((st && st.busy) || running()) { api.toast('err.macBusy'); return; }
        await removeInstalled(api);
      }
    },
    {
      id: 'optStartup', menu: ['Edit', 'Options'], order: 170,
      enabled: (st) => !(st && st.busy),
      async run(api) { await startupCodeDialog(api); }
    },
    {
      id: 'batchMacro', menu: ['Process', 'Batch'], order: 30,
      enabled: () => true,
      async run(api) { await api.openPanel('batchProcess', { focus: true }); }
    },
    {
      id: 'mathMacro', menu: ['Process', 'Math'], order: 190, long: true,
      enabled: (st) => !!(st && st.doc) && !st.busy,
      async run(api) { await mathMacroCommand(api); }
    },
    {
      id: 'macEdit', menu: ['Plugins', 'Macros'], order: 30,
      enabled: () => true,
      async run(api) { await api.openPanel('macroEditor', { focus: true }); }
    },
    {
      // File › New › Text Window (NewPlugin "text"): an empty text window "Untitled.txt" that print("[Untitled.txt]", …) writes to
      id: 'fileTextWindow', menu: ['File', 'New'], order: 60,
      enabled: () => true,
      async run(api, mods) { openTextWindow(api, mods && mods.alt ? 'Untitled.ijm' : 'Untitled.txt'); }
    },
    {
      // Plugins › New › Text Window… (NewPlugin "text+dialog"): "New Text Window" — Name, Width, Height, Menu Bar, Monospaced Font
      id: 'fileTextWindowDialog', menu: ['Plugins', 'New'], order: 10,
      enabled: () => true,
      async run(api) {
        const v = await api.dialog({ title: api.tr('dlg.mac.textNewTitle'), okLabel: api.tr('dlg.ok'), fields: [
          { type: 'string', id: 'name', ijKey: 'name', labelKey: 'dlg.mac.textName', value: 'Untitled' },
          { type: 'message', id: 'gap', label: NBSP },
          { type: 'number', id: 'width', ijKey: 'width', labelKey: 'dlg.mac.textWidth', value: 80, decimals: 0, units: api.tr('dlg.mac.textChars') },
          { type: 'number', id: 'height', ijKey: 'height', labelKey: 'dlg.mac.textHeight', value: 16, decimals: 0, units: api.tr('dlg.mac.textLines') },
          { type: 'check', id: 'menu', ijKey: 'menu', labelKey: 'dlg.mac.textMenuBar', value: true },
          { type: 'check', id: 'monospaced', ijKey: 'monospaced', labelKey: 'dlg.mac.textMono', value: false }] });
        if (!v) return;
        // "if (type==TEXT_FILE && name.equals("Macro")) name = "Untitled.txt";"
        let name = strOf(v.name);
        if (name === 'Macro') name = 'Untitled.txt';
        openTextWindow(api, name);
      }
    },
    {
      // Plugins › Macros › Macro Tools: the tools of the installed set
      id: 'macTools', menu: ['Plugins', 'Macros'], order: 65,
      enabled: () => true,
      async run(api) { await api.openPanel('macroTools', { focus: true }); }
    },
    {
      id: 'windowLog', menu: ['Window'], order: 52,
      enabled: () => true,
      async run(api) { await api.openPanel('macroLog', { focus: true }); }
    }
  ];

  IJApp.extend({
    pkg: 'macro',
    commands,
    panels: {
      // room for the Files section under the text
      macroEditor: { titleKey: 'dlg.mac.editorTitle', build: buildEditor, persist: true, defaultSize: { w: 640, h: 560 } },
      macroLog: { titleKey: 'dlg.mac.logTitle', build: buildLog, persist: true, defaultSize: { w: 480, h: 320 } },
      macroError: { titleKey: 'dlg.mac.errorTitle', build: buildError, persist: true, defaultSize: { w: 520, h: 240 } },
      macroText: { titleKey: 'dlg.mac.textTitle', build: buildText, persist: true, defaultSize: { w: 480, h: 320 } },
      // EXTRAS.md §4.4
      macroRecorder: { titleKey: 'dlg.mac.rec.title', build: buildRecorder, persist: false, defaultSize: { w: 640, h: 300 } },
      macroStartup: { titleKey: 'dlg.mac.startup.title', build: buildStartup, persist: false, defaultSize: { w: 560, h: 420 } },
      batchProcess: { titleKey: 'dlg.mac.batch.title', build: buildBatch, persist: false, defaultSize: { w: 620, h: 520 } },
      macroOutputs: { titleKey: 'dlg.mac.outputs.title', build: buildOutputs, persist: false, defaultSize: { w: 360, h: 220 } },
      macroTools: { titleKey: 'dlg.mac.tools.title', build: buildMacroTools, persist: false, defaultSize: { w: 320, h: 120 } }
    },
    // the selected drawing tool of the Macro Tools window: its presses in an image run the tool's macro
    tools: [{ id: 'macroTool', labelKey: 'dlg.mac.tools.tool', icon: 'crosshair', cursor: 'crosshair', hidden: true, onPointer: macroToolPointer }],
    // the startup macros of a fresh Studio open (EXTRAS.md §7.6): never in the way of the mount, every failure in the Macro Error window
    onOpen(api, o) { if (o && o.fresh) runStartup(api).catch((err) => console.error('[advanced-studio] startup macros', err)); },
    errors: {
      IJ_MACRO_BUSY: 'err.macBusy', IJ_MACRO_STEP_BUSY: 'err.macStepBusy', IJ_MACRO_GROUP: 'err.macUndoDuringRun',
      // FILES.md §5.2
      IJ_MACRO_VFS_QUOTA: 'err.macZipQuota', IJ_MACRO_VFS_BUSY: 'err.macWorkspaceBusy', IJ_MACRO_VFS_NO_STORAGE: 'err.macNoStorageUi', IJ_MACRO_FILE_DIRECT: 'err.macFileDirect',
      // EXTRAS.md §11
      IJ_MACRO_MATH: 'err.macMathFailed', IJ_MACRO_INSTALL: 'err.macInstallFailed'
    }
  });

  // FINISH.md §6.5: run / abort / _internals (the live folder handles among them) exist only on a page loaded by a test loader with
  // globalThis.__IJ_MACRO_TEST__ === true; a production page exposes what other page files call and nothing else
  const TEST_HOOKS = (() => { try { return root.__IJ_MACRO_TEST__ === true; } catch (_) { return false; } })();
  const PAGE_EXPORTS = {
    logLines,
    // Fresh Start (Options.freshStart): "if (WindowManager.getWindow("Log")!=null) IJ.log("\\Clear")"
    clearLog() { if (!M.panels.log || !M.panels.log.size) return false; M.log = []; notify('log'); return true; },
    // IJ.log from a Studio command (api.log: Auto Threshold's "Show threshold values in log window", Try all): the lines, and the Log in front
    appendLog(lines) {
      if (!Array.isArray(lines) || !lines.length) return;
      const a = apiOf();
      receiveLog(a, lines.map(String));
      openQuiet(a, 'macroLog');
    },
    // EXTRAS.md §7.5 (Executer → MacroInstaller.runMacroCommand) and §9.4 (an error of the per-pixel program)
    installedEntry,
    showError: showMacroError
  };
  if (TEST_HOOKS) Object.assign(PAGE_EXPORTS, {
    run: (source, o) => startRun(source, { name: o && o.name, arg: o && o.arg, lineOffset: null }),
    abort: abortRun,
    _internals: Object.freeze({
      RPC, WRITES, extHandler, lineStarts, lineRange, lineOfOffset, runSlice, editorAction, persistable, errorDisplay,
      messageFields, viewFields, parsePrefs, mergePrefs, fnvHex, emptyTable, commandList, PREFS_KEY, EDITOR_SETTING, EDITOR_MAX,
      state: () => M,
      reset() {
        clearTimeout(M.persistTimer); clearTimeout(M.renderTimer);
        Object.assign(M, { log: [], texts: new Map(), textRev: new Map(), activeText: null, editorText: null, editorFile: null, persisted: null, notPersisted: false, persistTimer: 0, lastError: null, errorLine: 0,
          run: null, status: { kind: 'idle', text: '' }, memPrefs: null, renderTimer: 0 });
      },
      startRun,
      // EXTRAS.md §4.9: what tests/js/ij_harness.mjs drives
      extras: Object.freeze({
        state: () => X,
        recorder: () => X.rec,
        runMacroText: (source, o) => runMacroText(apiOf(), source, o || {}),
        install: (source, o) => installSet(apiOf(), source, Object.assign({ fileName: 'Macro.ijm', set: 'installed', origin: 'editor', autoRun: true, persist: true, boxes: true }, o || {})),
        installFromFile: (f) => installFromFile(apiOf(), f),
        installed: () => (X.installed ? X.installed.rows.slice() : []),
        removeInstalled: () => removeInstalled(apiOf()),
        startup: () => runStartup(apiOf()),
        startupCode: () => startupCodeDialog(apiOf()),
        batch: (v, test) => runBatch(apiOf(), v, !!test),
        batchValues, settingRead, settingWrite: (k, v) => settingWrite(apiOf(), k, v), macroRecord, decodeMacroBytes, finalMathCode,
        put: (store, rec) => dbPut(store, rec),
        rpc: (name, x) => RPC[name](apiOf(), x || {}),
        all: (store) => dbAll(store),
        recorderCreate: () => { const R = REC(); const m = X.rec; return R && m ? createFromRecorder(apiOf(), R.macroName(m.name()), m.text()) : Promise.resolve(false); },
        BATCH_SNIPPET_CODE, STARTUP_ITEMS, reset() {
          X.installed = null; X.batch = null; X.batchRun = null; X.batchTestDoc = null; X.batchStatus = ''; X.outputs = [];
          for (const off of X.recOffs.splice(0)) { try { off(); } catch (_) { /* gone */ } }
          X.rec = null;
        }
      }),
      // files (FILES.md)
      files: Object.freeze({
        state: () => V, DB_NAME, DB_VERSION, DB_STORES, ensureLoaded, grantsList, grantOf, recordOf, rootFromRecord, snapshotOfFiles, snapshotOfEntry,
        suggestedName, cleanFileName, pendingNeeds, runScan, refreshChanges, refreshEstimate, vfsRunArgs, rootState, refreshPermission, snapshotPrint
      })
    })
  });
  root.IJMacroPage = Object.freeze(PAGE_EXPORTS);
})(typeof globalThis !== 'undefined' ? globalThis : this);
