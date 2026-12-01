<?php
/**
 * router.php (php -S dev router): a Windows separator, a trailing dot or an NTFS
 * stream suffix must not slip a path past the deny list. Runs the real router.php
 * in a child process per URI and reads back the status it set.
 * Run: php tests/test_audit_f32_router.php
 */
declare(strict_types=1);

$fails = 0;
function check(string $name, bool $cond, string $detail = ''): void {
    global $fails;
    echo ($cond ? "  ok   " : "  FAIL ") . $name . (!$cond && $detail !== '' ? "  [$detail]" : '') . "\n";
    if (!$cond) $fails++;
}

$router = dirname(__DIR__) . '/router.php';
function router_status(string $router, string $uri): string {
    $code = '$_SERVER["REQUEST_URI"] = ' . var_export($uri, true) . ';'
          . '$_SERVER["DOCUMENT_ROOT"] = ' . var_export(dirname($router), true) . ';'
          . 'ob_start(); $r = include ' . var_export($router, true) . ';'
          . 'echo (string)http_response_code() . "|" . (($r === true) ? "handled" : "fallthrough");';
    $p = proc_open([PHP_BINARY, '-r', $code], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
    $out = (string)stream_get_contents($pipes[1]);
    fclose($pipes[1]); fclose($pipes[2]);
    proc_close($p);
    return $out;
}

foreach ([
    '/api%5Cadmin_credential.json',
    '/api/admin_credential.json.',
    '/api/admin_credential.json%20',
    '/api/admin_credential.json::$DATA',
    '/secrets%5Cseed.hex',
    '/api%5C..%5Capi/stats.json',
] as $uri) {
    $got = router_status($router, $uri);
    check("denied: $uri", strpos($got, '403|handled') !== false, $got);
}
$got = router_status($router, '/js/core/utils.js');
check('ordinary asset still falls through', strpos($got, '403') === false, $got);

if ($fails > 0) { printf("\n%d failure(s)\n", $fails); exit(1); }
echo "\nAll router checks passed.\n";
