// SVRManager.max3DTextureSize reads the GL limit three.js does not expose.
// Run: node tests/js/test_audit_f38_max3d.mjs
import assert from 'node:assert/strict';
import { loadModule } from './harness.mjs';

const SVRManager = loadModule('js/core/svr-manager.js', 'SVRManager', {
  THREE: {}, window: {}, document: {}, console: { warn() {}, log() {}, error() {} },
});

const glWith = (value) => ({ MAX_3D_TEXTURE_SIZE: 0x8073, getParameter: (p) => (p === 0x8073 ? value : undefined) });
const rendererWith = (gl, caps) => ({ capabilities: caps || {}, getContext: () => gl });

assert.equal(SVRManager.max3DTextureSize(rendererWith(glWith(512))), 512);
assert.equal(SVRManager.max3DTextureSize(rendererWith(glWith(undefined))), 2048);
assert.equal(SVRManager.max3DTextureSize(rendererWith(glWith(0))), 2048);
assert.equal(SVRManager.max3DTextureSize(rendererWith(glWith(512), { max3DTextureSize: 1024 })), 1024);
assert.equal(SVRManager.max3DTextureSize({}), 2048);
assert.equal(SVRManager.maxPageDim(rendererWith(glWith(512))), 512);
assert.equal(SVRManager.gpuInfo(rendererWith(glWith(1024))).max3D, 1024);
console.log('ok');
