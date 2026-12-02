// Audit fixes of the Studio workspace and the Enhance Contrast command:
//  - the renderer asks the platform for its VRAM budget at most once a second (and again after a context loss);
//  - a dock chip that was dragged never restores its image on the release, even when the drag was cancelled with Escape
//    and the button is released later;
//  - Enhance Contrast measures and remaps ONE selection (the one the dialog was opened with) and gives up when the image changed.
//
// Run: node tests/js/test_audit_s2_w1_layout.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './harness.mjs';
import { loadViewModules, DIR } from './ij_harness.mjs';

const MiB = 1024 * 1024;
// ── fakes shared by the IJDisplay and IJShell runs ──────────────────────────────────────────
const listeners = { added: 0, removed: 0, map: new Map() };
const rafQueue = [];
const live = new Set();
const stats = { uploads: 0, draws: 0, createdTextures: 0 };
const GL_CONSTS = { NO_ERROR: 0, OUT_OF_MEMORY: 0x505 };

function makeGl() {
  const base = {
    getError: () => 0,
    getShaderParameter: () => true,
    getProgramParameter: () => true,
    getShaderInfoLog: () => '',
    getProgramInfoLog: () => '',
    getUniformLocation: () => ({}),
    getExtension: () => null,
    texSubImage2D: () => { stats.uploads++; },
    drawArrays: () => { stats.draws++; },
    readPixels: () => {}
  };
  const kinds = { createShader: 'shader', createProgram: 'program', createBuffer: 'buffer', createVertexArray: 'vao', createTexture: 'texture', createFramebuffer: 'fbo' };
  const deletes = { deleteShader: 1, deleteProgram: 1, deleteBuffer: 1, deleteVertexArray: 1, deleteTexture: 1, deleteFramebuffer: 1 };
  return new Proxy(base, {
    get(t, name) {
      if (name in t) return t[name];
      if (typeof name !== 'string') return undefined;
      if (name in GL_CONSTS) return GL_CONSTS[name];
      if (/^[A-Z0-9_]+$/.test(name)) { let h = 7; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return (h % 60000) + 1; }
      if (kinds[name]) return () => { const o = { kind: kinds[name] }; live.add(o); if (o.kind === 'texture') stats.createdTextures++; return o; };
      if (deletes[name]) return (o) => { live.delete(o); };
      return () => {};
    }
  });
}


