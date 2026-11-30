<?php
/**
 * Lumen3D — Site configuration API (white-label). PHP twin of the
 * dev_server.py /api/site.php handler. PHP is the PRIMARY deployment target,
 * so this endpoint is a first-class implementation, not a fallback.
 *
 *   GET  ?action=get&doc=<instance|theme|legal>   (public read; a page: admin only)
 *   GET  ?action=get&doc=pages/<slug>             (admin; anonymous → 401 — the public
 *                                                   pages read config/pages/<slug>.json)
 *   POST ?action=save&doc=...[&rev=R][&merge=a,b.c]   body = JSON document (admin + CSRF)
 *   POST ?action=save_draft&doc=pages/<slug>[&rev=R]  body = {draft, title?}  (admin + CSRF)
 *   POST ?action=reset&doc=...                                  (admin + CSRF)
 *   POST ?action=publish&doc=pages/<slug>                       (admin + CSRF)
 *
 * Revisions: an admin GET answers with `X-Lumen-Rev`, every write with {rev}. A write
 * sent with ?rev= of a revision that is no longer current is refused with 409
 * {error:'stale', rev}. `merge` replaces only the listed (dotted) paths of the stored
 * document, so tabs that share instance.json never overwrite each other's fields.
 * Twin of dev_server.py's /api/site.php handler (_site_rev, _merge_paths,
 * _site_save_draft).
 *
 * The docs live under the PUBLIC config/ dir (served like lang/*.json) so the
 * public pages can fetch them; they are written world-readable (0644), NOT
 * 0600 like api/ secrets, so a separate static server can serve them.
 */

declare(strict_types=1);
// Guarded: an update copies files one by one, and a request landing mid-copy must not die on a missing prelude.
if (is_file(__DIR__ . '/_bootstrap.php')) require_once __DIR__ . '/_bootstrap.php';
require_once __DIR__ . '/_admin_lib.php';

// Library mode (tests): the helpers below are defined, nothing is routed and no
// session is touched. LUMEN_CONFIG_DIR / LUMEN_PAGE_DRAFTS_DIR point them elsewhere.
function site_config_dir(): string { return defined('LUMEN_CONFIG_DIR') ? (string)LUMEN_CONFIG_DIR : admin_root() . '/config'; }
function site_defaults_dir(): string { return site_config_dir() . '/defaults/neutral'; }
function site_drafts_dir(): string { return defined('LUMEN_PAGE_DRAFTS_DIR') ? (string)LUMEN_PAGE_DRAFTS_DIR : __DIR__ . '/page-drafts'; }

/** Map a doc name to [active, default] paths under config/, or null if unsafe. */
function site_doc_path(string $doc): ?array {
    $doc = trim($doc);
    if (in_array($doc, ['instance', 'theme', 'legal'], true)) {
        return [site_config_dir() . "/$doc.json", site_defaults_dir() . "/$doc.json"];
    }
    if (strncmp($doc, 'pages/', 6) === 0) {
        $slug = substr($doc, 6);
        if (preg_match('/^[a-z0-9][a-z0-9_-]{0,63}$/D', $slug)) {
            return [site_config_dir() . "/pages/$slug.json", site_defaults_dir() . "/pages/$slug.json"];
        }
    }
    return null;
}

/** Where a page's UNPUBLISHED draft lives — deliberately OUTSIDE the public config/
 *  tree. config/pages/<slug>.json is served statically to every visitor, so a draft
 *  block stored inline was world-readable: the editor autosaves roughly every second,
 *  so polling that URL let anyone watch the operator write. api/ is denied by
 *  api/.htaccess, router.php and the Python static filter alike. Null for docs that
 *  have no draft concept (instance/theme/legal) or an unsafe slug. */
function site_draft_path(string $doc): ?string {
    $doc = trim($doc);
    if (strncmp($doc, 'pages/', 6) !== 0) return null;
    $slug = substr($doc, 6);
    if (!preg_match('/^[a-z0-9][a-z0-9_-]{0,63}$/D', $slug)) return null;
    return site_drafts_dir() . '/' . $slug . '.json';
}

