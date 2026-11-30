<?php
/**
 * Lumen3D — dataset trash (PHP twin of dataset_trash.py)
 *
 * Deleting a published dataset MOVES its folder to uploads/trash/<trashId>/data and
 * writes uploads/trash/<trashId>/entry.json beside it. uploads/ is never web-served
 * and never touched by an update. Same layout, same entry.json, same rules as the
 * Python side, so a host can move between the two backends and keep its trash.
 *
 *  - trashId = <type>__<folder>__<UTC stamp>-<random>: unique per deletion, so the
 *    same dataset name can be deleted any number of times (delete, re-upload, delete
 *    again ...) and every copy stays in the trash side by side.
 *  - an entry is kept LUMEN_TRASH_RETENTION_DAYS days, then reclaimed (on every list).
 *  - restoring answers 409 `exists` + a free `suggested` folder when a dataset of that
 *    name exists meanwhile.
 *
 * Every function returns [HTTP status, JSON payload].
 */

declare(strict_types=1);

require_once __DIR__ . '/_admin_lib.php';
require_once __DIR__ . '/_upload_lib.php';

const LUMEN_TRASH_RETENTION_DAYS = 60;
const LUMEN_TRASH_ORPHAN_GRACE_S = 3600;
// A '.purge-*' folder is out of sight and condemned; a short grace keeps a second
// request from racing an erase that is still running.
const LUMEN_TRASH_PURGE_GRACE_S = 120;
// A copy into '.part-*' (or the entry folder holding one) is in flight while anything in
// it, two levels deep, was written less than this long ago.
const LUMEN_TRASH_COPY_GRACE_S = 86400;

function lumen_trash_root(): string { return lumen_up_root() . '/trash'; }

function lumen_trash_safe_folder($folder): bool {
    return is_string($folder) && $folder !== '.' && $folder !== '..'
        && preg_match('/^[A-Za-z0-9_][A-Za-z0-9._-]*$/D', $folder) === 1;
}

function lumen_trash_entry_dir($trashId): ?string {
    if (!is_string($trashId) || !preg_match('/^[A-Za-z0-9_][A-Za-z0-9._-]{0,254}$/D', $trashId)) return null;
    return lumen_trash_root() . '/' . $trashId;
}

function lumen_trash_read_entry(string $edir): ?array {
    $p = $edir . '/entry.json';
    if (!is_file($p)) return null;
    $raw = @file_get_contents($p);
    $d = is_string($raw) ? json_decode($raw, true) : null;
    return is_array($d) ? $d : null;
}

function lumen_trash_write_entry(string $edir, array $entry): bool {
    $json = json_encode($entry, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
    return $json !== false && lumen_write_file_atomic($edir . '/entry.json', $json);
}

function lumen_trash_tree_bytes(string $dir): ?int {
    if (!is_dir($dir)) return null;
    $total = 0;
    try {
        $it = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS));
        foreach ($it as $f) { if ($f->isFile()) $total += (int)$f->getSize(); }
    } catch (Throwable $e) {
        return null;
    }
    return $total;
}

function lumen_trash_iso(int $ts): string { return gmdate('Y-m-d\TH:i:s\Z', $ts); }

function lumen_trash_parse_iso($v): ?int {
    if (!is_string($v)) return null;
    $d = DateTime::createFromFormat('Y-m-d\TH:i:s\Z', $v, new DateTimeZone('UTC'));
    return $d ? $d->getTimestamp() : null;
}

/**
 * rename(), falling back to a copy ONLY when the two folders are on different volumes.
 * A rename that fails on one volume (an open handle, a read-only parent) is "busy":
 * nothing is touched. Across volumes the copy goes to a hidden sibling of $dst and is
 * renamed into place once complete, so at no point are both copies incomplete. The
 * source then leaves its public name by a same-volume rename (dropped when that fails),
 * or is simply removed when $hideSrc is false.
 */
