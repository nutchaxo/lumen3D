/* ij-proc-shared.js — primitives shared by the processing packages of the Advanced Studio.
 *
 * Classic script, page and worker, loaded after ij-core.js / ij-analysis.js and before every
 * ij-proc-<pkg>.js (PLAN-wave2 §2.4). W0-owned: a package never edits this file; it reports what
 * it misses. Attaches `IJShared` to `self`.
 *
 *   IJShared.makeFloatEDM(mask8, w, h, opts) → Float32Array   exact Euclidean distance map
 *   IJShared.makeFloatEDMAsync(mask8, w, h, opts) → Promise   same, awaiting opts.check()/opts.tick(fraction) about every 2^19 pixels
 *   IJShared.maskToRoi(mask8, w, h) → ROI | null              ThresholdToSelection-compatible
 *   IJShared.thresholdMask(ch, lower, upper) → Uint8Array     255 inside [lower, upper], else 0
 *   IJShared.lightBackgroundInvert(light, invertedLut) → bool the "light background" convention
 *   IJShared.hasInvertedLut(display) → bool
 *   IJShared.JavaRandom(seed) → exact java.util.Random (next/nextInt/nextLong/nextDouble/nextFloat/nextBoolean/nextGaussian/setSeed)
 *
 * Reference: ImageJ 1.54f (public domain).
 */
