/* ij-proc-fft.js — package P-fft (wave 3): the Process › FFT family and Analyze › Directionality.
 *
 * Loaded on the page AND in the worker (ij-worker.js loads it in its own try/catch). Pure: no DOM, no engine
 * globals; the operations are registered with IJOpRegistry.define(name, spec) (ij-core.js).
 *
 *   fft                newdoc   ij.plugin.FFT.run("fft"): "FFT of <name>" (8-bit power spectrum) and/or "PS of <name>" (32-bit raw)
 *   inverseFft         newdoc   ij.plugin.FFT.run("inverse") + doMasking: the power spectrum, edited, masks the transform
 *   bandpass           pixel    ij.plugin.filter.FFTFilter.filter (whole; the selection's bounding rectangle only)
 *   bandpassFilter     newdoc   the "Display filter" image of FFTFilter.filterLargeSmall (an op of this package beyond the frozen table)
 *   swapQuadrants      pixel    ij.plugin.FFT.swapQuadrants (square images)
 *   directionality     compute  Fourier components / Local gradient orientation (Liu 1991), Gaussian fit of the histogram
 *
 * Reference: ImageJ 1.54p (public domain), FHT.java / FFT.java / FFTFilter.java, ported line by line. Every Java float
 * operation is rounded to float (Math.fround) exactly where Java rounds it: a double + - * / of two floats rounded once
 * to float is the correctly rounded float result, so only NESTED expressions need an explicit fround per operation.
 * The Fast Hartley Transform (Bracewell 1986, Arlo Reeves' NIH Image code) was released to the public domain by
 * Stanford in 1995.
 *
 * Directionality is NOT a port: the plugin (Fiji, GPL) was only run. It follows Liu (1991) and the public description of
 * the method and is calibrated against tests/fixtures/ij-wave3/fiji/directionality/gratings.json (see the DIRECTIONALITY
 * section for what is measured and what is a choice).
 *
 * Determinism: no clock, no random number; the band size never matters (these operations take the whole image).
 */