function lumen_trash_move_dir(string $src, string $dst, bool $hideSrc = true, ?string $tmpName = null): bool {
    if (@rename($src, $dst)) return true;
    if (file_exists($dst)) return false;
    $a = @stat(dirname($src));
    $b = @stat(dirname($dst));
    if (!is_array($a) || !is_array($b) || (int)$a['dev'] === 0 || (int)$a['dev'] === (int)$b['dev']) return false;

    $tmp = dirname($dst) . '/' . ($tmpName ?? '.part-' . substr(basename($dst), 0, 60) . '-' . bin2hex(random_bytes(4)));
    if (!lumen_up_rcopy($src, $tmp) || !@rename($tmp, $dst)) {
        lumen_up_rrmdir($tmp);
        return false;
    }
    if (!$hideSrc) {
        lumen_up_rrmdir($src);
        return true;
    }
    $tomb = dirname($src) . '/.' . substr(basename($src), 0, 60) . '.deleting-' . bin2hex(random_bytes(4));
    if (!@rename($src, $tomb)) {
        // $src is still whole under its public name: the copy is the one to drop.
        lumen_up_rrmdir($dst);
        return false;
    }
    lumen_up_rrmdir($tomb);
    return true;
}

/** Newest mtime among a folder, its direct children and its grandchildren. */
function lumen_trash_newest_mtime(string $dir): int {
    $newest = (int)@filemtime($dir);
    foreach ((array)@scandir($dir) as $a) {
        if ($a === '.' || $a === '..') continue;
        $pa = $dir . '/' . $a;
        $newest = max($newest, (int)@filemtime($pa));
        if (is_dir($pa) && !is_link($pa)) {
            foreach ((array)@scandir($pa) as $b) {
                if ($b === '.' || $b === '..') continue;
                $newest = max($newest, (int)@filemtime($pa . '/' . $b));
            }
        }
    }
    return $newest;
}

function lumen_trash_copy_in_flight(string $dir, int $now): bool {
    return $now - lumen_trash_newest_mtime($dir) < LUMEN_TRASH_COPY_GRACE_S;
}

function lumen_trash_holds_part(string $edir): bool {
    foreach ((array)@scandir($edir) as $n) {
        if (strncmp((string)$n, '.part-', 6) === 0) return true;
    }
    return false;
}

/** Erase a tree; a tree vanishing underneath (another request erasing it) is not an error. */
function lumen_trash_erase(string $dir, ?float $deadline = null): bool {
    try {
        if ($deadline === null) { lumen_up_rrmdir($dir); return !is_dir($dir); }
        return lumen_up_rrmdir_budget($dir, $deadline);
    } catch (Throwable $e) {
        return !is_dir($dir);
    }
}

/** Delete a tree, stopping once $deadline (microtime) has passed; true when it is gone. */
if (!function_exists('lumen_up_rrmdir_budget')) {
    function lumen_up_rrmdir_budget(string $dir, float $deadline): bool {
        if (!is_dir($dir)) return true;
        try {
            $it = new RecursiveIteratorIterator(
                new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS),
                RecursiveIteratorIterator::CHILD_FIRST);
            foreach ($it as $f) {
                if (microtime(true) >= $deadline) return false;
                $f->isDir() ? @rmdir($f->getPathname()) : @unlink($f->getPathname());
            }
        } catch (UnexpectedValueException $e) {
            return !is_dir($dir);
        }
        if (microtime(true) >= $deadline) return false;
        @rmdir($dir);
        return !is_dir($dir);
    }
}

/**
 * Take a folder out of sight with a same-volume rename, then erase it. Once renamed,
 * nothing can list or restore a half-erased copy; false means the folder is untouched.
 * A '.purge-*' folder left by a deadline is finished by lumen_trash_sweep_leftovers.
 */
function lumen_trash_discard(string $dir, ?float $deadline = null): bool {
    $tomb = dirname($dir) . '/.purge-' . substr(basename($dir), 0, 100) . '-' . bin2hex(random_bytes(4));
    if (!@rename($dir, $tomb)) return false;
    lumen_trash_erase($tomb, $deadline);
    return true;
}