/** A JSON object or an empty list standing for one (what this backend wrote for `{}`
 *  before it decoded with lumen_json_decode_doc). */
function site_objlike($v): bool {
    return lumen_json_is_object($v) || $v === [];
}

/** A value site_objlike() accepts, as an array for member access (`{}` → []). */
function site_as_array($v): array {
    if ($v instanceof stdClass) return get_object_vars($v);
    return is_array($v) ? $v : [];
}

/** The JSON object stored at $p, decoded by lumen_json_decode_doc so an empty object
 *  nested anywhere stays `{}` when the doc is written back; null when the file is
 *  absent or holds no object. */
function site_read_obj(string $p) {
    if (!is_file($p)) return null;
    $raw = @file_get_contents($p);
    if (!is_string($raw)) return null;
    $d = lumen_json_decode_doc($raw);
    return site_objlike($d) ? $d : null;
}

/** Read a doc: active → default → empty. false on invalid doc name.
 *  The result may still carry a legacy inline `draft` (pre-split documents); use
 *  site_load_public() or site_load_admin() rather than calling this directly. */
function site_load_doc(string $doc) {
    $res = site_doc_path($doc);
    if ($res === null) return false;
    foreach ($res as $p) {
        $d = site_read_obj($p);
        if ($d !== null) return site_as_array($d);
    }
    return [];
}

/** The doc as any visitor may see it: published content only, never the draft. */
function site_load_public(string $doc) {
    $data = site_load_doc($doc);
    if ($data === false) return false;
    unset($data['draft']);
    return $data;
}

/** The doc as the operator sees it: published content + the private draft. */
function site_load_admin(string $doc) {
    $data = site_load_doc($doc);
    if ($data === false) return false;
    $draft = null;
    $p = site_draft_path($doc);
    if ($p !== null) $draft = site_read_obj($p);
    // Back-compat: documents written before the split kept the draft inline. Keep
    // serving it so no work is lost — the next save relocates it — but it must never
    // stay in a payload that could reach a non-admin.
    if ($draft === null && isset($data['draft']) && site_objlike($data['draft'])) $draft = $data['draft'];
    unset($data['draft']);
    if ($draft !== null) $data['draft'] = $draft === [] ? new stdClass() : $draft;
    return $data;
}

/** Every page document as the operator sees it (draft included), keyed by slug: the
 *  union of the published pages and the shipped defaults. Twin of dev_server.py
 *  _load_all_site_pages. */
function site_load_all_pages(): array {
    $slugs = [];
    foreach ([site_config_dir() . '/pages', site_defaults_dir() . '/pages'] as $dir) {
        foreach (glob($dir . '/*.json') ?: [] as $f) {
            $slug = basename($f, '.json');
            if (preg_match('/^[a-z0-9][a-z0-9_-]{0,63}$/D', $slug)) $slugs[$slug] = true;
        }
    }
    $slugs = array_keys($slugs);
    sort($slugs, SORT_STRING);
    $out = [];
    foreach (array_slice($slugs, 0, 500) as $slug) {
        $doc = site_load_admin("pages/$slug");
        if (is_array($doc)) $out[$slug] = $doc;
    }
    return $out;
}

/** JSON text of a site doc or draft: every one of them is an object, so an empty one
 *  is written `{}`, never `[]`. */
