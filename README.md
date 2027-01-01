# lumen3D — Light-Based Unified Microscopy Exploration in 3D

[![WebGL2](https://img.shields.io/badge/Render-WebGL2-blue?style=for-the-badge&logo=opengl)](https://www.khronos.org/webgl/)
[![Three.js](https://img.shields.io/badge/3D%20Engine-Three.js%20(self--hosted)-000000?style=for-the-badge&logo=three.js)](https://threejs.org/)
[![Python](https://img.shields.io/badge/Preprocessing-Python%203.10%2B-3776AB?style=for-the-badge&logo=python)](https://www.python.org/)
[![Offline](https://img.shields.io/badge/Runtime-Offline--capable%20%2F%20No%20CDN-success?style=for-the-badge)](#-security--offline)
[![License](https://img.shields.io/badge/License-PolyForm%20Noncommercial-green?style=for-the-badge)](LICENCE)
[![Languages](https://img.shields.io/badge/i18n-en%20%7C%20fr%20%7C%20es%20%7C%20nl-brightgreen?style=for-the-badge)](#-internationalization-i18n)

**lumen3D** is a web platform for exploring very large microscopy datasets (several gigabytes each) in the browser. It runs at 60 FPS, with no desktop software and no powerful workstation.

A dataset is one of three kinds:

| Type | What it is |
|---|---|
| `3d` | a still volume |
| `2d` | a calibrated stereomicroscope photograph |
| `live` | a 4D timelapse, optionally with the tracking of its cells |

It was designed and built by **Morgan CLIMENT** for the **IRIBHM** lab at the **Université Libre de Bruxelles (ULB)**, which images mouse embryos. It is now a **white-label** product: brand, texts, theme, pages, legal notices and plugins are all set from an admin panel, without code.

> **Current versions** — Web platform `1.101.3` · Pipeline `0.23.3` · Data format `6`.
> The web version is the newest file in `changelog/` (there is no version constant in the code). The pipeline version is `preprocess/run_preprocess.py:__version__`.

**In short**

- A **Python pipeline** turns an Imaris `.ims` file into small streamable bricks.
- A **vanilla JavaScript client** (Three.js + a custom WebGL2 ray-marcher) draws only the bricks you can see.
- Everything works **offline**: no CDN, no tracking, no third-party request.
- The platform **updates itself** (signed releases), installs **plugins** from a signed catalogue, and **upgrades old datasets** in place.
- It can be **forked**: a host can follow a fork's releases and plugin catalogue instead of the official ones, and come back at any time.

**Contents** — [Features](#-key-features) · [Architecture](#-technical-architecture) · [Code layout](#-codebase-organization) · [Quick start](#-quick-start) · [White-label](#-white-label-configuration) · [Security](#-security--offline) · [Updates](#-updates--releases) · [Forks](#-forks) · [Performance](#-performance--telemetry) · [i18n](#-internationalization-i18n)

---

## 🌟 Key Features

### 1. 3D volume rendering

- **Ray-marching in WebGL2**: several channels at once, each with its own colour, min/max, gamma and opacity.
- **Render modes are plugins**: fluorescence, natural fluorescence, structural DVR.
- **Sparse atlas** (`js/core/svr-manager.js`): the GPU memory is planned *before* it is used. A level that does not fit is replaced by the next coarser one, with a message. The tab never crashes.
- **Progressive quality**: a blurry preview appears at once, then sharper bricks stream in up to the native resolution.
- **Compact on the GPU**: one-channel volumes use 1 byte per voxel instead of 4, and most volumes are held block-compressed (BC4/BC5).
- **Fast fluorescence mode**: the brightest value along each ray is computed at a reduced resolution, then recoloured at screen resolution. Captures and exports always use full resolution.

### 2. Navigation and slicing

- **Bricks streamed by workers**: bricks are read from `.bin` packs and decoded off the main thread, so the page stays responsive.
- **Cuts download only what they cross**: an oblique plane fetches just the bricks it touches.
- **Slice tools**: an oblique/orthogonal slice tool and a Z-stack browser (opening it lays the stack flat, upper face toward you).
- **Empty space costs nothing**: a brick with no signal is never stored.
- **Touch**: one finger orbits, two fingers pan and zoom around the pinched point.
- **OME-Zarr export**: the Download Center builds `<folder>.ome.zarr.zip` in the browser, from the lossless data (a timelapse exports the frame on screen).

### 3. 4D timelapse and cell tracking

- **One brick tree per timepoint**, driven by a timeline. The timeline can be limited to a *visible time range* chosen in the admin.
- **Stabilisation without resampling**: the drift of the specimen is cancelled in the shader, so no voxel is modified. It is offered only when the registration was checked to be rigid.
- **Playback waits for the data**: the playhead stops while the next frame is still loading, and frames are buffered ahead like a video player.
- **A tracking layer**: a dataset with a `tracking` block gets a sidebar layer (cells as spheres sized in µm, with a region legend).
- **Five tracking tools** (plugins for `live` datasets): trails, the surface model, an inspector (lineage, neighbours, velocities), charts, and a cell-distance tool.

### 4. Scientific tools

| Tool | What it does |
|---|---|
| **Measurements** | pick two points on the volume, read the distance in µm |
| **3D view export** | save the 3D view as a PNG at any size, with optional transparency |
| **Slice Studio** | build publication figures: slice, annotations (rotatable), scale bar, channel recolouring |
| **Advanced Studio** | an ImageJ/Fiji-style workbench (see below) |
| **Graphs** | live plots of the dataset on screen (see below) |
| **2D photographs** | calibrated pictures with a scale bar, distance picks and stain isolation |
| **Compare** | up to four datasets side by side, synchronised |
| **Workspace** | save and restore the camera, channels and tools per dataset |

#### Advanced Studio

A plugin (`studio/advanced-studio`, platform ≥ 1.88.0, `3d` and `live` only) that brings an **ImageJ 1.54p** workbench into the Studio. It runs in a Web Worker on full-precision data.

- **What you can do**: filters (including 3D), threshold, Analyze Particles, measurements, ROI Manager, colocalization, FFT, Orthogonal Views, 3D Project, lookup tables, gels, and C × Z × T stacks.
- **Fiji tools** (Auto Threshold, Coloc 2, Skeletonize, 3D Objects Counter, Bleach Correction…) are rewritten clean-room from Fiji's *outputs*, never from its GPL code.
- **Open from Library**: opens any dataset of the site, or the original TIFF of its download bundle (read by byte ranges).
- **Your work is kept** in this browser (IndexedDB) and offered back at the next opening.
- **Macros** (`.ijm`): editor, Recorder, installed macros, Batch. They run in the same worker and can only touch folders you grant. No network, no dataset and no server access.
- **Removable**: all ImageJ/Fiji-derived code lives in `js/modules/studio/advanced-studio/`. Deleting that folder removes it.

#### Graphs

A plugin (`tools/graphs`) that plots the dataset you are looking at.

- **Tables** the page can plot: lossless voxels, photograph pixels, tracking tables (cells, observations, mean squared displacement), per-frame signal levels, and intensity along your distance measurements.
- **A graph is a question** asked of one table: what on X, what on Y, how to aggregate, how to group. Or a density map with Pearson *r* and Manders M1/M2.
- **Export** to PNG and CSV.
- **Works in Compare**: one colour per dataset, the same question asked of all of them.

#### Calibrated 2D photographs

A `2d` dataset is one stereomicroscope picture on `2d.html`.

- Pan/zoom, an exact scale bar from the pixel size, distance picks in µm, stain isolation.
- A contact-sheet browser over the whole collection.
- Its own plugins: orientation, calibrated grid, display adjustments, split view, figure panel.

#### Compare

`compare.html` shows volumes and photographs on one board. Each panel is the real viewer page, driven from the outside.

- **Sync**: camera, slice plane, Z-stack, time, channels and display settings. Photographs are linked by physical scale (µm per screen pixel).
- **One tool for all panels**, plus per-panel buttons for the plugins that support it.
- **Timelapses of different lengths** follow each other by fraction of their window.
- **A shared budget**: panels split the machine's GPU memory, workers and caches between them.
- **A Graphs drawer** and a **Slice Studio** that work over all panels.
- **Small screens**: below 720 px the panels stack in one column.
- **Save and restore** the whole board.

### 5. Python preprocessing pipeline

Details: [`preprocess/README.md`](preprocess/README.md).

- **Input**: Imaris `.ims` files (HDF5), 3D or 4D. The pipeline reads sizes, calibration, channels, the acquisition clock and the physical extent.
- **Cleaning**: background removed from the corners of the volume, hot pixels removed, noise median-filtered, levels fitted to 8 bits.
- **4D normalisation**: one intensity window for the whole series, so a bleaching specimen really gets darker. The bleaching curve is *measured and published*, never baked into the voxels.
- **Brick formats**: the default is **format 6**. Each level is stored twice: *lossless* (for exports and measurements) and *WebP quality 30* (for the screen). Formats 4 and 5 remain available.
- **Cell tracking** (step 5, automatic for timelapses): finds the tracking in whichever form exists (`.imaris_track`, objects inside the `.ims`, or exported `.xls`/`.xlsx`) and writes `tracks.json`, `model.glb` and a `registration` block. A non-rigid stabilisation is refused, not approximated.
- **All-or-nothing publish**: a dataset is built in a private folder and moved into `DATA_WEB/` in one step. An interrupted run is finished or undone next time. The operator's edits (names, orientation, gallery…) are kept.
- **Extras**: false-colour thumbnails, and optional `download/` bundles (`--with-downloads`: original `.ims`, a calibrated TIFF, MIP images, a zip).

### 6. Plugins and marketplace

- **Auto-discovered**: drop a folder with `plugin.json` + `index.js` in `js/modules/<placement>/<id>/`. No manifest to edit, no build step.
- **Four placements**: `tools` (toolbar), `channels` (per-channel controls), `shaders` (render modes), `studio` (Studio views).
- **Signed catalogue**: plugins are not in the release. They install from an Ed25519-signed marketplace (`marketplace/`, 30 plugins).
- **One Plugins tab**: the admin lists installed plugins, opens a page per plugin (description, pictures, release notes, approval, updates), and opens the **marketplace** view from its header. The old *Catalog* tab is gone.
- **A plugin presents itself**: `plugin.json` carries a `logo`, captioned `images` (the first is the card cover) and `sections` (a short Description with titles, bullets and pictures). The 30 official plugins show real captures of the viewer.
- **Its own release notes**: every plugin has a `CHANGELOG.md`. The newest sections ride in the signed catalogue, so the admin shows what an update brings *before* it is installed.
- **Ships alone**: a change confined to one plugin raises only that plugin's version and is published with `python tools/publish_plugin.py <dir> --push`. No platform release is needed (see [`marketplace/README.md`](marketplace/README.md)).
- **Other marketplaces**: an operator can add third-party catalogues (https only, public addresses, optional Ed25519 key). A plugin from such a catalogue lands **unapproved**, and is only ever updated from the catalogue it came from.
- **Custom plugins without FTP**: *Upload a custom plugin* takes a zip from the admin. It lands untrusted until the operator approves its content hash.
- **One-click updates** from the **Updates** and **Plugins** tabs. The button only shows when a newer version exists *and* fits your platform. A blocked update is shown with its reason. The old copy is restored if anything fails.
- **Compatibility**: `platformCompat` in `plugin.json` says which platform versions a plugin supports; `edition` says which edition (official or a fork) it is built for.
- **Scoping**: `dataTypes` limits a plugin to `3d`, `2d` or `live`. `contexts` says where it works: `page`, `panel` (inside Compare) or `compare` (the Compare page itself).
- **Light on requests**: plugin files are cached for a week and the Studio loads on first use.

### 7. White-label and no-code administration

- **Configuration in `config/`**: brand, theme, pages, legal text and navigation are stored there, and filled in by the admin panel.
- **17 admin tabs** in four groups:

| Group | Tabs |
|---|---|
| **Data** | Datasets · Import · Data updates · Data integrity · Data types · Statistics · Storage |
| **Public site** | Identity · Appearance · Pages · Page import / export · Legal |
| **Extensions** | Plugins (with the marketplace view) |
| **System** | Updates · Pipeline · Security · Documentation |

- **First-run wizard**: five steps (account, identity, theme, texts, plugins).
- **Visual page editor**: edit the *real* page (nav, footer, theme) with 27 widget types, drafts, autosave, undo/redo. Page **versions** (up to 50 per page), import and export are in their own tab.
- **Import from the browser**: drag the folder the pipeline produced into **Import**. It uploads in resumable, hash-checked chunks, with no SFTP. A dataset is openable minutes into a long transfer, and nothing is public until you publish.
- **Data updates**: old datasets are upgraded in place to the latest format, in a browser worker or on the server (chosen after a short speed test). The job is resumable and can be paused. The tab scans the datasets visibly, a few per request, instead of waiting for one long answer.
  - **PHP hosts convert by themselves**: formats 5 and 6 have a server executor in PHP (in small pieces, so a shared host's time limit is no problem). The browser stays the faster default there.
  - **Background conversion**: a dataset can be sent to the background and converted with no admin page open, by the host's cron, an online cron service calling a secret address, or the Python server's own thread.
- **Data integrity**: a read-only check-up of each dataset (missing or extra files, format).
- **Trash**: a deleted dataset stays 60 days in a trash, and can be restored.
- **Gallery**: annotated captures can be attached to a dataset.
- **Pipeline tab**: downloads both pipelines as a ready-to-run pack (light, ~3 MB, or complete with a Python runtime, ~70 MB) with a demo dataset each.
- **Documentation tab**: reads the PDF library in `DOCS/` (`YYMMDD - ID - LANG.pdf`: the date is the version, the id names the document). Adding a PDF needs no release.
- **Guides**: an illustrated administrator guide in four languages (FR, EN, ES, NL), plus a full documentation and an essentials guide in FR and EN.

### 8. Deployment and self-update

- **One-file installer** (`install.php`) for shared PHP hosts.
- **Safe self-update**: the new version is staged, health-checked, and rolled back automatically on failure. On a PHP host an update is a single request.
- **Stale code is detected**: if the running code is older than the files on disk, the Updates tab says so and offers a repair.
- **Signed releases**: each release is checked with an Ed25519 signature, and refused if it fails.
- **Update source: official or a fork**: in *Updates › Update source*, a host can follow a GitHub fork instead of the official repository (see [Forks](#-forks)).

### 9. Zero-touch catalogue

Add a dataset by dropping a folder with a `metadata.json` (SFTP or admin panel). The catalogue is **computed on every request** and never stored, so a new dataset appears on the next page load and a removed one disappears the same way. There is nothing to regenerate.

---

## 🏗️ Technical Architecture

Two parts: **preprocessing** (Python, offline) and the **client** (JavaScript in the browser). `dev_server.py` serves both; `api/*.php` is its twin for PHP hosts.

```mermaid
graph TD
    subgraph Preprocessing Pipeline [Offline]
        A[Raw File: .ims] --> B(1-ims_metadata.py)
        A --> C(2-image_processor.py)
        B -->|meta.json + clock + extent| C
        C -->|LOD volumes| D(3-chunk_packer.py)
        C -->|MIP composite| E[thumbnail.webp]
        D -->|bricks + index + manifest| F["bricks/ — or bricks/tNNN, one tree per timepoint"]
        D --> G(4-catalog_generator.py)
        G -->|per-dataset| H[metadata.json]
        A -.->|Scene8 Spots/Tracks| S(tracking_sources.py)
        T[".imaris_track — or .xls/.xlsx beside the volume"] --> S
        S --> U(5-tracking_importer.py)
        U -->|tracks.json + registration| H
    end

    subgraph Server
        H --> I["catalog computed per request"]
        M["Data updates — dataset_migrations.py / api/migrations.php"] -.->|formatVersion| H
    end

    subgraph Client [Browser - WebGL2]
        I --> J[Catalog.js]
        J --> K[VolumeSourceManager]
        F --> L["BrickLoader — pack-major batches under byte budgets"]
        L --> N[brick-decode-worker pool - WebP decode]
        N --> O[SVRManager - 3D Atlas]
        O --> P["VolumeViewer - Three.js Ray-March + 4D stabilization"]
        P --> Q[WebGL2 Canvas]
        H -->|tracks.json| V[tracks-load-worker]
        V --> W[Cell-tracking layer and tools]
        W --> P
        R[PluginRegistry] --> P
        S2[InstanceConfig - config/] --> P
    end
```

---

## 📂 Codebase Organization

```
├── api/                    # PHP entry points (dev_server.py re-implements the same routes)
│   ├── auth.php            #   login / setup / session
│   ├── catalog.php         #   dataset index, computed per request
│   ├── datasets.php        #   dataset metadata read/write
│   ├── upload.php          #   browser import (resumable)
│   ├── site.php            #   white-label config
│   ├── page-versions.php   #   page version histories
│   ├── tiff-index.php      #   page table of a download/ TIFF (public, headers only)
│   ├── _bootstrap.php      #   required by every entry point: JSON 500 on a fatal error
│   └── _*_lib.php          #   shared helpers and PHP twins of the Python engines
├── config/                 # PUBLIC white-label store: instance.json, theme.json, pages/, legal.json,
│                           #   defaults/neutral/
├── marketplace/            # Ed25519-signed plugin catalogue
├── changelog/              # Web platform versions (English since 1.55.0), archive/ for older ones
├── css/                    # Stylesheets
├── js/
│   ├── core/               # Engines and stores (plugin-registry, svr-manager, brick-loader, catalog, i18n…)
│   ├── components/         # UI panels (channel panel, timeline, Studio editor, gallery…)
│   ├── viewers/            # Renderers: volume-viewer, volume-slicer, volume-grid, tracking-overlay, 2d-viewer
│   ├── pages/              # One controller per page (viewer.js is the main one)
│   │   └── admin/          #   the admin tabs (ES modules) + the setup wizard
│   ├── modules/            # Plugins: tools/ channels/ shaders/ studio/
│   ├── migrations/         # Data-update handlers, one per format step (m002 … m006)
│   ├── workers/            # Web Workers
│   └── vendor/             # Self-hosted libraries with SRI (Three.js, Lucide, Plotly)
├── lang/                   # Translations: en, fr, es, nl (drop in a file to add a language)
├── preprocess/             # Python pipeline (see preprocess/README.md)
├── SCRIPTS/                # Imaris tracking-analysis scripts (shipped in the Pipeline pack)
├── tools/                  # Release, plugin, pipeline-pack and conversion tools
├── tests/                  # run_all.py + more than 700 test files (Python, PHP, JS)
├── DOCS/                   # Document library read by the admin Documentation tab; design specs
├── DATA_WEB/               # Generated datasets (gitignored): 3d/  2d/  live/
├── admpan.html             # Admin panel (the one page that uses ES modules)
├── format5.py              # Brick format 5 and 6 engine, shared by the pipeline and data updates
├── dataset_migrations.py   # Data-update engine
├── upload_staging.py       # Browser-import engine
├── dataset_trash.py        # 60-day trash
├── dataset_integrity.py    # Read-only dataset check-up
├── update_channel.py       # Update source (official or a fork), editions, frozen-core spec
├── FORK-RULES.md           # Rules a fork must keep to stay updatable
├── install.php             # One-file installer
├── ed25519_pure.py         # Vendored Ed25519 (stdlib only)
├── dev_server.py           # Recommended server: static files + API + self-updater
├── fast_server.py          # Static-only server, no API
└── LICENCE                 # PolyForm Noncommercial 1.0.0
```

The dataset folders:

```
DATA_WEB/3d/<dataset>/     metadata.json, thumbnail.webp, bricks/, download/ (optional)
DATA_WEB/2d/<dataset>/     one photograph: image.webp + preview.webp, no bricks
DATA_WEB/live/<dataset>/   timelapse: bricks/tNNN/ per timepoint (+ tracks.json when tracked)
```

---

## ⚡ Quick Start

### 1. Run the web client

You need **Python 3.10+**.

```bash
python dev_server.py --port 8080
```

Open <http://localhost:8080>.

- **Developing?** Add `--dev-trust-local` (`start_dev.bat` and `.claude/launch.json` already do). Without it, local plugins are untrusted and do not load. Production hosts are not affected.
- **Static-only server**: `fast_server.py` has no admin API and listens on loopback unless you give a host as its second argument.
- **Windows**: `start.bat` (in the release) finds `py` or `python`, runs `dev_server.py` and opens the browser.

### 2. Deploy on a shared PHP host

No Python needed.

1. Put the single file [`install.php`](install.php) in an **empty** web directory.
2. Open it in a browser.
3. The wizard checks the host, downloads the latest release, **verifies it** (sha256 + Ed25519), extracts it, creates the admin account, then locks itself.

Nothing is written before the archive is verified, and every step can be resumed.

**Supported PHP**: the code is syntax-checked on PHP 7.4 and 8.3, and the full test suite runs on 8.1.

<details>
<summary><b>Troubleshooting — "Cannot reach the GitHub API" on a host that is online</b></summary>

- **Symptom**: every requirement is green but the last banner says *Cannot reach the GitHub API*, often with `error setting certificate file`.
- **Cause**: the host's `php.ini` points `curl.cainfo` or `openssl.cafile` to a CA file that does not exist. cURL stops before opening any connection.
- **Fix, automatic**: the installer looks for a usable CA store in this order:
  1. a `cacert.pem` next to `install.php` (your own override);
  2. the system locations (`/etc/ssl/certs/ca-certificates.crt`…);
  3. its own embedded Mozilla bundle.
- Certificate checking is **never disabled**. The *CA certificates* row shows which store was used.
- After install, the same bundle lives in `api/ca-bundle.pem`, so marketplace and updates keep working.
- If the row still shows `?`, the directory is read-only. Fix the permission, or upload <https://curl.se/ca/cacert.pem> as `cacert.pem`.
- This does not apply to the Python server, which uses the system store.

</details>

<details>
<summary><b>Files created by the platform must stay editable over FTP/SFTP</b></summary>

- **Problem**: on many hosts PHP runs as a different user from your FTP account, so files PHP creates cannot be removed by you.
- **Behaviour**: the platform gives new folders and files the **mode of the web root** (files without execute bits). A `0770` root gives `0770` / `0660`.
- **Secrets** (`api/*.json`) always stay `0600`.
- **Override**: `LUMEN_DIR_MODE` / `LUMEN_FILE_MODE`.
- **Installed before v1.23.0?** Admin → **Security** → *File permissions* → **Repair permissions**. It walks the whole web root (links skipped, up to 200,000 entries). Run it again if the report says the cap was reached.
- PHP cannot change a file's owner. If the mode is not enough, ask the host to run PHP as the site account.

</details>

Adding a dataset by hand: put it in `DATA_WEB/<type>/<name>/`. It shows up on the next page load.

### 3. First-run setup

There is **no default password**. Open `/admpan.html`: a wizard creates the admin account and configures the site.

- The password is stored as a salted **PBKDF2-HMAC-SHA256** hash in `api/admin_credential.json` (gitignored, never served).
- To change it: admin **Security** tab, or `python dev_server.py --set-password`.

### 4. Preprocess a microscopy dataset

The pipeline reads **Imaris `.ims`** files, 3D or 4D.

- **Windows**: `preprocess/run_preprocess.bat` installs a local Python for you. The admin **Pipeline** tab also serves a ready-made pack with a menu.
- **Command line**:

```bash
pip install -r preprocess/requirements.txt

# Process every .ims of a folder into DATA_WEB
python preprocess/run_preprocess.py --input /path/to/raw_ims --output ./DATA_WEB

# Only some files, and also build the download/ bundles
python preprocess/run_preprocess.py --input /path/to/raw --output ./DATA_WEB --only "*E8*" --with-downloads

# Choose the storage format (6 default, 5, 4) and the tracking (auto, off, or a file)
python preprocess/run_preprocess.py --input /path/to/raw --output ./DATA_WEB --format 6 --tracking auto

# Finish a publish that could not complete (dataset busy), without processing again
python preprocess/run_preprocess.py --publish-staged "DATA_WEB/.unpublished_<type>__<folder>"
```

What the runner does: metadata → cleaning and downscaling → thumbnail → bricks → catalogue entry (→ download bundle). A timelapse goes to `DATA_WEB/live/` and gets its tracking attached automatically. To attach a tracking by hand:

```bash
python preprocess/5-tracking_importer.py /path/to/analysis.imaris_track ./DATA_WEB/live/<name>
```

Full reference: [`preprocess/README.md`](preprocess/README.md).

---

## 🎨 White-Label Configuration

Everything the public sees is set from the admin panel and saved in `config/`.

| What | Admin tab | Stored in |
|---|---|---|
| Brand, specimen noun, SEO, footer, navigation | **Identity** | `config/instance.json` |
| Public name of each dataset type | **Data types** | `config/instance.json` → `datasetTypes` |
| Palette, font, corner radius | **Appearance** | `config/theme.json` → `config/theme.css` |
| Custom pages (27 widgets) | **Pages** | `config/pages/<slug>.json` (drafts in `api/page-drafts/`) |
| Page versions, import, export | **Page import / export** | `api/page-versions/<slug>.json` |
| Legal notices | **Legal** | `config/legal.json` |
| Favicon | *(no field)* | `config/instance.json` → `brand.favicon` |

- A fresh install is generic: neutral defaults live in `config/defaults/neutral/`.
- The name of a dataset type is never written in code. It comes from the operator's setting, then from `lang/<code>.json`.
- **Drafts are private**: they live in `api/page-drafts/` (mode `0600`, blocked three ways), so nobody can read unpublished content.

More: [`DOCS/whitelabel/PLAN.md`](DOCS/whitelabel/PLAN.md) (design) and [`DOCS/admin-guide/`](DOCS/admin-guide/) (operator manual).

---

## 🔒 Security & Offline

The public side has no user accounts. The platform is defensive by design and works **fully offline**.

**Offline and content policy**

- **No CDN**: Three.js, Lucide and Plotly are vendored in `js/vendor/` with SRI. The only remote resource is Google Fonts.
- **Strict CSP**: a fresh nonce on every page (`script-src 'self' 'nonce-…'`, no inline styles in elements). Inline handlers use `data-action` instead.
- **No study data leaves the server**, and a malformed `metadata.json` is rejected, not half-loaded.

**Plugins**

- **Default-deny trust**: an operator approval is tied to a content hash. Untrusted plugins are not loaded.
- **Sandbox**: approved third-party UI plugins can run in a null-origin iframe with limited permissions.
- **The trust verdict travels separately** from the plugin's own files, so a plugin cannot grade itself.
- **Quarantine**: a plugin whose `init()` does not finish in 15 s, or that reuses an id, is quarantined.
- **Third-party sources**: a plugin from an added marketplace or an upload is never approved for the operator. Every URL reached for a third party must be https and resolve to public addresses; no redirect is followed. Pictures are checked by hash and magic bytes (never SVG).
- **Edition gate**: a plugin built for another edition (official vs a fork) is refused unless the operator forces it for those exact bytes.

**Releases**

- **Signed**: releases are Ed25519-signed and verified before use. An unsigned build is refused by CI, the updater and the installer.

**Files and requests**

- **Locked folders**: `api/`, `secrets/`, `logs/`, `backups/`, `uploads/` and `.git/` are never served, on every server (Python, Apache, `php -S`).
- **Admin API**: login before every action, CSRF bound to the action, login by POST only, dataset ids validated, lockout per client address.
- **Sessions** last 8 hours and end on every password change.
- **Errors**: bad requests get a 400, internal failures a JSON 500, never a stack trace. On screen, a failure shows one translated sentence; the technical cause goes to the browser console.

**Advanced Studio macros** make no network request, cannot read datasets or server files, and refuse `exec` and `eval`.

Specs: [`DOCS/update-system/`](DOCS/update-system/), [`DOCS/plugin-sandbox/`](DOCS/plugin-sandbox/).

---

## 🔄 Updates & Releases

- **Platform update**: the **Updates** tab runs a staged, health-checked update with automatic rollback. Each version it brings shows its own release notes.
- **Plugin updates**: the same tab lists newer *compatible* plugin versions, with their release notes. Update one by one, or all at once.
- **Data updates**: a separate, resumable process that upgrades datasets to a newer format. It never touches the software.
- **Publish a release**: CI runs all tests, builds the zip, signs it, then publishes. `tools/make_release.py` checks, tags and pushes. Runbook: [`DOCS/update-system/RELEASING.md`](DOCS/update-system/RELEASING.md).
- **Publish a plugin**: `python tools/publish_plugin.py <plugin-dir> --push`, then merge `dev` into `main` (the catalogue is served from `main`). No tag, no platform release.
- **Publish a document**: drop `YYMMDD - IDENTIFIER - LANG.pdf` in `DOCS/`. The admin Documentation tab lists it on the next load.

---

## 🍴 Forks

Lumen3D can be forked **without losing updates**. A fork is a GitHub repository that identifies itself with a `fork.json` (name, repository, official base version, release key, plugin catalogue and its key).

**For an operator**

- *Updates › Update source* probes a fork: its signed release, the plugins it would disable, and whether it kept the **frozen core** untouched compared with the official release it is based on. Every rule the fork broke is shown in red before you switch.
- Switching is a **forced reinstall**, confirmed by typing the fork's name and your password. Files of the previous release that the new one lacks are removed. Your data, configuration and credentials are kept.
- The installed code has an **edition**: `official`, or `fork_<name>`. It is shown as `<version>-fork_<name>` and in `/api/health`.
- **Updates follow the chosen channel; the marketplace follows the installed edition.** A fork has its own signed plugin catalogue.
- Going back to the official platform is one action (*official_switch*), and a switch can be cancelled until it completes.

**For a fork's developer**

- Read [`FORK-RULES.md`](FORK-RULES.md) first. The **frozen core** (whole files and marked regions, listed in `update_channel.py`) must stay byte-identical; core changes are **additive only**; new features go in plugins.
- Every plugin of a fork declares `"edition": "fork_<name>"` and is published to the fork's own catalogue with `tools/publish_plugin.py`, signed with the fork's marketplace key.
- `python tools/check_fork_contract.py` must say *Contract kept* before every commit; it compares the fork with the official release of its base.
- Each release publishes `lumen3d-frozen-<version>.json` and, for a fork, `fork.json`, both covered by the signed `SHA256SUMS`.

---

## 📈 Performance & Telemetry

**Streaming**

- **No decoded-brick cache in JavaScript**: bricks live in the GPU atlas.
- **Compressed packs** are held only while needed, within 192 MiB (whole packs), 64 MiB (byte ranges) and 32 MiB (prefetch).
- **At most four pack downloads at once**, so the page's own requests never queue behind them.
- **GPU budget**: sized automatically before anything is allocated. There is no setting for it.
- **4D cache**: between 128 and 768 MiB. It evicts the frame *farthest ahead of the playhead*, not the least recently used, so playback keeps a contiguous buffer.

**Request discipline.** Some hosts ban an address after a burst of requests, so every loop is paced:

- plugin files are cached for a week, at most 6 are fetched at once, and the Studio loads on first use;
- the Advanced Studio's TIFF reads are limited to 6 per second per host;
- the viewer merges close byte ranges and caps in-flight plane reads;
- the Python server compresses HTML pages.

**Diagnostic switches** (in the viewer address; Compare passes them to its panels):

| Switch | Effect |
|---|---|
| `?perf=1` | small readout: frame time, buffer, render path, cache state |
| `?renderScale=native` or `0.25`–`1` | force the resolution of the fluorescence march |
| `?denseCells=1` | give a dense 3D texture the per-cell maxima (off by default) |
| `?rawCache=0` | turn the fluorescence cache off |

`js/core/perf-telemetry.js` (`PerfTelemetry.start/end/event`) provides in-session timing.

---

## 🌐 Internationalization (i18n)

The language switches at runtime, with no reload. Bundles are in `lang/`: **English** (fallback), **French**, **Spanish**, **Dutch**. All four have the same 2,649 keys and cover the public site and the whole admin panel.

- **Add a language**: drop `lang/<code>.json`. It appears in the switcher (name, flag and text direction come from `LANG_META` in `js/core/i18n.js`). For a static host, run `python tools/gen_lang_manifest.py`.
- **In code**: `I18n.t('dotted.key', {params})`. In HTML, use `data-i18n`, `data-i18n-title`, `data-i18n-placeholder` or `data-i18n-aria`.
- **White-label tokens** such as `{brand}` and `{specimen}` are filled in per language.
- **Plugins** carry their own `lang/<code>.json` and call `ctx.i18n.t('key')`. A language the plugin lacks falls back to its English. List the shipped ones in `plugin.json#i18nLanguages`.
- Numbers and byte units follow the page language.

---

## ⚖️ License

**PolyForm Noncommercial License 1.0.0** (see [LICENCE](LICENCE)).

- **Permitted**: non-commercial research, personal study, evaluation, testing and education.
- **Commercial use, or to add something to the platform**: contact **Morgan CLIMENT** — [morgan.climent@agroparistech.fr](mailto:morgan.climent@agroparistech.fr).