/** Remove hidden half copies and tombstones a crash left in a folder. */
function lumen_trash_sweep_leftovers(string $base, ?int $now = null, ?float $deadline = null): void {
    $now = $now ?? time();
    if (!is_dir($base)) return;
    foreach ((array)@scandir($base) as $name) {
        if ($name === '' || $name[0] !== '.' || $name === '.' || $name === '..') continue;
        $purging = strncmp($name, '.purge-', 7) === 0;
        if (!$purging && strncmp($name, '.part-', 6) !== 0 && strncmp($name, '.trashing-', 10) !== 0
            && strpos($name, '.deleting-') === false && strpos($name, '.restoring-') === false) continue;
        $p = $base . '/' . $name;
        if (!is_dir($p) || is_link($p)) continue;
        if (strncmp($name, '.part-', 6) === 0 || strncmp($name, '.trashing-', 10) === 0
            || strpos($name, '.restoring-') !== false) {
            if (!lumen_trash_copy_in_flight($p, $now)) lumen_trash_erase($p);
            continue;
        }
        $mt = @filemtime($p);
        if ($mt === false) continue;
        if ($purging) {
            if ($now - $mt > LUMEN_TRASH_PURGE_GRACE_S) lumen_trash_erase($p, $deadline);
            continue;
        }
        if ($now - $mt > LUMEN_TRASH_ORPHAN_GRACE_S) lumen_trash_erase($p);
    }
}

/**
 * Rebuild the entry.json of a trash folder that still holds its data, from the folder
 * name <type>__<folder>__<stamp>-<rand> (split on the last '__'). Null when the file
 * exists but cannot be read now, or the name cannot be parsed.
 */
function lumen_trash_rebuild_entry(string $edir): ?array {
    $p = $edir . '/entry.json';
    if (is_file($p)) {
        $raw = @file_get_contents($p);
        if (!is_string($raw)) return null;
        if (is_array(json_decode($raw, true))) return null;
    }
    $name = basename($edir);
    $cut = strrpos($name, '__');
    if ($cut === false) return null;
    $head = substr($name, 0, $cut);
    $tail = substr($name, $cut + 2);
    $c2 = strpos($head, '__');
    if ($c2 === false) return null;
    $type = substr($head, 0, $c2);
    $folder = substr($head, $c2 + 2);
    if (!in_array($type, LUMEN_DATASET_TYPES, true) || !lumen_trash_safe_folder($folder)) return null;
    $d = DateTime::createFromFormat('Ymd\THis\Z', explode('-', $tail, 2)[0], new DateTimeZone('UTC'));
    $deleted = $d ? $d->getTimestamp() : (int)@filemtime($edir);
    if ($deleted <= 0) return null;
    $meta = lumen_read_json_doc($edir . '/data/metadata.json') ?: [];
    if (isset($meta['id']) && is_string($meta['id']) && strpos($meta['id'], $type . '/') === 0) {
        $full = substr($meta['id'], strlen($type) + 1);
        if (lumen_trash_safe_folder($full) && strncmp($full, $folder, strlen($folder)) === 0) $folder = $full;
    }
    $entry = [
        'trashId'   => $name,
        'id'        => $type . '/' . $folder,
        'type'      => $type,
        'folder'    => $folder,
        'name'      => (isset($meta['name']) && is_string($meta['name']) && $meta['name'] !== '') ? $meta['name'] : $folder,
        'stage'     => (isset($meta['stage']) && is_string($meta['stage'])) ? $meta['stage'] : null,
        'embryo'    => (isset($meta['embryo']) && is_string($meta['embryo'])) ? $meta['embryo'] : null,
        'deletedAt' => lumen_trash_iso($deleted),
        'expiresAt' => lumen_trash_iso($deleted + LUMEN_TRASH_RETENTION_DAYS * 86400),
        'bytes'     => lumen_trash_tree_bytes($edir . '/data'),
    ];
    return lumen_trash_write_entry($edir, $entry) ? $entry : null;
}

function lumen_trash_public(array $e, int $now): array {
    $exp = lumen_trash_parse_iso($e['expiresAt'] ?? null);
    $left = $exp === null ? null : max(0, (int)ceil(($exp - $now) / 86400));
    $out = [];
    foreach (['trashId', 'id', 'type', 'folder', 'name', 'stage', 'embryo', 'deletedAt', 'expiresAt', 'bytes'] as $k) {
        $out[$k] = $e[$k] ?? null;
    }
    $out['daysLeft'] = $left;
    return $out;
}

