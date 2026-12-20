<?php
/**
 * Lumen3D — server executor of m005-matrix and m006-q30 on a PHP host
 * ===================================================================
 * Until web 1.101.0 a PHP host had no executor of its own for these two migrations: the
 * browser computed every unit from what `unit_inputs` names and posted it with `unit_put`
 * (SPEC §14.10, §15.4). This file computes the same units on the server, with the same
 * arithmetic as the browser handlers (js/migrations/m005-matrix.js, m006-q30.js) and
 * format5.py, from the same inputs (lumen_m005_unit_inputs / lumen_m006_bricks), and stores
 * them through the same validation as an upload (lumen_m005_validate_put /
 * lumen_m006_validate_put), so a job can mix executors and backends freely.
 *
 *   m005 A  t.c.z           one native plane → that plane at every level k ≥ 1 (exact area
 *                           average from level 0), one single-channel LPLN pack per level
 *   m005 B  t.k.c.z.y.x     the 66³ bricks of one 4×4×4 super-block, every column but level
 *                           0's `ll` (the format-4 bricks, linked as they are at finalize)
 *   m005 C  t.k.c.xz|yz.bN  the XZ / YZ cuts of 64 consecutive rows / columns, one orth pack
 *   m005 D  t.k.c.z.y.x     the 32 × 32 × bz cut bricks of one 8×8×8 super-block
 *   m006    t.k.c.z.y.x     the q30 image of every `ll` brick of one 4×4×4 super-block
 *
 * WebP through GD (PHP ≥ 8.1 for lossless): lossless images decode to the same voxels as
 * the other encoders' (probed exactly, lumen_mig_probe_results); lossy ones are libwebp's at
 * the same quality, their bytes differ from Pillow's and from a browser's like those two
 * differ from each other. The dead-zone byte is computed on GD's own decode.
 *
 * A unit may outlast one request on a shared host (a super-block of 64 bricks in five
 * columns is ~1 minute of PHP): stage B and m006 units are made brick by brick, stage A
 * level by level, each piece written to `<store>/.pieces-v1/<unit>/` as soon as it is done, so
 * a request that stops at its time budget (or dies) loses at most the piece in progress.
 * The unit is stored and marked done when its last piece is; the pieces are then removed.
 */
declare(strict_types=1);

/** Where a unit's pieces wait in the job's store; the suffix changes with the piece format, so a newer version never reads older pieces. */
const LUMEN_X5_PIECES_DIR = '.pieces-v1';
/** Planes per piece of a stage-C unit (each reads the 64-row band of that many planes). */
const LUMEN_X5_C_PLANES = 32;
const LUMEN_X5_PITCH = 80;
const LUMEN_X5_PAD = 7;                         // (PITCH − SLICE) / 2
const LUMEN_X5_LOSSY_QUALITY = ['q80' => 80, 'q50' => 50, 'q30' => 30];
/** A lossy column's fallbacks in order (format5._FALLBACKS): the smallest form wins, the more faithful on a tie. */
const LUMEN_X5_FALLBACKS = ['q80' => [[0xFF, 'll'], [0xFE, 'b4']], 'q50' => [[0xFF, 'll'], [0xFE, 'b4']], 'q30' => [[0xFF, 'll']]];

// ── Pixels ───────────────────────────────────────────────────────────────────

/** strtr() map of the bounded quantizer of half-width $e: 0 alone, then bins of 2e + 1 values (SPEC §14.3). */
function lumen_x5_quant_map(int $e): string {
    static $maps = [];
    if (isset($maps[$e])) return $maps[$e];
    $idx = array_fill(0, 256, 0);
    for ($s = 1, $k = 1; $s <= 255; $k++) {
        $hi = min(255, $s + 2 * $e);
        for ($v = $s; $v <= $hi; $v++) $idx[$v] = $k;
        $s = $hi + 1;
    }
    return $maps[$e] = pack('C*', ...$idx);
}

function lumen_x5_byte_range(): string {
    static $all = null;
    return $all ??= pack('C*', ...range(0, 255));
}

/** 720 × 640: the 66² slices centred in 80-px slots with 7 px of edge replication; the 6 last slots zero. */
function lumen_x5_mosaic80(string $b): string {
    $S = LUMEN_V3_SLICE; $P = LUMEN_X5_PITCH; $pad = LUMEN_X5_PAD; $cols = LUMEN_V3_COLS;
    $blank = str_repeat("\0", $P);
    $rows = [];
    for ($R = 0; $R < LUMEN_V3_ROWS; $R++) {
        for ($y = 0; $y < $P; $y++) {
            $j = min($S - 1, max(0, $y - $pad));
            $line = '';
            for ($col = 0; $col < $cols; $col++) {
                $l = $R * $cols + $col;
                if ($l >= $S) { $line .= $blank; continue; }
                $row = substr($b, ($l * $S + $j) * $S, $S);
                $line .= str_repeat($row[0], $pad) . $row . str_repeat($row[$S - 1], $pad);
            }
            $rows[] = $line;
        }
    }
    return implode('', $rows);
}

function lumen_x5_unmosaic80(string $img): string {
    $S = LUMEN_V3_SLICE; $P = LUMEN_X5_PITCH; $W = LUMEN_V5_MOSAIC80_W;
    if (strlen($img) !== $W * LUMEN_V5_MOSAIC80_H) throw new InvalidArgumentException('unmosaic80: not a 720×640 image');
    $out = [];
    for ($l = 0; $l < $S; $l++) {
        $px0 = ($l % LUMEN_V3_COLS) * $P + LUMEN_X5_PAD;
        $py0 = intdiv($l, LUMEN_V3_COLS) * $P + LUMEN_X5_PAD;
        for ($j = 0; $j < $S; $j++) $out[] = substr($img, ($py0 + $j) * $W + $px0, $S);
    }
    return implode('', $out);
}

