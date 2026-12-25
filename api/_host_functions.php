<?php
/**
 * Lumen3D — stand-ins for the PHP functions a host may disable
 * ============================================================
 * A shared host lists functions in `disable_functions` (bemine disables link(), many disable
 * set_time_limit(), ini_set(), symlink(), curl_exec()…). Since PHP 8 a disabled function
 * no longer exists: calling it throws an Error ("Call to undefined function link()") that @
 * does not silence, so one helper the host refuses stops a whole request — a dataset's finalize
 * died that way at its last step on a host without link().
 *
 * PHP 8 also lets such a name be declared again. Each function below, only when the host has
 * removed it, is declared as what the platform's callers already handle from a refusal: false,
 * or nothing done. The callers keep their own fallback — link() → a copy, set_time_limit() → a
 * fixed clock (lumen_mig_time_limit_resettable), ini_set() → the host's settings stand,
 * disk_free_space() → unknown. Nothing here pretends to have succeeded: no lock, no write, no
 * network. ini_get() is the one that still answers: through ini_get_all() (or the php.ini value),
 * since a "false" limit reads as "unlimited" to every caller.
 *
 * lumen_host_disabled($fn) tells a caller that must not take a refusal for an answer (the URL
 * safety check: "no address" from a disabled resolver is not "no such address").
 *
 * Before PHP 8 a disabled function only warns and returns null (and its name cannot be
 * declared again): nothing is declared there, the list is still kept.
 *
 * Loaded first by api/_bootstrap.php (every entry point) and by api/_admin_lib.php (every
 * library user, tests included). Leading underscore => denied over HTTP by api/.htaccess and
 * router.php.
 */

if (!defined('LUMEN_HOST_DISABLED')) {
    $lumenHostFns = ['link', 'symlink', 'chmod', 'tempnam', 'disk_free_space', 'disk_total_space', 'set_time_limit', 'ini_set',
                     'ini_get', 'ignore_user_abort', 'getenv', 'error_log', 'gethostbynamel', 'dns_get_record', 'curl_exec'];
    $lumenHostOff = [];
    foreach ($lumenHostFns as $lumenHostFn) {
        if ($lumenHostFn === 'curl_exec' && !function_exists('curl_init')) continue;   // no cURL at all: nothing to stand in for
        if (!function_exists($lumenHostFn)) $lumenHostOff[] = $lumenHostFn;
    }
    /** The functions of the list above the host disabled (before any stand-in was declared). */
    define('LUMEN_HOST_DISABLED', $lumenHostOff);
    unset($lumenHostFns, $lumenHostOff, $lumenHostFn);

    function lumen_host_disabled(string $fn): bool {
        return in_array(strtolower($fn), LUMEN_HOST_DISABLED, true);
    }

    if (PHP_VERSION_ID >= 80000) {
        // Files: refused = the caller's fallback (copy, create-exclusive write, keep the mode).
        if (!function_exists('link')) { function link($target, $link) { return false; } }
        if (!function_exists('symlink')) { function symlink($target, $link) { return false; } }
        if (!function_exists('chmod')) { function chmod($filename, $permissions) { return false; } }
        if (!function_exists('tempnam')) { function tempnam($directory, $prefix) { return false; } }
        if (!function_exists('disk_free_space')) { function disk_free_space($directory) { return false; } }
        if (!function_exists('disk_total_space')) { function disk_total_space($directory) { return false; } }

        // Settings and limits: refused = the host's own values stand.
        if (!function_exists('set_time_limit')) { function set_time_limit($seconds) { return false; } }
        if (!function_exists('ini_set')) { function ini_set($option, $value) { return false; } }
        if (!function_exists('ini_get')) {
            // Not a refusal: the value, read another way (a false limit would read as unlimited).
            function ini_get($option) {
                if (function_exists('ini_get_all')) {
                    $all = @ini_get_all(null, false);
                    if (is_array($all) && array_key_exists((string)$option, $all)) {
                        $v = $all[(string)$option];
                        return $v === null ? '' : (string)$v;
                    }
                }
                if (function_exists('get_cfg_var')) {
                    $v = @get_cfg_var((string)$option);
                    if ($v !== false && !is_array($v)) return (string)$v;
                }
                return false;
            }
        }
        if (!function_exists('ignore_user_abort')) { function ignore_user_abort($enable = null) { return 0; } }
        if (!function_exists('getenv')) { function getenv($name = null, $local_only = false) { return false; } }
        if (!function_exists('error_log')) { function error_log($message, $type = 0, $destination = null, $headers = null) { return false; } }

        // Network: refused = no address, no transfer (the callers report a failure).
        if (!function_exists('gethostbynamel')) { function gethostbynamel($hostname) { return false; } }
        if (!function_exists('dns_get_record')) { function dns_get_record($hostname, $type = 0, &$authoritative_name_servers = null, &$additional_records = null, $raw = false) { return false; } }
        if (function_exists('curl_init') && !function_exists('curl_exec')) { function curl_exec($handle) { return false; } }
    }
}