function lumen_trash_move(string $datasetId): array {
    $safe = admin_safe_dataset($datasetId);
    if ($safe === null) return [400, ['error' => 'Invalid dataset ID']];
    [$type, $folder] = $safe;
    $src = data_web() . '/' . $type . '/' . $folder;
    if (!is_dir($src) || is_link($src)) return [404, ['error' => 'Dataset not found']];

    $meta = lumen_read_json_doc($src . '/metadata.json') ?: [];
    $now = time();
    $trashId = $type . '__' . substr($folder, 0, 150) . '__' . gmdate('Ymd\THis\Z', $now) . '-' . bin2hex(random_bytes(3));
    lumen_up_ensure_dirs();   // asserts uploads/.htaccess (deny-all) before anything lands there
    $edir = lumen_trash_root() . '/' . $trashId;
    if (!admin_make_dir($edir)) return [500, ['error' => 'trash_unavailable']];

    $entry = [
        'trashId'   => $trashId,
        'id'        => $type . '/' . $folder,
        'type'      => $type,
        'folder'    => $folder,
        'name'      => (isset($meta['name']) && is_string($meta['name']) && $meta['name'] !== '') ? $meta['name'] : $folder,
        'stage'     => (isset($meta['stage']) && is_string($meta['stage'])) ? $meta['stage'] : null,
        'embryo'    => (isset($meta['embryo']) && is_string($meta['embryo'])) ? $meta['embryo'] : null,
        'deletedAt' => lumen_trash_iso($now),
        'expiresAt' => lumen_trash_iso($now + LUMEN_TRASH_RETENTION_DAYS * 86400),
        'bytes'     => null,
    ];
    if (!lumen_trash_write_entry($edir, $entry) || !lumen_trash_move_dir($src, $edir . '/data')) {
        lumen_up_rrmdir($edir);
        $need = lumen_trash_tree_bytes($src);
        $free = @disk_free_space(lumen_trash_root());
        if ($need !== null && $need > 0 && $free !== false && $free < $need) return [507, ['error' => 'insufficient_disk']];
        return [409, ['error' => 'busy']];
    }
    lumen_trash_sweep_leftovers(dirname($src), $now);
    $entry['bytes'] = lumen_trash_tree_bytes($edir . '/data');
    lumen_trash_write_entry($edir, $entry);
    return [200, ['ok' => true, 'trashId' => $trashId, 'expiresAt' => $entry['expiresAt']]];
}

/**
 * Reclaim every entry past its expiry and every orphaned half entry, within $budgetS
 * seconds: an entry is first renamed out of sight, so what the deadline leaves behind
 * is never listed or restorable and the next call finishes it.
 */
function lumen_trash_purge_expired(?int $now = null, float $budgetS = 2.0): array {
    $now = $now ?? time();
    $deadline = microtime(true) + $budgetS;
    $removed = [];
    $root = lumen_trash_root();
    foreach (LUMEN_DATASET_TYPES as $t) lumen_trash_sweep_leftovers(data_web() . '/' . $t, $now, $deadline);
    if (!is_dir($root)) return $removed;
    lumen_trash_sweep_leftovers($root, $now, $deadline);
    foreach ((array)scandir($root) as $name) {
        if ($name === '.' || $name === '..') continue;
        $edir = lumen_trash_entry_dir($name);
        if ($edir === null || !is_dir($edir)) continue;
        $entry = lumen_trash_read_entry($edir);
        $hasData = is_dir($edir . '/data');
        if ($hasData && $entry === null) {
            // Data still there: never an orphan. Rebuild the entry, or leave it alone.
            $entry = lumen_trash_rebuild_entry($edir);
            if ($entry === null) continue;
        }
        if ($entry === null || !$hasData) {
            $mt = @filemtime($edir);
            if (lumen_trash_holds_part($edir) && lumen_trash_copy_in_flight($edir, $now)) continue;
            if ($mt !== false && $now - $mt > LUMEN_TRASH_ORPHAN_GRACE_S && lumen_trash_discard($edir, $deadline)) {
                $removed[] = $name;
            }
            continue;
        }
        $exp = lumen_trash_parse_iso($entry['expiresAt'] ?? null);
        if ($exp !== null && $exp <= $now && lumen_trash_discard($edir, $deadline)) {
            $removed[] = $name;
        }
    }
    return $removed;
}

