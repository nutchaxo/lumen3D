// A small DOM stand-in for the window tests of ij-view.js (IJWindows: choose, floating, dialog widgets) — not a test (no `test_`
// prefix). Elements keep children, classes, attributes, inline style, listeners and the box an IJWindows reads (offsetWidth / Height
// fixed per element, getBoundingClientRect from clientWidth / Height); `doc.fire('keydown', { key })` reaches the document listeners;
// `el.fire('click')` an element's own. load(names) runs ij-view.js in a vm context and answers its globals.
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './harness.mjs';

export function fakeDom() {
  class FClassList {
    constructor() { this.set = new Set(); }
    add(...c) { c.forEach((x) => x && this.set.add(x)); }
    remove(...c) { c.forEach((x) => this.set.delete(x)); }
    contains(c) { return this.set.has(c); }
    toggle(c, force) { const on = force === undefined ? !this.set.has(c) : !!force; if (on) this.set.add(c); else this.set.delete(c); return on; }
  }
  class FEl {
    constructor(tag, doc) {
      this.tagName = String(tag).toUpperCase(); this.ownerDocument = doc; this.style = {}; this.dataset = {}; this.children = []; this.parentNode = null;
      this._attrs = {}; this._text = ''; this.classList = new FClassList(); this.hidden = false; this.disabled = false; this._ls = [];
      this.clientWidth = 0; this.clientHeight = 0; this.value = ''; this.checked = false; this.type = ''; this.tabIndex = -1; this.id = ''; this.title = '';
      this.ow = 240; this.oh = 120;
    }
    get className() { return Array.from(this.classList.set).join(' '); }
    set className(v) { this.classList.set = new Set(String(v).split(/\s+/).filter(Boolean)); }
    get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
    set textContent(v) { this.children.forEach((c) => { c.parentNode = null; }); this.children = []; this._text = String(v); }
    set innerHTML(v) { throw new Error('innerHTML is never used: ' + v); }
    appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; }
    append(...cs) { cs.forEach((c) => this.appendChild(c)); }
    removeChild(c) { this.children = this.children.filter((x) => x !== c); c.parentNode = null; return c; }
    get firstChild() { return this.children[0] || null; }
    contains(n) { for (let x = n; x; x = x.parentNode) if (x === this) return true; return false; }
    setAttribute(k, v) { this._attrs[k] = String(v); }
    getAttribute(k) { return k in this._attrs ? this._attrs[k] : null; }
    removeAttribute(k) { delete this._attrs[k]; }
    addEventListener(ev, fn) { this._ls.push({ ev, fn }); }
    removeEventListener(ev, fn) { const i = this._ls.findIndex((l) => l.ev === ev && l.fn === fn); if (i >= 0) this._ls.splice(i, 1); }
    fire(ev, e = {}) {
      const evt = { type: ev, target: this, button: 0, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; }, ...e };
      for (const l of this._ls.slice()) if (l.ev === ev) l.fn(evt);
      // bubbling to the parents, enough for the dialog body's input / change listeners
      for (let p = this.parentNode; p && !evt.stopped; p = p.parentNode) for (const l of (p._ls || []).slice()) if (l.ev === ev) l.fn(evt);
      return evt;
    }
    dispatchEvent(e) { return this.fire(e.type, e); }
    focus() { this.ownerDocument.activeElement = this; }
    select() {}
    setPointerCapture() {}
    releasePointerCapture() {}
    getBoundingClientRect() { const w = this.clientWidth || 0, h = this.clientHeight || 0; return { left: 0, top: 0, right: w, bottom: h, width: w, height: h }; }
    get offsetWidth() { return this.ow; }
    get offsetHeight() { const h = parseFloat(this.style.height); return Number.isFinite(h) ? h : this.oh; }
    get offsetLeft() { return parseFloat(this.style.left) || 0; }
    get offsetTop() { return parseFloat(this.style.top) || 0; }
    closest(sel) {
      const names = sel.split(',').map((x) => x.trim());
      for (let x = this; x; x = x.parentNode) for (const n of names) if (n === '[hidden]' ? x.hidden : x.tagName === n.toUpperCase()) return x;
      return null;
    }
    querySelectorAll(sel) {
      const out = [];
      const focusable = sel.includes('button:not') || sel.includes(':not(');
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
    getContext() { return new Proxy({}, { get: (t, n) => (n in t ? t[n] : () => {}), set: (t, n, v) => { t[n] = v; return true; } }); }
  }
  const opened = [];
  const storage = new Map();
  const win = {
    devicePixelRatio: 1, innerWidth: 1000, innerHeight: 700, getComputedStyle: () => ({ position: 'relative' }), addEventListener() {}, removeEventListener() {},
    open: (...a) => { opened.push(a); return null; },
    localStorage: { getItem: (k) => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) }
  };
  const doc = {
    defaultView: win, activeElement: null, _ls: [],
    createElement: (t) => new FEl(t, doc),
    createElementNS: (ns, t) => new FEl(t, doc),
    createTextNode: (text) => { const n = new FEl('#text', doc); n._text = String(text); return n; },
    contains: () => true,
    addEventListener(ev, fn) { doc._ls.push({ ev, fn }); },
    removeEventListener(ev, fn) { const i = doc._ls.findIndex((l) => l.ev === ev && l.fn === fn); if (i >= 0) doc._ls.splice(i, 1); },
    fire(ev, e = {}) {
      const evt = { type: ev, target: doc.activeElement || doc.body, key: '', preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; }, ...e };
      for (const l of doc._ls.slice()) if (l.ev === ev) l.fn(evt);
      return evt;
    }
  };
  doc.body = new FEl('body', doc);
  const byClass = (root, cls, out = []) => { for (const c of root.children) { if (c.classList.contains(cls)) out.push(c); byClass(c, cls, out); } return out; };
  const byTag = (root, tag, out = []) => { for (const c of root.children) { if (c.tagName === tag.toUpperCase()) out.push(c); byTag(c, tag, out); } return out; };
  return { FEl, doc, win, byClass, byTag, opened, storage };
}

/** ij-view.js in a vm context with the stand-in window as `window` / `document`: { IJViewPure, IJWindows, IJToolIcon, IJPlot }. */
export function loadView(dom, extra = {}) {
  const src = fs.readFileSync(path.join(ROOT, 'js', 'modules', 'studio', 'advanced-studio', 'ij-view.js'), 'utf8');
  class FEvent { constructor(type, init = {}) { this.type = type; Object.assign(this, init); } }
  const ctx = vm.createContext(Object.assign({ console, setTimeout, clearTimeout, window: dom.win, document: dom.doc, Event: FEvent, URL: { createObjectURL: () => 'blob:fake', revokeObjectURL: () => {} } }, extra));
  vm.runInContext(src + '\n;this.__view = { IJViewPure, IJWindows, IJToolIcon, IJPlot };', ctx, { filename: 'ij-view.js' });
  return ctx.__view;
}
