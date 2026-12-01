// ij-view.js / ij-layout.js window layout of the finish phase (FINISH.md §1 package PB): floating windows never cover the menu bar and the
// toolbar (a top inset in create, move, drag, reflow and for stored positions, the size applied before the clamp), panels that fill their
// window (floating({ fill }) / the macro panels' CSS), the blank title placeholder, the tool icon language of ImageJ's tool bar.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fakeDom, loadView } from './ij_view_fake_dom.mjs';
import { loadModule, ROOT } from './harness.mjs';

let n = 0;
const dom = fakeDom();
const { IJWindows, IJViewPure: P, IJToolIcon } = loadView(dom);

// ── clampWindowPos with a top inset ──
{
  const deq = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b);
  deq(P.clampWindowPos(100, 10, 300, 200, 1000, 700), { x: 100, y: 10 });
  deq(P.clampWindowPos(100, 10, 300, 200, 1000, 700, 24, 64), { x: 100, y: 64 }, 'never above the inset');
  deq(P.clampWindowPos(100, -500, 300, 200, 1000, 700, 24, 64), { x: 100, y: 64 });
  deq(P.clampWindowPos(100, 5000, 300, 200, 1000, 700, 24, 64), { x: 100, y: 676 });
  deq(P.clampWindowPos(100, 5000, 300, 200, 1000, 40, 24, 64), { x: 100, y: 64 }, 'a root shorter than the inset still keeps the title bar below it');
  n++;
}

// ── floating windows: created, dragged, moved, restored from storage and re-fitted below the inset ──
{
  const root = new dom.FEl('div', dom.doc);
  root.clientWidth = 1000; root.clientHeight = 700;
  dom.doc.body.appendChild(root);
  let inset = 64;
  const W = IJWindows.create({ root, t: (k, fb) => fb, topInset: () => inset });
  const content = new dom.FEl('div', dom.doc);
  const a = W.floating({ id: 'rec', title: 'Recorder', content, x: 40, y: 0 });
  assert.equal(a.el.style.top, '64px', 'created at y 0: pushed below the menu bar + toolbar');
  const bar = dom.byClass(a.el, 'ij-window-title')[0];
  bar.fire('pointerdown', { clientX: 50, clientY: 70, pointerId: 1 });
  bar.fire('pointermove', { clientX: 50, clientY: -300, pointerId: 1 });
  bar.fire('pointerup', { clientX: 50, clientY: -300, pointerId: 1 });
  assert.equal(a.el.style.top, '64px', 'a drag stops at the inset');
  a.move(40, 10);
  assert.equal(a.el.style.top, '64px', 'move() too');
  // a stored position from before (y 5): restored below the inset
  dom.storage.set('lumen3d.ij.win.log', JSON.stringify({ x: 30, y: 5, w: 400, h: 300 }));
  const b = W.floating({ id: 'log', title: 'Log', content: new dom.FEl('div', dom.doc) });
  assert.equal(b.el.style.top, '64px', 'a stored position is clamped');
  assert.equal(b.el.style.height, '300px');
  // a taller stored size than the room below the inset is cut to it, before the position is clamped
  dom.storage.set('lumen3d.ij.win.big', JSON.stringify({ x: 30, y: 600, w: 400, h: 690 }));
  const c = W.floating({ id: 'big', title: 'Big', content: new dom.FEl('div', dom.doc) });
  assert.equal(c.el.style.height, '636px', 'height ≤ root − inset');
  assert.ok(parseFloat(c.el.style.top) >= 64);
  // spec.height is applied before the clamp; spec.fill marks a panel that fills its window
  const d = W.floating({ id: 'ed', title: 'Editor', content: new dom.FEl('div', dom.doc), x: 10, y: 650, height: 400, fill: true, persist: false });
  assert.equal(d.el.style.height, '400px');
  assert.ok(d.el.classList.contains('ij-window--fill'));
  // the toolbar grows (a narrower window wraps it): reflow pushes every window down
  inset = 120;
  W.reflow();
  for (const w of [a, b, c, d]) assert.ok(parseFloat(w.el.style.top) >= 120, w.id + ' re-fitted');
  W.destroy();
  n++;
}

