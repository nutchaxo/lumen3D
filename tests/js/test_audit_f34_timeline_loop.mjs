// Timeline: a looping playback shows every frame of the window for the same time, and a
// right click on the play button does not toggle playback.
import assert from 'node:assert/strict';
import { loadModule } from './harness.mjs';

class FakeElement {
  constructor(id = '', attrs = {}) {
    this.id = id; this.attrs = { ...attrs }; this.style = { setProperty() {} };
    this.listeners = {}; this.textContent = ''; this.children = {}; this._html = '';
  }
  setAttribute(n, v) { this.attrs[n] = String(v); }
  getAttribute(n) { return this.attrs[n] ?? null; }
  addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); }
  dispatch(type, init = {}) { const e = { type, target: this, preventDefault() {}, ...init }; for (const fn of this.listeners[type] || []) fn(e); }
  appendChild(c) { return c; }
  getBoundingClientRect() { return { left: 0, width: 100, top: 0, height: 24 }; }
  setPointerCapture() {} releasePointerCapture() {}
  querySelector(sel) { return sel.startsWith('#') ? (this.children[sel.slice(1)] || null) : null; }
  get innerHTML() { return this._html; }
  set innerHTML(html) {
    this._html = html; this.children = {};
    for (const m of html.matchAll(/<\w+([^>]*)>/g)) {
      const attrs = {};
      for (const a of m[1].matchAll(/([\w-]+)="([^"]*)"/g)) attrs[a[1]] = a[2];
      if (attrs.id) this.children[attrs.id] = new FakeElement(attrs.id, attrs);
    }
  }
}
const container = new FakeElement('timeline-panel');
let nowMs = 0;
let raf = null;
const sandbox = {
  document: { getElementById: () => container, createElement: () => new FakeElement(), addEventListener() {} },
  I18n: { t: (k) => k, getLanguage: () => 'en', onLanguageChange() {} },
  window: {},
  performance: { now: () => nowMs },
  requestAnimationFrame: (fn) => { raf = fn; return 1; },
  cancelAnimationFrame: () => { raf = null; },
};
const Timeline = loadModule('js/components/timeline.js', 'Timeline', sandbox);
const frames = [];
Timeline.init('timeline-panel', { totalFrames: 10, speedToggle: true, speedFps: 2 }, (s) => frames.push(s.frame));
const play = container.children['timeline-btn-play'];

play.dispatch('pointerdown', { button: 2 });
assert.equal(play.getAttribute('aria-label'), 'Play', 'right click does nothing');
play.dispatch('pointerdown', { button: 0 });
assert.equal(play.getAttribute('aria-label'), 'Pause');

// 20 ticks of 100 ms each = two loops at 2 fps over 10 frames (each frame 500 ms).
const time = new Map();
let prev = Timeline.getFrame ? Timeline.getFrame() : 0;
for (let i = 0; i < 80; i++) {
  nowMs += 125;
  const fn = raf; raf = null; fn();
  const f = Math.round(frames[frames.length - 1]);
  time.set(f, (time.get(f) || 0) + 1);
}
play.dispatch('pointerdown', { button: 0 });
for (let f = 0; f < 10; f++) assert.equal(time.get(f), 8, `frame ${f} shown for an equal share`);
console.log('ok');
