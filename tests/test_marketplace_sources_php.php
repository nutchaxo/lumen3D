<?php
/* PHP twin of the address rules of a third-party marketplace source
   (tests/test_plugin_changelog.py URL_CASES): https only, public addresses only, no
   credentials in the URL; the LAN switch lifts both rules; the plugin sources record
   round-trips and a plugin without a record is the official one's.

   Runs against a throw-away copy of api/ — the repository tree is never touched.
   Run: php tests/test_marketplace_sources_php.php */
declare(strict_types=1);

$fails = 0;
function check(string $name, $cond): void { global $fails; echo ($cond ? "  ok   " : "  FAIL ") . "$name\n"; if (!$cond) $fails++; }
function rrm(string $p): void {
    if (is_link($p) || is_file($p)) { @unlink($p); return; }
    if (!is_dir($p)) return;
    foreach (scandir($p) ?: [] as $n) { if ($n !== '.' && $n !== '..') rrm("$p/$n"); }
    @rmdir($p);
}

$repo = dirname(__DIR__);
$tmp = sys_get_temp_dir() . '/lumen-mkts-' . bin2hex(random_bytes(4));
mkdir("$tmp/api", 0777, true);
mkdir("$tmp/changelog", 0777, true);
mkdir("$tmp/.git", 0777, true);
foreach (glob("$repo/api/*.php") ?: [] as $f) copy($f, "$tmp/api/" . basename($f));
file_put_contents("$tmp/changelog/changelog_1.98.0.md", "# 1.98.0\n");

try {
    require_once "$tmp/api/_admin_lib.php";
    $py = file_get_contents("$repo/tests/test_plugin_changelog.py");
    preg_match('/URL_CASES = \[(.*?)\n\]/s', (string)$py, $m);
    preg_match_all('/\("([^"]*)", (None|"[a-z_]+")\)/', $m[1] ?? '', $cases, PREG_SET_ORDER);
    check('the URL cases are read from the Python test', count($cases) >= 15);
    foreach ($cases as $c) {
        $want = $c[2] === 'None' ? null : trim($c[2], '"');
        check('url problem: ' . ($c[1] === '' ? '(empty)' : $c[1]) . ' → ' . ($want ?? 'ok'), mkt_url_problem($c[1]) === $want);
    }
    putenv('LUMEN_MARKETPLACE_ALLOW_PRIVATE=1');
    check('LAN switch: http on a private address is allowed', mkt_url_problem('http://192.168.1.5/catalog.json') === null);
    check('LAN switch: other schemes still are not', mkt_url_problem('ftp://192.168.1.5/c') === 'https_required');
    putenv('LUMEN_MARKETPLACE_ALLOW_PRIVATE');

    check('no record: the official source owns an installed plugin', plugin_source_of('tools/x') === OFFICIAL_SOURCE_ID);
    plugin_source_record('tools/x', 's-abc', '1.2.0');
    check('record round-trips', plugin_source_of('tools/x') === 's-abc' && (plugin_sources_load()['tools/x']['version'] ?? '') === '1.2.0');
    plugin_source_forget('tools/x');
    check('forgotten', plugin_source_of('tools/x') === OFFICIAL_SOURCE_ID);
    check('source label: official / custom keep their word, others their name',
        plugin_source_label('custom', []) === 'custom' && plugin_source_label('s-1', ['s-1' => 'Lab']) === 'Lab' && plugin_source_label(null, []) === null);

    check('a source file with junk rows keeps only the good ones', (function () {
        file_put_contents(mkt_sources_file(), json_encode(['sources' => [
            ['id' => 's-ok', 'name' => 'Ok', 'url' => 'https://example.com/c.json', 'pubkey' => str_repeat('a', 64)],
            ['id' => 'official', 'name' => 'x', 'url' => 'https://example.com/c.json'],
            ['id' => '../x', 'name' => 'x', 'url' => 'https://example.com/c.json'],
            'junk', ['id' => 's-nourl'],
            ['id' => 's-badkey', 'name' => 'B', 'url' => 'https://example.com/c.json', 'pubkey' => 'zz'],
        ]]));
        $rows = mkt_sources_load();
        return array_column($rows, 'id') === ['s-ok', 's-badkey'] && $rows[1]['pubkey'] === '';
    })());
} finally {
    rrm($tmp);
}

echo $fails ? "\n$fails FAILED\n" : "\nall ok\n";
exit($fails ? 1 : 0);
