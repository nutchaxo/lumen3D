# 20. Appendices

::: chapter-intro
- Five **reference** appendices: to be looked things up in, not read in one go.
- **A**: what is where in the code. **B**: what your browser remembers, and the address parameters. **C**: what Lumen3D does not do.
- **D**: all the important figures in one place, with the chapter that explains each. **E**: the history of the versions.
:::

## 20.A Module map

Lumen3D is written in "plain" JavaScript: no framework, no compilation. Each file has **one role** and a name that says it. This appendix is the index, one file per line.

![The families of files. Pages orchestrate, viewers draw, the core lends a hand, workers compute, plugins add tools; the server answers them all.](img-en/ch20/carte-modules.svg){width=100%}

::: analogy
**A restaurant.** The *pages* are the waiters who take your order. The *viewers* are the cooks who draw the dish. The *core* is the pantry, the knives and the work surface. The *workers* are the washing-up, backstage: you do not see it, but nothing would leave the kitchen without it.
:::

### The core: `js/core/` (43 files)

| File | What it does, in plain words | Ch. |
|---|---|---|
| `brick-loader.js` | fetches bricks from the packs, in batches, without downloading the same thing twice | 10 |
| `brick-decode-worker.js` | worker: decodes the WebP images and cuts the mosaics back into bricks | 10 |
| `svr-manager.js` | manages the 3D atlas in graphics memory and its memory budget | 10 |
| `cut-store.js` | reads the format-5 cut copies (`xz/`, `yz/`, `cuts/`) for the Studio | 7, 12 |
| `data-access.js` | `ctx.data`: the exact, lossless voxels for tools that measure | 15 |
| `q30-export.js` | the Download Center's *Download .q30.zip* (format 6 display bricks, as stored) | 12 |
| `ome-zarr-export.js` / `ome-zarr.js` | the OME-Zarr export, built in the browser from the lossless bricks | 12 |
| `cell-max.js` | the maximum of each 8³ cell, for the empty-space skip of the render | 9 |
| `bc-codec.js` / `bc7-codec.js` | GPU compression of the display atlas: BC4/BC5 (in use); BC7, a prototype that is not used | 9, 10 |
| `catalog.js` | loads the list of datasets, filters it, searches it, finds related datasets | 3 |
| `utils.js` | common toolbox: the type vocabulary (3d, 2d, live), dates, 1-2-5 scale bars | 1 |
| `tool-manager.js` | knows which tool is active (navigate, slice, measure) and handles keyboard shortcuts | 12 |
| `volume-source-manager.js` | normalises the description of a dataset's "sources" (bricks, time series) | 10 |
| `time-range.js` | the visible time range of a timelapse: which frames the timeline offers; a malformed range means the whole series | 12, 17 |
| `panel-resources.js` | Compare: shares the machine's graphics memory, processor and network between the panels | 12, 13 |
| `url-state.js` | writes and reads the view state in the address (`#state=`) | 12 |
| `workspace-state.js` | saves and restores the workspace in the browser | 12 |
| `measurement-store.js` | keeps the distances measured during the session in memory | 12 |
| `export-manager.js` | engine of the Download Center: workspace, measurements, metadata, citation | 12 |
| `display-presets.js` | backgrounds of the 3D display: dark, light, paper, transparent, custom | 9 |
| `slice-compositor.js` | recolours a slice from its raw values, for the Studio | 12 |
| `plane-loader.js` / `plane-codec.js` | read the XY planes of format 2 and define their PNG format | 7, 17 |
| `plugin-registry.js` | discovers, loads and plugs in the plugins; builds the toolbar | 15 |
| `plugin-trust.js` | checks a plugin's fingerprint and trust level | 15 |
| `plugin-sandbox.js` | the cage (isolated iframe) of approved third-party plugins | 15 |
| `compat.js` | says whether a plugin is compatible with the platform version | 15 |
| `i18n.js` | translations: English, French, Spanish, Dutch and added languages | 16 |
| `instance-config.js` | reads the site configuration (name, specimen, texts): the "white label" | 16 |
| `theme.js` / `theme-boot.js` | light/dark switch; `theme-boot` applies it before the first paint | 16 |
| `colorblind.js` | eight colour-blindness simulations, applied to the whole page | 16 |
| `page-renderer.js` | draws a page built in the editor (sections, columns, widgets) | 16 |
| `page-templates.js` | default content of the About page | 16 |
| `page-edit-frame.js` | live editing mode of the page editor | 16 |
| `page-vars.js` | variables in page texts (year, date, number of datasets…) | 16 |
| `page-background.js` | animated backgrounds of built pages | 16 |
| `dialog.js` | small choice windows (Confirm / Cancel); Esc = cancel | 16 |
| `ui-actions.js` | handles clicks on the header buttons (the security policy forbids handlers in the HTML) | 19 |
| `font-loader.js` | switches on the Google fonts without delaying the first paint | 19 |
| `perf-telemetry.js` | diagnostic timers, kept locally, never sent | 10 |

### The viewers: `js/viewers/` (5 files)