/**
 * τ ∈ 0..12 minimising the squared error of the 64³ interior once every decoded value ≤ τ is
 * 0, the smallest on a tie (format5.dead_zone). SSE(τ) = SSE(0) + Σ_{t≤τ} (2t·S_t − n_t·t²),
 * n_t the decoded voxels equal to t and S_t the sum of their source values: SSE(0) is common
 * to every τ, so only the running sum is compared. Exact in integers.
 */
function lumen_x5_dead_zone(string $src, string $dec): int {
    $S = LUMEN_V3_SLICE;
    $cnt = array_fill(0, LUMEN_V5_DEAD_ZONE_MAX + 1, 0);
    $sum = array_fill(0, LUMEN_V5_DEAD_ZONE_MAX + 1, 0);
    $set = '';
    for ($t = 1; $t <= LUMEN_V5_DEAD_ZONE_MAX; $t++) $set .= chr($t);
    for ($l = 1; $l <= LUMEN_V3_BRICK; $l++) {
        for ($j = 1; $j <= LUMEN_V3_BRICK; $j++) {
            $o = ($l * $S + $j) * $S + 1;
            $row = substr($dec, $o, LUMEN_V3_BRICK);
            if (strpbrk($row, $set) === false) continue;
            for ($i = 0; $i < LUMEN_V3_BRICK; $i++) {
                $d = ord($row[$i]);
                if ($d >= 1 && $d <= LUMEN_V5_DEAD_ZONE_MAX) { $cnt[$d]++; $sum[$d] += ord($src[$o + $i]); }
            }
        }
    }
    $best = 0; $bestAcc = 0; $acc = 0;
    for ($t = 1; $t <= LUMEN_V5_DEAD_ZONE_MAX; $t++) {
        if ($cnt[$t]) $acc += 2 * $t * $sum[$t] - $cnt[$t] * $t * $t;
        if ($acc < $bestAcc) { $best = $t; $bestAcc = $acc; }
    }
    return $best;
}

/** A truecolor GD image (R = G = B, opaque) of greyscale bytes, through a level-0 PNG. */
function lumen_x5_gd_grey(string $grey, int $w, int $h) {
    $rows = [];
    for ($y = 0; $y < $h; $y++) $rows[] = substr($grey, $y * $w, $w);
    $png = LUMEN_MIG_PNG_SIG
        . lumen_mig_png_chunk('IHDR', pack('NNCCCCC', $w, $h, 8, 0, 0, 0, 0))
        . lumen_mig_png_chunk('IDAT', gzcompress("\0" . implode("\0", $rows), 0))
        . lumen_mig_png_chunk('IEND', '');
    unset($rows);
    $im = @imagecreatefromstring($png);
    if (!$im) throw new RuntimeException('GD cannot read the greyscale image');
    if (!imageistruecolor($im) && !imagepalettetotruecolor($im)) { imagedestroy($im); throw new RuntimeException('GD truecolor conversion failed'); }
    imagealphablending($im, false);
    return $im;
}

/** Lossy WebP (VP8) of a greyscale image at libwebp quality $q; refused unless it sniffs as a lossy $w × $h. */
function lumen_x5_webp_lossy(string $grey, int $w, int $h, int $q): string {
    if (!function_exists('imagewebp')) throw new RuntimeException('no WebP encoder');
    $im = lumen_x5_gd_grey($grey, $w, $h);
    try {
        ob_start();
        $ok = @imagewebp($im, null, $q);
        $bytes = (string)ob_get_clean();
    } finally {
        imagedestroy($im);
    }
    if (!$ok) throw new RuntimeException('imagewebp failed');
    if (lumen_v5_webp_size($bytes) !== [$w, $h, false]) throw new RuntimeException("GD did not encode a lossy WebP of {$w}×{$h}");
    return $bytes;
}

/** Lossy encode of the 720 × 640 mosaic size, sniffed: what m005 and m006 need beyond lossless WebP. */
function lumen_x5_lossy_ok(): bool {
    static $ok = null;
    if ($ok !== null) return $ok;
    try {
        $px = '';
        for ($i = 0; $i < LUMEN_V5_MOSAIC80_W * LUMEN_V5_MOSAIC80_H; $i++) $px .= chr(($i >> 4) & 0x7F);
        $data = lumen_x5_webp_lossy($px, LUMEN_V5_MOSAIC80_W, LUMEN_V5_MOSAIC80_H, 30);
        $ok = strlen(lumen_v3_webp_decode($data, LUMEN_V5_MOSAIC80_W, LUMEN_V5_MOSAIC80_H)) === LUMEN_V5_MOSAIC80_W * LUMEN_V5_MOSAIC80_H;
    } catch (Throwable $e) {
        $ok = false;
    }
    return $ok;
}

/**
 * The stored image of one brick channel in column $cid (format5.encode_brick). $known holds
 * the images of this brick already made ({column => bytes}); a lossy column adds the
 * faithful ones it compares itself with.
 */
function lumen_x5_encode_brick(string $b66, string $cid, array &$known): string {
    if ($cid === 'll') return lumen_v3_encode_brick($b66);
    if ($cid === 'b2' || $cid === 'b4') {
        $idx = strtr($b66, lumen_x5_byte_range(), lumen_x5_quant_map($cid === 'b2' ? 2 : 4));
        return lumen_v3_webp_encode(lumen_v3_mosaic($idx), LUMEN_V3_MOSAIC_W, LUMEN_V3_MOSAIC_H);
    }
    if (!isset(LUMEN_X5_LOSSY_QUALITY[$cid])) throw new InvalidArgumentException("unknown column $cid");
    $data = lumen_x5_webp_lossy(lumen_x5_mosaic80($b66), LUMEN_V5_MOSAIC80_W, LUMEN_V5_MOSAIC80_H, LUMEN_X5_LOSSY_QUALITY[$cid]);
    $dec = lumen_x5_unmosaic80(lumen_v3_webp_decode($data, LUMEN_V5_MOSAIC80_W, LUMEN_V5_MOSAIC80_H));
    $best = $data . chr(lumen_x5_dead_zone($b66, $dec));
    unset($dec);
    foreach (LUMEN_X5_FALLBACKS[$cid] as [$tag, $other]) {
        if (!isset($known[$other])) $known[$other] = lumen_x5_encode_brick($b66, $other, $known);
        if (strlen($known[$other]) + 1 <= strlen($best)) $best = $known[$other] . chr($tag);
    }
    return $best;
}

