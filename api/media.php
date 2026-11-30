<?php
/**
 * Lumen3D — Media library API (operator image uploads). PHP twin of the
 * dev_server.py /api/media.php handler.
 *
 *   POST ?action=list                         → { files:[{name,url,size}] }  (admin)
 *   POST ?action=upload  { filename, data }   → { ok, url }                  (admin + CSRF)
 *   POST ?action=delete  { name }             → { ok }                       (admin + CSRF)
 *
 * delete answers 400 for a name that is not an image name, 404 when no such file exists.
 *
 * `data` is the base64 image bytes (a data: URL prefix is stripped). Files land
 * under the PUBLIC config/uploads/ dir (world-readable 0644) so the public pages
 * can serve them. Raster only — SVG is excluded (it could carry inline script).
 */
declare(strict_types=1);
// Guarded: an update copies files one by one, and a request landing mid-copy must not die on a missing prelude.
if (is_file(__DIR__ . '/_bootstrap.php')) require_once __DIR__ . '/_bootstrap.php';
require_once __DIR__ . '/_admin_lib.php';
require_once __DIR__ . '/_upload_lib.php';   // lumen_up_ini_bytes
admin_session_start();
// Read-only use of the session from here on (auth, CSRF): release its lock so this
// request never serialises with the rest of the admin (see api/admin.php).
if (session_status() === PHP_SESSION_ACTIVE) session_write_close();

$action = lumen_str($_GET['action'] ?? null) ?? '';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

const MEDIA_EXT = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif'];
const MEDIA_MAX = 8388608; // 8 MB decoded

function media_dir(): string { return admin_root() . '/config/uploads'; }

function media_safe_name(string $name): ?string {
    $name  = str_replace('\\', '/', trim($name));
    $parts = explode('/', $name);
    $name  = (string)end($parts);
    $dot   = strrpos($name, '.');
    if ($dot === false) return null;
    $ext = strtolower(substr($name, $dot + 1));
    if (!in_array($ext, MEDIA_EXT, true)) return null;
    $stem = strtolower((string)preg_replace('/[^a-zA-Z0-9_-]+/', '-', substr($name, 0, $dot)));
    $stem = trim($stem, '-');
    if ($stem === '') $stem = 'image';
    return substr($stem, 0, 60) . '.' . $ext;
}

function media_list(): array {
    $dir = media_dir();
    $out = [];
    if (is_dir($dir)) {
        $rows = [];
        foreach (scandir($dir) ?: [] as $f) {
            $p = "$dir/$f";
            if (!is_file($p)) continue;
            $dot = strrpos($f, '.');
            if ($dot === false || !in_array(strtolower(substr($f, $dot + 1)), MEDIA_EXT, true)) continue;
            $rows[] = [$f, (int)@filemtime($p), (int)@filesize($p)];
        }
        usort($rows, fn($a, $b) => $b[1] <=> $a[1]);
        foreach ($rows as $r) $out[] = ['name' => $r[0], 'url' => 'config/uploads/' . $r[0], 'size' => $r[2]];
    }
    return $out;
}

/** The image format from the MAGIC BYTES — the client's file name is not evidence. */
function media_magic_ext(string $raw): ?string {
    if (substr($raw, 0, 4) === 'RIFF' && substr($raw, 8, 4) === 'WEBP') return 'webp';
    if (substr($raw, 0, 8) === "\x89PNG\r\n\x1a\n")                     return 'png';
    if (substr($raw, 0, 3) === "\xff\xd8\xff")                          return 'jpg';
    if (substr($raw, 0, 6) === 'GIF87a' || substr($raw, 0, 6) === 'GIF89a') return 'gif';
    if (substr($raw, 4, 4) === 'ftyp' && in_array(substr($raw, 8, 4), ['avif', 'avis'], true)) return 'avif';
    return null;
}

