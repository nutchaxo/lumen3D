// Studio input handling (js/components/studio-editor.js): pinned on the source because
// the full module needs a browser realm (see test_studio_audit_fixes.mjs for the vm one).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './harness.mjs';

const src = readFileSync(path.join(ROOT, 'js/components/studio-editor.js'), 'utf8').replace(/\r\n/g, '\n');
const body = (name) => {
  const i = src.indexOf(`function ${name}(`);
  assert.ok(i > 0, name);
  const j = src.indexOf('\n  function ', i + 1);
  return src.slice(i, j);
};

assert.match(body('_drawDraft'), /_drawing\.mode !== 'draw'/, 'shape drafts are drawn while dragging');
assert.match(src, /addEventListener\('pointercancel', _onPointerCancel\)/);
assert.match(body('_onPointerCancel'), /_abandonPointerAction\(\)/);
assert.doesNotMatch(body('_onPointerCancel'), /_layerFromDraft|_pushLayer/);
assert.match(src, /addEventListener\('blur', _onWindowBlur\)/);
assert.match(body('_onWindowBlur'), /_spaceDown = false/);
const wheel = body('_onWheel');
assert.ok(wheel.indexOf('!dy') > 0 && wheel.indexOf('!dy') < wheel.indexOf('preventDefault'), 'zero-delta wheel returns first');
assert.match(body('_recolourNonRawSlice'), /windowForRect/);
assert.match(body('_openNow'), /_composeRaw\(sliceResult\.raw, _seedChannelState\(sliceResult\), scratch\)/);
assert.match(body('_openNow'), /finally \{ scratch\.width = 0; scratch\.height = 0; \}/);
console.log('ok');