function lumen_trash_list(): array {
    $now = time();
    try { lumen_trash_purge_expired($now); } catch (Throwable $e) { error_log('trash purge: ' . $e->getMessage()); }
    $rows = [];
    $root = lumen_trash_root();
    if (is_dir($root)) {
        foreach ((array)scandir($root) as $name) {
            if ($name === '.' || $name === '..') continue;
            $edir = lumen_trash_entry_dir($name);
            if ($edir === null || !is_dir($edir . '/data')) continue;
            $entry = lumen_trash_read_entry($edir);
            if ($entry === null || ($entry['trashId'] ?? null) !== $name) continue;
            $rows[] = lumen_trash_public($entry, $now);
        }
    }
    usort($rows, fn($a, $b) => strcmp((string)($b['deletedAt'] ?? ''), (string)($a['deletedAt'] ?? '')));
    return [200, ['entries' => $rows, 'retentionDays' => LUMEN_TRASH_RETENTION_DAYS]];
}

function lumen_trash_free_folder(string $type, string $folder): string {
    $cand = $folder . '-restored';
    $n = 2;
    while (file_exists(data_web() . '/' . $type . '/' . $cand)) { $cand = $folder . '-restored-' . $n; $n++; }
    return $cand;
}

function lumen_trash_restore($trashId, $folder = null): array {
    $edir = lumen_trash_entry_dir($trashId);
    $entry = ($edir !== null && is_dir($edir)) ? lumen_trash_read_entry($edir) : null;
    if ($entry === null || !is_dir($edir . '/data')) return [404, ['error' => 'Not in trash']];
    $type = $entry['type'] ?? null;
    $orig = $entry['folder'] ?? null;
    if (!in_array($type, LUMEN_DATASET_TYPES, true) || !lumen_trash_safe_folder($orig)) {
        return [500, ['error' => 'corrupt_entry']];
    }
    $target = $orig;
    if ($folder !== null && $folder !== '') {
        if (!lumen_trash_safe_folder($folder)) return [400, ['error' => 'Invalid folder name']];
        $target = $folder;
    }
    $base = data_web() . '/' . $type;
    $dest = $base . '/' . $target;
    if (file_exists($dest)) {
        return [409, ['error' => 'exists', 'folder' => $target, 'suggested' => lumen_trash_free_folder($type, $target)]];
    }
    admin_make_dir($base);
    $tmpName = '.' . substr($target, 0, 100) . '.restoring-' . bin2hex(random_bytes(4));
    if (!lumen_trash_move_dir($edir . '/data', $dest, false, $tmpName)) {
        $need = isset($entry['bytes']) && is_int($entry['bytes']) ? $entry['bytes'] : 0;
        $free = @disk_free_space($base);
        if ($need > 0 && $free !== false && $free < $need) return [507, ['error' => 'insufficient_disk']];
        return [409, ['error' => 'busy']];
    }
    lumen_trash_sweep_leftovers($base);

    $newId = $type . '/' . $target;
    $metaPath = $dest . '/metadata.json';
    lumen_with_lock($metaPath, function () use ($metaPath, $newId, $type) {
        $meta = lumen_read_json_doc($metaPath);
        if ($meta && (($meta['id'] ?? null) !== $newId || ($meta['type'] ?? null) !== $type)) {
            $meta['id'] = $newId;
            $meta['type'] = $type;
            lumen_write_json_doc($metaPath, $meta);
        }
    });
    if (!lumen_trash_discard($edir)) lumen_up_rrmdir($edir);
    return [200, ['ok' => true, 'id' => $newId]];
}

function lumen_trash_purge($trashId): array {
    $edir = lumen_trash_entry_dir($trashId);
    if ($edir === null || !is_dir($edir)) return [404, ['error' => 'Not in trash']];
    if (!lumen_trash_discard($edir)) return [500, ['error' => 'purge_incomplete']];
    return [200, ['ok' => true]];
}

function lumen_trash_empty(): array {
    $count = 0;
    $root = lumen_trash_root();
    if (is_dir($root)) {
        foreach ((array)scandir($root) as $name) {
            if ($name === '.' || $name === '..') continue;
            $edir = lumen_trash_entry_dir($name);
            if ($edir === null || !is_dir($edir)) continue;
            if (lumen_trash_discard($edir)) $count++;
        }
    }
    return [200, ['ok' => true, 'removed' => $count]];
}