// ── the shell passes its menu bar + toolbar height as the inset ──
{
  const src = fs.readFileSync(path.join(ROOT, 'js', 'modules', 'studio', 'advanced-studio', 'ij-view.js'), 'utf8');
  assert.match(src, /IJWindows\.create\(\{ root: shell, t: opts\.t, focusTarget: \(\) => focusTargetEl\(\),\s*topInset: \(\) => \{/, 'IJShell gives its windows the inset');
  n++;
}

// ── macro panels fill their window (ij-style.css) ──
{
  const css = fs.readFileSync(path.join(ROOT, 'js', 'modules', 'studio', 'advanced-studio', 'ij-style.css'), 'utf8');
  for (const cls of ['ij-mac-editor', 'ij-mac-logwin', 'ij-mac-errwin', 'ij-mac-textwin', 'ij-mac-rec', 'ij-mac-startup', 'ij-mac-batch']) assert.ok(css.includes('.' + cls), cls);
  assert.match(css, /\.ij-window--fill > \.ij-window-content,\s*\.ij-window-content:has\(> \.ij-panel-ext > :is\(\.ij-mac-editor/, 'the window content is a flex column for them');
  assert.match(css, /grid-template-rows: minmax\(0, 1fr\)/, 'the extension panel gives its one row the room left');
  n++;
}

// ── blank titles: a placeholder in the tabs, the exact title kept ──
{
  const L = loadModule('js/modules/studio/advanced-studio/ij-layout.js', 'IJLayoutPure', { IJViewPure: P });
  assert.equal(L.isBlankTitle(' '), true);
  assert.equal(L.isBlankTitle(''), true);
  assert.equal(L.isBlankTitle('\t'), true);
  assert.equal(L.isBlankTitle(' a '), false);
  const src = fs.readFileSync(path.join(ROOT, 'js', 'modules', 'studio', 'advanced-studio', 'ij-layout.js'), 'utf8');
  assert.match(src, /node\.textContent = blank \? t\('view\.untitled', 'Untitled'\)/);
  n++;
}

// ── the tool icon language (ij.gui.Toolbar.drawIcon of 1.54p) ──
{
  const ops = (code) => JSON.parse(JSON.stringify(IJToolIcon.parse(code)));
  assert.deepEqual(ops('C037R0aa5'), [{ op: 'color', rgb: [0, 48, 112] }, { op: 'rect', x: 0, y: 10, w: 10, h: 5 }]);
  assert.deepEqual(ops('C037R'), [{ op: 'color', rgb: [0, 48, 112] }], 'a command letter in the last position is never drawn: Toolbar stops first');
  assert.deepEqual(ops('C037R00ffL0ff0 '), [{ op: 'color', rgb: [0, 48, 112] }, { op: 'rect', x: 0, y: 0, w: 15, h: 15 }, { op: 'line', x1: 0, y1: 15, x2: 15, y2: 0 }]);
  assert.deepEqual(ops('B33F0044C123D11x'), [{ op: 'fillRect', x: 3, y: 3, w: 4, h: 4 }, { op: 'color', foreground: true }, { op: 'dot', x: 4, y: 4 }]);
  assert.deepEqual(ops('P11ff1f0H0088f8800x'), [{ op: 'polyline', points: [[1, 1], [15, 15], [1, 15]] }, { op: 'fillPolygon', points: [[0, 0], [8, 8], [15, 8], [8, 0]] }]);
  assert.deepEqual(ops('T0b11Ax'), [{ op: 'text', x: -2, y: 11, size: 12, text: 'A' }]);
  assert.deepEqual(ops('Cfffo4466 '), [{ op: 'color', rgb: [240, 240, 240] }, { op: 'fillOval', x: 4, y: 4, w: 6, h: 6 }]);
  assert.deepEqual(ops('icon:foo.png'), []);
  const c = IJToolIcon.render('C900F0088 ', { size: 32, document: dom.doc });
  assert.equal(c.width, 32); assert.equal(c.height, 32);
  n++;
}

console.log('test_ij_view: ok (' + n + ' groups)');