| File | What it does, in plain words | Ch. |
|---|---|---|
| `volume-viewer.js` | the heart: the 3D scene, ray marching, the camera, captures | 9 |
| `volume-slicer.js` | computes a plane slice (straight or oblique) in the volume | 12 |
| `volume-grid.js` | reference grid, axes gizmo and 3D scale bar | 12 |
| `tracking-overlay.js` | draws the tracked cells of a time-lapse over the volume | 12 |
| `2d-viewer.js` | draws a 2D photograph (zoom, pan, scale) | 12 |

### The components: `js/components/` (5 files)

| File | What it does, in plain words | Ch. |
|---|---|---|
| `channel-panel.js` | the channel panel: colour, window, gamma, opacity | 11 |
| `decomposition-panel.js` | the "Decompose by channel" interface | 12 |
| `studio-editor.js` | the Studio: annotate and export a figure | 12 |
| `timeline.js` | the time strip and the series player | 12 |
| `dataset-gallery.js` | the gallery of images attached to a dataset, with its enlargement | 12 |

### The workers: `js/workers/` (11 files)

A worker is a background employee: it works without blocking the screen (chapter 2).

| File | What it does, in plain words | Ch. |
|---|---|---|
| `gaussian-blur-worker.js` | Gaussian blur of a channel, plane by plane | 11 |
| `plane-decode-worker.js` | decodes the PNG tiles of the XY planes | 7 |
| `studio-plane-worker.js` / `studio-plane-ops.js` | maximum per channel over a thickness; the pure calculations are in `ops` | 12 |
| `pixel-2d-worker.js` / `pixel-ops-2d.js` | display adjustments and staining isolation of a photograph; pure calculations in `ops` | 12 |
| `tracks-load-worker.js` | prepares the cell-tracking tables (32-bit integers) | 12 |
| `upload-worker.js` | sends the files of an import: reading, fingerprint, sending, retries | 17 |
| `migration-worker.js` | runs the units of a format conversion on the browser side | 17 |
| `cut-decode-worker.js` | decodes the cut copies (XZ / YZ rows, cut bricks) for the Studio, several at a time | 7, 12 |
| `ome-zarr-worker.js` | encodes the shards of an OME-Zarr export | 12 |

### The pages: `js/pages/` (11 files)

| File | What it does, in plain words | Ch. |
|---|---|---|
| `viewer.js` | the main page: assembles everything for a 3D volume or a series | 3 |
| `2d.js` | the page for 2D photographs | 12 |
| `explorer.js` | the grid of datasets, its filters and the search | 3 |
| `compare.js` | the Compare page: up to four synchronised panels | 12 |
| `compare-policy.js` | chooses each panel's quality so as to fit a shared budget | 12 |
| `landing.js` | the home page | 3 |
| `about.js` / `legal.js` / `page-view.js` | About, Legal, custom pages | 3, 16 |
| `not-found.js` | the "page not found" page (`404.html`), in the site's colours and language | 18 |
| `admpan.js` | the administration page (starts the `shell` module) | 14 |

### The administration: `js/pages/admin/` (40 files)

| File | What it does, in plain words | Ch. |
|---|---|---|
| `shell.js` / `shared.js` / `bus.js` | the frame (menu, theme, login), the common tools (requests, messages) and the messaging between tabs | 14 |
| `tab-datasets.js`, `dataset-trash.js` | the [Datasets]{.ui} tab: list, editor, orientation, gallery, and the 60-day trash | 14 |
| `tab-upload.js`, `upload-manager.js`, `upload-dock.js` | the [Import]{.ui} tab, its orchestrator and the floating badge | 17 |
| `tab-dataset-updates.js`, `dupd-scan.js`, `migration-runner.js`, `migration-tabs.js` | [Data updates]{.ui}, its scan, its engine (the request governor, the automatic restart), and the coordination between the tabs of one browser | 17 |
| `tab-dataset-integrity.js` | [Data integrity]{.ui}: the read-only check of every dataset | 14 |
| `tab-storage.js` | [Storage]{.ui}: the capacity bar, the cards and the per-dataset table | 14 |
| `tab-dataset-types.js` | [Data types]{.ui}: rename 3d, 2d, live | 16 |
| `tab-branding.js`, `tab-appearance.js`, `theme-contrast.js`, `tab-legal.js` | [Identity]{.ui}, [Appearance]{.ui} (with the readable button colour of the theme), [Legal]{.ui} | 16 |
| `tab-pages.js` + `pages-controls.js`, `pages-translate.js`, `pages-variables.js` | the page editor and its panels | 16 |
| `tab-pages-io.js`, `pages-io-api.js`, `pages-versions.js`, `pages-transfer.js`, `pages-transfer-ui.js` | [Page import / export]{.ui}: the versions of each page, the import check, the export | 14, 16 |
| `tab-plugins.js`, `plugin-market.js`, `plugin-update.js` | [Plugins]{.ui}: the list and the page of each plugin; the marketplaces; what both share (updates, sending a `.zip`, release notes) | 15 |
| `tab-updates.js`, `tab-changelog.js`, `markdown.js` | [Updates]{.ui}, the release-notes page, the Markdown reader | 18 |
| `update-channel.js` | the [Update source]{.ui} card: official repository or a fork | 18 |
| `stale-code.js` | turns the server's answer into the "old server code" banner and its remedy | 18 |
| `tab-pipeline.js`, `tab-docs.js`, `tab-security.js`, `tab-stats.js` | [Pipeline]{.ui}, [Documentation]{.ui}, [Security]{.ui}, [Statistics]{.ui} | 14 |