function media_upload(array $body): array {
    $name = media_safe_name(lumen_str($body['filename'] ?? null) ?? lumen_str($body['name'] ?? null) ?? '');
    if ($name === null) return ['ok' => false, 'error' => 'Type de fichier non supporté (png, jpg, webp, gif, avif)'];
    $data = lumen_str($body['data'] ?? null) ?? '';
    if (strncmp($data, 'data:', 5) === 0) { $c = strpos($data, ','); if ($c !== false) $data = substr($data, $c + 1); }
    if (strlen($data) > (int)ceil(MEDIA_MAX / 3) * 4 + 4) return ['ok' => false, 'error' => 'Fichier vide ou trop volumineux (max 8 Mo)'];
    $raw = base64_decode($data, true);
    if ($raw === false || $raw === '' || strlen($raw) > MEDIA_MAX) return ['ok' => false, 'error' => 'Fichier vide ou trop volumineux (max 8 Mo)'];
    // The stored extension is the one the bytes prove, so a page can never be made
    // to serve something else under an image name.
    $magic = media_magic_ext($raw);
    if ($magic === null) return ['ok' => false, 'error' => 'Type de fichier non supporté (png, jpg, webp, gif, avif)'];
    $dir = media_dir();
    if (!admin_make_dir($dir)) return ['ok' => false, 'error' => 'Écriture impossible'];
    lumen_write_guard("$dir/.htaccess", lumen_media_guard());   // served tree: no script ever runs here
    $dot  = strrpos($name, '.');
    $stem = substr($name, 0, $dot);
    $ext  = $magic;
    $name = "$stem.$ext";
    // 'xb' claims the name atomically: two concurrent uploads can never pick the same suffix.
    $fh = false;
    for ($i = 1; $i <= 1000; $i++) {
        $fh = @fopen("$dir/$name", 'xb');
        if ($fh !== false) break;
        $name = "$stem-$i.$ext";
    }
    if ($fh === false) return ['ok' => false, 'error' => 'Écriture impossible'];
    fclose($fh);   // the empty file only holds the name; the bytes arrive by rename, never half-written
    if (!lumen_write_file_atomic("$dir/$name", $raw, 0644)) { @unlink("$dir/$name"); return ['ok' => false, 'error' => 'Écriture impossible']; }
    @chmod("$dir/$name", 0644);
    return ['ok' => true, 'url' => 'config/uploads/' . $name, 'name' => $name];
}

/** 'ok' | 'invalid' (not an image name) | 'missing' (nothing by that name) | 'failed'. */
function media_delete(string $name): string {
    $name = trim($name);
    $dot = strrpos($name, '.');
    if ($name === '' || strlen($name) > 255 || $name[0] === '.' || preg_match('#[/\\\\\x00-\x1f\x7f]#', $name)
        || $dot === false || !in_array(strtolower(substr($name, $dot + 1)), MEDIA_EXT, true)) return 'invalid';
    $p = media_dir() . '/' . $name;
    if (!is_file($p)) return 'missing';
    $dirReal = realpath(media_dir());
    if ($dirReal === false || realpath(dirname($p)) !== $dirReal) return 'invalid';
    return @unlink($p) ? 'ok' : 'failed';
}

if (!admin_is_auth()) admin_json_out(['error' => 'Not authenticated'], 401);

// The Python twin refuses a body over 16 MiB; answer before reading anything.
if ($method === 'POST' && (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 16777216) {
    admin_json_out(['ok' => false, 'error' => 'too_large', 'limit' => 16777216], 413);
}
$body = $method === 'POST' ? (lumen_request_json() ?? []) : [];

if ($action === 'list') admin_json_out(['files' => media_list()]);

if (in_array($action, ['upload', 'delete'], true)) {
    admin_require_write();  // POST + CSRF; exits on failure
    if ($action === 'upload') {
        // A body over post_max_size reaches PHP EMPTY, which would read as "no file type":
        // name the real cause (the admin maps 413 to its "too large" sentence).
        $postMax = lumen_up_ini_bytes((string)(ini_get('post_max_size') ?: '8M'));
        if ($postMax > 0 && (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > $postMax) {
            admin_json_out(['ok' => false, 'error' => 'too_large', 'limit' => $postMax], 413);
        }
        $r = media_upload(is_array($body) ? $body : []); admin_json_out($r, $r['ok'] ? 200 : 400);
    }
    if ($action === 'delete') {
        $res = media_delete(lumen_str($body['name'] ?? null) ?? '');
        if ($res === 'ok') admin_json_out(['ok' => true]);
        if ($res === 'missing') admin_json_out(['error' => 'Not found'], 404);
        if ($res === 'failed') admin_json_out(['error' => 'delete_failed'], 500);
        admin_json_out(['error' => 'Invalid file'], 400);
    }
}

admin_json_out(['error' => 'Unknown action'], 400);