/** {column => bytes} of one kept brick, the faithful columns made first (format5.encode_brick_columns). */
function lumen_x5_encode_columns(string $b66, array $columns, array $known = []): array {
    $order = $columns;
    usort($order, fn($a, $b) => (int)isset(LUMEN_X5_LOSSY_QUALITY[$a]) <=> (int)isset(LUMEN_X5_LOSSY_QUALITY[$b]));
    $out = [];
    foreach ($order as $cid) {
        $out[$cid] = $known[$cid] ?? lumen_x5_encode_brick($b66, $cid, $known);
        $known[$cid] = $out[$cid];
    }
    $res = [];
    foreach ($columns as $cid) $res[$cid] = $out[$cid];
    return $res;
}

/** Stage-B / m006 body: u32 n, n × {u32 bz, by, bx}, per column n × u32 length, payloads column-major; bricks in (bz, by, bx) order. */
function lumen_x5_brick_blob(array $bricks, array $columns): string {
    usort($bricks, fn($a, $b) => [$a['bz'], $a['by'], $a['bx']] <=> [$b['bz'], $b['by'], $b['bx']]);
    $head = pack('V', count($bricks));
    foreach ($bricks as $b) $head .= pack('VVV', $b['bz'], $b['by'], $b['bx']);
    $parts = [];
    foreach ($columns as $cid) foreach ($bricks as $b) { $head .= pack('V', strlen($b['enc'][$cid])); $parts[] = $b['enc'][$cid]; }
    return $head . implode('', $parts);
}

// ── Reads ────────────────────────────────────────────────────────────────────

/** The file a unit input names: a published dataset path, or `@store/A/…` of the job's own store (lumen_mig_read_ranges' rules). */
function lumen_x5_input_path(array $plan, string $store, string $rel): string {
    if (preg_match('#^@store/A/t(\d{1,6})/k(\d{1,2})/c(\d{1,3})/z(\d{1,5})\.bin$#D', $rel, $mm)) {
        return lumen_m005_store_a($store, (int)$mm[1], (int)$mm[2], (int)$mm[3], (int)$mm[4]);
    }
    if (!preg_match('#^(?:bricks|planes|mips)(?:/[A-Za-z0-9_][A-Za-z0-9._-]{0,127}){1,6}\.bin$#D', $rel)) throw new LumenMigError('bad_range', 400, $rel);
    return rtrim(str_replace('\\', '/', $plan['dir']), '/') . '/' . $rel;
}

/** The bytes of [{path, start, end}] in order, one descriptor per file at a time. */
function lumen_x5_read_runs(array $runs): array {
    $order = array_keys($runs);
    usort($order, fn($a, $b) => [$runs[$a]['path'], $runs[$a]['start']] <=> [$runs[$b]['path'], $runs[$b]['start']]);
    $out = array_fill(0, count($runs), '');
    $fh = null; $open = null; $bytes = 0;
    try {
        foreach ($order as $i) {
            $r = $runs[$i];
            if ($open !== $r['path']) {
                if ($fh !== null) fclose($fh);
                $fh = @fopen($r['path'], 'rb');
                if ($fh === false) { $fh = null; throw new LumenMigError('range_missing', 404, basename($r['path'])); }
                $open = $r['path'];
            }
            $n = $r['end'] - $r['start'];
            if (fseek($fh, $r['start']) !== 0) throw new LumenMigError('range_missing', 404, 'short read');
            $data = '';
            while (strlen($data) < $n) {
                $chunk = fread($fh, $n - strlen($data));
                if ($chunk === false || $chunk === '') break;
                $data .= $chunk;
            }
            if (strlen($data) !== $n) throw new LumenMigError('range_missing', 404, 'short read');
            $out[$i] = $data;
            $bytes += $n;
        }
    } finally {
        if ($fh !== null) fclose($fh);
    }
    return [$out, $bytes];
}

/**
 * The unit's box of level voxels from its png-gray8 tiles (absent = 0), one plane at a time:
 * $perPlane(z, rows) with rows[y − y0] = rw bytes, a row no tile reaches left out (zero).
 * The tiles come plane by plane, a row band's tiles in x order (lumen_m005_plane_tiles), so
 * a row is appended to; only one plane's rows and one group of compressed tiles are held.
 * Returns the bytes read.
 */
