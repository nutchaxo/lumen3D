<?php
/**
 * IRIBHM Microscopy Platform — Admin feature endpoints (PHP fallback)
 * ===================================================================
 * Mirrors dev_server.py /api/admin.php. All actions require an authenticated
 * session; writes additionally require the CSRF token.
 *
 *   GET  ?action=stats          → {global, daily, datasets:[...]}
 *   GET  ?action=storage[&refresh=1] → {disk, categories, datasets, otherBytes, cached, ...}
 *   GET  ?action=plugins        → {plugins:[{...,enabled,protected}]}
 *   POST ?action=set_plugin     {id,enabled} → {ok}
 *   POST ?action=update_plugin  {id,password} → {ok,path,mode,version}
 *   GET  ?action=version        → {web, preprocess, repo}
 *   GET  ?action=update_check   → {current, latest, available, ...}
 *   GET  ?action=update_status  → {phase,...}
 *   POST ?action=update_apply   → {supported:false}  (self-restart unsupported under PHP)
 */

declare(strict_types=1);
// Guarded: an update copies files one by one, and a request landing mid-copy must not die on a missing prelude.
if (is_file(__DIR__ . '/_bootstrap.php')) require_once __DIR__ . '/_bootstrap.php';
require_once __DIR__ . '/_admin_lib.php';

admin_update_finish_pending();   // no-op unless a prior update parked busy files
admin_session_start();
if (!admin_is_auth()) admin_json_out(['error' => 'Not authenticated'], 401);