(function (root) {
  'use strict';
  const fround = Math.fround, msqrt = Math.sqrt; // locals: a global lookup is slow in a sandboxed realm

  function fail(code, message) {
    const e = new Error(message || code);
    e.code = code;
    return e;
  }

  /* ij.plugin.filter.EDM.makeFloatEDM(ImageProcessor ip, int backgroundValue, boolean edgesAreBackground),
   * ported line by line. The two-pass exact algorithm: for every pixel the nearest background point
   * found so far is remembered per column (`points`), a line is processed left to right and right to
   * left, then the whole image bottom to top, each pixel taking the closest of its own column's
   * candidate, the diagonal one and the previous one in the sweep. A point is packed as
   * `x | y << 16` in a Java int; -1 means "none".
   *
   * This port is written from the documented algorithm; the golden fixtures recorded from a real
   * ImageJ 1.54f (PLAN-wave2 §6, tests/fixtures/ij-wave2/seg) validate it bit for bit.
   *
   *   mask8   Uint8Array w·h; a pixel is background when it equals opts.backgroundValue (default 0:
   *           white-on-black masks, Prefs.blackBackground = true and a normal LUT), foreground otherwise
   *   opts.edgesAreBackground  false (default): the image edge is not a background (scipy's
   *           distance_transform_edt convention); true: pixels outside count as background
   *   returns the distance in pixels (the square root is taken at the end, as FloatProcessor.sqrt()).
   *   An image without any background pixel keeps ImageJ's value sqrt(2^31) ≈ 46341.
   *
   * Cooperative: the work is one generator (`edmSteps`) that yields its progress (0..1) about every 2^19 pixels.
   * `makeFloatEDM` (synchronous, the historical signature) runs it to the end; `makeFloatEDMAsync` awaits
   * `opts.tick(fraction)` (and `opts.check()`) at every yield, so a caller inside the engine can report progress
   * and be cancelled (an exception thrown by either aborts the transform). Both run the same code. */
  const EDM_YIELD_PIXELS = 1 << 19;
  function* edmSteps(mask8, w, h, opts) {
    const o = opts || {};
    const backgroundValue = o.backgroundValue === undefined ? 0 : o.backgroundValue;
    const edgesAreBackground = !!o.edgesAreBackground;
    if (!(Number.isInteger(w) && Number.isInteger(h) && w > 0 && h > 0) || !mask8 || mask8.length !== w * h) throw fail('IJ_BAD_ARGS', 'edm size');
    const n = w * h;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) if (mask8[i] !== backgroundValue) out[i] = 3.4028234663852886e38; // Float.MAX_VALUE
    const pointBufs = [new Int32Array(w), new Int32Array(w)];
    const MAXI = 2147483647;
    let yDist = MAXI; // used only when the edges are background

    /* One line, both directions. Each foreground pixel takes the nearest of three candidates — the point remembered
     * for its column (previous line), the diagonal one and the previous one of the sweep (EDM.minDist2) — and keeps the
     * smaller of that squared distance and what an earlier sweep left in `out`. */
    function edmLine(offset, y) {
      let points = pointBufs[0]; // left-to-right pass
      let pPrev = -1, pDiag = -1, pNextDiag;
      const edgeBg = yDist !== MAXI;
      let distSqr = MAXI; // used only if the edges are background
      for (let x = 0; x < w; x++, offset++) {
        pNextDiag = points[x];
        if (mask8[offset] === backgroundValue) {
          points[x] = x | (y << 16);
        } else {
          if (edgeBg) distSqr = (x + 1 < yDist) ? (x + 1) * (x + 1) : yDist * yDist;
          const p0 = pNextDiag; // points[x] before this pixel
          let nearest = p0;
          let dsq = distSqr;
          if (p0 !== -1) {
            const dx = x - (p0 & 0xffff), dy = y - ((p0 >> 16) & 0xffff);
            const d = dx * dx + dy * dy;
            if (d < dsq) dsq = d;
          }
          if (pDiag !== p0 && pDiag !== -1) {
            const dx = x - (pDiag & 0xffff), dy = y - ((pDiag >> 16) & 0xffff);
            const d = dx * dx + dy * dy;
            if (d < dsq) { nearest = pDiag; dsq = d; }
          }
          if (pPrev !== pDiag && pPrev !== -1) {
            const dx = x - (pPrev & 0xffff), dy = y - ((pPrev >> 16) & 0xffff);
            const d = dx * dx + dy * dy;
            if (d < dsq) { nearest = pPrev; dsq = d; }
          }
          points[x] = nearest;
          const d2 = fround(dsq); // stored into a Float32Array: (float) distSqr
          if (out[offset] > d2) out[offset] = d2;
        }
        pPrev = points[x];
        pDiag = pNextDiag;
      }
      offset--; // the last pixel of the line
      points = pointBufs[1]; // right-to-left pass
      pPrev = -1; pDiag = -1;
      for (let x = w - 1; x >= 0; x--, offset--) {
        pNextDiag = points[x];
        if (mask8[offset] === backgroundValue) {
          points[x] = x | (y << 16);
        } else {
          if (edgeBg) distSqr = (w - x < yDist) ? (w - x) * (w - x) : yDist * yDist;
          const p0 = pNextDiag;
          let nearest = p0;
          let dsq = distSqr;
          if (p0 !== -1) {
            const dx = x - (p0 & 0xffff), dy = y - ((p0 >> 16) & 0xffff);
            const d = dx * dx + dy * dy;
            if (d < dsq) dsq = d;
          }
          if (pDiag !== p0 && pDiag !== -1) {
            const dx = x - (pDiag & 0xffff), dy = y - ((pDiag >> 16) & 0xffff);
            const d = dx * dx + dy * dy;
            if (d < dsq) { nearest = pDiag; dsq = d; }
          }
          if (pPrev !== pDiag && pPrev !== -1) {
            const dx = x - (pPrev & 0xffff), dy = y - ((pPrev >> 16) & 0xffff);
            const d = dx * dx + dy * dy;
            if (d < dsq) { nearest = pPrev; dsq = d; }
          }
          points[x] = nearest;
          const d2 = fround(dsq);
          if (out[offset] > d2) out[offset] = d2;
        }
        pPrev = points[x];
        pDiag = pNextDiag;
      }
    }

    const rowsPerYield = Math.max(1, Math.floor(EDM_YIELD_PIXELS / w));
    yield 0;
    // passes 1 & 2: increasing y (and both x directions inside edmLine)
    pointBufs[0].fill(-1); pointBufs[1].fill(-1);
    for (let y = 0; y < h; y++) {
      if (edgesAreBackground) yDist = y + 1; // distance to the nearest background point along y
      edmLine(y * w, y);
      if ((y + 1) % rowsPerYield === 0) yield 0.45 * ((y + 1) / h);
    }
    // passes 3 & 4: decreasing y
    pointBufs[0].fill(-1); pointBufs[1].fill(-1);
    for (let y = h - 1; y >= 0; y--) {
      if (edgesAreBackground) yDist = h - y;
      edmLine(y * w, y);
      if ((h - y) % rowsPerYield === 0) yield 0.45 + 0.45 * ((h - y) / h);
    }
    // fp.sqrt(): v <= 0 → 0, else (float) msqrt(v)
    const sqrtChunk = EDM_YIELD_PIXELS * 4;
    for (let a = 0; a < n; a += sqrtChunk) {
      const e = Math.min(n, a + sqrtChunk);
      for (let i = a; i < e; i++) { const v = out[i]; out[i] = v <= 0 ? 0 : msqrt(v); }
      yield 0.9 + 0.1 * (e / n);
    }
    return out;
  }

  function makeFloatEDM(mask8, w, h, opts) {
    const g = edmSteps(mask8, w, h, opts);
    for (;;) { const r = g.next(); if (r.done) return r.value; }
  }

  async function makeFloatEDMAsync(mask8, w, h, opts) {
    const o = opts || {};
    const g = edmSteps(mask8, w, h, o);
    for (;;) {
      const r = g.next();
      if (r.done) return r.value;
      if (o.check) await o.check();
      if (o.tick) await o.tick(r.value);
    }
  }

  /* 255 where lower <= v <= upper (NaN never), else 0 — the 8-bit mask ImageJ's Create Mask and
   * Convert to Mask build from a threshold. */
  function thresholdMask(ch, lower, upper) {
    const d = ch.data, n = d.length;
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i++) { const v = d[i]; if (v >= lower && v <= upper) out[i] = 255; }
    return out;
  }

  /* A mask (0 / non-0, w·h) as a selection: a rectangle when the set pixels fill their bounding
   * box, else a `mask` ROI (exact pixel set, runs as a Uint32Array); null when nothing is set.
   * A selection made of a huge number of runs throws IJ_ROI_TOO_COMPLEX (IJRoi.fromMask). The
   * traced outline of the pixel set (what ImageJ's ThresholdToSelection builds) is IJRoi.outlines. */
  function maskToRoi(mask8, w, h) {
    const IJRoi = root.IJRoi;
    if (!IJRoi) throw fail('IJ_MODULE_MISSING', 'IJRoi');
    const r = IJRoi.fromMask(mask8, w, h);
    if (!r.w || !r.h) return null;
    let on = 0;
    for (let i = 1; i < r.rle.length; i += 2) on += r.rle[i];
    if (on === r.w * r.h) return { type: 'rect', x: r.x, y: r.y, w: r.w, h: r.h };
    return r;
  }

  /* ImageJ's "light background" convention (BackgroundSubtracter, Find Maxima, Top Hat …):
   *   invert = (lightBackground && !ip.isInvertedLut()) || (!lightBackground && ip.isInvertedLut())
   * i.e. the data is inverted when the user says the background is light on a normal LUT, or says
   * nothing on an inverting LUT. */
  function lightBackgroundInvert(lightBackground, invertedLut) {
    return (!!lightBackground && !invertedLut) || (!lightBackground && !!invertedLut);
  }
  /* A channel shows with an inverting LUT when its display says `invert`. */
  function hasInvertedLut(display) { return !!(display && display.invert); }

  /* java.util.Random, exact (JDK 8-21 algorithm; Random.nextGaussian keeps the legacy polar method).
   * The 48-bit state is two 24-bit halves held in doubles: every partial product stays below 2^53,
   * so no BigInt in the generator loop.
   *   state' = (state * 0x5DEECE66D + 0xB) mod 2^48       multiplier = M_HI * 2^24 + M_LO
   *   next(bits) = (int)(state' >>> (48 - bits))
   * `seed` of the constructor / setSeed: a safe-integer Number or a BigInt (a Java long); the
   * scrambling (seed ^ 0x5DEECE66D) & (2^48 - 1) is done once in BigInt. A Java `(int)` cast of a
   * seed is the caller's business. nextLong returns a BigInt (a Java long does not fit a double). */
  const JR_M_HI = 0x5DE, JR_M_LO = 0xECE66D, JR_ADD = 0xB, JR_2P24 = 16777216, JR_2P27 = 134217728;
  const JR_MASK48 = (1n << 48n) - 1n, JR_MULT = 0x5DEECE66Dn;
  let jrUniq = 8682522807148012n;

  class JavaRandom {
    constructor(seed) {
      if (seed === undefined) { jrUniq = BigInt.asUintN(64, jrUniq * 1181783497276652981n); seed = jrUniq ^ BigInt(Date.now()); }
      this.setSeed(seed);
    }
    setSeed(seed) {
      let b;
      if (typeof seed === 'bigint') b = seed;
      else if (typeof seed === 'number' && Number.isSafeInteger(Math.trunc(seed))) b = BigInt(Math.trunc(seed));
      else throw fail('IJ_BAD_SEED', 'JavaRandom seed must be a safe-integer number or a BigInt');
      const st = (BigInt.asUintN(64, b) ^ JR_MULT) & JR_MASK48;
      this._hi = Number(st >> 24n);
      this._lo = Number(st & 0xFFFFFFn);
      this._haveNext = false;
      this._nextNext = 0;
    }
    next(bits) {
      const lo = this._lo, hi = this._hi;
      const p = lo * JR_M_LO + JR_ADD;                      // < 2^48 + 11
      const carry = Math.floor(p / JR_2P24);
      const nlo = p - carry * JR_2P24;
      const q = hi * JR_M_LO + lo * JR_M_HI + carry;        // < 2^49
      const nhi = q - Math.floor(q / JR_2P24) * JR_2P24;
      this._lo = nlo; this._hi = nhi;
      return Math.floor((nhi * JR_2P24 + nlo) / Math.pow(2, 48 - bits)) | 0;
    }
    nextInt(bound) {
      if (bound === undefined) return this.next(32);
      if (!(bound > 0) || bound > 2147483647 || bound !== Math.floor(bound)) throw new RangeError('bound must be positive');
      let r = this.next(31);
      const m = bound - 1;
      if ((bound & m) === 0) return Math.floor(r * bound / 2147483648); // (int)((bound * (long)r) >> 31), exact: bound is 2^k
      for (let u = r; ((u - (r = u % bound) + m) | 0) < 0; u = this.next(31));
      return r;
    }
    nextLong() { // ((long)next(32) << 32) + next(32)
      const a = this.next(32), b = this.next(32);
      return BigInt.asIntN(64, (BigInt(a) << 32n) + BigInt(b));
    }
    nextBoolean() { return this.next(1) !== 0; }
    nextFloat() { return this.next(24) / 16777216; }
    nextDouble() { const a = this.next(26); return (a * JR_2P27 + this.next(27)) / 9007199254740992; }
    nextGaussian() {
      if (this._haveNext) { this._haveNext = false; return this._nextNext; }
      let v1, v2, s;
      do {
        v1 = 2 * this.nextDouble() - 1;
        v2 = 2 * this.nextDouble() - 1;
        s = v1 * v1 + v2 * v2;
      } while (s >= 1 || s === 0);
      const mul = Math.sqrt(-2 * Math.log(s) / s); // StrictMath.log = fdlibm; V8's Math.log is the same port (asserted on the golden vectors)
      this._nextNext = v2 * mul; this._haveNext = true;
      return v1 * mul;
    }
  }

  /* ij.IJ.d2s(n, decimalPlaces) of 1.54p:
   *     NaN / Infinity → ""+n;  n == Float.MAX_VALUE → "3.4e38";  decimalPlaces < 0 → sf[min(-p, 9)] = DecimalFormat("0.0…E0")
   *     else df[min(p, 9)] = DecimalFormat("0.0…"), df[0] with RoundingMode.HALF_UP, every other one HALF_EVEN (the default).
   * java.text.DecimalFormat does not round the binary value: DigitList.set takes the decimal digits of FloatingDecimal (the shortest
   * text that reads back as the same double, which is what Number.prototype.toExponential() gives), pads them with zeros, and rounds
   * that digit string. Only a '5' that is the last digit is a question: when those digits are the exact value of the double it is a
   * true tie (HALF_EVEN / HALF_UP decide); when they are not, the rounding goes the way the exact binary value lies (up when the double
   * is above the decimal text, i.e. when FloatingDecimal rounded the digits down) — DigitList.shouldRoundUp with
   * `valueExactAsDecimal` / `alreadyRounded`. A negative number keeps its sign even when it rounds to zero ("-0.00"), as -0.0 does.
   * Measured against the jar (tests/fixtures/ij-macro/d2s-golden.json): see test_ij_d2s_parity.mjs for the cases that still differ. */
  const D2S_BUF = new DataView(new ArrayBuffer(8));
  /** The exact binary value of |x| as mant · 2^exp (BigInt mant ≥ 0). */
  function binaryOf(x) {
    D2S_BUF.setFloat64(0, Math.abs(x));
    const hi = D2S_BUF.getUint32(0), lo = D2S_BUF.getUint32(4);
    const e = (hi >>> 20) & 0x7ff;
    let mant = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
    let exp;
    if (e === 0) exp = -1074; else { mant |= 1n << 52n; exp = e - 1075; }
    return { mant, exp };
  }
  /** sign(|x| − D·10^k) for the digit string D (no sign, no point). */
  function compareBinaryDecimal(x, D, k) {
    const { mant, exp } = binaryOf(x);
    let a = mant, b = BigInt(D);
    if (exp >= 0) a <<= BigInt(exp); else b <<= BigInt(-exp);
    if (k >= 0) b *= 10n ** BigInt(k); else a *= 10n ** BigInt(-k);
    return a === b ? 0 : a > b ? 1 : -1;
  }
  /* FloatingDecimal.insignificantDigitsNumber: how many low decimal digits of an integer of 2^p2 are below the double's precision. */
  const INSIGNIFICANT = [0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 6, 7, 7, 7, 8, 8, 8, 9, 9, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12,
    12, 12, 13, 13, 13, 14, 14, 14, 15, 15, 15, 15, 16, 16, 16, 17, 17, 17, 18, 18, 18, 19];
  /** FloatingDecimal's digits of |x| (x finite, not 0): { D, e } with |x| ≈ 0.D · 10^e. */
  function decimalDigitsOf(x) {
    const ax = Math.abs(x);
    if (ax === 5e-324) return { D: '49', e: -323 };              // Double.MIN_VALUE: FloatingDecimal writes 4.9E-324
    // an integer below 2^63: FloatingDecimal.dtoa's long path (developLongDigits) — the exact integer, its digits below the
    // precision of the double rounded half up (measured: 2^60 → 1152921504606846980, 7.513014261189027e17 → …902660)
    if (Number.isInteger(ax) && ax >= 1 && ax < 9223372036854775808) {
      const binExp = Math.floor(Math.log2(ax));
      const p2 = binExp - 54;
      const drop = p2 > 1 && p2 < INSIGNIFICANT.length ? INSIGNIFICANT[p2] : 0;
      let v = BigInt(ax);
      if (drop) { const pow = 10n ** BigInt(drop); const rem = v % pow; v /= pow; if (rem * 2n >= pow) v += 1n; }
      const t = v.toString();
      const D = t.replace(/0+$/, '') || '0';
      return { D, e: t.length + drop };
    }
    const s = ax.toExponential();
    const m = /^(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(s);
    const D = (m[1] + (m[2] || '')).replace(/0+$/, '') || '0';
    return { D, e: Number(m[3]) + 1 };
  }
  /**
   * DigitList.set + shouldRoundUp: the first `keep` digits of D (keep may be ≤ 0 or ≥ D.length), rounded. → { digits, e } where the
   * result is 0.digits · 10^e (digits may be '' = zero); a carry past the first digit raises e.
   */
  function roundDigits(x, D, e, keep, halfUp) {
    if (keep >= D.length) return { digits: D, e };
    if (keep < 0) return { digits: '', e };
    const next = D.charCodeAt(keep) - 48;
    let up;
    if (next > 5) up = true;
    else if (next < 5) up = false;
    else if (keep + 1 < D.length) up = true;                       // more digits after the 5 (D has no trailing zeros)
    else {
      // a lone digit 5 below 0.001 (5e-4, 5e-5 …) is reported exact by FloatingDecimal: a tie (measured on the jar, 10 of 10 cases)
      const exact = D === '5' && e <= -3 ? 0 : compareBinaryDecimal(x, D, e - D.length);
      if (exact === 0) up = halfUp ? true : keep > 0 && (D.charCodeAt(keep - 1) - 48) % 2 === 1;
      else up = exact > 0;
    }
    let digits = D.slice(0, keep);
    if (!up) return { digits: digits.replace(/0+$/, ''), e };
    // add one unit at the last kept digit, with carry
    const a = digits.split('');
    let i = a.length - 1;
    while (i >= 0 && a[i] === '9') { a[i] = '0'; i--; }
    if (i < 0) return { digits: '1', e: e + 1 };
    a[i] = String.fromCharCode(a[i].charCodeAt(0) + 1);
    return { digits: a.join('').replace(/0+$/, ''), e };
  }
  function d2s(n, decimalPlaces) {
    if (typeof n !== 'number') n = Number(n);
    if (Number.isNaN(n)) return 'NaN';
    if (n === Infinity) return 'Infinity';
    if (n === -Infinity) return '-Infinity';
    if (n === 3.4028234663852886e38) return '3.4e38';
    let p = Math.trunc(Number(decimalPlaces));
    if (!Number.isFinite(p)) p = 0;
    const sign = n < 0 || Object.is(n, -0) ? '-' : '';
    if (p < 0) {
      // "0.0…0E0": p + 1 significant digits, an exponent without '+'
      p = Math.min(-p, 9);
      if (n === 0) return sign + '0.' + '0'.repeat(p) + 'E0';
      const { D, e } = decimalDigitsOf(n);
      const r = roundDigits(n, D, e, p + 1, false);
      const digits = (r.digits || '0').padEnd(p + 1, '0');
      return sign + digits[0] + '.' + digits.slice(1) + 'E' + (r.e - 1);
    }
    p = Math.min(p, 9);
    let intPart = '0', frac = '';
    if (n !== 0) {
      const { D, e } = decimalDigitsOf(n);
      const r = roundDigits(n, D, e, e + p, p === 0);
      const digits = r.digits;
      if (digits) {
        if (r.e > 0) {
          intPart = digits.slice(0, r.e).padEnd(r.e, '0');
          frac = digits.slice(r.e);
        } else frac = '0'.repeat(-r.e) + digits;
      }
    }
    frac = frac.slice(0, p).padEnd(p, '0');
    return sign + intPart + (p > 0 ? '.' + frac : '');
  }

  root.IJShared = { JavaRandom, makeFloatEDM, makeFloatEDMAsync, thresholdMask, maskToRoi, lightBackgroundInvert, hasInvertedLut, d2s };
})(typeof self !== 'undefined' ? self : globalThis);