function lumen_x5_planes(array $plan, string $store, array $inp, callable $perPlane): int {
    [$x0, $x1] = $inp['box']['x']; [$y0, $y1] = $inp['box']['y']; [$z0, $z1] = $inp['box']['z'];
    $rw = $x1 - $x0;
    $tiles = $inp['tiles'];
    $byZ = [];
    foreach ($tiles as $i => $t) $byZ[$t['z']][] = $i;
    $bytes = 0;
    for ($z = $z0; $z < $z1; $z++) {
        $rows = []; $fill = [];
        $mine = $byZ[$z] ?? [];
        for ($g = 0, $n = count($mine); $g < $n; $g += 64) {
            $group = array_slice($mine, $g, 64);
            $runs = array_map(fn($i) => ['path' => lumen_x5_input_path($plan, $store, $tiles[$i]['rel']), 'start' => $tiles[$i]['start'], 'end' => $tiles[$i]['end']], $group);
            [$data, $nb] = lumen_x5_read_runs($runs);
            $bytes += $nb;
            foreach ($group as $gi => $i) {
                $t = $tiles[$i];
                try {
                    $img = lumen_mig_png_decode_gray($data[$gi], $t['w'], $t['h']);
                } catch (Throwable $e) {
                    throw new LumenMigError('tile_undecodable', 500, "tile of plane {$t['z']}: " . $e->getMessage());
                }
                $data[$gi] = '';
                $a0 = max($y0, $t['y0']); $a1 = min($y1, $t['y0'] + $t['h']);
                $b0 = max($x0, $t['x0']); $b1 = min($x1, $t['x0'] + $t['w']);
                if ($a0 >= $a1 || $b0 >= $b1) continue;
                $off = $b0 - $x0; $len = $b1 - $b0;
                for ($y = $a0; $y < $a1; $y++) {
                    $seg = substr($img, ($y - $t['y0']) * $t['w'] + ($b0 - $t['x0']), $len);
                    $ri = $y - $y0;
                    $f = $fill[$ri] ?? 0;
                    if ($f <= $off) {
                        $rows[$ri] = ($rows[$ri] ?? '') . ($f < $off ? str_repeat("\0", $off - $f) : '') . $seg;
                        $fill[$ri] = $off + $len;
                    } else {
                        $rows[$ri] = substr_replace(str_pad($rows[$ri], $rw, "\0"), $seg, $off, $len);
                        $fill[$ri] = $rw;
                    }
                }
                unset($img);
            }
            unset($data);
        }
        foreach ($rows as $ri => $row) if (strlen($row) < $rw) $rows[$ri] = str_pad($row, $rw, "\0");
        $perPlane($z, $rows);
    }
    return $bytes;
}

/** The whole box as rows (z − z0)·rh + (y − y0) (stages A, B, D: a bounded box). */
function lumen_x5_region(array $plan, string $store, array $inp): array {
    [$x0, $x1] = $inp['box']['x']; [$y0, $y1] = $inp['box']['y']; [$z0, $z1] = $inp['box']['z'];
    $rh = $y1 - $y0;
    $all = [];
    $bytes = lumen_x5_planes($plan, $store, $inp, function (int $z, array $rows) use (&$all, $z0, $rh): void {
        $base = ($z - $z0) * $rh;
        foreach ($rows as $ri => $row) $all[$base + $ri] = $row;
    });
    return ['rows' => $all, 'rw' => $x1 - $x0, 'rh' => $rh, 'rd' => $z1 - $z0, 'x0' => $x0, 'y0' => $y0, 'z0' => $z0, 'bytes' => $bytes];
}

/** Row (z, y) of a region (absolute level coordinates), zero when no tile reached it. */
function lumen_x5_row(array $reg, int $z, int $y): string {
    return $reg['rows'][($z - $reg['z0']) * $reg['rh'] + ($y - $reg['y0'])] ?? str_repeat("\0", $reg['rw']);
}

// ── m005 stage A: the planes of every level ──────────────────────────────────

/** Source index and overlap of each output voxel along an axis n0 → n1, K slots each (format5.axis_weights). */
function lumen_x5_axis_weights(int $n0, int $n1): array {
    $K = 1;
    for ($i = 0; $i < $n1; $i++) $K = max($K, intdiv(($i + 1) * $n0 - 1, $n1) - intdiv($i * $n0, $n1) + 1);
    $idx = []; $w = [];
    for ($i = 0; $i < $n1; $i++) {
        $lo = $i * $n0; $hi = ($i + 1) * $n0;
        $j0 = intdiv($lo, $n1); $j1 = intdiv($hi - 1, $n1);
        for ($k = 0; $k < $K; $k++) {
            $j = $j0 + $k;
            $idx[] = min($j, $n0 - 1);
            $w[] = $j <= $j1 ? min(($j + 1) * $n1, $hi) - max($j * $n1, $lo) : 0;
        }
    }
    return [$idx, $w, $K];
}

/**
 * The exact area average of a W0 × H0 plane (rows of W0 bytes) on w1 × h1 (format5.resample_plane):
 *   P_k(x, y) = ⌊(Σ_i Σ_j w_x(i, x)·w_y(j, y)·P_0(i, j) + ⌊D/2⌋) / D⌋, D = W0·H0,
 * w the overlaps of source voxel i (covering [i·n1, (i+1)·n1)) and output voxel x (covering
 * [x·n0, (x+1)·n0)) on the integer line of length n0·n1. The X pass, then the Y pass, in
 * integers (every sum ≤ 255·W0·H0, far below PHP's 2^63). Returns the w1·h1 bytes.
 */
function lumen_x5_resample(array $rows, int $W0, int $H0, int $w1, int $h1): string {
    if ($w1 === $W0 && $h1 === $H0) {
        $out = '';
        for ($y = 0; $y < $H0; $y++) $out .= $rows[$y] ?? str_repeat("\0", $W0);
        return $out;
    }
    [$ix, $wx, $Kx] = lumen_x5_axis_weights($W0, $w1);
    [$iy, $wy, $Ky] = lumen_x5_axis_weights($H0, $h1);
    $D = $W0 * $H0; $half = intdiv($D, 2);
    $zeroX = array_fill(0, $w1, 0);
    $cache = [];
    // An all-zero source row is cached as null: it adds nothing to any output row.
    $rowX = function (int $j) use (&$cache, $rows, $W0, $w1, $ix, $wx, $Kx): ?array {
        if (array_key_exists($j, $cache)) return $cache[$j];
        $src = $rows[$j] ?? null;
        if ($src === null || strspn($src, "\0") === $W0) return $cache[$j] = null;
        $v = unpack('C*', $src);                 // 1-based
        $r = [];
        for ($i = 0, $p = 0; $i < $w1; $i++) {
            $s = 0;
            for ($k = 0; $k < $Kx; $k++, $p++) {
                $wt = $wx[$p];
                if ($wt) $s += $v[$ix[$p] + 1] * $wt;
            }
            $r[] = $s;
        }
        return $cache[$j] = $r;
    };
    $out = [];
    for ($y = 0; $y < $h1; $y++) {
        $acc = $zeroX;
        for ($k = 0; $k < $Ky; $k++) {
            $p = $y * $Ky + $k;
            $wt = $wy[$p];
            if (!$wt) continue;
            $r = $rowX($iy[$p]);
            if ($r === null) continue;
            for ($x = 0; $x < $w1; $x++) $acc[$x] += $r[$x] * $wt;
        }
        $line = [];
        for ($x = 0; $x < $w1; $x++) $line[] = intdiv($acc[$x] + $half, $D);
        $out[] = pack('C*', ...$line);
        // Source rows only move forward: drop those the next output row no longer reads.
        $next = $y + 1 < $h1 ? $iy[($y + 1) * $Ky] : PHP_INT_MAX;
        foreach (array_keys($cache) as $j) { if ($j < $next) unset($cache[$j]); else break; }
    }
    return implode('', $out);
}