### Outside `js/`

| File | What it does, in plain words | Ch. |
|---|---|---|
| `dev_server.py` | the Python server: serves the pages and also does the administration work | 2, 18 |
| `api/*.php` and `router.php` | the twin server in PHP, for hosting without Python | 2, 18 |
| `api/_bootstrap.php` | loaded first by every PHP entry point: on an internal failure, a short JSON answer instead of a raw PHP error | 18, 19 |
| `api/_host_functions.php` | stands in for the PHP functions a host has disabled (`link`, `chmod`, `set_time_limit`…) | 18 |
| `api/migrations-cron.php` | what a scheduled task calls to convert datasets with no page open | 17, 18 |
| `api/page-versions.php` | the version history of each page, kept in the private folder `api/page-versions/` (an administration session is required, even to read) | 16 |
| `api/tiff-index.php` | public, reads only the headers: the table of pages and strips of an original TIFF in `download/`, so the Advanced Studio downloads only the slices it needs | 13A, 18 |
| `404.html` | the page shown for an address that does not exist | 18 |
| `fast_server.py` | a fast static server, with no administration (performance tests) | 2 |
| `upload_staging.py` | the import engine (allowlist, journal, validation, publication) | 17 |
| `dataset_migrations.py` | the data-format conversions, Python side | 17 |
| `format5.py` | the shared engine of formats 5 and 6 (levels, compressions, mosaics, packs, cut copies), used by the migrations and by the pipeline | 7, 17 |
| `dataset_integrity.py` / `api/integrity.php` | the read-only check of every dataset (Data integrity tab), on both servers | 14 |
| `tools/convert_dataset.py` | convert a dataset to the latest format on your own computer | 17 |
| `update_channel.py` | the update source and the edition: official or a fork, and the list of what a fork must not modify | 18 |
| `ed25519_pure.py` | Ed25519 signature verifier, in pure Python | 19 |
| `js/migrations/` | the five conversions (`m002` to `m006`) on the browser side, and the speed-test block | 17 |
| `js/modules/` | the plugins: `tools/` (toolbar), `channels/` (channel panel), `shaders/` (render modes), `studio/` (views of the Studio) | 12, 15 |
| `js/modules/tools/graphs/` | the **Graphs** tool: a table of the data on screen, a question (X, Y, how to summarise), a plot; its calculations run in its own worker | 12, 13 |
| `js/modules/studio/advanced-studio/` | the **Advanced Studio**: ImageJ and Fiji commands, stacks, macros, and its own calculation worker. All of it lives in this folder: removing the plugin removes it | 13A, 13B |
| `js/vendor/` | the third-party libraries, hosted locally (Three.js, Lucide, Plotly) | 2 |
| `preprocess/` | the preparation pipeline, in Python | 4 to 8 |
| `tests/`, `tools/` | the test suite (707 files) and the publishing tools | 18 |

## 20.B Browser memories and address parameters

A browser offers several "drawers" where a site can put things. Lumen3D uses **six**. The viewer never stores study data in them; only the Advanced Studio keeps your work on a slice or a stack there, on your computer and nowhere else.

![Six places where a piece of information lives. Five stay on your computer.](img-en/ch20/memoires.svg){width=100%}

::: note
Every access to these drawers is protected: in private browsing, or if storage is blocked, the page works, just without memory (chapter 19). Clearing the site data erases everything below without breaking anything, but it also erases the Advanced Studio's saved work, the folders granted to macros, the installed macros and any Firefox or Safari macro result not yet downloaded (§ B.1b).
:::

### B.1 What this browser remembers (`localStorage`)

| Key | What it keeps |
|---|---|
| `iribhm-theme` | the chosen theme, light or dark |
| `iribhm-lang` | the interface language |
| `iribhm-colorblind` | the colour-blindness simulation filter |
| `iribhm.workspace.<scope>.<id>` | the saved workspace of a dataset (camera, channels, tools), as JSON; `<id>` looks like `3d/Dataset-name` |
| `iribhm.viewer.zScale.<id>` | the display stretch in Z, dataset by dataset |
| `iribhm.viewer.playbackFps` | the preferred playback speed for time series (one for the whole viewer) |
| `iribhm-gallery-dock` | the state of the gallery: open, wide or reduced to a badge |
| `lumen3d.fastLoading` | the [Fast loading]{.ui} switch of a format 6 dataset: `0` = off (lossless bricks); absent or `1` = on (WebP Q30). Shared by every dataset in this browser |
| `lumen3d.gpuContextLosses` | the dates of the last graphics-context losses (8 at most): each loss in the week halves the budget |
| `lumen3d.gpuCompressionFailed` | remembers a recent failure of graphics compression, so it is not tried again at every opening |
| `lumen3d.brickTreeHandoff` | remembers the switch to the brick tree a conversion kept (`bricks.previous`, chapter 17) |
| `lumen3d.renderScale` | a forced scale for the Fluorescence render's first pass, read when the address carries no `?renderScale=` (§ B.3); absent = automatic |
| `lumen3d.ij.prefs` | the Advanced Studio's remembered choices (for example the projection type of [Z Project]{.ui}) and the text of the Macro Editor |
| `lumen3d.ij.measurements` | the columns chosen in the Advanced Studio's [Analyze › Set Measurements…]{.ui} |
| `lumen3d.ij.win.<id>` | the position of each Advanced Studio window |
| `lumen3d.studio.macroPrefs` | the preferences a macro writes with `call("ij.Prefs.set", …)`: 256 at most, 8,192 characters each, 65,536 characters in all (names included) |
| `adm-theme`, `adm-sidebar-collapsed` | theme and collapsed menu of the administration panel |
| `adm-upload-dock-size` | size of the import badge |
| `lumen-dupd-ds-executor`, `lumen-dupd-speedtest`, `lumen-dupd-log` | data conversions: executor chosen per dataset, last speed test, log of the last 20 operations |

