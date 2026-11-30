// Brick loader: a pre-aborted batch leaves its group alone, a cancelled batch does not
// sit out its retry back-off, and a v5 level voxelSize must be positive.
//
// Run: node tests/js/test_audit_f11_brick_loader_cancel.mjs
import assert from 'node:assert/strict';
import { loadModule } from './harness.mjs';

function makeLoader(fetchImpl) {
  return loadModule('js/core/brick-loader.js', 'BrickLoader', {
    document: { createElement: () => ({ getContext: () => ({}) }) },
    navigator: { hardwareConcurrency: 1 },
    performance: { now: () => Date.now() },
    window: {},
    crypto: globalThis.crypto,
    AbortController: globalThis.AbortController,
    DOMException: globalThis.DOMException,
    fetch: fetchImpl || (async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) })),
  });
}

const manifest = () => ({
  levels: [{ level: 0, dimensions: { x: 640, y: 640, z: 640 }, brickSize: 64 }],
  channels: 1,
  brickTransport: { mode: 'packs', encoding: 'raw-u8', brickToPack: Object.fromEntries([0, 1].map(i => [`lod0/c0/x${String(5 + i).padStart(3, '0')}_y009_z009.webp`, { url: 'p.bin', offset: 0, length: 10 }])) },
});
const task = (i) => ({ lod: 0, channel: 0, bx: 5 + i, by: 9, bz: 9 });

// A pre-aborted call is cancelled at once and does not supersede the running batch of its group.
{
  let release;
  const gate = new Promise(r => { release = r; });
  const BL = makeLoader(async () => { await gate; throw new Error('network'); });
  BL.init('DATA_WEB/3d/A/bricks', manifest());
  const running = BL.loadBrickTasks([task(0)], { group: 'g' });
  await new Promise(r => setTimeout(r, 10));
  const ac = new AbortController();
  ac.abort();
  const res = await BL.loadBrickTasks([task(1)], { group: 'g', signal: ac.signal });
  assert.equal(res.summary.cancelled, true, 'the pre-aborted call is cancelled');
  assert.equal(res.summary.skipped.length, 1);
  let settled = false;
  running.then(() => { settled = true; });
  await new Promise(r => setTimeout(r, 10));
  assert.equal(settled, false, 'the running batch of the group was not superseded');
  BL.cancelGroup('g');
  release();
  const r2 = await running;
  assert.equal(r2.summary.cancelled, true);
}

// A cancellation during the retry back-off ends the batch well before the back-off.
{
  let calls = 0;
  const BL = makeLoader(async () => { calls++; throw new Error('network'); });
  BL.init('DATA_WEB/3d/B/bricks', manifest());
  const p = BL.loadBrickTasks([task(0)], { group: 'h' });
  await new Promise(r => setTimeout(r, 100));
  const t0 = Date.now();
  BL.cancelGroup('h');
  const res = await p;
  assert.ok(Date.now() - t0 < 300, 'resolved without waiting out the back-off');
  assert.equal(res.summary.cancelled, true);
  assert.ok(calls >= 1);
}

// v5 level voxelSize: absent is accepted, zero / non-numeric refused.
{
  const BL = makeLoader();
  const m = {
    schema: 'iribhm-bricks-v5', version: 5, formatVersion: 5, channels: 1, brickSize: 64, apron: 1,
    levels: [{ level: 0, target: 'native', dimensions: { x: 64, y: 64, z: 4 }, voxelSize: { x: 0.5, y: 0.5, z: 2 }, gridSize: { x: 1, y: 1, z: 1 }, brickCount: 1 }],
    columns: [{ id: 'll', codec: 'webp-lossless', mosaic: 'grid66', maxError: 0 }],
    index: { columns: { ll: { url: 'index/ll.bin', bytes: 1, sha256: 'a'.repeat(64) } }, cuts: [] },
    timepoints: null, histograms: []
  };
  BL._validateManifest(JSON.parse(JSON.stringify(m)));
  const noVs = JSON.parse(JSON.stringify(m)); delete noVs.levels[0].voxelSize;
  BL._validateManifest(noVs);
  for (const vs of [{ x: 0, y: 1, z: 1 }, { x: '1', y: 1, z: 1 }, 5]) {
    const bad = JSON.parse(JSON.stringify(m)); bad.levels[0].voxelSize = vs;
    assert.throws(() => BL._validateManifest(bad), /voxelSize/, 'refuses ' + JSON.stringify(vs));
  }
}
console.log('audit f11 brick loader cancel: OK');
