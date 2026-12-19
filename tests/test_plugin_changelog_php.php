<?php
/* PHP twin of tests/test_plugin_changelog.py: the CHANGELOG.md parser agrees with the
   Python one on the shared vector (tests/plugin-changelog-vector.json), the notes of a
   catalog entry are picked the same way, the CHANGELOG of an installed plugin reads
   back, and a custom plugin uploaded from the admin panel lands untrusted, is replaced
   only on request, and a refused package leaves nothing behind.

   Runs against a throw-away copy of api/ (admin_root() is dirname(__DIR__), so the copy
   brings its own js/modules and changelog) — the repository tree is never touched.
   Run: php tests/test_plugin_changelog_php.php */
declare(strict_types=1);

$fails = 0;
function check(string $name, $cond): void { global $fails; echo ($cond ? "  ok   " : "  FAIL ") . "$name\n"; if (!$cond) $fails++; }
function rrm(string $p): void {
    if (is_link($p) || is_file($p)) { @unlink($p); return; }
    if (!is_dir($p)) return;
    foreach (scandir($p) ?: [] as $n) { if ($n !== '.' && $n !== '..') rrm("$p/$n"); }
    @rmdir($p);
}

$hasZip = class_exists('ZipArchive');   // the upload half needs it; the parser half does not

function make_zip(array $files): string {
    $path = tempnam(sys_get_temp_dir(), 'lz');
    $z = new ZipArchive();
    $z->open($path, ZipArchive::OVERWRITE);
    foreach ($files as $name => $data) $z->addFromString($name, $data);
    $z->close();
    $raw = (string)file_get_contents($path);
    @unlink($path);
    return $raw;
}
function plugin_files(string $pid = 'my-plugin', string $placement = 'tools', string $version = '1.0.0', array $extra = []): array {
    return ['plugin.json' => json_encode(array_merge(['id' => $pid, 'name' => 'My plugin', 'version' => $version, 'placement' => $placement], $extra)),
            'index.js' => '/* plugin */'];
}

$repo = dirname(__DIR__);
$tmp = sys_get_temp_dir() . '/lumen-plugcl-' . bin2hex(random_bytes(4));
mkdir("$tmp/api", 0777, true);
mkdir("$tmp/changelog", 0777, true);
mkdir("$tmp/.git", 0777, true);
foreach (glob("$repo/api/*.php") ?: [] as $f) copy($f, "$tmp/api/" . basename($f));
if (is_file("$repo/api/ca-bundle.pem")) copy("$repo/api/ca-bundle.pem", "$tmp/api/ca-bundle.pem");
file_put_contents("$tmp/changelog/changelog_1.97.0.md", "# 1.97.0\n");

