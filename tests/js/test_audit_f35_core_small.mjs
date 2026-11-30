// Small core fixes: display preset lookup, numeric stage filter, readRegion duplicate channels,
// CutStore whole-pack LRU.
import assert from 'node:assert/strict';
import { loadModule } from './harness.mjs';

// DisplayPresets: inherited keys fall back to dark.
{
  const D = loadModule('js/core/display-presets.js', 'DisplayPresets', {});
  for (const k of ['constructor', '__proto__', 'toString', 'valueOf', 42, null]) {
    const r = D.resolve(k);
    assert.equal(r.id, 'dark', String(k));
    assert.equal(r.color, '#000000');
  }
  assert.equal(D.resolve('paper').id, 'paper');
}

// Catalog: a numeric stage is filterable and not duplicated.
{
  const Catalog = loadModule('js/core/catalog.js', 'Catalog', {
    fetch: async () => ({ ok: true, status: 200, json: async () => [
      { id: '3d/a', type: '3d', name: 'A', stage: 8.5 }, { id: '3d/b', type: '3d', name: 'B', stage: 'E85' }, { id: '3d/c', type: '3d', name: 'C', stage: '8.5' }] })
  });
  await Catalog.load();
  assert.equal(Catalog.filter({ stage: '8.5' }).map(d => d.id).sort().join(','), '3d/a,3d/c');
  assert.equal(Catalog.getStages().length, 2);
}

// DataAccess.readRegion: a channel asked twice is filled in both slots.
{
  const BS = 64;
  const BL = {
    isReady: () => true,
    getLevelInfo: () => ({ dims: { x: 64, y: 64, z: 64 } }),
    getFormat: () => ({ apron: 0 }),
    hasBrick: () => true,
    getManifest: () => ({}),
    async loadBrickTasks(tasks, opts) {
      for (const t of tasks) {
        const r = t.region;
        opts.onBrickLoaded({ bx: t.bx, by: t.by, bz: t.bz, channel: t.channel, data: new Uint8Array((r.x1 - r.x0) * (r.y1 - r.y0) * (r.z1 - r.z0)).fill(7 + t.channel) });
      }
      return Object.assign(new Map(), { summary: { failed: [], cancelled: false } });
    }
  };
  const DA = loadModule('js/core/data-access.js', 'DataAccess', { BrickLoader: BL });
  const box = { x0: 0, x1: 4, y0: 0, y1: 4, z0: 0, z1: 2 };
  const r = await DA.readRegion(box, [1, 1]);
  assert.equal(r.data.length, 2);
  assert.ok(r.data[0].every(v => v === 8) && r.data[1].every(v => v === 8));
  const v = await DA.valueAt({ x: 1, y: 1, z: 1 }, [0, 0]);
  assert.deepEqual(v, [7, 7]);
  await assert.rejects(DA.readRegion(box, [1.5]), { code: 'BAD_ARGS' });
  void BS;
}

// CutStore: whole bodies are bounded.
{
  const fetchImpl = async (url) => {
    const n = Number(/p(\d+)\.bin/.exec(url)[1]);
    const body = new Uint8Array(32).fill(n);
    return { ok: true, status: 200, headers: { get: () => null }, arrayBuffer: async () => body.buffer };
  };
  const CS = loadModule('js/core/cut-store.js', 'CutStore', { fetch: fetchImpl, URL, Blob: globalThis.Blob, AbortController: globalThis.AbortController });
  const tree = CS.open('B/bricks', { schema: 'iribhm-bricks-v5', levels: [{ level: 0, dimensions: { x: 64, y: 64, z: 64 } }], index: { columns: {}, cuts: [] } });
  for (let i = 0; i < 6; i++) {
    const got = await tree.readRange(`xz/p${i}.bin`, 2, 6);
    assert.deepEqual(Array.from(got), [i, i, i, i]);
  }
  assert.ok(tree.wholeCount() <= 4, `whole bodies kept: ${tree.wholeCount()}`);
  const again = await tree.readRange('xz/p0.bin', 0, 2);
  assert.deepEqual(Array.from(again), [0, 0]);
  tree.release();
  assert.equal(tree.wholeCount(), 0);
}
console.log('audit f35 core small: OK');
