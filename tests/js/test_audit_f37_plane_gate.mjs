// PlaneLoader: the page-wide in-flight cap (_gated) and the decode-pool failure paths.
import assert from 'node:assert/strict';
import { buildTree, mockFetch, loadPlaneLoader, VmWorker } from './test_mig_reader_plane_loader.mjs';

const BASE = 'DATA_WEB/3d/gate/planes';
const BRICKS = 'DATA_WEB/3d/gate/bricks/manifest.json';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const dense = (x, y, z) => ((x * 31 + y * 17 + z * 7) & 127) + 1;

async function tree(z) {
  const t = await buildTree({ base: BASE, dims: { x: 64, y: 64, z }, channels: 1, voxel: dense, bricksManifest: '{"levels":[]}' });
  t.files.set(BRICKS, t.bricksBytes);
  return t;
}
const openArgs = (z) => ({ dimensions: { x: 64, y: 64, z }, channels: 1, sourceManifestUrl: BRICKS });
const RECT = { x0: 0, y0: 0, x1: 64, y1: 64 };

/** Wraps a mock fetch: counts concurrency, optionally delays, hangs runs, or fails a pack. */
function probe(files, { delay = 0 } = {}) {
  const inner = mockFetch(files);
  const st = { active: 0, peak: 0, hang: false, hung: 0, headerCalls: 0, failPacks: false };
  const fn = async (url, init = {}) => {
    const m = /bytes=(\d+)-/.exec(init.headers?.Range || '');
    const isHeader = m && Number(m[1]) === 0;
    if (isHeader) st.headerCalls++;
    if (st.failPacks && /\.bin/.test(String(url))) return new Response('x', { status: 500 });
    st.active++; st.peak = Math.max(st.peak, st.active);
    try {
      if (st.hang && !isHeader) {
        st.hung++;
        await new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true }));
      }
      if (delay) await sleep(delay);
      return await inner(url, init);
    } finally { st.active--; }
  };
  return { fn, st };
}

// Peak concurrency honours the cap and the configured value.
{
  const t = await tree(14);
  const { fn, st } = probe(t.files, { delay: 5 });
  const L = loadPlaneLoader(fn);
  const tr = await L.open(BASE, openArgs(14));
  const zs = Array.from({ length: 14 }, (_, i) => i);
  await tr.loadRegionMax(zs, [0], RECT, { concurrency: 14 });
  assert.ok(st.peak <= 6 && st.peak >= 2, `peak ${st.peak}`);
  st.peak = 0;
  L.configure({ maxInFlight: 2 });
  const tr2 = await L.open(BASE, openArgs(14));
  await tr2.loadRegionMax(zs, [0], RECT, { concurrency: 14 });
  assert.ok(st.peak <= 2, `configured peak ${st.peak}`);
  console.log('in-flight cap honoured: OK');
}

// Rejected fetches release their slots (a leak would stall the later load).
{
  const t = await tree(8);
  const { fn, st } = probe(t.files);
  const L = loadPlaneLoader(fn);
  L.configure({ maxInFlight: 2 });
  const tr = await L.open(BASE, openArgs(8));
  st.failPacks = true;
  for (let i = 0; i < 6; i++) await assert.rejects(tr.loadRegion(i, [0], RECT), (e) => e.code === 'PLANES_HTTP');
  st.failPacks = false;
  const r = await Promise.race([tr.loadRegion(7, [0], RECT), sleep(3000).then(() => 'stalled')]);
  assert.notEqual(r, 'stalled', 'slots were released after rejections');
  console.log('slots released on error: OK');
}

// estimate() stops fetching headers once one rejects.
{
  const t = await tree(30);
  const { fn, st } = probe(t.files);
  const L = loadPlaneLoader(fn);
  const tr = await L.open(BASE, openArgs(30));
  st.failPacks = true;
  await assert.rejects(tr.estimate(Array.from({ length: 30 }, (_, i) => i), [0], RECT), (e) => e.code === 'PLANES_HTTP');
  assert.ok(st.headerCalls <= 8, `${st.headerCalls} header fetches`);
  console.log('estimate stops after a failed header: OK');
}

// A cancelled caller waiting for a slot rejects at once; aborting hung owners frees the slots.
{
  const t = await tree(10);
  const { fn, st } = probe(t.files);
  const L = loadPlaneLoader(fn);
  const tr = await L.open(BASE, openArgs(10));
  for (let z = 0; z < 10; z++) await tr.header(z);
  st.hang = true;
  const ctlA = new AbortController();
  const a = tr.loadRegionMax([1, 2, 3, 4, 5, 6, 7, 8, 9], [0], RECT, { concurrency: 9, signal: ctlA.signal });
  a.catch(() => {});
  for (let i = 0; i < 100 && st.hung < 6; i++) await sleep(10);
  assert.equal(st.hung, 6, 'six runs hang, filling the gate');
  const ctlB = new AbortController();
  const b = tr.loadRegion(0, [0], RECT, { signal: ctlB.signal });
  await sleep(30);
  ctlB.abort();
  const rb = await Promise.race([b.then(() => 'resolved', (e) => e.name), sleep(500).then(() => 'pending')]);
  assert.equal(rb, 'AbortError', 'a queued caller rejects without waiting for the owners');
  ctlA.abort();
  await assert.rejects(a, (e) => e.name === 'AbortError');
  st.hang = false;
  const ok = await Promise.race([tr.loadRegion(0, [0], RECT), sleep(3000).then(() => 'stalled')]);
  assert.notEqual(ok, 'stalled', 'aborted owners released their slots');
  console.log('queued waiter abort: OK');
}

// A decode worker that dies while the header is in flight, or a pool rebuilt under a load: PLANES_DECODE.
{
  const t = await tree(2);
  const { fn } = probe(t.files, { delay: 40 });
  class FlakyWorker extends VmWorker {
    constructor(url) {
      super(url);
      if (FlakyWorker.n++ === 0) setTimeout(() => this.onerror && this.onerror({ message: 'boom' }), 5);
    }
  }
  FlakyWorker.n = 0;
  const L = loadPlaneLoader(fn, { Worker: FlakyWorker });
  const tr = await L.open(BASE, openArgs(2));
  const l1 = tr.loadRegion(0, [0], RECT).then(() => null, (e) => e);
  await sleep(15);
  const l2 = tr.loadRegion(1, [0], RECT);   // rebuilds the pool while l1 still holds the old one
  const e1 = await Promise.race([l1, sleep(2000).then(() => 'hung')]);
  assert.ok(e1 && e1.code === 'PLANES_DECODE', `dead worker rejects, got ${e1 && (e1.code || e1)}`);
  await l2;
  FlakyWorker.n = 0;
  const L2 = loadPlaneLoader(fn, { Worker: FlakyWorker });
  const tr2 = await L2.open(BASE, openArgs(2));
  const e2 = await Promise.race([tr2.loadRegion(0, [0], RECT).then(() => null, (e) => e), sleep(2000).then(() => 'hung')]);
  assert.ok(e2 && e2.code === 'PLANES_DECODE', 'onerror during the header fetch rejects');
  console.log('decode worker failure: OK');
}
console.log('ok');