{
  class FClassList {
    constructor(el) { this.el = el; this.set = new Set(); }
    add(...c) { c.forEach((x) => x && this.set.add(x)); }
    remove(...c) { c.forEach((x) => this.set.delete(x)); }
    contains(c) { return this.set.has(c); }
    toggle(c, force) { const on = force === undefined ? !this.set.has(c) : !!force; if (on) this.set.add(c); else this.set.delete(c); return on; }
  }
  const DOC_LISTENERS = new Map();
  class FEl {
    constructor(tag, doc) {
      this.tagName = tag.toUpperCase(); this.ownerDocument = doc; this.style = {}; this.dataset = {}; this.children = []; this.parentNode = null;
      this._attrs = {}; this._text = ''; this.classList = new FClassList(this); this.hidden = false; this.disabled = false;
      this._ls = []; this.clientWidth = 0; this.clientHeight = 0; this.width = 300; this.height = 150; this.value = ''; this.checked = false; this.type = '';
      this.tabIndex = -1; this.id = ''; this.title = '';
    }
    get className() { return Array.from(this.classList.set).join(' '); }
    set className(v) { this.classList.set = new Set(String(v).split(/\s+/).filter(Boolean)); }
    get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
    set textContent(v) { this.children.forEach((c) => { c.parentNode = null; }); this.children = []; this._text = String(v); }
    set innerHTML(v) { this._html = v; }
    appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; }
    append(...cs) { cs.forEach((c) => this.appendChild(c)); }
    removeChild(c) { this.children = this.children.filter((x) => x !== c); c.parentNode = null; return c; }
    contains(n) { for (let x = n; x; x = x.parentNode) if (x === this) return true; return false; }
    setAttribute(k, v) { this._attrs[k] = String(v); }
    getAttribute(k) { return k in this._attrs ? this._attrs[k] : null; }
    removeAttribute(k) { delete this._attrs[k]; }
    addEventListener(ev, fn) { this._ls.push({ ev, fn }); listeners.map.set(ev + ':' + fn + ':' + this._uid(), { el: this, ev, fn }); listeners.added++; }
    removeEventListener(ev, fn) {
      const i = this._ls.findIndex((l) => l.ev === ev && l.fn === fn);
      if (i >= 0) { this._ls.splice(i, 1); listeners.map.delete(ev + ':' + fn + ':' + this._uid()); listeners.removed++; }
    }
    _uid() { return this._id || (this._id = ++FEl.n); }
    fire(ev, e = {}) {
      const evt = { type: ev, target: this, button: 0, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; }, ...e };
      for (const l of this._ls.slice()) if (l.ev === ev) l.fn(evt);
      return evt;
    }
    dispatchEvent(e) { e.target = this; for (const l of this._ls.slice()) if (l.ev === e.type) l.fn(e); return true; }
    focus() { this.ownerDocument.activeElement = this; }
    select() {}
    setPointerCapture() {}
    releasePointerCapture() {}
    getBoundingClientRect() { return { left: 0, top: 0, right: this.clientWidth || 200, bottom: this.clientHeight || 20, width: this.clientWidth || 200, height: this.clientHeight || 20 }; }
    get offsetWidth() { return 220; }
    get offsetHeight() { return 120; }
    get offsetLeft() { return parseFloat(this.style.left) || 0; }
    get offsetTop() { return parseFloat(this.style.top) || 0; }
    closest(sel) {
      const names = sel.split(',').map((x) => x.trim());
      for (let x = this; x; x = x.parentNode) {
        for (const n of names) if (n === '[hidden]' ? x.hidden : x.tagName === n.toUpperCase()) return x;
      }
      return null;
    }
    querySelectorAll(sel) {
      const out = [];
      const focusable = sel.includes('button:not');
      const walk = (n) => {
        for (const c of n.children) {
          if (focusable ? (['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA'].includes(c.tagName) && !c.disabled) : c.tagName === sel.toUpperCase()) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    getContext(type) {
      if (type === 'webgl2') return this._gl || (this._gl = makeGl());
      return new Proxy({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) }, { get: (t, n) => (n in t ? t[n] : () => {}), set: () => true });
    }
  }
  FEl.n = 0;

  const win = {
    devicePixelRatio: 1, innerWidth: 1000, innerHeight: 700,
    requestAnimationFrame: (fn) => { rafQueue.push(fn); return rafQueue.length; }, cancelAnimationFrame() {},
    getComputedStyle: () => ({ position: 'relative' }), addEventListener() {}, removeEventListener() {}
  };
  const doc = {
    defaultView: win, activeElement: null,
    createElement: (t) => new FEl(t, doc),
    createElementNS: (ns, t) => new FEl(t, doc),
    contains: () => true,
    addEventListener(ev, fn) { doc._ls.push({ ev, fn }); listeners.map.set(ev + ':' + fn + ':doc', { el: doc, ev, fn }); listeners.added++; },
    removeEventListener(ev, fn) {
      const i = doc._ls.findIndex((l) => l.ev === ev && l.fn === fn);
      if (i >= 0) { doc._ls.splice(i, 1); listeners.map.delete(ev + ':' + fn + ':doc'); listeners.removed++; }
    },
    _ls: [],
    fire(ev, e = {}) {
      const evt = { type: ev, target: doc.body, key: '', preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; }, ...e };
      for (const l of doc._ls.slice()) if (l.ev === ev) l.fn(evt);
      return evt;
    }
  };
  doc.body = new FEl('body', doc);
  class FEvent { constructor(type, init = {}) { this.type = type; Object.assign(this, init); } }
  const MODS = loadViewModules({ Event: FEvent });
  const flush = async (n = 6) => { for (let i = 0; i < n; i++) { const q = rafQueue.splice(0); for (const fn of q) fn(); await new Promise((r) => setTimeout(r, 0)); } };
  const byClass = (r, cls, out = []) => { for (const c of r.children) { if (c.classList.contains(cls)) out.push(c); byClass(c, cls, out); } return out; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ── the renderer's platform budget is memoised ──
  {
    let calls = 0;
    const svr = { vramBudget: () => { calls++; return { bytes: 512 * MiB }; }, liveAtlasBytes: () => 0 };
    const r = MODS.IJRenderer.create({ document: doc, SVRManager: svr });
    const c0 = calls;
    for (let i = 0; i < 10; i++) r.getStats();
    assert.ok(calls - c0 <= 1, 'ten reads in a burst ask the platform at most once: ' + (calls - c0));
    const c1 = calls;
    r.canvas.fire('webglcontextlost');
    r.canvas.fire('webglcontextrestored');
    r.getStats();
    assert.ok(calls > c1, 'a context loss forgets the memo');
    r.destroy();
  }

  // ── a dragged dock chip is never restored by the click that ends the drag ──
  {
    const root = new FEl('div', doc);
    root.clientWidth = 1000; root.clientHeight = 700;
    doc.body.appendChild(root);
    const img = (id) => ({ docId: id, name: 'img' + id, width: 100, height: 100, bitDepth: 8, channels: [{ name: 'c', color: '#fff', display: { min: 0, max: 255, lut: 'Grays', invert: false } }], calibration: null });
    const shell = MODS.IJShell.create(root, { t: (k, f) => f, commands: [], getState: () => ({}), onCommand() {}, onRoi() {}, onTool() {}, readPixel: async () => [0], display: {} });
    shell.el.clientWidth = 1000; shell.el.clientHeight = 700;
    shell.layout.add(1, {});
    shell.setImage(img(1)); shell.setImage(img(2));
    const lay = shell.layout;
    const chip = () => byClass(shell.el, 'ij-dock-chip')[0];
    const minimized = () => byClass(shell.el, 'ij-dock-chip').length;
    const ptr = (x, y, extra = {}) => ({ clientX: x, clientY: y, pointerId: 1, button: 0, buttons: 1, ...extra });
    lay.minimize(2);
    assert.equal(minimized(), 1);

    // (a) press, move 20 px, release, click
    chip().fire('pointerdown', ptr(10, 10));
    doc.fire('pointermove', ptr(30, 10));
    doc.fire('pointerup', ptr(30, 10, { buttons: 0 }));
    chip().fire('click');
    assert.equal(minimized(), 1, 'a dragged chip stays in the dock');

    // (b) press, move, Escape, hold the button past the suppressor's old lifetime, release, click
    await sleep(500);
    chip().fire('pointerdown', ptr(10, 10));
    doc.fire('pointermove', ptr(30, 10));
    doc.fire('keydown', { key: 'Escape' });
    await sleep(600);
    doc.fire('pointerup', ptr(30, 10, { buttons: 0 }));
    chip().fire('click');
    assert.equal(minimized(), 1, 'an Escape-cancelled drag released later does not restore');

    // (b2) button released outside the window: the cancel leaves no pending click, the next click restores
    await sleep(500);
    chip().fire('pointerdown', ptr(10, 10));
    doc.fire('pointermove', ptr(30, 10));
    doc.fire('pointermove', ptr(35, 10, { buttons: 0 }));
    chip().fire('pointerdown', ptr(10, 10));
    doc.fire('pointerup', ptr(10, 10, { buttons: 0 }));
    chip().fire('click');
    assert.equal(minimized(), 0, 'a click after a release-outside-window drag restores the image');
    lay.minimize(2);

    // (c) a plain click restores
    await sleep(500);
    chip().fire('click');
    assert.equal(minimized(), 0, 'a click without a drag restores the image');
    shell.destroy && shell.destroy();
  }
}

