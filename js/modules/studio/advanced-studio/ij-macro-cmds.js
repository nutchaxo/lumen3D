/* ij-macro-cmds.js — the run() bridge tables of the Advanced Studio's ImageJ macros (DOCS/studio-advanced/macros/INTEGRATION.md §5).
 *
 * Classic script, page and Node, pure (no DOM, no network, no engine): loaded before ij-app.js, read by it at call time only.
 * Attaches two singletons to `self`:
 *
 *   IJMacroOptions — ImageJ's option-string semantics (ij.Macro, ij.gui.GenericDialog, ij.IJ, ij.plugin.frame.Recorder 1.54p):
 *     normalize(options) → string | null      Macro.setOptions + Macro.getOptions: null / '' → null (the dialogs are shown), else options + ' '
 *     trimKey(label) → string                 Macro.trimKey
 *     keyOf(labels) → [key]                   GenericDialog.saveLabel over one dialog's labels (key, key_0, key_1, …)
 *     getValue(options, key, dflt) → string | null   Macro.getValue
 *     isMatch(options, word) → boolean        GenericDialog.isMatch(options, word + ' ') (the checkbox test)
 *     hasWord(options, word) → boolean        "word " in the normalised string (IJ.setupDialog / PlugInFilterRunner)
 *     setupDialogStack(options) → boolean     hasWord(options, 'stack')
 *     build(values, dialogEntry, spec) → string   the option string the Recorder would write for these values
 *     javaDouble(text) → number | null        Double.valueOf (null = NumberFormatException)
 *     javaToString(n) → string                Double.toString
 *
 *   IJMacroCmds — the Studio command behind each ImageJ command name, and the headless answer of its dialogs:
 *     MACRO_COMMANDS { [commandId]: Entry }, IJ_CONVERT, REFUSED_NAMES, FILE_NAMES, NO_IMAGE_TEXT,
 *     resolve(name), nameOf(commandId), headlessAnswer(spec, options, ctx), fileRequest(fileSpec, options, ctx),
 *     saveAsPlan(format, path) (IJ.saveAs's format table), updateExtension(path, ext) (IJ.updateExtension, '/' separator)
 *
 * Entry = { name, cls: 'A'|'B'|'C'|'D'|'E'|'F', refuse?, file?, alias?, dialogs: [DialogEntry], disabledText?, noopWhenDisabled?, notes? }
 * Class F (DOCS/studio-advanced/macros/FILES.md §9): a command that reads or writes a user file. The page never runs its Studio command
 * from a macro: resolve() hands back `entry.file` (FileSpec) and the engine worker runs the op on the macro's virtual file system.
 * FileSpec = { op, dialog: { kind: 'open'|'save'|'dir', title }, gdTitle?, extra?: { [name]: { key, type: 'number'|'check'|'string'|'choice',
 *   items?, dflt? } } } — `title` is the OpenDialog / SaveDialog / DirectoryChooser title the ImageJ command shows (its trimKey is the
 *   path option key), `gdTitle` the title of the GenericDialog that holds the extras (numeric error texts).
 * noopWhenDisabled: on an image the Studio command is disabled for, ImageJ runs the command as a no-op (run() succeeds, nothing changes).
 *   'always': the same with no image open as well (the command needs none in ImageJ).
 * DialogEntry.rewrite(options) → options: the plugin's own Macro.setOptions before its dialog (Scaler, ImageProperties, ContrastEnhancer).
 * DialogEntry = { ij: '<capture key>' | null, title: string | null (null = the title the dialog shows), keys: { fieldId: imagejKey | null },
 *   items: { fieldId: { imagejItemText: studioValue (null = keep the default) } }, smart?, titles?: [fieldId], derive?: { fieldId(options) },
 *   refuse?: langKey, setup? }
 * Beyond INTEGRATION.md §5.2: `alias` (an entry that shares its name with the command it duplicates and is never resolved), `titles`
 * (a choice that lists open images by title: an item not in `items` is matched against the option labels), `derive` (a field set from
 * the options string by a rule of its own, e.g. Set Measurements' redirect=None), DialogEntry `refuse` (a dialog variant macros may not
 * answer: the figure's projection from the site's dataset), `title: null`, DialogEntry `setup` (a PlugInFilter: its "all channels" check
 * follows IJ.setupDialog, which also reads headlessAnswer's optional ctx.composite / ctx.rgb).
 *
 * Keys come from tests/fixtures/ij-macro/ij-dialogs.json and fiji-macro-keys.json (the real jar / Fiji, DialogKeys.java) and from the
 * ImageJ 1.54p sources (DOCS/studio-advanced/macros/ij-src) for the dialogs the capture could not open. Reference: ImageJ 1.54p.
 */
