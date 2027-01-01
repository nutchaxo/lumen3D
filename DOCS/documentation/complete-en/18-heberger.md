# 18. Hosting, updating and releasing a version

::: chapter-intro
- Lumen3D can be served by **three kinds of server** (Python, PHP, or plain files). This chapter says what each can do, how it answers the browser and why the pages stay fast.
- An **update** is a **signed** package: the platform refuses anything it cannot prove authentic, then switches over while keeping a way back (on Python).
- Updates come from the **official** repository, or from a **fork** if you choose one (§18.21). Data conversions can go on with no page open (§18.19).
- Every release is **fully tested** (707 test files), signed, then published in one go. The platform works **without Internet**.
:::

This chapter is for the person who **installs and maintains** the site: the administrator, or the IT person who helps them. Chapters 9 to 12 explain what the visitor sees; this one explains **the machine behind it**.

Nothing here requires writing code. But understanding these mechanisms lets you **diagnose** a slow site, a refused update or a temperamental host.

::: note
The version numbers quoted are those of this document: web platform **1.101.3**, pipeline **0.23.3**, data format **6**. The administration panel in brief is in chapter 14; security in general is in chapter 19.
:::

## 18.1 Three ways to serve Lumen3D

The browser always speaks the same language (HTTP). What changes is **the program that answers** on the other side. There are three families.

![What each way of serving can do: from the most complete to the simplest.](img-en/ch18/trois-serveurs.svg){width=76%}

::: analogy
**A library desk.** The full desk (Python or PHP) checks your card, finds the book and keeps the loan register. A simple self-service shelf (static host) lets you take a book, but keeps no register and checks nobody.
:::

- **`dev_server.py`**: the Python server. It does **everything** (pages, catalogue, administration, import, update). It is the recommended server.
- **`fast_server.py`**: the same server, **read-only**. It answers a visitor exactly like `dev_server.py`, but **every administration route is refused** (404). It is used to measure performance.
- **PHP** (folder `api/`, `router.php`, `_serve.php`, `.htaccess`): for university hosts that offer PHP but not Python. Same functions, same files, same password.
- **"Files only" host**: fine for viewing, but with no administration, no generated catalogue and none of the nonce protection of chapter 19.

### Which one to choose?

![The decision tree for a hosting choice.](img-en/ch18/hebergement.svg){width=100%}

::: example
**A laboratory with a dedicated computer.** It runs `python dev_server.py --dev-trust-local`: a single command, nothing to install, updates with rollback. **A university that offers only PHP**: it drops in `install.php` (§18.14); Apache reads the supplied `.htaccess` file, which routes the pages to `_serve.php`.
:::

::: tech
**`dev_server.py` options**: `--host` (default `localhost`), `--port` (default `8080`), `--set-password` (change the administrator password from the command line), `--check` (validate an installation without opening a port, §18.10), `--root` (the installation to check), `--dev-trust-local` (trust local plugins; **reserved for the development machine**), `--trusted-proxy` (§18.6), `--migrate-types`, `--verbose` (log every request). By default no request is written to the console: a synchronous write per request would slow the answers.

**Minimum versions**: Python 3.10 (the README says so); PHP **7.4** to **8.3**, with the `zip`, `mbstring`, `sodium` and `gd` extensions. Continuous integration runs the full test suite on PHP 8.1 and checks the syntax of every PHP file (`api/*.php`, `install.php`, `router.php`, `_serve.php`) on PHP 7.4 and 8.3, the two ends of that range.

**`start.bat`** (Windows, shipped in the release) looks for `py`, then `python`, opens `http://localhost:8080` and runs `dev_server.py` (without `--dev-trust-local`). If neither command exists, it says that Python 3 was not found and where to install it. Releases before 1.79 started a bare file server instead, which served the whole folder, password file included: replace an old `start.bat`.
:::

## 18.2 The path of a request

A visitor asks for an address. The Python server sorts the request into **one of the six categories** below, in this order. As soon as one fits, it stops.

![The six destinations of a GET request on the Python server.](img-en/ch18/chemin-requete.svg){width=86%}

- The **catalogue** and the **probes** are fabricated answers, never files.
- **Forbidden** paths get a 404, **even if the file exists**: the server does not confirm it is there.
- `.html` pages go through a separate treatment: a fresh secret code (the "nonce") is inserted into every page at every load (chapter 19).
- Everything else is a **static file**: bricks, scripts, images.

### The catalogue is not a file

The address `DATA_WEB/catalog.json` **does not exist on disk**. The server fabricates it on demand by reading the `metadata.json` cards of each folder of `DATA_WEB/3d`, `2d` and `live`.

- Datasets that are **configured or have a thumbnail**, and are **not hidden**, are listed.
- Sorted by descending date; a dataset with no date goes **last**.
- The result is cached, with a fingerprint (ETag); the list is recomputed only if a card has changed (the disk is consulted at most once every 2 seconds).

::: example
**Adding a dataset by hand.** You copy a finished folder into `DATA_WEB/3d/`: on the next visit it appears in the Explorer. Nothing to regenerate. On a PHP host, `api/catalog.php` does the same job, called by a rewrite rule in `.htaccess`.
:::

::: tech
**On Apache, rewriting is essential**: without the `mod_rewrite` module, the catalogue address answers 404 and HTML pages come out without nonce protection. The supplied `.htaccess` file wraps each directive in `<IfModule …>`, because a directive from a module that is not loaded would bring **the whole site** down with a 500 error. It never uses `Options` (which requires a right many shared hosts do not grant): folder listings are refused by a rewrite rule.
:::

### The health probe

The address `/api/health` answers one minimal line of JSON: `{ok, web, server, trustEpoch}` (and `lastUpdate` just after an update). It is **public** and says only what is already public (the version on GitHub).

It serves two purposes: the update supervisor (§18.11) queries it to know whether the new version is alive, and you can hand it to a monitoring tool. **PHP hosts do not have this probe.**

### A page that does not exist

A visitor who types a wrong address, or follows an old link, lands on a **404 page in the site's style**: its menu, theme and brand, two buttons to get back on track.

![The 404 page of a missing address (here `/nope.html`).](img-en/ch18/page-404.png){.shot width=80%}

::: legend
| n | what it is |
|---|---|
| 1 | the big "404" (the title [Page not found]{.ui} is right under it) |
| 2 | the sentence [The page you are looking for does not exist or has been moved.]{.ui} |
| 3 | [Back to home]{.ui} and [Data Explorer]{.ui} |
:::

- The answer keeps the status **404** and asks search engines not to index it (`noindex`).
- It is given **only for a page**. An `api/` address, a data file of `DATA_WEB/`, a missing script or image, or a program that does not ask for HTML keeps a short 404 answer (`{"error": "Not found"}` on Python, a plain `Not found` on PHP).
- All three servers do it: Python, `php -S` (`router.php`) and Apache (`.htaccess` → `_serve.php`).
- A browser that asks for `/favicon.ico` gets **204** ("nothing here", kept one day) instead of an error: the pages declare their own icon, `assets/favicon.svg`. A `favicon.ico` file that you drop at the root is served as it is.

