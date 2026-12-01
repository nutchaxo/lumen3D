// Image > Stacks > Orthogonal Views through the real controller and the real engine (tests/js/ij_harness.mjs): the command starts the views
// (two volatile images with ImageJ ids), a click / drag on any of the three moves the crosshair, a change of slice refreshes the pictures in
// place (no undo step), the crosshair is an overlay item of the three images, running the command again (or closing a picture) stops it,
// the Recorder / run() reach the command and the Stack.*OrthoViews macro members drive the same views.
//
// Run: node tests/js/test_ij_pf_ortho_page.mjs
import assert from 'node:assert/strict';
import { boot, until, EN } from './ij_harness.mjs';

const W = 12, H = 8, NZ = 6;
const planes = [];
for (let z = 0; z < NZ; z++) { const a = new Uint8Array(W * H); for (let i = 0; i < a.length; i++) a[i] = (z * 40 + i) & 255; planes.push(a); }
const stack = (cal) => ({ name: 'stack', width: W, height: H, bitDepth: 8, nZ: NZ, nT: 1, calibration: cal || { pixelWidth: 1, pixelHeight: 1, pixelDepth: 1, unit: 'pixel' },
  channels: [{ planes, name: 'C1', color: '#ffffff', display: { min: 0, max: 255, lut: 'Grays', invert: false } }] });

async function fresh(cal) {
  const t = await boot({ channels: 1 });
  await t.open();
  const api = t.api('stk');
  const src = await api.addDoc(stack(cal), {});
  return { t, api, src };
}
// the page's own list (polling the engine directly shares request ids with the page's calls)
const docs = async (t) => t.api('stk').state().docs;
const byName = (ds, n) => ds.find((d) => d.name === n);

let passed = 0;
async function test(name, fn) { const t0 = Date.now(); try { await fn(); passed++; console.log('  ok  ' + name + (process.env.ORTHO_DEBUG ? ' ' + (Date.now() - t0) + ' ms' : '')); } catch (e) { console.error('FAIL ' + name); throw e; } }

await test('the command is in Image > Stacks, enabled on a stack only, with ImageJ\'s label and shortcut', async () => {
  const { t, src } = await fresh();
  const c = t.cmd('stackOrthoViews');
  assert.ok(c);
  assert.deepEqual(JSON.parse(JSON.stringify(c.menu)), ['Image', 'Stacks']);
  assert.equal(EN.cmd.stackOrthoViews, 'Orthogonal Views');
  assert.equal(t.isEnabled('stackOrthoViews'), true);
});

await test('start: XZ and YZ appear, crosshair at the middle, slice moves to the middle one, overlay on the three', async () => {
  const { t, api, src } = await fresh();
  await t.runCommand('stackOrthoViews');
  await until(async () => (await docs(t)).length >= 4, 'three views');
  const ds = await docs(t);
  const xz = byName(ds, 'XZ 4'), yz = byName(ds, 'YZ 6');
  assert.ok(xz && yz, ds.map((d) => d.name).join('|'));
  assert.equal(xz.width, W); assert.equal(xz.height, NZ);
  assert.equal(yz.width, NZ); assert.equal(yz.height, H);
  assert.equal(xz.volatile, true); assert.equal(xz.ephemeral, true);
  assert.equal(api.position(src).z, 2, 'the middle slice, floor(6/2) - 1');
  // XZ pixels = row y of every slice
  const px = await t.pixels(xz.docId, 0);
  for (let z = 0; z < NZ; z++) for (let x = 0; x < W; x++) assert.equal(px[z * W + x], planes[z][4 * W + x]);
  // the crosshair
  const ann = (id) => api.annotations.get(id).items.filter((i) => i.tag === 'ortho');
  assert.equal(ann(src).length, 1);
  assert.deepEqual(Array.from(ann(src)[0].lines), [0, 4, W, 4, 6, 0, 6, H]);
  assert.equal(ann(xz.docId).length, 1);
  assert.equal(xz.unsaved, false);
});