/** png-gray8 tiles (filter None) of a W × H plane, row-major (ty, tx); null = an all-zero tile. */
function lumen_x5_plane_tiles(string $plane, int $W, int $H): array {
    $T = 512; $out = [];
    for ($ty = 0; $ty < intdiv($H + $T - 1, $T); $ty++) {
        for ($tx = 0; $tx < intdiv($W + $T - 1, $T); $tx++) {
            $w = min($T, $W - $tx * $T); $h = min($T, $H - $ty * $T);
            $t = '';
            for ($y = 0; $y < $h; $y++) $t .= substr($plane, ($ty * $T + $y) * $W + $tx * $T, $w);
            $out[] = strspn($t, "\0") === strlen($t) ? null : lumen_mig_png_encode($t, $w, $h);
        }
    }
    return $out;
}

/** The LPLN pack of plane z at level row $lv, or '' when the plane is all zero. */
function lumen_x5_level_pack(array $rows, int $W0, int $H0, array $lv, int $z): string {
    $d = $lv['dimensions'];
    $p = lumen_x5_resample($rows, $W0, $H0, $d['x'], $d['y']);
    if (strspn($p, "\0") === strlen($p)) return '';
    return lumen_v5_plane_pack($z, 1, intdiv($d['x'] + 511, 512), intdiv($d['y'] + 511, 512), lumen_x5_plane_tiles($p, $d['x'], $d['y']));
}

// ── m005 stage B: bricks ─────────────────────────────────────────────────────

/** The 66 clamped level indices of brick b along an axis of n voxels (format5.apron_index). */
function lumen_x5_apron(int $b, int $n): array {
    $a = [];
    for ($i = 0; $i < LUMEN_V3_SLICE; $i++) $a[] = min($n - 1, max(0, LUMEN_V3_BRICK * $b - LUMEN_V3_APRON + $i));
    return $a;
}

/** The 66³ brick (z, y, x) of a level from a region (format5.brick_with_apron). */
function lumen_x5_brick_with_apron(array $reg, array $dims, int $bx, int $by, int $bz): string {
    $iy = lumen_x5_apron($by, $dims['y']);
    $iz = lumen_x5_apron($bz, $dims['z']);
    // The x samples clamp(first + i, 0, X − 1), i < 66: one contiguous run [lo, hi], its first
    // voxel repeated nl more times on the left and its last nr more times on the right.
    $first = LUMEN_V3_BRICK * $bx - LUMEN_V3_APRON; $last = $first + LUMEN_V3_SLICE - 1;
    $lo = max(0, $first); $hi = min($dims['x'] - 1, $last);
    $nl = $lo - $first; $nr = $last - $hi;
    $out = [];
    foreach ($iz as $z) {
        foreach ($iy as $y) {
            $mid = substr(lumen_x5_row($reg, $z, $y), $lo - $reg['x0'], $hi - $lo + 1);
            $out[] = ($nl ? str_repeat($mid[0], $nl) : '') . $mid . ($nr ? str_repeat($mid[strlen($mid) - 1], $nr) : '');
        }
    }
    return implode('', $out);
}

// ── m005 stage C: orthogonal packs ───────────────────────────────────────────

/**
 * One xz / yz pack (format5.orth_pack): $image(r) is Z × A (z then a), tiled ≤ 512 along a
 * × ≤ 512 along z; entries in order (row, tz, ta). Images are made one at a time.
 */
function lumen_x5_orth_pack(string $kind, int $first, int $count, callable $image, int $Z, int $A): string {
    $T = 512;
    $ta = intdiv($A + $T - 1, $T); $tz = intdiv($Z + $T - 1, $T);
    $n = $count * $ta * $tz;
    $head = LUMEN_V5_ORTH_MAGIC[$kind] . pack('vvvvVV', 1, $ta, $tz, 0, $first, $count);
    $offset = LUMEN_V5_ORTH_HEADER + 12 * $n;
    $entries = ''; $payloads = [];
    for ($r = 0; $r < $count; $r++) {
        $im = $image($r);
        for ($z = 0; $z < $tz; $z++) {
            for ($a = 0; $a < $ta; $a++) {
                $w = min($T, $A - $a * $T); $h = min($T, $Z - $z * $T);
                $t = '';
                for ($y = 0; $y < $h; $y++) $t .= substr($im, ($z * $T + $y) * $A + $a * $T, $w);
                $data = strspn($t, "\0") === strlen($t) ? null : lumen_mig_png_encode($t, $w, $h);
                $len = $data === null ? 0 : strlen($data);
                $entries .= pack('PV', $len ? $offset : 0, $len);
                $offset += $len;
                if ($data !== null) $payloads[] = $data;
            }
        }
        unset($im);
    }
    return $head . $entries . implode('', $payloads);
}

// ── m005 stage D: cut bricks ─────────────────────────────────────────────────