::: tip
To bring an over-cautious graphics budget (after several context losses) back to normal, delete `lumen3d.gpuContextLosses` in the browser's tools, or wait a week. The keys `lumen3d.vramBudgetMB` and `lumen3d.gpuCompression` of earlier versions are removed by the viewer as soon as it loads: there is no longer a manual setting for graphics memory.
:::

### B.1b The browser database (IndexedDB) and the private file system

Only the Advanced Studio uses these two larger drawers. Nothing in them is sent to the server, and another computer or another browser does not see them.

| Where | Name | What it keeps |
|---|---|---|
| IndexedDB | `lumen3d-ij` | your Advanced Studio work, step by step (sessions, images, journal): this is what [Resume your work?]{.ui} and [File › Recover…]{.ui} read back (chapter 13A) |
| IndexedDB | `lumen3d-ij-macro` | the folders you granted to macros and their aliases, the settings of the [Files]{.ui} section, the installed and startup macros, the values of `#@` parameters, the Batch and Math settings (chapter 13B) |
| private file system | folder `lumen3d-ij-macro` | the `/tmp/` folder of the macros (one per Studio opening, removed once no page holds it), the changes waiting to be downloaded on Firefox and Safari, and the ZIP being built for them (chapter 13B) |

::: analogy
**A locker at the gym.** The private file system is a locker the browser gives to one site: the site can put files in it and take them out, but you cannot browse it from your computer's file manager, and no other site can open it.
:::

### B.2 What this tab remembers (`sessionStorage`) and the cookie

| Name | Role |
|---|---|
| `lumen_visit` | "the visit has already been counted": one visit counter per session, not per page |
| `lumen_view_<id>` | "this dataset's view has already been counted" (administration previews do not count) |
| `lumenWidgetClip` | clipboard of a widget copied in the page editor |
| `lumen3d.upload.chunkCeiling` | a smaller import block size, kept for the session after the host refused a block as too large (never below 256 KiB) |
| cookie `admpan_token` | the administration session: 8 hours, invisible to scripts (`HttpOnly`). Visitors do not receive one |

### B.3 Address parameters

They go after `?` (for example `viewer.html?id=3d/Embryo-E95-Em2-Pecam1-Sox2&quality=high`).

| Page | Parameter | Meaning |
|---|---|---|
| `viewer.html`, `2d.html` | `id=<type>/<folder>` | the dataset to open |
| `viewer.html` | `quality=` | `preview` (256), `balanced` (512), `high` (1024), `2048x2048`, `4096x4096` or `native`; the forms `512x512`, `1024x1024`, `low`, `medium` are accepted |
| `viewer.html`, `2d.html` | `hideHeader=true` | "no banner" page: this is how a Compare panel embeds it |
| same | `panelIndex=<n>` | number of the panel in Compare |
| same | `mode=admin` | administration preview: the view is **not** counted in the statistics |
| same | `path=<type>/<folder>` or `staging:<type>/<folder>` | with `mode=admin`: open a dataset not yet published |
| `explorer.html` | `type=3d`, `2d` or `live` | pre-ticks the type filter |
| `compare.html` | `add=<id>` (repeatable) | datasets to put in the panels (four at most) |
| `page.html` | `slug=<name>` | the custom page to display |
| `page.html`, `about.html`, `index.html` | `preview=draft` | shows the draft rather than the published version |
| `page.html` | `edit=1` | editing mode (used inside the page editor) |
| `admpan.html` | `editor=<slug>` | opens the page editor alone on that page |
| `admpan.html` | `changelog=1` | the release-notes page, without the panel |
| all view pages | `#state=…` | **the complete view**, compressed; written by itself when you change something, at most once a second |
| `viewer.html` | `panels=<n>` | set by Compare: the number of volume panels, so each one sizes its workers and caches for its share |

::: tech
`#state=` is a JSON compressed (deflate) then written in base64. It can contain camera, channels, tools, measurements and plugin state. Ceilings: 64 KiB written into the address, 2 MiB of text read, 16 MiB once decompressed (protection against "bombs"). A link that is too big or tampered with is ignored. The parameters of a page embedded in Compare are set by Compare itself: `compare.html?perf=1`, `?denseCells=1` or `?rawCache=0` are passed on to every panel; `renderScale` is not.
:::

#### Diagnostic switches (viewer)

