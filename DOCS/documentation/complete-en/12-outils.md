# 12. The tools, one by one

::: chapter-intro
- This chapter is the **user manual** for every button of the viewer, the Compare page, the **Graphs** tool, the timeline and the 2D page.
- Each tool follows the same plan: **what it is for**, **how to use it**, **what it really does** (in plain words) and **its limits**. The Studio's [Advanced]{.ui} view (ImageJ inside the Studio) has its own chapters, 13A and 13B.
- Every screenshot shows the **demo dataset** (synthetic embryos generated for this documentation, not real laboratory data).
:::

## 12.1 The toolbar at a glance

Hover over a button and a tooltip gives its name. The bar is arranged in **five groups** (Tools, Export, Visuals, Layouts, Help). When the window is narrow or the title very long, the bar folds behind the ☰ button.

![The viewer toolbar, numbered (demo dataset).](img-en/ch12/barre-outils.png){.shot width=92%}

:::::: cols
::::: col
::: legend
| n | what it is |
|---|---|
| 1 | [Navigate]{.ui} (<kbd>V</kbd> or <kbd>Esc</kbd>) |
| 2 | [Slice through volume]{.ui} (<kbd>C</kbd>) |
| 3 | [Measure distance]{.ui} (<kbd>M</kbd>) |
| 4 | [Graphs]{.ui} (§ 12.9) |
| 5 | [Download Center]{.ui} |
| 6 | "Sandboxed" capture (demonstration plugin) |
| 7 | [Screenshot]{.ui} |
| 8 | [Toggle Grid (None / Normal / Fine)]{.ui} |
| 9 | [Toggle Axes]{.ui} |
| 10 | [Toggle Orientation Axes]{.ui} |
| 11 | [Hide / Show 3D Volume (keep projections)]{.ui} |
| 12 | [Chunk debug (brick boundaries)]{.ui} |
:::
:::::
::::: col
::: legend
| n | what it is |
|---|---|
| 13 | [Presentation mode]{.ui} |
| 14 | [Decompose by channel]{.ui} |
| 15 | [Z-Stack Browser]{.ui} |
| 16 | [Help and methods]{.ui}: the About page |
| 17 | [Colorblind filters]{.ui} |
| 18 | [Toggle theme]{.ui} (light / dark) |
| 19 | [Center sample]{.ui} |
| 20 | [Reset View]{.ui} |
| 21 | [Export the 3D view as PNG]{.ui} |
| 22 | [Reset the workspace (view, tools, measurements)]{.ui} |
| 23 | The [Channels]{.ui} panel (see chapter 11) |
:::
:::::
::::::

::: note
**Your toolbar may look different.** The tools are *plugins* that the administrator installs from the marketplace (chapter 15). Chunk debug, the "sandboxed" capture and the 2D tools are optional. The cell-tracking tools appear only on a tracked time series.
:::

### I want to… → I use…

| I want to… | I use… | Shortcut |
|---|---|---|
| Measure a distance in µm | [Measure distance]{.ui} | <kbd>M</kbd> |
| See a slice, even an oblique one | [Slice through volume]{.ui} | <kbd>C</kbd> |
| Page through the planes one by one | [Z-Stack Browser]{.ui} | — |
| Know where the front of the embryo is | [Toggle Orientation Axes]{.ui} | — |
| An annotated figure for a paper | The Studio (§ 12.7) | — |
| Analyse a slice like in Fiji | The Studio's [Advanced]{.ui} view (chapter 13A) | — |
| Plot intensities or cell metrics | [Graphs]{.ui} (§ 12.9) | — |
| A very large or transparent 3D image | [Export the 3D view as PNG]{.ui} | — |
| A quick screen capture | [Screenshot]{.ui} | — |
| One panel per channel | [Decompose by channel]{.ui} | — |
| Get the original file | [Download Center]{.ui} | — |
| Compare two embryos | The Compare page (§ 12.8) | — |
| Follow cells over time | The five tracking tools (§ 12.10) | <kbd>I</kbd>, <kbd>D</kbd> |
| Share what I am seeing | Copy the page address (§ 12.12) | — |

## 12.2 Measuring a distance

::: tldr
- **What it is for**: finding, in micrometres, the distance between two points of the volume.
- The point is not dropped "at random": it lands on **the first bright structure** under your cursor.
- A click in empty space is **refused**.
:::

![Two points (1, 2), the segment and the list of measurements. Demo dataset, 204.8 µm.](img-en/ch12/mesure-distance.png){.shot width=88%}

::: legend
| n | what it is |
|---|---|
| 1, 2 | Points A and B, placed by your two clicks |
| 3 | The list: colour, editable name, value, eye (hide), bin |
| 4 | [3D values]{.ui} checkbox: shows or hides the label in the view, with its size slider |
| 5 | The instruction of the [Distance Measurement]{.ui} panel |
:::

::: steps
1. Press <kbd>M</kbd> (or click the ruler). The [Distance Measurement]{.ui} panel opens.
2. Click point A on a **visible** part of the specimen.
3. Click point B: the distance and the Z difference are displayed, and a coloured segment appears.
4. A third click starts a new measurement. Drag to rotate the embryo without placing a point.
:::

### How the point is found

The viewer keeps **no copy** of the volume in main memory: it asks the graphics card. For your click it redraws a mini-render of **a single pixel** with exactly the same settings as the screen (window, gamma, channels switched on, cropping).

![The measured point is the first structure that reaches 55% of the displayed maximum.](img-en/ch12/pick.svg){width=85%}

::: tech
Two passes along the ray. Pass 1: the displayed maximum `m`. Pass 2: the first point where the displayed value reaches `max(0.02, 0.55 × m)`, interpolated between the two samples on either side of the threshold. The 0.02 floor stops the viewer from "measuring" noise when everything is almost black. Consequence: **switching a channel off or changing its window moves the point** (you measure what you see).
:::

::: warning
A click with no structure beneath it (black background) is **refused**: [No structure under the cursor: click on a visible part of the specimen.]{.ui} Without physical calibration in the metadata, the measurement is refused too. On a **wall of the grid** (§ 12.5), the point is placed on the wall, not on the specimen.
:::

### The calculation, with real numbers

The normalised coordinates (0 to 1) are converted to micrometres with the physical size of the volume (number of voxels × voxel size). Then, on the **physical** coordinates:

`d = √( (Δx)² + (Δy)² + (Δz)² )`

::: note
**On a format 6 dataset**, the point is found on the picture on screen, which is the WebP Q30 display copy by default. The **distance** itself is computed from the two picked positions. Its precision is that of the displayed level's voxel size: the compressed copy can move a picked point slightly, while the distance formula is unchanged. Unticking [Fast loading]{.ui} (§ 10.2) switches the display to the lossless copy.
:::