try {
    require_once "$tmp/api/_admin_lib.php";
    $vector = json_decode((string)file_get_contents("$repo/tests/plugin-changelog-vector.json"), true);

    foreach ($vector['parse'] as $case) {
        check('parse: ' . $case['name'], admin_parse_plugin_changelog($case['text']) === $case['expect']);
    }
    check('parse: not a string', admin_parse_plugin_changelog(null) === [] && admin_parse_plugin_changelog(12) === []);

    foreach ($vector['notesFor'] as $case) {
        $got = array_map(fn($i) => $i['version'], admin_plugin_notes_for($case['changelog'], $case['installedVersion'], $case['installed']));
        $hist = array_map(fn($i) => $i['version'], admin_plugin_notes_for($case['changelog'], $case['installedVersion'], $case['installed'], true));
        $sorted = $hist; usort($sorted, fn($a, $b) => admin_version_tuple($b) <=> admin_version_tuple($a));
        check('history keeps every version, newest first: ' . $case['name'], $hist === $sorted && count($hist) >= count($got));
        check('notesFor: ' . $case['name'], $got === $case['expect']);
    }

    $line = '- **Entry**: ' . str_repeat('x', 90);
    $clipped = admin_plugin_notes_clip(implode("\n", array_fill(0, 200, $line)));
    $body = substr($clipped, 0, -strlen("\n\n\u{2026}"));
    check('clip: ends with an ellipsis and tears no entry',
        substr($clipped, -strlen("\n\n\u{2026}")) === "\n\n\u{2026}" && count(array_unique(explode("\n", rtrim($body)))) === 1);
    check('clip: short text unchanged', admin_plugin_notes_clip('short') === 'short');
    check('clip: a multibyte character is never torn',
        preg_match('//u', admin_plugin_notes_clip(str_repeat("é", 20000))) === 1);

    // ── an installed plugin's own CHANGELOG.md ────────────────────────────────
    $dir = "$tmp/js/modules/tools/p";
    mkdir($dir, 0777, true);
    file_put_contents("$dir/plugin.json", '{"id":"p"}');
    check('changelog: no file is an empty list', admin_plugin_changelog('tools/p') === [200, ['path' => 'tools/p', 'versions' => []]]);
    file_put_contents("$dir/CHANGELOG.md", "## 1.1.0\nnew\n## 1.0.0\nold\n");
    [$st, $pl] = admin_plugin_changelog('tools/p');
    check('changelog: reads the file', $st === 200 && array_column($pl['versions'], 'version') === ['1.1.0', '1.0.0']);
    check('changelog: bad path / unknown plugin', admin_plugin_changelog('../x')[0] === 400 && admin_plugin_changelog('tools/absent')[0] === 404);

    // ── upload ────────────────────────────────────────────────────────────────
    if ($hasZip) {
    $leftovers = fn() => array_values(array_filter(scandir("$tmp/js/modules") ?: [], fn($n) => strpos($n, '.upl-') === 0));
    [$st, $pl] = mkt_upload_plugin(make_zip(plugin_files()), false);
    check('upload: lands untrusted', $st === 200 && ($pl['tier'] ?? '') === 'untrusted' && $pl['path'] === 'tools/my-plugin' && is_file("$tmp/js/modules/tools/my-plugin/index.js"));
    check('upload: nothing approved', !in_array('tools/my-plugin', array_column(admin_load_trust(), 'path'), true));
    check('upload: no staging left', $leftovers() === []);

    [$st, $pl] = mkt_upload_plugin(make_zip(plugin_files('my-plugin', 'tools', '1.1.0')), false);
    check('upload: an existing plugin needs replace', $st === 409 && $pl['error'] === 'already_installed' && $pl['installedVersion'] === '1.0.0' && $pl['version'] === '1.1.0');
    [$st, $pl] = mkt_upload_plugin(make_zip(plugin_files('my-plugin', 'tools', '1.1.0')), true);
    $meta = json_decode((string)file_get_contents("$tmp/js/modules/tools/my-plugin/plugin.json"), true);
    check('upload: replace swaps the plugin', $st === 200 && $pl['replaced'] === true && $pl['previousVersion'] === '1.0.0' && $meta['version'] === '1.1.0');
    check('upload: no staging left after a replace', $leftovers() === []);

    $cases = [
        'garbage'           => ["not a zip at all", 400, 'not_a_zip'],
        'traversal'         => [make_zip(plugin_files() + ['../escape.js' => 'x']), 422, 'bad_package'],
        'server script'     => [make_zip(plugin_files('a1') + ['run.php' => '<?php']), 422, 'bad_package'],
        'dotfile'           => [make_zip(plugin_files('a2') + ['.htaccess' => 'x']), 422, 'bad_package'],
        'no plugin.json'    => [make_zip(['index.js' => 'x']), 422, 'bad_package'],
        'bad id'            => [make_zip(plugin_files('../x')), 422, 'bad_package'],
        'unknown placement' => [make_zip(plugin_files('a3', 'widgets')), 422, 'unsupported_placement'],
        'bad version'       => [make_zip(plugin_files('a4', 'tools', '1..0')), 422, 'bad_package'],
    ];
    foreach ($cases as $name => [$data, $status, $code]) {
        [$st, $pl] = mkt_upload_plugin($data, false);
        check("upload refused: $name", $st === $status && ($pl['error'] ?? '') === $code);
        check("upload refused: $name leaves no staging", $leftovers() === []);
    }
    check('upload refused: nothing escaped', !file_exists("$tmp/js/modules/escape.js") && !file_exists("$tmp/js/escape.js"));
    [$st, $pl] = mkt_upload_plugin('PK' . "\x03\x04" . str_repeat('0', MARKETPLACE_MAX_ZIP + 1), false);
    check('upload refused: too large', $st === 413 && $pl['error'] === 'too_large');
    }
} finally {
    rrm($tmp);
}

if (!$hasZip) echo "SKIP: ext-zip is not loaded (the upload checks did not run)\n";
echo $fails ? "\n$fails FAILED\n" : "\nall ok\n";
exit($fails ? 1 : 0);