(function (root) {
  'use strict';

  // ═══════════════════════════════════════ IJMacroOptions ═══════════════════════════════════════

  function normalize(options) {
    if (options === null || options === undefined) return null;
    const s = String(options);
    return s === '' ? null : s + ' ';
  }

  function trimKey(label) {
    let key = String(label);
    let i = key.indexOf(' ');
    if (i > -1) key = key.slice(0, i);
    i = key.indexOf(':');
    if (i > -1) key = key.slice(0, i);
    return key.toLowerCase();
  }

  function keyOf(labels) {
    const used = new Set(), out = [];
    for (const raw of labels || []) {
      let key = String(raw);
      if (key.length > 0) key = trimKey(key.trim());
      if (key.length > 0 && used.has(key)) {
        key += '_0';
        for (let n = 1; used.has(key); n++) key = key.slice(0, key.lastIndexOf('_')) + '_' + n;
      }
      used.add(key);
      out.push(key);
    }
    return out;
  }

  // Character.isLetter of one UTF-16 unit
  const LETTER = /\p{L}/u;
  const isLetter = (ch) => LETTER.test(ch);

  function getValue(options, key, dflt) {
    if (options === null || options === undefined) return dflt;
    let opts = String(options);
    const k = trimKey(key) + '=';
    if (!opts.endsWith(' ')) opts += ' ';
    let index = -1;
    do {
      index = opts.indexOf(k, ++index);
      if (index < 0) return dflt;
    } while (index !== 0 && isLetter(opts.charAt(index - 1)));
    opts = opts.slice(index + k.length);
    if (opts.charAt(0) === "'") {
      const e = opts.indexOf("'", 1);
      return e < 0 ? dflt : opts.slice(1, e);
    }
    if (opts.charAt(0) === '[') {
      let count = 1, e = -1;
      for (let i = 1; i < opts.length; i++) {
        const ch = opts.charAt(i);
        if (ch === '[') count++;
        else if (ch === ']') count--;
        if (count === 0) { e = i; break; }
      }
      return e < 0 ? dflt : opts.slice(1, e);
    }
    const e = opts.indexOf(' ');
    return e < 0 ? dflt : opts.slice(0, e);
  }

  /** GenericDialog.isMatch(s1, s2): s2 in s1, not inside a [bracketed literal] and not right after '='. */
  function javaIsMatch(s1, s2) {
    if (s1.startsWith(s2)) return true;
    s2 = ' ' + s2;
    const len1 = s1.length, len2 = s2.length;
    let inLiteral = false;
    for (let i = 0; i < len1 - len2 + 1; i++) {
      const c = s1.charAt(i);
      if (inLiteral && c === ']') inLiteral = false;
      else if (c === '[') inLiteral = true;
      if (c !== s2.charAt(0) || inLiteral || (i > 1 && s1.charAt(i - 1) === '=')) continue;
      let match = true;
      for (let j = 0; j < len2; j++) if (s2.charAt(j) !== s1.charAt(i + j)) { match = false; break; }
      if (match) return true;
    }
    return false;
  }

  function isMatch(options, word) {
    if (options === null || options === undefined) return false;
    let s = String(options);
    if (!s.endsWith(' ')) s += ' ';
    return javaIsMatch(s, trimKey(word) + ' ');
  }

  function hasWord(options, word) {
    if (options === null || options === undefined) return false;
    let s = String(options);
    if (!s.endsWith(' ')) s += ' ';
    return s.indexOf(word + ' ') >= 0;
  }

  const setupDialogStack = (options) => hasWord(options, 'stack');

  // Double.valueOf: Java trims the characters <= ' ', accepts NaN, Infinity, a decimal with an optional f/F/d/D suffix and a hex float
  const JAVA_DEC = /^[+-]?(?:NaN|Infinity|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?[fFdD]?)$/;
  const JAVA_HEX = /^([+-]?)0[xX]((?:[0-9a-fA-F]+\.?[0-9a-fA-F]*)|(?:\.[0-9a-fA-F]+))[pP]([+-]?\d+)[fFdD]?$/;
  function javaTrim(s) {
    let a = 0, b = s.length;
    while (a < b && s.charCodeAt(a) <= 32) a++;
    while (b > a && s.charCodeAt(b - 1) <= 32) b--;
    return s.slice(a, b);
  }
  function javaDouble(text) {
    if (text === null || text === undefined) return null;
    const s = javaTrim(String(text));
    if (JAVA_DEC.test(s)) {
      const body = s.replace(/[fFdD]$/, '');
      if (/NaN$/.test(body)) return NaN;
      if (/Infinity$/.test(body)) return body.charAt(0) === '-' ? -Infinity : Infinity;
      return Number(body);
    }
    const h = JAVA_HEX.exec(s);
    if (h) {
      const [ip, fp = ''] = h[2].split('.');
      let m = 0;
      for (const ch of ip + fp) m = m * 16 + parseInt(ch, 16);
      const v = m * Math.pow(2, Number(h[3]) - 4 * fp.length);
      return h[1] === '-' ? -v : v;
    }
    return null;
  }
  /** GenericDialog.parseHex: Integer.parseInt(s, 16), 0 when it throws. */
  function parseHex(s) {
    if (!/^[+-]?[0-9a-fA-F]+$/.test(s)) return 0;
    const v = parseInt(s, 16);
    return v >= -2147483648 && v <= 2147483647 ? v : 0;
  }

  /** Double.toString: the shortest digits that round-trip, plain between 10^-3 and 10^7, else d.dddE±n. */
  function javaToString(n) {
    if (Number.isNaN(n)) return 'NaN';
    if (n === Infinity) return 'Infinity';
    if (n === -Infinity) return '-Infinity';
    if (n === 0) return Object.is(n, -0) ? '-0.0' : '0.0';
    const sign = n < 0 ? '-' : '';
    const a = Math.abs(n);
    const m = /^(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(a.toExponential());
    const digits = m[1] + (m[2] || '');
    const exp = Number(m[3]);
    if (a >= 1e-3 && a < 1e7) {
      if (exp >= 0) {
        const ip = digits.slice(0, exp + 1).padEnd(exp + 1, '0');
        const fp = digits.slice(exp + 1);
        return sign + ip + '.' + (fp || '0');
      }
      return sign + '0.' + '0'.repeat(-exp - 1) + digits;
    }
    // computerized notation needs a fraction digit: with one shortest digit Java writes the two-digit decimal nearest the value (4.9E-324)
    if (digits.length === 1) {
      const p = /^(\d)\.(\d)e([+-]\d+)$/.exec(a.toExponential(1));
      return sign + p[1] + '.' + p[2] + 'E' + Number(p[3]);
    }
    return sign + digits.charAt(0) + '.' + digits.slice(1) + 'E' + exp;
  }

  // Recorder.fixString / addQuotes / GenericDialog.trim — the text a recorded option takes
  function fixString(str) {
    let out = '';
    for (let i = 0; i < str.length; i++) {
      const c = str.charAt(i), code = str.charCodeAt(i);
      if (c === '\\' || c === '"') out += '\\' + c;
      else if (c === '\n') out += '\\n';
      else if (code < 32 || (code > 126 && code < 0xa0)) out += '\\' + code.toString(8).padStart(3, '0');
      else out += c;
    }
    return out;
  }
  const addQuotes = (v) => (v.indexOf(' ') > -1 ? '[' + v + ']' : v);
  function trimNumber(v) {
    if (v.endsWith('.0')) v = v.slice(0, -2);
    if (v.endsWith('.00')) v = v.slice(0, -3);
    return v;
  }
  function numberText(v, f) {
    if (!Number.isFinite(v)) return javaToString(v);
    if (f && Number.isInteger(f.decimals)) {
      if (f.decimals >= 0) return v.toFixed(Math.min(100, f.decimals));
      if (root.IJShared && typeof root.IJShared.d2s === 'function') return root.IJShared.d2s(v, f.decimals);
    }
    if (Number.isInteger(v)) return String(v);
    return String(Number(v.toPrecision(10)));
  }
  const optValue = (o) => (o && typeof o === 'object' ? o.value : o);
  const optLabel = (o) => (o && typeof o === 'object' ? (o.label !== undefined ? String(o.label) : String(o.value)) : String(o));

  /** The option string GenericDialog + Recorder write for `values` of the dialog `spec` described by `de` (component order). */
  function build(values, de, spec) {
    const keys = (de && de.keys) || {};
    const parts = [];
    for (const f of (spec && spec.fields) || []) {
      if (!f || f.type === 'message' || !Object.prototype.hasOwnProperty.call(values || {}, f.id)) continue;
      let key = Object.prototype.hasOwnProperty.call(keys, f.id) ? keys[f.id] : (f.ijKey || (f.id === 'all' && f.type === 'check' ? 'stack' : null));
      if (!key) continue;
      key = trimKey(fixString(key));
      const v = values[f.id];
      const isDefault = v === f.value || (typeof v === 'number' && typeof f.value === 'number' && numberText(v, f) === numberText(f.value, f));
      if (f.type === 'check') { if (v) parts.push(key); continue; }
      if (de && de.smart && isDefault) continue;
      let text;
      if (f.type === 'number' || f.type === 'slider') text = trimNumber(numberText(Number(v), f));
      else if (f.type === 'choice' || f.type === 'radio' || f.type === 'doc' || f.type === 'channel') text = itemTextOf(f, v, de);
      else text = fixString(String(v));
      if (text === '') text = '[]';
      parts.push(key + '=' + addQuotes(text));
    }
    return parts.join(' ');
  }
  function itemTextOf(f, v, de) {
    const map = de && de.items && de.items[f.id];
    if (map) for (const k of Object.keys(map)) if (map[k] !== null && String(map[k]) === String(v)) return k;
    if (f.type === 'channel' && !map) { const n = Number(v); if (Number.isInteger(n)) return String(n + 1); }
    const o = (f.options || []).find((x) => String(optValue(x)) === String(v));
    return o ? optLabel(o) : String(v);
  }

  /* IJ.d2s(n, places): DecimalFormat("0.00…") with its default HALF_EVEN applied to the EXACT binary value of the double (same
   * algorithm as IJOv.d2s): toFixed already rounds the exact value, except that an exact tie goes up, so an exact tie (found with
   * BigInt on the mantissa) whose rounded last digit is odd is stepped down to the even neighbour. Places are capped at 9; a negative
   * value (−0 included) keeps its sign, "-0.00" as DecimalFormat writes it. */
  function isExactTie(x, d) {
    const dv = new DataView(new ArrayBuffer(8));
    dv.setFloat64(0, Math.abs(x));
    const hi = dv.getUint32(0), lo = dv.getUint32(4);
    const e = (hi >>> 20) & 0x7ff;
    let mant = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
    let exp;
    if (e === 0) exp = -1074; else { mant |= 1n << 52n; exp = e - 1075; }
    // |x|·10^d has the fractional part 1/2 exactly  ⟺  2·mant·10^d·2^exp is an odd integer
    if (exp >= 0) return false;
    const num = mant * (10n ** BigInt(d)) * 2n;
    const k = BigInt(-exp);
    if ((num & ((1n << k) - 1n)) !== 0n) return false;
    return ((num >> k) & 1n) === 1n;
  }
  function decrementDigits(s) {
    const a = s.split('');
    for (let i = a.length - 1; i >= 0; i--) {
      if (a[i] === '.') continue;
      if (a[i] === '0') { a[i] = '9'; continue; }
      a[i] = String.fromCharCode(a[i].charCodeAt(0) - 1);
      break;
    }
    return a.join('').replace(/^0+(?=\d)/, '');
  }
  function d2s(n, places) {
    // the exact IJ.d2s (ij-1.54p.jar vector tests/fixtures/ij-macro/d2s-golden.json) lives in ij-proc-shared.js; this copy stays for a
    // context that has not loaded it
    const S = root.IJShared;
    if (S && typeof S.d2s === 'function') return S.d2s(n, places);
    if (Number.isNaN(n)) return 'NaN';
    if (n === Infinity) return 'Infinity';
    if (n === -Infinity) return '-Infinity';
    if (n === 3.4028234663852886e38) return '3.4e38';      // IJ.d2s: Float.MAX_VALUE
    const p = Math.min(9, Math.max(0, places | 0));
    let s = Math.abs(n).toFixed(p);
    // IJ's df[0] alone is set to HALF_UP, which is what toFixed does on an exact tie
    if (p > 0 && isExactTie(n, p) && (s.charCodeAt(s.length - 1) - 48) % 2 === 1) s = decrementDigits(s);
    return (n < 0 || Object.is(n, -0) ? '-' : '') + s;
  }
  /**
   * The text GenericDialog records for a number field: GenericDialog.trim of the field's text (getNextNumber). The text of an untouched field is
   * IJ.d2s(default, digits) with the plugin's digits (DialogEntry.decimals[fieldId]: a number, a function of the offered value, or 'text' = the
   * shortest text of the value, ImageJ's string fields that hold a number); a value the operator typed is recorded as typed (its shortest text).
   */
  function shortestText(v) {
    if (!Number.isFinite(v)) return javaToString(v);
    return Number.isInteger(v) ? String(v) : String(Number(v.toPrecision(10)));
  }
  function digitsOf(f, de, offered) {
    const d = de && de.decimals && Object.prototype.hasOwnProperty.call(de.decimals, f.id) ? de.decimals[f.id] : undefined;
    if (typeof d === 'function') return d(offered);
    if (d !== undefined) return d;
    if (f.integer) return 0;
    return Number.isInteger(f.decimals) ? f.decimals : null;
  }
  function numberRecordText(v, f, de, offered) {
    // GenericDialog.java:194: a NaN default is an empty field, which an untouched field records as "[]"
    if (typeof offered === 'number' && Number.isNaN(offered) && Number.isNaN(v)) return '';
    const digits = digitsOf(f, de, offered);
    const shown = offered !== undefined && offered !== null && Number(offered) === v;
    if (!shown || digits === null || digits === 'text') return trimNumber(shortestText(v));
    return trimNumber(d2s(v, digits));
  }
  const MERGE_NONE = '*None*';

  /**
   * GenericDialog's recording, field by field, in the order the plugin reads them (EXTRAS.md §4.6): what each getNext* call adds to the
   * Recorder's option string. `spec.fields[i].value` is the value the dialog offered (smart recording compares against it).
   * → [{ t: 'opt', key, value } | { t: 'flag', key } | { t: 'blank' }]
   */
  function recordTokens(values, de, spec) {
    const vals = values || {};
    const keys = (de && de.keys) || {};
    const fields = ((spec && spec.fields) || []).filter(Boolean);
    let order = fields;
    if (de && Array.isArray(de.recordOrder)) {
      const byId = new Map(fields.map((f) => [f.id, f]));
      order = de.recordOrder.map((id) => byId.get(id)).filter(Boolean);
    }
    // GenericDialog.setSmartRecording around one getNext* call (Scaler's title, ScaleDialog's aspect ratio, Binary's EDM output)
    const smartOf = (f) => {
      if (de && de.smart) return true;
      const sf = de && de.smartFields;
      if (Array.isArray(sf)) return sf.indexOf(f.id) >= 0;
      if (sf && typeof sf === 'object' && Object.prototype.hasOwnProperty.call(sf, f.id)) return typeof sf[f.id] === 'function' ? !!sf[f.id](f.value) : !!sf[f.id];
      return false;
    };
    const out = [];
    let textAreas = 0;
    for (const f of order) {
      if (f.type === 'message' || !Object.prototype.hasOwnProperty.call(vals, f.id)) continue;
      let key = Object.prototype.hasOwnProperty.call(keys, f.id) ? keys[f.id] : (f.ijKey || (f.id === 'all' && f.type === 'check' ? 'stack' : null));
      if (!key) continue;
      key = trimKey(fixString(key));
      const v = vals[f.id];
      const smart = smartOf(f);
      switch (f.type) {
        case 'number': case 'slider': {
          const text = numberRecordText(Number(v), f, de, f.value);
          if (smart && f.value !== undefined && f.value !== null && text === numberRecordText(Number(f.value), f, de, f.value)) break;
          out.push({ t: 'opt', key, value: text === '' ? '[]' : text });
          break;
        }
        case 'check':
          out.push(v ? { t: 'flag', key } : { t: 'blank' });
          break;
        case 'textarea':
          textAreas++;
          out.push({ t: 'opt', key: textAreas === 1 ? 'text1' : 'text2', value: fixString(String(v === undefined || v === null ? '' : v)) });
          break;
        case 'choice': case 'doc': case 'channel': {
          if (smart && String(v) === String(f.value)) break;
          let text = itemTextOf(f, v, de);
          // a Studio choice that stands for part of an ImageJ field (Set Measurements' switch + image = ImageJ's one "Redirect to:" choice)
          if (de && de.recordText && typeof de.recordText[f.id] === 'function') text = String(de.recordText[f.id](vals, text));
          if (text === MERGE_NONE && de && de.ij === 'Merge Channels...#0') break;
          out.push({ t: 'opt', key, value: text });
          break;
        }
        case 'radio':
          out.push({ t: 'opt', key, value: itemTextOf(f, v, de) });
          break;
        default: {
          const s = fixString(String(v === undefined || v === null ? '' : v));
          if (smart && s === fixString(String(f.value === undefined || f.value === null ? '' : f.value))) { out.push({ t: 'blank' }); break; }
          out.push({ t: 'opt', key, value: s === '' ? '[]' : s });
        }
      }
    }
    return out;
  }

  /** Recorder.recordOption / recordString: the accumulator ImageJ's commandOptions follows (Recorder.java:472-532). */
  function foldTokens(tokens, start) {
    let options = start === undefined ? null : start;
    for (const tk of tokens || []) {
      if (!tk) continue;
      if (tk.t === 'opt') {
        const value = addQuotes(String(tk.value));
        options = options === null ? tk.key + '=' + value : options + ' ' + tk.key + '=' + value;
      } else if (tk.t === 'flag') {
        options = options === null || options === ' ' ? tk.key : options + ' ' + tk.key;
      } else if (tk.t === 'blank') {
        if (options === null) options = ' ';
      }
    }
    return options;
  }

  const IJMacroOptions = { normalize, trimKey, keyOf, getValue, isMatch, hasWord, setupDialogStack, build, javaDouble, javaToString, parseHex, fixString,
    recordTokens, foldTokens, d2s, trimNumber, addQuotes };

  // ═══════════════════════════════════════ the command table ═══════════════════════════════════════

  const T = {};
  /** id, ImageJ name, class, dialogs, extra fields of the entry. */
  function add(id, name, cls, dialogs, extra) {
    if (T[id]) throw new Error('ij-macro-cmds: duplicate entry ' + id);
    T[id] = Object.assign({ name, cls, dialogs: dialogs || [] }, extra || {});
  }
  const dlg = (ij, title, keys, more) => Object.assign({ ij, title, keys }, more || {});
  /** items whose ImageJ text is the Studio value */
  const same = (list) => { const o = {}; for (const x of list) o[x] = x; return o; };
  const lowerOf = (list) => { const o = {}; for (const x of list) o[x] = x.toLowerCase(); return o; };
  const refused = (id, name, reason) => add(id, name, 'E', [], { refuse: reason });
  /** FileSpec of a class F command: the op the worker runs, the kind and title of the file dialog ImageJ shows. */
  const fspec = (op, kind, title, more) => Object.assign({ op, dialog: { kind, title } }, more || {});
  const file = (id, name, spec, extra) => add(id, name, 'F', [], Object.assign({ file: spec }, extra || {}));

  const INTERP = { None: 'none', Bilinear: 'bilinear', Bicubic: 'bicubic' };
  /** Scaler.showDialog in macro mode: " interpolate" → Bilinear, no interpolation= → None; width= and height= → the scales default to "-". */
  function scalerOptions(options) {
    let o = options;
    if (o.indexOf(' interpolate') >= 0) o = o.split(' interpolate').join(' interpolation=Bilinear');
    else if (o.indexOf(' interpolation=') < 0) o = o + ' interpolation=None';
    if (o.indexOf('width=') >= 0 && o.indexOf(' height=') >= 0) {
      const extra = [];
      if (getValue(o, 'x', null) === null) extra.push('x=-');
      if (getValue(o, 'y', null) === null) extra.push('y=-');
      if (getValue(o, 'z', null) === null) extra.push(o.indexOf(' depth=') >= 0 ? 'z=-' : 'z=1.0');
      if (extra.length) o = o.trimEnd() + ' ' + extra.join(' ');
    }
    return o.endsWith(' ') ? o : o + ' ';
  }
  const PROP_DIGITS = (o) => (Number(o) < 1 ? 7 : 4);
  // String.replaceAll of Java on a literal word (none of the words below holds a regex metacharacter)
  const replaceAllWord = (o, a, b) => o.split(a).join(b);
  /** Rotator.showDialog in macro mode: " interpolate" → interpolation=Bilinear, else a missing interpolation= is None. */
  function rotatorOptions(o) {
    if (o.indexOf(' interpolate') !== -1) return replaceAllWord(o, ' interpolate', ' interpolation=Bilinear');
    if (o.indexOf(' interpolation=') === -1) return o.trimEnd() + ' interpolation=None ';
    return o;
  }
  /** Tools.parseDouble then (int): NaN → 0. */
  const parseIntLenient = (t) => { const d = javaDouble(t); return d === null || Number.isNaN(d) ? 0 : (Number.isFinite(d) ? Math.trunc(d) : (d > 0 ? 2147483647 : -2147483648)); };
  /** ParticleAnalyzer.updateMacroOptions: show=[Overlay Outlines] → show=Overlay; the pre-1.38 minimum= / maximum= pair → size=min-max (in pixels). */
  function particleOptions(options) {
    const o = replaceAllWord(options, 'show=[Overlay Outlines]', 'show=Overlay');
    let index = o.indexOf('maximum=');
    if (index === -1) return o;
    index += 8;
    const len = o.length;
    while (index < len - 1 && o.charAt(index) !== ' ') index++;
    if (index === len - 1) return o;
    const min = parseIntLenient(getValue(o, 'minimum', '1')), max = parseIntLenient(getValue(o, 'maximum', '999999'));
    return 'size=' + min + '-' + max + o.slice(index, len);
  }
  const particleOldMacro = (options) => { const o = replaceAllWord(options, 'show=[Overlay Outlines]', 'show=Overlay'); return particleOptions(o) !== o; };
  // the jar's SubstackMaker sets the options twice from the ORIGINAL string, so only frames= becomes slices= (channels= is lost)
  const substackOptions = (o) => (o.indexOf('slices=') === -1 ? o.split('frames=').join('slices=') : o);
  const PROJ = { 'Average Intensity': 'avg', 'Max Intensity': 'max', 'Min Intensity': 'min', 'Sum Slices': 'sum', 'Standard Deviation': 'sd', Median: 'median' };
  const DISPLAY = { Composite: 'composite', Color: 'color', Grayscale: 'gray' };
  const COLORS13 = same(['red', 'green', 'blue', 'magenta', 'cyan', 'yellow', 'orange', 'black', 'white', 'gray', 'lightgray', 'darkgray', 'pink']);
  const BIN_METHODS = same(['Default', 'Huang', 'Intermodes', 'IsoData', 'IJ_IsoData', 'Li', 'MaxEntropy', 'Mean', 'MinError', 'Minimum', 'Moments', 'Otsu', 'Percentile', 'RenyiEntropy', 'Shanbhag', 'Triangle', 'Yen']);
  const CZT = same(['channel', 'slice', 'frame']);
  const ALL = 'stack';
  // ij.plugin.Colors.getColors(): the colour items of Fonts / Point Tool / Arrow Tool (the Studio values are ImageJ's lower-case names)
  const COLOR_ITEMS = { Red: 'red', Green: 'green', Blue: 'blue', Magenta: 'magenta', Cyan: 'cyan', Yellow: 'yellow', Orange: 'orange', Black: 'black', White: 'white',
    Gray: 'gray', lightGray: 'lightgray', darkGray: 'darkgray', Pink: 'pink' };   // the Studio's "Process all channels" = PlugInFilterRunner's `stack` word in macro mode (INTEGRATION.md §5.3)
  const STACK_TO_BINARY = (cap) => dlg(cap, 'Convert Stack to Binary',
    { method: 'method', background: 'background', calculate: 'calculate', only: 'only', black: 'black', list: 'list', create: 'create' },
    // Thresholder.convertStackToBinary :90-97: setSmartRecording(method.equals("Default")) around each choice (the offered value)
    // Thresholder.java:66-68: an old macro's "slice " is "only "
    { rewrite: (o) => (o.indexOf('slice ') !== -1 ? replaceAllWord(o, 'slice ', 'only ') : o),
      items: { method: BIN_METHODS, background: same(['Default', 'Dark', 'Light']) }, smartFields: { method: (o) => o === 'Default', background: (o) => o === 'Default' } });
  // ImageMath.getValue: digits = max(Analyzer precision (3), 1) for a fractional default, 0 for a whole one; Gamma's own dialog has 2
  const MATH = (cap, title) => dlg(cap, title, { value: 'value', all: ALL }, { setup: true, decimals: { value: (o) => (Number.isInteger(Number(o)) ? 0 : 3) } });
  const RADIUS = (cap, title) => dlg(cap, title, { radius: 'radius', all: ALL }, { setup: true });
  const BITS = (cap, title) => dlg(cap, title, { bits: 'value', all: ALL }, { setup: true });
  const RGB_KEEP = (cap) => dlg(cap, 'Convert to RGB', { slices: 'slices', frames: 'frames', keep: 'keep' });
  // BatchProcessor.formats and the items of its "Add macro code" choice (BatchProcessor.java:17-35)
  const BATCH_FORMATS = ['TIFF', '8-bit TIFF', 'JPEG', 'GIF', 'PNG', 'PGM', 'BMP', 'FITS', 'Text Image', 'ZIP', 'Raw'];
  const BATCH_SNIPPETS = ['[Select from list]', 'Add Border', 'Convert to RGB', 'Crop', 'Gaussian Blur', 'Invert', 'Label', 'Timestamp', 'Max Dimension', 'Measure',
    'Print Index and Title', 'Resize', 'Scale', 'Show File Info', 'Unsharp Mask'];

  // ── File
  // Titles from the 1.54p sources (Opener.open, FileSaver.getPath "Save as "+type, MeasurementsWriter, TextReader, LutLoader,
  // RoiWriter, XYWriter, XYCoordinates, Opener.openResultsTable → ResultsTable.open, Macro_Runner); keys checked on the jar by
  // tools/ij_fixtures/macro/FileCmdProbe.java.
  file('fileOpen', 'Open...', fspec('open', 'open', 'Open'), { notes: 'Commands("open") → Opener.open → OpenDialog("Open", "").' });
  file('fileSaveTiff', 'Tiff...', fspec('saveTiff', 'save', 'Save as TIFF'));
  file('fileSaveJpeg', 'Jpeg...', fspec('saveJpeg', 'save', 'Save as JPEG'),
    { notes: 'FileSaver.saveAsJpeg titles its dialog "Save as JPEG (<quality>)"; the option key is save either way.' });
  file('fileSavePng', 'PNG...', fspec('savePng', 'save', 'Save as PNG'), { notes: 'Writer("png") → FileSaver.saveAsPng → getPath("PNG").' });
  file('fileSaveResults', 'Results...', fspec('saveResults', 'save', 'Save as Text'));
  add('fileRevert', 'Revert', 'A');
  refused('fileRecover', 'Recover...', 'err.macReasonRecover');
  add('fileClose', 'Close', 'A');
  refused('fileSimple', 'Back to Simple view', 'err.macReasonHost');
  refused('fileCloseStudio', 'Close Studio', 'err.macReasonHost');
  refused('fileOpenLibrary', 'Open from Library...', 'err.macReasonLibrary');
  add('fileNewImage', 'Image...', 'A', [dlg('Image...#0', 'New Image...', { name: 'name', type: 'type', fill: 'fill', width: 'width', height: 'height' },
    { items: { type: { '8-bit': 8, '16-bit': 16, '32-bit': 32 }, fill: { White: 'white', Black: 'black', Ramp: 'ramp', Noise: 'noise' } } })],
  { notes: 'slices= is not read: the Studio command makes a single plane (newImage() and File > New > Hyperstack make stacks); RGB is not offered.' });
  add('fileNewInternalClipboard', 'Internal Clipboard', 'A');
  add('fileNewSystemClipboard', 'System Clipboard', 'A');
  add('fileCloseAll', 'Close All', 'A');
  file('fileImportTextImage', 'Text Image... ', fspec('importTextImage', 'open', 'Open Text Image...'));
  file('fileSaveTextImage', 'Text Image...', fspec('saveTextImage', 'save', 'Save as Text'));
  file('fileSaveSelection', 'Selection...', fspec('saveSelection', 'save', 'Save Selection...'));
  file('fileSaveXY', 'XY Coordinates...', fspec('saveXY', 'save', 'Save Coordinates as Text...'));
  file('fileImportLut', 'LUT... ', fspec('importLut', 'open', 'Open LUT...'));
  file('fileSaveLut', 'LUT...', fspec('saveLut', 'save', 'Save as LUT'));
  file('fileImportResults', 'Results... ', fspec('importResults', 'open', 'Open Table'),
    { notes: 'SimpleCommands("import") → Opener.openResultsTable("") → ResultsTable.open → OpenDialog("Open Table", "").' });

  // ── Edit
  refused('editUndo', 'Undo', 'err.macReasonUndo');
  refused('editRedo', 'Redo', 'err.macReasonUndo');
  add('editClear', 'Clear', 'A');
  add('editClearOutside', 'Clear Outside', 'A');
  add('editFill', 'Fill', 'A');
  add('editInvert', 'Invert', 'A');
  add('editSelectAll', 'Select All', 'A');
  add('editSelectNone', 'Select None', 'A', [], { noopWhenDisabled: true, notes: 'ImagePlus.deleteRoi on an image without a selection: nothing to remove, no error.' });
  add('editRestoreSelection', 'Restore Selection', 'A');
  add('editMakeInverse', 'Make Inverse', 'A');
  add('editAddToManager', 'Add to Manager', 'A');
  add('editCut', 'Cut', 'A');
  add('editCopy', 'Copy', 'A');
  add('editCopyToSystem', 'Copy to System', 'A');
  add('editPaste', 'Paste', 'A');
  add('editPasteControl', 'Paste Control...', 'A');
  add('editDraw', 'Draw', 'A');
  add('selSpecify', 'Specify...', 'A', [dlg('Specify...#0', 'Specify',
    { width: 'width', height: 'height', x: 'x', y: 'y', oval: 'oval', square: 'constrain', centered: 'centered', scaled: 'scaled' })]);
  add('selToBoundingBox', 'To Bounding Box', 'A');
  add('selEnlarge', 'Enlarge...', 'A', [dlg('Enlarge...#0', 'Enlarge Selection', { n: 'enlarge', pixels: 'pixel' })]);
  add('selFitEllipse', 'Fit Ellipse', 'A');
  add('selConvexHull', 'Convex Hull', 'A');
  add('selCreateMask', 'Create Mask', 'A');
  add('selCreateSelection', 'Create Selection', 'A');
  add('selFitSpline', 'Fit Spline', 'A');
  add('selFitCircle', 'Fit Circle', 'A');
  add('selFitRectangle', 'Fit Rectangle', 'A');
  add('selInterpolate', 'Interpolate', 'A', [dlg(null, 'Interpolate', { interval: 'interval', smooth: 'smooth', adjust: 'adjust' })]);
  // RoiProperties: smart recording only while name, position, group and fill are all empty / none (setSmartRecording at :213)
  add('selProperties', 'Properties... ', 'A', [dlg('Properties... #0', 'Properties ',
    { name: 'name', position: 'position', group: 'group', stroke: 'stroke', width: 'width', fill: 'fill', list: 'list' }, { smart: true })]);
  add('selScale', 'Scale... ', 'A', [dlg('Scale... #0', 'Scale Selection', { xscale: 'x', yscale: 'y', centered: 'centered' })]);
  // RoiRotator.showDialog reads the check before the angle (getNextBoolean, then getNextNumber)
  add('selRotate', 'Rotate...', 'A', [dlg('Rotate...#0', 'Rotate Selection', { angle: 'angle', aroundCenter: 'rotate' }, { recordOrder: ['aroundCenter', 'angle'] })]);
  add('selTranslate', 'Translate... ', 'A', [dlg('Translate... #0', 'Translate', { dx: 'x', dy: 'y' })]);
  add('selMakeBand', 'Make Band...', 'A', [dlg('Make Band...#0', 'Make Band', { size: 'band' })]);
  add('selStraighten', 'Straighten...', 'A', [dlg('Straighten...#0', 'Straightener', { title: 'title', width: 'line', process: 'process' })]);
  add('selLineToArea', 'Line to Area', 'A');
  add('selAreaToLine', 'Area to Line', 'A');
  // the keys of ImageJ's window and menu appearance have no meaning in the browser: accepted, nothing changes
  add('optAppearance', 'Appearance...', 'A', [dlg('Appearance...#0', 'Appearance', { interpolate: 'interpolate' },
    { ignored: ['open', 'black', 'no', 'use', 'auto', 'ij', '16-bit', 'menu', 'gui'] })]);
  add('optColors', 'Colors...', 'A', [dlg('Colors...#0', 'Colors', { foreground: 'foreground', background: 'background', selection: 'selection' },
    { items: { foreground: COLORS13, background: COLORS13, selection: COLORS13 } })]);
  add('optConversions', 'Conversions...', 'A', [dlg('Conversions...#0', 'Conversion Options', { scale: 'scale', calibrate: 'calibrate', weighted: 'weighted', fullRange16: 'full' })]);
  add('optMisc', 'Misc...', 'A', [dlg('Misc...#0', 'Miscellaneous Options', { divZero: 'divide' },
    { ignored: ['use', 'hide', 'require', 'move', 'run', 'enhanced', 'reverse', 'non-blocking', 'debug'] })]);
  add('optInputOutput', 'Input/Output...', 'A', [dlg('Input/Output...#0', 'I/O Options',
    { jpeg: 'jpeg', gif: 'gif', ext: 'file', useFile: 'use_file', intel: 'save', copyHeaders: 'copy_column', copyRowNumbers: 'copy_row', saveHeaders: 'save_column', saveRowNumbers: 'save_row' },
    { ignored: ['use', 'skip'] })]);
  add('optPlots', 'Plots...', 'A', [dlg('Plots...#0', 'Plot Defaults', { width: 'width', height: 'height', font: 'font', drawTicks: 'draw_ticks', autoClose: 'auto-close',
    list: 'list', fixedScale: 'fixed', ymin: 'minimum', ymax: 'maximum', vertical: 'vertical', interpolate: 'interpolate', live: 'live' })]);

  // ── Image
  add('typeBit8', '8-bit', 'A');
  add('typeBit16', '16-bit', 'A');
  add('typeBit32', '32-bit', 'A');
  add('typeColor8', '8-bit Color', 'A', [dlg('8-bit Color#0', 'MedianCut', { number: 'number' })]);
  add('typeRgb', 'RGB Color', 'A', [RGB_KEEP(null)]);
  add('typeRgbStack', 'RGB Stack', 'A');
  add('typeHsbStack', 'HSB Stack', 'A');
  add('typeHsb32', 'HSB (32-bit)', 'A');
  add('typeLabStack', 'Lab Stack', 'A');
  add('adjustBC', 'Brightness/Contrast...', 'A');
  add('adjustThreshold', 'Threshold...', 'A');
  add('adjustSize', 'Size...', 'A', [dlg('Size...#0', 'Resize',
    { width: 'width', height: 'height', depth: 'depth', time: 'time', constrain: 'constrain', average: 'average', interpolation: 'interpolation' }, { items: { interpolation: INTERP },
      // Resizer.java:130-133: options holding constrain and height= but no width= size the image to the height
      post: (v, original) => { if (original.indexOf('constrain') !== -1 && original.indexOf('height=') !== -1 && original.indexOf('width=') === -1) v.__sizeToHeight = true; return v; } })]);
  add('adjustCanvasSize', 'Canvas Size...', 'A', [dlg('Canvas Size...#0', 'Resize Image Canvas', { width: 'width', height: 'height', position: 'position', zero: 'zero' },
    { items: { position: { 'Top-Left': 'topLeft', 'Top-Center': 'topCenter', 'Top-Right': 'topRight', 'Center-Left': 'centerLeft', Center: 'center',
      'Center-Right': 'centerRight', 'Bottom-Left': 'bottomLeft', 'Bottom-Center': 'bottomCenter', 'Bottom-Right': 'bottomRight' } } })],
  { notes: 'Without zero (Zero Fill) the new area takes the background colour (CanvasResizer: setGlobalBackgroundColor).' });
  add('adjustAutoThreshold', 'Auto Threshold', 'B', [dlg('Auto Threshold#0', 'Auto Threshold',
    { method: 'method', ignoreBlack: 'ignore_black', ignoreWhite: 'ignore_white', white: 'white', setThreshold: 'setthreshold', showValues: 'show', stack: 'stack',
      useStack: 'use_stack_histogram' },
    { items: { method: same(['Try all', 'Default', 'Huang', 'Huang2', 'Intermodes', 'IsoData', 'Li', 'MaxEntropy', 'Mean', 'MinError(I)', 'Minimum', 'Moments', 'Otsu',
      'Percentile', 'RenyiEntropy', 'Shanbhag', 'Triangle', 'Yen']) } })]);
  add('adjustAutoLocalThreshold', 'Auto Local Threshold', 'B', [dlg('Auto Local Threshold#0', 'Auto Local Threshold',
    { method: 'method', radius: 'radius', parameter1: 'parameter_1', parameter2: 'parameter_2', white: 'white' },
    { items: { method: same(['Try all', 'Bernsen', 'Contrast', 'Mean', 'Median', 'MidGrey', 'Niblack', 'Otsu', 'Phansalkar', 'Sauvola']) } })]);
  add('imageInfo', 'Show Info...', 'A');
  add('imageCrop', 'Crop', 'A');
  add('imageDuplicate', 'Duplicate...', 'A', [dlg('Duplicate...#0', 'Duplicate...',
    { title: 'title', ignore: 'ignore', stack: 'duplicate', range: 'range', channels: 'channels', slices: 'slices', frames: 'frames' }, { smart: true })]);
  add('imageRename', 'Rename...', 'A', [dlg('Rename...#0', 'Rename', { name: 'title' })]);
  add('imageProperties', 'Properties...', 'A', [dlg('Properties...#0', null,
    { channels: 'channels', slices: 'slices', frames: 'frames', pixelWidth: 'pixel_width', pixelHeight: 'pixel_height', unit: 'unit', pixelDepth: 'voxel_depth',
      frameInterval: 'frame', origin: 'origin', invert: 'invert', global: 'global' },
    // ImageProperties: pixel sizes with 4 digits (7 below 1); the frame interval read with smart recording when it is 0
    { rewrite: (o) => o.replace(/ depth=/g, ' slices=').replace(/ interval=/g, ' frame='),
      decimals: { pixelWidth: PROP_DIGITS, pixelHeight: PROP_DIGITS, pixelDepth: PROP_DIGITS }, smartFields: { frameInterval: (o) => parseFloat(o) === 0 } })],
  { notes: 'unit= is ImageProperties\' legacy macro key (options holding "unit=" switch the dialog to a "Unit of length:" field). The per-axis unit '
    + 'fields ("_") of the current dialog: the Studio dialog has the one unit field.' });
  add('imageScale', 'Scale...', 'A', [dlg('Scale...#0', 'Scale',
    { xscale: 'x', yscale: 'y', zscale: 'z', width: 'width', height: 'height', depth: 'depth', interpolation: 'interpolation', fill: 'fill', average: 'average', process: 'process',
      newWindow: 'create', title: 'title' }, { items: { interpolation: INTERP }, rewrite: scalerOptions, smartFields: ['title'] })]);
  add('colorChannels', 'Channels Tool...', 'A');
  add('colorSplitChannels', 'Split Channels', 'A');
  add('colorMergeChannels', 'Merge Channels...', 'A', [dlg('Merge Channels...#0', 'Merge Channels',
    { c1: 'c1', c2: 'c2', c3: 'c3', c4: 'c4', c5: 'c5', c6: 'c6', c7: 'c7', createComposite: 'create', keep: 'keep', ignoreLuts: 'ignore' },
    { titles: ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'], items: { c1: { '*None*': 'none' }, c2: { '*None*': 'none' }, c3: { '*None*': 'none' }, c4: { '*None*': 'none' },
      c5: { '*None*': 'none' }, c6: { '*None*': 'none' }, c7: { '*None*': 'none' } },
    // RGBStackMerge.mergeStacks in macro mode: every choice starts at *None*, create / keep / ignore off, red= green= blue= gray= are c1..c4
    rewrite: (o) => replaceAllWord(replaceAllWord(replaceAllWord(replaceAllWord(o, 'red=', 'c1='), 'green=', 'c2='), 'blue=', 'c3='), 'gray=', 'c4='),
    macroDefaults: { c1: 'none', c2: 'none', c3: 'none', c4: 'none', c5: 'none', c6: 'none', c7: 'none' } })],
  { notes: 'keep: the field exists only when a macro runs the command; without it the source images are closed, as RGBStackMerge does.' });
  add('colorArrangeChannels', 'Arrange Channels...', 'A', [dlg('Arrange Channels...#0', 'Arrange Channels', { order: 'new' })]);
  add('colorInvertLuts', 'Invert LUTs', 'A');
  add('colorShowLut', 'Show LUT', 'A');
  add('colorStackToRgb', 'Stack to RGB', 'A', [RGB_KEEP('Stack to RGB#0')]);
  add('colorMakeComposite', 'Make Composite', 'A', [dlg('Make Composite#0', 'Make Composite', { display: 'display' }, { items: { display: DISPLAY } })]);
  add('stackProject', 'Z Project...', 'A', [
    dlg('Z Project...#0', 'ZProjection', { start: 'start', stop: 'stop', projection: 'projection', all: 'all' }, { items: { projection: PROJ } }),
    dlg(null, 'ZProjection', { start: 'start', stop: 'stop', method: 'projection', separate: null, level: null }, { refuse: 'err.macReasonLibrary' })
  ], { notes: 'On a single image the Studio command projects the figure\'s slab from the site\'s dataset: refused to macros (second dialog).' });
  add('transformFlipH', 'Flip Horizontally', 'A');
  add('transformFlipV', 'Flip Vertically', 'A');
  add('transformRotateRight', 'Rotate 90 Degrees Right', 'A');
  add('transformRotateLeft', 'Rotate 90 Degrees Left', 'A');
  // Rotator.java:140-146 (" interpolate", no interpolation= = None) and :152 "Fill with background color"
  add('transformRotate', 'Rotate... ', 'A', [dlg('Rotate... #0', 'Rotate', { angle: 'angle', grid: 'grid', interpolation: 'interpolation', fill: 'fill', enlarge: 'enlarge' },
    { items: { interpolation: INTERP }, rewrite: rotatorOptions })]);
  add('transformTranslate', 'Translate...', 'A', [dlg('Translate...#0', 'Translate', { dx: 'x', dy: 'y', interpolation: 'interpolation' }, { items: { interpolation: INTERP } })]);
  add('transformBin', 'Bin...', 'A', [dlg('Bin...#0', 'Image Shrink', { xshrink: 'x', yshrink: 'y', zshrink: 'z', method: 'bin' },
    { items: { method: lowerOf(['Average', 'Median', 'Min', 'Max', 'Sum']) } })]);
  add('zoomIn', 'In [+]', 'C');
  add('zoomOut', 'Out [-]', 'C');
  add('zoomOriginal', 'View 100%', 'A');
  add('zoomToSelection', 'To Selection', 'A');
  add('zoomFit', 'Scale to Fit', 'C');
  add('lutApply', 'Apply LUT', 'A');
  for (const [id, n] of [['lutGrays', 'Grays'], ['lutRed', 'Red'], ['lutGreen', 'Green'], ['lutBlue', 'Blue'], ['lutCyan', 'Cyan'], ['lutMagenta', 'Magenta'],
    ['lutYellow', 'Yellow'], ['lutFire', 'Fire'], ['lutIce', 'Ice'], ['lutSpectrum', 'Spectrum'], ['lut332RGB', '3-3-2 RGB'], ['lutRedGreen', 'Red/Green']]) add(id, n, 'A');
  add('lut16Colors', '16 colors', 'C', [], { notes: 'Fiji LUT luts/16_colors.lut' });
  add('lutHiLo', 'HiLo', 'C', [], { notes: 'Fiji LUT luts/HiLo.lut' });
  add('lutInvert', 'Invert LUT', 'A');

  // ── Image › Stacks, Hyperstacks
  add('stackAddSlice', 'Add Slice', 'A', [dlg(null, 'Add', { add: 'add', prepend: 'prepend' }, { items: { add: CZT } })]);
  add('stackDeleteSlice', 'Delete Slice', 'A', [dlg('Delete Slice#0', 'Delete', { delete: 'delete' }, { items: { delete: CZT } })]);
  add('stackNextSlice', 'Next Slice [>]', 'A');
  add('stackPreviousSlice', 'Previous Slice [<]', 'A');
  add('stackSetSlice', 'Set Slice...', 'A', [dlg('Set Slice...#0', 'Set Slice', { channel: 'channel', slice: 'slice', frame: 'frame' })]);
  add('stackImagesToStack', 'Images to Stack', 'A', [dlg(null, 'Images to Stack',
    { method: 'method', bicubic: 'bicubic', fill: 'fill', name: 'name', title: 'title', use: 'use', keep: 'keep' },
    { items: { method: { 'Copy (center)': 'center', 'Copy (top-left)': 'topleft', 'Scale (smallest)': 'smallest', 'Scale (largest)': 'largest' }, fill: { Black: 'black', White: 'white' } } })]);
  add('stackToImages', 'Stack to Images', 'A');
  add('stackReslice', 'Reslice [/]...', 'A', [dlg('Reslice [/]...#0', 'Reslice', { output: 'output', start: 'start', slice_count: 'slice_count', flip: 'flip', rotate: 'rotate', avoid: 'avoid' },
    { items: { start: lowerOf(['Top', 'Left', 'Bottom', 'Right']) } })]);
  add('stackZProfile', 'Plot Z-axis Profile', 'A', [dlg('Plot Z-axis Profile#0', 'Profiler', { profile: 'profile' }, { items: { profile: { time: 'time', 'z-axis': 'z' } } })]);
  add('stackMeasure', 'Measure Stack...', 'A', [dlg(null, 'Measure Hyperstack', { channels: 'channels', slices: 'slices', frames: 'frames', order: 'order' },
    { items: { order: { 'czt (default)': 'czt', ctz: 'ctz', zct: 'zct', ztc: 'ztc', tcz: 'tcz', tzc: 'tzc' } } })]);
  add('stackLabel', 'Label...', 'A', [dlg('Label...#0', 'Label Stacks',
    { format: 'format', starting: 'starting', interval: 'interval', x: 'x', y: 'y', font: 'font', text: 'text', range: 'range', use: 'use', useText: 'use_text' },
    // StackLabeler.java:67-75: interval=0 without format= is the Text format; an old macro's " slice=" is " range="
    { rewrite: (o) => {
      let r = o.indexOf(' slice=') !== -1 ? replaceAllWord(o, ' slice=', ' range=') : o;
      if (o.indexOf('interval=0') !== -1 && o.indexOf('format=') === -1) r = r.trimEnd() + ' format=Text ';
      return r;
    },
      items: { format: { 0: '0', '0000': '0000', '00:00': '00:00', '00:00:00': '00:00:00', Text: 'text', Label: 'label' } }, decimals: { starting: 'text', interval: 'text' } })]);
  add('stackStatistics', 'Statistics', 'A');
  add('stackStartAnimation', 'Start Animation [\\]', 'A');
  add('stackStopAnimation', 'Stop Animation', 'A');
  add('stackAnimationOptions', 'Animation Options...', 'A', [dlg('Animation Options...#0', 'Animation Options',
    { speed: 'speed', first: 'first', last: 'last', loop: 'loop', start: 'start' })]);
  add('stackCombine', 'Combine...', 'A', [dlg('Combine...#0', 'Combiner', { stack1: 'stack1', stack2: 'stack2', combine: 'combine' })]);
  add('stackConcatenate', 'Concatenate...', 'A', [dlg('Concatenate...#0', 'Concatenator',
    { all: 'all_open', image1: 'image1', image2: 'image2', image3: 'image3', image4: 'image4', image5: 'image5', image6: 'image6', image7: 'image7', image8: 'image8',
      title: 'title', keep: 'keep', open: 'open' },
    { titles: ['image1', 'image2', 'image3', 'image4', 'image5', 'image6', 'image7', 'image8'],
      items: { image1: { '-- None --': 'none' }, image2: { '-- None --': 'none' }, image3: { '-- None --': 'none' }, image4: { '-- None --': 'none' },
        image5: { '-- None --': 'none' }, image6: { '-- None --': 'none' }, image7: { '-- None --': 'none' }, image8: { '-- None --': 'none' } } })]);
  add('stackGroupedZ', 'Grouped Z Project...', 'A', [dlg('Grouped Z Project...#0', 'Z Project', { projection: 'projection', group: 'group' }, { items: { projection: PROJ } })]);
  add('stackInsert', 'Insert...', 'A', [dlg('Insert...#0', 'Stack Inserter', { source: 'source', destination: 'destination', x: 'x', y: 'y' })]);
  add('stackSubstack', 'Make Substack...', 'A', [dlg('Make Substack...#0', null,
    { channels: 'channels', slices: 'slices', frames: 'frames', delete: 'delete', do: 'do_not' }, { rewrite: substackOptions })]);
  add('stackMontageToStack', 'Montage to Stack...', 'A', [dlg('Montage to Stack...#0', 'Stack Maker', { columns: 'columns', rows: 'rows', border: 'border' })]);
  add('stackReduce', 'Reduce...', 'A', [dlg('Reduce...#0', 'Reduce Size', { reduction: 'reduction', reduce: 'reduce' })]);
  add('stackRemoveLabels', 'Remove Slice Labels', 'A', [], { noopWhenDisabled: true, notes: 'A single image has no slice label to remove (no error in ImageJ).' });
  add('stackReverse', 'Reverse', 'A');
  add('stackSetLabel', 'Set Label...', 'A', [dlg('Set Label...#0', null, { label: 'label' })]);
  add('stackMontage', 'Make Montage...', 'A', [dlg('Make Montage...#0', 'Make Montage',
    { columns: 'columns', rows: 'rows', scale: 'scale', first: 'first', last: 'last', increment: 'increment', border: 'border', fontSize: 'font', label: 'label', useForeground: 'use' },
    // MontageMaker.makeMontage :115: setSmartRecording(true) after scale (first, last, increment, border, font recorded only when changed)
    { smartFields: ['first', 'last', 'increment', 'border', 'fontSize'] })]);
  add('hyperNew', 'New Hyperstack...', 'A', [dlg('New Hyperstack...#0', 'New Hyperstack...',
    { name: 'name', type: 'type', display: 'display', width: 'width', height: 'height', channels: 'channels', slices: 'slices', frames: 'frames', label: 'label' },
    // HyperStackMaker.showDialog: "if (options!=null && options.contains("title=")) Macro.setOptions(options.replace("title=", "name="))"
    { rewrite: (o) => (o.indexOf('title=') !== -1 ? replaceAllWord(o, 'title=', 'name=') : o), items: { type: { '8-bit': '8', '16-bit': '16', '32-bit': '32', RGB: 'rgb' }, display: DISPLAY } })]);
  add('hyperToHyper', 'Stack to Hyperstack...', 'A', [dlg('Stack to Hyperstack...#0', 'Convert to HyperStack',
    { order: 'order', channels: 'channels', slices: 'slices', frames: 'frames', display: 'display' },
    { items: { order: { 'xyczt(default)': 'xyczt', xyctz: 'xyctz', xyzct: 'xyzct', xyztc: 'xyztc', xytcz: 'xytcz', xytzc: 'xytzc' }, display: DISPLAY } })]);
  add('hyperToStack', 'Hyperstack to Stack', 'A', [], { noopWhenDisabled: true, notes: 'HyperStackConverter.convertHSToStack leaves an image that is no hyperstack as it is.' });
  add('hyperReduceDim', 'Reduce Dimensionality...', 'A', [dlg('Reduce Dimensionality...#0', 'Reduce', { channels: 'channels', slices: 'slices', frames: 'frames', keep: 'keep' })]);
  // IJ_Props.txt hyperstacks05: "Make Subset..." is SubstackMaker, the class of Make Substack...
  add('hyperSubset', 'Make Subset...', 'A', [dlg('Make Subset...#0', null, { channels: 'channels', slices: 'slices', frames: 'frames', delete: 'delete', do: 'do_not' },
    { rewrite: substackOptions })]);
  add('hyperReorder', 'Re-order Hyperstack ...', 'B', [dlg('Re-order Hyperstack ...#0', null, { c: 'channels', z: 'slices', t: 'frames' },
    { items: { c: { 'Channels (c)': 'c', 'Slices (z)': 'z', 'Frames (t)': 't' }, z: { 'Channels (c)': 'c', 'Slices (z)': 'z', 'Frames (t)': 't' },
      t: { 'Channels (c)': 'c', 'Slices (z)': 'z', 'Frames (t)': 't' } } })]);

  // ── Process
  add('procSmooth', 'Smooth', 'A');
  add('procSharpen', 'Sharpen', 'A');
  add('procFindEdges', 'Find Edges', 'A');
  add('procFindMaxima', 'Find Maxima...', 'A', [dlg('Find Maxima...#0', 'Find Maxima...',
    { prominence: 'prominence', strict: 'strict', excludeEdges: 'exclude', aboveLower: 'above', light: 'light', output: 'output' },
    // MaximumFinder.java:124-127 and :225: an old macro's noise= is the prominence, and its "strict" was "exclude edge maxima"
    { rewrite: (o) => (o.indexOf('noise=') >= 0 ? replaceAllWord(o, 'noise=', 'prominence=') : o),
      post: (v, original) => { if (original.indexOf('noise=') >= 0) v.strict = !!v.excludeEdges; return v; },
      items: { output: { 'Single Points': 'single', 'Maxima Within Tolerance': 'tolerance', 'Segmented Particles': 'segmented', 'Point Selection': 'points', List: 'list', Count: 'count' } } })]);
  add('procEnhanceContrast', 'Enhance Contrast...', 'A', [dlg('Enhance Contrast...#0', 'Enhance Contrast',
    { saturated: 'saturated', normalize: 'normalize', entire: 'update', equalize: 'equalize', classic: null, processAll: 'process_all', useStack: 'use' },
    { rewrite: (o) => o.split('normalize_all').join('process_all') })],
  { notes: 'classic: ImageJ takes the classic equalization from the Alt key, run("…") passes it as alt.' });
  add('procSubtractBackground', 'Subtract Background...', 'A', [dlg('Subtract Background...#0', 'Subtract Background...',
    { radius: 'rolling', light: 'light', separate: 'separate', create: 'create', sliding: 'sliding', noSmooth: 'disable', all: ALL },
    // BackgroundSubtracter.java:85-87: "white" was the word of "light background"
    { setup: true, rewrite: (o) => replaceAllWord(o, 'white', 'light') })]);
  add('procImageCalculator', 'Image Calculator...', 'A', [dlg('Image Calculator...#0', 'Image Calculator',
    { image1: 'image1', op: 'operation', image2: 'image2', allChannels: ALL, channel1: null, channel2: null, create: 'create', float32: '32-bit' },
    { items: { op: { Add: 'add', Subtract: 'subtract', Multiply: 'multiply', Divide: 'divide', AND: 'and', OR: 'or', XOR: 'xor', Min: 'min', Max: 'max', Average: 'average',
      Difference: 'difference', Copy: 'copy', 'Transparent-zero': 'transparent-zero' } } })],
  { notes: 'create: the field exists only when a macro runs the command; without it the macro runtime copies the result back into image 1 (RunReply.inPlace).' });
  add('procCLAHE', 'Enhance Local Contrast (CLAHE)', 'B', [dlg('Enhance Local Contrast (CLAHE)#0', 'CLAHE',
    { blocksize: 'blocksize', bins: 'histogram', slope: 'maximum', mask: 'mask', fast: 'fast_(less_accurate)', composite: 'process_as_composite' },
    { titles: ['mask'], items: { mask: { '*None*': 'none' } } })],
  { notes: 'process_as_composite: the composite checkbox was not captured (the capture image had one channel); key from Fiji\'s recorded macros.' });
  add('procRepeatCommand', 'Repeat Command', 'C', [], { notes: 'Repeats the operator\'s last command; its dialogs are interactive (Repeat passes no options).' });
  add('noiseDespeckle', 'Despeckle', 'A');
  add('noiseRemoveOutliers', 'Remove Outliers...', 'A', [dlg('Remove Outliers...#0', 'Remove Outliers...', { radius: 'radius', threshold: 'threshold', which: 'which', all: ALL },
    { setup: true, items: { which: { Bright: 'outliersBright', Dark: 'outliersDark' } } })]);
  add('noiseRemoveNaNs', 'Remove NaNs...', 'A', [dlg('Remove NaNs...#0', 'Remove NaNs...', { radius: 'radius' })]);
  add('noiseAdd', 'Add Noise', 'A', [dlg(null, 'Add Noise', { all: ALL }, { setup: true })]);
  add('noiseAddSpecified', 'Add Specified Noise...', 'A', [dlg('Add Specified Noise...#0', 'Gaussian Noise', { sd: 'standard', all: ALL }, { setup: true })]);
  add('noiseSaltPepper', 'Salt and Pepper', 'A', [dlg(null, 'Salt and Pepper', { all: ALL }, { setup: true })]);
  add('binMask', 'Convert to Mask', 'A', [STACK_TO_BINARY('Convert to Mask#0')]);
  add('binMakeBinary', 'Make Binary', 'A', [STACK_TO_BINARY('Make Binary#0')]);
  add('binFillHoles', 'Fill Holes', 'A');
  add('binErode', 'Erode', 'A');
  add('binDilate', 'Dilate', 'A');
  add('binOpen', 'Open', 'A');
  add('binClose', 'Close-', 'A');
  add('binMedian', 'Median', 'A', [dlg('Median#0', '', { radius: 'radius' })]);
  add('binOptions', 'Options...', 'A', [dlg('Options...#0', 'Binary Options',
    { iterations: 'iterations', count: 'count', blackBackground: 'black', padEdges: 'pad', edmOutput: 'edm', operation: 'do' },
    { smartFields: { edmOutput: (o) => o === 'overwrite' }, items: { edmOutput: { Overwrite: 'overwrite', '8-bit': 'byte', '16-bit': 'short', '32-bit': 'float' },
      operation: { Nothing: 'nothing', Erode: 'erode', Dilate: 'dilate', Open: 'open', Close: 'close', Outline: 'outline', 'Fill Holes': 'fillHoles', Skeletonize: 'skeletonize' } } })]);
  add('binOutline', 'Outline', 'A');
  add('binSkeletonize', 'Skeletonize', 'A');
  add('binDistanceMap', 'Distance Map', 'A');
  add('binUltimatePoints', 'Ultimate Points', 'A');
  add('binWatershed', 'Watershed', 'A');
  add('binVoronoi', 'Voronoi', 'A');
  add('mathAdd', 'Add...', 'A', [MATH('Add...#0', 'Add')]);
  add('mathSubtract', 'Subtract...', 'A', [MATH('Subtract...#0', 'Subtract')]);
  add('mathMultiply', 'Multiply...', 'A', [MATH('Multiply...#0', 'Multiply')]);
  add('mathDivide', 'Divide...', 'A', [MATH('Divide...#0', 'Divide')]);
  add('mathAnd', 'AND...', 'A', [BITS('AND...#0', 'AND')]);
  add('mathOr', 'OR...', 'A', [BITS('OR...#0', 'OR')]);
  add('mathXor', 'XOR...', 'A', [BITS('XOR...#0', 'XOR')]);
  add('mathMin', 'Min...', 'A', [MATH('Min...#0', 'Min')]);
  add('mathMax', 'Max...', 'A', [MATH('Max...#0', 'Max')]);
  add('mathGamma', 'Gamma...', 'A', [dlg('Gamma...#0', 'Gamma', { value: 'value', all: ALL }, { setup: true, decimals: { value: 2 } })]);
  add('mathSet', 'Set...', 'A', [MATH('Set...#0', 'Set')]);
  add('mathLog', 'Log', 'A');
  add('mathExp', 'Exp', 'A');
  add('mathSquare', 'Square', 'A');
  add('mathSqrt', 'Square Root', 'A');
  add('mathReciprocal', 'Reciprocal', 'A');
  add('mathNaNBackground', 'NaN Background', 'A', [dlg(null, 'NaN Background', {})]);
  add('mathAbs', 'Abs', 'A');
  // ImageMath.getMacro (ImageMath.java:409-412): options written "v=…" without "code=" are taken as the code
  add('mathMacro', 'Macro...', 'A', [dlg('Macro...#0', 'Expression Evaluator', { code: 'code', all: ALL },
    { setup: true, rewrite: (o) => (o.startsWith('v=') ? 'code=' + o : o) })]);
  add('fftForward', 'FFT', 'A');
  add('fftInverse', 'Inverse FFT', 'A');
  add('fftOptions', 'FFT Options...', 'A', [dlg('FFT Options...#0', 'FFT Options', { fftWindow: 'fft', rawPs: 'raw', complex: 'complex', doTransform: 'do' },
    { ignored: ['fast', 'reuse'] })]);
  add('fftBandpass', 'Bandpass Filter...', 'A', [dlg('Bandpass Filter...#0', 'FFT Bandpass Filter',
    { large: 'filter_large', small: 'filter_small', stripes: 'suppress', tolerance: 'tolerance', autoscale: 'autoscale', saturate: 'saturate', displayFilter: 'display', all: 'process' },
    { items: { stripes: lowerOf(['None', 'Horizontal', 'Vertical']) } })],
  { notes: 'all = FFTFilter\'s "Process entire stack" (key process).' });
  add('fftSwapQuadrants', 'Swap Quadrants', 'A');
  add('filterConvolve', 'Convolve...', 'A', [dlg('Convolve...#0', 'Convolver...', { kernel: 'text1', normalize: 'normalize', all: ALL }, { setup: true })]);
  // GaussianBlur.java:81-102 / UnsharpMask.java:64-79: an old macro's radius= (gaussian=) is 2.5 sigma
  add('filterGaussian', 'Gaussian Blur...', 'A', [dlg('Gaussian Blur...#0', 'Gaussian Blur...', { sigma: 'sigma', scaled: 'scaled', all: ALL }, { setup: true,
    rewrite: (o) => (o.indexOf('radius=') >= 0 ? replaceAllWord(o, 'radius=', 'sigma=') : o),
    post: (v, original) => { if (original.indexOf('radius=') >= 0 && typeof v.sigma === 'number') v.sigma /= 2.5; return v; } })]);
  add('filterMedian', 'Median...', 'A', [RADIUS('Median...#0', 'Median...')]);
  add('filterMean', 'Mean...', 'A', [RADIUS('Mean...#0', 'Mean...')]);
  add('filterMinimum', 'Minimum...', 'A', [RADIUS('Minimum...#0', 'Minimum...')]);
  add('filterMaximum', 'Maximum...', 'A', [RADIUS('Maximum...#0', 'Maximum...')]);
  add('filterUnsharp', 'Unsharp Mask...', 'A', [dlg('Unsharp Mask...#0', 'Unsharp Mask...', { sigma: 'radius', weight: 'mask', all: ALL }, { setup: true,
    rewrite: (o) => (o.indexOf('gaussian=') >= 0 ? replaceAllWord(o, 'gaussian=', 'radius=') : o),
    post: (v, original) => { if (original.indexOf('gaussian=') >= 0 && typeof v.sigma === 'number') v.sigma /= 2.5; return v; } })]);
  add('filterVariance', 'Variance...', 'A', [RADIUS('Variance...#0', 'Variance...')]);
  add('filterTopHat', 'Top Hat...', 'A', [dlg('Top Hat...#0', 'Top Hat...', { radius: 'radius', light: 'light', dontSubtract: "don't", all: ALL }, { setup: true })]);
  add('pluginsFrangi', 'Frangi Vesselness', 'B', [dlg('Frangi Vesselness#0', 'Frangi Vesselness', { doGauss: 'doGauss', spacing: 'spacingString', scales: 'scaleString' })],
    { notes: 'SciJava command: the keys are its @Parameter names.' });

  // ── Analyze
  add('analyzeMeasure', 'Measure', 'A');
  add('analyzeParticles', 'Analyze Particles...', 'A', [dlg('Analyze Particles...#0', 'Analyze Particles',
    { size: 'size', pixelUnits: 'pixel', circularity: 'circularity', show: 'show', display: 'display', exclude: 'exclude', clear: 'clear', holes: 'include', summarize: 'summarize',
      overlay: 'overlay', manager: 'add', composite: 'composite', record: 'record' },
    { rewrite: particleOptions,
      // ParticleAnalyzer.showDialog: in macro mode the size, circularity and show choice start from their defaults, not the last values; an
      // old macro's minimum= / maximum= are pixels (unitSquared = 1)
      macroDefaults: { size: '0-Infinity', circularity: '0.00-1.00', show: 'nothing' },
      post: (v, original) => { if (particleOldMacro(original) && v.pixelUnits !== undefined) v.pixelUnits = true; return v; },
      items: { show: { Nothing: 'nothing', Overlay: 'overlay', 'Overlay Masks': 'overlayMasks', Outlines: 'outlines', 'Bare Outlines': 'bareOutlines', Ellipses: 'ellipses',
      Masks: 'masks', 'Count Masks': 'countMasks' } },
    // ParticleAnalyzer.java:366-405: size, circularity and show are read with smart recording while they hold their defaults
    smartFields: { size: (o) => o === '0-Infinity', circularity: (o) => o === '0.00-1.00', show: (o) => o === 'nothing' } })]);
  add('analyzeSummarize', 'Summarize', 'A');
  add('analyzeDistribution', 'Distribution...', 'A', [dlg('Distribution...#0', 'Distribution', { parameter: 'parameter', auto: 'automatic', bins: 'or', range: 'and' },
    { items: { parameter: same(['Area', 'Mean', 'Min', 'Max']) } })]);
  add('analyzeClearResults', 'Clear Results', 'A', [], { noopWhenDisabled: 'always', notes: 'ResultsTable.reset on an empty table: nothing to clear, no image needed.' });
  add('analyzeSetMeasurements', 'Set Measurements...', 'A', [dlg('Set Measurements...#0', 'Set Measurements',
    { area: 'area', mean: 'mean', stdDev: 'standard', mode: 'modal', minMax: 'min', centroid: 'centroid', center: 'center', perimeter: 'perimeter', rect: 'bounding',
      ellipse: 'fit', shape: 'shape', feret: "feret's", intDen: 'integrated', median: 'median', skewness: 'skewness', kurtosis: 'kurtosis', areaFraction: 'area_fraction',
      stackPos: 'stack', limit: 'limit', labels: 'display', invertY: 'invert', scientific: 'scientific', addToOverlay: 'add', nanEmpty: 'nan',
      redirectOn: null, redirectDoc: 'redirect', redirectChannel: null, decimals: 'decimal' },
    // Analyzer.java:166-170: both legacy words are rewritten from the ORIGINAL options, so "slice " wins when both are present
    { rewrite: (o) => (o.indexOf('slice ') !== -1 ? replaceAllWord(o, 'slice ', 'stack ') : (o.indexOf('circularity ') !== -1 ? replaceAllWord(o, 'circularity ', 'shape ') : o)),
      titles: ['redirectDoc'], items: { redirectDoc: { None: null } },
      // ImageJ's one "Redirect to:" choice is the Studio's switch + image: redirect=None turns redirection off, an image title turns it on
      derive: { redirectOn: (options) => { const v = getValue(options, 'redirect', null); return v === null ? undefined : v !== 'None'; } },
      recordText: { redirectDoc: (values, text) => (values.redirectOn ? text : 'None') } })]);
  add('analyzeHistogram', 'Histogram', 'A', [dlg(null, 'Histogram', { bins: 'bins', useRange: 'use', xMin: 'x_min', xMax: 'x_max', yMax: 'y_max' })]);
  add('analyzePlotProfile', 'Plot Profile', 'A');
  // ScaleDialog: the aspect ratio is read with smart recording when it is 1
  add('analyzeSetScale', 'Set Scale...', 'A', [dlg('Set Scale...#0', 'Set Scale', { measured: 'distance', known: 'known', aspect: 'pixel', unit: 'unit', remove: null, global: 'global', scale: null },
    { smartFields: { aspect: (o) => Number(o) === 1 } })],
    { notes: 'remove: ImageJ removes the scale with distance=0 or known=0 (its "Click to Remove Scale" button has no key).' });
  add('analyzeColocalization', 'Colocalization...', 'D', [dlg(null, null,
    { doc1: 'image', ch1: 'channel', doc2: 'image_0', ch2: 'channel_0', mode: 'thresholds', t1: 'threshold,', t2: 'threshold,_0', excludeZero: 'exclude', denominator: 'tm1' },
    { items: { mode: { 'None (above zero)': 'none', Manual: 'manual', 'Costes automatic': 'costes' },
      denominator: { 'Sum over all selection pixels (Manders 1993, Costes 2004)': 'all', "Sum over pixels above the channel's own threshold (Coloc 2)": 'above' } } })],
  { notes: 'Studio only: the keys are Macro.trimKey of its English labels.' });
  add('analyzeDirectionality', 'Directionality', 'B', [dlg('Directionality#0', 'Directionality analysis v2.3.0',
    { method: 'method', nbins: 'nbins', start: 'histogram_start', end: 'histogram_end', orientationMap: 'build', colorWheel: 'display_color_wheel', table: 'display_table', all: ALL },
    { items: { method: { 'Fourier components': 'fourier', 'Local gradient orientation': 'gradient' } } })]);
  add('toolsRoiManager', 'ROI Manager...', 'A');
  add('toolsSyncWindows', 'Synchronize Windows', 'A');
  file('toolsSaveXY', 'Save XY Coordinates...', fspec('saveXYCoordinates', 'save', 'Save Coordinates as Text...', {
    gdTitle: 'Save XY Coordinates',
    extra: { background: { key: 'background', type: 'number' }, invert: { key: 'invert', type: 'check' }, suppress: { key: 'suppress', type: 'check' },
      process: { key: 'process', type: 'check' } }
  }), { notes: 'An area selection skips the dialog and saves .csv coordinates unless the options carry "background=" (legacy macro rule of '
    + 'XYCoordinates.run); background is absent on an RGB image and process on a single image.' });
  add('toolsScaleBar', 'Scale Bar...', 'A', [dlg('Scale Bar...#0', 'Scale Bar',
    { width: 'width', height: 'height', thickness: 'thickness', fontSize: 'font', color: 'color', background: 'background', location: 'location', horizontal: 'horizontal',
      vertical: 'vertical', bold: 'bold', hideText: 'hide', serif: 'serif', overlay: 'overlay' },
    { items: { color: same(['White', 'Black', 'Light Gray', 'Gray', 'Dark Gray', 'Red', 'Green', 'Blue', 'Yellow']),
      background: same(['None', 'Black', 'White', 'Dark Gray', 'Gray', 'Light Gray', 'Yellow', 'Blue', 'Green', 'Red']),
      location: same(['Upper Right', 'Lower Right', 'Lower Left', 'Upper Left', 'At Selection']) } })]);
  add('toolsGrid', 'Grid...', 'A', [dlg('Grid...#0', 'Grid...', { type: 'grid', area: 'area', color: 'color', bold: 'bold', centered: 'center', randomOffset: 'random' },
    { items: { type: same(['Lines', 'Horizontal Lines', 'Crosses', 'Points', 'Circles', 'None']), color: same(['Red', 'Green', 'Blue', 'Magenta', 'Cyan', 'Yellow', 'Orange', 'Black', 'White']) } })]);
  add('toolsFractalBoxCount', 'Fractal Box Count...', 'A', [dlg('Fractal Box Count...#0', 'Fractal Box Counter', { sizes: 'box', blackBackground: 'black' })]);
  add('toolsCurveFitting', 'Curve Fitting...', 'A');
  add('skelAnalyze', 'Analyze Skeleton (2D/3D)', 'B', [dlg('Analyze Skeleton (2D/3D)#0', 'Analyze Skeleton',
    { prune: 'prune', pruneEnds: 'prune_0', excludeRoi: 'exclude', shortestPath: 'calculate', detailed: 'show', labeled: 'display' },
    { items: { prune: { none: 'none', 'shortest branch': 'shortest', 'lowest intensity voxel': 'lowestVoxel', 'lowest intensity branch': 'lowestBranch' } } })]);
  add('ltComplete', 'Local Thickness (complete process)', 'B', [dlg('Local Thickness (complete process)#0', 'EDT...', { threshold: 'threshold', inverse: 'inverse' })]);
  add('colocColoc2', 'Coloc 2', 'B', [dlg('Coloc 2#0', 'Coloc 2',
    { doc1: 'channel_1', ch1: null, doc2: 'channel_2', ch2: null, roi: 'roi_or_mask', regression: 'threshold_regression', liHistCh1: 'li_histogram_channel_1',
      liHistCh2: 'li_histogram_channel_2', liIcq: 'li_icq', spearman: "spearman's_rank_correlation", manders: "manders'_correlation", kendall: "kendall's_tau_rank_correlation",
      hist2d: '2d_intensity_histogram', costesTest: "costes'_significance_test", psf: 'psf', randomisations: 'costes_randomisations' },
    { titles: ['roi'], items: { roi: { '<None>': 'none', 'ROI(s) in channel 1': 'roi1', 'ROI(s) in channel 2': 'roi2', 'ROI Manager': 'manager' },
      regression: { Costes: 'costes', Bisection: 'bisection' } } })],
  { notes: 'Coloc 2 picks an image per channel_1 / channel_2: the Studio channel of each image keeps its default.' });
  add('pluginsTubeness', 'Tubeness', 'B', [dlg('Tubeness#0', '"Tubeness" Filter (version 1.2)', { sigma: 'sigma', useCalibration: 'use' })]);
  add('pluginsCellCounter', 'Cell Counter', 'B', [], { notes: 'Opens the Cell Counter window; its clicks are not macro-drivable.' });

  // ── Image › Overlay
  add('overlayAddSelection', 'Add Selection...', 'A');
  add('overlayHide', 'Hide Overlay', 'A');
  add('overlayShow', 'Show Overlay', 'A');
  add('overlayFromManager', 'From ROI Manager', 'A');
  add('overlayToManager', 'To ROI Manager', 'A');
  add('overlayRemove', 'Remove Overlay', 'A');
  add('overlayToggle', 'Toggle Overlay', 'A');

  // ── Plugins, Window, Help
  add('utilFindCommands', 'Find Commands...', 'A');
  // MacroInstaller (Plugins › Macros › Install…): OpenDialog("Install Macros", path); from a macro the set's AutoRun never runs
  file('macInstall', 'Install...', fspec('install', 'open', 'Install Macros'));
  file('macRun', 'Run...', fspec('runMacro', 'open', 'Run Macro or Script...'));
  add('macEdit', 'Edit...', 'D');
  // Studio-only rows of the macro page (PE): the Run… code box and the Macro Tools window of the installed set
  add('macRunCode', 'Run code...', 'D', [dlg(null, null, { code: null })]);
  add('macTools', 'Macro Tools', 'D');
  refused('macStartup', 'Startup Macros...', 'err.macReasonStartup');
  refused('macRecord', 'Record...', 'err.macReasonRecorder');
  refused('macRemoveInstalled', 'Remove Installed Macros', 'err.macReasonInstalled');
  refused('optStartup', 'Startup...', 'err.macReasonStartup');
  // BatchProcessor ("Macro... " with ImageJ's trailing space): the GenericDialog part is read from the options; the Input / Output folders
  // are panels of the dialog, not fields, so a macro gets the stored ones (BatchProcessor.addPanels)
  file('batchMacro', 'Macro... ', fspec('batchMacro', 'none', 'Batch Process', { gdTitle: 'Batch Process', extra: {
    format: { key: 'output_format', type: 'choice', items: BATCH_FORMATS },
    add: { key: 'add', type: 'choice', items: BATCH_SNIPPETS },
    filter: { key: 'file', type: 'string', dflt: '' },
    code: { key: 'text1', type: 'text' }
  } }));
  add('windowLog', 'Log', 'D', [], { notes: 'Process > Math > Log owns the ImageJ name "Log": run("Log") is mathLog (A–C win over D).' });
  add('windowShowAll', 'Show All', 'A');
  add('windowPutBehind', 'Put Behind [tab]', 'A');
  add('windowCascade', 'Cascade', 'A');
  add('windowTile', 'Tile', 'A');
  add('windowResults', 'Results', 'D', [], { notes: 'ImageJ macros use selectWindow("Results").' });
  add('windowRoiManager', 'ROI Manager...', 'C', [], { alias: 'toolsRoiManager' });
  add('windowNext', 'Next Image', 'D');
  add('windowPrevious', 'Previous Image', 'D');
  add('helpAbout', 'About Advanced view...', 'D');
  add('helpShortcuts', 'Keyboard shortcuts...', 'D');

  // Second ImageJ names of a Studio command (IJ_Props.txt 1.54p: two menu entries, one plug-in): resolved to the command, with its dialogs
  //   new02 "Hyperstack..." = hyperstacks01 "New Hyperstack..." (HyperStackMaker); transform03 "Flip Z" = stacks › tools "Reverse" (StackReverser)
  const ALIASES = { 'Hyperstack...': 'hyperNew', 'Flip Z': 'stackReverse' };
  

  // ── Rows of the finish phase (DOCS/studio-advanced/macros/FINISH.md, fixed command ids). A row may carry `pending: '<package>'` while its
  // command is not registered: run() then answers that the command is not in the Studio yet (never "Unrecognized command").
  // Edit › Options and Image › Zoom (PE, ij-app.js)
  add('optLineWidth', 'Line Width...', 'A', [dlg('Line Width...#0', 'Default Line Width', { line: 'line' })]);
  add('optFreshStart', 'Fresh Start', 'A', [], { noopWhenDisabled: 'always' });
  // ij.plugin.Memory: "Maximum memory:", "Parallel threads:", "Keep multiple undo buffers", "Run GC on status bar click"
  add('optMemory', 'Memory & Threads...', 'A', [dlg(null, 'Memory (ImageJ)', { maximum: 'maximum', parallel: 'parallel', keep: 'keep', run: 'run' })], { noopWhenDisabled: 'always',
    notes: 'ij.plugin.Memory: the heap and the thread count are the browser\'s; accepted and ignored.' });
  // SimpleCommands("reset") (Plugins › Utilities › Reset…): "Reset:" Locks / Clipboard / Undo; Edit › Options › Reset… (with the trailing space,
  // the preferences at the next start) is refused below
  add('optReset', 'Reset...', 'A', [dlg(null, null, { reset: 'reset' }, { items: { reset: same(['Locks', 'Clipboard', 'Undo']) } })], { noopWhenDisabled: 'always' });
  // Fiji's Plugins › Utilities › Collect Garbage (not in the jar nor in the Fiji capture of fiji-macro-keys.json): a Studio-named row
  add('optCollectGarbage', 'Collect Garbage', 'D', [], { noopWhenDisabled: 'always', notes: 'Fiji: System.gc(); the browser collects by itself.' });
  add('viewZoomOriginal', 'Original Scale', 'A');
  add('viewZoomSet', 'Set... ', 'A', [dlg('Set... #0', 'Set Zoom', { zoom: 'zoom', x: 'x', y: 'y', width: 'width', height: 'height' })]);
  add('viewMaximize', 'Maximize', 'A', [], { noopWhenDisabled: 'always' });
  add('fileTextWindow', 'Text Window', 'A');
  // NewPlugin("text+dialog") 1.54p: "Name:", "Width:", "Height:", "Menu Bar", "Monospaced Font"
  add('fileTextWindowDialog', 'Text Window...', 'A', [dlg(null, null, { name: 'name', width: 'width', height: 'height', menu: 'menu', monospaced: 'monospaced' })]);
  // Image › Overlay (PB, ij-cmds-ov.js)
  add('ovFlatten', 'Flatten', 'A', []);
  add('ovLabels', 'Labels...', 'A', [dlg('Labels...#0', null, { color: 'color', fontSize: 'font', show: 'show', names: 'use', background: 'draw', bold: 'bold' },
    { items: { color: same(['red', 'green', 'blue', 'magenta', 'cyan', 'yellow', 'orange', 'black', 'white', 'gray', 'lightgray', 'darkgray', 'pink']),
      fontSize: same(['7', '8', '9', '10', '12', '14', '18', '24', '28', '36', '48', '72']) } })]);
  add('ovListElements', 'List Elements', 'A', []);
  add('ovMeasure', 'Measure Overlay', 'A', []);
  add('ovOptions', 'Overlay Options...', 'A', [dlg('Overlay Options...#0', null, { stroke: 'stroke', width: 'width', fill: 'fill', setPositions: 'set' })]);
  // PC's own commands (ij-cmds-edit.js, ij-cmds-sel.js, ij-cmds-geom.js)
  add('editImageToResults', 'Image to Results', 'A');
  add('editResultsToImage', 'Results to Image', 'A', [], { noopWhenDisabled: 'always' });
  add('adjustCoordinates', 'Coordinates...', 'A', [dlg('Coordinates...#0', 'Selection Coordinates',
    { x: 'x', y: 'y', z: 'z', left: 'left', right: 'right', top: 'top', bottom: 'bottom', front: 'front', back: 'back', xUnit: 'x_unit', yUnit: 'y_unit', zUnit: 'z_unit' },
    { decimals: { x: 'text', y: 'text', z: 'text', left: 'text', right: 'text', top: 'text', bottom: 'text', front: 'text', back: 'text' },
      // GenericDialog records what its DialogListener reads at OK (Coordinates.dialogItemChanged: the numbers), then turns the Recorder off:
      // the unit fields read afterwards are never recorded
      // (point mode: X, Y and Z of a stack; else Left … Bottom, Front and Back of a stack; the units are recorded as Stack.set?Unit lines)
      recordOrder: ['x', 'y', 'z', 'left', 'right', 'top', 'bottom', 'front', 'back'] })]);
  add('anaCalibrate', 'Calibrate...', 'A', [dlg('Calibrate...#0', 'Calibrate...',
    { fn: 'function', unit: 'unit', text1: 'text1', text2: 'text2', global: 'global', show: 'show' },
    // Calibrator.functions 1.54p, in the dialog's order
    { items: { fn: same(['None', 'Straight Line', '2nd Degree Polynomial', '3rd Degree Polynomial', '4th Degree Polynomial', 'Exponential', 'Power', 'Log', 'Rodbard',
      'Gamma Variate', 'y = a+b*ln(x-c)', 'Rodbard (NIH Image)', 'Exponential with Offset', 'Gaussian', 'Exponential Recovery', 'Pixel Inverter', 'Uncalibrated OD']) } })]);
  add('optFonts', 'Fonts...', 'A', [dlg('Fonts...#0', 'Fonts', { font: 'font', style: 'style', just: 'just', color: 'color', bkgd: 'bkgd', size: 'size', angle: 'angle', antialiased: 'antialiased' },
    { items: { font: same(['SansSerif', 'Serif', 'Monospaced']), style: same(['Plain', 'Bold', 'Italic', 'Bold+Italic']), just: same(['Left', 'Center', 'Right']),
      color: COLOR_ITEMS, bkgd: Object.assign({ None: 'None' }, COLOR_ITEMS) },
    // ij.plugin.frame.Fonts is a window, not a GenericDialog: the Recorder writes //run("Fonts...") with no options
    recordOrder: [] })]);
  add('optPointTool', 'Point Tool...', 'A', [dlg('Point Tool...#0', 'Point Tool', { type: 'type', color: 'color', size: 'size', label: 'label', show: 'show', counter: 'counter' },
    { items: { type: { Hybrid: 'Hybrid', Cross: 'Crosshair', Dot: 'Dot', Circle: 'Circle' }, size: same(['Tiny', 'Small', 'Medium', 'Large', 'Extra Large', 'XXL', 'XXXL']),
      color: COLOR_ITEMS } })]);
  add('optWandTool', 'Wand Tool...', 'A', [dlg(null, 'Wand Tool', { mode: 'mode', tolerance: 'tolerance', smooth: 'smooth' },
    { items: { mode: same(['Legacy', '4-connected', '8-connected']) } })]);
  add('optArrowTool', 'Arrow Tool...', 'A', [dlg('Arrow Tool...#0', 'Arrow Tool', { width: 'width', size: 'size', color: 'color', style: 'style', outline: 'outline', double: 'double', keep: 'keep' },
    { items: { style: same(['Filled', 'Notched', 'Open', 'Headless', 'Bar']), color: COLOR_ITEMS } })]);
  add('optRoiDefaults', 'Roi Defaults...', 'A', [dlg('Roi Defaults...#0', 'ROI Defaults', { color: 'color', stroke: 'stroke', group: 'group', name: 'name' },
    { items: { color: same(['white', 'black', 'red', 'green', 'blue', 'cyan', 'magenta', 'yellow', 'orange', 'pink', 'gray', 'lightgray', 'darkgray']) },
    // RoiDefaultsDialog reads the Name text field itself (never getNextString): not recorded
    recordOrder: ['color', 'stroke', 'group'] })]);
  add('optRoundedRectTool', 'Rounded Rect Tool...', 'A', [dlg('Rounded Rect Tool...#0', 'Rounded Rectangle Tool', { stroke: 'stroke', corner: 'corner', color: 'color', fill: 'fill' })]);

  // ── Package PF (ImageJ 1.54p / Fiji 2.18.0 commands built after the finish phase)
  // ── PF 3d (3D filters, 3D Project)
  add('filtGauss3d', 'Gaussian Blur 3D...', 'A', [dlg('Gaussian Blur 3D...#0', '3D Gaussian Blur', { x: 'x', y: 'y', z: 'z' })]);
  add('filtMedian3d', 'Median 3D...', 'A', [dlg('Median 3D...#0', '3D Median', { x: 'x', y: 'y', z: 'z' })]);
  add('filtMean3d', 'Mean 3D...', 'A', [dlg('Mean 3D...#0', '3D Mean', { x: 'x', y: 'y', z: 'z' })]);
  add('filtMin3d', 'Minimum 3D...', 'A', [dlg('Minimum 3D...#0', '3D Minimum', { x: 'x', y: 'y', z: 'z' })]);
  add('filtMax3d', 'Maximum 3D...', 'A', [dlg('Maximum 3D...#0', '3D Maximum', { x: 'x', y: 'y', z: 'z' })]);
  add('filtVar3d', 'Variance 3D...', 'A', [dlg('Variance 3D...#0', '3D Variance', { x: 'x', y: 'y', z: 'z' })]);
  // Projector.showDialog: "all" only on a hyperstack with frames; the surface / interior fields hold 100 - depthCue
  add('stackProject3d', '3D Project...', 'A', [dlg('3D Project...#0', '3D Projection', {
    projection: 'projection', axis: 'axis', slice: 'slice', initial: 'initial', total: 'total', rotation: 'rotation', lower: 'lower', upper: 'upper',
    opacity: 'opacity', surface: 'surface', interior: 'interior', interpolate: 'interpolate', all: 'all' },
  { items: { projection: { 'Nearest Point': 'nearest', 'Brightest Point': 'brightest', 'Mean Value': 'mean' }, axis: { 'X-Axis': 'x', 'Y-Axis': 'y', 'Z-Axis': 'z' } } })]);
  // ── PF ortho (Orthogonal Views)
  add('stackOrthoViews', 'Orthogonal Views', 'A');
  // ── PF fft (FFT extras, Show Circular Masks)
  add('fftRedisplay', 'Redisplay Power Spectrum', 'A');
  add('fftCustom', 'Custom Filter...', 'A', [dlg('Custom Filter...#0', 'FFT Filter', { filter: 'filter', processStack: 'process' }, { titles: ['filter'] })]);
  add('fftMath', 'FD Math...', 'A', [dlg('FD Math...#0', 'FFT Math', { image1: 'image1', operation: 'operation', image2: 'image2', title: 'result', inverse: 'do' },
    { titles: ['image1', 'image2'], items: { operation: { Correlate: 'correlate', Convolve: 'convolve', Deconvolve: 'deconvolve' } } })]);
  add('fftCircle', 'Make Circular Selection...', 'A', [dlg('Make Circular Selection...#0', 'Circular ROI', { radius: 'radius' })]);
  add('fftCircMasks', 'Show Circular Masks...', 'A');
  // ── PF shade (Shadows, Fiji LUTs, Display LUTs, Calibration Bar, Analyze › Label)
  // Process › Shadows: Shadows.setup returns IJ.setupDialog(imp, DOES_ALL+SUPPORTS_MASKING): the stack question only, no dialog of its own
  for (const [id, n] of [['shadowN', 'North'], ['shadowNE', 'Northeast'], ['shadowE', 'East'], ['shadowSE', 'Southeast'], ['shadowS', 'South'],
    ['shadowSW', 'Southwest'], ['shadowW', 'West'], ['shadowNW', 'Northwest'], ['shadowDemo', 'Shadows Demo']]) add(id, n, 'A');
  // the 34 file LUTs of Fiji 2.18 beyond 16 colors and HiLo (luts/<name with spaces for underscores>.lut); also the source of LUT_FILES below
  const FIJI_LUTS = ['5 ramps', '6 shades', 'Cyan Hot', 'Green Fire Blue', 'ICA', 'ICA2', 'ICA3', 'Magenta Hot', 'Orange Hot', 'Rainbow RGB', 'Red Hot', 'Thermal',
    'Yellow Hot', 'blue orange icb', 'brgbcmyw', 'cool', 'edges', 'gem', 'glasbey', 'glasbey inverted', 'glasbey on dark', 'glow', 'mpl-inferno', 'mpl-magma',
    'mpl-plasma', 'mpl-viridis', 'phase', 'physics', 'royal', 'sepia', 'smart', 'thal', 'thallium', 'unionjack'];
  for (const n of FIJI_LUTS) add('lutFiji_' + n.replace(/[^A-Za-z0-9]+/g, '_'), n, 'C', [], { notes: 'Fiji LUT luts/' + n.split(' ').join('_') + '.lut' });
  add('lutDisplay', 'Display LUTs', 'A');
  // Analyze > Tools > Calibration Bar: the dialog of CalibrationBar.showDialog (a macro runs with its own defaults, the options string answers it)
  add('anaCalibrationBar', 'Calibration Bar...', 'A', [dlg('Calibration Bar...#0', 'Calibration Bar', { location: 'location', fill: 'fill', textColor: 'label', numLabels: 'number',
    decimalPlaces: 'decimal', fontSize: 'font', zoom: 'zoom', bold: 'bold', overlay: 'overlay', showUnit: 'show' },
    { items: { location: same(['Upper Right', 'Lower Right', 'Lower Left', 'Upper Left', 'At Selection', 'Separate Image']),
      fill: same(['White', 'Light Gray', 'Dark Gray', 'Black', 'Red', 'Green', 'Blue', 'Yellow', 'None']), textColor: same(['White', 'Light Gray', 'Dark Gray', 'Black', 'Red', 'Green', 'Blue', 'Yellow', 'None']) } })]);
  // Analyze > Label (Filler("label")): no dialog; macro mode only
  add('anaLabel', 'Label', 'A');
  // ── PF adjust (Window/Level, Color Balance, Color Threshold, Edit LUT)
  // tool windows: the command opens the window and returns (ContrastAdjuster / ColorThresholder have no dialog); Edit LUT's GenericDialog holds a
  // palette and four buttons, no field: a macro run opens the editor window and goes on (ImageJ would wait for its OK)
  add('enhWindowLevel', 'Window/Level...', 'A');
  add('enhColorBalance', 'Color Balance...', 'A');
  add('enhColorThreshold', 'Color Threshold...', 'A');
  add('lutEdit', 'Edit LUT...', 'A');
  // ── PF gel (Gel analyzer, Analyze Line Graph, Surface Plot, Plot XY Profile, Magic Montage Tools)
  // GelAnalyzer: the lane commands have no dialog of their own (Select First Lane asks once whether the lanes are horizontal, a macro answers Yes)
  add('gelFirstLane', 'Select First Lane', 'A');
  add('gelNextLane', 'Select Next Lane', 'A');
  add('gelPlotLanes', 'Plot Lanes', 'A');
  add('gelReplotLanes', 'Re-plot Lanes', 'A');
  add('gelLabelPeaks', 'Label Peaks', 'A');
  add('gelReset', 'Reset', 'A');
  add('gelOptions', 'Gel Analyzer Options...', 'A', [dlg('Gel Analyzer Options...#0', 'Gel Analyzer', { vertical: 'vertical', horizontal: 'horizontal', uncalibrated: 'uncalibrated', label: 'label', invert: 'invert' })]);
  add('anaLineGraph', 'Analyze Line Graph', 'A');
  // SurfacePlotter.showDialog; the stack question is IJ.setupDialog(img, 0), asked by the command (a macro answers with the word `stack`)
  add('anaSurfacePlot', 'Surface Plot...', 'A', [dlg('Surface Plot...#0', 'Surface Plotter', { polygon: 'polygon', wireframe: 'draw_wireframe', shade: 'shade', axis: 'draw_axis', source: 'source', fill: 'fill', one: 'one', smooth: 'smooth' })]);
  add('anaPlotXY', 'Plot XY Profile', 'A');
  add('magicMontage', 'Magic Montage Tools', 'A');
  // ── PF fiji (Fiji tools)
  add('fijiSkeletonize', 'Skeletonize (2D/3D)', 'B');
  // the script's dialog as Fiji 2.18.0 shows it (PfDlgFiji): its LUT choice is getList("LUTs")
  add('fijiTemporalColor', 'Temporal-Color Code', 'B', [dlg('Temporal-Color Code#0', 'Color Code Settings', { lut: 'lut', start: 'start', end: 'end', scaleBar: 'create', batch: 'batch' },
    { items: { lut: same(['Fire', 'Grays', 'Ice', 'Spectrum', '3-3-2 RGB', 'Red', 'Green', 'Blue', 'Cyan', 'Magenta', 'Yellow', 'Red/Green', '16 colors', '5 ramps', '6 shades', 'blue orange icb', 'brgbcmyw',
      'cool', 'Cyan Hot', 'edges', 'gem', 'glasbey', 'glasbey inverted', 'glasbey on dark', 'glow', 'Green Fire Blue', 'HiLo', 'ICA', 'ICA2', 'ICA3', 'Magenta Hot', 'mpl-inferno', 'mpl-magma', 'mpl-plasma',
      'mpl-viridis', 'Orange Hot', 'phase', 'physics', 'Rainbow RGB', 'Red Hot', 'royal', 'sepia', 'smart', 'thal', 'thallium', 'Thermal', 'unionjack', 'Yellow Hot']) } })]);
  add('fijiBleach', 'Bleach Correction', 'B', [dlg('Bleach Correction#0', 'Bleach Correction', { method: 'correction' },
    { items: { method: { 'Simple Ratio': 'simple', 'Exponential Fit': 'exponential', 'Histogram Matching': 'histogram' } } }),
    dlg('Bleach Correction#1', 'Bleach Correction', { background: 'background' })]);
  add('fiji3dObjects', '3D Objects Counter', 'B', [dlg('3D Objects Counter#0', '3D Object Counter v2.0', { threshold: 'threshold', slice: 'slice', min: 'min.', max: 'max.', exclude: 'exclude_objects_on_edges',
    objects: 'objects', surfaces: 'surfaces', centroids: 'centroids', com: 'centres_of_masses', stats: 'statistics', summary: 'summary' })]);
  add('fiji3dOptions', '3D OC Options', 'B', [dlg('3D OC Options#0', '3D-OC Set Measurements', { volume: 'volume', surface: 'surface', nbObj: 'nb_of_obj._voxels', nbSurf: 'nb_of_surf._voxels',
    intDen: 'integrated_density', mean: 'mean_gray_value', sd: 'std_dev_gray_value', median: 'median_gray_value', min: 'minimum_gray_value', max: 'maximum_gray_value', centroid: 'centroid',
    meanDist: 'mean_distance_to_surface', sdDist: 'std_dev_distance_to_surface', medianDist: 'median_distance_to_surface', com: 'centre_of_mass', bbox: 'bounding_box',
    closeOriginal: 'close_original_images_while_processing_(saves_memory)', showMasked: 'show_masked_image_(redirection_requiered)', dots: 'dots_size', font: 'font_size',
    numbers: 'show_numbers', white: 'white_numbers', store: 'store_results_within_a_table_named_after_the_image_(macro_friendly)', redirectOn: null, redirectDoc: 'redirect_to' },
    // ImageJ's one "Redirect to:" choice is the Studio's switch + image: redirect_to=none turns redirection off, an image title turns it on
    { titles: ['redirectDoc'], items: { redirectDoc: { none: null } },
      derive: { redirectOn: (options) => { const v = getValue(options, 'redirect_to', null); return v === null ? undefined : v !== 'none'; } },
      recordText: { redirectDoc: (values, text) => (values.redirectOn ? text : 'none') } })]);
  add('fijiAnisoDiff', 'Anisotropic Diffusion 2D', 'B', [dlg('Anisotropic Diffusion 2D#0', '2D Anisotropic Diffusion Tschumperle-Deriche v0.3',
    { number: 'number', smoothings: 'smoothings', keep: 'keep', a1: 'a1', a2: 'a2', dt: 'dt', edge: 'edge', showFilter: 'show_filter', showTime: 'show_time', labels: 'add' })]);

  // Second ImageJ names of a Studio command, continued: "Line Width... " (Image › Adjust, LineWidthAdjuster) sets the same line width
  const ALIASES_FINISH = { 'Line Width... ': 'optLineWidth' };

  // IJ.convert (ij/IJ.java 1.54p): renamed commands that old macros still use
  const IJ_CONVERT = {
    'New...': 'Image...', Threshold: 'Make Binary', 'Display...': 'Appearance...', 'Start Animation': 'Start Animation [\\]',
    'Convert Images to Stack': 'Images to Stack', 'Convert Stack to Images': 'Stack to Images', 'Convert Stack to RGB': 'Stack to RGB',
    'Convert to Composite': 'Make Composite', 'RGB Split': 'Split Channels', 'RGB Merge...': 'Merge Channels...', 'Channels...': 'Channels Tool...',
    'New... ': 'Table...', 'Arbitrarily...': 'Rotate... ', 'Measurements...': 'Results... ', 'List Commands...': 'Find Commands...',
    'Capture Screen ': 'Capture Screen', 'Add to Manager ': 'Add to Manager', In: 'In [+]', Out: 'Out [-]', 'Enhance Contrast': 'Enhance Contrast...',
    'XY Coodinates... ': 'XY Coordinates... ', 'Statistics...': 'Statistics', 'Channels Tool... ': 'Channels Tool...', 'Profile Plot Options...': 'Plots...',
    'AuPbSn 40 (56K)': 'AuPbSn 40', 'Bat Cochlea Volume (19K)': 'Bat Cochlea Volume', 'Bat Cochlea Renderings (449K)': 'Bat Cochlea Renderings',
    'Blobs (25K)': 'Blobs', 'Boats (356K)': 'Boats', 'Cardio (768K, RGB DICOM)': 'Cardio (RGB DICOM)', 'Cell Colony (31K)': 'Cell Colony', 'Clown (14K)': 'Clown',
    'Confocal Series (2.2MB)': 'Confocal Series', 'CT (420K, 16-bit DICOM)': 'CT (16-bit DICOM)', 'Dot Blot (7K)': 'Dot Blot', 'Embryos (42K)': 'Embryos',
    'Fluorescent Cells (400K)': 'Fluorescent Cells', 'Fly Brain (1MB)': 'Fly Brain', 'Gel (105K)': 'Gel', 'HeLa Cells (1.3M, 48-bit RGB)': 'HeLa Cells (48-bit RGB)',
    'Leaf (36K)': 'Leaf', 'Line Graph (21K)': 'Line Graph', 'Mitosis (26MB, 5D stack)': 'Mitosis (5D stack)', 'MRI Stack (528K)': 'MRI Stack',
    'M51 Galaxy (177K, 16-bits)': 'M51 Galaxy (16-bits)', 'Neuron (1.6M, 5 channels)': 'Neuron (5 channels)', 'Nile Bend (1.9M)': 'Nile Bend',
    'Organ of Corti (2.8M, 4D stack)': 'Organ of Corti (4D stack)', 'Particles (75K)': 'Particles', 'T1 Head (2.4M, 16-bits)': 'T1 Head (16-bits)',
    'T1 Head Renderings (736K)': 'T1 Head Renderings', 'TEM Filter (112K)': 'TEM Filter', 'Tree Rings (48K)': 'Tree Rings'
  };

  // ImageJ file commands with no Studio command (IJ_Props.txt 1.54p: Commands("save"), SimpleCommands("table"), TextWriter,
  // Writer("zip"), Writer("raw")); resolved after the entries, before IJ.convert's second lookup
  const FILE_NAMES = [
    { name: 'Save', file: fspec('save', 'save', 'Save as TIFF') },
    { name: 'Table... ', file: fspec('importTable', 'open', 'Open Table...') },
    { name: 'Text...', file: fspec('saveText', 'save', 'Save as Text') },
    { name: 'ZIP...', file: fspec('saveZip', 'save', 'Save as TIFF/ZIP') },
    { name: 'Raw Data...', file: fspec('saveRaw', 'save', 'Save as Raw') },
    // File › Import: TextFileReader (TextWindow's OpenDialog), XY_Reader (TextReader.open), Raw (OpenDialog + ImportDialog 1.54p)
    { name: 'Text File... ', file: fspec('importTextFile', 'open', 'Open Text File...') },
    { name: 'XY Coordinates... ', file: fspec('importXY', 'open', 'Open Text Image...') },
    // FolderOpener 1.54p: a GenericDialog whose directory field is dir= (an old macro's open= is rewritten to dir=); StackWriter likewise
    { name: 'Image Sequence...', file: fspec('openSequence', 'dir', 'Dir', { altKeys: ['open'] }) },
    { name: 'Image Sequence... ', file: fspec('saveSequence', 'dir', 'Dir', { altKeys: ['save'] }) },
    // FileSaver.getPath("GIF" | "BMP" | "PGM" | "FITS") titles "Save as <type>"; AVI_Writer: SaveDialog("Save as AVI...")
    { name: 'Gif...', file: fspec('saveGif', 'save', 'Save as Gif') },
    { name: 'AVI... ', file: fspec('saveAvi', 'save', 'Save as AVI...') },
    { name: 'BMP...', file: fspec('saveBmp', 'save', 'Save as BMP') },
    { name: 'PGM...', file: fspec('savePgm', 'save', 'Save as PGM') },
    { name: 'FITS...', file: fspec('saveFits', 'save', 'Save as FITS') },
    // Bio-Formats on a TIFF / OME-TIFF only (the worker refuses any other file with err.macBioFormats): open= is the importer's path key
    // ij-macro-io.js file operations with no Studio menu command (NextImageOpener, ListVirtualStack, FileInfoVirtualStack, AVI_Reader,
    // BatchConverter, BatchMeasure); Process › Batch › Virtual Stack… has no implementation yet: runFileOp answers "not in the Studio yet"
    { name: 'Open Next', file: fspec('openNext', 'none', 'Open Next') },
    { name: 'Stack From List...', file: fspec('stackFromList', 'open', 'Open Image List') },
    { name: 'TIFF Virtual Stack...', file: fspec('tiffVirtual', 'open', 'Open TIFF') },
    { name: 'AVI...', file: fspec('importAvi', 'open', 'Select AVI File') },
    { name: 'Convert...', file: fspec('batchConvert', 'none', 'Batch Convert') },
    { name: 'Measure...', file: fspec('batchMeasure', 'dir', 'Choose a Folder') },
    { name: 'Virtual Stack...', file: fspec('batchVirtualStack', 'none', 'Batch Process') },
    { name: 'Bio-Formats Importer', file: fspec('bioFormats', 'open', 'Open') },
    { name: 'Bio-Formats Windowless Importer', file: fspec('bioFormats', 'open', 'Open') },
    { name: 'Raw...', file: fspec('importRaw', 'open', 'Open Raw...', {
      gdTitle: 'Import>Raw...',
      extra: {
        image: { key: 'image', type: 'choice', items: ['8-bit', '16-bit Signed', '16-bit Unsigned', '32-bit Signed', '32-bit Unsigned', '32-bit Real', '64-bit Real',
          '24-bit RGB', '24-bit RGB Planar', '24-bit BGR', '24-bit Integer', '32-bit ARGB', '32-bit ABGR', '1-bit Bitmap'] },
        width: { key: 'width', type: 'number' }, height: { key: 'height', type: 'number' }, offset: { key: 'offset', type: 'number' },
        number: { key: 'number', type: 'number' }, gap: { key: 'gap', type: 'number' }, white: { key: 'white', type: 'check' },
        littleEndian: { key: 'little-endian', type: 'check' }, openAll: { key: 'open', type: 'check' }, virtual: { key: 'use', type: 'check' }
      }
    }) }
  ];

  // IJ_Props.txt 1.54p open01…: File › Open Samples (downloaded from imagej.net)
  const SAMPLE_NAMES = ['AuPbSn 40', 'Bat Cochlea Volume', 'Bat Cochlea Renderings', 'Blobs', 'Boats', 'Cardio (RGB DICOM)', 'Cell Colony', 'Clown',
    'Confocal Series', 'CT (16-bit DICOM)', 'Dot Blot', 'Embryos', 'Fluorescent Cells', 'Fly Brain', 'Gel', 'HeLa Cells (48-bit RGB)', 'Image with Overlay',
    'Leaf', 'Line Graph', 'Mitosis (5D stack)', 'MRI Stack', 'M51 Galaxy (16-bits)', 'Neuron (5 channels)', 'Nile Bend', 'Organ of Corti (4D stack)',
    'Particles', 'T1 Head (16-bits)', 'T1 Head Renderings', 'TEM Filter', 'Tree Rings'];

  // Commands the Studio does not have yet (FINISH.md §8): ImageJ names refused with the reason, never "Unrecognized command"
  const NOT_YET = {
    // Image › Overlay › Add Image… and Edit › Selection › Image to Selection…: the Studio has no image overlay element yet
    ovAddImage: 'Add Image...', selImageToSelection: 'Image to Selection...'
  };
  const NOT_YET_BY_NAME = new Map(Object.keys(NOT_YET).map((id) => [NOT_YET[id], id]));
  // the file LUTs of Fiji 2.18 (luts/<stem>.lut) by file stem → their menu name (spaces for underscores): the registered ones and the not-yet ones
  const LUT_FILES = new Map();
  for (const n of ['16 colors', 'HiLo'].concat(FIJI_LUTS)) LUT_FILES.set(n.split(' ').join('_'), n);
  const LUT_FILES_CI = new Map();
  for (const [k, v] of LUT_FILES) if (!LUT_FILES_CI.has(k.toLowerCase())) LUT_FILES_CI.set(k.toLowerCase(), v);

  // params: '$name' stands for the command name the macro wrote; without params the refusal carries { name }
  const REFUSED_NAMES = [
    { prefix: 'Bio-Formats', key: 'err.macBioFormats' },
    { exact: 'URL...', key: 'err.macNetwork' },
    { suffix: ' Macro Extensions', key: 'err.macExtensions' },
    // File › Open Samples (URLOpener: imagej.net) and the Help menu's web pages
    ...SAMPLE_NAMES.map((n) => ({ exact: n, key: 'err.macNetwork' })),
    ...['Update ImageJ...', 'Release Notes...', 'Documentation...', 'Installation...', 'Mailing List...', 'Dev. Resources...', 'Plugins...', 'Macros...',
      'Macro Functions...', 'Examples', 'ImageJ Website...', 'ImageJ News...', 'Help on Menu Item'].map((n) => ({ exact: n, key: 'err.macNetwork' })),
    // windows a macro cannot drive (IJ_Props.txt 1.54p utilities, shortcuts, macros, color; File menu)
    ...['Control Panel...', 'Commands...', 'Search...', 'Monitor Events...', 'Monitor Memory...', 'Interactive Interpreter...', 'Color Picker...',
      'Add Shortcut... ', 'Add Shortcut by Name... ', 'Remove Shortcut...', 'List Shortcuts', 'List Commands', 'About This Submenu...', 'About ImageJ...',
      'Macro', 'Macro Tool', 'JavaScript', 'Plugin', 'Plugin Filter', 'Plugin Frame', 'Plugin Tool', 'Page Setup...', 'Print...']
      .map((n) => ({ exact: n, key: 'err.macRefused', params: { command: '$name', reasonKey: 'err.macReasonWindow' } })),
    // the computer, Java or ImageJ's own installation rather than an image
    ...['Capture Screen', 'Capture Delayed...', 'Capture Image', 'ImageJ Properties', 'Threads', 'Benchmark', 'Compiler...', 'Compile and Run...', 'Proxy Settings...',
      'DICOM...', 'Install... ', 'Refresh Menus', 'Quit', 'Image', 'Plugins', 'Macros', 'LUTs', 'Home', 'Temp', 'Reset... ']
      .map((n) => ({ exact: n, key: 'err.macRefused', params: { command: '$name', reasonKey: 'err.macReasonSystem' } }))
  ];

  // IJ.noImage() in a macro: Interpreter.abort("There are no images open")
  const NO_IMAGE_TEXT = 'There are no images open';

  // Name → id. A–C win over D on a shared name (Window › Log is Studio only; Process › Math › Log is ImageJ's "Log").
  const ACTIVE = new Map(), REFUSED = new Map();
  for (const pass of [['A', 'B', 'C', 'F'], ['D'], ['E']]) {
    for (const id of Object.keys(T)) {
      const e = T[id];
      if (pass.indexOf(e.cls) < 0 || e.alias) continue;
      const m = e.cls === 'E' ? REFUSED : ACTIVE;
      if (!m.has(e.name)) m.set(e.name, id);
    }
  }
  const freezeSpec = (f) => {
    Object.freeze(f.dialog);
    if (f.altKeys) Object.freeze(f.altKeys);
    if (f.extra) {
      for (const k of Object.keys(f.extra)) { if (f.extra[k].items) Object.freeze(f.extra[k].items); Object.freeze(f.extra[k]); }
      Object.freeze(f.extra);
    }
    return Object.freeze(f);
  };
  const FILE_BY_NAME = new Map();
  for (const f of FILE_NAMES) { freezeSpec(f.file); Object.freeze(f); FILE_BY_NAME.set(f.name, f.file); }
  Object.freeze(FILE_NAMES);
  for (const e of Object.values(T)) {
    if (e.file) freezeSpec(e.file);
    Object.freeze(e.dialogs);
    for (const d of e.dialogs) {
      Object.freeze(d.keys);
      if (d.items) { for (const k of Object.keys(d.items)) Object.freeze(d.items[k]); Object.freeze(d.items); }
      for (const k of ['decimals', 'smartFields', 'recordOrder', 'recordText', 'unread', 'ignored', 'macroDefaults', 'derive']) if (d[k]) Object.freeze(d[k]);
      Object.freeze(d);
    }
    Object.freeze(e);
  }
  Object.freeze(T);
  Object.freeze(IJ_CONVERT);
  Object.freeze(ALIASES);
  Object.freeze(ALIASES_FINISH);
  for (const r of REFUSED_NAMES) { if (r.params) Object.freeze(r.params); Object.freeze(r); }
  Object.freeze(REFUSED_NAMES);
  Object.freeze(NOT_YET);

  function lookup(name) {
    if (ACTIVE.has(name)) { const id = ACTIVE.get(name); return { id, entry: T[id] }; }
    if (Object.prototype.hasOwnProperty.call(ALIASES, name) && T[ALIASES[name]]) { const id = ALIASES[name]; return { id, entry: T[id] }; }
    if (Object.prototype.hasOwnProperty.call(ALIASES_FINISH, name)) { const id = ALIASES_FINISH[name]; return { id, entry: T[id] }; }
    if (FILE_BY_NAME.has(name)) return { file: FILE_BY_NAME.get(name), name };
    if (REFUSED.has(name)) return { refuse: { key: 'err.macRefused', params: { command: name, reasonKey: T[REFUSED.get(name)].refuse } } };
    return null;
  }

  /** run("name", options) → { id, entry } (a class F entry carries entry.file) | { file, name } (FILE_NAMES) | { refuse } | null (ImageJ's
   *  "Unrecognized command"). No case folding, no trimming. `options` (the normalised options string, optional) only matters for the
   *  commands that hand a macro over to another one (Edit › Selection › Rotate… / Translate…). */
  function resolve(name, options) {
    if (typeof name !== 'string') return null;
    // Selection.rotate / Selection.translate in a macro (Selection.java:86-95, :1070-1078): options naming the image's grid or interpolation run
    // Image › Transform › Rotate… / Translate… instead of the selection command
    if (typeof options === 'string') {
      if (name === T.selRotate.name && (options.indexOf('grid=') !== -1 || options.indexOf('interpolat') !== -1)) return { id: 'transformRotate', entry: T.transformRotate };
      if (name === T.selTranslate.name && options.indexOf('interpolation=') !== -1) return { id: 'transformTranslate', entry: T.transformTranslate };
    }
    const direct = lookup(name);
    if (direct) return direct;
    if (Object.prototype.hasOwnProperty.call(IJ_CONVERT, name)) {
      const conv = lookup(IJ_CONVERT[name]);
      if (conv) return conv;
    }
    // a renamed command (IJ.convert) that is refused under its new name (the samples: "Blobs (25K)" → "Blobs")
    const conv = Object.prototype.hasOwnProperty.call(IJ_CONVERT, name) ? IJ_CONVERT[name] : null;
    if (conv !== null) for (const r of REFUSED_NAMES) if (r.exact === conv && r.key === 'err.macNetwork') return { refuse: { key: r.key, params: { name: conv } } };
    for (const r of REFUSED_NAMES) {
      if ((r.exact !== undefined && name === r.exact) || (r.prefix !== undefined && name.startsWith(r.prefix)) || (r.suffix !== undefined && name.endsWith(r.suffix))) {
        const params = {};
        if (r.params) for (const k of Object.keys(r.params)) params[k] = r.params[k] === '$name' ? name : r.params[k];
        else params.name = name;
        return { refuse: { key: r.key, params } };
      }
    }
    if (NOT_YET_BY_NAME.has(name)) return { refuse: { key: 'err.macRefused', params: { command: name, reasonKey: 'err.macReasonNotYet' } } };
    const lut = lutFileCommand(name);
    if (lut !== null) {
      const hit = lookup(lut);
      if (hit) return hit;
      return { refuse: { key: 'err.macRefused', params: { command: lut, reasonKey: 'err.macReasonNotYet' } } };
    }
    return null;
  }
  /** Executer.loadLut :211-235, reached when no command has the name: the file luts/<name>.lut is tried as name.replace(" ","_"), the name,
   *  name.toLowerCase().replace(" ","_"), the name with an upper-case first letter, and "mpl-viridis" for "viridis". The Studio knows the
   *  file LUTs of Fiji 2.18 by their menu names (the file name with spaces for underscores): → that menu name, or null. Desktop file
   *  systems (Windows, macOS) find a file whatever the case of its name: an exact match first, then one that differs in case only. */
  function lutFileCommand(name) {
    if (!name) return null;
    const stems = [name.split(' ').join('_'), name, name.toLowerCase().split(' ').join('_')];
    const c0 = name.charAt(0);
    if (c0 !== c0.toUpperCase() && c0 === c0.toLowerCase()) stems.push(c0.toUpperCase() + name.slice(1));
    if (name.toLowerCase() === 'viridis') stems.push('mpl-viridis');
    for (const s of stems) if (LUT_FILES.has(s)) return LUT_FILES.get(s);
    for (const s of stems) { const k = s.toLowerCase(); if (LUT_FILES_CI.has(k)) return LUT_FILES_CI.get(k); }
    return null;
  }
  /** The refusal of a table entry whose command is not registered (yet): ij-app.js asks for it when COMMANDS lacks the id. */
  function notYetRefusal(name) { return { key: 'err.macRefused', params: { command: String(name), reasonKey: 'err.macReasonNotYet' } }; }

  /** IJ.updateExtension 1.54p with File.separator '/' (the macro sees virtual paths, FILES.md F5). */
  function updateExtension(path, extension) {
    if (path === null || path === undefined) return null;
    let p = String(path);
    const dot = p.lastIndexOf('.');
    if (dot >= 0 && dot > p.lastIndexOf('/') && p.length - dot <= 5) {
      if (dot + 1 < p.length && /\p{Nd}/u.test(p.charAt(dot + 1))) p += extension;
      else p = p.slice(0, dot) + extension;
    } else p += extension;
    return p;
  }

  /**
   * IJ.saveAs(imp, format, path) 1.54p as a plan (FILES.md §8.6): the format test order, the extension rules and the command it runs.
   *   { op: 'saveTiff', path }      IJ.saveAsTiff: path null ⇒ the "Save as TIFF" dialog; else '.tiff' kept, other extensions → '.tif'
   *   { op: 'saveJpeg', path }      JpegWriter.save at FileSaver.getJpegQuality() (path through updateExtension '.jpg'; null ⇒ JpegWriter's dialog)
   *   { command, path, options }    run(command, options): options = "save=<path>" ("save=[<path>]" with a space), null when path is null;
   *                                 resolve(command) gives the class F entry or the FILE_NAMES spec (gif, avi, bmp, fits, pgm: the file ops of
   *                                 FINISH.md §3.3)
   *   { unsupported: { message }, command, path, options }   IJ.error(message) (no title: the message box, the macro goes on), then
   *                                 run(<lowercased format>, options), which ImageJ answers with "Unrecognized command"
   * '' as path is null (IJ.saveAs); a null format → null (IJ.saveAs returns).
   */
  function saveAsPlan(format, path) {
    if (format === null || format === undefined) return null;
    let p = path === null || path === undefined || String(path).length === 0 ? null : String(path);
    const f = String(format).toLowerCase();
    const has = (w) => f.indexOf(w) !== -1;
    if (has('tif')) return { op: 'saveTiff', path: p === null ? null : (p.endsWith('.tiff') ? p : updateExtension(p, '.tif')) };
    if (has('jpeg') || has('jpg')) return { op: 'saveJpeg', path: updateExtension(p, '.jpg') };
    let command = null;
    if (has('gif')) { p = updateExtension(p, '.gif'); command = 'Gif...'; }
    else
    if (has('text image')) { p = updateExtension(p, p !== null && (p.endsWith('.csv') || p.endsWith('.CSV')) ? '.csv' : '.txt'); command = 'Text Image...'; }
    else if (has('text') || has('txt')) {
      if (p !== null && !p.endsWith('.xls') && !p.endsWith('.csv') && !p.endsWith('.tsv')) p = updateExtension(p, '.txt');
      command = 'Text...';
    } else if (has('zip')) { p = updateExtension(p, '.zip'); command = 'ZIP...'; }
    else if (has('raw')) command = 'Raw Data...';
    else if (has('avi')) { p = updateExtension(p, '.avi'); command = 'AVI... '; }
    else if (has('bmp')) { p = updateExtension(p, '.bmp'); command = 'BMP...'; }
    else if (has('fits')) { p = updateExtension(p, '.fits'); command = 'FITS...'; }
    else if (has('png')) { p = updateExtension(p, '.png'); command = 'PNG...'; }
    else if (has('pgm')) { p = updateExtension(p, '.pgm'); command = 'PGM...'; }
    else if (has('lut')) { p = updateExtension(p, '.lut'); command = 'LUT...'; }
    else if (has('results') || has('measurements') || has('table')) command = 'Results...';
    else if (has('selection') || has('roi')) { p = updateExtension(p, '.roi'); command = 'Selection...'; }
    else if (has('xy') || has('coordinates')) { p = updateExtension(p, '.txt'); command = 'XY Coordinates...'; }
    const options = p === null ? null : (p.indexOf(' ') >= 0 ? 'save=[' + p + ']' : 'save=' + p);
    if (command === null) {
      return { unsupported: { message: 'Unsupported save() or saveAs() file format: "' + f + '"\n \n"' + (p === null ? 'null' : p) + '"' }, command: f, path: p, options };
    }
    return { command, path: p, options };
  }

  /**
   * The path a class F command reads from its options (FILES.md §9.1), as ImageJ's file dialogs do in macro mode:
   *   open (OpenDialog(title, path) 1.54p): getValue(options, title), then getValue(options, 'path') when null or '', then
   *     'OpenAsString' for the title "Open As String"; still null or '' ⇒ the dialog shows (pathText null);
   *   save (SaveDialog.isMacro): getValue(options, title), then 'path' when absent; '' is kept (ImageJ goes on with an empty path);
   *   dir (DirectoryChooser): getValue(options, title).
   * The `&var` and "no '.' and no such file ⇒ a string variable" steps (OpenDialog.lookupPathVariable, SaveDialog.isMacro) need the
   * variables and the file system: they are the runtime's. options = IJMacroOptions.normalize(...), or null (no options: the dialog shows).
   * Extras follow GenericDialog's macro mode: an absent number is null (the command's own default applies), a check is isMatch, every
   * extra is null when options is null; ctx = { vars } (the interpreter variables, headlessAnswer's shape) lets a number name a variable.
   * → { op, key, pathText: string | null, values: { [name]: value | null }, error?: string } (error = GenericDialog's text for a bad value).
   */
  function fileRequest(fileSpec, options, ctx) {
    const spec = fileSpec || {};
    const d = spec.dialog || {};
    const title = String(d.title || '');
    const key = trimKey(title);
    const opts = options === undefined ? null : options;
    let pathText = null;
    if (opts !== null) {
      if (d.kind === 'open') {
        let p = getValue(opts, title, null);
        if (p === null || p === '') p = getValue(opts, 'path', p);
        if ((p === null || p === '') && title === 'Open As String') p = getValue(opts, 'OpenAsString', p);
        pathText = p === null || p === '' ? null : p;
      } else if (d.kind === 'save') {
        let p = getValue(opts, title, null);
        if (p === null) p = getValue(opts, 'path', null);
        pathText = p;
      } else if (d.kind === 'dir') pathText = getValue(opts, title, null);
      if (pathText === null && Array.isArray(spec.altKeys)) for (const k of spec.altKeys) { const p = getValue(opts, k, null); if (p !== null && p !== '') { pathText = p; break; } }
    }
    const out = { op: spec.op, key, pathText, values: {} };
    const vars = ctx && ctx.vars && typeof ctx.vars === 'object' ? ctx.vars : {};
    const gdTitle = spec.gdTitle || title;
    for (const name of Object.keys(spec.extra || {})) {
      const x = spec.extra[name];
      let v = null;
      if (opts !== null) {
        if (x.type === 'check') v = isMatch(opts, x.key);
        // GenericDialog.getNextText in macro mode: Macro.getValue(options, "text1", the area's text)
        else if (x.type === 'text') v = getValue(opts, x.key, x.dflt === undefined ? null : x.dflt);
        else if (x.type === 'number') {
          const r = readNumber(opts, x.key, x, vars, gdTitle);
          if (r && r.error) { if (out.error === undefined) out.error = r.error; } else if (r) v = r.value;
        } else {
          let t = getValue(opts, x.key, x.dflt === undefined ? null : x.dflt);
          if (t !== null && t.startsWith('&')) { const s = varAsString(vars, t.slice(1)); t = s !== null ? s : t.slice(1); }
          if (t !== null && x.type === 'choice' && Array.isArray(x.items) && x.items.indexOf(t) < 0) {
            if (out.error === undefined) out.error = choiceError(t, x.key);
          } else v = t;
        }
      }
      out.values[name] = v;
    }
    return out;
  }
  const nameOf = (id) => (Object.prototype.hasOwnProperty.call(T, id) ? T[id].name : null);

  // ═══════════════════════════════════════ headless answering (GenericDialog's macro mode) ═══════════════════════════════════════

  const CHOICE_LIKE = new Set(['choice', 'radio', 'doc', 'channel']);
  const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);

  function trOf(ctx) {
    if (ctx && typeof ctx.tr === 'function') return ctx.tr;
    return (k, p) => String(k) + (p ? ' ' + JSON.stringify(p) : '');
  }

  /** The DialogEntry that answers a dialog (INTEGRATION.md §5.3 rule 1): the one at its index when it covers every field, else the first that does.
   *  The "all channels" check (id `all`) is covered by ImageJ's `stack` word when the table does not name it. */
  function pickDialog(entry, index, fields) {
    const list = entry && Array.isArray(entry.dialogs) ? entry.dialogs : [];
    const ids = fields.filter((f) => f && f.type !== 'message' && !(f.id === 'all' && f.type === 'check')).map((f) => f.id);
    const covers = (d) => !!d && ids.every((id) => has(d.keys, id));
    if (covers(list[index])) return list[index];
    return list.find(covers) || null;
  }

  /**
   * GenericDialog reads each component's own key, so one Studio field no DialogEntry names never blinds the others: the entry pickDialog
   * finds, else a DialogEntry merged field by field — every field takes its key (and its items / decimals / smart rule) from the entry at
   * the dialog's index when that entry names it, else from the first entry that does; the rules of the dialog as a whole (rewrite, derive,
   * post, refuse, setup, unread, ignored, macroDefaults, smart, recordOrder) come from the entry at the index (else the one naming the most
   * fields). A field no entry names stays unknown (its own ijKey, else a warning). null when the command has no DialogEntry at all.
   */
  function entryForFields(entry, index, fields) {
    const whole = pickDialog(entry, index, fields);
    if (whole) return whole;
    const list = entry && Array.isArray(entry.dialogs) ? entry.dialogs.filter(Boolean) : [];
    if (!list.length) return null;
    const ids = fields.filter((f) => f && f.type !== 'message').map((f) => f.id);
    const score = (d) => ids.filter((id) => has(d.keys, id)).length;
    let base = list[index] && score(list[index]) > 0 ? list[index] : null;
    if (!base) base = list.slice().sort((a, b) => score(b) - score(a))[0];
    if (!base || score(base) === 0) return null;
    const keys = {}, items = {}, decimals = {};
    for (const id of ids) {
      const src = has(base.keys, id) ? base : list.find((d) => has(d.keys, id));
      if (!src) continue;
      keys[id] = src.keys[id];
      if (src.items && has(src.items, id)) items[id] = src.items[id];
      if (src.decimals && has(src.decimals, id)) decimals[id] = src.decimals[id];
    }
    return Object.assign({}, base, { keys, items, decimals, merged: true });
  }

  // Interpreter variable lookups, from the variables the worker sent: { n } numeric (with its text s), { s } string
  function varNumber(vars, name) {
    const v = has(vars, name) ? vars[name] : null;
    if (!v) return NaN;
    if (typeof v.n === 'number') return v.n;
    if (typeof v.s === 'string') { const d = javaDouble(v.s); return d === null ? NaN : d; }
    return NaN;
  }
  function varString(vars, name) {
    const v = has(vars, name) ? vars[name] : null;
    return v && typeof v.n !== 'number' && typeof v.s === 'string' ? v.s : null;
  }
  function varAsString(vars, name) {
    const s = varString(vars, name);
    if (s !== null) return s;
    const n = varNumber(vars, name);
    return Number.isNaN(n) ? null : javaToString(n);
  }
  function choiceVariable(vars, item) {
    const name = item.slice(1);
    const s = varString(vars, name);
    if (s !== null) return s;
    const n = varNumber(vars, name);
    if (Number.isNaN(n)) return name;
    return Number.isInteger(n) && n >= -2147483648 && n <= 2147483647 ? String(n) : javaToString(n);
  }

  function numericError(title, key, text) {
    return 'Numeric value expected in run() function\n \n'
      + '\t Dialog box title: "' + title + '"\n'
      + '\t Key: "' + String(key).toLowerCase() + '"\n'
      + '\t Value or variable name: "' + text + '"';
  }
  const choiceError = (item, key) => '"' + item + '" is not a valid choice for "' + key + '"';

  /** GenericDialog.getNextNumber in macro mode → { value } | { error }. */
  function readNumber(options, key, f, vars, title) {
    const text = getValue(options, key, null);
    if (text === null) return null;
    let value;
    if (text.startsWith('0x')) value = parseHex(text.slice(2));
    else {
      const d = javaDouble(text);
      if (d !== null) value = d;
      else {
        const name = text.startsWith('&') ? text.slice(1) : text;
        value = varNumber(vars, name);
        if (Number.isNaN(value)) return { error: numericError(title, key, name) };
      }
    }
    // an integer field takes ImageJ's (int) cast: GenericDialog hands the plugin a double it truncates
    if (f.integer && Number.isFinite(value)) value = Math.trunc(value);
    return { value };
  }

  /** GenericDialog.getNextString in macro mode. */
  function readString(options, key, f, vars) {
    let text = getValue(options, key, null);
    if (text === null) return null;
    const dflt = f.value === undefined || f.value === null ? '' : String(f.value);
    const numberExpected = dflt.length > 0 && (/^[0-9]/.test(dflt) || dflt.startsWith('-'));
    if (text.startsWith('&') || numberExpected || String(key).toLowerCase().startsWith(text)) {
      if (text.startsWith('&')) text = text.slice(1);
      const s = varAsString(vars, text);
      if (s !== null) text = s;
    }
    return { value: text };
  }

  /** A choice-like field: the item text → the option's value (items map, image titles, the value itself), else ImageJ's error. */
  function readChoice(options, key, f, de, vars, opts) {
    let item = getValue(options, key, null);
    if (item === null) return null;
    if (item.startsWith('&')) item = choiceVariable(vars, item);
    const live = opts.filter((o) => !(o && typeof o === 'object' && o.disabled));
    const map = de && de.items ? de.items[f.id] : null;
    const byTitle = !!(de && Array.isArray(de.titles) && de.titles.indexOf(f.id) >= 0) || f.type === 'doc';
    const find = (text) => {
      if (map && has(map, text)) {
        const v = map[text];
        if (v === null) return { keep: true };
        const o = live.find((x) => String(optValue(x)) === String(v));
        return o ? { value: optValue(o) } : null;
      }
      if (byTitle) { const o = live.find((x) => optLabel(x) === text); if (o) return { value: optValue(o) }; }
      if (f.type === 'channel' && !map) {
        if (/^\d+$/.test(text)) { const o = live.find((x) => String(optValue(x)) === String(Number(text) - 1)); if (o) return { value: optValue(o) }; }
        const o = live.find((x) => optLabel(x) === text);
        if (o) return { value: optValue(o) };
        return null;
      }
      if (!map && !byTitle) { const o = live.find((x) => String(optValue(x)) === text); if (o) return { value: optValue(o) }; }
      return null;
    };
    let hit = find(item);
    if (!hit) {
      // getNextChoiceIndex: an item that is no choice may name a string variable
      const s = varString(vars, item);
      if (s !== null) hit = find(s);
    }
    if (!hit) return { error: choiceError(item, key) };
    return hit;
  }

  /**
   * The values a Studio dialog returns when a macro's options string answers it (GenericDialog's macro mode, INTEGRATION.md §5.3).
   * spec = the expanded dialog spec; options = IJMacroOptions.normalize(...) (never null here); ctx = { commandId, entry, dialogIndex, vars, pure, tr,
   * composite?, rgb? } (the active image: several channels shown as a composite / an RGB image — IJ.setupDialog's rules for a PlugInFilter).
   * → { ok: true, values, unknown: [fieldId] } | { ok: false, error: { text } }. Never throws, never runs a preview.
   */
  function headlessAnswer(spec, options, ctx) {
    const c = ctx || {};
    const tr = trOf(c);
    try {
      return answer(spec || {}, options === null || options === undefined ? '' : String(options), c, tr);
    } catch (err) {
      if (typeof console !== 'undefined') console.error('[advanced-studio] macro options', err);
      return { ok: false, error: { text: tr('err.macNotInBrowser', { name: String((c.entry && c.entry.name) || c.commandId || '') }) } };
    }
  }

  function answer(spec, options, c, tr) {
    const P = c.pure;
    if (!P || typeof P.collectFields !== 'function') throw new Error('headlessAnswer: IJViewPure is required');
    const fields = Array.isArray(spec.fields) ? spec.fields.filter((f) => f && typeof f === 'object') : [];
    const vars = c.vars && typeof c.vars === 'object' ? c.vars : {};
    const de = entryForFields(c.entry, c.dialogIndex | 0, fields);
    const original = options;
    // the plugin's own Macro.setOptions before its dialog (Scaler, ImageProperties, GaussianBlur's radius=, MaximumFinder's noise=…)
    if (de && typeof de.rewrite === 'function') options = String(de.rewrite(options, c));
    const title = de && typeof de.title === 'string' ? de.title : String(spec.title || '');
    const commandName = (c.entry && c.entry.name) || String(spec.title || '');
    if (de && de.refuse) return { ok: false, error: { text: tr('err.macRefused', { command: commandName, reason: tr(de.refuse) }) } };
    // a key ImageJ's dialog reads in this context that no Studio field can: refused rather than run with a different meaning
    if (de && Array.isArray(de.unread)) {
      for (const k of de.unread) {
        if (getValue(options, k, null) !== null || isMatch(options, k)) {
          return { ok: false, error: { text: de.unreadText ? tr(de.unreadText.key, Object.assign({ command: commandName, key: k }, de.unreadText.params || {}))
            : tr('err.macOptionUnread', { command: commandName, key: k }) } };
        }
      }
    }
    const keyOfField = {}, unknown = [];
    for (const f of fields) {
      if (f.type === 'message') continue;
      if (de && has(de.keys, f.id)) keyOfField[f.id] = de.keys[f.id];
      else if (typeof f.ijKey === 'string' && f.ijKey) keyOfField[f.id] = f.ijKey;
      else if (f.id === 'all' && f.type === 'check') keyOfField[f.id] = ALL;
      else { keyOfField[f.id] = null; unknown.push(f.id); }
    }

    // raw control values (what the view reads from its controls), and which fields the options set
    const raw = {}, explicit = new Set();
    const rawOf = (f, v) => (f.type === 'check' ? !!v : (v === undefined || v === null ? '' : (typeof v === 'number' ? String(v) : String(v))));
    for (const f of fields) if (f.type !== 'message') raw[f.id] = rawOf(f, f.value);
    // what the plugin offers in macro mode instead of its remembered values (ParticleAnalyzer resets its statics when Macro.getOptions()!=null)
    if (de && de.macroDefaults) {
      for (const f of fields) {
        if (f.type === 'message' || !has(de.macroDefaults, f.id)) continue;
        const v = typeof de.macroDefaults[f.id] === 'function' ? de.macroDefaults[f.id](f, c) : de.macroDefaults[f.id];
        if (v !== undefined) raw[f.id] = rawOf(f, v);
      }
    }
    const derive = de && de.derive ? de.derive : null;
    // doc fields first: a channel field lists the channels of the image its doc field names
    const order = fields.filter((f) => f.type === 'doc').concat(fields.filter((f) => f.type !== 'doc' && f.type !== 'message'));
    for (const f of order) {
      if (derive && typeof derive[f.id] === 'function') {
        const v = derive[f.id](options);
        if (v !== undefined) { raw[f.id] = rawOf(f, v); explicit.add(f.id); }
        continue;
      }
      const key = keyOfField[f.id];
      if (key === null || key === undefined) continue;
      if (f.type === 'number' || f.type === 'slider') {
        const r = readNumber(options, key, f, vars, title);
        if (!r) continue;
        if (r.error) return { ok: false, error: { text: r.error } };
        raw[f.id] = String(r.value); explicit.add(f.id);
      } else if (f.type === 'check') {
        if (de && de.setup && f.id === 'all' && key === ALL) {
          // IJ.setupDialog: an RGB image is processed whole; a composite shown as composite does all its channels unless the options say
          // "slice"; else "stack " anywhere in the options
          raw[f.id] = !!c.rgb || (!!c.composite && options.indexOf('slice') < 0) || hasWord(options, 'stack');
        } else raw[f.id] = isMatch(options, key);
        explicit.add(f.id);
      } else if (CHOICE_LIKE.has(f.type)) {
        const opts = typeof P.effectiveOptions === 'function' ? P.effectiveOptions(f, raw) : (f.options || []);
        const r = readChoice(options, key, f, de, vars, opts);
        if (!r) continue;
        if (r.error) return { ok: false, error: { text: r.error } };
        if (r.keep) continue;
        raw[f.id] = String(r.value); explicit.add(f.id);
      } else if (f.type === 'textarea') {
        let t = getValue(options, key, null);
        if (t !== null && t.startsWith('&')) { const v = varAsString(vars, t.slice(1)); t = v !== null ? v : t.slice(1); }
        if (t !== null) { raw[f.id] = t; explicit.add(f.id); }
      } else {
        const r = readString(options, key, f, vars);
        if (r) { raw[f.id] = r.value; explicit.add(f.id); }
      }
    }

    const keyText = (id) => (keyOfField[id] ? keyOfField[id] : id);
    const invalid = (id, message) => ({ ok: false, error: { text: tr('dlg.mac.invalidValue', { title, key: keyText(id), message }) } });
    const collect = () => {
      // enabledIf / visibleIf as the view resolves them: two passes, a hidden field keeps its initial value
      const hidden = new Set();
      for (let pass = 0; pass < 2; pass++) {
        const r0 = P.collectFields(fields, raw, { hidden });
        let changed = false;
        for (const f of fields) {
          if (typeof f.visibleIf !== 'function') continue;
          let vis = true;
          try { vis = !!f.visibleIf(r0.values); } catch (e) { if (typeof console !== 'undefined') console.error('[advanced-studio] visibleIf', e); }
          if (vis === hidden.has(f.id)) { changed = true; if (vis) hidden.delete(f.id); else hidden.add(f.id); }
        }
        if (!changed) break;
      }
      return P.collectFields(fields, raw, { hidden });
    };
    const firstError = (r) => {
      const id = fields.map((f) => f.id).find((x) => r.errors[x] !== undefined);
      return invalid(id, tr('view.invalid.' + r.errors[id]));
    };

    let r = collect();
    if (!r.ok) return firstError(r);
    if (typeof spec.onChange === 'function') {
      // GenericDialog calls dialogItemChanged(gd, null) once in macro mode: a derived field follows the others unless the options set it
      const patch = {};
      const set = (p) => { for (const k of Object.keys(p || {})) if (!explicit.has(k)) patch[k] = p[k]; };
      try { spec.onChange(r.values, set, null); } catch (e) { if (typeof console !== 'undefined') console.error('[advanced-studio] onChange', e); }
      let touched = false;
      for (const k of Object.keys(patch)) {
        const f = fields.find((x) => x.id === k);
        const v = patch[k];
        if (!f || f.type === 'message' || (typeof v === 'number' && !Number.isFinite(v))) continue;
        raw[k] = rawOf(f, v); touched = true;
      }
      if (touched) { r = collect(); if (!r.ok) return firstError(r); }
    }
    if (typeof spec.validate === 'function') {
      let v = null;
      try { v = spec.validate(r.values); } catch (e) { if (typeof console !== 'undefined') console.error('[advanced-studio] validate', e); }
      if (v && typeof v === 'object') {
        const id = fields.map((f) => f.id).find((x) => v[x] !== undefined) || Object.keys(v)[0];
        if (id !== undefined) return invalid(id, tr(v[id]));
      }
    }
    let values = r.values;
    // what the plugin does with the values after its dialog (GaussianBlur / UnsharpMask: "if (oldMacro) sigma /= 2.5"; MaximumFinder:
    // "strictMode = oldMacro ? excludeOnEdges : strict")
    if (de && typeof de.post === 'function') {
      const v = de.post(Object.assign({}, values), original, options, c);
      if (v && typeof v === 'object') values = v;
    }
    return { ok: true, values, unknown };
  }

  root.IJMacroOptions = Object.freeze(IJMacroOptions);
  /** The DialogEntry the Recorder folds a dialog's values with: headlessAnswer's rule (pickDialog) over the dialog's fields. */
  const dialogEntryFor = (entry, index, spec) => entryForFields(entry, index, ((spec && spec.fields) || []).filter(Boolean));
  root.IJMacroCmds = Object.freeze({ MACRO_COMMANDS: T, IJ_CONVERT, ALIASES, ALIASES_FINISH, NOT_YET, SAMPLE_NAMES, notYetRefusal, REFUSED_NAMES, FILE_NAMES, NO_IMAGE_TEXT, resolve, nameOf, headlessAnswer, pickDialog, entryForFields, dialogEntryFor,
    fileRequest, saveAsPlan, updateExtension, BATCH_FORMATS, BATCH_SNIPPETS, IJMacroOptions: root.IJMacroOptions });
})(typeof self !== 'undefined' ? self : globalThis);