function site_doc_json($data) {
    if ($data === []) $data = new stdClass();
    return json_encode($data, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
}

/** Atomic write of a PRIVATE doc under api/ (0600, never web-readable). */
function site_write_private(string $path, $data): bool {
    $json = site_doc_json($data);
    return $json !== false && lumen_write_file_atomic($path, $json, 0600);
}

/** Atomic write of a PUBLIC config doc (readable by the web server, not 0600). */
function site_write_public(string $path, $data): bool {
    $json = site_doc_json($data);
    return $json !== false && lumen_write_file_atomic($path, $json);
}

/** Scrub a CSS value so operator input can never break out of a declaration. */
function site_scrub_css_value($v): string {
    $s = (string)$v;
    $s = str_replace(['{', '}', ';', '<', '>', '\\', '@', "\n", "\r"], ['', '', '', '', '', '', '', ' ', ' '], $s);
    // A comment opener would swallow the rest of the sheet; loop so removing one
    // pair cannot form another.
    while (strpos($s, '/*') !== false || strpos($s, '*/') !== false) $s = str_replace(['/*', '*/'], '', $s);
    $s = substr(trim($s), 0, 200);
    if (substr_count($s, '"') % 2 || substr_count($s, "'") % 2) return '';
    return $s;
}

function site_theme_block(string $selector, $tokens): string {
    if (!is_array($tokens)) return '';
    $decls = [];
    foreach ($tokens as $name => $val) {
        if (!is_string($name) || !preg_match('/^--[A-Za-z0-9-]+$/', $name)) continue;
        $sv = site_scrub_css_value($val);
        if ($sv !== '') $decls[] = "$name:$sv";
    }
    return $decls ? ($selector . '{' . implode(';', $decls) . "}\n") : '';
}

/** (r, g, b) in 0..255 for '#rgb', '#rrggbb', 'rgb(…)' or 'rgba(…)'; null otherwise. */
function site_theme_parse_rgb($value): ?array {
    $v = trim(is_string($value) ? $value : '');
    if (preg_match('/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/D', $v, $m)) {
        $h = $m[1];
        if (strlen($h) === 3) $h = $h[0] . $h[0] . $h[1] . $h[1] . $h[2] . $h[2];
        return [hexdec(substr($h, 0, 2)), hexdec(substr($h, 2, 2)), hexdec(substr($h, 4, 2))];
    }
    if (preg_match('/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*[0-9.]+%?\s*)?\)$/iD', $v, $m)) {
        $rgb = [(int)$m[1], (int)$m[2], (int)$m[3]];
        return max($rgb) <= 255 ? $rgb : null;
    }
    return null;
}

/** WCAG relative luminance over linearised sRGB channels (twin of dev_server.py). */
function site_wcag_luminance(array $rgb): float {
    $lin = [];
    foreach ($rgb as $c) {
        $x = $c / 255.0;
        $lin[] = $x <= 0.04045 ? $x / 12.92 : pow(($x + 0.055) / 1.055, 2.4);
    }
    return 0.2126 * $lin[0] + 0.7152 * $lin[1] + 0.0722 * $lin[2];
}

/** The colour at $pct % over black, rounded half up per channel (integer maths). */
function site_theme_scale(array $rgb, int $pct): array {
    return array_map(fn($c) => intdiv($c * $pct + 50, 100), $rgb);
}

/**
 * Filled-button pair (white text) for an operator primary colour, as
 * ['#RRGGBB', '#RRGGBB'] (strong, hover), or null when the colour cannot be parsed.
 * strong = the primary scaled toward black from 77 % down, one percent at a time,
 * until white text reaches WCAG AA (4.5:1); hover = the same at 64/77 of that factor.
 * Twin of dev_server.py _theme_strong_pair and js/pages/admin/theme-contrast.js.
 */
function site_theme_strong_pair($primary): ?array {
    $rgb = site_theme_parse_rgb($primary);
    if ($rgb === null) return null;
    $pct = 77;
    while ($pct > 0 && 1.05 / (site_wcag_luminance(site_theme_scale($rgb, $pct)) + 0.05) < 4.5) $pct--;
    $hoverPct = intdiv($pct * 64 + 38, 77);
    $hx = fn(array $c) => '#' . strtoupper(sprintf('%02x%02x%02x', $c[0], $c[1], $c[2]));
    return [$hx(site_theme_scale($rgb, $pct)), $hx(site_theme_scale($rgb, $hoverPct))];
}

/** Compile config/theme.json → the override sheet. Twin of dev_server.py:_generate_theme_css
 *  (including the WCAG AA filled-button pair derived from --color-primary). */
function site_generate_theme_css($theme): string {
    if (!is_array($theme)) $theme = [];
    $tokens = $theme['tokens'] ?? null;
    if (is_array($tokens)) {
        $pair = site_theme_strong_pair($tokens['--color-primary'] ?? null);
        if ($pair !== null) {
            $tokens['--color-primary-strong'] = $pair[0];
            $tokens['--color-primary-strong-hover'] = $pair[1];
        }
    }
    $out = "/* GENERATED from config/theme.json by the theme editor — do not edit by hand. lumen-theme v2 */\n";
    $out .= site_theme_block(':root', $tokens);
    if (!empty($theme['dark']))  $out .= site_theme_block('[data-theme="dark"]', $theme['dark']);
    if (!empty($theme['light'])) $out .= site_theme_block('[data-theme="light"]', $theme['light']);
    return $out;
}

/** Structural gate for a page doc (twin of dev_server.py:_validate_page_doc).
 * Returns null on success, or an error string. Mutates $data (schemaVersion +
 * width clamp). Forward-compatible: unknown widget types are allowed.
 * $data comes from lumen_json_decode_doc: an object node may be stdClass (`{}`, or
 * keys that read 0..n-1), which holds none of the members checked here, so it is
 * accepted as is and stays `{}` when written. */
function site_validate_page(array &$data): ?string {
    // Slashes stay raw, as in the Python twin's json.dumps: `\/` would count twice what dev_server.py counts.
    $raw = json_encode($data, JSON_UNESCAPED_SLASHES);
    if ($raw === false) return 'Malformed page document';
    if (strlen($raw) > 2097152) return 'Page document too large';
    $data['schemaVersion'] = 2;
    if (array_key_exists('title', $data) && !site_valid_title($data['title'])) return "Invalid 'title'";
    foreach (['published', 'draft'] as $key) {
        if (!isset($data[$key])) continue;
        if (!site_objlike($data[$key])) return "Invalid '$key' block";
        if (!is_array($data[$key]) || !isset($data[$key]['sections'])) continue;
        $secs = $data[$key]['sections'];
        if (!lumen_json_is_list($secs) || count($secs) > 300) return 'Invalid sections';
        foreach ($data[$key]['sections'] as &$s) {
            if (!site_objlike($s)) return 'Invalid section';
            if (!is_array($s) || !isset($s['columns'])) continue;
            if (!lumen_json_is_list($s['columns']) || count($s['columns']) > 12) return 'Invalid columns';
            foreach ($s['columns'] as &$c) {
                if (!site_objlike($c)) return 'Invalid column';
                if (!is_array($c)) continue;
                if (isset($c['width']) && is_numeric($c['width'])) $c['width'] = max(1, min(12, (int)$c['width']));
                if (!isset($c['widgets'])) continue;
                if (!lumen_json_is_list($c['widgets']) || count($c['widgets']) > 500) return 'Invalid widgets';
                foreach ($c['widgets'] as $wd) {
                    if (!is_array($wd) || !isset($wd['type']) || !is_string($wd['type'])) return 'Invalid widget';
                }
            }
            unset($c);
        }
        unset($s);
    }
    return null;
}

function site_save_doc(string $doc, $data): bool {
    $res = site_doc_path($doc);
    if ($res === null || !is_array($data)) return false;
    // Split the draft out before ANYTHING reaches the public config/ tree.
    $draftPath = site_draft_path($doc);
    if ($draftPath !== null) {
        $draft = (isset($data['draft']) && site_objlike($data['draft'])) ? $data['draft'] : null;
        unset($data['draft']);
        if ($draft === null) {
            if (is_file($draftPath)) @unlink($draftPath);
        } elseif (!site_write_private($draftPath, $draft)) {
            return false;   // never publish the public half if the draft could not be kept
        }
    }
    if (!site_write_public($res[0], $data)) return false;
    if ($doc === 'theme') {
        // theme.json is kept either way; the caller learns the sheet is stale.
        site_theme_css_failed(!lumen_write_file_atomic(site_config_dir() . '/theme.css', site_generate_theme_css($data)));
    }
    return true;
}

/** Whether the last theme save could not rewrite config/theme.css. Pass a bool to record it. */
function site_theme_css_failed(?bool $set = null): bool {
    static $failed = false;
    if ($set !== null) $failed = $set;
    return $failed;
}

function site_title_len(string $s): int {
    return function_exists('mb_strlen') ? mb_strlen($s, 'UTF-8') : (int)preg_match_all('/./su', $s);
}

/** A page title: a string, a {locale: string} object, or null (cleared), within the bounds of a version's. */
function site_valid_title($t): bool {
    if ($t === null) return true;
    if (is_string($t)) return site_title_len($t) <= 4000;
    if ($t instanceof stdClass && !get_object_vars($t)) return true;
    if (!lumen_json_is_object($t)) return false;
    $a = site_as_array($t);
    if (count($a) > 64) return false;
    foreach ($a as $k => $x) {
        if (preg_match('/^[A-Za-z0-9_-]{1,16}\z/', (string)$k) !== 1) return false;
        if (!is_string($x) || site_title_len($x) > 4000) return false;
    }
    return true;
}

function site_reset_doc(string $doc): bool {
    $res = site_doc_path($doc);
    if ($res === null) return false;
    [$active, $default] = $res;
    $content = site_as_array(site_read_obj($default));
    // Route through save so theme.css regeneration fires on reset too.
    return site_save_doc($doc, $content);
}

/** Delete a custom page doc (config/pages/<slug>.json). Refuses instance/theme/
 * legal (those revert-to-default; never removed). Idempotent. */
function site_delete_doc(string $doc): bool {
    $doc = trim($doc);
    if (strncmp($doc, 'pages/', 6) !== 0) return false;
    $res = site_doc_path($doc);
    if ($res === null) return false;
    $active = $res[0];
    if (is_file($active) && !@unlink($active)) return false;
    // The private draft is part of the page: deleting the page must not orphan it.
    $draftPath = site_draft_path($doc);
    if ($draftPath !== null && is_file($draftPath)) @unlink($draftPath);
    return true;
}

/** True when something backs this doc name: the stored file, its shipped default or a
 *  page's private draft. A valid name with none of them is a page that was never written. */
function site_doc_exists(string $doc): bool {
    $res = site_doc_path($doc);
    if ($res === null) return false;
    $paths = $res;
    $draft = site_draft_path($doc);
    if ($draft !== null) $paths[] = $draft;
    foreach ($paths as $p) if (is_file($p)) return true;
    return false;
}

function site_publish_doc(string $doc): bool {
    $data = site_load_admin($doc);   // needs the private draft to promote it
    if ($data === false) return false;
    if (is_array($data) && array_key_exists('draft', $data)) {
        $data['published'] = $data['draft'];
        return site_save_doc($doc, $data);
    }
    return true;
}

/** Revision of a doc as the operator sees it: sha256 over the stored public file and,
 *  for a page, its private draft (a missing file counts as empty), first 20 hex.
 *  Twin of dev_server.py _site_rev — same bytes, same revision. */
function site_rev(string $doc): ?string {
    $res = site_doc_path($doc);
    if ($res === null) return null;
    $ctx = hash_init('sha256');
    foreach ([$res[0], site_draft_path($doc)] as $path) {
        $data = ($path !== null && is_file($path)) ? @file_get_contents($path) : '';
        if (!is_string($data)) $data = '';
        hash_update($ctx, strlen($data) . ':' . $data . ';');
    }
    return substr(hash_final($ctx), 0, 20);
}

/** `merge=variables,editor,nav.customPages` → validated dotted paths, or null. */
function site_parse_merge($raw): ?array {
    $paths = array_values(array_filter(array_map('trim', explode(',', (string)$raw)), 'strlen'));
    if (!$paths || count($paths) > 32) return null;
    foreach ($paths as $p) {
        if (!preg_match('/^[A-Za-z0-9_-]{1,64}(\.[A-Za-z0-9_-]{1,64}){0,3}\z/', $p)) return null;
    }
    return $paths;
}

/** $current with each dotted path replaced by its value in $incoming — or removed when
 *  $incoming has none. Keys nobody listed are left untouched. Twin of _merge_paths. */
function site_merge_paths(array $current, array $incoming, array $paths): array {
    foreach ($paths as $path) {
        $segs = explode('.', $path);
        $src = $incoming; $found = true;
        foreach ($segs as $seg) {
            if (is_array($src) && array_key_exists($seg, $src)) { $src = $src[$seg]; }
            else { $found = false; break; }
        }
        $node = &$current;
        $ok = true;
        foreach (array_slice($segs, 0, -1) as $seg) {
            if (!isset($node[$seg]) || !is_array($node[$seg])) {
                if (!$found) { $ok = false; break; }
                $node[$seg] = [];
            }
            $node = &$node[$seg];
        }
        if ($ok) {
            $leaf = end($segs);
            if ($found) $node[$leaf] = $src; else unset($node[$leaf]);
        }
        unset($node);
    }
    return $current;
}

/** Run $fn under the site-doc lock (one per doc). */
function site_locked(string $doc, callable $fn) {
    $res = site_doc_path($doc);
    if ($res === null) return $fn();
    return lumen_with_lock($res[0], $fn);
}

/** Save with an optional stale-revision check and field merge. @return array{0:int,1:array} */
function site_save_checked(string $doc, $data, ?string $rev, ?array $merge, bool $create = false): array {
    if (site_doc_path($doc) === null) return [400, ['error' => 'Invalid doc']];
    return site_locked($doc, function () use ($doc, $data, $rev, $merge, $create) {
        if ($create && site_doc_exists($doc)) return [409, ['error' => 'exists']];
        $current = site_rev($doc);
        if ($rev !== null && $rev !== '' && $rev !== $current) return [409, ['error' => 'stale', 'rev' => $current]];
        if ($merge !== null) {
            if (strncmp(trim($doc), 'pages/', 6) === 0) return [400, ['error' => 'merge_not_supported']];
            $base = site_load_doc($doc);
            $data = site_merge_paths(is_array($base) ? $base : [], is_array($data) ? $data : [], $merge);
        }
        site_theme_css_failed(false);
        if (!site_save_doc($doc, is_array($data) ? $data : [])) return [400, ['error' => 'Invalid doc']];
        if (site_theme_css_failed()) return [500, ['error' => 'theme_css_failed', 'rev' => site_rev($doc)]];
        return [200, ['ok' => true, 'rev' => site_rev($doc)]];
    });
}

/** Write ONLY a page's private draft — and its title when the body carries one. The
 *  published block is never touched. Body {draft, title?}, decoded by
 *  lumen_json_decode_doc. Twin of _site_save_draft. */
function site_save_draft(string $doc, $body, ?string $rev): array {
    $doc = trim($doc);
    $draftPath = site_draft_path($doc);
    if ($draftPath === null) return [400, ['error' => 'Invalid doc']];
    $body = lumen_json_is_object($body) ? site_as_array($body) : [];
    $draft = $body['draft'] ?? null;
    if (!lumen_json_is_object($draft)) return [400, ['error' => "Invalid 'draft' block"]];
    $probe = ['draft' => $draft];
    $err = site_validate_page($probe);
    if ($err !== null) return [400, ['error' => $err]];
    if (array_key_exists('title', $body) && !site_valid_title($body['title'])) return [400, ['error' => "Invalid 'title'"]];
    return site_locked($doc, function () use ($doc, $body, $rev, $draftPath, $probe) {
        $current = site_rev($doc);
        if ($rev !== null && $rev !== '' && $rev !== $current) return [409, ['error' => 'stale', 'rev' => $current]];
        if (!is_dir(dirname($draftPath)) && !admin_make_dir(dirname($draftPath))) return [500, ['error' => 'write_failed']];
        if (!site_write_private($draftPath, $probe['draft'])) return [500, ['error' => 'write_failed']];
        if (array_key_exists('title', $body)) {
            $public = site_load_public($doc);
            $public = is_array($public) ? $public : [];
            if (($public['title'] ?? null) !== $body['title']) {
                $public['title'] = $body['title'];
                if (!lumen_json_is_object($public['published'] ?? null)) $public['published'] = ['sections' => []];
                $public['schemaVersion'] = 2;
                if (!site_write_public(site_doc_path($doc)[0], $public)) return [500, ['error' => 'write_failed']];
            }
        }
        return [200, ['ok' => true, 'rev' => site_rev($doc)]];
    });
}

/**
 * null when $data (decoded by lumen_json_decode_doc, so objects and lists stay apart)
 * may be written as global site doc $doc (instance, theme, legal), else the error.
 * A wrong type on a structural key breaks every page that reads the doc; an empty
 * list stands for an empty object (what this backend wrote before
 * lumen_json_decode_doc). Pages have their own gate. Twin of _site_doc_shape_error.
 */
function site_doc_shape_error(string $doc, $data, ?array $merge): ?string {
    static $objectKeys = [
        'instance' => ['brand', 'specimen', 'datasetTypes', 'org', 'seo', 'pageTitles', 'footer', 'nav'],
        'theme'    => ['tokens', 'dark', 'light'],
        'legal'    => [],
    ];
    static $listKeys = [
        'instance' => ['channelColorPresets'],
        'theme'    => [],
        'legal'    => ['sections'],
    ];
    $doc = trim($doc);
    if (!isset($objectKeys[$doc])) return null;
    if (!lumen_json_is_object($data)) return 'Invalid JSON body';
    $fields = $data instanceof stdClass ? get_object_vars($data) : $data;
    if (!$fields && $merge === null) return 'empty_doc';   // a whole-doc save of {} would wipe it
    foreach ($objectKeys[$doc] as $k) {
        if (array_key_exists($k, $fields) && !(lumen_json_is_object($fields[$k]) || $fields[$k] === [])) return "Invalid '$k'";
    }
    foreach ($listKeys[$doc] as $k) {
        if (array_key_exists($k, $fields) && !lumen_json_is_list($fields[$k])) return "Invalid '$k'";
    }
    return null;
}

if (defined('LUMEN_SITE_LIB')) return;

// The public read is served to every visitor of a custom page: a session is only
// resumed when the client already carries one (the operator), never created — one
// session file and one Set-Cookie per anonymous visit was the old cost.
admin_session_resume();
// Read-only use of the session from here on (auth, CSRF): release its lock so this
// request never serialises with the rest of the admin (see api/admin.php).
if (session_status() === PHP_SESSION_ACTIVE) session_write_close();

$action = lumen_str($_GET['action'] ?? null) ?? '';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

// ── Public read ───────────────────────────────────────────────────────────────
// Only the operator gets the draft back; everyone else sees published content.
if ($action === 'get') {
    $doc  = trim(lumen_str($_GET['doc'] ?? null) ?? '');
    $auth = admin_is_auth();
    // An anonymous read of a PAGE is refused: the public pages read the static
    // published copy, and an admin whose session expired must learn it here rather
    // than be handed the published-only doc and autosave it over the draft.
    if (!$auth && strncmp(trim($doc), 'pages/', 6) === 0) admin_json_out(['error' => 'Not authenticated'], 401);
    $data = $auth ? site_load_admin($doc) : site_load_public($doc);
    if ($data === false) admin_json_out(['error' => 'Invalid doc'], 400);
    if ($auth) {
        header('Cache-Control: no-store');
        header('X-Lumen-Rev: ' . (site_rev($doc) ?? ''));
    }
    admin_json_out(is_array($data) ? $data : []);
}

// ── Bulk read of every page (operator only) ──────────────────────────────────
if ($action === 'get_pages') {
    if (!admin_is_auth()) admin_json_out(['error' => 'Not authenticated'], 401);
    header('Cache-Control: no-store');
    $pages = site_load_all_pages();
    admin_json_out(['pages' => $pages ?: new stdClass()]);
}

// ── Writes: admin session + CSRF ──────────────────────────────────────────────
if (!admin_is_auth()) admin_json_out(['error' => 'Not authenticated'], 401);

// Read only once the caller is the operator, and never past the Python twin's cap.
if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 4 * 1024 * 1024) admin_json_out(['error' => 'too_large'], 413);
$rawBody = $method === 'POST' ? (string)file_get_contents('php://input') : '';
// JSON objects kept apart from lists, so an empty object is written back `{}`;
// null when the request carried no JSON at all.
$bodyDoc = $rawBody !== '' ? lumen_json_decode_doc($rawBody) : null;

