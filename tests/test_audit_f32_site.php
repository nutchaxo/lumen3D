<?php
/**
 * api/site.php: a theme save whose stylesheet cannot be rewritten answers 500
 * theme_css_failed (theme.json kept); save_draft refuses a malformed title and
 * leaves the public page byte-identical.
 * Run: php tests/test_audit_f32_site.php
 */
declare(strict_types=1);

$root = sys_get_temp_dir() . '/lumen-f32site-' . bin2hex(random_bytes(4));
@mkdir($root, 0777, true);
define('LUMEN_PRIVATE_DIR', $root);
define('LUMEN_CONFIG_DIR', $root . '/config');
define('LUMEN_PAGE_DRAFTS_DIR', $root . '/drafts');
define('LUMEN_SITE_LIB', true);
require_once __DIR__ . '/../api/site.php';

function rrm(string $d): void {
    if (!is_dir($d)) { @unlink($d); return; }
    foreach (scandir($d) ?: [] as $f) { if ($f !== '.' && $f !== '..') rrm("$d/$f"); }
    @rmdir($d);
}
register_shutdown_function(function () use ($root) { rrm($root); });

$fails = 0;
function check(string $name, $cond): void {
    global $fails;
    echo ($cond ? "  ok   " : "  FAIL ") . "$name\n";
    if (!$cond) $fails++;
}

@mkdir(LUMEN_CONFIG_DIR . '/pages', 0777, true);

// Theme: a directory where theme.css must go makes the atomic write fail.
@mkdir(LUMEN_CONFIG_DIR . '/theme.css', 0777, true);
[$st, $out] = site_save_checked('theme', ['tokens' => ['--color-primary' => '#336699']], null, null);
check('theme save with an unwritable sheet answers 500', $st === 500);
check('error is theme_css_failed', ($out['error'] ?? '') === 'theme_css_failed');
check('theme.json was kept', is_file(LUMEN_CONFIG_DIR . '/theme.json'));
check('answer carries the new rev', ($out['rev'] ?? null) === site_rev('theme'));
rrm(LUMEN_CONFIG_DIR . '/theme.css');
[$st] = site_save_checked('theme', ['tokens' => ['--color-primary' => '#336699']], null, null);
check('a later save with a writable sheet answers 200', $st === 200);

// Titles.
[$st] = site_save_checked('pages/t', ['title' => 'Ok', 'published' => ['sections' => []]], null, null);
check('page created', $st === 200);
$pub = LUMEN_CONFIG_DIR . '/pages/t.json';
$before = (string)file_get_contents($pub);
$draft = lumen_json_decode_doc('{"sections":[]}');
foreach ([
    'nested object' => lumen_json_decode_doc('{"en":{"x":1}}'),
    'list' => [1, 2],
    'long string' => str_repeat('a', 5000),
    'number' => 7,
] as $label => $title) {
    [$st] = site_save_draft('pages/t', ['draft' => $draft, 'title' => $title], null);
    check("save_draft refuses a title: $label", $st === 400);
    check("public page untouched: $label", (string)file_get_contents($pub) === $before);
}
[$st] = site_save_draft('pages/t', ['draft' => $draft, 'title' => lumen_json_decode_doc('{"en":"Hi","fr":"Salut"}')], null);
check('a localized title is accepted', $st === 200);
$whole = ['title' => [1], 'published' => ['sections' => []]];
check('whole-doc validation refuses a bad title', site_validate_page($whole) === "Invalid 'title'");
$wholeOk = ['title' => 'Fine', 'published' => ['sections' => []]];
check('whole-doc validation accepts a good title', site_validate_page($wholeOk) === null);
$arr = ['title' => lumen_json_decode_doc('{"en":{"x":1}}')];
check('site_validate_page flags the title', site_validate_page($arr) === "Invalid 'title'");

if ($fails > 0) { printf("\n%d failure(s)\n", $fails); exit(1); }
echo "\nAll site checks passed.\n";