::: example
The points of the screenshot: A = (498.5, 163.4, 211.1) µm and B = (639.3, 311.9, 203.2) µm. The differences are Δx = 140.8, Δy = 148.5, Δz = 8.0 µm. So d = √(19,838 + 22,043 + 63) = √41,944 ≈ **204.8 µm**, the value displayed.
:::

![Why you cannot "count voxels": Z is 2.5 times longer.](img-en/ch12/voxels.svg){width=80%}

::: why
The demo dataset has voxels of 1.2 × 1.2 × 3.0 µm. Counting voxels as if they were cubic would underestimate a diagonal distance here by 20%. The viewer always does the calculation in µm, never in voxels.
:::

**Where are the measurements kept?** Only **in the memory of the page**: closing the tab erases them. To keep them, copy the page address (they travel in the link, § 12.12) or download [Measurements CSV]{.ui} from the Download Center.

### The scale bar of the 3D view

Switch the grid on (button 8): a scale bar appears at the bottom right, with a "round" length (the **1-2-5** rule: 1, 2, 5, 10, 20, 50, 100 µm…). It aims at about 20% of the width of the view, between 60 and 200 pixels.

![The grid and the scale bar (1): 100 µm. The grid button is number 2.](img-en/ch12/grille-echelle.png){.shot width=80%}

Because of **perspective**, a distant object looks smaller: the bar is exact only at the depth of the **centre of the specimen**.

![Same length, three depths: the bar holds for the central plane.](img-en/ch12/perspective.svg){width=80%}

::: tech
µm per pixel = 2·tan(field of view/2) · depth · (physical size X / cube scale) / height of the view in pixels. The bar is hidden without calibration or when the grid is off.
:::

## 12.3 The oblique slice

::: tldr
- **What it is for**: seeing a flat slice of the volume, straight or tilted, instead of the overall view.
- While the tool is open, **the two views swap places**: the slice fills the screen and the 3D view becomes a small window.
- It cannot be used at the same time as the Z-stack browser.
:::

![XY slice through the middle of the volume (demo dataset).](img-en/ch12/coupe-oblique.png){.shot width=88%}

:::::: cols
::::: col
::: legend
| n | what it is |
|---|---|
| 1 | The slice, computed by the graphics card, in the colours of your channels |
| 2 | Exact scale bar of the slice (200 µm here) |
| 3 | The volume in miniature: the plane is moved there |
| 4 | [XY]{.ui}, [XZ]{.ui}, [YZ]{.ui} presets |
:::
:::::
::::: col
::: legend
| n | what it is |
|---|---|
| 5 | Plane [Position]{.ui}, then [Yaw]{.ui}, [Pitch]{.ui}, [Roll]{.ui} |
| 6 | [Slab thickness]{.ui}: number of samples in the slab |
| 7 | [Projection]{.ui}: [Single]{.ui}, [MIP]{.ui} or [Average]{.ui} |
| 8 | [Open in Studio (HD)]{.ui}: sends the slice to the Studio (§ 12.7) |
:::
:::::
::::::

::: steps
1. Press <kbd>C</kbd>: a translucent plane appears and the slice fills the screen.
2. Choose a preset, or move the plane in the miniature (mouse wheel on the plane: 2% of the volume per notch).
3. The [Yaw]{.ui}, [Pitch]{.ui} and [Roll]{.ui} sliders make the plane **oblique**.
4. Thicken the slab and choose how to flatten it: a single slice, the brightest value (MIP) or the average.
:::

::: tech
The slice reads the **same atlas** as the 3D view, so the windows, gamma and colours are the same. The plane is the rotation Ry(−yaw)·Rx(−pitch)·Rz(roll) in the frame with physical proportions; because voxels are longer in Z, the plane's normal is corrected (n_tex ∝ S⁻¹·n). While you move the plane the image is 1,024 px; once it is still (160 ms) it is refined up to 2,048 px. A thickness counts in samples (at most 1,024), not in µm.
:::

::: warning
The XY/XZ/YZ presets follow the axes **of the file**, not those of the embryo, unless the dataset has been calibrated (§ 12.5).
:::

## 12.4 The Z-stack browser

::: tldr
- **What it is for**: paging through the planes of the stack as in a microscopy program.
- On opening, the stack **lays itself flat** in 1.5 s, upper face towards you.
- The cursor can show one slice, several slices (a "thickness") or the whole stack in 3D.
:::

::::::: cols-wide-left
:::::: col
![Z-stack in slice mode: 12 slices (59 to 70), i.e. 36 µm.](img-en/ch12/zstack-coupe-c.png){.shot width=100%}
::::::
:::::: col
::: legend
| n | what it is |
|---|---|
| 1 | The **cursor**: its height = number of slices shown |
| 2 | [59–70 / 112]{.ui}: slices displayed / total |
| 3 | [Thickness]{.ui}: 12 slices = 36.00 µm |
| 4 | [Rotation]{.ui} 0–360° |
| 5 | Position: 174 to 207 µm deep |
| 6 | [Open in Slice Studio]{.ui}: sends the slab to the Studio |
| 7 | The **3D notch**: cursor here = the whole stack in 3D |
| 8 | The **track**: one position per slice |
| 9 | **Trim triangles** (above / below) |
:::
::::::
:::::::

::: steps
1. Click [Z-Stack Browser]{.ui}: the stack lays itself flat, in 3D mode (notch 7).
2. Drag the cursor **down** into the track (8): the view locks from above onto the chosen slice.
3. Drag an **edge** of the cursor, or the [Thickness]{.ui} button, to show several slices.
4. The triangles (9) hide slices at the top or bottom ([All 112 slices kept]{.ui} becomes [Kept …]{.ui}). Move the cursor back up into notch 7 to return to 3D.
:::

::: tech
A single operation crops the volume in Z: `setClipRange_z` with the interval `[start / z ; (end+1) / z]`. The render calculation is confined to this box and corrects the emission ("thin-slab gain") so that a single slice is not black. Depth = index × voxel size in Z (3 µm here). From the keyboard, with the cursor selected: ↑ ↓ one slice, Page Up/Page Down 10% of the stack, Home = 3D notch, End = last slice, + / − thickness, <kbd>Shift</kbd>+↑/↓ the upper trim, <kbd>Alt</kbd>+↑/↓ the lower trim; <kbd>Enter</kbd> or <kbd>Space</kbd> on the 3D notch shows every kept slice again.
:::

**An "upside-down" specimen.** Some Imaris files show the specimen seen from below. The administrator records this in the metadata (`upsideDown`): the "upper face" is then the −Z face, and the Z-stack, like the Studio figures, presents it the right way up. The orientation calibration does not depend on it.

## 12.5 Orientation axes, the grid and the displays

::: tldr
- **Orientation axes**: a compass for the embryo (R1/R2, G1/G2, B1/B2).
- **Grid**: three graduated walls with projections; **Axes**: a movable XYZ marker.
- **Volume**: hides the 3D volume while keeping the projections.
:::

### The orientation axes