/**
 * The record of cut super-block (sz, sy, sx) (format5.cut_record), or null when every cut
 * brick is zero: 512 × {u32 offset from the record's start, u32 length} in (bz, by, bx)
 * order, then the lossless WebP mosaics of 32 × 32 × bz (bz slices, min(bz, 8) per row).
 */
function lumen_x5_cut_record(array $reg, array $dims, int $bz, int $sz, int $sy, int $sx): ?string {
    [$mh, $mw] = lumen_v5_cut_mosaic_shape($bz);
    $cols = min($bz, 8);
    $XY = LUMEN_V5_CUT_XY; $SU = LUMEN_V5_CUT_SUPER;
    $head = ''; $payloads = []; $offset = LUMEN_V5_CUT_RECORD_HEAD; $kept = false;
    for ($lz = 0; $lz < $SU; $lz++) {
        for ($ly = 0; $ly < $SU; $ly++) {
            for ($lx = 0; $lx < $SU; $lx++) {
                $z0 = ($sz * $SU + $lz) * $bz; $y0 = ($sy * $SU + $ly) * $XY; $x0 = ($sx * $SU + $lx) * $XY;
                $data = null;
                if ($z0 < $dims['z'] && $y0 < $dims['y'] && $x0 < $dims['x']) {
                    $z1 = min($dims['z'], $z0 + $bz); $y1 = min($dims['y'], $y0 + $XY); $x1 = min($dims['x'], $x0 + $XY);
                    $img = array_fill(0, $mh, str_repeat("\0", $mw));
                    $any = false;
                    for ($z = $z0; $z < $z1; $z++) {
                        $s = $z - $z0;
                        $px0 = ($s % $cols) * $XY; $py0 = intdiv($s, $cols) * $XY;
                        for ($y = $y0; $y < $y1; $y++) {
                            $row = substr(lumen_x5_row($reg, $z, $y), $x0 - $reg['x0'], $x1 - $x0);
                            if (!$any && strspn($row, "\0") !== strlen($row)) $any = true;
                            $img[$py0 + $y - $y0] = substr_replace($img[$py0 + $y - $y0], $row, $px0, strlen($row));
                        }
                    }
                    if ($any) { $data = lumen_v3_webp_encode(implode('', $img), $mw, $mh); $kept = true; }
                }
                $len = $data === null ? 0 : strlen($data);
                $head .= pack('VV', $len ? $offset : 0, $len);
                $offset += $len;
                if ($data !== null) $payloads[] = $data;
            }
        }
    }
    return $kept ? $head . implode('', $payloads) : null;
}

// ── Units, piece by piece ────────────────────────────────────────────────────

function lumen_x5_pieces_dir(string $store, string $key): string {
    return $store . '/' . LUMEN_X5_PIECES_DIR . '/' . $key;
}

/**
 * The work of one unit as pieces: ['count' => n, 'piece' => fn(int i) => string stored for
 * piece i, 'body' => fn(callable get) => the unit's body from get(i) = piece i, 'read' => bytes
 * read so far].
 * Stage B / m006: one piece per brick (a brick the source leaves empty is stored as ''),
 * stage A: one per level, stage C / D: the whole unit.
 */