// ── Enhance Contrast uses one selection ──
{
  let cmd = null;
  const sandbox = { console, IJApp: { extend: (d) => { cmd = d.commands.find((c) => c.id === 'procEnhanceContrast'); } } };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(DIR, 'ij-cmds-bg.js'), 'utf8'), sandbox, { filename: 'ij-cmds-bg.js' });
  assert.ok(cmd, 'command registered');
  const RECT = { type: 'rect', x: 2, y: 2, w: 10, h: 10 };
  const mk = (during, afterDoc) => {
    const calls = [];
    let state = { doc: { docId: 1, width: 64, height: 64, bitDepth: 8, channels: [{}], rgb: false }, roi: RECT, activeChannel: 0 };
    const api = {
      state: () => state, dims: () => ({ nZ: 1, nT: 1 }), tr: (k) => k, toast() {}, error(e) { calls.push(['error', e.code]); },
      dialog: async () => { state = { ...state, ...during }; if (afterDoc) state = { ...state, doc: afterDoc }; return { saturated: 0.35, normalize: true, equalize: false }; },
      compute: async (op, p, o) => { calls.push(['compute', op, o]); return { valid: true, min: 1, max: 9, displayMin: 1, displayMax: 9 }; },
      run: async (op, p, o) => { calls.push(['run', op, o]); return { changed: true }; },
      setDisplay: async () => {}
    };
    return { api, calls };
  };
  {
    const t = mk({ roi: null });                       // the selection is dropped while the dialog is open
    await cmd.run(t.api, {});
    const comp = t.calls.find((c) => c[0] === 'compute'), run = t.calls.find((c) => c[0] === 'run');
    assert.equal(JSON.stringify(comp[2].roi), JSON.stringify(RECT), 'the statistics use the selection the dialog was opened with');
    assert.equal(JSON.stringify(run[2].roi), JSON.stringify(RECT), 'the remap uses the same selection');
    assert.ok(!run[2].noRoi);
  }
  {
    const t = mk({}, { docId: 2, width: 64, height: 64, bitDepth: 8, channels: [{}] });
    await cmd.run(t.api, {});
    assert.equal(t.calls.length, 0, 'another active image after the dialog: nothing runs');
  }
}
console.log('test_audit_s2_w1_layout: ok');
