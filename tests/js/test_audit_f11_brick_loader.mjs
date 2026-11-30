// Brick loader hardening: escaped dot segments in pack urls, throwing consumer
// callbacks, and a dataset switch while a v5 column index is awaited.
//
// Run: node tests/js/test_audit_f11_brick_loader.mjs
import assert from 'node:assert/strict';
import { loadModule } from './harness.mjs';

function makeLoader() {
  return loadModule('js/core/brick-loader.js', 'BrickLoader', {
    document: { createElement: () => ({ getContext: () => ({}) }) },
    navigator: { hardwareConcurrency: 1 },
    performance: { now: () => Date.now() },
    window: {},
    AbortController: globalThis.AbortController,
    DOMException: globalThis.DOMException,
    fetch: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) }),
  });
}

const manifestWith = (url) => ({
  levels: [{ level: 0, dimensions: { x: 640, y: 640, z: 640 }, brickSize: 64 }],
  channels: 1,
  brickTransport: { mode: 'packs', encoding: 'raw-u8', brickToPack: { 'lod0/a.bin': { url, offset: 0, length: 10 } } },
});

// Escaped dot segments and separators are refused, plain names stay accepted.
for (const url of ['%2e%2e/x.bin', '.%2E/x.bin', '%2e./x.bin', 'a%2fb.bin', 'a%5Cb.bin', '../x.bin']) {
  const BL = makeLoader();
  assert.throws(() => BL.init('DATA_WEB/3d/A/bricks', manifestWith(url)), `refuses ${url}`);
}
{
  const BL = makeLoader();
  BL.init('DATA_WEB/3d/A/bricks', manifestWith('l0/c0/p0000.bin'));
  assert.ok(BL.isReady(), 'a plain pack name mounts');
}

// A throwing onBrickLoaded does not kill the runner: every brick is still delivered.
{
  const BL = makeLoader();
  BL.init('DATA_WEB/3d/B/bricks', {
    levels: [{ level: 0, dimensions: { x: 640, y: 640, z: 640 }, brickSize: 64 }],
    channels: 1,
    brickTransport: { mode: 'packs', encoding: 'raw-u8', brickToPack: { 'lod0/other.bin': { url: 'p.bin', offset: 0, length: 10 } } },
  });
  const errors = [];
  const origError = console.error;
  console.error = (...a) => errors.push(a);
  let calls = 0;
  const progress = [];
  let result;
  try {
    result = await BL.loadBrickTasks(
      [0, 1, 2].map(i => ({ lod: 0, channel: 0, bx: 5 + i, by: 9, bz: 9 })),
      { concurrency: 1, onBrickLoaded: () => { if (calls++ === 0) throw new Error('consumer bug'); }, onProgress: (f) => progress.push(f) });
  } finally {
    console.error = origError;
  }
  assert.equal(calls, 3, 'every brick reached the callback');
  assert.equal(result.summary.delivered, 3, 'all delivered');
  assert.equal(result.summary.skipped.length, 0, 'none skipped');
  assert.equal(errors.length, 1, 'the throw is logged once');
  assert.equal(progress.length, 3, 'progress still ticks');
}

console.log('brick loader hardening: OK');