function lumen_x5_work(array $plan, array $us, array $unit, string $key, string $store, ?array $aLeft = null): array {
    $read = 0;
    if ($us['mid'] === LUMEN_M006) {
        $bricks = lumen_m006_bricks($plan, $us, $unit);
        return [
            'count' => count($bricks),
            'piece' => function (int $i) use ($bricks, &$read): string {
                [$bz, $by, $bx, $p, $o, $ln] = $bricks[$i];
                [[$ll], $n] = lumen_x5_read_runs([['path' => $p, 'start' => $o, 'end' => $o + $ln]]);
                $read += $n;
                try {
                    $b66 = lumen_v3_decode_brick($ll);
                } catch (Throwable $e) {
                    throw new LumenMigError('brick_undecodable', 500, "ll brick ($bz, $by, $bx): " . $e->getMessage());
                }
                $known = ['ll' => $ll];
                return lumen_x5_encode_brick($b66, 'q30', $known);
            },
            'body' => function (callable $get) use ($bricks): string {
                $out = [];
                foreach ($bricks as $i => [$bz, $by, $bx]) $out[] = ['bz' => $bz, 'by' => $by, 'bx' => $bx, 'enc' => ['q30' => $get($i)]];
                return lumen_x5_brick_blob($out, ['q30']);
            },
            'read' => function () use (&$read): int { return $read; },
        ];
    }
    $mpath = lumen_mig_journal_path($plan['type'], $plan['folder'], LUMEN_M005);
    $inp = lumen_m005_unit_inputs($plan, $mpath, $key, $aLeft);
    if (!empty($inp['empty'])) throw new LumenMigError('empty_unit', 409);
    $L = $inp['levels'][$inp['level']]['dimensions'];
    $stage = $inp['stage'];
    $region = null;
    $loadRegion = function () use (&$region, &$read, $plan, $store, $inp): array {
        if ($region === null) { $region = lumen_x5_region($plan, $store, $inp); $read += $region['bytes']; }
        return $region;
    };
    if ($stage === 'A') {
        $levels = array_slice($inp['levels'], 1);
        $z = $inp['box']['z'][0];
        return [
            'count' => count($levels),
            'piece' => function (int $i) use ($levels, $loadRegion, $L, $z): string {
                $reg = $loadRegion();
                return lumen_x5_level_pack($reg['rows'], $L['x'], $L['y'], $levels[$i], $z);
            },
            'body' => function (callable $get) use ($levels): string {
                $head = pack('V', count($levels)); $body = '';
                foreach ($levels as $i => $lv) { $p = $get($i); $head .= pack('VV', $lv['level'], strlen($p)); $body .= $p; }
                return $head . $body;
            },
            'read' => function () use (&$read): int { return $read; },
        ];
    }
    if ($stage === 'B') {
        $cols = $inp['columns'];
        if ($inp['level'] === 0) {
            $list = $inp['bricks'];
            $piece = function (int $i) use ($list, $plan, $store, $cols, &$read): string {
                $r = $list[$i];
                [[$ll], $n] = lumen_x5_read_runs([['path' => lumen_x5_input_path($plan, $store, $r['rel']), 'start' => $r['start'], 'end' => $r['end']]]);
                $read += $n;
                try {
                    $b66 = lumen_v3_decode_brick($ll);
                } catch (Throwable $e) {
                    throw new LumenMigError('brick_undecodable', 500, "format-4 brick ({$r['bz']}, {$r['by']}, {$r['bx']}): " . $e->getMessage());
                }
                return lumen_x5_pack_columns(lumen_x5_encode_columns($b66, $cols, ['ll' => $ll]), $cols);
            };
            $keys = array_map(fn($r) => [$r['bz'], $r['by'], $r['bx']], $list);
        } else {
            $keys = $inp['outBricks'];
            $piece = function (int $i) use ($keys, $loadRegion, $L, $cols): string {
                [$bz, $by, $bx] = $keys[$i];
                $b66 = lumen_x5_brick_with_apron($loadRegion(), $L, $bx, $by, $bz);
                if (lumen_v3_interior_zero($b66)) return '';
                return lumen_x5_pack_columns(lumen_x5_encode_columns($b66, $cols), $cols);
            };
        }
        return [
            'count' => count($keys),
            'piece' => $piece,
            'body' => function (callable $get) use ($keys, $cols): string {
                $out = [];
                foreach ($keys as $i => [$bz, $by, $bx]) {
                    $p = $get($i);
                    if ($p === '') continue;
                    $out[] = ['bz' => $bz, 'by' => $by, 'bx' => $bx, 'enc' => lumen_x5_unpack_columns($p, $cols)];
                }
                return $out ? lumen_x5_brick_blob($out, $cols) : '';
            },
            'read' => function () use (&$read): int { return $read; },
        ];
    }
    if ($stage === 'C') {
        // The band of every plane (Z × A × 64 voxels): read LUMEN_X5_C_PLANES planes per piece,
        // each piece the raw rows of its planes (row r of every plane, r-major); the body
        // gathers them into the 64 images and encodes the orth pack.
        $Z = $L['z']; $n = $inp['count'];
        [$x0, $x1] = $inp['box']['x']; [$y0, $y1] = $inp['box']['y'];
        $xz = $inp['kind'] === 'xz';
        $A = $xz ? $x1 - $x0 : $y1 - $y0;
        $groups = intdiv($Z + LUMEN_X5_C_PLANES - 1, LUMEN_X5_C_PLANES);
        return [
            'count' => $groups,
            'piece' => function (int $g) use ($plan, $store, $inp, $Z, $n, $A, $xz, $x0, $x1, $y0, $y1, &$read): string {
                $zg0 = $g * LUMEN_X5_C_PLANES; $zg1 = min($Z, $zg0 + LUMEN_X5_C_PLANES);
                $sub = $inp; $sub['box']['z'] = [$zg0, $zg1];
                $sub['tiles'] = array_values(array_filter($inp['tiles'], fn($t) => $t['z'] >= $zg0 && $t['z'] < $zg1));
                $part = array_fill(0, $n, '');
                if ($xz) {
                    $zero = str_repeat("\0", $x1 - $x0);
                    $read += lumen_x5_planes($plan, $store, $sub, function (int $z, array $rows) use (&$part, $n, $zero): void {
                        for ($r = 0; $r < $n; $r++) $part[$r] .= $rows[$r] ?? $zero;
                    });
                } else {
                    $rh = $y1 - $y0; $zero = str_repeat("\0", $n);
                    $read += lumen_x5_planes($plan, $store, $sub, function (int $z, array $rows) use (&$part, $n, $rh, $zero): void {
                        $mat = [];
                        for ($y = 0; $y < $rh; $y++) $mat[] = unpack('C*', $rows[$y] ?? $zero);
                        for ($r = 0; $r < $n; $r++) $part[$r] .= pack('C*', ...array_column($mat, $r + 1));
                    });
                }
                return implode('', $part);
            },
            'body' => function (callable $get) use ($inp, $Z, $n, $A, $groups): string {
                // One plane group at a time into the images: never every piece at once.
                $images = array_fill(0, $n, '');
                for ($g = 0; $g < $groups; $g++) {
                    $part = $get($g);
                    $planes = min($Z, ($g + 1) * LUMEN_X5_C_PLANES) - $g * LUMEN_X5_C_PLANES;
                    $len = $planes * $A;
                    if (strlen($part) !== $n * $len) throw new LumenMigError('piece_corrupt', 500, "plane group $g");
                    for ($r = 0; $r < $n; $r++) $images[$r] .= substr($part, $r * $len, $len);
                    unset($part);
                }
                $image = function (int $r) use (&$images): string { $im = $images[$r]; $images[$r] = ''; return $im; };
                return lumen_x5_orth_pack($inp['kind'], $inp['first'], $n, $image, $Z, $A);
            },
            'read' => function () use (&$read): int { return $read; },
        ];
    }
    return [
        'count' => 1,
        'piece' => function (int $i) use ($loadRegion, $inp, $L): string {
            [$sz, $sy, $sx] = $inp['super'];
            return lumen_x5_cut_record($loadRegion(), $L, $inp['brickZ'], $sz, $sy, $sx) ?? '';
        },
        'body' => fn(callable $get): string => $get(0),
        'read' => function () use (&$read): int { return $read; },
    ];
}

/** One brick's images as a piece: per column u32 length + bytes, in column order. */
function lumen_x5_pack_columns(array $enc, array $cols): string {
    $s = '';
    foreach ($cols as $cid) $s .= pack('V', strlen($enc[$cid])) . $enc[$cid];
    return $s;
}

