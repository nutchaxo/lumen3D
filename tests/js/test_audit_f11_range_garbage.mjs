// A host whose range answers are all unparseable multipart must cost a bounded number
// of requests: the runs end up on the whole pack, never on the same request again.
//
// Run: node tests/js/test_audit_f11_range_garbage.mjs
import assert from 'node:assert/strict';
import { loadModule } from './harness.mjs';


const BS = 64;
// Objects built inside the module's vm realm carry that realm's prototypes: compare as plain data.
const plain = (o) => JSON.parse(JSON.stringify(o));
const BRICK = BS * BS * BS;
const NX = 20;

// Two packs of NX bricks each (a row per pack), raw-u8 bricks of BRICK bytes, laid
// end to end; brick (bx, by) is byte-filled with (bx + 10 * by) & 0xFF.
function makeWorld() {
  const packs = { 'lod0/c0/pack_00.bin': new Uint8Array(NX * BRICK), 'lod0/c0/pack_01.bin': new Uint8Array(NX * BRICK) };
  const brickToPack = {};
  const chunks = [];
  for (let by = 0; by < 2; by++) {
    const url = `lod0/c0/pack_0${by}.bin`;
    for (let bx = 0; bx < NX; bx++) {
      packs[url].fill((bx + 10 * by) & 0xFF, bx * BRICK, (bx + 1) * BRICK);
      brickToPack[`lod0/c0/x${String(bx).padStart(3, '0')}_y${String(by).padStart(3, '0')}_z000.webp`] = { url, offset: bx * BRICK, length: BRICK };
      chunks.push({ id: `0_${by}_${bx}` });
    }
  }
  return { packs, brickToPack, chunks };
}

function makeLoader(world, { rangeStatus = 206 } = {}) {
  const requests = [];
  const fetchImpl = async (url, init = {}) => {
    const rel = String(url).split('/bricks/')[1].split('?')[0];
    const pack = world.packs[rel];
    if (!pack) return { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) };
    const range = init.headers?.Range || null;
    requests.push({ rel, range });
    if (range) {
      if (rangeStatus === 'nolength' && range.includes(',')) {
        // 206 with neither a multipart type nor a Content-Range, and the wrong length
        return { ok: true, status: 206, headers: { get: () => null }, arrayBuffer: async () => new Uint8Array(1000).buffer };
      }
      if (rangeStatus === 'nolength') {
        const [lo, hi] = range.slice(6).split('-').map(Number);
        return { ok: true, status: 206, headers: { get: () => null }, arrayBuffer: async () => pack.buffer.slice(lo, hi + 1) };
      }
      if (rangeStatus === 'garbage' && !range.includes(',')) {
        const [lo, hi] = range.slice(6).split('-').map(Number);
        return { ok: true, status: 206, headers: { get: () => null }, arrayBuffer: async () => pack.buffer.slice(lo, hi + 1) };
      }
      if (rangeStatus === 'garbage') {
        return {
          ok: true, status: 206,
          headers: { get: (n) => (String(n).toLowerCase() === 'content-type' ? 'multipart/byteranges; boundary=zz' : null) },
          arrayBuffer: async () => new TextEncoder().encode('not a multipart body').buffer,
        };
      }
      if (rangeStatus === 206) {
        const [lo, hi] = range.slice(6).split('-').map(Number);
        return { ok: true, status: 206, arrayBuffer: async () => pack.buffer.slice(lo, hi + 1) };
      }
      if (rangeStatus === 200) return { ok: true, status: 200, arrayBuffer: async () => pack.buffer.slice(0) };
      return { ok: false, status: rangeStatus, arrayBuffer: async () => new ArrayBuffer(0) };
    }
    return { ok: true, status: 200, arrayBuffer: async () => pack.buffer.slice(0) };
  };
  const BL = loadModule('js/core/brick-loader.js', 'BrickLoader', {
    document: { createElement: () => ({ getContext: () => ({}) }) },
    navigator: { hardwareConcurrency: 2 },
    performance: { now: () => Date.now() },
    window: {},
    AbortController: globalThis.AbortController,
    DOMException: globalThis.DOMException,
    fetch: fetchImpl,
  });
  BL.configure({ multiRange: 'on' });
  BL.init('DATA_WEB/3d/R/bricks', {
    levels: [{ level: 0, dimensions: { x: NX * BS, y: 2 * BS, z: BS }, brickSize: BS, chunks: world.chunks }],
    channels: 1,
    brickTransport: { encoding: 'raw-u8', mode: 'packs', packSize: NX, brickToPack: world.brickToPack },
  });
  return { BL, requests };
}


const task = (bx, by) => ({ lod: 0, channel: 0, bx, by, bz: 0 });
for (const mode of ['garbage', 'nolength']) {
  const world = makeWorld();
  const { BL, requests } = makeLoader(world, { rangeStatus: mode });
  const rows = [];
  await BL.loadBrickTasks([task(1, 0), task(3, 0), task(5, 0), task(2, 1), task(4, 1), task(6, 1)],
    { byteRanges: true, cacheResults: false, streamOnly: true, concurrency: 4, onBrickLoaded: (r) => rows.push(r) });
  assert.equal(rows.length, 6, `${mode}: every brick still delivered`);
  for (const r of rows) assert.equal(r.data[0], (r.bx + 10 * r.by) & 0xFF, `${mode}: right bytes`);
  assert.ok(requests.length < 20, `${mode}: bounded requests, got ${requests.length}`);
  assert.ok(requests.some(q => q.range && q.range.includes(',')), `${mode}: a multi-range request was sent`);
  const merged = requests.some(q => {
    if (!q.range || q.range.includes(',')) return false;
    const [lo, hi] = q.range.slice(6).split('-').map(Number);
    return hi - lo + 1 > BRICK;
  });
  assert.ok(merged, `${mode}: the runs were retried as a merged bytes=a-b span`);
  console.log(`${mode} multipart bounded (${requests.length} requests): OK`);
}