::: tech
**Answers when something goes wrong.** Every answer under `/api/` carries `Cache-Control: no-store` on both servers: no proxy may keep an administration answer. A request body that is not what the route expects (not a JSON object, a field of the wrong type) is refused with **400** and nothing is written. An unexpected error answers **500** `{"error":"internal_error"}`: on PHP, every entry point first loads `api/_bootstrap.php`, which turns the display of PHP errors off (they go to the log) so that a warning can never corrupt a JSON answer; on Python, every GET route does the same instead of dropping the connection.

**Address rules are case-insensitive** on every server: `VIEWER.HTML` cannot slip past the page server that adds the nonce. On PHP, `.htm`, `.xhtml` and `.shtml` pages also go through `_serve.php`.
:::

## 18.3 HTTP caching: never re-download for nothing

A dataset weighs gigabytes; the platform, about thirty scripts. Without a cache, every visit would start from zero. The server therefore tells the browser **how long to keep** each file.

::: analogy
**The fridge and the label.** A yoghurt carries a date: until that date, no need to ask the shop again. A morning newspaper, though, must be **rechecked**: "is this still today's?". The HTTP cache is that system of labels.
:::

![The decision table: one rule per file type, depending on whether a ?v= is present.](img-en/ch18/cache.svg){width=88%}

### Three rules to remember

::: steps
1. **A "versioned" address never changes content.** If it carries `?v=…`, the browser keeps it without asking again: **1 year** for a brick pack, **7 days** for a script, a style or **any file of a plugin** (its JSON files included).
2. **Everything else is "no-cache + ETag".** The browser keeps the file but **asks again** with the fingerprint it holds; the server answers "304, unchanged" **without resending the bytes**.
3. **An HTML page is never kept** (`no-store`): its secret code changes at every load.
:::

### Where does `?v=` come from?

- **Brick packs**: the loader (chapter 10) adds `?v=` followed by a fingerprint of the manifest's **list of packs**. Reprocessing a dataset under the same name changes the packs, hence **the addresses**: old voxels can never be re-read by mistake.
- **Scripts and styles**: when a release is built, the build tool adds `?v=<version number>` to every local link, and gathers a page's scripts into **a single file** (`js/bundle/<page>.js?v=<fingerprint>`).
- **Plugin files** (`index.js`, its helpers, `plugin.json`, `lang/*.json`): the page asks for each one as `<file>?v=<the first 16 hexadecimal characters of the plugin's fingerprint>`. A plugin that changes gets a new fingerprint, hence **new addresses**: nothing is ever revalidated. The fingerprint is the one the trust check computes anyway (chapter 15).
- **The theme** (`config/theme.css`): its `?v=` is the file's last modification date, so that a colour change appears **immediately** despite the cache.

::: why
**Why such care for a script?** Some hosts limit the number of requests per address: thirty scripts re-requested on every page can trigger a 429 error ("too many requests") and stop the viewer from starting. Versioned addresses avoid those re-requests.

**The plugins taught the same lesson again.** In 1.87.0, opening the viewer on a 3D dataset fired **247 requests** in a burst, because each plugin file was re-checked at every load. A host that bans an address on such a spike cut off the operator. Since 1.87.1:

- plugin files carry their fingerprint (`?v=`) and are kept 7 days;
- at most **6** plugin files are requested at the same time, across all plugins;
- the Studio's plugins (today the Advanced Studio, about 60 files) are loaded only **the first time the Studio opens**.

Measured: a first visit makes **191** requests, 114 of them plugin files; a second visit about **70**, with **no** plugin request reaching the network.
:::

### What a browser sees, from one visit to the next

![First visit, then later visits: what is asked again.](img-en/ch18/chargement.svg){width=100%}

Here are answers **actually measured** on the Python server of version 1.96.1 (a format-6 test dataset; the rules are the same today):

| Request | `Cache-Control` | Remark |
|---|---|---|
| `viewer.html` | `no-store` | page + fresh nonce; gzip: 8,901 bytes (42,308 uncompressed) |
| `js/core/utils.js` | `no-cache` | ETag `…-gz` (compressed version) |
| `js/core/utils.js?v=1.96.1` | `public, max-age=604800, immutable` | 7 days |
| `…/graphs/plugin.json?v=<16 hex>` | `public, max-age=604800, immutable` | a plugin file: 7 days, JSON included |
| `…/bricks/manifest.json` | `no-cache` | gzip: 2,200 bytes |
| `…/l3/ll/c0/p00000.bin` | `no-cache` | 895,878 bytes |
| `…/p00000.bin?v=abc` | `public, max-age=31536000, immutable` | 1 year |
| `/api/health` | `no-store, no-cache, must-revalidate` | 66 bytes |
| `/favicon.ico` (no such file) | `public, max-age=86400` | 204, no content |

::: warning
**Without `?v=`, a pack is revalidated, not kept for a year.** A long lifetime on an address that nothing changes would have served the **old voxels** after a reprocessing: a silent scientific error. That is why the "1 year" rule demands proof (`?v=`) that the address is new.
:::

::: tech
**Both backends apply the same table**, in `dev_server.py` (`_static_cache_policy`) and in the root `.htaccess` (environment variables set by `mod_rewrite` when the request contains `v=`; `LUMEN_VERSIONED` for any file under `js/modules/`). A test compares the two (`tests/test_backend2_twins_parity.php`).

**Without WebCrypto** (a page opened over plain HTTP on a local network address, which browsers treat as insecure), the page cannot compute plugin fingerprints: plugin files are then asked for without `?v=` and revalidated.

**One difference to know for images and fonts**: the Python server answers them `no-cache` + ETag; Apache, through the `.htaccess`, gives them 7 days. The Python ETag is made of the modification date and the size (`"18dc4a43bc302352-4a17-gz"`: the `-gz` suffix marks the compressed version).
:::

## 18.4 Compression and byte ranges

### gzip: lighter text files

A brick manifest can weigh tens of MB of JSON: compressed, it weighs seven times less. The server therefore compresses **text** files on the fly: `.json`, `.js`, `.mjs`, `.css`, `.svg`, `.txt`, `.csv`, `.md`. Since 1.82 it also compresses the **HTML pages** (and the 404 page): `viewer.html` goes from 42 KB to under 9 KB.

- Threshold: at least **1 KiB** (and at most 256 MiB); level 6.
- The result is **cached** (96 MiB budget) and redone only if the file changes. A page is compressed at every load, because its nonce changes every time.
- No compression when the browser asks for a byte **range**, nor for `download/` files (which always go out as attachments).
- **Brick packs are never compressed**: they are already WebP images.

On Apache, compression is handled by the `mod_deflate` module (JSON, HTML, CSS, JS, SVG), still not for packs.

### Byte ranges: asking for just a piece

To display a **cut** of the volume, the viewer does not need a whole 16 MiB pack: it asks for just a few stretches (chapter 10). The browser then writes a `Range: bytes=…` header.