function lumen_x5_unpack_columns(string $piece, array $cols): array {
    $out = []; $pos = 0;
    foreach ($cols as $cid) {
        if ($pos + 4 > strlen($piece)) throw new LumenMigError('piece_corrupt', 500);
        $n = unpack('V', $piece, $pos)[1]; $pos += 4;
        if ($pos + $n > strlen($piece)) throw new LumenMigError('piece_corrupt', 500);
        $out[$cid] = substr($piece, $pos, $n); $pos += $n;
    }
    if ($pos !== strlen($piece)) throw new LumenMigError('piece_corrupt', 500);
    return $out;
}

/** A unit's whole body in one go (the bench, and a host without a time limit). */
function lumen_x5_process_whole(array $plan, array $us, array $unit, string $key, string $store): array {
    $w = lumen_x5_work($plan, $us, $unit, $key, $store);
    $pieces = [];
    for ($i = 0; $i < $w['count']; $i++) $pieces[] = ($w['piece'])($i);
    $body = ($w['body'])(fn(int $i): string => $pieces[$i]);
    return [$body, ($w['read'])(), strlen($body)];
}

/**
 * Validate and store a server-made unit body, then mark it done (executor 'server'), inside
 * the job lock like an upload (lumen_m005_unit_put / lumen_m006_unit_put).
 */
function lumen_x5_commit(array $plan, array $m, string $path, array $us, array $unit, string $key, string $body, ?array $job): array {
    $store = lumen_mig_store_dir($plan['type'], $plan['folder'], $m['id']);
    if ($m['id'] === LUMEN_M006) {
        $valid = lumen_m006_validate_put($plan, $us, $unit, $body);
        [$j] = lumen_mig_journal_edit($plan, $m, $path, function (array &$j) use ($store, $unit, $valid, $key) {
            lumen_m006_store($store, $unit, $valid);
            lumen_mig_apply_done($j, [$key], 'server');
        }, $job);
        return $j;
    }
    $result = lumen_m005_validate_put($us, $unit, $body);
    [$j] = lumen_mig_journal_edit($plan, $m, $path, function (array &$j) use ($us, $unit, $result, $key, $store) {
        if (!lumen_m005_stage_ready($us, array_flip($j['done'] ?? []), $unit)) throw new LumenMigError('unit_blocked', 409, 'stage A of this tree/channel is not complete');
        lumen_m005_store($store, $unit, $result);
        lumen_mig_apply_done($j, [$key], 'server');
    }, $job);
    return $j;
}

/**
 * Run one m005 / m006 unit, piece by piece, while this request's budget and clock allow
 * (lumen_mig_unit_run's loop). A piece starts only if the slowest piece seen fits in what is
 * left; the first piece of a request always runs. On a time-limited host the unit's step is
 * counted before its first piece (lumen_mig_begin_step) and given back when the request
 * stops on its own, so only a request the host killed counts toward unit_timeout.
 * @return array [journal, complete, stop (the request must end), pieces stored, pieces in all]
 */
function lumen_x5_run_unit(array $plan, array $m, string $path, array $us, array $unit, string $key, string $store,
                           array &$clock, float $t0, float $budget, array &$run, ?array $job, bool $track): array {
    // The unit comes from lumen_mig_pending_units' runnable set: its stage A is done (no
    // journal read here); the commit checks it again inside the job lock.
    $w = lumen_x5_work($plan, $us, $unit, $key, $store, []);
    $dir = lumen_x5_pieces_dir($store, $key);
    $have = [];
    for ($i = 0; $i < $w['count']; $i++) if (is_file("$dir/$i.bin")) $have[$i] = true;
    $j = lumen_mig_load_journal($path) ?? [];
    $stop = false; $counted = false;
    try {
        for ($i = 0; $i < $w['count']; $i++) {
            if (isset($have[$i])) continue;
            if ($run['steps']) {
                $left = lumen_mig_clock_step($clock);
                if (microtime(true) - $t0 + $run['slowest'] > $budget || $run['slowest'] * 1.5 > $left) { $stop = true; break; }
            }
            if ($track && !$counted) { $j = lumen_mig_begin_step($plan, $m, $path, $key, -1, $job); $counted = true; }
            $s0 = microtime(true);
            $piece = ($w['piece'])($i);
            if ((!is_dir($dir) && !admin_make_dir($dir)) || !lumen_write_file_atomic("$dir/$i.bin", $piece)) throw new LumenMigError('store_write_failed', 500, 'unit piece');
            $run['written'] += strlen($piece);
            unset($piece);
            $have[$i] = true;
            $run['steps']++;
            $run['slowest'] = max($run['slowest'], microtime(true) - $s0);
        }
    } catch (Throwable $e) {
        if ($counted) lumen_mig_release_step($plan, $m, $path, $key, $job);
        $run['read'] += ($w['read'])();
        throw $e;
    }
    $run['read'] += ($w['read'])();
    if (count($have) < $w['count']) {
        if ($counted) lumen_mig_release_step($plan, $m, $path, $key, $job);
        return [$j, false, $stop, count($have), $w['count']];
    }
    try {
        $body = ($w['body'])(function (int $i) use ($dir, $key): string {
            $p = @file_get_contents("$dir/$i.bin");
            if (!is_string($p)) throw new LumenMigError('piece_corrupt', 500, "piece $i of $key");
            return $p;
        });
        $j = lumen_x5_commit($plan, $m, $path, $us, $unit, $key, $body, $job);
    } catch (Throwable $e) {
        if ($counted) lumen_mig_release_step($plan, $m, $path, $key, $job);
        // Pieces that do not make a valid unit are made again by the next attempt, never re-used.
        if ($e instanceof LumenMigError && in_array($e->codeName, ['bad_blob', 'piece_corrupt'], true)) lumen_mig_rrmdir($dir);
        throw $e;
    }
    lumen_mig_rrmdir($dir);
    return [$j, true, $stop, $w['count'], $w['count']];
}
