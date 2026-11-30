// Structural guards of js/pages/viewer.js: boot failure stays an error for the Compare host,
// the frame on screen is queued behind another frame's load, SYNC_TIME honours a windowed
// sender, v5/v6 adjacent frames are warmed, the Studio native pass dies with its GPU context.
//
// Run: node tests/js/test_audit_f26_viewer_a.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './harness.mjs';

const src = readFileSync(path.join(ROOT, 'js/pages/viewer.js'), 'utf8').replace(/\r/g, '');
const fn = (name) => {
  const i = src.indexOf(`function ${name}(`);
  assert.ok(i > 0, `${name} exists`);
  return src.slice(i, i + 6000);
};

// A rejected boot load: PANEL_ERROR, never PANEL_READY, until a volume lands.
assert.match(src, /_bootLoadFailed = \{ message: _loadErrorText\(err\)\.text \}/);
assert.match(fn('_postPanelReady').slice(0, 500), /_bootLoadFailed && !_hasMountedVolume\(\)[\s\S]*PANEL_ERROR[\s\S]*return;/);
assert.match(src, /_currentTimepoint = t;\s*if \(_bootLoadFailed\) \{\s*_bootLoadFailed = null;\s*if \(_isInitialized\) _postPanelReady\(\);/);

// Requesting the frame on screen while another loads queues it; only the in-flight target is dropped.
assert.match(fn('_requestTimepoint'), /_tpPending = \(_tpTarget !== null && _tpTarget\.frame === frame && !remount\) \? null/);

// SYNC_TIME: a windowed sender aligns by fraction even with equal counts.
assert.match(src, /theirs !== mine \|\| _timeRange\.active \|\| data\.active === true/);

// Adjacent preload of a v5/v6 timelapse goes through the per-frame manifest and the display column.
const pre = fn('_scheduleAdjacentPreload');
assert.match(pre, /_isV5BrickManifest\(\)/);
assert.match(pre, /selectBrickManifest\?\.\(_brickManifest, frame\)/);
assert.match(pre, /prefetchPacks\?\.\(dir, transport, lod, 0, 8, column\)/);

// Studio native pass: context loss aborts it; the atlas is budgeted after evicting cached frames.
assert.match(src, /VolumeViewer\.onContextLost\?\.\(\(\) => \{\s*_gpuLossCount\+\+;[\s\S]*?_cancelNativeSlice\(false\);/);
assert.match(src, /lossAtPassStart/);
assert.match(src, /VolumeViewer\.reserveGpuFor\?\.\(plan \? plan\.bytes : 0\)/);
assert.match(src, /\.\.\.\(budgetBytes !== null \? \{ budgetBytes \} : \{\}\)/);
console.log('ok test_audit_f26_viewer_a');
