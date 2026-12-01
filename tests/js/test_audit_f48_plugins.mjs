// toggle-grid state validation, split-view pane boot ordering, tracking-charts neighbour keys.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { loadModule } from './harness.mjs';

const THREE = createRequire(import.meta.url)('../../js/vendor/three.min.js');

function capture(rel, extra) {
  let plugin = null;
  const PluginRegistry = { implement: (_id, obj) => { plugin = obj; }, syncToolbarButton() {} };
  loadModule(rel, 'F48None', { PluginRegistry, ...extra });
  return plugin;
}

// toggle-grid
{
  const modes = [];
  const g = capture('js/modules/tools/toggle-grid/index.js', { VolumeViewer: { setGridMode: m => modes.push(m) } });
  g.init({});
  for (const bad of [-1, NaN, 1.5, '1', null]) g.setState({ gridMode: bad });
  assert.equal(modes.length, 0);
  assert.equal(g.getState().gridMode, 0);
  g.setState({ gridMode: 4 });
  assert.equal(g.getState().gridMode, 1);
}

// split-view: a target change before PANEL_READY is not posted, PANEL_READY applies it
{
  const posted = [];
  const win = { postMessage: (m) => posted.push(m) };
  const frame = { contentWindow: win, addEventListener() {}, set src(v) {} };
  const tag = { textContent: '' };
  const pane = { className: '', append() {}, querySelector: () => tag, remove() {} };
  const document = {
    createElement: t => (t === 'iframe' ? frame : t === 'div' ? pane : {}),
  };
  const Utils = { formatStage: s => s, datasetPage: () => '2d.html', trustedTargetOrigin: () => 'o', isTrustedMessageOrigin: () => true };
  const v = capture('js/modules/tools/split-view/index.js', {
    document, Utils, window: { addEventListener() {} }, requestAnimationFrame: () => 1, cancelAnimationFrame() {},
  });
  const coll = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
  v._ctx = {
    i18n: { t: k => k },
    dataset: { getCollection: () => coll, getId: () => 'x' },
    ui: { getStage: () => ({ parentElement: { insertBefore() {} } }), scheduleResize() {}, escapeHtml: s => s, createIcons() {} },
    viewer: { getPhysicalView: () => null },
  };
  v._ui = { section: {}, body: { innerHTML: '', querySelector: () => ({ addEventListener() {} }) } };
  v._openPane('a');
  v._openPane('b');
  assert.equal(posted.filter(m => m.type === 'WM_OPEN_DATASET').length, 0);
  v._handleMessage({ source: win, data: { type: 'PANEL_READY', id: 'a' } });
  const open = posted.filter(m => m.type === 'WM_OPEN_DATASET');
  assert.equal(open.length, 1);
  assert.equal(open[0].id, 'b');
  v._openPane('a');
  assert.equal(posted.filter(m => m.type === 'WM_OPEN_DATASET').length, 2);

  // The pane's own prev/next moves it to another photograph, then a language switch
  // makes it announce itself again: the target must not be pushed back.
  v._handleMessage({ source: win, data: { type: 'PANEL_DATASET', id: 'c' } });
  v._handleMessage({ source: win, data: { type: 'PANEL_READY', id: 'c' } });
  assert.equal(posted.filter(m => m.type === 'WM_OPEN_DATASET').length, 2);
  assert.equal(v._paneShownId, 'c');
}

