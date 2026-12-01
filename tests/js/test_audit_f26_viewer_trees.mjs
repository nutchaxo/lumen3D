// viewer.js keeps one CutStore (the mount on screen), at most four planes/mips trees,
// and a closing progress notice never clears the bar of a later pass.
// Run: node tests/js/test_audit_f26_viewer_trees.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './harness.mjs';

const src = readFileSync(path.join(ROOT, 'js/pages/viewer.js'), 'utf8').replace(/\r\n/g, '\n');
function lift(name) {
  const m = src.match(new RegExp(`\\n  (?:async )?function ${name}\\([^\\n]*\\) \\{\\n[\\s\\S]*?\\n  \\}\\n`));
  assert.ok(m, `${name} must be defined at module level in viewer.js`);
  return m[0];
}

// Cut trees
{
  let base = 'bricks/t000';
  const manifest = { schema: 'iribhm-bricks-v6' };
  const BrickLoader = { getManifest: () => manifest, getBasePath: () => base };
  const CutStore = { open: (b, m) => ({ base: b, manifest: m }) };
  const body = `const _cutTrees = new Map();
    function _brickTreeBaseOnScreen() { return null; }
    ${lift('_cutTreeOnScreen')}
    return { open: _cutTreeOnScreen, cache: _cutTrees };`;
  const api = new Function('BrickLoader', 'CutStore', body)(BrickLoader, CutStore);
  for (const b of ['bricks/t000', 'bricks/t001', 'bricks/t002']) { base = b; assert.equal(api.open().base, b); }
  assert.deepEqual([...api.cache.keys()], ['bricks/t002'], 'only the mount on screen keeps a store');
}

// Plane trees
{
  let frame = 0;
  const PlaneLoader = { open: async (b) => ({ b }), openMips: async (b) => ({ b }) };
  const body = `const _planeTrees = new Map();
    const _basePath = 'D'; const datasetMeta = { formatVersion: 3 };
    function _planesBaseOnScreen() { return 'D/planes/t' + frame; }
    ${lift('_planesTreeOnScreen')}
    ${lift('_mipsTreeOnScreen')}
    return { planes: _planesTreeOnScreen, mips: _mipsTreeOnScreen, cache: _planeTrees, set: (f) => { frame = f; } };`;
  const api = new Function('PlaneLoader', 'frame', body.replace('frame = f', 'frame = f'))(PlaneLoader, 0);
  const dims = { x: 64, y: 64, z: 64, channels: 1 };
  for (let f = 0; f < 6; f++) { api.set(f); await api.planes(dims); await api.mips(dims); }
  assert.ok(api.cache.size <= 4, `planes/mips cache capped (${api.cache.size})`);
}

// Delayed progress clear
{
  const calls = [];
  const timers = [];
  const StudioEditor = { setLoadProgress: (v, s) => calls.push(v) };
  const body = `let _studioProgressClearTimer = null;
    ${lift('_cancelStudioProgressClear')}
    ${lift('_clearStudioProgressLater')}
    return { later: _clearStudioProgressLater, cancel: _cancelStudioProgressClear };`;
  const api = new Function('StudioEditor', 'setTimeout', 'clearTimeout', body)(
    StudioEditor,
    (fn) => { const t = { fn, live: true }; timers.push(t); return t; },
    (t) => { if (t) t.live = false; });
  api.later({ token: 1 }, 8000);
  api.cancel();
  for (const t of timers) if (t.live) t.fn();
  assert.equal(calls.length, 0, 'a cancelled notice never clears a newer bar');
  api.later({ token: 1 }, 8000);
  for (const t of timers) if (t.live) t.fn();
  assert.equal(calls.length, 1, 'an uncancelled notice clears');
}
console.log('viewer.js trees and progress notice: OK');