if (in_array($action, ['save', 'save_draft', 'reset', 'publish', 'delete'], true)) {
    admin_require_write();  // POST + CSRF; exits on failure
    $doc = trim(lumen_str($_GET['doc'] ?? null) ?? '');
    $rev = lumen_str($_GET['rev'] ?? null);
    if ($action === 'save') {
        $merge = null;
        if (isset($_GET['merge'])) {
            $merge = site_parse_merge(lumen_str($_GET['merge']) ?? '');
            if ($merge === null) admin_json_out(['error' => 'bad_merge'], 400);
        }
        if (!lumen_json_is_object($bodyDoc)) admin_json_out(['error' => 'Invalid JSON body'], 400);
        $payload = site_as_array($bodyDoc);
        if (strncmp($doc, 'pages/', 6) === 0) {
            $verr = site_validate_page($payload);
            if ($verr !== null) admin_json_out(['error' => $verr], 400);
        }
        $shapeErr = site_doc_shape_error($doc, $bodyDoc, $merge);
        if ($shapeErr !== null) admin_json_out(['error' => $shapeErr], 400);
        [$code, $out] = site_save_checked($doc, $payload, $rev, $merge, ($_GET['create'] ?? '') === '1');
        admin_json_out($out, $code);
    }
    if ($action === 'save_draft') {
        [$code, $out] = site_save_draft($doc, $bodyDoc, $rev);
        admin_json_out($out, $code);
    }
    if (site_doc_path($doc) === null) admin_json_out(['error' => 'Invalid doc'], 400);
    if ($action === 'reset') {
        site_theme_css_failed(false);
        $ok = site_locked($doc, fn() => site_reset_doc($doc));
        if ($ok && site_theme_css_failed()) admin_json_out(['error' => 'theme_css_failed', 'rev' => site_rev($doc)], 500);
        admin_json_out($ok ? ['ok' => true, 'rev' => site_rev($doc)] : ['error' => 'Invalid doc'], $ok ? 200 : 400);
    }
    if ($action === 'publish') {
        $known = true;
        $ok = site_locked($doc, function () use ($doc, &$known) {
            $known = site_doc_exists($doc);
            return $known && site_publish_doc($doc);
        });
        if (!$known) admin_json_out(['error' => 'Not found'], 404);
        admin_json_out($ok ? ['ok' => true, 'rev' => site_rev($doc)] : ['error' => 'Invalid doc'], $ok ? 200 : 400);
    }
    if ($action === 'delete') {
        $ok = site_locked($doc, fn() => site_delete_doc($doc));
        admin_json_out($ok ? ['ok' => true] : ['error' => 'Invalid doc'], $ok ? 200 : 400);
    }
}

admin_json_out(['error' => 'Unknown action'], 400);