![The compass: red R1/R2 (±X), green G1/G2 (±Y), blue B1/B2 (±Z).](img-en/ch12/orientation.png){.shot width=80%}

Each arm has a **short name** (R1, R2, G1, G2, B1, B2). The administrator can rename them ("Anterior", "Dorsal"…) or hide some. Drag the small central sphere to move the compass; its position is kept in the workspace.

::: analogy
**An orientation calibration is a hand gesture.** The microscope records the embryo in the orientation it was lying in, not "head up". The calibration says: "to put the embryo the right way up, turn the file in **one** movement, around **this** axis, by **this many** degrees". The computer stores that gesture as four numbers (a *quaternion*). You have nothing to set: the administrator does it once, in the administration panel.
:::

**The default view** is a pose of the embryo (for example "ventral face, anterior up") saved with the dataset: it is applied **before** the first brick is loaded, and the [Reset View]{.ui} button returns to it. The presets offered are ventral, dorsal, left, right, anterior, posterior.

::: tech
The file has its rotation `Q_base` (file axes → anatomical axes). The compass is drawn with `Q_anat = Q_cube · Q_base⁻¹`, and a default view is stored as `Q_anat` and applied as `Q_cube = Q_anat · Q_base`. The calibration can be edited only from the administration (preview ↔ viewer by messages); a visitor can neither change it nor save a default view.
:::

### The grid, the axes, the volume

- **Grid** (8): each click cycles through *None → Normal (10 divisions) → Fine (40) → None*. The three walls show a **projection** of the volume with the same render mode. An orange handle resizes a wall (double-click: back to normal).
- **Axes** (9): a coloured XYZ marker, not to be confused with the compass. Drag its sphere to move it.
- **Volume** (11): hides the ray-marched volume; the grid, the axes, the measurements and the tracking remain.

## 12.6 Capture, export, presentation, download, channels, chunks

::: tldr
- Three ways to get an image: [Screenshot]{.ui} (quick), [Export the 3D view as PNG]{.ui} (large size), the Studio (annotated figure).
- The [Download Center]{.ui} does not give captures: it gives the **files** of the dataset.
:::

### Screenshot and 3D view export

The **screenshot** (button 7) saves what is on screen in one click, as a PNG (`<dataset>_screenshot.png`), at the screen's resolution.

The **3D view export** (button 21) redoes the render **at any size**.

:::::: cols
::::: col
![The 3D view export window (button 21 of the toolbar), with the quality choice.](img-en/f5/export-vue.png){.shot width=90%}
:::::
::::: col
- [Size]{.ui}: [Screen]{.ui}, 2×, 4×, [Custom]{.ui} (width from 16 to 16,384 px).
- [Background]{.ui}: as displayed, [Transparent]{.ui}, black, white.
- [Scale bar]{.ui}: disabled without calibration (it would count voxels, not µm).
- [Quality]{.ui} (format 5 and older only): [Current]{.ui} (the displayed cell) or [Lossless]{.ui}. *Lossless* loads the lossless column of the native level, or of the finest level the graphics card can hold (the dialog says which), renders the picture, then puts the previous quality back.
- **On a format 6 dataset** the [Quality]{.ui} choice is hidden: the export is always **lossless** at the resolution shown in the quality list.
- File: `<dataset>_3d_<W>x<H>.png`.
:::::
::::::

::: tech
A graphics card cannot draw a giant image in one go. The viewer waits for loading to finish, then renders the view **in tiles** of at most 2,048 px (each is a window of the field of view, one tile per task so the page does not freeze) with the number of steps of a render at rest. The transparent background writes an opacity per pixel `a = max(opacity, max(channels))`; over black, it gives back the screen. If the display changes during the render, it starts again (3 attempts). Ceiling: 16,384 px per side, 268 megapixels.
:::

::: warning
**A lossless export never falls back to the compressed picture.** If the lossless level cannot be put on screen (the reload was interrupted, or the graphics card settled on a coarser level), the export stops with [The lossless level could not be put on screen for the export. Try again once the volume has finished loading.]{.ui} A timelapse that is playing is paused first, so the export shows one frame.
:::

### Presentation mode

Button 13 hides the interface so that the volume fills the screen: useful for projecting or filming. The toolbar is hidden too, so you leave with <kbd>Esc</kbd> or with the floating [Exit presentation mode]{.ui} button on the canvas.

### Download Center

