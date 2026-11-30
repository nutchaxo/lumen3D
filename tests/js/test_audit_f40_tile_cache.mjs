// m005 tile cache is scoped per prepared job; m006 probe ignores a missing CompressionStream.
// Run: node tests/js/test_audit_f40_tile_cache.mjs
import assert from 'node:assert/strict';
import { loadModule } from './harness.mjs';

const streams = {
  CompressionStream: globalThis.CompressionStream, DecompressionStream: globalThis.DecompressionStream,
  Blob: globalThis.Blob, Response: globalThis.Response,
};
const PlaneCodec = loadModule('js/core/plane-codec.js', 'PlaneCodec', streams);
const handlers = loadModule('js/migrations/m005-matrix.js', 'LumenMigrationHandlers', { ...streams, PlaneCodec, BigInt });
const H5 = handlers['m005-matrix'];
const I = H5._internals;

const run = [{ rel: 'planes/z00000.bin', start: 10, end: 14 }];
const ioOf = (byte) => ({ readRels: async (rs) => rs.map((r) => new Uint8Array(r.end - r.start).fill(byte)) });

const a = await H5.prepare({ datasetBase: 'a' });
const b = await H5.prepare({ datasetBase: 'b' });
assert.notEqual(a.scope, b.scope);
const ra = await I.readRuns(ioOf(1), run, () => true, a.scope);
const rb = await I.readRuns(ioOf(2), run, () => true, b.scope);
assert.equal(ra.data[0][0], 1);
assert.equal(rb.data[0][0], 2, 'second dataset must not get the first one\'s tile');
const again = await I.readRuns(ioOf(9), run, () => true, b.scope);
assert.equal(again.data[0][0], 2, 'same scope still hits the cache');
assert.equal(again.bytesIn, 0);

const H6 = loadModule('js/migrations/m006-q30.js', 'LumenMigrationHandlers', {
  LumenMigrationHandlers: { 'm005-matrix': { probe: async () => ({ available: false, reasons: ['no_compression_stream'] }) } },
})['m006-q30'];
assert.deepEqual(JSON.parse(JSON.stringify(await H6.probe())), { available: true, reasons: [] });
const H6b = loadModule('js/migrations/m006-q30.js', 'LumenMigrationHandlers', {
  LumenMigrationHandlers: { 'm005-matrix': { probe: async () => ({ available: false, reasons: ['no_compression_stream', 'no_webp_lossy_encode'] }) } },
})['m006-q30'];
const r = await H6b.probe();
assert.equal(r.available, false);
assert.deepEqual(Array.from(r.reasons), ['no_webp_lossy_encode']);
console.log('ok');