(function (root) {
  'use strict';
  const fround = Math.fround;
  const R = root.IJOpRegistry;

  function ijError(code, message) { const e = new Error(message || code); e.code = code; return e; }

  // Java (int) of a double: NaN -> 0, saturating, truncating toward zero.
  function d2i(x) {
    if (x !== x) return 0;
    if (x >= 2147483647) return 2147483647;
    if (x <= -2147483648) return -2147483648;
    return x < 0 ? Math.ceil(x) : Math.floor(x);
  }
  const bytesOf = (bd) => (bd === 8 ? 1 : bd === 16 ? 2 : 4);
  const ctorOf = (bd) => (bd === 8 ? Uint8Array : bd === 16 ? Uint16Array : Float32Array);
  const isNum = (v) => typeof v === 'number' && isFinite(v);

  // Largest padded side the package accepts (PLAN-wave3 §0: memory cap, ImageJ's own limit is 65536 — FFT.java:344).
  const MAX_PADDED = 8192;

  // A cooperative loop: `hooks.check()` / `hooks.tick(f)` about every STEP_WORK elementary operations, counted, never timed.
  const noHooks = { check() {}, tick() {} };
  const STEP_WORK = 1 << 19;
  // Cooperative cancellation of a synchronous loop: check() once per STEP_WORK elements, counted by index (never timed).
  const stepCheck = (h, i) => { if ((i & (STEP_WORK - 1)) === STEP_WORK - 1) h.check(); };
  const hooksOf = (io, key) => (io ? { check: () => io.check(), tick: (f) => io.tick(Math.min(1, Math.max(0, f)), key) } : noHooks);

  // ======================================================================================================
  // FHT — ij/process/FHT.java
  // ======================================================================================================
  const tableCache = new Map();

  /* makeSinCosTables / makeBitReverseTable (FHT.java:211-229, 386-392). The angle is accumulated, as Java does
   * ("theta += dTheta"), and rounded to float when stored. */
  function fhtTables(maxN) {
    let T = tableCache.get(maxN);
    if (T) return T;
    const n = maxN >> 2;
    const C = new Float32Array(n), S = new Float32Array(n);
    let theta = 0.0;
    const dTheta = 2.0 * Math.PI / maxN;
    for (let i = 0; i < n; i++) { C[i] = Math.cos(theta); S[i] = Math.sin(theta); theta += dTheta; }
    let nLog2 = 31;
    while (!(maxN & (1 << nLog2))) nLog2--;
    const bitrev = new Int32Array(maxN);
    for (let i = 0; i < maxN; i++) {
      let temp = 0;
      for (let b = 0; b <= nLog2; b++) if (i & (1 << b)) temp |= (1 << (nLog2 - b - 1));
      bitrev[i] = temp;
    }
    T = { n: maxN, C, S, bitrev, log2: nLog2 };
    if (tableCache.size > 8) tableCache.clear();
    tableCache.set(maxN, T);
    return T;
  }

  /* FHT.dfht3 (FHT.java:278-350): the optimised 1D FHT of x[base .. base+maxN). `tmp` = scratch of maxN floats.
   * "rt1 = x[Ad2]*C + x[Ad4]*S" is evaluated in float: each product and the sum are rounded. */
  function dfht3(x, base, inverse, maxN, T, tmp) {
    const C = T.C, S = T.S, bitrev = T.bitrev, Nlog2 = T.log2;
    for (let i = 0; i < maxN; i++) tmp[i] = x[base + bitrev[i]];
    for (let i = 0; i < maxN; i++) x[base + i] = tmp[i];
    let gpSize = 2;
    let numGps = maxN >> 2;
    for (let gpNum = 0; gpNum < numGps; gpNum++) {
      const Ad1 = base + gpNum * 4, Ad2 = Ad1 + 1, Ad3 = Ad1 + gpSize, Ad4 = Ad2 + gpSize;
      const rt1 = x[Ad1] + x[Ad2];   // a + b
      const rt2 = x[Ad1] - x[Ad2];   // a - b
      const rt3 = x[Ad3] + x[Ad4];   // c + d
      const rt4 = x[Ad3] - x[Ad4];   // c - d
      // each is a float (a Float32Array store rounds it); the double sums below add two floats once
      const f1 = fround(rt1), f2 = fround(rt2), f3 = fround(rt3), f4 = fround(rt4);
      x[Ad1] = f1 + f3;
      x[Ad2] = f2 + f4;
      x[Ad3] = f1 - f3;
      x[Ad4] = f2 - f4;
    }
    if (Nlog2 > 2) {
      gpSize = 4;
      let numBfs = 2;
      numGps = numGps >> 1;
      for (let stage = 2; stage < Nlog2; stage++) {
        for (let gpNum = 0; gpNum < numGps; gpNum++) {
          const Ad0 = gpNum * gpSize * 2;
          let Ad1 = base + Ad0, Ad2 = Ad1 + gpSize, Ad3 = Ad1 + (gpSize >> 1), Ad4 = Ad3 + gpSize;
          let rt1 = x[Ad1];
          x[Ad1] = x[Ad1] + x[Ad2];
          x[Ad2] = rt1 - x[Ad2];
          rt1 = x[Ad3];
          x[Ad3] = x[Ad3] + x[Ad4];
          x[Ad4] = rt1 - x[Ad4];
          for (let bfNum = 1; bfNum < numBfs; bfNum++) {
            Ad1 = bfNum + Ad0 + base;
            Ad2 = Ad1 + gpSize;
            Ad3 = gpSize - bfNum + Ad0 + base;
            Ad4 = Ad3 + gpSize;
            const CSAd = bfNum * numGps;
            const cs = C[CSAd], sn = S[CSAd];
            const x2 = x[Ad2], x4 = x[Ad4];
            rt1 = fround(fround(x2 * cs) + fround(x4 * sn));
            const rt2 = fround(fround(x4 * cs) - fround(x2 * sn));
            x[Ad2] = x[Ad1] - rt1;
            x[Ad1] = x[Ad1] + rt1;
            x[Ad4] = x[Ad3] + rt2;
            x[Ad3] = x[Ad3] - rt2;
          }
        }
        gpSize *= 2;
        numBfs *= 2;
        numGps = numGps >> 1;
      }
    }
    if (inverse) for (let i = 0; i < maxN; i++) x[base + i] = x[base + i] / maxN;
  }

  // FHT.transposeR: a pure permutation, done in 32 x 32 tiles (the order of the swaps cannot change the result); the
  // caller's check() runs between rows of tiles so Cancel is heard on a 8192 x 8192 image too.
  async function transpose(x, n, hooks) {
    const B = 32;
    const rowsPerStep = Math.max(1, Math.floor(STEP_WORK / (n * B)));
    for (let r0 = 0, k = 0; r0 < n; r0 += B, k++) {
      for (let c0 = r0; c0 < n; c0 += B) {
        const rEnd = Math.min(n, r0 + B), cEnd = Math.min(n, c0 + B);
        for (let r = r0; r < rEnd; r++) {
          for (let c = (c0 === r0 ? r + 1 : c0); c < cEnd; c++) {
            const a = r * n + c, b = c * n + r;
            const t = x[a]; x[a] = x[b]; x[b] = t;
          }
        }
      }
      if (hooks && (k + 1) % rowsPerStep === 0) hooks.check();
    }
  }

  /* FHT.rc2DFHT (FHT.java:232-263): rows, transpose, rows, transpose, then Bracewell's correction
   * "E = ((A + D) - (B + C)) / 2" on the four mirrored samples. Async only to give the caller a chance to
   * check / tick (every STEP_WORK elements); the arithmetic is the same as the Java one. */
  async function rc2DFHT(x, inverse, n, hooks) {
    const h = hooks || noHooks;
    const T = fhtTables(n);
    const tmp = new Float32Array(n);
    const rowsPerStep = Math.max(1, Math.floor(STEP_WORK / (n * Math.max(1, T.log2))));
    for (let row = 0; row < n; row++) {
      dfht3(x, row * n, inverse, n, T, tmp);
      if ((row + 1) % rowsPerStep === 0) { h.check(); await h.tick(0.4 * (row + 1) / n); }
    }
    await transpose(x, n, h);
    for (let row = 0; row < n; row++) {
      dfht3(x, row * n, inverse, n, T, tmp);
      if ((row + 1) % rowsPerStep === 0) { h.check(); await h.tick(0.4 + 0.3 * (row + 1) / n); }
    }
    await transpose(x, n, h);
    h.check();
    await h.tick(0.75);
    const half = n >> 1;
    for (let row = 0; row <= half; row++) {
      const mRow = (n - row) % n;
      for (let col = 0; col <= half; col++) {
        const mCol = (n - col) % n;
        const iA = row * n + col, iB = mRow * n + col, iC = row * n + mCol, iD = mRow * n + mCol;
        const A = x[iA], B = x[iB], C = x[iC], D = x[iD];
        const E = fround(fround(fround(A + D) - fround(B + C)) / 2);
        x[iA] = A - E;
        x[iB] = B + E;
        x[iC] = C + E;
        x[iD] = D - E;
      }
      if ((row + 1) % Math.max(1, Math.floor(STEP_WORK / n)) === 0) { h.check(); await h.tick(0.75 + 0.25 * row / (half + 1)); }
    }
  }

  /* FFT.swapQuadrants(ImageProcessor) (FFT.java:458-477), generic typed array: size = width/2 (integer division);
   * quadrants 1 <-> 3 and 2 <-> 4. ImageJ crops the two quadrants of a pair and inserts each in the other's place; the
   * four windows never overlap, so the same result is four element exchanges. The last row and column of an odd image
   * (not part of any window) are not touched, as in ImageJ. Returns a new array unless `inPlace`. */
  function swapQuadrants(data, width, height, inPlace, hooks) {
    const hk = hooks || noHooks;
    const out = inPlace ? data : data.slice();
    const size = width >> 1;
    for (let y = 0; y < size && y + size < height; y++) {
      stepCheck(hk, y * size + size - 1);
      const o1 = y * width, o2 = (y + size) * width;
      for (let x = 0; x < size; x++) {
        let t = out[o1 + x]; out[o1 + x] = out[o2 + x + size]; out[o2 + x + size] = t;            // top left <-> bottom right
        t = out[o1 + x + size]; out[o1 + x + size] = out[o2 + x]; out[o2 + x] = t;                // top right <-> bottom left
      }
    }
    return out;
  }

  /* FHT.getPowerSpectrum (FHT.java:401-446) and getRawPowerSpectrum (:449-457).
   *   fht2ps:  ps = (sqr(fht[i]) + sqr(fht[l]))/2f, l = ((maxN-row)%maxN)*maxN + (maxN-c)%maxN       (float)
   *   "max = (float)Math.log(max); min = (float)Math.log(min); if (Float.isNaN(min) || max-min>50) min = max - 50;
   *    scale = (float)(253.999/(max-min));  r = ((float)Math.log(r)-min)*scale;  ps = (byte)(r+1f)"  (1..254)
   * The raw spectrum (32-bit, unswapped) is returned too: the 8-bit one is `ps8` already swapped. */
  async function powerSpectrum(fht, n, hooks) {
    const h = hooks || noHooks;
    const fps = new Float32Array(n * n);
    let min = 3.4028234663852886e38; // Float.MAX_VALUE
    let max = 1.401298464324817e-45; // Float.MIN_VALUE (the smallest POSITIVE float)
    const rowsPerStep = Math.max(1, Math.floor(STEP_WORK / n));
    for (let row = 0; row < n; row++) {
      const base = row * n;
      const rowL = ((n - row) % n) * n;
      for (let c = 0; c < n; c++) {
        const a = fht[base + c], b = fht[rowL + ((n - c) % n)];
        const r = fround(fround(fround(a * a) + fround(b * b)) / 2);
        fps[base + c] = r;
        if (r < min) min = r;
        if (r > max) max = r;
      }
      if ((row + 1) % rowsPerStep === 0) { h.check(); await h.tick(0.3 * (row + 1) / n); }
    }
    max = fround(Math.log(max));
    min = fround(Math.log(min));
    if (min !== min || fround(max - min) > 50) min = fround(max - 50);
    const scale = fround(253.999 / fround(max - min));
    const ps = new Uint8Array(n * n);
    for (let row = 0; row < n; row++) {
      const base = row * n;
      for (let c = 0; c < n; c++) {
        let r = fround(fround(fround(Math.log(fps[base + c])) - min) * scale);
        if (r !== r || r < 0) r = 0;
        ps[base + c] = d2i(fround(r + 1));
      }
      if ((row + 1) % rowsPerStep === 0) { h.check(); await h.tick(0.3 + 0.3 * (row + 1) / n); }
    }
    swapQuadrants(ps, n, n, true);
    return { ps8: ps, fps };
  }

  /* The mean of the 8-bit power spectrum (what FFT stores as `powerSpectrumMean = ps.getStats().mean`) without building
   * the spectrum: the same float arithmetic as powerSpectrum(), two passes (extremes, then the bytes' sum). */
  function powerSpectrumMean(fht, n, hooks) {
    const h = hooks || noHooks;
    const sq = (v) => fround(v * v);
    let min = 3.4028234663852886e38, max = 1.401298464324817e-45;
    const at = (row, c) => fround(fround(sq(fht[row * n + c]) + sq(fht[((n - row) % n) * n + ((n - c) % n)])) / 2);
    for (let row = 0; row < n; row++) {
      for (let c = 0; c < n; c++) { const r = at(row, c); if (r < min) min = r; if (r > max) max = r; }
      stepCheck(h, row * n + n - 1);
    }
    max = fround(Math.log(max));
    min = fround(Math.log(min));
    if (min !== min || fround(max - min) > 50) min = fround(max - 50);
    const scale = fround(253.999 / fround(max - min));
    let sum = 0;
    for (let row = 0; row < n; row++) {
      for (let c = 0; c < n; c++) {
        let r = fround(fround(fround(Math.log(at(row, c))) - min) * scale);
        if (r !== r || r < 0) r = 0;
        sum += d2i(fround(r + 1));
      }
      stepCheck(h, row * n + n - 1);
    }
    return sum / (n * n);
  }

  // ======================================================================================================
  // FFT — ij/plugin/FFT.java
  // ======================================================================================================

  // The mean ImageStatistics.getStatistics(ip, MEAN, null) reports: exact integer sums for 8 / 16 bits, a double
  // running sum in row-major order for floats (FloatStatistics.getStatistics: "sum += v").
  function meanOf(data, bitDepth, hooks) {
    const h = hooks || noHooks;
    const n = data.length;
    if (bitDepth === 32) {
      let sum = 0;
      for (let i = 0; i < n; i++) { const v = data[i]; if (v >= -3.4028234663852886e38 && v <= 3.4028234663852886e38) sum += v; stepCheck(h, i); }
      let cnt = 0;
      for (let i = 0; i < n; i++) { const v = data[i]; if (v >= -3.4028234663852886e38 && v <= 3.4028234663852886e38) cnt++; stepCheck(h, i); }
      return sum / cnt;
    }
    let sum = 0;
    for (let i = 0; i < n; i++) { sum += data[i]; stepCheck(h, i); }
    return sum / n;
  }

  /* FFT.pad (FFT.java:332-356): "i = 2; while (i<maxN) i *= 2; if (i==maxN && w==h) no padding; ...
   * stats = getStatistics(ip, MEAN); ip2 = ip.createProcessor(maxN, maxN); ip2.setValue(stats.mean); ip2.fill();
   * ip2.insert(ip, 0, 0)". setValue truncates the mean on 8 and 16 bits (`fgColor = (int)value`, clamped), a float
   * processor keeps (float)value. Returns { side, padded, data: Float32Array(side*side) } (the FHT constructor's
   * convertToFloat). */
  function padToFloat(src, w, h, bitDepth, hooks) {
    const hk = hooks || noHooks;
    const maxN0 = Math.max(w, h);
    let side = 2;
    while (side < maxN0) side *= 2;
    if (side === maxN0 && w === h) {
      const data = new Float32Array(src.length);
      for (let i = 0; i < src.length; i++) { data[i] = src[i]; stepCheck(hk, i); }
      return { side, padded: false, data };
    }
    const mean = meanOf(src, bitDepth, hk);
    let fill;
    if (bitDepth === 32) fill = fround(mean);
    else { fill = d2i(mean); const top = bitDepth === 8 ? 255 : 65535; if (fill < 0) fill = 0; if (fill > top) fill = top; }
    const data = new Float32Array(side * side);
    data.fill(fill);
    for (let y = 0; y < h; y++) { const so = y * w, d0 = y * side; for (let x = 0; x < w; x++) data[d0 + x] = src[so + x]; stepCheck(hk, y * w + w - 1); }
    return { side, padded: true, data };
  }

  const cropRect = (data, W, rect) => {
    if (rect.x === 0 && rect.y === 0 && rect.w === W && data.length === rect.w * rect.h) return data;
    const out = new data.constructor(rect.w * rect.h);
    for (let y = 0; y < rect.h; y++) { const o = (rect.y + y) * W + rect.x; out.set(data.subarray(o, o + rect.w), y * rect.w); }
    return out;
  };

  // Two 32-bit lanes (FNV-1a over the words, and a position-weighted sum) of the values of an array: a source that
  // was edited since its transform has another one. Floats are read bit for bit.
  function fingerprint(data, bitDepth, hooks) {
    const h = hooks || noHooks;
    let a = 0x811c9dc5 | 0, b = 0;
    const n = data.length;
    const words = bitDepth === 32 ? new Uint32Array(data.buffer, data.byteOffset, n) : data;
    for (let i = 0; i < n; i++) {
      const v = words[i] | 0;
      a = Math.imul(a ^ v, 0x01000193);
      b = (b + Math.imul(v ^ (i + 1), 0x9e3779b1)) | 0;
      stepCheck(h, i);
    }
    return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0') + ':' + n + ':' + bitDepth;
  }

  /* FFT.doForwardTransform's transform of one image plane: crop (done by the caller), pad, FHT.transform().
   *   src      the plane, bitDepth 8 / 16 / 32, w x h
   * returns { fht, side, padded, origW, origH } with origW/origH = w, h. Refuses a padded side above MAX_PADDED. */
  async function forwardFht(src, w, h, bitDepth, hooks) {
    let side = 2;
    while (side < Math.max(w, h)) side *= 2;
    if (side > MAX_PADDED) throw ijError('IJ_FFT_TOO_LARGE', 'padded side ' + side + ' exceeds ' + MAX_PADDED);
    const p = padToFloat(src, w, h, bitDepth, hooks);
    await rc2DFHT(p.data, false, p.side, hooks);
    return { fht: p.data, side: p.side, padded: p.padded, origW: w, origH: h };
  }

  /* FFT.changeValuesAndSymmetrize (FFT.java:402-416) and smooth (:421-448), on a byte image n x n. */
  function changeValuesAndSymmetrize(pixels, n, v1, v2) {
    for (let i = 0; i < pixels.length; i++) {
      if (pixels[i] === v1) {            // the pixel has been edited for pass or filter: its symmetry-equivalent too
        if (i % n === 0) { if (i > 0) pixels[n * n - i] = v1; }        // left edge
        else if (i < n) pixels[n - i] = v1;                            // top edge
        else pixels[n * (n + 1) - i] = v1;                             // no edge
      } else pixels[i] = v2;                                            // reset all other pixel values
    }
  }
  function smooth(pixels, n, hooks) {
    const h = hooks || noHooks;
    const pixels2 = pixels.slice();
    const iMinus = new Int32Array(n), iPlus = new Int32Array(n);
    for (let i = 0; i < n; i++) { iMinus[i] = (i - 1 + n) % n; iPlus[i] = (i + 1) % n; }
    for (let y = 0; y < n; y++) {
      stepCheck(h, y * n + n - 1);
      const o1 = n * iMinus[y], o2 = n * y, o3 = n * iPlus[y];
      for (let x = 0; x < n; x++) {
        const sum = pixels2[o1 + iMinus[x]] + pixels2[o1 + x] + pixels2[o1 + iPlus[x]]
          + pixels2[o2 + iMinus[x]] + pixels2[o2 + x] + pixels2[o2 + iPlus[x]]
          + pixels2[o3 + iMinus[x]] + pixels2[o3 + x] + pixels2[o3 + iPlus[x]];
        pixels[o2 + x] = ((sum + 4) / 9) | 0;
      }
    }
  }

  /* ip.convertToByte(false) of an edited power spectrum of any depth (TypeConverter, doScaling false):
   *   16-bit  value = pixels16[i]&0xffff; if (value>255) value = 255
   *   32-bit  ByteProcessor.setPixels(0, fp): value = fPixels[i] + 0.5f; < 0 -> 0; > 255 -> 255; (byte)value */
  function toByteNoScale(data, bitDepth) {
    if (bitDepth === 8) return data.slice();
    const out = new Uint8Array(data.length);
    if (bitDepth === 16) { for (let i = 0; i < data.length; i++) out[i] = data[i] > 255 ? 255 : data[i]; return out; }
    for (let i = 0; i < data.length; i++) {
      let v = fround(data[i] + 0.5);
      if (v < 0) v = 0;
      if (v > 255) v = 255;
      out[i] = d2i(v);
    }
    return out;
  }

  /* FFT.doMasking (FFT.java:365-397): the 8-bit power spectrum as the operator edited it.
   *   no pixel 0 and none 255      -> no filtering (mode 'none')
   *   any 255                      -> pass mode:   changeValuesAndSymmetrize(mask, 255, 0)
   *   else (any 0)                 -> filter mode: changeValuesAndSymmetrize(mask, 0, 255)
   *   3 x smooth, swapQuadrants, fht[i] = (float)(fht[i]*(mask[i]&255)/255.0)
   * Modifies `fht` in place. Returns { mode, mean } (mean of the unedited-or-edited mask, for ImageJ's notice). */
  function applyMask(fht, n, maskData, maskW, maskH, maskBitDepth, hooks) {
    const hk = hooks || noHooks;
    if (maskW !== n || maskH !== n) return { mode: 'skip', mean: 0 };
    let mask = toByteNoScale(maskData, maskBitDepth);
    let h0 = 0, h255 = 0, sum = 0;
    for (let i = 0; i < mask.length; i++) { const v = mask[i]; sum += v; if (v === 0) h0++; else if (v === 255) h255++; stepCheck(hk, i); }
    const mean = sum / mask.length;
    if (h0 === 0 && h255 === 0) return { mode: 'none', mean };
    const pass = h255 !== 0;
    if (pass) changeValuesAndSymmetrize(mask, n, 255, 0);
    else changeValuesAndSymmetrize(mask, n, 0, 255);
    for (let i = 0; i < 3; i++) smooth(mask, n, hk);
    swapQuadrants(mask, n, n, true, hk);
    for (let i = 0; i < fht.length; i++) { fht[i] = fround(fht[i] * mask[i]) / 255.0; stepCheck(hk, i); }
    return { mode: pass ? 'pass' : 'filter', mean };
  }

  // FloatProcessor.findMinAndMax (1.54p): NaN is skipped, the infinities count.
  function floatMinMax(data, hooks) {
    const h = hooks || noHooks;
    let i = 0;
    const len = data.length;
    for (; i < len; i++) if (!Number.isNaN(data[i])) break;
    if (i >= len) return { min: NaN, max: NaN };
    let min = data[i], max = data[i];
    for (; i < len; i++) { const v = data[i]; if (v < min) min = v; else if (v > max) max = v; stepCheck(h, i); }
    return { min, max };
  }

  /* TypeConverter float -> 8 / 16 bits.
   *   doScaling 8-bit  FloatProcessor.create8BitImage: value = pixels[i]-min2 (double, min2 = getMin()); < 0 -> 0;
   *                    ivalue = (int)(value*scale+0.5), scale = 255.0/(max2-min2); > 255 -> 255
   *   doScaling 16-bit convertFloatToShort: scale = (max-min)==0 ? 1 : 65535.0/(max-min); value = (p-min)*scale;
   *                    clamp 0..65535; (short)(value+0.5)
   *   no scaling       8-bit = toByteNoScale(32), 16-bit: value = pixels32[i], clamp, (short)(value+0.5)
   * min / max are the float display range (doubles of floats). */
  function floatToType(data, bitDepth, doScaling, min, max) {
    const n = data.length;
    if (bitDepth === 32) return data;
    if (bitDepth === 8) {
      if (!doScaling) return toByteNoScale(data, 32);
      const out = new Uint8Array(n);
      const scale = 255.0 / (max - min);
      for (let i = 0; i < n; i++) {
        let value = data[i] - min;
        if (value < 0.0) value = 0.0;
        let iv = d2i(value * scale + 0.5);
        if (iv > 255) iv = 255;
        out[i] = iv;
      }
      return out;
    }
    const out = new Uint16Array(n);
    const scale = (max - min) === 0.0 ? 1.0 : 65535.0 / (max - min);
    for (let i = 0; i < n; i++) {
      let value = doScaling ? (data[i] - min) * scale : data[i];
      if (value < 0.0) value = 0.0;
      if (value > 65535.0) value = 65535.0;
      out[i] = d2i(value + 0.5) & 0xffff;
    }
    return out;
  }

  /* The display range the Java result image ends with. ContrastEnhancer.stretchHistogram(imp, saturated) of a float
   * processor: FloatStatistics with 256 bins between the extreme finite values, then the first / last bin whose running count
   * exceeds (int)(pixelCount*saturated/200.0); the range is histMin + bin*binSize, rounded to float. Nothing is set when
   * the last bin is not above the first one (ContrastEnhancer.java:132-151; getMinAndMax :154-185).
   * `fallback` = what the processor already holds in that case. */
  async function stretchRange(data, saturated, fallback, hooks) {
    const h = hooks || noHooks;
    const FMAX = 3.4028234663852886e38;
    const n = data.length;
    let roiMin = Number.MAX_VALUE, roiMax = -Number.MAX_VALUE;
    for (let i = 0; i < n; i++) {
      const v = data[i];
      if (v >= -FMAX && v <= FMAX) { if (v < roiMin) roiMin = v; if (v > roiMax) roiMax = v; }
      if ((i & 0x3ffff) === 0x3ffff) { h.check(); await h.tick(0.3 * i / n); }
    }
    const histMin = roiMin, histMax = roiMax;
    const nBins = 256;
    const binSize = (histMax - histMin) / nBins;
    const scale = nBins / (histMax - histMin);
    const hist = new Int32Array(nBins);
    let pixelCount = 0;
    for (let i = 0; i < n; i++) {
      const v = data[i];
      if (v >= -FMAX && v <= FMAX && v >= histMin && v <= histMax) {
        pixelCount++;
        let index = d2i(scale * (v - histMin));
        if (index >= nBins) index = nBins - 1;
        hist[index]++;
      }
      if ((i & 0x3ffff) === 0x3ffff) { h.check(); await h.tick(0.3 + 0.3 * i / n); }
    }
    if (!pixelCount) return fallback;
    const threshold = saturated > 0.0 ? d2i(pixelCount * saturated / 200.0) : 0;
    let i = -1, count = 0, found = false;
    do { i++; count += hist[i]; found = count > threshold; } while (!found && i < nBins - 1);
    const hmin = i;
    i = nBins; count = 0;
    do { i--; count += hist[i]; found = count > threshold; } while (!found && i > 0);
    const hmax = i;
    if (!(hmax > hmin)) return fallback;
    return { min: fround(histMin + hmin * binSize), max: fround(histMin + hmax * binSize) };
  }

  // ======================================================================================================
  // Bandpass — ij/plugin/filter/FFTFilter.java
  // ======================================================================================================

  function flipH(a, w, h) { for (let y = 0; y < h; y++) { const o = y * w; for (let x = 0, z = w - 1; x < z; x++, z--) { const t = a[o + x]; a[o + x] = a[o + z]; a[o + z] = t; } } }
  function flipV(a, w, h) { for (let y = 0, z = h - 1; y < z; y++, z--) { for (let x = 0; x < w; x++) { const t = a[y * w + x]; a[y * w + x] = a[z * w + x]; a[z * w + x] = t; } } }

  /* FFTFilter.tileMirror(ip, width, height, x, y) (FFTFilter.java:160-213): `src` (w2 x h2, already the crop) is put at
   * (x, y) of a width x height float image and mirrored around its edges, with the alternating flips of the Java code
   * (the loops are copied as they are, their inserts are clipped to the image like ip.insert). */
  function tileMirror(src, w2, h2, width, height, x, y, hooks) {
    const hk = hooks || noHooks;
    const out = new Float32Array(width * height);
    const ip2 = Float32Array.from(src);
    const i1 = Math.ceil(x / w2), i2 = Math.ceil((width - x) / w2);
    const j1 = Math.ceil(y / h2), j2 = Math.ceil((height - y) / h2);
    const insert = (dx, dy) => {
      for (let yy = 0; yy < h2; yy++) {
        const oy = dy + yy;
        if (oy < 0 || oy >= height) continue;
        stepCheck(hk, yy * w2 + w2 - 1);
        const xs = Math.max(0, -dx), xe = Math.min(w2, width - dx);
        for (let xx = xs; xx < xe; xx++) out[oy * width + dx + xx] = ip2[yy * w2 + xx];
      }
    };
    if ((i1 % 2) > 0.5) flipH(ip2, w2, h2);
    if ((j1 % 2) > 0.5) flipV(ip2, w2, h2);
    for (let i = -i1; i < i2; i += 2) for (let j = -j1; j < j2; j += 2) insert(x - i * w2, y - j * h2);
    flipH(ip2, w2, h2);
    for (let i = -i1 + 1; i < i2; i += 2) for (let j = -j1; j < j2; j += 2) insert(x - i * w2, y - j * h2);
    flipV(ip2, w2, h2);
    for (let i = -i1 + 1; i < i2; i += 2) for (let j = -j1 + 1; j < j2; j += 2) insert(x - i * w2, y - j * h2);
    flipH(ip2, w2, h2);
    for (let i = -i1; i < i2; i += 2) for (let j = -j1 + 1; j < j2; j += 2) insert(x - i * w2, y - j * h2);
    return out;
  }

  /* FFTFilter.filterLargeSmall (FFTFilter.java:225-405): multiplies the transform by the band-pass of the two
   * Gaussians (and the stripe term) IN PLACE, evaluating the filter per (row, col) — the Java code also keeps a second
   * full array only to display it, which is built here only when `filterOut` is given. Every factor is a Java float
   * ("float rowFactLarge = (float) Math.exp(...)", "factor = (1 - rowFactLarge*colFactLarge) * rowFactSmall*colFactSmall"):
   * each operation is rounded to float. `fht[i] *= factor` is one float product (a Float32Array store rounds it). */
  async function filterLargeSmall(fht, maxN, filterLarge, filterSmall, stripesHorVert, scaleStripes0, filterOut, hooks) {
    const hk = hooks || noHooks;
    const half = maxN >> 1;
    const scaleLarge = filterLarge * filterLarge;
    const scaleSmall = filterSmall * filterSmall;
    const scaleStripes = scaleStripes0 * scaleStripes0;
    const mul = filterOut
      ? (i, f) => { fht[i] *= f; filterOut[i] *= f; }
      : (i, f) => { fht[i] *= f; };
    const set0 = (i) => { fht[i] = 0; if (filterOut) filterOut[i] = 0; };
    const ex = (e) => fround(Math.exp(e));
    // loop over rows
    const rowsPerStep = Math.max(1, Math.floor(STEP_WORK / maxN));
    for (let j = 1; j < half; j++) {
      const row = j * maxN, backrow = (maxN - j) * maxN;
      const rowFactLarge = ex(-(j * j) * scaleLarge);
      const rowFactSmall = ex(-(j * j) * scaleSmall);
      for (let col = 1; col < half; col++) {
        const backcol = maxN - col;
        const colFactLarge = ex(-(col * col) * scaleLarge);
        const colFactSmall = ex(-(col * col) * scaleSmall);
        let factor = fround(fround(fround(1 - fround(rowFactLarge * colFactLarge)) * rowFactSmall) * colFactSmall);
        if (stripesHorVert === 1) factor = fround(factor * fround(1 - ex(-(col * col) * scaleStripes)));      // hor stripes
        else if (stripesHorVert === 2) factor = fround(factor * fround(1 - ex(-(j * j) * scaleStripes)));    // vert stripes
        mul(col + row, factor);
        mul(col + backrow, factor);
        mul(backcol + row, factor);
        mul(backcol + backrow, factor);
      }
      if (j % rowsPerStep === 0) { hk.check(); await hk.tick(j / half); }
    }

    // meeting points (maxN/2,0), (0,maxN/2), (maxN/2,maxN/2)
    const rowmid = maxN * half;
    let rowFactLarge = ex(-(half * half) * scaleLarge);
    let rowFactSmall = ex(-(half * half) * scaleSmall);
    let factStripes = ex(-(half * half) * scaleStripes);
    const m1 = fround(fround(1 - rowFactLarge) * rowFactSmall);
    const m2 = fround(fround(fround(1 - fround(rowFactLarge * rowFactLarge)) * rowFactSmall) * rowFactSmall);
    mul(half, m1);                  // (maxN/2,0)
    mul(rowmid, m1);                // (0,maxN/2)
    mul(half + rowmid, m2);         // (maxN/2,maxN/2)
    const oneMinusStripes = fround(1 - factStripes);
    if (stripesHorVert === 1) {
      mul(half, oneMinusStripes);
      set0(rowmid);
      mul(half + rowmid, oneMinusStripes);
    } else if (stripesHorVert === 2) {
      set0(half);
      mul(rowmid, oneMinusStripes);
      mul(half + rowmid, oneMinusStripes);
    }

    // loop along row 0 and maxN/2
    rowFactLarge = ex(-(half * half) * scaleLarge);
    rowFactSmall = ex(-(half * half) * scaleSmall);
    for (let col = 1; col < half; col++) {
      const backcol = maxN - col;
      const colFactLarge = ex(-(col * col) * scaleLarge);
      const colFactSmall = ex(-(col * col) * scaleSmall);
      const a = fround(fround(1 - colFactLarge) * colFactSmall);
      const b = fround(fround(fround(1 - fround(colFactLarge * rowFactLarge)) * colFactSmall) * rowFactSmall);
      if (stripesHorVert === 0) {
        mul(col, a); mul(backcol, a); mul(col + rowmid, b); mul(backcol + rowmid, b);
      } else if (stripesHorVert === 1) {
        const fs = ex(-(col * col) * scaleStripes);
        const k = fround(1 - fs);
        const a1 = fround(a * k), b1 = fround(b * k);
        mul(col, a1); mul(backcol, a1); mul(col + rowmid, b1); mul(backcol + rowmid, b1);
      } else {
        const fs = ex(-(half * half) * scaleStripes);
        const k = fround(1 - fs);
        const b1 = fround(b * k);
        set0(col); set0(backcol);
        mul(col + rowmid, b1); mul(backcol + rowmid, b1);
      }
    }

    // loop along column 0 and maxN/2
    const colFactLarge = ex(-(half * half) * scaleLarge);
    const colFactSmall = ex(-(half * half) * scaleSmall);
    for (let j = 1; j < half; j++) {
      const row = j * maxN, backrow = (maxN - j) * maxN;
      const rl = ex(-(j * j) * scaleLarge);
      const rs = ex(-(j * j) * scaleSmall);
      const a = fround(fround(1 - rl) * rs);
      const b = fround(fround(fround(1 - fround(rl * colFactLarge)) * rs) * colFactSmall);
      if (stripesHorVert === 0) {
        mul(row, a); mul(backrow, a); mul(row + half, b); mul(backrow + half, b);
      } else if (stripesHorVert === 1) {
        const fs = ex(-(half * half) * scaleStripes);
        const k = fround(1 - fs);
        const b1 = fround(b * k);
        set0(row); set0(backrow);
        mul(row + half, b1); mul(backrow + half, b1);
      } else {
        const fs = ex(-(j * j) * scaleStripes);
        const k = fround(1 - fs);
        const a1 = fround(a * k), b1 = fround(b * k);
        mul(row, a1); mul(backrow, a1); mul(row + half, b1); mul(backrow + half, b1);
      }
    }
  }

  // The padded side FFTFilter.filter() uses: "i = 2; while (i < 1.5*maxN) i *= 2".
  function bandpassSide(w, h) {
    const maxN = Math.max(w, h);
    let i = 2;
    while (i < 1.5 * maxN) i *= 2;
    return i;
  }

  /* FFTFilter.filter(ip) for one plane and the selection's bounding rectangle `rect` (FFTFilter.java:61-149):
   *   pad to the smallest power of 2 >= 1.5*max(w, h) by mirroring, FHT, filterLargeSmall (large / small = 2*dia/size),
   *   inverse FHT, crop to the rectangle; if doScaling: stretchHistogram(saturate ? 1.0 : 0.0) and the conversion
   *   to the original type scales between the new display range; otherwise the plain conversion. 32-bit keeps the floats.
   * returns the rectangle's new values (w*h of the plane's type). */
  async function bandpassPlane(data, W, rect, bitDepth, p, hooks, filterOut) {
    const h = hooks || noHooks;
    const i = bandpassSide(rect.w, rect.h);
    if (i > MAX_PADDED) throw ijError('IJ_FFT_TOO_LARGE', 'padded side ' + i + ' exceeds ' + MAX_PADDED);
    const sharpness = (100.0 - p.tolerance) / 100.0;
    const filterLarge = 2.0 * p.large / i;
    const filterSmall = 2.0 * p.small / i;
    const fx = Math.round((i - rect.w) / 2.0), fy = Math.round((i - rect.h) / 2.0);
    h.check();
    const tile = tileMirror(cropRect(data, W, rect), rect.w, rect.h, i, i, fx, fy, h);
    h.check();
    await rc2DFHT(tile, false, i, { check: h.check, tick: (f) => h.tick(0.05 + 0.4 * f) });
    await filterLargeSmall(tile, i, filterLarge, filterSmall, p.stripes, sharpness, filterOut || null, { check: h.check, tick: (f) => h.tick(0.45 + 0.05 * f) });
    await rc2DFHT(tile, true, i, { check: h.check, tick: (f) => h.tick(0.5 + 0.4 * f) });
    // fht.setRoi(fitRect); ip2 = fht.crop(): the crop's display range is the whole padded array's (createProcessor)
    const padRange = floatMinMax(tile, h);
    const crop = new Float32Array(rect.w * rect.h);
    for (let y = 0; y < rect.h; y++) crop.set(tile.subarray((fy + y) * i + fx, (fy + y) * i + fx + rect.w), y * rect.w);
    let range = (padRange.min === 0 && padRange.max === 0) ? floatMinMax(crop, h) : padRange;
    if (p.autoscale) range = await stretchRange(crop, p.saturate ? 1.0 : 0.0, range, { check: h.check, tick: (f) => h.tick(0.9 + 0.1 * f) });
    return floatToType(crop, bitDepth, !!p.autoscale, fround(range.min), fround(range.max));
  }

  // ======================================================================================================
  // operations
  // ======================================================================================================

  /* The rectangle an ImageJ command works on: ImagePlus.getProcessor() sets the processor's roi to the selection's bounds
   * for an area selection and resets it for a line / point. Clipped to the image (ImageProcessor.setRoi(Rectangle)). */
  function selectionRect(roi, W, H, io) {
    if (roi && root.IJRoi && root.IJRoi.isArea(roi)) {
      const box = io ? io.roiMask(roi) : null;
      if (box) return { x: box.x, y: box.y, w: box.w, h: box.h };
      const b = root.IJRoi.bounds(roi);
      const x0 = Math.max(0, Math.floor(b.x)), y0 = Math.max(0, Math.floor(b.y));
      const x1 = Math.min(W, Math.ceil(b.x + b.w)), y1 = Math.min(H, Math.ceil(b.y + b.h));
      if (!(x1 > x0 && y1 > y0)) throw ijError('IJ_EMPTY_ROI', 'the selection is outside the image');
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }
    return { x: 0, y: 0, w: W, h: H };
  }

  const sideOf = (w, h) => { let s = 2; while (s < Math.max(w, h)) s *= 2; return s; };
  const channelOfView = (view, io) => (Number.isInteger(io && io.channel) ? io.channel : (view.active || 0));


  // ======================================================================================================
  // DIRECTIONALITY (Analyze > Directionality)
  // ======================================================================================================
  /* NOT a port. The Fiji plugin (GPL) was only run; this follows Liu (1991) and the public description of the method
   * ("Fourier components" and "Local gradient orientation") and is CALIBRATED against the Fiji run recorded in
   * tests/fixtures/ij-wave3/fiji/directionality/gratings.json (14 test images x 2 methods x 2-3 histogram settings).
   * What the recorded run proves, and what this code therefore does:
   *   - the histogram has `nbins` bins at start + j*W, W = 180/(nbins-1), j = 0 .. nbins-1 (so the last label is start+180)
   *     and sums to 1; the fit is a Gaussian a + b*exp(-(x-c)^2/(2 d^2)) of the histogram against its labels in RADIANS,
   *     with NO wrap-around (a peak split across the two ends fits badly in Fiji too: grating0 with start 0);
   *     Direction = c, Dispersion = |d|, Amount = the part of the histogram within c +- 2 d (exact on the recorded cases),
   *     Goodness = 1 - (SSE/(n-5))/(SST/(n-1)) (adjusted R2 of the 4-parameter fit).
   *   - Local gradient orientation: a separable 5 x 5 derivative (D = [-0.672 -1 0 1 0.672] across, S = [0.3223 0.5425 1
   *     0.5425 0.3223] along), edges replicated, orientation = atan2(-gy, gx) + 90 degrees, each pixel weighted by its
   *     SQUARED gradient magnitude, bin = floor((angle - start)/W) (the label is the bin's lower edge). The taps were
   *     fitted to the recorded histograms (L1 distance ~0.02 per image).
   *   - Fourier components: SQUARE pieces of side min(width, height) (at most PIECE_MAX), Hann window, mean removed,
   *     zero-padded power spectrum, the power of every frequency pixel of radius 1 .. side/2 cycles added at the angle of
   *     the fibre it describes (perpendicular to the frequency vector), smoothed over about +-2 degrees (cos^2, 1.95) and integrated
   *     over the bin centred on each label; the two end bins also see the angles of the other end (the recorded
   *     histograms are symmetric there). Pieces step by their side, the last one flush with the image edge.
   * The test prints how close the fits come to the recorded ones. */
  const DIR_RES = 0.05;                       // degrees of the fine angular density
  const DIR_SMOOTH = 1.95;                     // degrees: half width of the cos^2 smoothing of the Fourier method
  const PIECE_MAX = 160;                      // largest piece side (pixels): the recorded images need 160
  const PIECES_MAX = 100;                     // most pieces analysed (regular sub-sampling beyond)
  const DIR_KD = [-0.672, -1, 0, 1, 0.672];   // derivative taps (calibrated)
  const DIR_KS = [0.3223, 0.5425, 1, 0.5425, 0.3223]; // smoothing taps (calibrated)

  function mod(a, m) { const r = a % m; return r < 0 ? r + m : r; }

  // Gauss-Jordan on a 4 x 4 system with partial pivoting; null when singular.
  function solve4(M, g) {
    const a = M.map((row, i) => row.concat([g[i]]));
    for (let c = 0; c < 4; c++) {
      let piv = c;
      for (let r = c + 1; r < 4; r++) if (Math.abs(a[r][c]) > Math.abs(a[piv][c])) piv = r;
      if (Math.abs(a[piv][c]) < 1e-300) return null;
      if (piv !== c) { const t = a[c]; a[c] = a[piv]; a[piv] = t; }
      for (let r = 0; r < 4; r++) {
        if (r === c) continue;
        const f = a[r][c] / a[c][c];
        for (let k = c; k < 5; k++) a[r][k] -= f * a[c][k];
      }
    }
    return [a[0][4] / a[0][0], a[1][4] / a[1][1], a[2][4] / a[2][2], a[3][4] / a[3][3]];
  }

  /* The Gaussian fit of Directionality: least squares of a + b*exp(-(x-c)^2/(2 d^2)) on the histogram, Levenberg-Marquardt
   * from three deterministic starts (the width started at 0.03, 0.1 and 0.3 rad), the best sum of squares kept. */
  function gaussFit(x, h) {
    const n = x.length;
    let best = null;
    const model = (p, xi) => p[0] + p[1] * Math.exp(-((xi - p[2]) * (xi - p[2])) / (2 * p[3] * p[3]));
    const sse = (p) => { let s = 0; for (let i = 0; i < n; i++) { const r = h[i] - model(p, x[i]); s += r * r; } return s; };
    let hmin = Infinity, hmax = -Infinity, imax = 0;
    for (let i = 0; i < n; i++) { if (h[i] < hmin) hmin = h[i]; if (h[i] > hmax) { hmax = h[i]; imax = i; } }
    for (const d0 of [0.03, 0.1, 0.3]) {
      let p = [hmin, hmax - hmin, x[imax], d0];
      let cost = sse(p), lambda = 1e-3;
      for (let iter = 0; iter < 200; iter++) {
        const A = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], g = [0, 0, 0, 0];
        for (let i = 0; i < n; i++) {
          const dx = x[i] - p[2], e = Math.exp(-(dx * dx) / (2 * p[3] * p[3]));
          const J = [1, e, p[1] * e * dx / (p[3] * p[3]), p[1] * e * dx * dx / (p[3] * p[3] * p[3])];
          const r = h[i] - (p[0] + p[1] * e);
          for (let u = 0; u < 4; u++) { g[u] += J[u] * r; for (let v = 0; v < 4; v++) A[u][v] += J[u] * J[v]; }
        }
        let improved = false, converged = false;
        for (let tries = 0; tries < 12; tries++) {
          const M = A.map((row, u) => row.map((v, w) => (u === w ? v * (1 + lambda) + 1e-18 : v)));
          const step = solve4(M, g);
          if (step) {
            const q = [p[0] + step[0], p[1] + step[1], p[2] + step[2], Math.max(1e-4, Math.abs(p[3] + step[3]))];
            const c2 = sse(q);
            if (c2 <= cost) { converged = (cost - c2) <= 1e-13 * (cost + 1e-30); p = q; cost = c2; lambda = Math.max(lambda / 5, 1e-12); improved = true; break; }
          }
          lambda *= 6;
        }
        if (!improved || converged) break;
      }
      if (!best || cost < best.sse) best = { p, sse: cost };
    }
    return best;
  }

  // Direction / Dispersion / Amount / Goodness of a normalised histogram (labels in degrees).
  function analyseHistogram(hist, labelsDeg) {
    const n = hist.length;
    const x = new Float64Array(n);
    for (let i = 0; i < n; i++) x[i] = labelsDeg[i] * Math.PI / 180;
    const fit = gaussFit(x, hist);
    const p = fit.p, d = Math.abs(p[3]);
    let amount = 0, mean = 0;
    for (let i = 0; i < n; i++) { mean += hist[i]; if (Math.abs(x[i] - p[2]) <= 2 * d) amount += hist[i]; }
    mean /= n;
    let sst = 0;
    for (let i = 0; i < n; i++) sst += (hist[i] - mean) * (hist[i] - mean);
    const goodness = sst > 0 && n > 5 ? 1 - (fit.sse / (n - 5)) / (sst / (n - 1)) : 0;
    return { a: p[0], b: p[1], c: p[2], d, sse: fit.sse, direction: p[2] * 180 / Math.PI, dispersion: d * 180 / Math.PI, amount, goodness };
  }

  /* Local gradient orientation: the histogram (normalised) and, when `wantMap`, the orientation of every pixel (degrees in
   * [start, start+180); GRADIENT_NONE where the gradient is zero). `data` = the rect's values (w x h, any type). */
  const GRADIENT_NONE = -1e30;
  async function gradientHistogram(data, w, h, nb, start, wantMap, hooks) {
    const hk = hooks || noHooks;
    const W = 180.0 / (nb - 1);
    // horizontal passes (D and S of every row), then the vertical ones per output row
    const hd = new Float32Array(w * h), hs = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const o = y * w;
      for (let x = 0; x < w; x++) {
        let sd = 0, ss = 0;
        for (let k = 0; k < 5; k++) { const xx = x + k - 2, v = data[o + (xx < 0 ? 0 : xx >= w ? w - 1 : xx)]; sd += DIR_KD[k] * v; ss += DIR_KS[k] * v; }
        hd[o + x] = sd; hs[o + x] = ss;
      }
      if ((y & 63) === 63) { hk.check(); await hk.tick(0.3 * y / h); }
    }
    const hist = new Float64Array(nb);
    const map = wantMap ? new Float32Array(w * h) : null;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        // gx = S(y) (x) D(x) (the rows differentiated across, smoothed down); gy = D(y) (x) S(x)
        let gx = 0, gy = 0;
        for (let k = 0; k < 5; k++) {
          const yy = y + k - 2, i = (yy < 0 ? 0 : yy >= h ? h - 1 : yy) * w + x;
          gx += DIR_KS[k] * hd[i];
          gy += DIR_KD[k] * hs[i];
        }
        const wgt = gx * gx + gy * gy;
        if (wgt > 0) {
          const t = mod(Math.atan2(-gy, gx) * 180 / Math.PI + 90.0 - start, 180.0);
          let idx = Math.floor(t / W);
          if (idx > nb - 1) idx = nb - 1;
          hist[idx] += wgt;
          if (map) map[y * w + x] = start + t;
        } else if (map) map[y * w + x] = GRADIENT_NONE;
      }
      if ((y & 63) === 63) { hk.check(); await hk.tick(0.3 + 0.7 * y / h); }
    }
    let sum = 0;
    for (let i = 0; i < nb; i++) sum += hist[i];
    if (!(sum > 0)) throw ijError('IJ_DIR_NO_SIGNAL', 'the image has no gradient');
    for (let i = 0; i < nb; i++) hist[i] /= sum;
    return { hist, map };
  }

  const hannCache = new Map();
  function hann(n) {
    let w = hannCache.get(n);
    if (!w) {
      w = new Float64Array(n);
      for (let i = 0; i < n; i++) w[i] = n > 1 ? 0.5 * (1 - Math.cos(2 * Math.PI * i / (n - 1))) : 1;
      if (hannCache.size > 8) hannCache.clear();
      hannCache.set(n, w);
    }
    return w;
  }

  /* Fourier components: see the section header. Returns { hist, pieces, side }. */
  async function fourierHistogram(data, W, H, nb, start, hooks) {
    const hk = hooks || noHooks;
    const side = Math.min(W, H, PIECE_MAX);
    if (side < 16) throw ijError('IJ_DIR_TOO_SMALL', 'the image is too small for the Fourier method');
    const M = 512;                                // zero-padded size of every piece's transform (side <= PIECE_MAX < M/3)
    // pieces: regular grid, the last one flush with the edge; at most PIECES_MAX of them (a regular stride beyond)
    const starts = (len) => { const a = []; for (let p = 0; p + side <= len; p += side) a.push(p); if (a[a.length - 1] !== len - side) a.push(len - side); return a; };
    let xs = starts(W), ys = starts(H);
    const piecesAll = xs.length * ys.length;
    if (xs.length * ys.length > PIECES_MAX) {
      // the same fraction of each axis, evenly spaced and keeping both ends, so the grid fills the cap (13×13 → 10×10, not 7×7)
      const f = Math.sqrt(PIECES_MAX / (xs.length * ys.length));
      const pick = (a, n) => {
        n = Math.max(1, Math.min(a.length, n));
        if (n === a.length) return a;
        if (n === 1) return [a[Math.floor((a.length - 1) / 2)]];
        const out = [];
        for (let i = 0; i < n; i++) out.push(a[Math.round(i * (a.length - 1) / (n - 1))]);
        return out;
      };
      xs = pick(xs, Math.floor(xs.length * f)); ys = pick(ys, Math.floor(ys.length * f));
    }
    // the fine angular bin of every frequency pixel whose radius is in [1, side/2] cycles per piece
    const nFine = Math.round(180 / DIR_RES);
    const ang = new Int16Array(M * M).fill(-1);
    for (let row = 0; row < M; row++) {
      const v = (row < M / 2 ? row : row - M) * (side / M);
      for (let c = 0; c < M; c++) {
        const u = (c < M / 2 ? c : c - M) * (side / M);
        const r = Math.hypot(u, v);
        if (r < 1.0 || r > side / 2) continue;
        // image columns are x, rows y (down): the frequency (u, v) of a fibre at angle a (counter-clockwise on screen) is
        // (sin a, cos a), hence a = atan2(u, v)
        const t = mod(Math.atan2(u, v) * 180 / Math.PI + 90.0, 180.0);
        let idx = Math.floor(t / DIR_RES);
        if (idx >= nFine) idx = nFine - 1;
        ang[row * M + c] = idx;
      }
    }
    const win = hann(side);
    const dens = new Float64Array(nFine);
    const buf = new Float32Array(M * M);
    let done = 0;
    const total = xs.length * ys.length;
    for (const y0 of ys) {
      for (const x0 of xs) {
        let mean = 0;
        for (let y = 0; y < side; y++) { const o = (y0 + y) * W + x0; for (let x = 0; x < side; x++) mean += data[o + x]; }
        mean /= side * side;
        buf.fill(0);
        for (let y = 0; y < side; y++) {
          const o = (y0 + y) * W + x0, wy = win[y];
          for (let x = 0; x < side; x++) buf[y * M + x] = (data[o + x] - mean) * wy * win[x];
        }
        await rc2DFHT(buf, false, M, { check: hk.check, tick() {} });
        // |F|^2 = (H(k)^2 + H(-k)^2)/2
        for (let row = 0; row < M; row++) {
          const mrow = ((M - row) % M) * M, base = row * M;
          for (let c = 0; c < M; c++) {
            const a = ang[base + c];
            if (a < 0) continue;
            const p = buf[base + c], q = buf[mrow + ((M - c) % M)];
            dens[a] += (p * p + q * q) / 2;
          }
        }
        done++;
        hk.check();
        await hk.tick(done / total);
      }
    }
    // smoothing over +-DIR_SMOOTH degrees (cos^2), circular
    const hw = Math.round(DIR_SMOOTH / DIR_RES);
    const kern = new Float64Array(2 * hw + 1);
    let ksum = 0;
    for (let i = -hw; i <= hw; i++) { const c = Math.cos(Math.PI / 2 * i / hw); kern[i + hw] = c * c; ksum += c * c; }
    const sm = new Float64Array(nFine);
    for (let i = 0; i < nFine; i++) {
      let s = 0;
      for (let k = -hw; k <= hw; k++) s += kern[k + hw] * dens[(i + k + nFine) % nFine];
      sm[i] = s / ksum;
    }
    // integrate over the bin centred on each label (round assignment; the two end bins also see the other end)
    const Wd = 180.0 / (nb - 1);
    const hist = new Float64Array(nb);
    for (let i = 0; i < nFine; i++) {
      const a = -90 + (i + 0.5) * DIR_RES;
      const t = mod(a - start, 180.0);
      let j = Math.floor(t / Wd + 0.5);
      if (j > nb - 1) j = nb - 1;
      hist[j] += sm[i];
      if (t < Wd / 2) hist[nb - 1] += sm[i];
      else if (t > 180 - Wd / 2) hist[0] += sm[i];
    }
    let sum = 0;
    for (let i = 0; i < nb; i++) sum += hist[i];
    if (!(sum > 0)) throw ijError('IJ_DIR_NO_SIGNAL', 'the image has no structure');
    for (let i = 0; i < nb; i++) hist[i] /= sum;
    return { hist, pieces: total, piecesAll, side };
  }

  if (!R) { root.IJFftPkg = { leafDocIds, fhtMath, complexOf, gaussFit, analyseHistogram, gradientHistogram, fourierHistogram, DIR_KD, DIR_KS, PIECE_MAX, fhtTables, dfht3, rc2DFHT, swapQuadrants, powerSpectrum, powerSpectrumMean, forwardFht, padToFloat, applyMask, tileMirror, filterLargeSmall, bandpassPlane, bandpassSide, stretchRange, floatToType, meanOf, fingerprint, MAX_PADDED }; return; }

  const defineOp = (name, spec) => R.define(name, spec);

  /* FHT.getComplexTransform (FHT.java:472-486): FHTreal / FHTimag per row ("(a + b)*0.5f" and "(-a + b)*0.5f" in float), then both
   * planes swapped. */
  function complexOf(fht, n) {
    const re = new Float32Array(n * n), im = new Float32Array(n * n);
    for (let row = 0; row < n; row++) {
      const base = row * n, offs = ((n - row) % n) * n;
      for (let c = 0; c < n; c++) {
        const a = fht[base + c], b = fht[offs + ((n - c) % n)];
        re[base + c] = fround(a + b) * 0.5;
        im[base + c] = fround(-a + b) * 0.5;
      }
    }
    swapQuadrants(re, n, n, true);
    swapQuadrants(im, n, n, true);
    return { re, im };
  }

  /* ColorProcessor.getBrightness: the HSB value (0..1) of each pixel, as a float image. */
  function brightnessPlane(R, G, B) {
    const out = new Float32Array(R.length), hsb = [0, 0, 0];
    for (let i = 0; i < out.length; i++) { rgbBrightnessHsb(R[i], G[i], B[i], hsb); out[i] = hsb[2]; }
    return out;
  }

  // ---- fft ------------------------------------------------------------------------------------------------
  // version 2: an RGB image is transformed through its HSB brightness (FFT.newFHT) and its spectrum remembers the colours for the inverse; version 1
  // transformed the grey value. A document restored with a version-1 spectrum (provenance.fft without `brightness`) still rebuilds that way.
  defineOp('fft', {
    kind: 'newdoc', version: 2, stack: 'plane', rgb: 'whole', channels: 'one', roi: 'bounds', preview: false,
    validate(p) {
      for (const k of ['fftWindow', 'rawPs', 'complex']) if (p[k] !== undefined && typeof p[k] !== 'boolean') throw ijError('IJ_BAD_ARGS', k);
      if (p.sourceRev !== undefined && p.sourceRev !== null && !isNum(p.sourceRev)) throw ijError('IJ_BAD_ARGS', 'sourceRev');
      if (p.fftWindow === false && !p.rawPs && !p.complex) throw ijError('IJ_FFT_NO_OUTPUT', 'no output requested');
    },
    scratchBytes(info, params) {
      let rect;
      try { rect = selectionRect(info.roi, info.width, info.height, null); } catch (e) { return 0; }
      const side = sideOf(rect.w, rect.h);
      if (side > MAX_PADDED) return 0; // run() refuses it with IJ_FFT_TOO_LARGE
      const n = side * side;
      // fht + power spectrum (float) + 8-bit spectrum + the crop; the raw spectrum reuses the float one
      return n * 4 * 2 + n + rect.w * rect.h * (info.rgb ? 16 : bytesOf(info.bitDepth)) + (params && params.complex ? n * 4 * 2 : 0);
    },
    async run(view, params, roi, io) {
      const c = view.rgb ? 0 : channelOfView(view, io);
      if (!(c >= 0 && c < view.channels.length)) throw ijError('IJ_BAD_ARGS', 'channel');
      const rect = selectionRect(roi, view.width, view.height, io);
      const side = sideOf(rect.w, rect.h);
      if (side > MAX_PADDED) throw ijError('IJ_FFT_TOO_LARGE', 'padded side ' + side + ' exceeds ' + MAX_PADDED);
      const hk = hooksOf(io, 'op.fft');
      // FFT.newFHT: "ip2 = ((ColorProcessor)ip).getBrightness(); fht = new FHT(pad(ip2))" (a float image, the selection already cropped)
      const bright = view.rgb;
      const src = bright
        ? brightnessPlane(cropRect(view.channels[0].data, view.width, rect), cropRect(view.channels[1].data, view.width, rect), cropRect(view.channels[2].data, view.width, rect))
        : cropRect(view.channels[c].data, view.width, rect);
      const srcDepth = bright ? 32 : view.bitDepth;
      const fp = fingerprint(src, srcDepth, hk);
      const f = await forwardFht(src, rect.w, rect.h, srcDepth, { check: hk.check, tick: (x) => hk.tick(0.6 * x) });
      const ps = await powerSpectrum(f.fht, f.side, { check: hk.check, tick: (x) => hk.tick(0.6 + 0.4 * x) });
      // FHT.getComplexTransform, taken before the transform's memory goes
      const cplx = params.complex ? complexOf(f.fht, f.side) : null;
      f.fht = null; // the transform is not needed any more: its memory goes before the copies below
      const fftWindow = params.fftWindow !== false;
      const prov = (kind) => Object.assign({}, view.provenance, {
        fft: Object.assign({ kind, sourceDocId: view.id, sourceRev: isNum(params.sourceRev) ? params.sourceRev : null, channel: c, padded: f.side, origW: rect.w, origH: rect.h, crop: rect, bitDepth: bright ? 24 : view.bitDepth, fingerprint: fp },
          bright ? { brightness: true } : null)
      });
      const cal = view.calibration ? Object.assign({}, view.calibration) : view.calibration;
      const out = [];
      const chName = bright ? 'C1' : view.channels[c].name;
      if (params.rawPs) {
        // doForwardTransform: rawps = fht.getRawPowerSpectrum(); swapQuadrants(rawps); enhanceContrast(imp2) = "Enhance Contrast saturated=0.35"
        const raw = swapQuadrants(ps.fps, f.side, f.side, true, hk);
        const r = await stretchRange(raw, 0.35, floatMinMax(raw, hk), { check: hk.check, tick: () => {} });
        out.push({
          name: 'PS of ' + view.name, width: f.side, height: f.side, bitDepth: 32,
          // FFT.java:254-257: new ImagePlus("PS of "+fileName, rawps) has no calibration (only "FFT of" gets setCalibration)
          calibration: { pixelWidth: 1, pixelHeight: 1, unit: 'pixel' }, provenance: prov('ps'),
          channels: [{ name: chName, color: '#ffffff', data: raw, display: { min: r.min, max: r.max, lut: 'Grays', invert: false } }]
        });
      }
      if (cplx) {
        // FFT.java: "Complex of "+fileName, enhanceContrast = Enhance Contrast saturated=0.35 on the Real slice, no calibration
        const r = await stretchRange(cplx.re, 0.35, floatMinMax(cplx.re, hk), { check: hk.check, tick: () => {} });
        out.push({
          name: 'Complex of ' + view.name, width: f.side, height: f.side, bitDepth: 32, nZ: 2, nT: 1, labels: ['Real', 'Imaginary'],
          calibration: { pixelWidth: 1, pixelHeight: 1, unit: 'pixel' },
          provenance: Object.assign({}, view.provenance, { fftComplex: { origW: rect.w, origH: rect.h } }),
          channels: [{ name: chName, color: '#ffffff', planes: [cplx.re, cplx.im], display: { min: r.min, max: r.max, lut: 'Grays', invert: false } }]
        });
      }
      if (fftWindow) {
        out.push({
          name: 'FFT of ' + view.name, width: f.side, height: f.side, bitDepth: 8, calibration: cal, provenance: prov('fft'),
          channels: [{ name: chName, color: '#ffffff', data: ps.ps8, display: { min: 0, max: 255, lut: 'Grays', invert: false } }]
        });
      }
      return out;
    }
  });

  // ---- the FHT of a frequency-domain image ------------------------------------------------------------------
  /* ImageJ keeps the FHT of a spectrum window in the image's "FHT" property. The Studio keeps how to rebuild it instead
   * (provenance.fft, a tree): { kind:'fft', sourceDocId, channel, crop, bitDepth, fingerprint, padded… } = FFT of that plane;
   * { kind:'img', sourceDocId, channel, bitDepth, n, fingerprint } = a plain n x n image FD Math transformed itself;
   * { kind:'fdmath', op, a, b } = FHT.conjugateMultiply / multiply / divide of two such trees. A leaf whose source was
   * edited or closed since (fingerprint) refuses with IJ_FFT_SOURCE_CHANGED. */
  const sourceChanged = () => ijError('IJ_FFT_SOURCE_CHANGED', 'the image the spectrum came from is gone or changed');

  function leafDocIds(meta, out) {
    const list = out || [];
    if (!meta || typeof meta !== 'object') return list;
    if (meta.kind === 'fdmath') { leafDocIds(meta.a, list); leafDocIds(meta.b, list); }
    else if (meta.sourceDocId !== undefined && list.indexOf(meta.sourceDocId) < 0) list.push(meta.sourceDocId);
    return list;
  }

  /* The plane an RGB image transforms as. FD Math: new FHT(ip) = ip.convertToFloat() = TypeConverter.convertRGBToFloat, the UNROUNDED
   * (float)(r*rw + g*gw + b*bw) with the weights 1/3 (or the Conversions option's); the spectrum windows of an RGB image (the fft op) transform the
   * rounded 8-bit grey value (asFloat false). */
  function plainPlane(v, c, weighted, asFloat) {
    if (!v.rgb) return v.channels[c].data;
    const R = v.channels[0].data, G = v.channels[1].data, B = v.channels[2].data;
    if (!asFloat) return root.IJStack.grayPlane(R, G, B, !!weighted);
    const rw = weighted ? 0.299 : 0.3333333333333333, gw = weighted ? 0.587 : 0.3333333333333333, bw = weighted ? 0.114 : 0.3333333333333333;
    const out = new Float32Array(R.length);
    for (let i = 0; i < out.length; i++) out[i] = R[i] * rw + G[i] * gw + B[i] * bw;
    return out;
  }

  async function rebuildLeaf(meta, io, hk) {
    let src = null;
    try { src = io.readDoc(meta.sourceDocId); } catch (e) { src = null; }
    if (!src) throw sourceChanged();
    const c = meta.channel;
    if (meta.brightness) {
      // the spectrum of an RGB image: its HSB brightness (version 2 of the fft op); `rgb` = the colour planes of the same rectangle, for the inverse
      const rc = meta.crop;
      if (!src.rgb || meta.bitDepth !== 24 || !rc || rc.x + rc.w > src.width || rc.y + rc.h > src.height) throw sourceChanged();
      const rgb = [0, 1, 2].map((k) => cropRect(src.channels[k].data, src.width, rc));
      const plane = brightnessPlane(rgb[0], rgb[1], rgb[2]);
      if (fingerprint(plane, 32, hk) !== meta.fingerprint) throw sourceChanged();
      const fb = await forwardFht(plane, rc.w, rc.h, 32, { check: hk.check, tick: () => {} });
      return { fht: fb.fht, n: fb.side, orig: { w: rc.w, h: rc.h, bd: 24, padded: fb.padded }, quadSwap: false, rgb };
    }
    const asFloat = meta.kind === 'img' && !!src.rgb;
    if (!(c >= 0 && c < (src.rgb ? 1 : src.channels.length)) || (asFloat ? 32 : src.bitDepth) !== meta.bitDepth) throw sourceChanged();
    let rect;
    if (meta.kind === 'img') {
      if (src.width !== meta.n || src.height !== meta.n) throw sourceChanged();
      rect = { x: 0, y: 0, w: meta.n, h: meta.n };
    } else {
      rect = meta.crop;
      if (!rect || rect.x + rect.w > src.width || rect.y + rect.h > src.height) throw sourceChanged();
    }
    const data = cropRect(plainPlane(src, c, meta.weighted, asFloat), src.width, rect);
    const bd = asFloat ? 32 : src.bitDepth;
    if (fingerprint(data, bd, hk) !== meta.fingerprint) throw sourceChanged();
    const f = await forwardFht(data, rect.w, rect.h, bd, { check: hk.check, tick: () => {} });
    return { fht: f.fht, n: f.side, orig: meta.kind === 'fft' ? { w: rect.w, h: rect.h, bd: src.bitDepth, padded: f.padded } : null, quadSwap: false };
  }

  /* FHT.multiply(fht, conjugate) (FHT.java:580-605) and FHT.divide (:607-632). h2e / h2o are doubles: "(h2[a] + h2[b]) / 2" is a float
   * sum divided by a float 2; the products with the float h1 are double; the result is cast to float (the typed-array store). */
  function fhtMath(h1, h2, n, op) {
    const out = new Float32Array(n * n);
    for (let r = 0; r < n; r++) {
      const rowMod = (n - r) % n;
      for (let c = 0; c < n; c++) {
        const colMod = (n - c) % n, i = r * n + c, j = rowMod * n + colMod;
        if (op === 'deconvolve') {
          let mag = fround(fround(h2[i] * h2[i]) + fround(h2[j] * h2[j]));
          if (mag < 1e-20) mag = 1e-20;
          const e = fround(h2[i] + h2[j]), o = fround(h2[i] - h2[j]);
          out[i] = (h1[i] * e - h1[j] * o) / mag;
        } else {
          const e = fround(fround(h2[i] + h2[j]) / 2), o = fround(fround(h2[i] - h2[j]) / 2);
          out[i] = op === 'correlate' ? h1[i] * e - h1[j] * o : h1[i] * e + h1[j] * o;
        }
      }
    }
    return out;
  }

  async function rebuildFht(meta, io, hk, cache) {
    const key = JSON.stringify(meta);
    if (cache.has(key)) return cache.get(key);
    let r;
    if (meta && meta.kind === 'fdmath') {
      const a = await rebuildFht(meta.a, io, hk, cache), b = await rebuildFht(meta.b, io, hk, cache);
      if (a.n !== b.n) throw ijError('IJ_FFT_MATH_SIZE', 'images must be the same size');
      hk.check();
      // result.quadrantSwapNeeded = true when the result is shown as a power spectrum; its FHT has no original size or depth
      r = { fht: fhtMath(a.fht, b.fht, a.n, meta.op), n: a.n, orig: null, quadSwap: true };
    } else if (meta && (meta.kind === 'fft' || meta.kind === 'img')) r = await rebuildLeaf(meta, io, hk);
    else throw ijError('IJ_FFT_NOT_FD', 'frequency domain image required');
    cache.set(key, r);
    return r;
  }

  // ---- inverseFft -------------------------------------------------------------------------------------------
  // version 2: the inverse of the spectrum of an RGB image is an RGB image (FFT.doInverseTransform case 24); the grey-value spectra of version 1 give 8 bits as before
  defineOp('inverseFft', {
    kind: 'newdoc', version: 2, stack: 'plane', rgb: false, channels: 'one', roi: 'ignore', preview: false,
    validate(p, info) {
      if (info && Array.isArray(info.docs) && info.docs.length < 1) throw ijError('IJ_FFT_SOURCE_CHANGED', 'the source image must be named');
    },
    scratchBytes(info) {
      let side = 2;
      for (const s of (info.docs || [])) side = Math.max(side, sideOf(s.width, s.height));
      if (side > MAX_PADDED) return 0;
      const n = side * side;
      // fht (float) + its copy for the mask + the mask copy and its smoothing copy (bytes) + the cropped / converted output
      return n * 8 + n * 2 + n * 8;
    },
    async run(view, params, roi, io) {
      const meta = view.provenance && view.provenance.fft;
      if (!meta || (meta.kind !== 'fft' && meta.kind !== 'fdmath')) throw ijError('IJ_FFT_NOT_FD', 'frequency domain image required');
      const hk = hooksOf(io, 'op.inverseFft');
      const built = await rebuildFht(meta, io, { check: hk.check, tick: (x) => hk.tick(0.4 * x) }, new Map());
      // doInverseTransform: "fht = fht.getCopy(); doMasking(fht)" — the edited spectrum masks a copy
      const fht = built.fht.slice();
      const n = built.n;
      const m = applyMask(fht, n, view.channels[0].data, view.width, view.height, view.bitDepth, hk);
      await hk.tick(0.45);
      let notice = false;
      if (m.mode === 'none' && view.bitDepth === 8) {
        // "if (bitDepth==8 && ip.powerSpectrumMean!=stats.mean) IJ.showMessage(...)": the mean of the spectrum as FFT stored it (an FD Math result stores 0)
        notice = (meta.kind === 'fft' ? powerSpectrumMean(built.fht, n, hk) : 0) !== m.mean;
      }
      await rc2DFHT(fht, true, n, { check: hk.check, tick: (x) => hk.tick(0.5 + 0.5 * x) });
      if (built.quadSwap) swapQuadrants(fht, n, n, true, hk);   // "if (fht.quadrantSwapNeeded) fht.swapQuadrants()"
      const padRange = floatMinMax(fht, hk);
      let plane = fht;
      const orig = built.orig;
      if (orig && orig.padded) {
        // fht.setRoi(0, 0, originalWidth, originalHeight); ip2 = fht.crop()
        plane = new Float32Array(orig.w * orig.h);
        for (let y = 0; y < orig.h; y++) plane.set(fht.subarray(y * n, y * n + orig.w), y * orig.w);
      }
      const w = orig ? orig.w : n, h = orig ? orig.h : n;
      if (built.rgb) {
        // case 24: "rgb = fht.rgb.duplicate(); rgb.setBrightness(ip2)": hue and saturation of the original, the brightness clamped to 0..1
        const out = [new Uint8Array(w * h), new Uint8Array(w * h), new Uint8Array(w * h)], hsb = [0, 0, 0];
        for (let i = 0; i < w * h; i++) {
          rgbBrightnessHsb(built.rgb[0][i], built.rgb[1][i], built.rgb[2][i], hsb);
          let b = plane[i];
          if (b < 0) b = 0;
          if (b > 1.0) b = 1.0;
          const q = hsbToRgb(hsb[0], hsb[1], b);
          out[0][i] = q[0]; out[1][i] = q[1]; out[2][i] = q[2];
        }
        const name0 = view.name.indexOf('FFT of ') === 0 ? view.name.substring(7) : view.name;
        const prov = Object.assign({}, view.provenance);
        delete prov.fft;
        prov.fftInverse = { sourceDocId: meta.sourceDocId, mask: m.mode, notice };
        return [{
          name: 'Inverse FFT of ' + name0, width: w, height: h, bitDepth: 8, rgb: true,
          calibration: view.calibration ? Object.assign({}, view.calibration) : view.calibration, provenance: prov,
          channels: [['Red', '#ff0000'], ['Green', '#00ff00'], ['Blue', '#0000ff']].map(([nm, color], k) => ({ name: nm, color, data: out[k] }))
        }];
      }
      // "int bitDepth = fht.originalBitDepth>0 ? fht.originalBitDepth : imp.getBitDepth()"
      const bd = orig ? orig.bd : view.bitDepth;
      const data2 = floatToType(plane, bd, false, 0, 0);
      // The display range of the image ImageJ shows. 8-bit: TypeConverter.convertFloatToByte (TypeConverter.java:84-86) calls
      // bp.setPixels(0, fp) and then "bp.resetMinAndMax(); //don't take min&max from ip", ByteProcessor.resetMinAndMax =
      // setMinAndMax(0, 255) (ByteProcessor.java:476-477): 0..255. A 16-bit result takes its data range, a float one the padded range.
      let display;
      if (bd === 8) {
        display = { min: 0, max: 255 };
      } else if (bd === 32) {
        display = { min: fround(padRange.min), max: fround(padRange.max) };
        if (!(display.max > display.min)) display = { min: 0, max: 1 };
      } else {
        const r = floatMinMax(data2, hk);
        display = r.max > r.min ? { min: r.min, max: r.max } : { min: 0, max: 65535 };
      }
      // the colour model of the source image comes back ("ip2.setColorModel(fht.originalColorModel)"): the spectrum window's own is what the Studio has
      const keep = view.channels[0].display;
      display.lut = (keep && keep.lut) || 'Grays';
      display.invert = !!(keep && keep.invert);
      const name = view.name.indexOf('FFT of ') === 0 ? view.name.substring(7) : view.name;
      const provenance = Object.assign({}, view.provenance);
      delete provenance.fft;
      provenance.fftInverse = { sourceDocId: meta.sourceDocId, mask: m.mode, notice };
      return [{
        name: 'Inverse FFT of ' + name, width: w, height: h, bitDepth: bd,
        calibration: view.calibration ? Object.assign({}, view.calibration) : view.calibration, provenance,
        channels: [{ name: view.channels[0].name, color: view.channels[0].color, data: data2, display }]
      }];
    }
  });

  // ---- fftPowerSpectrum / fftRedisplay ------------------------------------------------------------------------
  // FFT.redisplayPowerSpectrum: "ps = fht.getPowerSpectrum(); imp.setProcessor(null, ps)". A compute op rebuilds the spectrum (it reads
  // the source images, which a size op cannot), the size op puts it in the image: whatever depth the image had becomes 8 bits.
  defineOp('fftPowerSpectrum', {
    kind: 'compute', version: 1, stack: 'plane', rgb: 'gray', channels: 'one',
    validate() {},
    scratchBytes(info) {
      let side = 2;
      for (const s of (info.docs || [])) side = Math.max(side, sideOf(s.width, s.height));
      if (side > MAX_PADDED) return 0;
      return side * side * 4 * 3;
    },
    async run(view, params, roi, io) {
      const meta = view.provenance && view.provenance.fft;
      if (!meta || (meta.kind !== 'fft' && meta.kind !== 'fdmath')) throw ijError('IJ_FFT_NOT_FD', 'frequency domain image required');
      const hk = hooksOf(io, 'op.fftPowerSpectrum');
      const built = await rebuildFht(meta, io, { check: hk.check, tick: (x) => hk.tick(0.6 * x) }, new Map());
      const ps = await powerSpectrum(built.fht, built.n, { check: hk.check, tick: (x) => hk.tick(0.6 + 0.4 * x) });
      io.transfer(ps.ps8.buffer);
      return { n: built.n, ps: ps.ps8 };
    }
  });

  defineOp('fftRedisplay', {
    kind: 'size', version: 1, stack: 'whole', rgb: false,
    validate(p) {
      if (!ArrayBuffer.isView(p.ps) || p.ps.constructor.name !== 'Uint8Array' || !Number.isInteger(Math.sqrt(p.ps.length)) || p.ps.length < 4) throw ijError('IJ_BAD_ARGS', 'ps');
    },
    scratchBytes: (info, p) => (p && p.ps ? p.ps.length : 0) * 2,
    async run(view, p, roi, io) {
      const n = Math.sqrt(p.ps.length);
      return {
        width: n, height: n, bitDepth: 8,
        channels: [{ data: p.ps.slice(), name: view.channels[0].name, color: '#ffffff', display: { min: 0, max: 255, lut: 'Grays', invert: false } }]
      };
    }
  });

  // ---- fdMath ---------------------------------------------------------------------------------------------------
  const isPow2Square = (v) => v.width === v.height && v.width >= 2 && (v.width & (v.width - 1)) === 0;
  const calScaled = (c) => (root.IJGeom && root.IJGeom.isScaled ? root.IJGeom.isScaled(c) : !!c && (c.pixelWidth !== 1 || c.pixelHeight !== 1 || (c.unit && c.unit !== 'pixel')));
  const calEquals = (a, b) => (a.pixelWidth || 1) === (b.pixelWidth || 1) && (a.pixelHeight || 1) === (b.pixelHeight || 1) && (a.pixelDepth || 1) === (b.pixelDepth || 1) && (a.unit || 'pixel') === (b.unit || 'pixel');
  const FD_OPS = ['correlate', 'convolve', 'deconvolve'];

  // FFTMath.doMath: params { op, inverse, title, same, fd1, fd2, channel2 }; docIds [image1, image2?, + the sources of fd1 / fd2].
  defineOp('fdMath', {
    kind: 'newdoc', version: 1, stack: 'plane', rgb: 'whole', channels: 'one', roi: 'ignore', preview: false,
    validate(p) {
      if (FD_OPS.indexOf(p.op) < 0) throw ijError('IJ_BAD_ARGS', 'op');
      if (p.weighted !== undefined && typeof p.weighted !== 'boolean') throw ijError('IJ_BAD_ARGS', 'weighted');
      if (typeof p.inverse !== 'boolean') throw ijError('IJ_BAD_ARGS', 'inverse');
      if (typeof p.title !== 'string' || !p.title || p.title.length > 255) throw ijError('IJ_BAD_ARGS', 'title');
      if (p.same !== undefined && typeof p.same !== 'boolean') throw ijError('IJ_BAD_ARGS', 'same');
      if (p.channel2 !== undefined && !Number.isInteger(p.channel2)) throw ijError('IJ_BAD_ARGS', 'channel2');
    },
    scratchBytes(info) {
      const side = Math.max(2, sideOf(info.width, info.height));
      if (side > MAX_PADDED) return 0;
      return side * side * 4 * 6;
    },
    async run(view, p, roi, io) {
      const hk = hooksOf(io, 'op.fdMath');
      const c1 = view.rgb ? 0 : channelOfView(view, io);
      const second = !p.same && io.docIds.length > 1 ? io.docIds[1] : null;
      let v2 = view, c2 = c1;
      if (second !== null) {
        v2 = io.readDoc(second);
        c2 = v2.rgb ? 0 : (Number.isInteger(p.channel2) && p.channel2 >= 0 && p.channel2 < v2.channels.length ? p.channel2 : (v2.active || 0));
      }
      if (!isPow2Square(view) || !isPow2Square(v2)) throw ijError('IJ_FFT_MATH_POW2', 'images must be a power of 2 size');
      if (view.width !== v2.width) throw ijError('IJ_FFT_MATH_SIZE', 'images must be the same size');
      const weighted = !!p.weighted;
      const operand = (v, id, c, fd) => {
        if (fd) return fd;
        const bd = v.rgb ? 32 : v.bitDepth;
        return { kind: 'img', sourceDocId: id, channel: c, bitDepth: bd, n: v.width, weighted, fingerprint: fingerprint(plainPlane(v, c, weighted, true), bd, hk) };
      };
      const a = operand(view, view.id, c1, p.fd1);
      const b = second === null ? a : operand(v2, second, c2, p.fd2);
      const meta = { kind: 'fdmath', op: p.op, a, b };
      const built = await rebuildFht(meta, io, { check: hk.check, tick: (x) => hk.tick(0.5 * x) }, new Map());
      const n = built.n;
      let data;
      const provenance = Object.assign({}, view.provenance);
      delete provenance.fft; delete provenance.fftInverse;
      if (p.inverse) {
        data = built.fht;   // the result of the math is private to this run
        await rc2DFHT(data, true, n, { check: hk.check, tick: (x) => hk.tick(0.5 + 0.5 * x) });
        swapQuadrants(data, n, n, true, hk);
      } else {
        const ps = await powerSpectrum(built.fht, n, { check: hk.check, tick: (x) => hk.tick(0.5 + 0.5 * x) });
        data = Float32Array.from(ps.ps8);
        provenance.fft = meta;
      }
      const r = floatMinMax(data, hk);
      // cal3 = cal1.scaled() ? cal1 : cal2; two different scaled calibrations: none
      const cal1 = view.calibration, cal2 = v2.calibration;
      let cal = calScaled(cal1) ? cal1 : cal2;
      if (calScaled(cal1) && calScaled(cal2) && !calEquals(cal1, cal2)) cal = null;
      const calibration = cal ? Object.assign({}, cal) : { pixelWidth: 1, pixelHeight: 1, pixelDepth: 1, unit: 'pixel' };
      return [{
        name: p.title, width: n, height: n, bitDepth: 32, calibration, provenance,
        channels: [{ name: view.channels[c1].name, color: '#ffffff', data, display: { min: r.min, max: r.max, lut: 'Grays', invert: false } }]
      }];
    }
  });

  // ---- fftFilterPrep / fftCustom ---------------------------------------------------------------------------------
  // FFTCustomFilter.getFilter + resizeFilter: the chosen image as an 8-bit (convertToByte(true)) or float filter, resized (nearest
  // neighbour, ImageProcessor's default interpolation) to the transform's side. A compute op on the FILTER image.
  const customSide = (w, h) => { const m = Math.max(w, h); let i = 2; while (i < 1.5 * m) i *= 2; return i; };

  defineOp('fftFilterPrep', {
    kind: 'compute', version: 1, stack: 'plane', rgb: 'gray', channels: 'one',
    validate(p) { if (!Number.isInteger(p.side) || p.side < 2 || p.side > MAX_PADDED) throw ijError('IJ_BAD_ARGS', 'side'); },
    scratchBytes: (info, p) => (p ? p.side * p.side * 5 : 0) + info.width * info.height * 4,
    async run(view, p, roi, io) {
      if (view.nZ * view.nT > 1) throw ijError('IJ_FFT_FILTER_STACK', 'the filter cannot be a stack');
      const c = channelOfView(view, io), ch = view.channels[c], W = view.width, H = view.height, bd = view.bitDepth;
      const src = ch.data, isFloat = bd === 32;
      let px = src;
      if (bd === 16) {
        // TypeConverter.convertShortToByte: scale = 256.0/(max-min+1), value = (int)((v-min)*scale+0.5), clamped
        const d = ch.display || {};
        const lo = d.min !== undefined ? Math.trunc(d.min) : 0, hi = d.max !== undefined ? Math.trunc(d.max) : 65535;
        const scale = 256.0 / (hi - lo + 1);
        px = new Uint8Array(src.length);
        for (let i = 0; i < src.length; i++) { let v = src[i] - lo; if (v < 0) v = 0; v = d2i(v * scale + 0.5); px[i] = v > 255 ? 255 : v; }
      }
      const side = p.side;
      let out;
      if (W !== side || H !== side) {
        // ByteProcessor / FloatProcessor.resize(side, side) with no interpolation: pixels[width*(int)ys + (int)xs]
        out = new (isFloat ? Float32Array : Uint8Array)(side * side);
        const sx = W / 2.0, sy = H / 2.0, dc = side / 2.0, xScale = side / W, yScale = side / H;
        for (let y = 0; y < side; y++) {
          const ys = (y - dc) / yScale + sy, row = W * d2i(ys);
          for (let x = 0; x < side; x++) out[y * side + x] = px[row + d2i((x - dc) / xScale + sx)];
        }
      } else out = px.slice();
      io.transfer(out.buffer);
      return { data: out, isFloat, side };
    }
  });

  defineOp('fftCustom', {
    kind: 'pixel', version: 1, stack: 'ask', rgb: 'whole', channels: 'one', roi: 'ignore', preview: false,
    validate(p) {
      if (!Number.isInteger(p.side) || p.side < 2 || p.side > MAX_PADDED) throw ijError('IJ_BAD_ARGS', 'side');
      if (p.stretch !== undefined && p.stretch !== null && !(Number.isInteger(p.stretch.z) && Number.isInteger(p.stretch.t) && typeof p.stretch.single === 'boolean')) throw ijError('IJ_BAD_ARGS', 'stretch');
      if (!ArrayBuffer.isView(p.filter) || p.filter.constructor.name !== (p.isFloat ? 'Float32Array' : 'Uint8Array') || p.filter.length !== p.side * p.side) throw ijError('IJ_BAD_ARGS', 'filter');
    },
    scratchBytes(info, p) { const s = p ? p.side : customSide(info.width, info.height); return s * s * 8 + info.width * info.height * 4; },
    prepare(view, c, p, ctx) {
      const bd = view.bitDepth;
      const hk0 = ctx ? { check: () => ctx.check(), tick: (f) => ctx.tick(f, 'op.fftCustom') } : noHooks;
      if (view.rgb) {
        // the three colour planes are one image: the first channel to ask runs the whole filter, the others take their plane of it
        let st = rgbRuns.get(view);
        if (!st) { st = { promise: null }; rgbRuns.set(view, st); }
        return {
          apron: { x: 0, y: 0 },
          whole: true,
          async region() {
            if (!st.promise) st.promise = customRgb(view, p, hk0);
            return (await st.promise)[c];
          }
        };
      }
      return {
        apron: { x: 0, y: 0 },
        whole: true,
        async region(full, rect) {
          const W = full.width, H = full.height;
          const side = customSide(W, H);
          if (side !== p.side) throw ijError('IJ_BAD_ARGS', 'side');
          const hk = hk0;
          // newFHT: tileMirror(ip, size, size, rect.x, rect.y) with rect = the WHOLE image centred in the transform; the ip.crop() inside
          // tileMirror is the selection's bounding rectangle when there is one
          const sel = ctx && ctx.selection ? { x: ctx.selection.x, y: ctx.selection.y, w: ctx.selection.w, h: ctx.selection.h } : { x: 0, y: 0, w: W, h: H };
          const rx = Math.round((side - W) / 2.0), ry = Math.round((side - H) / 2.0);
          const tile = tileMirror(cropRect(full.data, W, sel), sel.w, sel.h, side, side, rx, ry, hk);
          await rc2DFHT(tile, false, side, { check: hk.check, tick: (f) => hk.tick(0.05 + 0.4 * f) });
          // customFilter: fht.swapQuadrants(filter); fht[i] *= filter (float) or (float)(fht[i]*(filter.get(i)/255.0)); swap back
          const flt = swapQuadrants(p.filter, side, side, false);
          if (p.isFloat) for (let i = 0; i < tile.length; i++) tile[i] = tile[i] * flt[i];
          else for (let i = 0; i < tile.length; i++) tile[i] = tile[i] * (flt[i] / 255.0);
          await rc2DFHT(tile, true, side, { check: hk.check, tick: (f) => hk.tick(0.5 + 0.4 * f) });
          const padRange = floatMinMax(tile, hk);
          const crop = new Float32Array(W * H);
          for (let y = 0; y < H; y++) crop.set(tile.subarray((ry + y) * side + rx, (ry + y) * side + rx + W), y * W);
          const range = (padRange.min === 0 && padRange.max === 0) ? floatMinMax(crop, hk) : padRange;
          // convertToByte(true) / convertToShort(true): scaled by the display range of the crop, which is the padded array's
          return floatToType(crop, bd, true, fround(range.min), fround(range.max));
        }
      };
    }
  });

  /* java.awt.Color.RGBtoHSB / HSBtoRGB (float arithmetic), what ColorProcessor.getBrightness / setBrightness use. */
  function rgbBrightnessHsb(r, g, b, out) {
    let cmax = r > g ? r : g; if (b > cmax) cmax = b;
    let cmin = r < g ? r : g; if (b < cmin) cmin = b;
    const brightness = fround(cmax / 255.0);
    const saturation = cmax !== 0 ? fround(fround(cmax - cmin) / fround(cmax)) : 0;
    let hue;
    if (saturation === 0) hue = 0;
    else {
      const redc = fround(fround(cmax - r) / fround(cmax - cmin)), greenc = fround(fround(cmax - g) / fround(cmax - cmin)), bluec = fround(fround(cmax - b) / fround(cmax - cmin));
      if (r === cmax) hue = fround(bluec - greenc);
      else if (g === cmax) hue = fround(fround(2.0 + redc) - bluec);
      else hue = fround(fround(4.0 + greenc) - redc);
      hue = fround(hue / 6.0);
      if (hue < 0) hue = fround(hue + 1.0);
    }
    out[0] = hue; out[1] = saturation; out[2] = brightness;
  }
  function hsbToRgb(hue, saturation, brightness) {
    const c = (v) => d2i(fround(fround(v * 255.0) + 0.5));
    if (saturation === 0) { const v = c(brightness); return [v, v, v]; }
    const h = fround(fround(hue - Math.floor(hue)) * 6.0);
    const fr = fround(h - Math.floor(h));
    const p = fround(brightness * fround(1.0 - saturation));
    const q = fround(brightness * fround(1.0 - fround(saturation * fr)));
    const t = fround(brightness * fround(1.0 - fround(saturation * fround(1.0 - fr))));
    switch (d2i(h)) {
      case 0: return [c(brightness), c(t), c(p)];
      case 1: return [c(q), c(brightness), c(p)];
      case 2: return [c(p), c(brightness), c(t)];
      case 3: return [c(p), c(q), c(brightness)];
      case 4: return [c(t), c(p), c(brightness)];
      default: return [c(brightness), c(p), c(q)];
    }
  }
  const rgbRuns = new WeakMap();

  /* FFTCustomFilter.run on a ColorProcessor: newFHT filters ip.getBrightness() (HSB value, 0..1, the whole image whatever the selection), doInverseTransform
   * puts it back with setBrightness (hue and saturation of the original, brightness clamped to 0..1); the last image of the run is then stretched by
   * ContrastEnhancer.stretchHistogram(imp, 0.0): ColorProcessor.setMinAndMax(min, max) of the first and last occupied grey level (the weights 1/3),
   * (int)(256.0*(v-min)/(max-min)) on each colour. `p.stretch` = { z, t, single }: the plane on screen when the run ends. ColorProcessor.setMinAndMax
   * first calls reset(), which copies the snapshot back: a single image has one (PlugInFilterRunner takes it for Undo), so its table is applied to the
   * ORIGINAL pixels and the filtered brightness is gone; the planes of a stack (no snapshot) keep the filtered pixels the table is applied to. */
  async function customRgb(view, p, hk) {
    const W = view.width, H = view.height, n = W * H;
    const R = view.channels[0].data, G = view.channels[1].data, B = view.channels[2].data;
    const side = customSide(W, H);
    if (side !== p.side) throw ijError('IJ_BAD_ARGS', 'side');
    const hsb = [0, 0, 0], bright = new Float32Array(n);
    for (let i = 0; i < n; i++) { rgbBrightnessHsb(R[i], G[i], B[i], hsb); bright[i] = hsb[2]; }
    const rx = Math.round((side - W) / 2.0), ry = Math.round((side - H) / 2.0);
    const tile = tileMirror(bright, W, H, side, side, rx, ry, hk);
    await rc2DFHT(tile, false, side, { check: hk.check, tick: (f) => hk.tick(0.05 + 0.4 * f) });
    const flt = swapQuadrants(p.filter, side, side, false);
    if (p.isFloat) for (let i = 0; i < tile.length; i++) tile[i] = tile[i] * flt[i];
    else for (let i = 0; i < tile.length; i++) tile[i] = tile[i] * (flt[i] / 255.0);
    await rc2DFHT(tile, true, side, { check: hk.check, tick: (f) => hk.tick(0.5 + 0.4 * f) });
    const out = [new Uint8Array(n), new Uint8Array(n), new Uint8Array(n)];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        rgbBrightnessHsb(R[i], G[i], B[i], hsb);
        let b = tile[(ry + y) * side + rx + x];
        if (b < 0) b = 0;
        if (b > 1.0) b = 1.0;
        const q = hsbToRgb(hsb[0], hsb[1], b);
        out[0][i] = q[0]; out[1][i] = q[1]; out[2][i] = q[2];
      }
    }
    if (p.stretch && p.stretch.z === view.z && p.stretch.t === view.t) {
      const hist = new Int32Array(256);
      const w3 = 0.3333333333333333;
      for (let i = 0; i < n; i++) hist[(out[0][i] * w3 + out[1][i] * w3 + out[2][i] * w3 + 0.5) | 0]++;
      let hmin = 0, hmax = 255;
      while (hmin < 255 && hist[hmin] === 0) hmin++;
      while (hmax > 0 && hist[hmax] === 0) hmax--;
      if (hmax > hmin) {
        const lut = new Uint8Array(256);
        for (let i = 0; i < 256; i++) { let v = d2i(256.0 * (i - hmin) / (hmax - hmin)); if (v < 0) v = 0; if (v > 255) v = 255; lut[i] = v; }
        const base = p.stretch.single ? [R, G, B] : out;
        for (let k = 0; k < 3; k++) { const o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = lut[base[k][i]]; out[k] = o; }
      }
    }
    return out;
  }

  // ---- Inverse FFT of a "Complex of …" stack ----------------------------------------------------------------------
  /* FFT.doComplexInverseTransform / c2c2DFFT / cplxFHT (FFT.java): the Real and Imaginary slices (swapped) are turned into the FHT input row by row,
   * inverse transformed twice, then the result is cut back to the original size (unpad) and its display range reset. params { name, origW, origH }. */
  defineOp('fftInverseComplex', {
    kind: 'newdoc', version: 1, stack: 'whole', rgb: false, channels: 'one', roi: 'ignore', preview: false,
    validate(p) {
      if (typeof p.name !== 'string' || !p.name || p.name.length > 4096) throw ijError('IJ_BAD_ARGS', 'name');
      for (const k of ['origW', 'origH']) if (p[k] !== undefined && p[k] !== null && !Number.isInteger(p[k])) throw ijError('IJ_BAD_ARGS', k);
    },
    scratchBytes(info) { const n = info.width; return n * n * 4 * 8; },
    async run(view, p, roi, io) {
      const n = view.width;
      if (view.nZ * view.nT !== 2 || view.height !== n || n < 2 || (n & (n - 1)) !== 0 || view.bitDepth !== 32) throw ijError('IJ_FFT_NOT_SQUARE', 'a 32-bit square power-of-2 Real / Imaginary stack is needed');
      const hk = hooksOf(io, 'op.inverseFft');
      const re = swapQuadrants(view.channels[0].planes[0], n, n, false), im = swapQuadrants(view.channels[0].planes[1], n, n, false);
      const fht = new Float32Array(n * n);
      const rowsFor = (imag) => {
        for (let row = 0; row < n; row++) {
          const base = row * n, offs = ((n - row) % n) * n;
          for (let c = 0; c < n; c++) {
            const l = offs + (n - c) % n;
            fht[base + c] = imag ? fround(fround(im[base + c] + im[l]) + fround(re[base + c] - re[l])) * 0.5
              : fround(fround(re[base + c] + re[l]) - fround(im[base + c] - im[l])) * 0.5;
          }
        }
      };
      rowsFor(false);
      await rc2DFHT(fht, true, n, { check: hk.check, tick: (f) => hk.tick(0.5 * f) });
      const reOut = fht.slice();
      rowsFor(true);
      await rc2DFHT(fht, true, n, { check: hk.check, tick: (f) => hk.tick(0.5 + 0.5 * f) });
      let planes = [reOut, fht], w = n, h = n;
      // unpad(): nothing for an unpadded spectrum or one that did not come from a padded image
      const ow = p.origW || 0, oh = p.origH || 0;
      if (ow > 0 && oh > 0 && !(ow === n && oh === n)) {
        let i = 2;
        while (i < ow) i *= 2;
        if (!(i === ow && ow === oh)) {
          planes = planes.map((a) => { const o = new Float32Array(ow * oh); for (let y = 0; y < oh; y++) o.set(a.subarray(y * n, y * n + ow), y * ow); return o; });
          w = ow; h = oh;
        }
      }
      const r = floatMinMax(planes[0], hk);
      return [{
        name: p.name, width: w, height: h, bitDepth: 32, nZ: 2, nT: 1, labels: ['Real', 'Imaginary'], calibration: { pixelWidth: 1, pixelHeight: 1, unit: 'pixel' },
        provenance: {},
        channels: [{ name: view.channels[0].name, color: '#ffffff', planes, display: { min: r.min, max: r.max, lut: 'Grays', invert: false } }]
      }];
    }
  });

  // ---- Show Circular Masks -------------------------------------------------------------------------------------
  /* RankFilters.makeLineRadii (RankFilters.java:866-889). */
  function lineRadii(radius) {
    if (radius >= 1.5 && radius < 1.75) radius = 1.75;
    else if (radius >= 2.5 && radius < 2.85) radius = 2.85;
    const r2 = Math.trunc(radius * radius) + 1;
    const kRadius = Math.trunc(Math.sqrt(r2 + 1e-10));
    const kHeight = 2 * kRadius + 1;
    const kernel = new Int32Array(2 * kHeight);
    kernel[2 * kRadius] = -kRadius; kernel[2 * kRadius + 1] = kRadius;
    for (let y = 1; y <= kRadius; y++) {
      const dx = Math.trunc(Math.sqrt(r2 - y * y + 1e-10));
      kernel[2 * (kRadius - y)] = -dx; kernel[2 * (kRadius - y) + 1] = dx;
      kernel[2 * (kRadius + y)] = -dx; kernel[2 * (kRadius + y) + 1] = dx;
    }
    return { kernel, kHeight, kRadius };
  }
  const javaDouble = (r) => (Number.isInteger(r) ? r.toFixed(1) : String(r));

  // ---- bandpass ----------------------------------------------------------------------------------------------
  const STRIPES = ['none', 'horizontal', 'vertical'];
  function validateBandpass(p) {
    if (!isNum(p.large) || p.large < 0 || p.large > 100000) throw ijError('IJ_BAD_ARGS', 'large');
    if (!isNum(p.small) || p.small < 0 || p.small > 100000) throw ijError('IJ_BAD_ARGS', 'small');
    if (p.stripes !== 0 && p.stripes !== 1 && p.stripes !== 2) throw ijError('IJ_BAD_ARGS', 'stripes');
    if (!isNum(p.tolerance) || p.tolerance < 0 || p.tolerance > 100) throw ijError('IJ_BAD_ARGS', 'tolerance');
    for (const k of ['autoscale', 'saturate']) if (typeof p[k] !== 'boolean') throw ijError('IJ_BAD_ARGS', k);
  }

  defineOp('bandpass', {
    kind: 'pixel', version: 1, stack: 'ask', rgb: 'each', channels: 'each', roi: 'bounds', preview: false, display: true,
    validate: validateBandpass,
    scratchBytes(info) {
      const r = info.region || { w: info.width, h: info.height };
      const side = bandpassSide(r.w, r.h);
      if (side > MAX_PADDED) return 0; // region() refuses it with IJ_FFT_TOO_LARGE
      const n = side * side;
      return n * 4 + n * 4 + r.w * r.h * 4;
    },
    prepare(view, c, params, ctx) {
      const bd = view.bitDepth;
      return {
        apron: { x: 0, y: 0 },
        whole: true,
        async region(full, rect) {
          return bandpassPlane(full.data, full.width, rect, bd, params, ctx ? { check: () => ctx.check(), tick: (f) => ctx.tick(f, 'op.bandpass') } : noHooks, null);
        }
      };
    }
  });

  // The image "Display filter" shows (FFTFilter.java:400-404): the multiplier of filterLargeSmall as a 32-bit image, quadrants swapped.
  defineOp('bandpassFilter', {
    kind: 'newdoc', version: 1, stack: 'plane', rgb: 'each', channels: 'one', roi: 'bounds', preview: false,
    validate: validateBandpass,
    scratchBytes(info) {
      let rect;
      try { rect = selectionRect(info.roi, info.width, info.height, null); } catch (e) { return 0; }
      const side = bandpassSide(rect.w, rect.h);
      if (side > MAX_PADDED) return 0;
      return side * side * 4 * 2;
    },
    async run(view, params, roi, io) {
      const rect = selectionRect(roi, view.width, view.height, io);
      const side = bandpassSide(rect.w, rect.h);
      if (side > MAX_PADDED) throw ijError('IJ_FFT_TOO_LARGE', 'padded side ' + side + ' exceeds ' + MAX_PADDED);
      const hk = hooksOf(io, 'op.bandpassFilter');
      const filter = new Float32Array(side * side).fill(1);
      const sink = new Float32Array(side * side).fill(1);
      // the multiplier = filterLargeSmall applied to an array of ones (exactly what Java accumulates in `filter[]`)
      await filterLargeSmall(sink, side, 2.0 * params.large / side, 2.0 * params.small / side, params.stripes, (100.0 - params.tolerance) / 100.0, null, hk);
      filter.set(sink);
      const swapped = swapQuadrants(filter, side, side, false);
      const r = floatMinMax(swapped);
      const ch = view.channels[channelOfView(view, io)];
      return [{
        name: 'Filter', width: side, height: side, bitDepth: 32, calibration: view.calibration ? Object.assign({}, view.calibration) : view.calibration,
        provenance: Object.assign({}, view.provenance),
        channels: [{ name: ch.name, color: '#ffffff', data: swapped, display: { min: r.min, max: r.max > r.min ? r.max : r.min + 1, lut: 'Grays', invert: false } }]
      }];
    }
  });

  // ---- swapQuadrants -----------------------------------------------------------------------------------------
  defineOp('swapQuadrants', {
    kind: 'pixel', version: 1, stack: 'ask', rgb: 'each', channels: 'each', roi: 'ignore', preview: false,
    validate(p, info) { if (info && info.width !== info.height) throw ijError('IJ_FFT_NOT_SQUARE', 'image must be square'); },
    scratchBytes: () => 0,
    prepare() {
      return { apron: { x: 0, y: 0 }, whole: true, fn: (src) => swapQuadrants(src.data, src.width, src.height, false) };
    }
  });


  // ---- directionality ----------------------------------------------------------------------------------------
  defineOp('directionality', {
    kind: 'compute', version: 1, stack: 'plane', rgb: 'gray', channels: 'one',
    validate(p) {
      if (p.method !== 'fourier' && p.method !== 'gradient') throw ijError('IJ_BAD_ARGS', 'method');
      if (!Number.isInteger(p.nbins) || p.nbins < 5 || p.nbins > 720) throw ijError('IJ_BAD_ARGS', 'nbins');
      if (!isNum(p.start) || p.start < -180 || p.start > 180) throw ijError('IJ_BAD_ARGS', 'start');
      if (p.map !== undefined && typeof p.map !== 'boolean') throw ijError('IJ_BAD_ARGS', 'map');
    },
    scratchBytes(info, params) {
      let rect;
      try { rect = selectionRect(info.roi, info.width, info.height, null); } catch (e) { return 0; }
      const n = rect.w * rect.h;
      if (params && params.method === 'fourier') return n * bytesOf(info.bitDepth) + 512 * 512 * 4 + 512 * 512 * 2 + 3600 * 16 + 1048576;
      return n * 4 * 2 + (params && params.map ? n * 4 : 0) + n * bytesOf(info.bitDepth) + 1048576;
    },
    async run(view, params, roi, io) {
      const c = channelOfView(view, io);
      if (!(c >= 0 && c < view.channels.length)) throw ijError('IJ_BAD_ARGS', 'channel');
      const rect = selectionRect(roi, view.width, view.height, io);
      const hk = hooksOf(io, 'op.directionality');
      const out = await directionalityAnalyse(view, params, rect, c, hk);
      if (out.map) io.transfer(out.map.data.buffer);
      return out;
    }
  });

  async function directionalityAnalyse(view, params, rect, c, hk) {
    {
      if (Math.min(rect.w, rect.h) < (params.method === 'fourier' ? 16 : 8)) throw ijError('IJ_DIR_TOO_SMALL', 'the image is too small');
      const data = cropRect(view.channels[c].data, view.width, rect);
      const nb = params.nbins, start = params.start;
      // a uniform region has no orientation (the derivative taps would only give rounding noise)
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < data.length; i++) { const v = data[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
      if (!(hi > lo)) throw ijError('IJ_DIR_NO_SIGNAL', 'the image is uniform');
      let hist, map = null, pieces = 0, piecesAll = 0, side = 0;
      if (params.method === 'fourier') {
        const f = await fourierHistogram(data, rect.w, rect.h, nb, start, hk);
        hist = f.hist; pieces = f.pieces; piecesAll = f.piecesAll; side = f.side;
      } else {
        const g = await gradientHistogram(data, rect.w, rect.h, nb, start, !!params.map, hk);
        hist = g.hist; map = g.map;
      }
      const Wd = 180.0 / (nb - 1);
      const labels = new Array(nb);
      for (let i = 0; i < nb; i++) labels[i] = start + i * Wd;
      const a = analyseHistogram(hist, labels);
      const out = {
        method: params.method, nbins: nb, start, end: start + 180, channel: c, rect, pieces, piecesAll, pieceSide: side,
        bins: labels, histogram: Array.from(hist),
        fit: { a: a.a, b: a.b, c: a.c, d: a.d, sse: a.sse },
        direction: a.direction, dispersion: a.dispersion, amount: a.amount, goodness: a.goodness
      };
      if (map) out.map = { width: rect.w, height: rect.h, data: map, none: GRADIENT_NONE };
      return out;
    }
  }

  /* The orientation map as a document built in the worker: the page never holds the image-sized array. The pixels no gradient reached
   * take the value just under the wheel's range (display index 0 = black), as the page used to write them. args: { docId, channel, roi,
   * method: 'gradient', nbins, start, name }. → { result (the fit, no map), info } */
  const WHEEL_LUT = 'Directionality';
  if (typeof R.defineCommand === 'function') {
    R.defineCommand('doc.dirmap.create', {
      pkg: 'fft', long: true,
      async handler(a, E) {
        if (!a || typeof a !== 'object' || a.docId === undefined || a.docId === null) throw ijError('IJ_BAD_ARGS', 'args');
        const params = { method: 'gradient', nbins: a.nbins, start: a.start, map: true };
        if (!Number.isInteger(params.nbins) || params.nbins < 5 || params.nbins > 720) throw ijError('IJ_BAD_ARGS', 'nbins');
        if (!isNum(params.start) || params.start < -180 || params.start > 180) throw ijError('IJ_BAD_ARGS', 'start');
        if (typeof a.name !== 'string' || !a.name || a.name.length > 255) throw ijError('IJ_BAD_ARGS', 'name');
        if (a.roi && root.IJRoi) root.IJRoi.validate(a.roi);
        return E.lockDocs([a.docId], async () => {
          const view = E.readDoc(a.docId);
          const c = Number.isInteger(a.channel) ? a.channel : (view.active || 0);
          if (!(c >= 0 && c < view.channels.length)) throw ijError('IJ_BAD_ARGS', 'channel');
          const rect = selectionRect(a.roi || null, view.width, view.height, null);
          const n = rect.w * rect.h;
          // the same working set as the compute operation: two float images of the gradients, the map (which becomes the document), the crop
          E.reserve(n * 4 * 3 + n * bytesOf(view.bitDepth) + 1048576);
          const hk = { check: () => E.check(), tick: (f) => E.tick(Math.min(1, Math.max(0, f)), 'op.directionality') };
          const res = await directionalityAnalyse(view, params, rect, c, hk);
          const map = res.map.data, below = params.start - 180 / 255 - 1;
          for (let i = 0; i < map.length; i++) if (map[i] < -1e29) map[i] = below;
          E.check();
          const info = E.createDoc({
            name: a.name, width: rect.w, height: rect.h, bitDepth: 32,
            calibration: view.calibration ? Object.assign({}, view.calibration) : view.calibration,
            channels: [{ name: 'Orientation', color: '#ffffff', data: map, display: { min: params.start - 180 / 255, max: params.start + 180, lut: WHEEL_LUT, invert: false } }]
          }, { provenance: {} });
          delete res.map;
          return { result: res, info };
        });
      }
    });
  }

  // Show Circular Masks (RankFilters.showMasks): a 150 x 150 float stack, one slice per radius 0.5, 1.0 ... 49.5; built here, never on the page.
  if (typeof R.defineCommand === 'function') {
    R.defineCommand('doc.fftMasks.create', {
      pkg: 'fft', long: false,
      async handler(a, E) {
        const W = 150, H = 150, count = 99;
        E.reserve(W * H * 4 * count);
        const planes = [], labels = [];
        for (let k = 1; k <= count; k++) {
          const r = k * 0.5;
          const { kernel, kHeight, kRadius } = lineRadii(r);
          const px = new Float32Array(W * H);
          const y0 = (H >> 1) - (kHeight >> 1);
          for (let i = 0; i < kHeight; i++) {
            const y = y0 + i;
            for (let x = (W >> 1) + kernel[2 * i]; x <= (W >> 1) + kernel[2 * i + 1]; x++) px[y * W + x] = 1;
          }
          planes.push(px);
          labels.push('radius=' + javaDouble(r) + ', size=' + (2 * kRadius + 1));
          E.check();
        }
        const info = E.createDoc({
          name: 'Masks', width: W, height: H, bitDepth: 32, nZ: count, nT: 1, labels,
          channels: [{ name: 'C1', color: '#ffffff', planes, display: { min: 0, max: 1, lut: 'Grays', invert: false } }]
        }, { provenance: {} });
        return { info };
      }
    });
  }

  root.IJFftPkg = {
    gaussFit, analyseHistogram, gradientHistogram, fourierHistogram, DIR_KD, DIR_KS, PIECE_MAX,
    fhtTables, dfht3, rc2DFHT, swapQuadrants, powerSpectrum, powerSpectrumMean, forwardFht, padToFloat, applyMask, tileMirror, filterLargeSmall,
    bandpassPlane, bandpassSide, stretchRange, floatToType, meanOf, fingerprint, MAX_PADDED, STRIPES,
    leafDocIds, fhtMath, customSide, lineRadii, complexOf
  };
})(typeof self !== 'undefined' ? self : globalThis);