Four switches for measuring the render on a device. A visitor never needs them.

| Parameter | Effect |
|---|---|
| `perf=1` | a small green-on-black box at the top left: time between frames, size of the drawing buffer, render path, volume size, number of passes |
| `renderScale=` | forces the scale of the Fluorescence render's first pass: `native` or `1` = full screen resolution, a number above 0 and up to 1 = that fraction (below 0.25 counts as 0.25); any other value is ignored (automatic). Also read from `lumen3d.renderScale` (§ B.1) |
| `denseCells=1` | a volume held as one dense texture also gets the 8³ cell maxima, to skip empty cells (off by default: slower on a desktop card) |
| `rawCache=0` | turns off the cache of the Fluorescence maxima: the classic single pass, for comparison |

## 20.C What Lumen3D does not do

A good tool says what it cannot do. Here are the **deliberate** limits, checked in the code. Since the Advanced Studio (chapter 13A), five of them hold for the viewer only: the Advanced view does that work on a **copy** of a slice or a stack, in your browser, and the published dataset never changes.

![Eight limits. In teal, the four the Advanced view covers on a copy.](img-en/ch20/limites.svg){width=100%}

| Limit | Why, and what to do |
|---|---|
| **No calibrated intensity quantification in the viewer** | The pipeline brings 12 or 16 bits down to 0–255 between an estimated background and signal; the grey levels shown are **relative** (chapters 5 and 11). Where the operator built the download bundles, the Advanced view reads the original TIFF instead: raw intensities, at the TIFF's own bit depth ([File › Open from Library…]{.ui}, [Z Project]{.ui}, chapter 13A). Otherwise, go back to the original Imaris file |
| **No objects thinner than about 3 voxels** | The cleaning removes isolated points and then smooths the background with a median: a point, a thread or a sheet one or two voxels thick is erased, even when bright (chapter 5, § 5.10). Check in the original Imaris file |
| **4 channels displayed at most** | Volumes are loaded into a four-component texture (red, green, blue, alpha). The pipeline writes all the channels; the viewer draws the first four (chapter 11) |
| **No deconvolution, no flat-field correction** | The pipeline subtracts a background and sets a window; it corrects neither the lens blur (point spread function) nor uneven illumination |
| **No segmentation in the viewer** | Cell tracking is **read** from the analysis done in Imaris, never recomputed (chapter 8). The viewer detects nothing; the Advanced view thresholds, segments and counts on a copy (Analyze Particles, Find Maxima, Watershed, 3D Objects Counter, chapter 13A) |
| **Your data is never modified** | The viewer reads the data and does not modify it; blur, window or gamma are **display** settings. The only change of value is the pipeline's 16 → 8-bit reduction (chapter 6). The Advanced view changes the values of a copy held in your browser (filters, image math, type conversion); the dataset on the server stays as it was |
| **No photobleaching compensation in the viewer** | The pipeline **measures** the level per image (chapter 5), but no viewer setting uses it: a fading series is displayed darker. The Graphs tool plots those levels (chapter 12); [Image › Adjust › Bleach Correction]{.ui} corrects a copy of a timelapse stack in the Advanced view (chapter 13A) |
| **Measurements not saved on the server** | They live in memory during the session and in the link or workspace you save (chapter 12). The Advanced view's work is kept in this browser, on this computer (§ 20.B): save a TIFF to keep a file |
| **Region statistics only in the Advanced view** | In the viewer: distances, slices, figures. In the Advanced view: area, mean intensity and the other measurements of a 2D selection ([Analyze › Measure]{.ui}, [ROI Manager…]{.ui}), and the volume and intensity of each object of a stack ([3D Objects Counter]{.ui}, chapter 13A) |
| **A single administration account** | The public has no account; the administrator is unique, protected by a password (chapter 19) |
| **WebGL2 required** | Without 3D textures, bricks cannot be displayed: a message explains it (chapter 19). On a phone, graphics memory limits quality |
| **Inputs: Imaris `.ims` files and TIFF photographs** | Other microscope formats must be converted first; photographs expect the TIFF exported by ImageJ/Fiji from a Leica file (chapter 4). The Advanced view opens TIFF, PNG, JPEG and a few other files from your computer ([File › Open…]{.ui}, or a macro reading a folder you granted), but into the Studio only, never as a dataset of the site (chapters 13A and 13B) |
| **No 2D image pyramid** | A photograph is a single native WebP file with a preview; the old tiled viewer was removed |

::: warning
"Does not do it" does not mean "does it badly". If your scientific question needs one of these functions, do it in the appropriate analysis tool, then use Lumen3D to **show** the result.
:::

## 20.D Key figures of the platform {.page}

All the important constants, gathered. The last column says where the idea is explained.

### D.1 The data

