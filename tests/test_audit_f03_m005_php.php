<?php
/* PHP m005: lumen_v5_cut_depth terminates for every voxel size and equals the reference
   rule (nearest power of two in log scale, clamped to [1, 32]).
     php tests/test_audit_f03_m005_php.php                                          */
declare(strict_types=1);

define('LUMEN_DATA_WEB', sys_get_temp_dir() . '/lumen_f03_dw');
define('LUMEN_UPLOADS_DIR', sys_get_temp_dir() . '/lumen_f03_up');
define('LUMEN_PRIVATE_DIR', sys_get_temp_dir() . '/lumen_f03_pv');
require __DIR__ . '/../api/_migrations_lib.php';

$fails = 0;
function check(string $name, $cond, string $detail = ''): void {
    global $fails;
    echo ($cond ? "  ok   " : "  FAIL ") . $name . ($cond || $detail === '' ? '' : "  -- $detail") . "\n";
    if (!$cond) $fails++;
}
function depth(float $x, float $y, float $z): int { return lumen_v5_cut_depth(['x' => $x, 'y' => $y, 'z' => $z]); }

set_time_limit(20);
check('x huge -> 32', depth(1e307, 1, 1) === 32);
check('z subnormal -> 32', depth(1, 1, 1e-320) === 32);
check('z huge -> 1', depth(1, 1, 1e300) === 1);
check('isotropic 1 -> 32', depth(1, 1, 1) === 32);

// Reference: the loop-only form for finite r, over a sweep around every power of two times sqrt(2).
function ref(float $r): int {
    $n = (int)floor(log($r) / M_LN2);
    while ($n > -1100 && 2.0 ** $n > $r) $n--;
    while (2.0 ** ($n + 1) <= $r) $n++;
    if ($r >= (2.0 ** $n) * M_SQRT2) $n++;
    return (int)min(32, max(1, 2 ** max(0, min(6, $n))));
}
$bad = 0;
for ($e = -12; $e <= 12; $e++) {
    foreach ([0.5, 0.99, 1.0, 1.0000001, 1.2, M_SQRT2 - 1e-9, M_SQRT2, M_SQRT2 + 1e-9, 1.6, 1.9999999] as $f) {
        $r = (2.0 ** $e) * $f;
        $vz = 32.0 / $r;
        if (!is_finite($vz) || $vz <= 0) continue;
        $got = depth(1, 1, $vz);
        $r2 = 32.0 * 1.0 / $vz;
        if ($got !== ref($r2)) { $bad++; echo "   mismatch r=$r2 got=$got ref=" . ref($r2) . "\n"; }
    }
}
check('sweep equals the reference rule', $bad === 0, "$bad mismatches");

// Memory guard of a piecewise unit result: refused before any byte is written.
$part = function (string $key, int $total) {
    try { lumen_m005_unit_put_part(['type' => '3d', 'folder' => 'x'], ['id' => LUMEN_M005], 'none', $key, 0, $total, 'x'); return 'accepted'; }
    catch (LumenMigError $e) { return $e->codeName . ':' . $e->status; }
};
$lim = ini_set('memory_limit', '64M');
$r = $part('B.t0.k1.c0.z0.y0.x0', 48 * 1048576);
check('48 MiB stage-B total under 64M: refused 413', $r === 'unit_over_memory:413', $r);
check('no part file created', !glob(LUMEN_UPLOADS_DIR . '/*/*/.parts/*') && !glob(LUMEN_UPLOADS_DIR . '/**/.parts/*.part'));
$r = $part('B.t0.k1.c0.z0.y0.x0', 32 * 1048576);
check('32 MiB total passes the guard', stripos($r, 'over_memory') === false, $r);
$r = $part('C.t0.k1.c0.xz.b0', 48 * 1048576);
check('48 MiB stage-C total under 64M passes the guard (one copy)', stripos($r, 'over_memory') === false, $r);
ini_set('memory_limit', (string)$lim);

echo $fails ? "\n$fails FAILED\n" : "\nall ok\n";
exit($fails ? 1 : 0);
