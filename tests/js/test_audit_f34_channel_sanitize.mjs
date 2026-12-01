// ChannelPanel: metadata and workspace values are clamped on the build path too, and
// denoise_sigma is always a number in [0, 5].
import assert from 'node:assert/strict';
import { loadModule } from './harness.mjs';

function fakeElement(id) {
  return {
    id, checked: false, value: '', textContent: '', style: {}, dataset: {},
    classList: { add() {}, remove() {}, contains: () => false, toggle() {} },
    setAttribute() {}, getAttribute: () => null, addEventListener() {},
    querySelector: () => null, querySelectorAll: () => [], closest: () => null,
  };
}

function makePanel(meta) {
  const container = fakeElement('channel-container');
  container.innerHTML = '';
  container.querySelector = (sel) => (sel.startsWith('#') ? fakeElement(sel.slice(1)) : null);
  const win = { addEventListener() {} };
  const doc = { getElementById: () => container, addEventListener() {}, removeEventListener() {}, querySelectorAll: () => [] };
  loadModule('js/components/channel-panel.js', 'createChannelPanel', {
    window: win, document: doc, Utils: { escapeHtml: (s) => String(s) }, ChannelPanel: undefined,
  });
  const panel = win.createChannelPanel();
  panel.init('channel-container', meta, () => {});
  return panel;
}

{
  const p = makePanel({
    dimensions: { c: 2 },
    display_defaults: [{ min: '0.1', max: 255, gamma: 'x', denoise_sigma: '2' }],
    channels: [{}, { min: '0.2', max: '0.8', gamma: 2, opacity: 'abc' }],
  });
  const [a, b] = p.getState();
  assert.equal(a.min, 0.1);
  assert.equal(a.max, 1);
  assert.ok(Math.abs(a.gamma - 1) < 1e-9);
  assert.ok(Number.isFinite(a.midtone) && a.midtone > a.min && a.midtone < a.max);
  assert.equal(a.denoise_sigma, 2);
  assert.equal(b.min, 0.2);
  assert.equal(b.max, 0.8);
  assert.equal(b.opacity, 0.7);
  assert.ok(Number.isFinite(b.midtone));
}

{
  const p = makePanel({ dimensions: { c: 1 }, channels: [{}] });
  p.setState([{ denoise_sigma: '2' }]);
  assert.equal(p.getState()[0].denoise_sigma, 2);
  p.setState([{ denoise_sigma: 9 }]);
  assert.equal(p.getState()[0].denoise_sigma, 5);
  p.setState([{ denoise_sigma: 'abc' }]);
  assert.equal(p.getState()[0].denoise_sigma, 5, 'a non-number keeps the current value');
  p.setState([{ min: 1, max: 0.2 }]);
  const s = p.getState()[0];
  assert.ok(s.min <= 0.99 && s.max > s.min && s.max <= 1);
}
console.log('ok');
