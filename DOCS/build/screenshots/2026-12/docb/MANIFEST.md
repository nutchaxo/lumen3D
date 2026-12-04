# Captures of 2026-12 (platform 1.96.1, Advanced Studio plugin 1.8.2), part docb: chapter 13A, DOC-17 to DOC-28

Instance: the shared demo copy, served by `python dev_server.py --port 8143 --dev-trust-local` (software WebGL), Chromium via Playwright, viewport 1600 x 950, dark theme. Datasets: `3d/F6TEST-E85` ("Demo embryo E8.5 (format 6)", 3 channels DAPI / GFP / Pecam1, level 512) and `live/Demo-Lumen3D-E85-Em1-30min-2ch-4tp` (96 x 96 x 24, 2 channels, 4 time points). Preparation P3 done: the download folder of the live demo now holds the TIFF (`Demo-Lumen3D-E85-Em1-30min-2ch-4tp.tif`, 16-bit, one frame, 0.7 MB) and the two MIP PNG, built with `tools/build_download_bundles.py --no-ims --no-archive` (so no `.ims` link and no `_web.zip` were added).

Files: `DOCS/documentation/img-en/ch13a/<file>` (English) and `DOCS/documentation/img/ch13a/<file>` (French), PNG, 1600 px wide (z-project.png 1176 px). 12 files per language, 24 in all. Labels below are the on-screen text in English, then French when it differs.

Common state of the F6TEST figure: Studio from the Z-stack browser, *Advanced*, Z Project dialog accepted with Max Intensity at 512 x 512 (Stack (no projection) for pile / orthogonal views / Process Stack).

## vue-avancee.png (DOC-17), F6TEST, Max Intensity 512, Brightness/Contrast open

| n | what it shows |
|---|---|
| 1 | Menu bar: File, Edit, Image, Process, Analyze, Plugins, Window, Help (Fichier, Édition, Image, Traitement, Analyse, Plugins, Fenêtre, Aide) |
| 2 | Tool bar (rectangle, oval, polygon, freehand, line, polyline, angle, point, wand, zoom, hand) |
| 3 | Image tab strip: name `Demo embryo …`, zoom 100 %, minimise, pop out, close; the line under it is the subtitle `c:1/3; 2485.69×2485.69 µm (512×512); 8-bit; 768K` |
| 4 | Channel bar: `c: all` (`c: tous`) and its slider |
| 5 | Status bar: `x=256, y=278 (1243, 1350 µm), value=75,65,18` (the pointer is over the image) |
| 6 | Brightness/Contrast window (Luminosité/Contraste): histogram, Minimum, Maximum, Brightness, Contrast, Auto, Reset, Set…, Apply (Auto, Réinitialiser, Définir…, Appliquer) |

## z-project.png (DOC-18), montage of two captures of the Z Project… dialog

Left half: F6TEST (Resolution row). Right half: live demo, stabilisation switched off (Source row, the TIFF being found).