$action = lumen_str($_GET['action'] ?? null) ?? '';
// upload_plugin carries a zip, not JSON: its body is read raw below.
$body   = (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST' && $action !== 'upload_plugin') ? (lumen_request_json() ?? []) : [];

if (in_array($action, ['set_plugin', 'update_apply', 'approve_plugin', 'revoke_plugin', 'install_plugin', 'update_plugin', 'uninstall_plugin', 'upload_plugin', 'marketplace_source_add', 'marketplace_source_remove', 'repair_permissions', 'stale_fix'], true)) admin_require_write();

// The session was read at the door (auth, CSRF) and nothing below writes to it, so
// its lock is released here. PHP serialises every request of one session on that
// lock: an action that waits on GitHub (update_check, marketplace_catalog,
// pipeline_info, docs_list) used to hold every other admin call — the Datasets
// list, the click on a dataset — for as long as GitHub took to answer.
if (session_status() === PHP_SESSION_ACTIVE) session_write_close();

switch ($action) {

    case 'storage':
        admin_json_out(admin_storage_report(($_GET['refresh'] ?? '') === '1'));

    case 'stats': {
        $stats = admin_load_stats();
        // Enrich per-dataset rows with display names. Built from the metadata.json files
        // rather than read from DATA_WEB/catalog.json: that file is no longer the source
        // of truth (api/catalog.php generates the catalog per request), so reading it
        // would show stale names for any dataset added since the last admin rebuild.
        // Every published dataset, hidden and unconfigured ones included (the public
        // catalog filter does not apply): a dataset hidden after it was viewed, or
        // opened by direct link, still has rows here. Twin of dev_server.py _admin_stats.
        $names = [];
        foreach (lumen_catalog_rows() as $ds) {
            if (isset($ds['path'])) $names[$ds['path']] = $ds['name'] ?? $ds['path'];
        }
        $rows = [];
        foreach (($stats['datasets'] ?? []) as $id => $v) {
            $rows[] = [
                'id' => $id, 'name' => $names[$id] ?? $id,
                'views' => (int)($v['views'] ?? 0), 'downloads' => (int)($v['downloads'] ?? 0),
                'lastViewed' => $v['lastViewed'] ?? null,
            ];
        }
        usort($rows, fn($a, $b) => ($b['views'] + $b['downloads']) <=> ($a['views'] + $a['downloads']));
        admin_json_out(['global' => $stats['global'] ?? [], 'daily' => $stats['daily'] ?? [], 'datasets' => $rows]);
    }

    case 'plugins': {
        $disabled = admin_load_disabled();
        $plugins = admin_list_plugins();
        $ver = admin_max_version(changelog_dir());
        $approvals = admin_load_trust();
        $manifest = admin_release_manifest();
        $sourcesRec = plugin_sources_load();
        $sourceNames = [];
        foreach (mkt_sources_load() as $sr) $sourceNames[$sr['id']] = $sr['name'];
        $enabledShaders = array_filter($plugins, fn($p) => ($p['placement'] ?? '') === 'shaders' && !in_array($p['path'], $disabled, true));
        $enabledShaderPaths = array_map(fn($p) => $p['path'], $enabledShaders);
        $out = [];
        foreach ($plugins as $p) {
            $isEnabled = !in_array($p['path'], $disabled, true);
            [$compatOk, $compatReason] = admin_compat_satisfies($ver, $p['platformCompat'] ?? null);
            $tr = admin_classify_plugin($p['path'], modules_dir() . '/' . $p['path'], $approvals, $manifest);
            $out[] = [
                'id' => $p['id'] ?? null, 'path' => $p['path'], 'placement' => $p['placement'] ?? null,
                'name' => $p['name'] ?? ($p['id'] ?? $p['path']), 'icon' => $p['icon'] ?? null,
                'group' => $p['group'] ?? null, 'subtype' => $p['subtype'] ?? null,
                'version' => $p['version'] ?? null, 'creator' => $p['creator'] ?? null,
                'enabled' => $isEnabled,
                'protected' => count($enabledShaderPaths) <= 1 && in_array($p['path'], $enabledShaderPaths, true),
                'description' => is_string($p['description'] ?? null) ? admin_utf8_head($p['description'], 2000) : null,
                'images' => plugin_local_images($p['path'], modules_dir() . '/' . $p['path'], $p),
                'source' => $sourcesRec[$p['path']]['source'] ?? null,
                'sourceName' => plugin_source_label($sourcesRec[$p['path']]['source'] ?? null, $sourceNames),
                'installedAt' => $sourcesRec[$p['path']]['at'] ?? null,
                'dataTypes' => is_array($p['dataTypes'] ?? null) ? array_slice(array_values(array_filter($p['dataTypes'], 'is_string')), 0, 8) : null,
                'contexts' => is_array($p['contexts'] ?? null) ? array_slice(array_values(array_filter($p['contexts'], 'is_string')), 0, 8) : null,
                'sandbox' => ($p['sandbox'] ?? null) === true,
                'platformCompat' => $p['platformCompat'] ?? null,
                'compat' => $compatOk, 'compatReason' => $compatReason,
                'trust' => ['tier' => $tr['tier'], 'hash' => $tr['hash'], 'mode' => $tr['mode'] ?? null,
                            'caps' => $tr['caps'] ?? null, 'reason' => $tr['reason'] ?? null,
                            'declaredCaps' => admin_plugin_declared_caps(modules_dir() . '/' . $p['path'])],
            ];
        }
        usort($out, fn($a, $b) => [$a['placement'], $a['group'] ?? '', $a['name'] ?? ''] <=> [$b['placement'], $b['group'] ?? '', $b['name'] ?? '']);
        admin_json_out(['plugins' => $out]);
    }

    case 'plugin_trust':
        admin_json_out(['approvals' => admin_load_trust(), 'devTrust' => admin_dev_trust()]);

    case 'approve_plugin': {
        // INV-4: re-auth with the current password; the server re-hashes on disk and
        // requires client==server agreement on the exact bytes.
        // Throttled like a login: a stolen session cookie must not buy unlimited guesses.
        if (!admin_reauth($body['password'] ?? null)) admin_json_out(['error' => 'bad_password'], 401);
        $path = lumen_str($body['path'] ?? null) ?? ''; $mode = lumen_str($body['mode'] ?? null) ?? '';
        if (!in_array($mode, ['trusted', 'sandboxed'], true)) admin_json_out(['error' => 'bad_mode'], 400);
        if (!preg_match('#^(tools|channels|shaders|studio)/[A-Za-z0-9_][A-Za-z0-9._-]*$#D', $path)) admin_json_out(['error' => 'bad_path'], 400);
        if (strpos($path, 'studio/') === 0 && $mode === 'sandboxed') admin_json_out(['error' => 'not_sandboxable'], 400);
        $modDir = modules_dir() . '/' . $path;
        if (!is_file($modDir . '/plugin.json')) admin_json_out(['error' => 'unknown_plugin'], 404);
        $serverHash = admin_plugin_hash(admin_plugin_file_hashes($modDir));
        if (lumen_str($body['sha256'] ?? null) !== $serverHash) admin_json_out(['error' => 'hash_mismatch', 'serverHash' => $serverHash], 409);
        $declared = admin_plugin_declared_caps($modDir);
        $caps = array_values(array_intersect(array_filter(is_array($body['caps'] ?? null) ? $body['caps'] : [], 'is_string'), SANDBOX_CAP_ALLOWLIST));
        $caps = array_values(array_unique(array_merge($caps, $declared)));
        $by = $_SESSION['admin_user'] ?? 'admin';
        $saved = lumen_with_lock(trust_file(), function () use ($path, $serverHash, $mode, $caps, $by) {
            $approvals = array_values(array_filter(admin_load_trust(), fn($a) => ($a['path'] ?? '') !== $path));
            $approvals[] = ['path' => $path, 'sha256' => $serverHash, 'mode' => $mode, 'caps' => $caps,
                            'at' => date('c'), 'by' => $by];
            return admin_save_trust($approvals);
        });
        if (!$saved) admin_json_out(['error' => 'trust_write_failed'], 500);
        admin_json_out(['ok' => true, 'hash' => $serverHash, 'mode' => $mode, 'caps' => $caps]);
    }

    case 'revoke_plugin': {
        $path = lumen_str($body['path'] ?? null) ?? '';
        $found = lumen_with_lock(trust_file(), function () use ($path) {
            $approvals = admin_load_trust();
            $remaining = array_values(array_filter($approvals, fn($a) => ($a['path'] ?? '') !== $path));
            if (count($remaining) === count($approvals)) return false;
            return admin_save_trust($remaining) ? true : null;
        });
        if ($found === null) admin_json_out(['error' => 'trust_write_failed'], 500);
        if (!$found) admin_json_out(['error' => 'not_approved'], 404);
        admin_json_out(['ok' => true]);
    }

    // ── Marketplace (curated signed plugin catalog) — twin of dev_server.py ──
    case 'marketplace_catalog':
        admin_json_out(mkt_list(lumen_str($_GET['source'] ?? null) ?: OFFICIAL_SOURCE_ID));

    case 'marketplace_image': {
        [$st, $data, $ct] = mkt_image($_GET['source'] ?? '', $_GET['id'] ?? '', $_GET['n'] ?? '');
        if ($data === null) admin_json_out(['error' => $ct], $st);
        http_response_code(200);
        header('Content-Type: ' . $ct);
        header('Content-Length: ' . strlen($data));
        header('X-Content-Type-Options: nosniff');
        header('Cache-Control: private, max-age=86400');
        echo $data;
        exit;
    }

    case 'marketplace_sources':
        admin_json_out(['sources' => mkt_sources_public()]);

    case 'marketplace_source_add': {
        if (!function_exists('mkt_source_add')) admin_json_out(['error' => 'stale_server_code', 'codeVersion' => null, 'filesVersion' => admin_max_version(changelog_dir())], 409);
        [$st, $pl] = mkt_source_add($body['url'] ?? null, $body['name'] ?? null, $body['pubkey'] ?? null, $body['password'] ?? null);
        admin_json_out($pl, $st);
    }

    case 'marketplace_source_remove': {
        [$st, $pl] = mkt_source_remove($body['id'] ?? null);
        admin_json_out($pl, $st);
    }

    case 'install_plugin': {
        if (!function_exists('mkt_stale_guard')) admin_json_out(['error' => 'stale_server_code', 'codeVersion' => null, 'filesVersion' => admin_max_version(changelog_dir())], 409);
        if ((lumen_str($body['source'] ?? null) ?? '') !== '' && $body['source'] !== OFFICIAL_SOURCE_ID) {
            // A third-party plugin is placed untrusted: the password is asked when its content is approved.
            [$st, $pl] = mkt_install_source($body['source'], lumen_str($body['id'] ?? null) ?? '', false);
            admin_json_out($pl, $st);
        }
        [$st, $pl] = mkt_install(lumen_str($body['id'] ?? null) ?? '', lumen_str($body['password'] ?? null) ?? '');
        admin_json_out($pl, $st);
    }

    case 'update_plugin': {
        if (!function_exists('mkt_stale_guard')) admin_json_out(['error' => 'stale_server_code', 'codeVersion' => null, 'filesVersion' => admin_max_version(changelog_dir())], 409);
        if ((lumen_str($body['source'] ?? null) ?? '') !== '' && $body['source'] !== OFFICIAL_SOURCE_ID) {
            [$st, $pl] = mkt_install_source($body['source'], lumen_str($body['id'] ?? null) ?? '', true);
            admin_json_out($pl, $st);
        }
        [$st, $pl] = mkt_install(lumen_str($body['id'] ?? null) ?? '', lumen_str($body['password'] ?? null) ?? '', true);
        admin_json_out($pl, $st);
    }

    case 'uninstall_plugin': {
        [$st, $pl] = mkt_uninstall(lumen_str($body['path'] ?? null) ?? '');
        admin_json_out($pl, $st);
    }

    // A custom plugin as a raw zip body (twin of dev_server.py upload_plugin). PHP drops a
    // body over post_max_size without a word, so an empty body with a length announced is
    // answered for what it is instead of as a broken package.
    case 'upload_plugin': {
        if (!function_exists('mkt_upload_plugin')) admin_json_out(['error' => 'stale_server_code', 'codeVersion' => null, 'filesVersion' => admin_max_version(changelog_dir())], 409);
        if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') admin_json_out(['error' => 'Method not allowed'], 405);
        require_once __DIR__ . '/_upload_lib.php';   // lumen_up_ini_bytes
        $announced = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);
        $post = lumen_up_ini_bytes((string)ini_get('post_max_size'));
        if ($announced > MARKETPLACE_MAX_ZIP || ($post > 0 && $announced > $post)) {
            admin_json_out(['error' => 'too_large', 'limit' => ($post > 0 ? min(MARKETPLACE_MAX_ZIP, $post) : MARKETPLACE_MAX_ZIP)], 413);
        }
        $raw = file_get_contents('php://input');
        if (!is_string($raw) || $raw === '') admin_json_out(['error' => 'empty_body'], 400);
        [$st, $pl] = mkt_upload_plugin($raw, ($_GET['replace'] ?? '') === '1');
        admin_json_out($pl, $st);
    }

    case 'plugin_changelog': {
        [$st, $pl] = admin_plugin_changelog(lumen_str($_GET['path'] ?? null) ?? '');
        admin_json_out($pl, $st);
    }

    case 'set_plugin': {
        $path = lumen_str($body['id'] ?? null) ?? '';
        $enabled = (bool)($body['enabled'] ?? true);
        $known = array_map(fn($p) => $p['path'], admin_list_plugins());
        if (!in_array($path, $known, true)) admin_json_out(['error' => 'unknown_plugin'], 404);
        $err = lumen_with_lock(disabled_file(), function () use ($path, $enabled) {
            $disabled = admin_load_disabled();
            if (!$enabled) {
                if (strncmp($path, 'shaders/', 8) === 0) {
                    $enabledShaders = array_values(array_filter(admin_list_plugins(),
                        fn($p) => ($p['placement'] ?? '') === 'shaders' && !in_array($p['path'], $disabled, true)));
                    if (count($enabledShaders) <= 1 && in_array($path, array_map(fn($p) => $p['path'], $enabledShaders), true)) {
                        return 'last_shader';
                    }
                }
                if (!in_array($path, $disabled, true)) $disabled[] = $path;
            } else {
                $disabled = array_values(array_filter($disabled, fn($x) => $x !== $path));
            }
            admin_save_disabled($disabled);
            return null;
        });
        if ($err !== null) admin_json_out(['error' => $err], 409);
        admin_json_out(['ok' => true, 'enabled' => $enabled]);
    }

    case 'version':
        // No dev-server version: it versions the serving tool, not the platform, and
        // has no meaning on this host at all (twin of dev_server.py:_version_info).
        // codeVersion/filesVersion: the release the executing code was built as versus
        // the one the files on disk are. A difference (stale opcache, update files
        // parked as *.lumen-new) is reported with what was found and what was tried.
        // A new entry point beside an older library (the library parked as *.lumen-new,
        // or its bytecode evicted separately) lacks the function: that mix is itself the
        // proof the code is older than the files, reported instead of a 500.
        $code = function_exists('admin_code_status') ? admin_code_status() : [
            'codeVersion' => null, 'filesVersion' => admin_max_version(changelog_dir()), 'stale' => true,
            'diagnosis' => ['backend' => 'php', 'direction' => 'code_older', 'libraryOutdated' => true,
                            'parked' => function_exists('admin_parked_update_files') ? admin_parked_update_files() : [],
                            'opcache' => null, 'recovery' => null],
        ];
        // The probe is self-contained (it calls nothing of the library), so it still
        // answers when the library that executes is the old one that lacks the
        // stamp function: that is exactly the case it exists for.
        if (!empty($code['stale']) && is_file(__DIR__ . '/_code_probe.php')) {
            if (!is_array($code['diagnosis'] ?? null)) $code['diagnosis'] = ['backend' => 'php'];
            try {
                require_once __DIR__ . '/_code_probe.php';
                $code['diagnosis']['probe'] = function_exists('lumen_probe_diagnose')
                    ? lumen_probe_diagnose(dirname(__DIR__), $code['filesVersion'] ?? null, $code['codeVersion'] ?? null, true)
                    : null;
            } catch (\Throwable $e) {
                // A host that disables a file function must not lose the whole version answer.
                error_log('stale-code probe failed: ' . $e->getMessage());
                $code['diagnosis']['probe'] = null;
            }
        }
        admin_json_out([
            'reinstallSupported' => defined('LUMEN_UPDATE_REINSTALL') && LUMEN_UPDATE_REINSTALL === true,
            'web' => admin_max_version(changelog_dir()),
            'preprocess' => admin_preprocess_version(),
            'repo' => GITHUB_REPO,
            'codeVersion' => $code['codeVersion'],
            'filesVersion' => $code['filesVersion'],
            'codeStale' => $code['stale'],
            'codeDiagnosis' => $code['diagnosis'],
        ]);

    case 'stale_fix': {
        // Applies every correction the server can make by itself to code older than its
        // files, then says what it did and what is left (lumen_probe_fix). Works beside
        // an older library: the stale verdict falls back to "older" when the library has
        // no stamp function, and every library call the fix makes is guarded.
        $code = function_exists('admin_code_status') ? admin_code_status(null, false) : [
            'codeVersion' => null, 'filesVersion' => admin_max_version(changelog_dir()), 'stale' => true,
        ];
        $out = [
            'stale' => !empty($code['stale']), 'codeStale' => !empty($code['stale']),
            'codeVersion' => $code['codeVersion'] ?? null, 'filesVersion' => $code['filesVersion'] ?? null,
            'reinstallSupported' => defined('LUMEN_UPDATE_REINSTALL') && LUMEN_UPDATE_REINSTALL === true,
            'actions' => [], 'next' => 'none', 'waitSeconds' => 0, 'reasons' => [],
        ];
        if ($out['stale']) {
            $out['next'] = 'manual';
            $out['reasons'] = ['probe_unavailable'];
            if (is_file(__DIR__ . '/_code_probe.php')) {
                try {
                    require_once __DIR__ . '/_code_probe.php';
                    if (function_exists('lumen_probe_fix')) {
                        $out = array_merge($out, lumen_probe_fix(dirname(__DIR__), $out['filesVersion'], $out['codeVersion']));
                    }
                } catch (\Throwable $e) {
                    error_log('stale-code fix failed: ' . $e->getMessage());
                    $out['reasons'] = ['fix_failed'];
                }
            }
        }
        admin_json_out($out);
    }

    case 'docs_list':
        admin_json_out(admin_docs_list(($_GET['refresh'] ?? '') === '1'));

    case 'docs_download':
        // Emits the document itself and exits — must NOT fall through to admin_json_out.
        admin_doc_send(lumen_str($_GET['file'] ?? null) ?? '', ($_GET['inline'] ?? '') === '1');

    case 'pipeline_info':
        admin_json_out(admin_pipeline_info());

    case 'pipeline_download':
        // Emits the zip itself and exits — it must NOT fall through to admin_json_out.
        admin_pipeline_send(lumen_str($_GET['edition'] ?? null) ?? 'leger');

    case 'update_check': {
        $current = admin_max_version(changelog_dir()) ?? '0.0.0';
        // Via mkt_fetch_bytes: cURL-first (works with allow_url_fopen OFF) and it
        // repairs a php.ini CA path that points at a missing bundle — otherwise the
        // check reports "unreachable" on a host that is perfectly online.
        $raw = mkt_fetch_bytes('https://api.github.com/repos/' . GITHUB_REPO . '/releases/latest', 512 * 1024);
        if ($raw === null) {
            // Carry WHY: an unauthenticated GitHub API allows 60 requests/hour per IP
            // (a whole campus behind one NAT burns that fast), and a broken CA store
            // looks identical from here — "unreachable" alone sends the operator
            // hunting a firewall that is innocent.
            admin_json_out(['current' => $current, 'latest' => null, 'available' => false] + mkt_error_payload());
        }
        $rel = json_decode($raw, true);
        if (!is_array($rel) || !isset($rel['tag_name'])) admin_json_out(['current' => $current, 'latest' => null, 'available' => false, 'noReleases' => true]);
        $latest = ltrim((string)$rel['tag_name'], 'v');
        $available = admin_version_tuple($latest) > admin_version_tuple($current);
        // One entry per version the update brings, oldest first. The release body is
        // only the newest changelog, so a host several releases behind reads the
        // others from the notes asset; a release older than that asset gets its body.
        $changelogs = []; $source = null;
        if ($available) {
            $bundle = admin_release_notes_bundle($rel);
            if ($bundle) { $changelogs = admin_select_changelogs($bundle, $current, $latest); $source = 'asset'; }
            $body = $rel['body'] ?? null;
            if (!$changelogs && is_string($body) && trim($body) !== '') {
                $changelogs = [['version' => $latest, 'markdown' => $body]]; $source = 'body';
            }
        }
        admin_json_out([
            'current' => $current, 'latest' => $latest,
            'available' => $available,
            'notes' => $rel['body'] ?? null, 'publishedAt' => $rel['published_at'] ?? null,
            'changelogs' => $changelogs, 'changelogsSource' => $source,
            'zipUrl' => $rel['zipball_url'] ?? null, 'htmlUrl' => $rel['html_url'] ?? null,
        ] + admin_update_check_assets($rel, $latest));
    }

    case 'changelog_history':
        admin_json_out(['current' => admin_max_version(changelog_dir()), 'versions' => admin_local_changelogs()]);

    case 'update_preflight': {
        // Compat report against the target version (mirrors dev_server.py). PHP
        // can't self-apply, but the admin UI still shows which plugins a manual
        // upgrade would render incompatible.
        $target = lumen_str($_GET['target'] ?? null);
        $current = admin_max_version(changelog_dir());
        $disabled = admin_load_disabled();
        $ok = []; $willQuarantine = []; $blocking = []; $shadersSurviving = 0; $shadersNow = 0;
        foreach (admin_list_plugins() as $p) {
            if (($p['placement'] ?? '') === 'shaders' && !in_array($p['path'], $disabled, true)
                && admin_compat_satisfies($current, $p['platformCompat'] ?? null)[0]) $shadersNow++;
            [$okT] = admin_compat_satisfies($target, $p['platformCompat'] ?? null);
            $entry = ['path' => $p['path'], 'name' => $p['name'] ?? ($p['id'] ?? null), 'platformCompat' => $p['platformCompat'] ?? null];
            if ($okT) {
                $ok[] = $entry;
                if (($p['placement'] ?? '') === 'shaders' && !in_array($p['path'], $disabled, true)) $shadersSurviving++;
            } else {
                [$okNow] = admin_compat_satisfies($current, $p['platformCompat'] ?? null);
                $entry['okNow'] = $okNow;
                $willQuarantine[] = $entry;
            }
        }
        if ($target && $shadersNow > 0 && $shadersSurviving === 0) {
            $blocking[] = ['reason' => 'no_render_mode', 'detail' => 'Aucun mode de rendu (shader) ne resterait compatible.'];
        }
        admin_json_out(['target' => $target, 'current' => $current, 'ok' => $ok, 'willQuarantine' => $willQuarantine, 'blocking' => $blocking]);
    }

    case 'update_status':
        admin_json_out(['phase' => 'idle', 'pct' => 0, 'message' => '', 'running' => false]);

    case 'update_apply': {
        // PHP is per-request (no process to restart): download → verify → staged
        // extract → protected copy-over, synchronously. The response carries the
        // outcome directly (`applied`) — no status pipeline to poll, unlike the
        // Python server's Blue-Green swap.
        // `reinstall` only reaches a library that declares it supports the argument.
        $canReinstall = defined('LUMEN_UPDATE_REINSTALL') && LUMEN_UPDATE_REINSTALL === true;
        // A library that cannot reinstall must refuse, not fall back to a normal update:
        // that would install a newer release than the one the caller pinned.
        if (!empty($body['reinstall']) && !$canReinstall) admin_json_out(['error' => 'reinstall_unsupported'], 409);
        [$code, $payload] = $canReinstall
            ? admin_update_apply_php(!empty($body['reinstall']), $body['version'] ?? '')
            : admin_update_apply_php();
        admin_json_out($payload, $code);
    }

    case 'permissions_status':
        admin_json_out(admin_permissions_report());

    case 'repair_permissions': {
        // Re-applies the resolved modes across the install. Needed on hosts where PHP
        // runs as another user than the FTP/SFTP account: without it, anything the
        // platform created before this logic existed stays unwritable for the owner.
        admin_json_out(admin_apply_tree_modes());
    }

    default:
        admin_json_out(['error' => 'Unknown action'], 400);
}