| Constant | Value | Ch. |
|---|---|---|
| Brick | 64³ useful voxels; 66³ stored with a 1-voxel border (formats 4 and 5) | 7 |
| Mosaic of a brick | 9 × 8 slices of 66²: a lossless WebP image of 594 × 528 px | 7 |
| Pack | at most 64 bricks or 16 MiB, in super-blocks of 4 × 4 × 4 bricks | 7 |
| Levels of detail | halved in X and Y; in Z only while vz ≤ 1.5 × vxy | 6, 7 |
| Current data format | **6** (formats 1 to 5 are converted in place; the pipeline writes 6 by default since 0.23.0) | 7, 17 |
| Display copy (format 6) | WebP quality 30 with a dead zone; the lossless copy is kept beside it | 7, 10 |
| XY plane (format 2) | one file per plane; 512 × 512 PNG tiles | 7, 17 |
| Layer projection (format 3) | one maximum-intensity projection per layer of 64 planes | 7 |
| Maximum size accepted | 2²⁰ voxels per axis; 64 channels at most accepted, **4 displayed** | 19 |
| Depth reduction | 16 or 12 bits → 8 bits (the pipeline's only loss) | 5, 6 |
| Visible time range | `{start, end}`: first and last frame a visitor can reach, counted from 0, both included, in the acquisition's own numbers; a malformed or out-of-range value shows the whole series; it never cuts the data | 12, 17 |

### D.2 Background cleaning (pipeline)

| Constant | Value | Ch. |
|---|---|---|
| Background floor `bg_floor` | 99th percentile of the 8 corner cubes | 5 |
| Saturation `sig_max` | 99.9th percentile (of one voxel in 4) | 5 |
| Mask threshold | above 1.1 × `bg_floor` | 5 |
| Mask cleaning | opening, then dilation × 3 | 5 |
| Time series | `sig_max` computed only on the voxels above the background, if there are at least 1,000 | 5 |

### D.3 Streaming and graphics memory

| Constant | Value | Ch. |
|---|---|---|
| Simultaneous brick loads | 24 | 10 |
| Simultaneous pack bodies | 4 | 10 |
| Compressed pack memory kept | 192 MiB (packs) · 64 MiB (ranges) · 32 MiB (prefetch) | 10 |
| Look-ahead | 64 MiB ahead of the decoded brick | 10 |
| Time-outs | 30 s without an answer (download) · 30 s (decoding) | 10, 19 |
| Attempts per brick | 3, waiting 0.5 s then 1 s | 19 |
| Worker replacements | 3 at most, then decoding in the page | 19 |
| Quality 512 | finest level whose longest XY side is ≤ 768 voxels | 10 |
| Quality 1024 | same, ≤ 1,536 voxels | 10 |
| Atlas | up to 8 pages | 10 |
| Graphics budget: card recognised by name | 60 % of its dedicated memory, at least 1 GiB, never more than the card's memory minus 2 GiB, at most 16 GiB | 10 |
| Graphics budget: software rendering | 256 MiB | 10 |
| Graphics budget: integrated card (not recognised) | 0.5 · 1 · 2 GiB depending on the device's memory | 10 |
| Graphics budget: discrete card (not recognised) | 3 or 4 GiB | 10 |
| Graphics budget: unknown | 1 or 2 GiB | 10 |
| Graphics context loss | budget ÷ 2 per loss in the week (floor 256 MiB) | 19 |
| Safeguard | 3 losses within 120 s: no more automatic reload | 19 |
| Compare: panels | 4 at most; 180 s for a panel to settle | 12 |
| Compare: graphics memory | all panels together: 70 % of the smallest budget a panel would allow itself alone, between 192 MiB and 6 GiB (1.5 GiB only if no panel reports one, an older page); each panel: its atlas × 1.15 plus an equal share of the rest, at least 128 MiB | 12, 13 |
| Compare: processor and network | decode workers, simultaneous loads, pack bodies in flight and pack memory divided by the number of volume panels | 13 |

### D.4 Rendering

| Constant | Value | Ch. |
|---|---|---|
| Samples per ray (at rest) | `clamp(6·10⁹ / pixels, 256, 4096)` | 9 |
| Fluorescence: first pass (maxima) | about 2 screen pixels per voxel; scale 0.25 to 1 of the screen, in steps of 1/16; captures always at full resolution | 9 |
| Image resolution | full canvas resolution, moving as at rest (the Fluorescence mode's first pass may be coarser, see below); no adaptive quality while dragging any more (v1.74.0) | 9 |
| Resting frame too slow | beyond 200 ms, the sample ceiling is reduced | 9 |
| Windows safeguard (TDR) | a graphics computation of more than about 2 s resets the card | 9 |

### D.5 Security and access

| Constant | Value | Ch. |
|---|---|---|
| Password | at least 8 characters; salted PBKDF2-HMAC-SHA256, round count set by the server | 19 |
| Login failures | 10 in 15 minutes from one address → 15-minute block; global ceiling of 200 per window | 19 |
| Administration session | 8 hours; closed at every password change | 19 |
| `#state=` link | 64 KiB written · 2 MiB read · 16 MiB decompressed | 12, 20.B |
| A dataset's gallery | 40 images, 8 MiB each | 14 |
| Visit counters | per address: 60 in a burst then 1 per second; global: 600 then 20 per second; 4,096 slots | 19 |

### D.6 Import, conversions and updates

| Constant | Value | Ch. |
|---|---|---|
| Import chunk | 8 MiB (between 256 KiB and 16 MiB); 4 sends in parallel | 17 |
| Attempts per chunk | 6, wait of 1 s doubled up to 30 s; network probe 2 s to 15 s | 19 |
| Import request time-out | at least 60 s (down to 50 KB/s at the floor) | 17 |
| Request governor (conversions) | 6 in flight, 0.5 to 6 per second (starting at 4), pause of 5 s to 60 s | 17 |
| Bricks read per request | 128 | 17 |
| Body of a conversion unit | 32 MiB at most (PHP hosts) | 17 |
| Conversion unit | a layer of 64 planes × one channel × one 512² tile (8 × 8 bricks) | 17 |
| Conversion workers (browser) | up to 4; 2 below 8 GB of device memory; never more than half the processor cores; 2 units per worker | 17 |
| Automatic restart of a failed job | after 10 s, 30 s, 1 min, 2 min, 5 min; stops after 5 failures in a row with no new unit | 17 |
| Health probe after update (Python) | about 30 s | 18 |
| Plugins in the official marketplace | 30 (24 tools, 2 channel controls, 3 render modes, 1 Studio view) | 15 |
| Marketplaces | the official one and up to 20 added | 15 |
| Plugin package (marketplace or `.zip` sent) | 8 MiB at most; 500 files and 24 MiB once unpacked | 15 |
| Pictures of a plugin | 12 of 512 KiB at most, a logo of 128 KiB at most, 12 Description sections | 15 |
| Background conversion | a visit in the last 20 minutes = active; 9 minutes per cron visit, 25 s per call of the address; set aside after 2 kills in a row; listed for 7 days once finished | 17, 18 |
| Scan of the Data updates tab | 1 to 16 datasets per request | 17 |
| Versions kept per page | 50 | 16 |
| Test files | 707 (one process per file) | 18 |

### D.7 Analysis tools

| Constant | Value | Ch. |
|---|---|---|
| Advanced Studio memory | a quarter of the device memory the browser reports, between 512 MiB and 2 GiB; 1 GiB when the browser does not say. Images, undo copies and caches share it | 13A |
| Original TIFF streamed to the Advanced Studio | at most 6 requests per second per host (bursts of 6) | 13A, 18 |
| Graphs: volume read | the finest level with at most 6 million voxels and 18 million voxels × channels, lossless | 12 |
| Graphs: photograph read | at most 2 million pixels | 12 |
| Graphs: drawing | 24 curves at most; 20,000 points at most in a scatter plot; 2 to 400 bins | 12 |

## 20.E Versions and history {.page}

The web platform and the preparation pipeline are two pieces of software, with **two independent numbers**. Each version has a note, `changelog/changelog_X.Y.Z.md` for the platform and `preprocess/changelog/` for the pipeline.

![The main milestones of the platform and the pipeline.](img-en/ch20/chronologie.svg){width=100%}

::::: cols-wide-left
:::: col
::: note
The platform version exists only in the **name of the latest notes file**: to move to a new version, a note is added. The Python server's version (`dev_server.py`) is a third number, separate and older: it tracks the server tool, not the platform.
:::
::::
:::: col
::: remember
Current version of this document: platform **1.101.3**, pipeline **0.23.3**, data format **6**.
:::
::::
:::::

### E.1 Web platform

| Version | What it brings |
|---|---|
| 1.3 – 1.4 | Download Center as a file explorer; complete redesign of the administration panel |
| **1.5** | **First public release on GitHub**: safe update by folder swap with rollback, health probe, one-file installer, plugin ↔ platform compatibility |
| 1.6 | Isolation of third-party plugins: trust, sandbox, strict security policy, libraries hosted locally |
| 1.7 | Signed releases (Ed25519), security policy on PHP hosts too, sandbox hardening |
| 1.8 – 1.13 | White label: site configuration, first-run wizard, signed plugin catalogue (1.12), sections → columns → widgets page editor (1.13) |
| 1.14 | Update of PHP hosts (1.14.2) |
| 1.25 | The About page becomes an editable page |
| 1.31 | Cell tracking is finally drawn in the viewer |
| 1.43 – 1.44 | Import of a dataset from the browser, in tiers and resumable; Pipeline pack downloadable like a release |
| 1.45 – 1.49 | Image gallery per dataset; 2D photograph viewer (1.47) |
| 1.51 | A single type vocabulary: `3d`, `2d`, `live` |
| 1.53 – 1.54 | Cell tracking becomes a layer of a series (1.53); Compare drives the real pages (1.54) |
| 1.55 – 1.56 | Camera poses and Z-stack browser; 3D view export, annotation rotation, channel recolouring in the Studio |
| **1.57** | "Audit wave": streaming rewritten in batches, graphics-memory budget, signed release and mandatory test suite at every publication |
| **1.58** | Data updates: in-place conversion of a dataset to format 2 |
| **1.59** | Formats 3 and 4 (v3 bricks with border, `index.bin`, detail on zoom); executor chosen per dataset and speed test (1.59.1); request governor (1.59.2); eight times fewer requests (1.59.3) |
| 1.60 – 1.62 | Graphics compression of timelapses (1.60); 60-day trash for deleted datasets (1.62); import / export of pages (1.61) |
| **1.63 – 1.65** | **Format 5**: the resolution × compression matrix, the cut copies, lossless access for tools (`ctx.data`), a "lossless" choice on every export (1.64); conversion in the browser on any host, import of a v5 tree, local conversion tool (1.65) |
| 1.66 – 1.67 | OME-Zarr export of the lossless voxels (1.66); a GPU memory setting (gone since 1.73.2), lossless once the view rests (1.67) |
| 1.68 – 1.69 | Up to four conversion workers and batched requests (1.68); the **Storage** tab, progress from 0 %, the size kept on each row (1.69) |
| 1.69.2 – 1.70 | One tab per dataset, a shared request quota (1.69.2); **format 6**: WebP Q30 display, the lossless copy beside it, the in-place migration m006, Q30 download, lossless exports (1.70) |
| 1.71 – 1.72 | GPU compression for every volume and a split atlas for three channels without RGTC (1.71); the zoom detail and the refinement at rest are removed (1.72) |
| **1.73** | The **Data integrity** tab (1.73.0, with its recheck and fix advice); the GPU memory is detected, not chosen, and the **Fast loading** switch arrives (1.73.2); Channel Split: red capture frame and framed export (1.73.8 – 1.73.9) |
| 1.74 – 1.76 | Empty-space skipping per 8³ cell (1.74); the Fluorescence mode no longer marches again on a display change (1.75); two measured studies of the render and of compression that were not built into the viewer (1.76) |
| 1.77 – 1.79 | A faster Fluorescence mode: maxima marched at about 2 pixels per voxel, recoloured at screen resolution (1.77 – 1.78); stability release: translated error messages ending in a Retry, a "page not found" page, complete Dutch (1.79) |
| **1.80** | **Graphs**: a live graph of the data on screen, on the viewer, the 2D page and Compare |
| 1.81 – 1.82 | Compare panels share the machine's graphics memory, processor and network, and the [Display]{.ui} sync (1.81); a timelapse figure in the Studio stays on its frame (1.82) |
| **1.83** | The **Advanced Studio**: ImageJ inside the Studio, as a second view ([Simple]{.ui} / [Advanced]{.ui}); new plugin destination `studio` |
| 1.84 | Thirty more ImageJ tools (1.84.0); the server detects code older than its files and says how to fix it (1.84.1 – 1.84.3) |
| 1.85 – 1.86 | Graphs: intensity along a measurement line (1.85); [Open from Library]{.ui}, original TIFFs read slice by slice, the first Fiji tools (1.86) |
| **1.87** | Up to 50 **versions** per page and the **Page import / export** tab; far fewer requests when the viewer opens (1.87.1) |
| **1.88** | Image **stacks** in the Advanced Studio: channels × slices × frames |
| **1.89 – 1.91** | ImageJ **macros**: the language (1.89), your own files through granted folders (1.90), the Recorder, `#@` parameters, installed macros, Batch and Math (1.91) |
| **1.92** | The **visible time range** of a timelapse, and a larger timeline |
| 1.93 | Stability release after a full audit: 367 fixes, no new feature |
| 1.94 – 1.96 | The whole macro language (1.94); the missing ImageJ and Fiji commands but two: 3D filters, Orthogonal Views, Fiji lookup tables, Bleach Correction… (1.95); stability release of the Advanced Studio (1.96.0); each image loads in its own window, several at once (1.96.2) |
| **1.97** | A single [Plugins]{.ui} tab: a page per plugin, the **marketplace** inside it, other marketplaces, sending a custom `.zip`, release notes of each plugin |
| **1.98** | **Update source**: follow a fork, analysed first, and come back to the official platform; editions of the platform and of plugins |
| 1.99 | Plugins present themselves: logo, captioned pictures, Description |
| 1.100 | The Data updates tab scans in front of you, with a real progress bar (1.100.0); interrupted updates named and resumed (1.100.1); the version history of every plugin (1.100.2) |
| **1.101** | A PHP host converts to formats 5 and 6 itself, and any server can convert **in the background** (1.101.0); every failure is explained (1.101.1 – 1.101.2); hosts that disable PHP functions (1.101.3) |

### E.2 Preparation pipeline

| Version | What it brings |
|---|---|
| 0.12 – 0.13 | Otsu threshold abandoned (0.12.0); background estimated by corner percentile and mask-based denoising (0.12.13 to 0.13.0) |
| 0.14 | Standalone one-file launcher |
| 0.15 – 0.16 | True 4D series; cell tracking attached automatically |
| 0.17 – 0.18 | Photograph importer; new type vocabulary |
| 0.19 | "All or nothing" publication in a staging area, with recovery after interruption |
| 0.20 | XY planes written directly (format 2) |
| 0.21 | Format 4 written directly, byte-identical to the conversion; exact skipping of empty space |
| 0.22 | Format 5 on request (`--format 5`), byte-identical to the m005 conversion |
| **0.23** | **Format 6 by default** (`--format 6`): the WebP Q30 display copy beside the lossless one |
| 0.23.1 – 0.23.3 | Formats 5 and 6 built without a throwaway format-4 pass; bleaching levels ranked over the signal (`signalBasis`); `--publish-staged` when the web server still holds the files; a tight stabilised display box (0.23.1). The visible time range kept on re-processing, the download TIFF on the first visible frame (0.23.2). Cell tracking no longer skipped by the downloadable pack (0.23.3) |
