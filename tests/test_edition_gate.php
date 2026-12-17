<?php
/* PHP twin of the edition gate, the fork identity and the frozen-core diff
   (region `channel` of api/_admin_lib.php), against the shared vectors
   tests/edition-vector.json and tests/fork-doc-vector.json.
     php tests/test_edition_gate.php                                              */
declare(strict_types=1);
$fails = 0;
function check(string $name, $cond): void {
    global $fails;
    echo ($cond ? "  ok   " : "  FAIL ") . "$name\n";
    if (!$cond) $fails++;
}
require __DIR__ . '/../api/_admin_lib.php';

$ev = json_decode((string)file_get_contents(__DIR__ . '/edition-vector.json'), true);
foreach ($ev['cases'] as $c) {
    [$ok, $reason] = lumen_edition_ok($c['platform'], $c['plugin'], (bool)$c['forced']);
    check("edition {$c['why']}", $ok === $c['expect']);
}
check('display official', lumen_ch_display_version('1.98.0', 'official') === '1.98.0');
check('display fork', lumen_ch_display_version('1.98.0', 'fork_monlab') === '1.98.0-fork_monlab');

$fv = json_decode((string)file_get_contents(__DIR__ . '/fork-doc-vector.json'), true);
foreach ($fv['docs'] as $c) check("fork doc: {$c['why']}", lumen_ch_fork_doc_problem($c['doc']) === $c['expect']);
foreach ($fv['repos'] as $c) check("repo: \"{$c['in']}\"", lumen_ch_parse_repo($c['in']) === $c['expect']);

// Overrides hold for the exact bytes on the exact edition.
$row = ['hash' => str_repeat('c', 64), 'platformEdition' => 'fork_x'];
check('override valid', lumen_ch_override_valid($row, 'fork_x', str_repeat('c', 64)));
check('override: other bytes', !lumen_ch_override_valid($row, 'fork_x', str_repeat('d', 64)));
check('override: other edition', !lumen_ch_override_valid($row, 'official', str_repeat('c', 64)));
check('override: no hash', !lumen_ch_override_valid($row, 'fork_x', null));

// Frozen diff: the official list of units decides.
$h = fn($c) => str_repeat($c, 64);
$off = ['schema' => 'lumen-frozen/1', 'units' => ['a' => $h('1'), 'b' => $h('2'), 'c' => $h('3'), 'd' => null]];
$fork = ['schema' => 'lumen-frozen/1', 'units' => ['a' => $h('1'), 'b' => $h('9'), 'e' => $h('4')]];
$d = lumen_ch_frozen_diff($off, $fork);
check('frozen modified', $d['modified'] === ['b']);
check('frozen missing (removed from the fork\'s list too)', $d['missing'] === ['c']);
check('frozen not clean', $d['clean'] === false);
check('frozen clean', lumen_ch_frozen_diff($off, $off)['clean'] === true);
check('frozen manifest check', lumen_ch_frozen_problem($off) === null && lumen_ch_frozen_problem(['schema' => 'x']) === 'bad_schema');

// Channel documents and the previous one.
$ok = $fv['docs'][0]['doc'];
$ch = lumen_ch_make_fork_channel($ok, lumen_ch_default_channel(), '2026-12-17T10:00:00', true);
check('fork channel valid', lumen_ch_channel_problem($ch) === null && $ch['pending'] === true);
check('fork channel previous = official', ($ch['previous']['channel'] ?? null) === 'official' && $ch['previous']['pending'] === false);
check('expected edition', lumen_ch_expected_edition($ch) === 'fork_monlab');
$back = lumen_ch_make_official_channel($ch, '2026-12-17T11:00:00');
check('official channel previous = fork, no chain', ($back['previous']['channel'] ?? null) === 'fork' && !isset($back['previous']['previous']));
check('same identity ignores base', lumen_ch_same_identity($ok, array_merge($ok, ['base' => '1.99.0'])));
check('same identity: key change', !lumen_ch_same_identity($ok, array_merge($ok, ['releasePubkey' => str_repeat('e', 64)])));
check('fingerprint', lumen_ch_key_fingerprint(str_repeat('ab', 32)) === 'abab abab abab abab abab abab abab abab');

// Identity hash: same canonical JSON as dev_server.py _identity_hash.
$want = hash('sha256', '{"base":"1.98.0","marketplace":{"catalog":"https://raw.githubusercontent.com/lab-owner/lumen3D/main/marketplace/marketplace-catalog.json","pubkey":"' . str_repeat('b', 64) . '"},"name":"monlab","releasePubkey":"' . str_repeat('a', 64) . '","repo":"lab-owner/lumen3D","schema":"lumen-fork/1"}');
check('identity hash canonical', lumen_ch_identity_hash($ok) === $want);

echo $fails ? "$fails FAILED\n" : "ALL PASSED\n";
exit($fails ? 1 : 0);