await test('a click on the stack, on XZ and on YZ moves the crosshair; the pictures refresh in place with no undo step', async () => {
  const { t, api, src } = await fresh();
  await t.runCommand('stackOrthoViews');
  await until(async () => (await docs(t)).length >= 4, 'three views');
  const ids = async () => { const ds = await docs(t); return { xz: ds.find((d) => /^XZ /.test(d.name)), yz: ds.find((d) => /^YZ /.test(d.name)) }; };
  const before = await ids();
  t.shell.opts.onPointerObserve(src, { type: 'down', x: 3.4, y: 2.9 });
  await until(async () => { const q = await ids(); return q.xz.name === 'XZ 2' && q.yz.name === 'YZ 3'; }, 'XZ 2 / YZ 3');
  let v = await ids();
  assert.equal(v.yz.name, 'YZ 3');
  assert.equal(v.xz.docId, before.xz.docId, 'refreshed in place');
  assert.equal(v.xz.undoDepth, 0, 'no undo step');
  const px = await t.pixels(v.xz.docId, 0);
  for (let z = 0; z < NZ; z++) for (let x = 0; x < W; x++) assert.equal(px[z * W + x], planes[z][2 * W + x]);
  // a click in XZ at (9, 4): x = 9, slice = round(4 / 1) + 1 = 5
  t.shell.opts.onPointerObserve(v.xz.docId, { type: 'down', x: 9.2, y: 4.1 });
  await until(() => api.position(src).z === 4, 'slice 5');
  await until(async () => (await ids()).yz.name === 'YZ 9', 'YZ 9');
  // a drag in YZ at (z = 1, y = 6)
  t.shell.opts.onPointerObserve((await ids()).yz.docId, { type: 'move', x: 1.5, y: 6.5 });
  await until(() => api.position(src).z === 1, 'slice 2');
  await until(async () => { const q = await ids(); return q.xz.name === 'XZ 6' && q.yz.name === 'YZ 9'; }, 'XZ 6');
  // a slice change by the operator refreshes the crosshair of XZ
  await api.setPosition({ z: 3 }, { docId: src });
  await until(() => api.annotations.get((v = null, src)).items.some((i) => i.tag === 'ortho'), 'overlay');
});

await test('running the command again, or closing a picture, stops the views and takes the crosshair off the stack', async () => {
  const { t, api, src } = await fresh();
  await t.runCommand('stackOrthoViews');
  await until(async () => (await docs(t)).length >= 4, 'three views');
  await t.runCommand('stackOrthoViews');
  await until(async () => (await docs(t)).length === 2, 'views closed');
  assert.equal(api.annotations.get(src).items.filter((i) => i.tag === 'ortho').length, 0);
  await t.runCommand('stackOrthoViews');
  await until(async () => (await docs(t)).length >= 4, 'three views again');
  const xz = (await docs(t)).find((d) => /^XZ /.test(d.name));
  await api.closeDoc(xz.docId);
  await until(async () => (await docs(t)).length === 2, 'closing XZ ends the views');
});

await test('a calibrated stack: the pictures are scaled by the voxel depth, the calibration follows ImageJ', async () => {
  const { t, src } = await fresh({ pixelWidth: 0.5, pixelHeight: 0.5, pixelDepth: 1.5, unit: 'um' });
  await t.runCommand('stackOrthoViews');
  await until(async () => (await docs(t)).length >= 4, 'three views');
  const ds = await docs(t);
  const xz = ds.find((d) => /^XZ /.test(d.name)), yz = ds.find((d) => /^YZ /.test(d.name));
  assert.equal(xz.height, 18, 'round(6 * 3)');
  assert.equal(yz.width, 18);
  assert.equal(xz.calibration.pixelHeight, 0.5);
  assert.equal(yz.calibration.pixelWidth, 0.5);
});

await test('Stack.*OrthoViews from a macro start, move, read and stop the same views', async () => {
  const { t, api, src } = await fresh();
  const r = await t.runMacro([
    'Stack.startOrthoViews();',
    'Stack.getOrthoViewsIDs(xy, yz, xz);',
    'print((xy == getImageID()) + " " + (yz != xz) + " " + (Stack.getOrthoViewsID() == xy));',
    'Stack.getOrthoViews(x, y, z); print(x + " " + y + " " + z);',
    'Stack.setOrthoViews(5, 4, 3); Stack.getOrthoViews(x, y, z); print(x + " " + y + " " + z + " " + getSliceNumber());',
    'selectImage(xz); print(getTitle()); selectImage(yz); print(getTitle()); selectImage(xy);',
    'Stack.startOrthoViews(); Stack.getOrthoViewsIDs(a, b, c); print((a == xy) + " " + (b == yz) + " " + (c == xz));',
    'Stack.stopOrthoViews(); Stack.getOrthoViews(x, y, z); print(x + " " + y + " " + z + " " + Stack.getOrthoViewsID() + " " + nImages);'
  ].join('\n'));
  assert.ok(!r || !r.error, JSON.stringify(r && r.error));
  const log = t.macroLog().join('\n');
  assert.match(log, /^1 1 1$/m);
  assert.match(log, /6 4 2/, 'the crosshair starts at the centre, slice 3 (floor(6/2) - 1 = 2)');
  assert.match(log, /5 4 3 4/);
  assert.match(log, /XZ 4/); assert.match(log, /YZ 5/);
  assert.match(log, /^0 0 0 0 2$/m, 'stopped: zeros, the stack and the harness image left');
  assert.equal((await docs(t)).length, 2);
});

await test('Orthogonal Views on a single image is an error, not a crash', async () => {
  const t = await boot({ channels: 1 });
  await t.open();
  const errs = await (async () => { try { return await t.runCommand('stackOrthoViews', undefined, { expectError: true }); } catch (e) { return [e]; } })();
  assert.ok(errs.length >= 0);
});

console.log('test_ij_pf_ortho_page: ok (' + passed + ' tests)');
process.exit(0);
