<?php
// site_scrub_css_value: comment openers stripped in a loop, unbalanced quotes refused.
define('LUMEN_SITE_LIB', 1);
require __DIR__ . '/../api/site.php';
$f = 0;
function chk($n, $ok) { global $f; if (!$ok) { $f++; echo "FAIL $n\n"; } }
chk('comment', site_scrub_css_value('a/*b*/c') === 'abc');
chk('nested', site_scrub_css_value('a//**/*b') === 'ab');
chk('dq', site_scrub_css_value('"abc') === '');
chk('sq', site_scrub_css_value("it's") === '');
chk('ok', site_scrub_css_value('"a" \'b\'') === '"a" \'b\'');
if ($f) exit(1);
echo "ok\n";
