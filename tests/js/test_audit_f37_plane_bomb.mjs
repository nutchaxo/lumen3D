// decodePngGray bounds its inflated output and checks the expected size before inflating.
import assert from 'node:assert/strict';
import { loadModule } from './harness.mjs';

const PC = loadModule('js/core/plane-codec.js', 'PlaneCodec', {
  CompressionStream, DecompressionStream, Blob, Response,
});

const w = 16, h = 16;
const good = await PC.encodePngGray(w, h, new Uint8Array(w * h).fill(7));
const ok = await PC.decodePngGray(good, { width: w, height: h });
assert.equal(ok.width, w);
assert.equal(ok.height, h);
assert.equal(ok.data.length, w * h);
assert.ok(ok.data.every((v) => v === 7));

await assert.rejects(PC.decodePngGray(good, { width: 15, height: 16 }), /expected size/);

// Same IHDR, but the IDAT inflates to 10x the declared size.
const big = await PC.encodePngGray(w, h * 10, new Uint8Array(w * h * 10));
const bytes = Buffer.from(good);
const bigIdat = Buffer.from(big);
const idatOf = (b) => { let p = 8; while (p < b.length) { const l = b.readUInt32BE(p); if (b.toString('latin1', p + 4, p + 8) === 'IDAT') return b.subarray(p, p + 12 + l); p += 12 + l; } };
const a = idatOf(bytes), b = idatOf(bigIdat);
const forged = Buffer.concat([bytes.subarray(0, bytes.indexOf(a)), b, bytes.subarray(bytes.indexOf(a) + a.length)]);
await assert.rejects(PC.decodePngGray(forged), /exceeds the image size/);
console.log('ok');
