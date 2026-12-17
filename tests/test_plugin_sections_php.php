<?php
/* PHP twin of tests/test_plugin_sections.py: plugin_sections_clean / plugin_picture_rel
   agree with the shared vector (tests/plugin-sections-vector.json).
   Run: php tests/test_plugin_sections_php.php */
declare(strict_types=1);
$repo = dirname(__DIR__);
require_once "$repo/api/_admin_lib.php";
$fails = 0;
function check(string $name, $cond): void { global $fails; echo ($cond ? "  ok   " : "  FAIL ") . "$name\n"; if (!$cond) $fails++; }
$vector = json_decode((string)file_get_contents("$repo/tests/plugin-sections-vector.json"), true);
foreach ($vector['cases'] as $c) {
    check('sections: ' . $c['name'], plugin_sections_clean($c['raw'], (int)$c['n']) === $c['out']);
}
check('picture: path', plugin_picture_rel('assets/a.png') === 'assets/a.png');
check('picture: object', plugin_picture_rel(['path' => 'a.webp', 'caption' => 'x']) === 'a.webp');
foreach (['../a.png', '/a.png', 'a.svg', 'a.png/..', '', null, 3, ['caption' => 'x'], ['path' => 'a.exe']] as $bad) {
    check('picture refused: ' . json_encode($bad), plugin_picture_rel($bad) === null);
}
exit($fails ? 1 : 0);