![One range, several ranges, an absurd range: the server's answers.](img-en/ch18/ranges.svg){width=100%}

::: analogy
**Photocopying a few pages of a book.** Rather than carrying off the whole volume, you ask for "pages 1 to 3 and 200 to 210". The server answers with exactly those pages, each labelled with its position in the book.
:::

The Python server handles the **three cases** of the HTTP standard (RFC 9110):

- **One range**: a `206` answer with `Content-Range: bytes 0-99/1383748`. A "last N bytes" range (`bytes=-N`) is understood.
- **Several ranges** (`bytes=0-99, 500-599`): a single `206` answer of type `multipart/byteranges`, **one round trip** instead of two. Ranges that touch are merged; beyond **64 distinct ranges** (or if the header is malformed), the server returns the **whole file** (`200`), which the standard allows.
- **A range outside the file**: `416` with `Content-Range: bytes */<size>`.

::: example
**Checked on the demonstration dataset.** On a pack of 1,383,748 bytes: `bytes=0-99` answers `206` with 100 bytes; `bytes=0-99, 500-599` answers `206 multipart/byteranges` with 473 bytes in total (two times 100 bytes, plus the part headers); `bytes=99999999-` answers `416`.
:::

::: tech
`If-Range` is honoured (a range is served only if the ETag or the date still match). Range requests do **not** count as a download in the statistics. On the Apache side, the HTTP server handles ranges itself, with its own limits (`MaxRanges`). The brick loader, for its part, has a per-host **fallback** for when multiple ranges are not understood (chapter 10).
:::

## 18.5 Closed folders and guard files

A website serves files; but not all of them should go out. Passwords, signing seeds and unvalidated imports **must never** be downloadable.

![Which folders are served, which are always refused.](img-en/ch18/dossiers.svg){width=100%}

::: analogy
**The doors of a public building.** The lobby is open to everyone; the offices are locked; the archive room has **several different locks**, so that forgetting one does not let anyone in.
:::

### Four locks for `uploads/`

The imported bytes (chapter 14) are not yet validated. Four **independent** barriers protect them: the Python server's list of forbidden roots, the root `.htaccess`, the `router.php` router, and a "deny all" `.htaccess` written inside the folder itself. The preview of a dataset being imported goes through an API address that requires the administrator session.

### The "lumen-guard v2" guard files

Two served folders (`DATA_WEB/` and `js/`) receive an `.htaccess` that **forbids script execution**: even if someone drops a malicious `.php` there, it will not run. `uploads/` and the media library have their own guard.

Each guard carries the mark `lumen-guard v2`. The server **rewrites** a guard only if that mark is missing: the two servers (Python and PHP) therefore never fight over the same file for a stray space.

::: why
**Why does `DATA_WEB/` need a guard?** Because this folder is at once **served** to the public and **open for writing** by the operator (by FTP or by the import). A booby-trapped file there would be the ideal way in. The guard is rewritten at run time: an update never delivers it (`DATA_WEB` escapes updates, §18.13).
:::

::: tech
**PHP router details.** `router.php` (for `php -S`) refuses every `api/*.json` and `api/_*.php`, the folders `secrets/ logs/ backups/ uploads/ .git`, any name starting with a dot (except `.well-known`) and `*.lumen-old|new|backup`. It computes the path **without** `parse_url()`: an address starting with two slashes (`//api/admin_credential.json`) makes `parse_url()` read "api" as a host name, and the password file used to come out with a `200`. The path is therefore split by hand, decoded, normalised, then compared with the rules. Files parked by an update (`*.lumen-old`) would be served as text and would publish the old code: hence their prohibition.

**File permissions.** Files created by the server inherit the **rights of the root folder**: `0770/0660` on a shared host where the web server and your FTP account share a group, `0755/0644` elsewhere. If the server runs under a different user from the owner, group write rights are added so that the owner keeps control (FTP, deletion). Override: `LUMEN_DIR_MODE` and `LUMEN_FILE_MODE` (octal values). The secrets and the **private stores** of `api/` (`.sessions`, `.bruteforce`, `.locks`, `.telemetry`) are created **0700/0600** and kept so by the *Security* tab's permission repair, which now names the first paths it could not fix.

**Page histories.** `api/page-versions/` holds the saved versions of every page (chapter 16). Like everything in `api/`, it is **never served**; an update never touches it (§18.13).
:::

## 18.6 Behind a proxy, rate limits and the session lock

### The reverse proxy and the visitor's address

Many institutes put a **reverse proxy** (Nginx, Apache…) in front of the server: it handles HTTPS and forwards requests. The problem: Lumen3D now sees only **the proxy's address**.

![Without a declaration, all visitors share the proxy's address and a single login counter.](img-en/ch18/proxy.svg){width=100%}

- **Declare the proxy**: `--trusted-proxy 10.0.0.2` (repeatable option, addresses or networks), the variable `LUMEN_TRUSTED_PROXIES="ip,network"`, or the file `api/trusted-proxies.json` (`{"proxies":[…]}`), which **both servers** read.
- **Why read the list from the right?** Each proxy **appends** the address it sees. Everything on the left may have been written by the visitor: it is not trusted. A hop written `address:port` loses its port, so the login counter is keyed on the right address.
- **Secure cookie**: the session gets the `Secure` attribute if a declared proxy announces HTTPS (`X-Forwarded-Proto`), or if `LUMEN_COOKIE_SECURE=1` forces it. On PHP the variable can come from the environment **or** from Apache: `SetEnv LUMEN_COOKIE_SECURE 1` in the `.htaccess` or the virtual host.

### Rate limits

| Where | Limit | What for |
|---|---|---|
| Admin login | 10 failures / 15 min / address, global ceiling of 200 | counter mass guessing |
| Public counters (`telemetry`) | token bucket: 60 in reserve then 1/s per address; 600 then 20/s for everyone; GET refused | prevent inflating the statistics |
| Download counter | its own buckets, same figures; the file itself is always served | a loop of downloads cannot inflate the figures |
| Import, data updates | the browser's governor (chapter 17) | avoid getting the operator's address banned |
| Plugin files (viewer, 2D page, Compare) | at most 6 requested at the same time | no burst when the page opens |
| Advanced Studio, original TIFF | at most 6 requests per second per host (one shared bucket); it matters on a host that refuses multi-range answers, where each page becomes a request | a TIFF of small pages read without a burst |
| Slice images of an old dataset without bricks (`slices/` folders) | bursts of 8, then 20 per second | same reason |
| Background conversion address (§18.19) | one run at a time; a second call leaves at once | a public address cannot be used to overload the site |
| GitHub (admin) | answer cached for 5 minutes | 60 requests/hour per address without an account |

::: why
**Why so many brakes on the browser's side?** A shared host's firewall may ban an address that sends too many requests in one second. It has happened to the operator of a real Lumen3D site, once with data updates (1.59.1) and once when opening the viewer (1.87.0). The brakes keep every page below that threshold.
:::

::: tech
**Size of a request body**: the servers refuse, before reading it, a body over 4 MiB for `api/site.php` (pages, identity), 16 MiB for `api/media.php` (images) and 8 MiB for `api/page-versions.php`: the answer is 413, on Python as on PHP.
:::

### The PHP session lock

On PHP, **a session is a file that is locked** as long as a request is using it. Two requests from the same administrator **queue up**. Now the *Updates* tab fires three checks towards GitHub: the *Datasets* tab used to wait behind them.

![Before: requests queue up. Now: the session is read then released.](img-en/ch18/verrou-session.svg){width=84%}

::: remember
**Rule of the code**: every entry point that only **reads** the session releases it at once (`session_write_close()`). Only the login keeps it, because it writes it. A new PHP entry point must follow the same rule.
:::

## 18.7 Running a server day to day

| Need | Where to look |
|---|---|
| Is the site answering? | `/api/health` (Python) |
| Server logs | `logs/` folder (the server restarted by an update writes `dev-server-<timestamp>.log`) |
| An update failed | `logs/update-pivot-*.log`, `backups/pivot-journal.json`, `backups/last-update.json` |
| Backups before an update | `backups/backup-<version>-<date>.zip` (the 3 most recent) |
| Change the password | the *Security* tab, or `python dev_server.py --set-password` |
| Validate an installation | `python dev_server.py --check` |

- **Sessions on Python**: `--set-password`, or a password file rewritten or deleted by hand, **signs every session out** (each session remembers a fingerprint of the password file it was opened under). A password file that exists but cannot be read refuses the request without signing anyone out.
- **Options survive an update**: a server restarted by the updater, or by a rollback, repeats its own options (`--host`, `--port`, `--trusted-proxy`, `--dev-trust-local`, `--verbose`).

::: tip
**Before tinkering, run `--check`.** This command checks, without opening a port, that the essential files are there, that `dev_server.py` compiles, that the language files are readable and that the version is consistent. Exit code 0 = all is well; 1 = a problem (a JSON report says which).
:::

## 18.8 Updating the platform: the principle

An update is started from [System › Updates]{.ui}. The administrator sees the state, clicks, and the platform does the rest.

![The Updates tab of the administration panel (up to date).](img-en/ch18/maj-onglet.png){.shot width=100%}

::: legend
| n | what it is |
|---|---|
| 1 | [Check]{.ui}: asks GitHub for the state again |
| 2 | the installed versions: web platform and preprocessing pipeline |
| 3 | [Update source]{.ui}: the official repository, or a fork (§18.21) |
| 4 | [You are up to date.]{.ui}, or the available update |
| 5 | the plugin state ([All installed plugins are up to date.]{.ui}) |
| 6 | the processing pack ([The processing pack is up to date.]{.ui}) |
:::

### Four numbers, four roles

![The version numbers you will come across.](img-en/ch18/versions.svg){width=100%}

- The **platform** has **no** version constant: it is the **name of the most recent changelog file** (`changelog_1.101.3.md`). Releasing = creating that file. The release build also **stamps** that number into the server code (`dev_server.py`, `api/_admin_lib.php`), which lets the server notice that it runs older code than its files (§18.12).
- The **Python server** has its own version (`0.16.0`), which **deliberately drifts**: it tracks the server tool, not the platform.
- The **pipeline** (0.23.3) is another piece of software, installed on the processing computer.

### How the platform learns that a version exists

1. It queries GitHub: `releases/latest` of the repository named in the [Update source]{.ui} card: the official one (hard-coded) unless you switched to a fork (§18.21). The answer is **kept for 5 minutes**.
2. It compares with its own version. If the most recent is strictly greater, an update is **available**.
3. It looks for **exactly** the elements it needs in the GitHub release.

::: tldr
Elements of a release: `lumen3d-web-<version>.zip` (the platform), `SHA256SUMS` (the list of fingerprints), `SHA256SUMS.sig` (the signature of that list), `lumen3d-release-notes.json` (all the release notes), and the **processing packs** named after the **pipeline's** version.
:::

::: tech
**The pack name carries the pipeline version**, which lets the *Pipeline* tab compare the installed pack with the published one **without downloading anything**, and so offer a pipeline update without a platform update.

**Release notes**: each release embeds the changelogs of **all** versions (the flat level of `changelog/`, not the archive). A site several versions behind thus reads the notes of each version it is about to absorb, without calling GitHub once per version. Rendering: a foldable tree per version (bold title of each entry), also available as a stand-alone page (`admpan.html?changelog=1`).

**GitHub's limit**: without an account, 60 requests per hour per address. Behind a university NAT it runs out quickly: the panel then shows "too many requests" with the delay, instead of a misleading "403".
:::

## 18.9 The signature: proving a package is authentic

A package that arrives over the Internet could have been **replaced on the way**. Lumen3D therefore installs nothing it cannot prove: the archive must match a list of fingerprints, and that list must carry the publisher's signature.

::: analogy
**A wax seal on a letter.** Only the publisher owns the seal (the private key). Anyone can **check** that a letter carries it (the public key, known to your server), but nobody can make a fake one.
:::

![The chain: list of fingerprints, Ed25519 signature, pinned public key, then extraction.](img-en/ch18/signatures.svg){width=100%}

### Two checks, in this order

::: steps
1. **The signature** (Ed25519 algorithm) is verified on the **exact bytes** of `SHA256SUMS`, with the public key your server already knows.
2. **The archive's SHA-256 fingerprint**, recomputed, must equal **its line** in `SHA256SUMS`. An archive missing from the list is refused.
:::

The word "**fail-closed**" sums up the rule: at the slightest doubt, the door stays shut. The update **stops** and shows the reason. Without a valid signature, nothing is installed.

### Where does the public key live?

In **three constants**, which must be identical: the Python server (`_RELEASE_PUBKEY_HEX`), the installer (`install.php`) and the PHP administration code (`LUMEN_RELEASE_PUBKEY`). The **private** key exists only in GitHub's `LUMEN_SIGNING_KEY` secret.

::: warning
**Why the key is "in the code" and not "in the package".** A key delivered with the package would be the forger's. The pinned key is therefore placed in the repository's **source code**, and travels in every release. A server accepts only the key it knows.
:::

::: tech
**Changing the key (rotation).** The release that **introduces** the new key must still be signed with the **old** one: the server verifies it with the key it knows, then installs the code that pins the new one. Only the following releases are signed with the new key. The tool `tools/gen_signing_key.py` prints a key pair (it writes nothing to disk). **The plugin catalogue has its own key pair** (chapter 15): never the same seed for both.

**On PHP**, the signature is verified by the **libsodium** library (`sodium_crypto_sign_verify_detached`); on Python, by an Ed25519 verifier written in pure Python (`ed25519_pure.py`, RFC 8032), which needs nothing beyond the standard library. A key left empty would downgrade verification to "SHA-256 only" with a warning; the key is set today.
:::

## 18.10 Updating on a Python server: eight steps

As long as the server has not switched over, **the running installation is not touched**. The update runs in a thread of the **live** server, which keeps answering visitors.

![Eight steps; only the last one modifies the site.](img-en/ch18/maj-chaine.svg){width=100%}

| Step | What is done | What stops it |
|---|---|---|
| 1 Checks | same volume, free space ≥ max(3 × the archive, 300 MB), `backups/` writable | a previous switch-over not reconciled |
| 2 Backup | zip of everything the release manages (protected paths, §18.13, are excluded); re-read after writing | an unreadable file: the backup **aborts** |
| 3 Download | size compared with the announced one | truncated archive |
| 4 Authenticity | signature then SHA-256 (§18.9); archive intact (`testzip`) | any doubt |
| 5 Preparation | safe extraction into a separate folder | suspicious entry (see below) |
| 6 Dry start | `dev_server.py --check` **on the new tree** | an essential file is missing |
| 7 Plan + journal | list of files to put in place and to remove, written to disk | — |
| 8 Switch-over | a detached supervisor takes over (§18.11) | — |

::: warning
**A release that contains `api/plugin-trust.json` is refused.** This file lists the plugins the operator has approved: a malicious release could otherwise **pre-approve** a booby-trapped plugin. Likewise, the staged release must carry **exactly** the announced version, and every file must match the fingerprint recorded in its `version.json`.
:::

::: tech
**Safe extraction.** Every entry of the archive is checked before extraction: an absolute path, a drive letter, a backslash or `..` are refused (an archive received from the Internet is untrusted input). A clean-up keeps the **3** most recent backups and deletes stale temporary folders.

**Four approaches were compared** at design time (in-place journal, git checkout, permanent supervisor, swap by preparation): the last was chosen because **the site is touched only by renames**, never by an in-place copy. An interruption half-way would otherwise leave a half-old, half-new tree that could not start.
:::

## 18.11 The switch-over and the way back

The server that prepared the update cannot replace itself: its files are **in use**. It therefore launches a **supervisor**: a **copy** of `dev_server.py`, placed in a private temporary folder, which holds no file of the installation.

![The switch-over, step by step, with its rollback branch.](img-en/ch18/pivot.svg){width=100%}

::: analogy
**The blue-green move.** You set up the new flat next to the old one, check that the water and electricity work, and only then move in. If something is wrong, you go back to the old one, which stayed intact.
:::

### The five beats

1. The current server **stops listening** (one second after letting the answers in progress go out).
2. The supervisor waits for **the port to be freed** (30 s at most).
3. It **swaps** the files by **renames**, each noted in the journal. No byte is copied: everything is almost instantaneous.
4. It **starts the new server**.
5. It **queries `/api/health`** every half second for 30 s. Success = the probe answers with **the target version**.

### If the probe fails

The supervisor stops the new server, marks the journal "rolling_back" **before** acting, applies the renames **in reverse**, restarts the old server and probes it in turn. The panel then shows: "The new version did not start — automatic restoration done. The old version is working."

::: example
**A two-step rename.** To replace `viewer.html`: the old one goes into a mirror folder (`old/`), then the new one takes its place. At each step the supervisor **looks at the disk** (not at its memory): if it is interrupted and restarted, it resumes **exactly** where it stopped. The rollback is safe from **any** intermediate state.
:::

### And if the supervisor dies too?

At the next start-up, the server finds the **journal**. It moves forward only if **everything** is proven: phase "applied" or "done", version equal to the target **and** every file with the right fingerprint. In **every** other case, it goes back. The version alone is not enough to conclude: it is only one file among thousands.

::: tech
**Windows details** that shaped the design: a server process locks its working folder (the supervisor runs from the temporary folder); antivirus programs place transient locks on fresh files (the rename is retried up to 10 times); the server is restarted as a **detached** process. A listening address of `0.0.0.0` cannot be reached: the probe uses `127.0.0.1`. Otherwise every update on `--host 0.0.0.0` would have been wrongly cancelled.

**Tracking files**: `backups/pivot-journal.json` (phases `planned` → `applying` → `applied` → `done`; or `rolling_back`), `logs/update-pivot-<timestamp>.log`, and `backups/last-update.json`, the "last result" the panel reads after the restart (`done` or `rolled_back`). While it works, the supervisor holds `backups/pivot.lock`, so that a server started by hand in the meantime does not reconcile the journal behind its back. Because the swap is made of renames, `backups/` must sit **on the same volume** as the site: the check compares volumes and refuses otherwise (`backups_cross_device`). The tests `tests/test_update_pivot.py` and `tests/test_update_reconcile.py` cover full application, restoration, replay after a partial crash and the double rollback.
:::

## 18.12 Updating on PHP hosting

A PHP host **also updates itself**, but differently: PHP has no continuously running server, so there is nothing to restart. Everything happens in **a single request**, from click to answer.

![The two ways of updating, side by side.](img-en/ch18/deux-mises-a-jour.svg){width=100%}

::: warning
**No automatic rollback on PHP.** A PHP update that fails half-way does not "undo" itself. It is designed so that **you can simply run it again**: the copy is idempotent, and the release notes (`changelog/`) are copied **last**, so that a failure leaves the **old** version declared and a new attempt is allowed.
:::

### How it runs

1. **Lock**: one update at a time (a second click gets "update in progress").
2. **Target version**: same search as on Python; only the archive named `lumen3d-web-<version>.zip` is accepted.
3. **Authenticity**: same double check (libsodium signature, SHA-256).
4. **Extraction** into a working folder **under the site root** (same disk: a rename there is instantaneous; outside the site, it failed on some shared hosts).
5. **Archive checks**: at most 5,000 entries, 128 MiB uncompressed, no suspicious path (`..`, `.`, empty, backslash, drive). The version written inside the archive must be the announced one, otherwise the update is refused (`version_mismatch`).
6. **Putting files in place**: each old file is **parked** (`.lumen-old`) then replaced, and the new file gets **today's date**; protected paths are skipped (§18.13).
7. **Tidying**: old files removed, PHP code cache (opcache) invalidated where the host allows it. On most hosts the **new** version answers from the next request; when it does not, the *Updates* tab says so (see below).

### Special cases

- **Busy file** (Windows): the new file is parked as `.lumen-new` and finished in a later request. If the new file cannot take the old one's place, the old one is **put back** first: the site is never left with a missing file.
- **Root `.htaccess`**: the `LUMEN3D` block is **rewritten**, but **your lines** (`AddHandler`, `RewriteBase`, `php_value`…) are kept, and a `.lumen-backup` copy is preserved. Without this, an update could make PHP be served **as text**.
- **Removed files**: the files the previous release shipped and the new one no longer contains are deleted, as on Python (since 1.98.0). Protected paths and plugins are never touched. If the copy is interrupted, the list is kept (`api/.update-partial.json`) and the next run finishes the job.

::: tech
The execution time is extended to 600 s. The Python-only files (`dev_server.py`, `fast_server.py`, `ed25519_pure.py`, `start.bat`) are **skipped** on a PHP host. The `js/modules/` folder is never overwritten (an installed plugin is not part of the release).
:::

### When the server keeps running old code

PHP does not re-read a file at every request: it keeps a **compiled copy** in memory (opcache). On some hosts that copy outlives the update: the files on disk are new, the code that answers is old.

::: analogy
**A cook working from memory.** The new recipe card is pinned on the wall, but the cook still follows the old one he knows by heart. He looks at the card again only if its date has changed.
:::

![Why opcache could keep the old code, and the remedies the warning card offers.](img-en/ch18/code-perime.svg){width=76%}

- **How it is noticed.** The release build stamps its version into the code itself. The server compares that stamp with the newest changelog file on disk. When they differ, a warning card (orange triangle) appears at the top of the [Updates]{.ui} tab: [The server runs older code than its files]{.ui}, with both versions and the remedy that fits.
- **Plugins wait.** While code and files disagree, installing or updating a plugin is refused (`stale_server_code`), because the old code would judge the new plugin.
- **A PHP host repairs itself first.** It finishes the parked `.lumen-new` files, drops the old compiled copies of the PHP files in every process that answers, and empties the whole cache at most **once a minute**. The tab then re-checks by itself, up to 4 times, 1.5 s apart.
- **A Python server only reports.** It never restarts itself: the remedy is [Restart the server (stop and start dev_server.py), then re-check.]{.ui}

On PHP the card also offers [Try to fix automatically]{.ui} beside [Re-check]{.ui}. It puts parked files in place, clears opcache where the host allows it, refreshes the date of the PHP files that are correct on disk.

When a file was not written at all, it repairs permissions and **reinstalls the version already on disk** (same download and signature checks as an update). The card lists each action, then re-checks.

::: warning
**The 1980 trap, and the SFTP one.** Before 1.84.3 every entry of the release archive was dated 1 January 1980. PHP 8 copies that date onto the extracted file, and an opcache set to compare dates (`validate_timestamps`) saw "no change" and kept the old code. 

Archives now carry the **date of the release's commit**, and the updater dates every file it places with the current time. If you upload files by SFTP, turn **off** "preserve timestamps" in your client, for the same reason.
:::

::: tech
**When the warning stays.** The line "Details for your host" gives the raw opcache facts to pass on. When code is older than files, a stand-alone probe (`api/_code_probe.php`) compares every served PHP file with `api/code-manifest.json`, the list of their SHA-256 fingerprints shipped in the release, and names one cause: `opcache` (old copy in memory), `not_written` (the file on disk is old: PHP may not be allowed to replace it, the card then names the PHP user) or `incomplete`. Remedies: wait for the date refresh to take effect, upload `api/` again by SFTP, or ask the host to restart PHP. **A host whose code is older than 1.84.1** cannot detect anything: upload `api/` once by hand; every later update is one click again.
:::

## 18.13 What an update never touches {.page}

A release **replaces the code**, never **your data or your work**.

![On the left what is untouchable, on the right what the update replaces.](img-en/ch18/protege.svg){width=100%}

- The list of protected paths is in `_UPDATE_PROTECT` (Python) and `admin_update_protected()` (PHP). The two are **twins**.
- In `config/`, only the files the operator edits are protected; `config/defaults/` is part of the release and **stays** updated.
- In `api/`, the page drafts (`api/page-drafts/`) and the **page histories** (`api/page-versions/`) are protected: an update never erases a saved version, even of a deleted page.
- Your choices about plugins and sources are protected too: the marketplaces you added, where each plugin came from, the update source, the plugins you forced.
- The release, on the other hand, **brings** `api/code-manifest.json` (the fingerprints of its PHP files, used by the stale-code check of §18.12): it is replaced at each update like the code it describes.
- **Deletions** are computed by the difference between the two `version.json` files (old and new): a file shipped before but not any more is deleted; **a file unknown to both** (that you added) is never touched.

### Plugins during an update

Before switching over, the *Updates* tab runs a **pre-flight**: it asks which installed plugins would be **incompatible** with the target version (each plugin's `platformCompat` field, chapter 15).

- An incompatible plugin is **set aside** ("quarantine") after the switch-over, not deleted: its folder stays in place.
- As soon as an update of the plugin, or of the platform, makes it compatible, it is **re-enabled automatically** at the next discovery.
- Only one case **blocks** the update: if **no render mode at all** would remain available (the viewer could no longer display anything).

::: remember
**A crashing plugin never brings the viewer down.** The registry isolates each plugin (a try/catch per plugin, plus a global barrier): the 3D canvas always starts, even if the whole plugin subsystem fails.
:::

## 18.14 First installation: `install.php`

For an empty host, **a single file** is enough: you drop `install.php` into an empty web folder and open it in a browser.

![The six steps of the installer.](img-en/ch18/installeur.svg){width=100%}

- It downloads **the latest release** of the platform's repository, **verifies** the signature and the fingerprint (§18.9), extracts, then asks you to create the **administrator account** (8 characters minimum).
- The download is done **in slices** (8 MiB or 10 s) with resume, to survive the time limits of shared hosts. Extraction is done in batches of 200 entries.
- At the end, it writes `.install-lock` and **offers to delete itself**. If it finds an administrator account or this lock, it **refuses to run**: it cannot be replayed to overwrite a live site. The lock is written **last**, after the slow permission pass: an installation cut short before it can simply be started again.
- On a host that does not honour byte ranges, the download cannot resume: it stops with `norange_timeout` (time limit reached) or `too_large` instead of starting from zero forever.
- It writes **no** `DATA_WEB/catalog.json`: the catalogue stays generated (§18.2). A missing rewrite rule therefore shows at once, instead of being hidden by a static file.

::: tech
Extra safeguards: GitHub repository **hard-coded** (no address is typed in); every archive entry checked (no traversal, symbolic link or absolute path); **zip bombs** bounded (20,000 entries, 500 MB uncompressed, archive ≤ 512 MB); `install.php` never overwrites itself; anti-forgery token on every request; state in `.install-state.json` (no secret, deleted at the end). The account file is created with **exclusive creation** and in the same format as that of the two servers.
:::

## 18.15 Releasing a version (for the publisher)

This section describes the chain on the **publisher's** side: the person who evolves the platform. It shows why the version that reaches you has a good chance of being correct.

![From idea to your server: the whole path of a release.](img-en/ch18/release-pipeline.svg){width=100%}

::: steps
1. **Write the changelog.** Create `changelog/changelog_X.Y.Z.md`: **it is the version number**. Sections `[ADDED]`, `[OPTIMIZED]`, `[FIXED]`, `[CHANGED]`; one entry per bullet, `- **Short title**: what changes and why`. The administration panel shows only the bold title in folded mode.
2. **Check locally**: `python tests/run_all.py -j 4`, `python tools/check_version.py --tag vX.Y.Z`, `python dev_server.py --check`.
3. **Tag**: `python tools/make_release.py` (or `--dry-run` to simulate). It checks the changelog, refuses a dirty tree, any branch other than `main` or a tag that already exists on another commit, sets the `vX.Y.Z` tag and **pushes the tag**.
4. **CI takes over**: it publishes only if **everything** passes (§18.16).
:::

### What the "release" job does

- **Refusal without a key**: without the `LUMEN_SIGNING_KEY` secret, it stops: never an unsigned release.
- **Processing packs**: the full pack is built **before** the zip, so that its fingerprint appears in the signed list. The light pack is copied from the tree.
- **"Curated" zip**: built from a **whitelist** of files (anything not on it is excluded, so documentation, tools or data never leak by accident). Every entry carries the **date of the release's commit** (since 1.84.3; before, 1980): two builds of one commit give the same bytes, and a PHP host sees that its files changed (§18.12). The zip also carries `api/code-manifest.json`.
- **Signature** of `SHA256SUMS`, then **re-verification** against the key pinned in the code: a release that servers would refuse is itself refused.
- **Publication in three stages**: the release is created as a **draft**, receives **all** its files, **then** is published. A site that asks for "the latest release" therefore never sees a release without its zip.

::: why
**Why does CI create the release, and not `make_release.py`?** A release created by hand would first appear **without files**: the updater would then fall back on GitHub's automatic "source" zip, which **cannot be verified**. Creation is therefore left to CI.
:::

### Two other forms of publication

| | Platform | Platform plugin | Third-party plugin |
|---|---|---|---|
| Version | new `changelog_X.Y.Z.md` | `plugin.json` → `version` | same (informative) |
| Publish | `make_release.py` → CI | `publish_plugin.py <folder> --push` | a `.zip`, or a catalogue of its author |
| Apply | admin → Updates | admin → Plugins → Marketplace | send the `.zip` or add a marketplace, then approve (fingerprint) |
| Signature | Ed25519 of the release | Ed25519 of the catalogue (another key) | out of scope |

Platform plugins do **not** ship with the release: they are published in the **signed catalogue** and installed on demand (chapter 15). Their publication takes effect when `dev` is merged into `main`, because the catalogue is read from `main`. The packager (`tools/build_plugin_release.py`) signs with the **catalogue** key by default, checks it against the key pinned in the server, and refuses a package over **8 MiB**, the most a host will download for one plugin.

## 18.16 The test suite: what guards the door

A release is signed **only if** the test suite is entirely green. This suite is launched by **a single command**.

![The test files, by language: Python, PHP and JavaScript.](img-en/ch18/tests.svg){width=100%}

::::: keynums
::: keynum
**707**
test files
:::
::: keynum
**502**
Node (viewer, workers, plugins, protocols)
:::
::: keynum
**146**
Python (server, pipeline, import)
:::
::: keynum
**59**
PHP (twin server)
:::
:::::

- `python tests/run_all.py` discovers every `tests/test_*.py|js|php` and `tests/js/test_*.mjs` file, and runs **each in its own process**.
- **`--strict-skips`**: a test that cannot run (a missing PHP extension) must say so, and this mode counts it as a **failure**. A test therefore cannot stop running without anybody noticing.
- **`--check-clean`**: a test that **dirties the repository** (a file created or modified) fails. Everything must happen in temporary folders.

::: why
**Why test the "twins" with the same vectors?** Several rules exist in **two or three languages** (version compatibility, trust fingerprint, import, release notes). The same file of cases is played by Python, PHP and JavaScript: if they diverge, a test fails. For example, `tests/compat-vector.json` contains 44 cases.
:::

### Continuous integration, at every change

Two GitHub workflows: **`ci.yml`** (at every code push to `main` or `dev`, and for any merge request) and **`release.yml`** (at every `v*` tag). They chain:

| Check | What it guarantees |
|---|---|
| `check_version.py` | the tag equals the most recent changelog; no duplicate or badly named file |
| `dev_server.py --check` | a fresh installation starts dry |
| full suite (on PHP 8.1) | no behaviour has degraded |
| `php -l` on PHP 7.4 and 8.3 (`ci.yml` only) | every PHP file is valid at both ends of the supported range |
| no `allow-same-origin` | a plugin sandbox never loses its isolation |
| no `eval()` / `new Function()` | the code stays compatible with the strict security policy |
| no `<script src="http…">` | no library comes from the Internet |

## 18.17 Working without Internet

Lumen3D was designed for a **closed network**. Everything the **visitor** needs is in the site's folder.

![What works offline, and what needs Internet.](img-en/ch18/hors-ligne.svg){width=100%}

| Library | Version | File |
|---|---|---|
| Three.js | 0.147.0 | `js/vendor/three.min.js` (+ GLTF and OrbitControls loaders) |
| Lucide | 0.344.0 | `js/vendor/lucide.min.js` |
| Plotly | 2.27.0 | `js/vendor/plotly.min.js` (tracking charts and Graphs; loaded only when one is opened) |

- Each library is checked by an **integrity fingerprint (SRI)**: if a single byte changes, the browser refuses it. The `js/vendor/` folder is protected from line-ending conversions so that the fingerprint stays valid.
- The security policy allows **no foreign script**: adding a `<script src="https://…">` tag would break the page, and continuous integration refuses it.
- **The only visitor-side exception**: fonts (Google Fonts). They are declared to load **in the background**: on a network that filters them, the page displays at once with the system fonts.
- **On the administrator side**: GitHub is contacted only to look for a release, download it, read the plugin catalogue and, if you ask for it, analyse a fork. A marketplace you added is contacted at its own address. **A visitor never contacts GitHub.**

::: example
**An institute network with no way out.** The viewer, the Explorer, the import and the **data** updates work. Only the administration's *Updates* tab will show "unreachable"; to update, drop the release in by hand (or do it from a connected computer).
:::

## 18.18 What to do if… ?

| Symptom | Probable cause | What to do |
|---|---|---|
| Update refused: "This version cannot be verified" | archive missing from `SHA256SUMS`, or invalid signature | force nothing; tell the publisher |
| Update "automatic restoration done" | the new version did not answer `/api/health` within 30 s | read `logs/update-pivot-*.log` |
| "The server is not answering" after an update | long switch-over or crash | check `logs/`, then reload; the server reconciles by itself at start-up |
| After a PHP update, a page is broken | interrupted copy | **run** the update **again** (idempotent) |
| A plugin disappeared after an update | its `platformCompat` no longer covers the version | *Plugins* tab: update the plugin |
| 429 error on the viewer | the host limits requests per address | check that the `?v=` addresses of scripts **and plugin files** are being served (cache, §18.3) |
| Your address is banned when you open the viewer | a site on 1.87.0 fired about 250 requests at once | update to 1.87.1 or later (§18.3) |
| Warning "The server runs older code than its files" at the top of the Updates tab | opcache kept the old code, or a file was not written | follow the card's remedy, or [Try to fix automatically]{.ui} on PHP (§18.12) |
| Plugin install refused: the server still runs older code | same cause | deal with the warning first (§18.12) |
| Everyone is blocked at login | undeclared proxy (only one address seen) | `--trusted-proxy` (§18.6) |
| PHP administration is slow | session lock | check that the code is up to date (§18.6) |
| PHP: "Call to undefined function link()" at the last step of a conversion | the host has disabled this PHP function | update to 1.101.3, then [Retry in the background]{.ui} or [Update]{.ui}: it resumes at that step (§18.20) |
| The online cron service reports an error | the answer of the address gives the `reason` | read it in the service's log, and in [Technical details]{.ui} of the Data updates tab (§18.19) |
| An official plugin became "incompatible" | the site runs a fork | install the fork's version, or force it (§15.15) |
| "Switch pending" in the Update source card | the reinstall that follows a change of source did not finish | [Reinstall now]{.ui}, or [Cancel the switch]{.ui} (§18.21) |
| Without HTTPS, the import refuses to start | the browser requires a secure context to compute fingerprints | HTTPS, or `localhost` |
| A new dataset does not appear | card hidden, or neither configured nor thumbnailed | edit the card (chapter 14) |

## 18.19 Scheduled tasks: converting with no page open

On a PHP host, nothing runs between two visits. A data conversion therefore needs an open page, **or a scheduled task** that wakes the server up (section 17.19). A Python server needs nothing.

| Your host offers… | Set up | Frequency |
|---|---|---|
| scheduled tasks (**cron**) in its control panel | `php "<path of the site>/api/migrations-cron.php"` | every 10 minutes |
| no scheduled tasks | an online cron service that opens `https://<your site>/api/migrations-cron.php?token=<secret>` | every 5 minutes |

- Copy both from the [Data updates]{.ui} tab: it writes the exact command, and [Create the address]{.ui} makes the secret one.
- With cron, one visit works for up to 9 minutes. Through the address, it works for at most 25 seconds. Prefer cron if you have the choice.
- With nothing to convert, a visit ends at once: you can leave the task in place.

::: note
The address does one thing: it advances the queue of datasets **you** filled. Its answers never contain a folder name of your server. If the secret leaks, create a new address: the old one stops working.
:::

## 18.20 Hosts that disable PHP functions

Some shared hosts forbid a few PHP functions (`link`, `chmod`, `set_time_limit`, `ini_set`…). Since 1.101.3 Lumen3D works without them:

| Forbidden function | What Lumen3D does instead |
|---|---|
| `link` (one file, two names) | copies the file: a conversion to format 5 then needs more disk space and time |
| `set_time_limit`, `ini_set`, `ignore_user_abort` | keeps the host's own limits, and starts no background step that would not fit in them |
| `chmod` | leaves the permissions as they are |
| `disk_free_space`, `disk_total_space` | the size of the disk is unknown |
| `gethostbynamel`, `curl_exec` | a download that depends on them is refused, with a message |

There is nothing to set. If your host offers the choice, allowing `set_time_limit` is the most useful one: conversions then make longer steps.

## 18.21 Where updates come from: official or a fork {.page}

A **fork** is a copy of Lumen3D that someone else develops and publishes: another laboratory, for example, with its own tools. Your site follows **one source at a time**. By default it is the official repository, and most sites never change it.

::: analogy
**Changing garage.** The official repository is the manufacturer's garage. A fork is another garage that modifies the car in its own way. You may change, and come back, but the car then receives the parts of **that** garage, under **its** responsibility.
:::

The [Update source]{.ui} card (callout 3 of the figure in §18.8) shows the source followed today, its repository and the fingerprint of its [Release key]{.ui}.

### Switching to a fork

::: steps
1. In [System › Updates]{.ui}, on the [Update source]{.ui} card, click [Update from a fork…]{.ui} and paste its GitHub address.
2. Click [Analyse]{.ui}. The server **only reads**: nothing is installed.
3. Read the report, warnings included. Compare the two key fingerprints with those its author published.
4. Type the fork's name and your password, then click [Switch to this fork and reinstall]{.ui}.
:::

![The report on a fork, before the switch.](img-en/ch18/maj-fork-rapport.png){.shot width=80%}

::: legend
| n | what it is |
|---|---|
| 1 | The fork: its name, its repository, and whether GitHub knows it as a fork of the official one |
| 2 | The release to install, the one installed now, the official version it is based on, and the state of its [Frozen core]{.ui} |
| 3 | The fingerprints of its two keys (releases, plugins) |
| 4 | The warnings: what stops, which plugins no longer load |
| 5 | [Keep the installed plugins running anyway (forced, unsupported by the fork)]{.ui}: shown only if the switch disables some |
| 6 | The confirmation: the fork's name and your password |
| 7 | [Switch to this fork and reinstall]{.ui} |
:::

A fork **older** than your version is flagged in the warnings: datasets already converted might no longer open.

The switch is a **full reinstall**: every file is rewritten, even if the version number is the same or lower, and the files the fork does not ship are removed. Your data, settings and password stay (§18.13).

::: warning
**The code of a fork runs on your server with full rights.** The signature proves **who** published it, not that it is harmless. Switch only to a fork whose author you trust, and look closely at a report that says the frozen core is modified.
:::

### What changes on a fork

| | Official | Fork |
|---|---|---|
| Version shown | `1.101.3` | `1.101.3-fork_<name>` |
| Updates | official releases | releases of the fork only |
| Built-in marketplace | the official one | the fork's |
| Official plugins | work | incompatible, unless you force them (§15.15) |

::: note
**The frozen core** is the part a fork must not modify: the updater, the signature checks, the barriers in front of plugins, the security policy. Each release publishes the fingerprints of this part. The analysis compares them, and the installation computes them again on the files received: a fork that hides a change is refused.
:::

### Coming back, or giving up

- [Back to the official repository…]{.ui}: type `official` and your password. The latest official release is installed, whatever its number, and the fork's files are removed. The card first lists the plugins that will stop loading.
- If a reinstall did not finish, the card shows [Switch pending]{.ui}, with [Reinstall now]{.ui} and [Cancel the switch]{.ui}. Cancelling is no longer possible once some files have been replaced: run the reinstall again.

::: tech
A fork is accepted only if its release is signed, contains a `fork.json` (name, repository, official version of origin, public keys) and is based on 1.98.0 or later. Its files must be downloads of that very repository. If a fork publishes the same version number again with other files, the tab offers a reinstall. The choice is kept in `api/update-channel.json`. Two forks with the same name cannot follow one another (`edition_in_use`): go back to the official repository first. A new host is always installed with the official `install.php`, then switched.
:::

::: remember
- Three servers: **Python** (everything), **PHP** (everything, no automatic rollback), **files** (read-only).
- A **`?v=`** tells the browser "this address never changes": packs 1 year, scripts and plugin files 7 days; everything else is **revalidated** (304).
- A release is **proven** (pinned Ed25519 signature + SHA-256), **tested** (707 files) and **switched** with a safety net.
- If the server keeps running old code after an update, a **warning card** in the Updates tab says so and proposes the remedy.
- Updates come from **one source**: official by default, a fork only if you choose it, and you can come back.
- Your **data, passwords and customisations** are never touched by an update.
:::

::: see
- Chapter 10: the brick loader, byte ranges in practice and the `?v=` of packs.
- Chapter 14: the *Import* tab, editing a dataset and the administration screens.
- Chapter 15: plugins, trust, sandbox and the marketplaces.
- `FORK-RULES.md`, at the root of the repository: the rules for whoever writes a fork.
- Chapter 19: password, security policy (nonce) and reliability.
- Design details: `DOCS/update-system/` (technical, publication, walkthrough).
:::