| n | what it shows |
|---|---|
| 1 | Start slice / Stop slice (Première coupe / Dernière coupe): 1 and 72 on F6TEST, 1 and 24 on the live demo |
| 2 | Projection type (Type de projection): Max Intensity (Intensité maximale) |
| 3 | Resolution (Résolution), left half only: `512 × 512 px, 3 ch — 1 MB (8-bit) / 3 MB (32-bit)` (`… 3 c …` in French) |
| 4 | Source, right half only: `Original TIFF — raw, no background subtraction, 16-bit, 96 × 96 × 24, 1 MB, from .ims resolution level 0` (TIFF d'origine — brut, sans soustraction …) |
| 5 | Process channels separately (Traiter les canaux séparément) |

## pile.png (DOC-19), F6TEST, Stack (no projection), 3 channels, 72 slices, slice 31

| n | what it shows |
|---|---|
| 1 | Subtitle `c:1/3 z:31/72; 2485.69×2485.69 µm (512×512); 8-bit; 54MB` |
| 2 | Channel bar on `c: all` (`c: tous`) |
| 3 | z slider with its count `31/72` |
| 4 | Play button of the z slider (to the left of it, label `z`) |
| 5 | Status-bar read-out with one value per channel: `x=246, y=270 (1194, 1311 µm), z=166.08 (30), value=32,20,13` |

## seuil.png (DOC-20), F6TEST, Max Intensity, Threshold window, red overlay

| n | what it shows |
|---|---|
| 1 | Method drop-down, `Default` (stays `Default` in French) |
| 2 | Lower / Upper sliders (Bas / Haut), range `114 – 255` |
| 3 | Red overlay on the image (the thresholded pixels), colour drop-down `Red` (`Rouge`) |
| 4 | Apply (Appliquer) |

## resultats-roi.png (DOC-21), F6TEST, Max Intensity, three oval selections, Multi Measure

Multi Measure run with *Measure all 3 channels* and *One row per channel* ticked, *Append results* off.

| n | what it shows |
|---|---|
| 1 | ROI Manager window (Gestionnaire de ROI…) with its three items `0126-0226`, `0321-0191`, `0281-0361`, *Show All* (Tout afficher) and *Labels* (Étiquettes) ticked |
| 2 | Results table (Résultats): one row per channel, then AREA1 MEAN1 MIN1 MAX1 … AREA3 MEAN3 MIN3 MAX3 (one group of columns per selection) |
| 3 | Row-number column and `CH` column (the channel of each row). There is no `Slice` column: the image is a single plane |

## coloc.png (DOC-22), F6TEST, Max Intensity, Analyze › Colocalization, channel 2 (GFP) × channel 3 (Pecam1), Costes automatic

The table is scrolled to its right end (the left columns, images, channels, Pearson, M1/M2/tM1/tM2, are out of view).

| n | what it shows |
|---|---|
| 1 | Results table window `Colocalization: <image> × <image>` (`Colocalisation : …`), headers in capitals in both languages |
| 2 | 2D histogram of the two channels with the regression line, in the `Colocalization histogram: …` window (`Histogramme de colocalisation : …`) |
| 3 | Threshold columns: `T1 = 7`, `T2 = 1.3722`, `PIXELS ABOVE T1 AND T2 = 99394`, `ORTHOGONAL SLOPE`, `ORTHOGONAL INTERCEPT`, `THRESHOLDS = Costes (ok)` |

## bibliotheque.png (DOC-23), File › Open from Library…, live demo selected

| n | what it shows |
|---|---|
| 1 | Search field `Search datasets` (`Rechercher un jeu de données`) |
| 2 | Type chips 3D, 2D, Live |
| 3 | `TIFF` badge on the live demo card (the badge appears once the card has been selected and its folder read) |
| 4 | `On screen` (`À l'écran`) mark on the F6TEST card |
| 5 | Mode choice `Z-stack (projection)` / `Oblique plane` (`Pile en z (projection)` / `Plan oblique`) |
| 6 | Result line `Result: 96 × 96, 2 channel(s), 16-bit, 0.0 MB in memory. Reads about 0.7 MB of the TIFF (24 plane(s)).` (`Résultat : …`) |
| 7 | `Open` (`Ouvrir`) |

## canaux-separes.png (DOC-24), F6TEST, Max Intensity, Process channels separately

State: composite + `C1-…`, `C2-…`, `C3-…` views in a 2 × 2 grid; `C3-…` minimised into the dock; the tab of `C2-…` is being dragged (mouse held down) over the left half of the `C1-…` group, whose drop zone is lit.

| n | what it shows |
|---|---|
| 1 | The composite image (group at top left, with its `c:` channel slider) |
| 2 | A channel view (`C2-…`, group now spanning the bottom row after the move started). The `C1-…` view is under the lit drop zone; `C3-…` is in the dock |
| 3 | The drop zone (blue-green rectangle over the left half of the target group), with the tab label following the pointer |
| 4 | The dock (Minimised images, Images réduites) holding the chip `C3-Demo embryo E8.5 (f…` |

## vues-orthogonales.png (DOC-25), F6TEST, Stack, Image › Stacks › Orthogonal Views

| n | what it shows |
|---|---|
| 1 | XY view (the stack, left) |
| 2 | XZ view, tab `XZ 256`, `2485.69×398.10 µm (512×82); RGB; 164K` |
| 3 | YZ view, tab `YZ 256`, `398.10×2485.69 µm (82×512); RGB; 164K` |
| 4 | The crosshair (yellow lines) and its centre, drawn in the three views |

## code-couleur-temporel.png (DOC-26, optional), live demo, TIFF source, Stack, Image › Hyperstacks › Temporal-Color Code

No callouts. The result `MAX_colored` (zoom 400 %, 96 × 96, RGB) with the `color time scale` image in the third tab. The dialog was accepted with its default settings (the scale bar image was created, so *Create Time Color Scale Bar* was on). What is colour-coded is the z dimension of the stack (the figure holds one time point).

## reprendre.png (DOC-27), same figure reopened after an edit (a Gaussian Blur was applied, then a new page opened in the same browser context)

| n | what it shows |
|---|---|
| 1 | `Resume the saved work` (`Reprendre le travail enregistré`) |
| 2 | `Start again from the data` (`Repartir des données`); the dialog also has `Cancel` (`Annuler`) |

The dialog reads "Work on this figure was saved in this browser on 02/12/2026 hh:mm:ss." (date of the capture, `Un travail sur cette figure a été enregistré dans ce navigateur le …`).

## traiter-pile.png (DOC-28, optional), Process › Filters › Gaussian Blur…, stack of F6TEST, one channel shown

No callouts, cropped to the question: title `Process Stack?` (`Traiter la pile ?`), `Process all 216 images?` (3 channels × 72 slices; `Traiter les 216 images ?`), buttons Yes / No / Cancel (Oui / Non / Annuler). The capture was taken with the channel slider on channel 1 (the question is not asked while the composite is shown, see below).

## Differences from the plan

- DOC-17: callout 7 (Simple / Advanced switch) is not drawn: the switch of the Studio header is not on screen in the Advanced view (the way back is File › Back to Simple view / Retour à la vue Simple). The callouts 1 to 6 are drawn. The channel bar (4) is the `c:` slider; the status bar (5) shows the pointer read-out. The B&C window was moved to the right so that it does not hide the image tab.
- DOC-18: the plan wanted a "too large" row in the Resolution list and the Source row in one dialog. A dialog has either Resolution (no TIFF for the dataset) or Source (a TIFF found), never both, and the demo has no "too large for this device" level. The file is therefore a montage of two real dialogs (F6TEST for Resolution, live demo for Source); the "too large" row is not shown. The Advanced view is only offered on the live demo with *Stabilisation* off (with it on, the Studio answers "The Advanced view is not available for this figure"), so the capture switched it off first.
- DOC-19: the `z` slider is a row of the stack bar with a play button on its left; the "z slider + count" callout covers the whole row.
- DOC-20: the Threshold window has no separate overlay control: the overlay is the red colour of the image (callout 3 is the image), the colour drop-down is `Red`.
- DOC-21: the Results table of Multi Measure is laid out as one row per channel and one group of columns per selection (AREA1 … MAX3), with a `CH` column only; there is no `Slice` column on a single plane. The ROI labels ticked in the manager are not visible on the ovals in the capture.
- DOC-22: the plan said channel 1 versus 2. DAPI × GFP gives "Costes threshold not found (the channels are not positively correlated)" on this data (thresholds empty), so the capture uses channel 2 × channel 3 (GFP × Pecam1), where Costes succeeds. The table is scrolled right so that the threshold columns are visible.
- DOC-23: the TIFF badge shows only after the live card has been selected.
- DOC-24: the layout reflows when a tab is dragged (the `C2-…` group spans the bottom row), and the minimised image is `C3-…`.
- DOC-26: the colour-coded image is in the tab `MAX_colored`, not in the active tab at the end of the command; the capture activates it and zooms to 400 %.
- DOC-28: the question "Process Stack?" is asked only when the image is not shown as a composite: with all channels shown (composite), Gaussian Blur runs on every plane of every channel without a question (code `planesFor` in `ij-app.js`).
- All captures are 1600 px wide as shot; none exceeds the limit. The plugin's `Demo embryo` image tab names are truncated by the product (`Demo embryo …`).

## Not done

- Nothing skipped: all twelve ids (including the optional DOC-26 and DOC-28) exist in both languages.
- Not shown, for the reasons above: the "too large" Resolution row (DOC-18), the Simple / Advanced switch (DOC-17 callout 7), a Slice column (DOC-21).

## Product problems seen

- Colocalization (`ij-cmds-coloc.js` / results): the Results table headers are English and in capitals in the French interface (`THRESHOLDS`, `PIXELS ABOVE T1 AND T2`, `ORTHOGONAL SLOPE`, …); the table is about 4400 px wide in a 1140 px window, so T1/T2/thresholds are off screen until the table is scrolled; the histogram window is much wider than its 360 × 220 canvas, and its title and axis labels are cut inside the canvas (long image names).
- Threshold window: the method drop-down shows `Default` untranslated in French while the colour is translated (`Rouge`).
- Open from Library: sizes use `MB` and a decimal point in French (`0.7 MB`, `0.0 MB`), where the Z Project dialog says `Mo`.
- Results window (French): the explanatory line wraps and the window grows; at the default cascade position it can run below the bottom of a 950 px high page.
- Advanced view on a timelapse with stabilisation on is refused with a generic message ("not available for this figure"); the reason (warped plane) is not said.
- Temporal-Color Code on a figure of one time point colour-codes z and names the result `MAX_colored` (an ImageJ name, English in French).