![The files of a dataset's `download/` folder (demo dataset).](img-en/ch12/centre-telechargement.png){.shot width=72%}

In the viewer it shows a **list of files**: the original Imaris file, the calibrated TIFF, the per-channel projections (PNG), the web archive and a README file. They exist only if the pipeline was run with downloads (chapter 8). These files are always served as an **attachment**. If there are measurements, a [Measurements CSV]{.ui} button appears (columns: label, type, distance, unit, point A, point B…).

The same centre also offers, for the open volume:

- [Export .ome.zarr.zip]{.ui}: the **lossless** voxels of the chosen levels as one OME-Zarr store (for napari, Fiji or Python), built in your browser. A timelapse exports the frame on screen.
- On a **format 6** dataset, [Download .q30.zip]{.ui}: the display bricks (WebP Q30) exactly as stored, for the chosen levels, with a README describing the format. It is much lighter than the lossless data, and it is read only by Lumen3D tools. Distance measurements follow the picture on screen; for the lossless voxels, use the OME-Zarr export. This section appears as soon as a frame is on screen.

While an export runs:

- You can close the Download Center and reopen it: the running export is shown again, with its progress bar and [Cancel]{.ui}.
- If it fails, the progress line says why: [Export failed: {error}]{.ui}, for example when the browser refuses to save the file or the disk is full.
- Moving through a timelapse does not disturb either export: each reads the frame that was on screen when it started. Opening **another dataset** stops the OME-Zarr export: [Another dataset was opened during the export. Open this dataset again, then start the export again.]{.ui}

### Decompose by channel

::::::: cols-wide-left
:::::: col
![One thumbnail per channel: DAPI, Pecam1, Sox2.](img-en/ch12/decomposer-c.png){.shot width=100%}
::::::
:::::: col
The toolbar button is called [Decompose by channel]{.ui}, and the panel itself is titled **Channel Split**. Each channel that is switched on gets its **thumbnail** (the same volume, with that channel alone). Clicking a thumbnail lets you adjust that channel in the left-hand panel ([Done]{.ui} to leave, [Reset to original]{.ui}). The three buttons (1) choose the layout; [Export]{.ui} (2) writes a PNG `decomposition_<layout>_<date>.png`.

- **Red frame**: with a layout that has a **main picture** (*Main + Right*, *Horizontal*), a red frame outlines the 3D view. It shows exactly the area the exported figure captures.
- **Export framing**: the main picture is rendered at the aspect of the displayed view, as on the screen, not stretched into a square buffer.
- Each thumbnail is rendered at the size of the volume (512 to 4,096 px). The viewer refuses an image too large for the graphics card ("Too many views to export as one image. Remove some and try again.").

<!-- Screenshot pending (DOCS/documentation/img-en/ch12/channel-split.png: the Channel Split panel with the red capture frame): add the figure and its callouts here when it exists. -->

::: tip
Look at the red frame before you export: it is exactly what the figure captures, with the same proportions as the screen.
:::
::::::
:::::::

### Chunk debug

![The 64³-voxel bricks drawn in yellow; hovering over one of them.](img-en/ch12/chunk-debug.png){.shot width=84%}

The most instructive tool of chapter 7: it **draws the edges of every non-empty brick** of the displayed level. Hover over a brick to see its identifier, its size (here 64×64×48 voxels, 76.8 × 76.8 × 144 µm), its stored size (66³ with a one-voxel border), its pack file and its level of detail. Click: copies this information. <kbd>Ctrl</kbd> + wheel: steps through the overlapping bricks under the cursor.

## 12.7 The Studio: annotating and exporting a figure

::: tldr
- **What it is for**: making a publication figure from a slice (scale bar, arrows, measurements, text).
- It opens **immediately** on a preview, then reloads the slice at **native resolution** (on a format 6 dataset, only when you export).
- Channels are **recoloured** in the Studio without re-rendering the volume.
:::

![The Slice Studio with a rectangle rotated by 20°, an arrow, a distance and a scale bar.](img-en/ch12/studio.png){.shot width=92%}

:::::: cols
::::: col
::: legend
| n | what it is |
|---|---|
| 1 | Tools: select, rectangle, ellipse, arrow, line, text, distance, angle, scale bar |
| 2 | Layers (reorder, hide, lock) |
| 3 | A distance measurement: 399.68 µm (label computed in µm; the figure writes the unit as "um") |
| 4 | [Properties]{.ui} of the chosen layer: name, colour, opacity, thickness, [Rotation]{.ui} (−180 to 180°) |
| 5 | [Channels]{.ui}: colour, min/max, gamma, on/off, with their histograms |
:::
:::::
::::: col
::: legend
| n | what it is |
|---|---|
| 6 | [Import JSON]{.ui} / [Save JSON]{.ui} |
| 7 | [Export PNG]{.ui} |
| 8 | Rotation of the **view** (display only) |
| 9 | Mini-map |
| 10 | [Simple]{.ui} / [Advanced]{.ui}: the two views of the Studio |
:::
:::::
::::::

::: {.avoid-break}
::: steps
1. From the oblique slice or the Z-stack, click the button that opens the Studio.
2. Annotate: each tool has a letter (table in § 12.12). A scale bar is placed on opening if the volume is calibrated.
3. Recolour the channels if needed (right-hand column).
4. [Export PNG]{.ui} for the image, [Save JSON]{.ui} to be able to resume later.
:::
:::

### The Advanced view

When the administrator has installed the **Advanced Studio** plugin, the Studio header shows a switch (10): [Simple]{.ui} and [Advanced]{.ui}. The Studio always opens in [Simple]{.ui}, the annotation view described in this section. [Advanced]{.ui} replaces it with an ImageJ-style workspace (menus, filters, threshold, measurements, macros) that works on a copy of the figure's slices in your browser; the dataset on the server is never changed. Chapter 13A explains it, chapter 13B its macros.

- The first time you open the Studio on a page, the switch shows a greyed [Loading…]{.ui} entry while the view is fetched; [Advanced]{.ui} appears next. If it cannot be fetched, the Simple view stays usable and [The other Studio views could not be loaded.]{.ui} is shown; the next opening tries again.
- [Advanced]{.ui} is greyed out, with a tooltip saying why, for an oblique plane (it needs an XY, XZ or YZ plane, or the Z-stack browser), without a volume on screen and for a plane of a stabilised timelapse. It is not offered on the 2D page, in the Compare page's Studio or inside a Compare panel.

### The layers

- **Distance**: the label is `√((Δx·px_x)² + (Δy·px_y)²)` µm, with the pixel size of the figure. **Angle**: three clicks, computed in µm. **Scale bar**: its length (µm, mm, cm or px) is converted to pixels.
- **Layer rotation**: a rectangle, ellipse or text turns about its centre; a line, arrow or distance has its points rotated (the distance keeps its value in µm). Slider, field, handle above the selection (<kbd>Shift</kbd> = 15° steps), or <kbd>[</kbd> / <kbd>]</kbd>.
- The history keeps 80 steps (<kbd>Ctrl</kbd>+<kbd>Z</kbd>).

### The "native" pass

The preview (at most 2,048 px) comes from the graphics card. The native pass fetches the **voxels at maximum resolution** for this exact plane, and replaces the image as they arrive. A bar shows bytes, chunks and time remaining, with [Stop here]{.ui}.

**On a format 6 dataset** the Studio works on the **WebP Q30 picture** on screen and does **not** start the native pass when it opens. The lossless pass runs only when you export a PNG, at the resolution on screen (see *Exports and limits* below).

- An **XY** slice of a format 2 (or later) dataset reads the `planes/` folder: only the voxels of the plane.
- An **oblique** plane or an old volume goes through the bricks (targeted byte reads, chapter 10).
- A brick that is absent because it is empty counts as **zero**, never as "missing".
- If a figure needs more than 256 MB, a dialogue offers native, reduced resolution or preview.
- On a **format 5 or 6** dataset, the native pass reads the **cut copies** (section 7.11): an XZ or YZ cut = one row of the `xz/` or `yz/` pack, three small reads per channel; an oblique cut = only the small 32 × 32 × *bz* bricks the plane crosses. If a copy is missing or fails, the pass falls back to the bricks. The pictures are identical, voxel for voxel.

::: note
On the demo dataset (768 × 576 px), the native version is as small as the preview: the progress bar has almost nothing to load. It comes into its own on a volume of several gigabytes.
:::

### On a timelapse

A figure belongs to **one frame**: the frame on screen when you opened the Studio.

- Opening the Studio **pauses playback**. The native pass, and on a format 6 dataset the lossless pass of the PNG export, run on the figure's frame. If that frame is still loading, the bar reads [Waiting for frame {frame} to finish loading for its native picture…]{.ui}; if another frame is on screen, the figure's frame is loaded again first ([Loading frame {frame} again for its native picture…]{.ui}).
- If the timelapse moves to another frame while the pass runs, the pass stops and the preview is kept: [The timelapse is no longer on frame {frame}, the frame of this figure: its native picture was not loaded and the preview is kept.]{.ui}
- The Studio's letters (<kbd>V</kbd>, <kbd>D</kbd>…) and <kbd>Esc</kbd> act on the Studio only: they no longer change the viewer's tool underneath.

A z-stack figure deeper than 1,024 slices covers the whole kept range: the slicer takes at most 1,024 samples, spread evenly across the depth.

### Exports and limits

- **PNG**: native size, black background, with a **caption line always burned in** at the top left (dataset | plane | size | pixel). Refused beyond 16,384 px per side or 2²⁸ pixels.
- **Format 5 and older**: before the PNG export of a preview, a question: [Native lossless]{.ui} or [This picture]{.ui}; a figure already at native quality is exported without it. *Native lossless* waits for the native pass (or runs it again if you had stopped it); the layers are rescaled to the new picture and **keep their place**. [Channel Split]{.ui} (§ 12.6) asks the same question.
- **Format 6**: no question. The export loads the lossless picture at the resolution on screen, then writes the PNG; the layers keep their place. If that picture cannot be loaded, nothing is exported and a message says so.
- **JSON** (`<dataset>_studio.json`): layers, guides, channels, plane, calibration. **Never any pixels.** On import, a file larger than **5 MB**, or with more than 2,000 layers or 10,000 points, is refused; a file from another figure applies only its layers.
- Beyond 4 channels, only the first 4 are shown. Without calibration: no scale bar, and measurements are in pixels.

## 12.8 The Compare page

::: tldr
- **What it is for**: displaying up to **four** datasets side by side, with the views kept in sync.
- Each panel is the **real page** of the viewer (or of the 2D page): same tools, same shortcuts.
- A single graphics memory is **shared** between the panels (automatic quality).
:::

![Three panels: two volumes and a photograph. (1) add, (2) common tools, (8) synchronisations, (11) Graphs.](img-en/ch12/comparer.png){.shot width=82%}

:::::: cols
::::: col
::: legend
| n | what it is |
|---|---|
| 1 | [Add Dataset]{.ui} (search, type filter) |
| 2 | Common tools of the open pages |
| 3 | [Studio]{.ui}: one figure, all panels |
| 4 | [Export]{.ui}: PNG / WebP of the grid |
| 5 | [Save]{.ui} / [Restore]{.ui} the workspace |
| 6 | [Auto layout]{.ui} |
:::
:::::
::::: col
::: legend
| n | what it is |
|---|---|
| 7 | [Auto quality]{.ui} |
| 8 | SYNC options (table below) |
| 9 | The name of the panel's dataset |
| 10 | Toggle buttons **described by the page** |
| 11 | [Graphs]{.ui} (§ 12.9) |
:::
:::::
::::::

[Auto layout]{.ui} offers Auto, columns, rows and grid, with adjustable gutters; [Auto quality]{.ui} offers auto, 512, 1024 and native.

### What is synchronised

| Option | What travels between panels |
|---|---|
| [Z-Stack]{.ui} | Z-stack slice, plane of the oblique slice |
| [Time]{.ui} | position **as a fraction** of the frames each panel shows (its visible time range, § 12.10): 100 frames and 10 frames stay aligned. Two series of the same length with no visible time range follow each other frame for frame |
| [Camera / view]{.ui} | 3D viewing angle (corrected for each panel's calibration); for a photograph, the physical scale |
| [Channels]{.ui} | state and exposure, **by channel name** |
| [Display]{.ui} | grid, axes, hidden volume and render mode; photographs are left out |

Every option is ticked by default. A panel added late is "caught up": it receives the latest camera, the latest time, the display state, and so on.

### The shared memory

::: analogy
**A buffet sized to the smallest guest.** Each volume panel says how much graphics memory it would allow itself if it were alone, and what each quality costs. Compare keeps **70 %** of the smallest of these budgets for all the panels together (at least 192 MiB, at most 6 GiB). The viewer lowers the hungriest panel while the total is too high, then raises the most modest one while it still fits, never going above 1024 in automatic mode. A 2D photograph has no quality.
:::

- Panels start at 512; quality is raised **one panel at a time**. A panel that does not settle within 180 s is abandoned (message in the console) and the next one is handled. While the Compare Studio is open, the panels are hidden and this deadline waits.
- Choosing 512/1024/Native in the Compare toolbar forces the level. A resolution picked in a panel's **own sidebar** is kept too: Compare no longer changes it back.

::: tech
Each panel gets the memory its atlas needs × 1.15, plus an equal share of what is left, and never less than 128 MiB; a closed panel gives its share back. Only when no panel reports a budget (older pages) does Compare fall back to 1.5 GiB. The processor and the network are shared too: with N volume panels, each one gets about 1/N of the decode workers (at least 1, at most 8), of the parallel downloads and of the download caches.
:::

**On a phone.** Below 720 px of width, [Auto layout]{.ui} stacks the panels in one scrolling column, each at least 60 % of the screen height. [Columns]{.ui}, [Rows]{.ui} and [Grid]{.ui} are unchanged.

### Decompose, figure, workspace

![A three-channel volume, [Decompose]{.ui}: three panels, one channel each. The [Channels]{.ui} sync (1) was unticked automatically.](img-en/ch12/comparer-decomposer.png){.shot width=85%}

- **Decompose** appears only when there is **one** multi-channel volume panel: it clones it into panels (4 at most), one channel each, keeping time and camera in sync.
- **Studio**: one figure with all the panels, in [Visual Size]{.ui} or [Physical Scale]{.ui} (a single scale in µm/px for all, never upsampled). The composed figure is at most 8,192 px per side and 16.8 megapixels; a larger one is scaled down to fit.
- **Export** composes the visible grid (4,096 px per side at most).
- **Save** keeps the workspace in the browser; **Restore** reloads it. The page address also contains the state (`#state=…`). Both keep the Graphs drawer too: open or closed, table, quick graph and axes.

## 12.9 Graphs: plotting what is on screen {.page}

::: tldr
- **What it is for**: a live plot of the dataset you are looking at: an intensity profile, a histogram, a co-localisation, cell speeds over time…
- You pick a **table** (what the rows are), then what goes on **X** and on **Y**, and how the values of each X interval are summarised.
- It works on the 3D viewer, a timelapse, the 2D page, and in Compare, where every dataset gets its own colour on the same axes.
:::

![The [Graphs]{.ui} panel on the demo volume, quick graph "Intensity along the depth".](img-en/ch12/graphes-volume.png){.shot width=85%}

:::::: cols
::::: col
::: legend
| n | what it is |
|---|---|
| 1 | [Data]{.ui}: the table that is read |
| 2 | [Quick graph]{.ui}: a ready-made question |
| 3 | [X axis]{.ui} |
| 4 | [Y variables (one curve each)]{.ui} |
:::
:::::
::::: col
::: legend
| n | what it is |
|---|---|
| 5 | [Show]{.ui}: how Y is summarised |
| 6 | [Signal voxels only (above the threshold)]{.ui}; ticking it (or choosing a count, a signal volume, a share or a density map) shows the [Signal threshold]{.ui} slider, 0 to 254 |
| 7 | The plot |
| 8 | [Download the plot (PNG)]{.ui}, [Download the data (CSV)]{.ui} |
:::
:::::
::::::

::: steps
1. Click [Graphs]{.ui} (button 4 of the toolbar). A panel opens over the view.
2. Under [Data]{.ui}, choose the table: on a volume it is [Volume (voxels)]{.ui}.
3. Under [Quick graph]{.ui}, pick a question, for example [Intensity along the depth]{.ui}: every control is filled in for you.
4. Adjust if you wish: another X, more Y variables, [One curve per]{.ui}, the threshold. Choose [Custom]{.ui} to start from scratch.
:::

### What you can plot, by dataset type

| Dataset | Table ([Data]{.ui}) | One row is… | Examples of variables |
|---|---|---|---|
| Volume, timelapse | [Volume (voxels)]{.ui} | a voxel | X, Y, Z in µm or in % of the extent; the intensity of each channel, in its colour |
| Volume, timelapse | [Intensity along a measurement line]{.ui} | a sample along a distance measurement | distance along the line, % of its length, channels |
| Photograph (2D) | [Photograph (pixels)]{.ui} | a pixel | X, Y, red, green, blue, luminance, saturation, blue excess (B − R, the X-gal stain) |
| Tracked timelapse | [Cells over time (cell × frame)]{.ui} | a cell at one frame | time, cell age, speed, distance from start, neighbours, region |
| Tracked timelapse | [Cells (one row per cell)]{.ui} | a cell | lifetime, net displacement, straightness, mean and peak speed, division time |
| Tracked timelapse | [Motility (mean squared displacement)]{.ui} | a time lag | mean squared displacement |
| Timelapse with signal levels | [Timepoints (signal level)]{.ui} | a frame | signal level per channel, signal vs first frame (bleaching curve) |

A table appears only when the dataset has what it needs: no tracking, no cell tables. A timelapse also offers its times as **% of the acquisition**, so that series of different lengths share one axis.

### Summaries and scales

[Show]{.ui} decides what is drawn for each interval of X:

- [Mean]{.ui}, [Median]{.ui}, [Minimum]{.ui}, [Maximum]{.ui}, [Standard deviation]{.ui}, [95th percentile]{.ui}, [Sum]{.ui}, [Count]{.ui};
- [Signal volume / area]{.ui} (the voxels or pixels above the threshold, in µm³, or in µm² on a calibrated photograph) and [Share above the threshold (%)]{.ui};
- for two numeric variables, [Every point (scatter)]{.ui} or [Density map (2 variables)]{.ui}.

Next to it: [Scale]{.ui} ([Raw values]{.ui}, [Relative to the maximum]{.ui}, [Share of the total]{.ui}, [Relative to the first value]{.ui}), [Bins]{.ui} (2 to 400; on *auto*, one bin per plane, frame or intensity level when there are at most 400 of them, otherwise 64, or 50 for a % variable), [X scale]{.ui} / [Y scale]{.ui} linear or log, [Signal voxels only (above the threshold)]{.ui} and [Show the spread (± SD)]{.ui} for a mean.

::: note
At most **24 curves** are drawn ([Only the first 24 curves are drawn.]{.ui}), and a scatter shows at most **20,000 points**: beyond that one row in *n* is drawn, and the plot says so. The CSV holds the computed values of the plot.
:::

### Co-localisation

![[Co-localisation (channel 1 vs 2)]{.ui}: a density map (1) and its coefficients (2).](img-en/ch12/graphes-coloc.png){.shot width=80%}

The density map counts, in each small square, the voxels with that pair of values. Above it, Pearson's *r* and Manders' **M1 / M2**:

- **Pearson** is computed over the voxels where **either** channel is above the threshold: the shared black background would otherwise dominate it.
- **Manders M1** = sum of channel 1 over the voxels where channel 2 is above the threshold ÷ sum of channel 1 over **all** voxels; M2 the other way round (the textbook denominators).

::: example
Threshold 20, four voxels (channel 1, channel 2): (100, 80), (60, 10), (0, 50), (5, 5). M1 = (100 + 0) ÷ (100 + 60 + 0 + 5) = 100 ÷ 165 ≈ **0.61**. M2 = (80 + 10) ÷ (80 + 10 + 50 + 5) = 90 ÷ 145 ≈ **0.62**. Pearson uses the first three voxels only: the fourth is below the threshold on both channels.
:::

### Intensity along a measurement line

![Two distance measurements (1), their profiles (2), one colour per channel, solid for Measure 1 and dashed for Measure 2, and the info line (3).](img-en/ch12/graphes-ligne.png){.shot width=88%}

Draw one or more distances with [Measure distance]{.ui} (§ 12.2): the table [Intensity along a measurement line]{.ui} appears. Its two quick graphs are [Intensity along the measurement lines]{.ui} (X in µm) and [Intensity along the lines, as % of their length]{.ui}. Each line gives one curve per channel: the channel sets the colour and the line sets the dash (solid, dashed…). With a single Y variable, each line is drawn in the colour of its measurement. The plot follows the measurements you add, hide or delete.

- At most 12 visible lines are read; not on the 2D page.
- A line is sampled every *smallest voxel size* (coarser only to keep 400 samples per line), on the lossless voxels of the frame on screen.

### In Compare

![Compare with two volumes: the [Graphs]{.ui} button (1), the drawer (2), one colour per dataset (3), "2 datasets compared" (4).](img-en/ch12/graphes-comparer.png){.shot width=92%}

On the Compare page, [Graphs]{.ui} opens a **drawer under the panels**. Every panel answers the same question from its own dataset, and the curves are overlaid:

- **one colour per dataset**; the dash and the marker tell the series of one dataset apart. [Colour by]{.ui} swaps the two. Density maps are drawn side by side.
- Channels are matched **by name**. Use the **%** variables (for example [Depth (% of the stack)]{.ui}) to line up datasets of different sizes.
- A dataset that lacks a variable, or does not answer within 180 s, is named under the plot: [Not drawn for: {names} (it lacks a variable of this graph, or did not answer).]{.ui}
- While the drawer is open, it asks the panels once a second whether their data changed and redraws when a timelapse moves on.

::: warning
- **What is read**: the volume is read **losslessly** at the finest level that holds at most 6 million voxels and 18 million voxel × channels (a photograph: at most 2 million pixels). The info line under the plot says which size.
- **A timelapse**: the table follows the frame **on screen**. During playback, the panel waits until the frame stays put before reading it. The visible time range (§ 12.10) does not apply here: Graphs reads the series directly.
- **Memory**: closing the panel frees the table, which can exceed 100 MB on a large volume; reopening reads it again.
:::

::: tech
The calculations run in a worker of the plugin, so dragging the threshold does not freeze the 3D view, and a newer question replaces one still waiting. The plotting library is loaded once per page and shared with the tracking charts. How the tables are built and the Compare messages: § 13.11.
:::

## 12.10 The timeline and cell tracking

::: tldr
- A **time series** (*Live* type) adds a timeline at the bottom of the screen to play it.
- If it has cell tracking, **five tools** are added: trajectories, surface, inspector, cell distance, charts.
- Example: the 4-frame demo dataset with tracking (50 cells).
:::

![The timeline: play (1), speed (2), counter (3), track (4), the [Tracking points]{.ui} layer (5) and the buffer label (6).](img-en/ch12/timeline-c.png){.shot width=100%}

::: legend
| n | what it is |
|---|---|
| 1 | Play / pause |
| 2 | Speed: each click cycles through 0.5 → 1 → 2 → 5 → 10 → 20 fps |
| 3 | Counter: current frame / last visible frame, in the acquisition's numbering (000 / 003 = 4 frames) |
| 4 | Track: drag to go to a frame; the band shows the frames already loaded |
| 5 | Tracking points layer: size, opacity, mitoses, fusions, legend per region |
| 6 | Buffer label: how many frames are held in memory |
:::

- Playback skips frames rather than piling them up; the clock **waits** for a frame that has not arrived (up to 15 s).
- The following frames are preloaded. [Buffer 4/4 · 512x512 · Q30]{.ui} shows what fits in memory.
- There is no clock in minutes on the timeline: the display is a frame number.
- Only the **left** mouse button plays, pauses or drags the track.
- **From the keyboard**, once the track is selected: ← / ↓ previous frame, → / ↑ next, <kbd>Page Down</kbd> / <kbd>Page Up</kbd> 10 frames, <kbd>Home</kbd> / <kbd>End</kbd> the first / last visible frame.

### The visible time range

The administrator can limit what the timeline offers to a **window** of the acquisition, for example to leave out frames at the start or the end. You then see only those frames; nothing is deleted.

![A visible time range: the timeline offers frames 40 to 80, the data keeps every frame.](img-en/ch12/plage-temporelle.svg){width=90%}

- The track, the keys, the playback loop and the buffer stay inside the window, and the series opens on its first visible frame.
- The numbers stay those of the acquisition: at the start of a window 40 to 80, the counter reads **040 / 080**. A link or a saved view pointing outside the window lands on the nearest visible frame.
- The bricks on the server, the original Imaris file offered for download, the Graphs tool and the tracking charts keep the whole series.

::::::: cols
:::::: col
![On this series the bar is folded: the ☰ menu groups the tracking tools (captured before the [Graphs]{.ui} button was added to the Tools group).](img-en/ch12/suivi-menu.png){.shot width=100%}
::::::
:::::: col
::: legend
| n | what it is |
|---|---|
| 1 | [Inspect cell]{.ui} (<kbd>I</kbd>) |
| 2 | [Cell distance]{.ui} (<kbd>D</kbd>) |
| 3 | [Tracking charts]{.ui} |
| 4 | [Trajectories]{.ui} |
| 5 | [Tracking surface]{.ui} |
:::
::::::
:::::::

### Trajectories and surface

::::::: cols-wide-left
:::::: col
![[Trajectories]{.ui} (1) and [Tracking surface]{.ui} (2) in the left-hand column, last frame.](img-en/ch12/suivi-trajectoires-c.png){.shot width=100%}
::::::
:::::: col
- **Trajectories**: trail length (0 = all frames), path ahead, opacity, colour by **region** or by **speed** (blue slow → red fast, fixed scale across the whole series).
- **Tracking surface**: the tissue surface (`model.glb`) inside the volume, coloured uniformly, by **cell density** or by region, with a palette of your choice and a **cutting plane** (XY, XZ, YZ or oblique).
::::::
:::::::

::: tech
Local density at a vertex: sum of Gaussians `exp(−|v−c|²/2σ²)` over the cells of the current frame, with σ = 0.52 × neighbourhood radius, bounded between 8 and 54 µm, then two smoothing passes over the mesh. Speed of a segment: |Δposition| in µm / Δt.
:::

::: warning
On the demo dataset, the cells move only a few micrometres between two frames: no line was legible in our captures in software rendering. The sliders and the summary do apply; try it on a real series.
:::

### Inspecting a cell

![Cell 15 selected (1). Left-hand column: identifier (2), metrics (3), neighbours (4).](img-en/ch12/suivi-inspecteur-c.png){.shot width=100%}

::: steps
1. Press <kbd>I</kbd>, then click a sphere (or type its number and [Find]{.ui}).
2. Read the tiles: track, region, frames, mean speed, path length, net displacement, straightness, event.
3. Explore the lineage (mother, daughters) and the **neighbours** within 35, 55, 85 or 120 µm.
:::

::: tech
Path length = Σ |p(f+1) − p(f)|; net displacement = |p(last) − p(first)|; **straightness = displacement / length** (1 = straight line). Mean speed = length / duration, in µm/frame, and in µm/min if the interval is known. Here 4.35 µm of path for 4.04 µm of displacement: straightness 0.93.
:::

Export buttons: [Track CSV]{.ui}, [Neighbours CSV]{.ui}, [Lineage JSON]{.ui}.

### Cell distance and charts

:::::: cols
::::: col
![Two cells (1, 2) and the panel (3): 41.4 µm.](img-en/ch12/suivi-distance-c.png){.shot width=100%}
:::::
::::: col
![Population by region (demo dataset).](img-en/ch12/suivi-graphiques-c.png){.shot width=100%}
:::::
::::::

- **Cell distance** (<kbd>D</kbd>): click two tracked cells. [Snapshot]{.ui} mode (positions kept) or [Follow cells]{.ui} (re-read at each frame; "Out of frame" if one disappears). Formula: √(Δx² + Δy² + Δz²) in µm. On a stabilised series, switching between stabilised and raw frames redraws the snapshots on their cells; the distance does not change. The **JSON** export records which frame of reference its positions are in (`coordinateSpace`: `stabilized` or `raw`, the one on screen when you export); the CSV has fixed columns and does not.
- **Tracking charts**: [Population]{.ui}, [Velocity]{.ui}, [Neighbours]{.ui}, [Mitoses]{.ui}, [Linear]{.ui} or [Log]{.ui} scale, one curve per region.

## 12.11 The 2D page: photographs

::: tldr
- **What it is for**: displaying a calibrated photograph (stereomicroscope, here X-gal), measuring it and comparing it.
- The engine is simpler than in 3D: a canvas you pan and zoom.
- **Isolating the staining** is a visual aid: nothing that is measured reads from it.
:::

![The 2D page (1 to 17: the buttons; 18: scale bar; 19: zoom and µm/px; 20: specimen sheet).](img-en/ch12/2d-barre.png){.shot width=92%}

:::::: cols
::::: col
::: legend
| n | what it is |
|---|---|
| 1, 2 | [Navigate]{.ui}, [Measure distance]{.ui} |
| 3 | [Open in Studio (annotate)]{.ui} |
| 4, 5, 6 | Download, [Figure panel builder]{.ui}, capture |
| 7, 8 | [Fit to screen (F)]{.ui}, [Native resolution 1:1]{.ui} |
:::
:::::
::::: col
::: legend
| n | what it is |
|---|---|
| 9 | [Isolate the staining]{.ui} |
| 10, 11, 12 | [Calibrated grid]{.ui}, [Display adjustments]{.ui}, [Orientation]{.ui} |
| 13, 14, 15 | Previous photograph, browse the collection, next |
| 16, 17 | Presentation mode, [Split view]{.ui} |
:::
:::::
::::::

- **Navigation**: wheel to zoom around the cursor, drag to pan, double-click to fit. Zoom ranges from 0.25 × the fit up to 32 screen pixels per image pixel.
- **Two-stage loading**: a preview (≈ 640 px), then the native image.
- **Scale bar** at the bottom left, 1-2-5 value, computed with the pixel size (here 2.000 µm/px). Without calibration: [Uncalibrated]{.ui}.
- [Browse the collection]{.ui} (<kbd>B</kbd>) opens a contact sheet that can be filtered by stage and line.

![A measurement: 1.58 mm (1.576 mm in the list).](img-en/ch12/2d-mesure.png){.shot width=80%}

The measurement is `√(Δx² + Δy²) × pixel size`: the photograph is flat, there is no Z. Labels can be moved with the mouse.

### Isolating the staining (X-gal)

![Before (left) and after (right): the blue staining stands out, the rest turns dark grey.](img-en/ch12/2d-avant-apres.png){.shot width=100%}

X-gal makes a pixel **bluer** than the neighbouring tissue. But the matt background also carries bluish grains. To avoid lighting them up, the tool requires the blue to be **inside yellow tissue**.

![The calculation, pixel by pixel.](img-en/ch12/xgal.svg){width=90%}

::: tech
Constants from the code: low ratio 1.0, high 1.8; context at 1/4 resolution, blur of radius 5 (≈ 40 px), threshold 5. Brightness = 0.299 R + 0.587 G + 0.114 B. All of it runs in a *worker* (the page stays smooth), only the latest request is processed, and the context map is kept as long as the image does not change. The tool is tuned for X-gal on yellow tissue: other stains or backgrounds may be detected badly.
:::

### Display, grid, orientation

![[Calibrated grid]{.ui} (200 µm): a reading scale over the photograph.](img-en/ch12/2d-grille.png){.shot width=80%}


::::::: cols-wide-left
:::::: col
![[Display adjustments]{.ui} ([Display]{.ui} panel).](img-en/ch12/2d-affichage-c.png){.shot width=100%}
::::::
:::::: col
- **Display adjustments**: [Brightness]{.ui}, [Contrast]{.ui}, [Gamma]{.ui}, [Red]{.ui}/[Blue]{.ui} balance, [Flatten the background (vignetting)]{.ui}. *Display only*: measurements read the untouched photo. Per channel: `x = (v/255 · balance − ½)(1 + contrast/100) + ½ + brightness/100`, then `x^(1/gamma)`.
- **Flatten the background**: a smoothed (quadratic) surface is fitted to the darkest 40% of pixels (the background) and the corresponding gain is applied, between 0.5 and 3.
::::::
:::::::

- **Calibrated grid**: one click = none → wide (≈ 120 px) → fine (≈ 60 px), not in 1-2-5 µm steps.

![[Orientation]{.ui}: rotation of 25°, compass A (anterior) / P (posterior).](img-en/ch12/2d-orientation.png){.shot width=75%}

**Orientation** turns the image without changing the scale (rotation, ±90°, mirror). The administrator saves the pose with the dataset; it is reapplied each time the photograph is opened.

### Split view and figure panel

![[Split view]{.ui}: two embryos at the **same physical magnification**.](img-en/ch12/2d-vue-divisee.png){.shot width=85%}

The split view exchanges a **physical** view (µm per screen pixel + position) between the two sides: two photos taken at different zooms are at the same scale, and moving one moves the other by the same real distance.

![The [Figure panel builder]{.ui}: list (1), options (2), preview (3), export (4).](img-en/ch12/2d-planche.png){.shot width=80%}

The panel assembles several photographs into one PNG: **same physical scale** (one common bar; each image is brought to the coarsest pixel, never enlarged) or **same image size** (one bar per panel). Limits: 6,000 px wide, 120 megapixels. It also opens in the Studio.

## 12.12 Keyboard shortcuts and sharing a view

::: tldr
- Shortcuts are ignored while you are typing in a field.
- **Sharing a view** = copying the page address: the state is in the link.
:::

:::::: cols
::::: col
**3D viewer**

| Key | Action |
|---|---|
| <kbd>V</kbd> / <kbd>Esc</kbd> | Navigate |
| <kbd>C</kbd> | Slice |
| <kbd>M</kbd> | Measure |
| <kbd>I</kbd> | Inspect a cell |
| <kbd>D</kbd> | Distance between cells |

**2D page**

| Key | Action |
|---|---|
| ← / → | Previous / next photo |
| <kbd>B</kbd> | Contact sheet |
| <kbd>F</kbd> | Fit to screen |
:::::
::::: col
**Studio**

| Key | Action |
|---|---|
| <kbd>V</kbd> <kbd>R</kbd> <kbd>E</kbd> | Select, rectangle, ellipse |
| <kbd>A</kbd> <kbd>L</kbd> <kbd>T</kbd> | Arrow, line, text |
| <kbd>D</kbd> <kbd>G</kbd> <kbd>S</kbd> | Distance, angle, scale bar |
| <kbd>Space</kbd> | Pan (held down) |
| <kbd>Ctrl</kbd>+<kbd>K</kbd> | Command palette |
| <kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> | Undo / redo |
| <kbd>Delete</kbd> | Delete the layer |
| <kbd>[</kbd> / <kbd>]</kbd> | Rotate by −15° / +15° |

**Mouse**: left-drag = rotate; <kbd>Shift</kbd> or right/middle click = pan; wheel = zoom.
:::::
::::::

### Sharing a view

Every second the page writes its state into the address (`#state=…`, compressed): camera, channels, active tool, cutting plane, **measurements**, frame of the series, quality, tool settings. Simply copy the address.

- Whoever opens the link sees: [This link carries a saved view]{.ui} with [Open the saved view]{.ui} or [Open the dataset as new]{.ui}.
- [Reset the workspace]{.ui} (button 22) puts view, tools, channels and measurements back to how the dataset opened; the **quality** is not changed.
- The viewer has no "Save" button: the address is the save. The Compare page, however, has [Save]{.ui} / [Restore]{.ui} (§ 12.8).

::: remember
- A measurement is calculated in **µm** on what **you see**; a click in empty space is refused.
- The oblique slice and the Z-stack exclude each other.
- The Studio exports at native resolution; its JSON never contains pixels.
- Compare = the real pages in frames, with a shared memory budget.
- Graphs plots what is on screen, from the lossless voxels; in Compare, one colour per dataset.
- "Isolate the staining" is a visual aid, not a measurement.
:::
