<?php
/**
 * router.php: an upper-case or .htm HTML path must enter the HTML door (branded 404),
 * never fall through to a raw static serve with no CSP.
 * Run: php tests/test_audit_h36_router_html_case.php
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

foreach (['/ADMPAN.HTML', '/x.HTM', '/x.htm', '/viewer.Html'] as $uri) {
    $got = router_status($router, $uri);
    check("handled, not raw: $uri", strpos($got, '|handled') !== false && strpos($got, '404') !== false, $got);
}

if ($fails > 0) { printf("\n%d failure(s)\n", $fails); exit(1); }
echo "\nAll router html-case checks passed.\n";