// tracking-charts: neighbour counts with negative coordinates
{
  const pts = [[-1, -1, -1], [-1.2, -1, -1], [5, 5, 5], [5.1, 5, 5], [5.2, 5, 5]];
  const T = {
    getData: () => ({ frameCount: 1, regionNames: ['r'], regionColors: ['#fff'], timepoints: [0], regionIdx: new Uint8Array(5) }),
    getOptions: () => ({ neighborThresholdUm: 0.5 }),
    cellsAt: () => [0, 1, 2, 3, 4],
    positionUm: (c, f, o, out) => { out[0] = pts[c][0]; out[1] = pts[c][1]; out[2] = pts[c][2]; return out; },
  };
  const t = capture('js/modules/tools/tracking-charts/index.js', { window: {} });
  t._T = T;
  const rows = t.series('neighbors');
  // pair: 1+1, triple: 2+2+2
  assert.ok(Math.abs(rows[0].y[0] - 8 / 5) < 1e-9, String(rows[0].y[0]));
}
// orientation-axes: drag ownership, calibration-mode position, drag teardown
{
  const listeners = {};
  const win = {
    addEventListener: (t, f) => { (listeners[t] = listeners[t] || []).push(f); },
    removeEventListener: (t, f) => { listeners[t] = (listeners[t] || []).filter(x => x !== f); },
  };
  const fire = (t, ev) => (listeners[t] || []).slice().forEach(f => f(ev));
  const counts = { capture: 0, release: 0, lock: 0 };
  const canvas = {
    style: {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
    addEventListener: (t, f) => { (listeners['canvas:' + t] = listeners['canvas:' + t] || []).push(f); },
    removeEventListener: (t, f) => { listeners['canvas:' + t] = (listeners['canvas:' + t] || []).filter(x => x !== f); },
    setPointerCapture() { counts.capture++; },
    releasePointerCapture() { counts.release++; },
  };
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 0, 3);
  camera.updateMatrixWorld(true);
  const scene = new THREE.Scene();
  const cube = new THREE.Object3D();
  cube.position.set(0, 0, 0);
  cube.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
  const stubCanvasCtx = { measureText: () => ({ width: 10 }), fillText() {} };
  const document = { createElement: () => ({ width: 0, height: 0, getContext: () => stubCanvasCtx }) };
  const p = capture('js/modules/tools/orientation-axes/index.js', {
    THREE, window: win, document,
    requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    Utils: { isTrustedMessageOrigin: () => true },
    VolumeViewer: { triggerRender() {}, getVolumeObject: () => cube },
  });
  p.init({
    dataset: { getMeta: () => ({ orientationAxes: { hidden: ['V', 'D'] } }) },
    viewer: {
      getRenderer: () => ({ domElement: canvas }), getCamera: () => camera, getScene: () => scene,
      setRotationLocked() { counts.lock++; },
    },
  });
  const down = () => {
    const ev = { clientX: 50, clientY: 50, pointerId: 7, stopped: 0, prevented: 0,
      stopImmediatePropagation() { this.stopped++; }, preventDefault() { this.prevented++; } };
    listeners['canvas:pointerdown'].forEach(f => f(ev));
    return ev;
  };
  const arm = () => {
    p.activate();
    p._update();
    p._group.updateMatrixWorld(true);
  };

  // (1) a press on the sphere is the gizmo's alone
  arm();
  counts.capture = counts.release = 0;
  const ev = down();
  assert.equal(p._isDragging, true);
  assert.equal(ev.stopped, 1);
  assert.equal(ev.prevented, 1);
  assert.equal(counts.lock, 0);
  assert.equal(counts.capture, 1);
  fire('pointerup', {});
  assert.equal(p._isDragging, false);
  assert.equal(counts.release, 1);
  p.activate();

  // (2) a drag in calibration mode keeps its world position once the mode ends
  p._customPos = false;
  p._onMessage({ data: { type: 'CALIBRATE_ORIENTATION_START' }, origin: 'o', source: win });
  assert.equal(p._visible, true);
  cube.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
  p._update();
  p._group.updateMatrixWorld(true);
  down();
  assert.equal(p._isDragging, true);
  fire('pointermove', { clientX: 70, clientY: 40 });
  p._update();
  const inCalibration = p._group.position.clone();
  assert.ok(inCalibration.distanceTo(new THREE.Vector3(0, 0, 0)) > 1e-3, 'the drag moved the gizmo');
  fire('pointerup', {});
  p._onMessage({ data: { type: 'CALIBRATE_ORIENTATION_STOP' }, origin: 'o', source: win });
  p._update();
  assert.ok(p._group.position.distanceTo(inCalibration) < 1e-9, 'no jump when calibration ends');

  // (3) cancel, reset and dispose all end a drag and release the pointer
  for (const end of [() => fire('pointercancel', {}), () => p.reset(), () => p.dispose()]) {
    if (!p._visible) arm();
    p._group.updateMatrixWorld(true);
    p._group.position.set(0, 0, 0);
    cube.position.set(0, 0, 0);
    p._customPos = false;
    p._calibrationMode = false;
    p._update();
    p._group.updateMatrixWorld(true);
    counts.release = 0;
    down();
    assert.equal(p._isDragging, true);
    end();
    assert.equal(p._isDragging, false);
    assert.equal(counts.release, 1);
    assert.equal(canvas.style.cursor, '');
  }
}

console.log('audit f48 plugins: OK');
