# 13A. The Advanced Studio: ImageJ inside the Studio

::: chapter-intro
- The Studio has a second view, [Advanced]{.ui}: the tools of **ImageJ 1.54p** and a set of **Fiji 2.18.0** commands, with their menus, dialogs and numbers, running in your browser.
- You flatten the figure into an image (Z Project), or open any dataset of the site, then **threshold, count, measure, filter, co-localise** as in Fiji, and save TIFF, PNG or CSV files.
- The dataset is never changed: you work on a **copy** kept in this browser, which survives a closed tab or a crash.
:::

::: note
The Advanced view is a plugin, **Advanced Studio** (catalogue name, version 1.8.6 at the time of writing). The administrator installs it from the marketplace ([Plugins]{.ui} tab, chapter 15); it needs web platform 1.88.0 or later. Without it, the Studio shows only its Simple view (chapter 12). Macros, the other half of this plugin, have their own chapter (13B).
:::

## 13A.1 Two views of one Studio

The **Simple** view of the Studio (§ 12.7) is a drawing board: you add arrows, text, distances and a scale bar on top of a picture, then export a figure. It never looks at the values of the voxels.

The **Advanced** view does the opposite. It reads the voxels of the plane you chose, at full precision, and gives you ImageJ's tools to work on them: segment, count, measure, filter, compare channels.

::: analogy
**A lab bench next to the microscope.** The viewer is the microscope: you look, you never touch the sample. The Advanced view is the bench beside it, where you put a **copy** of one field of view and process it as you like. Whatever you spill on the bench, the slide in the microscope stays clean.
:::

![The two views. The Simple view annotates a picture; the Advanced view turns the figure into an image you analyse. The dataset on the server is only read.](img-en/ch13a/deux-vues.svg){width=96%}

:::: cols
::: col
**What it is for**

- analysing **one plane** or **one stack of slices** of a dataset;
- the usual ImageJ routine: threshold, Analyze Particles, measurements, ROI Manager, colocalization;
- reading the **raw intensities** of the original TIFF, when the operator built the download bundles (§ 8.7).
:::
::: col
**What it is not**

- not a way to edit the dataset: the server copy is **read-only**;
- not cell tracking: tracks still come from Imaris (§ 8.4);
- not a whole-volume analysis of a multi-gigabyte acquisition: the memory of the browser sets the limit (§ 13A.12).
:::
::::

The ImageJ commands are a **port of ImageJ 1.54p**: same menus, same dialog fields, same default values, and their results are checked against files recorded with ImageJ itself. The Fiji commands were **rewritten from Fiji's published outputs**, never from its code, and checked against the outputs of a real Fiji 2.18.0.

::: warning
Everything you do in the Advanced view changes **your copy**, in your browser. The other visitors of the site, and the dataset itself, never see it. To keep a result, save a file (TIFF, PNG, CSV). The copy in the browser is a safety net, not an archive (§ 13A.11).
:::

## 13A.2 Opening the Advanced view {.page}

::: steps
1. In the viewer, open a figure in the Studio as usual: from the slice inspector on an **XY, XZ or YZ** plane, or from the Z-stack browser ([Open in Slice Studio]{.ui}).
2. At the top of the Studio, the switch reads [Simple]{.ui} | [Advanced]{.ui}. The Studio always opens in Simple. Click [Advanced]{.ui}.
3. The Advanced window takes the whole Studio area, still empty, and the **Z Project** dialog opens on top of it at once (§ 13A.3).
4. To go back: [File › Back to Simple view]{.ui}. To close the Studio: [File › Close Studio]{.ui}. If some images hold unsaved changes, you are asked first.
:::

![The Studio header with its two views (callout 10).](img-en/ch12/studio.png){.shot width=70%}

::: legend
| n | what it is |
|--|--------------|
| 10 | The view switch: [Simple]{.ui} / [Advanced]{.ui} |
:::

The first time you open the Studio on a page, the switch shows a greyed [Loading…]{.ui} entry beside [Simple]{.ui}, in place of [Advanced]{.ui}, while the plugin's files arrive. They are fetched only then: a visitor who never opens the Studio downloads none of them. If they fail to arrive, the Simple view keeps working and a message says *The other Studio views could not be loaded.*; the next opening tries again.

### When the [Advanced]{.ui} button is greyed

Hover over it: a tooltip gives the reason.

| Tooltip | Why | What to do |
|---|---|---|
| *The Advanced view needs an axis-aligned plane (inspector XY, XZ or YZ, or the Z-stack browser).* | the figure is an **oblique** plane | use an XY, XZ or YZ plane, or open the oblique plane from the library (§ 13A.10) |
| *The Advanced view needs a volume on screen.* | no volume is mounted | open a dataset first |
| *The Advanced view is not available for this figure.* | a Compare figure, a page shown inside another page, or a **stabilised** timelapse plane | open the dataset alone in the viewer; use the raw frames |

::: note
The Advanced view exists only in the volume viewer, on **3D** and **Live** datasets. It is never offered on the 2D photograph page, nor in Compare (neither its panels nor its own Studio). A photograph can still be opened from the library (§ 13A.10).
:::

## 13A.3 Flattening the figure: Z Project

The figure you brought from the viewer is a **slab** of slices (for the Z-stack browser, the slices under its bar). The Z Project dialog turns it into an ImageJ image, exactly as ImageJ's own [Image › Stacks › Z Project…]{.ui} does.

![Two Z Project dialogs: left, a dataset without a TIFF (Resolution row); right, a dataset whose original TIFF was found (Source row). A dialog shows one of the two, never both.](img-en/ch13a/z-project.png){.shot width=92%}

::: legend
| n | what it is |
|--|--------------|
| 1 | [Start slice]{.ui} / [Stop slice]{.ui}: the slices of the slab to use |
| 2 | [Projection type]{.ui} |
| 3 | [Resolution]{.ui} (left): one row per level of the dataset, with its memory at 8 and 32 bits |
| 4 | [Source]{.ui} (right): original TIFF or processed volume, shown only when the dataset has a TIFF |
:::

- **Projection type**: [Average Intensity]{.ui} (the default the first time), [Max Intensity]{.ui}, [Min Intensity]{.ui}, [Sum Slices]{.ui}, [Standard Deviation]{.ui}, [Median]{.ui}, or [Stack (no projection)]{.ui}, which keeps every slice as a real z-stack (§ 13A.5). The method you choose is remembered for the next time (except *Stack (no projection)*).
- **Resolution**: each row shows the size, the channel count and the memory at 8 and 32 bits, for instance `1946 × 1946 px, 3 ch — 11 MB (8-bit) / 43 MB (32-bit)`. A row is offered only if the result **and one undo copy** fit in the memory of the view; a level that does not fit is marked *too large for this device* (§ 13A.12).
- **Several channels give one image**: a composite, with one channel per position of the channel slider. If you want separate images, use [Image › Color › Split Channels]{.ui} afterwards.
- A figure that is a **single plane** has no slice fields: the dialog says *The figure is a single plane: it opens as it is stored.*
- On a timelapse, the image is taken from the **frame of the figure**.

### While it loads

The window of the new image opens **at once**, with a loading card in its middle: what is being read (`Loading 40 % — band 2/5, planes 1–72 — …`), a progress bar and a [Cancel]{.ui} button.

![Two images loading at the same time: each window has its own bar and its own Cancel button.](img-en/ch13a/chargements.png){.shot width=88%}

::: legend
| n | what it is |
|--|--------------|
| 1 | The window of the image being loaded, already under its name |
| 2 | What is being read: band, planes and voxels |
| 3 | The progress bar of **this** image |
| 4 | [Cancel]{.ui}: stops this load only |
| 5 | A second image, with its own bar |
:::

- **Several images can load at the same time**, each in its own window with its own bar. You can start another Z Project, or work on a finished image.
- [Cancel]{.ui}, or closing the window, stops **that** load and no other.
- When a load ends, its image comes to the front, unless you are working on another one.

The result is named after the dataset, the axis, the slices and the method.

::: example
**The demo slab.** The demo embryo is 1946 × 1946 pixels, 72 slices, 3 channels. A Max Intensity of the 72 slices at full resolution reads 72 × 1946² × 3 ≈ 818 million voxels and gives **one** image of 1946² × 3 bytes = **11 MB**. *Stack (no projection)* keeps all 72 slices: about **780 MiB** at 8 bits, plus the same again for undo. That fits only in the largest memory budget (2 GiB); with a smaller one, choose fewer slices or a coarser resolution.
:::

### Bit depth: what you get

| Source | Max, Min, Average | Median | Sum, Standard Deviation |
|---|---|---|---|
| Processed volume (8-bit) | 8-bit | 8-bit | 32-bit |
| Original TIFF | the TIFF's own depth | 8-bit for an 8-bit TIFF, else 32-bit | 32-bit |

::: warning
**The processed volume is not your raw data.** Its voxels are 8-bit, background subtracted and windowed by the pipeline (chapters 5 and 6). They are read **without loss** (nothing is re-compressed), but intensities measured on them are relative, not the counts of the camera. When the [Source]{.ui} field offers the **original TIFF**, choose it for any intensity measurement: it is the raw acquisition at its own bit depth (often 16-bit), with no background subtraction.
:::

::: tech
- The TIFF route reads the original TIFF **slice by slice** from the server, with byte-range requests: only the slices of your range are downloaded. The TIFF holds one resolution level of the `.ims` (the pipeline's `--with-downloads`, § 8.7); if it is coarser than the volume the dialog says so.
- The 8-bit and 32-bit rules are ImageJ's `ZProjector` rules applied to an 8-bit input; Sum and Standard Deviation are 32-bit float because they exceed 255.
:::

## 13A.4 The window: menus, tools, status bar

![The Advanced view after a Max Intensity projection, with the Brightness/Contrast window open.](img-en/ch13a/vue-avancee.png){.shot width=95%}

:::::: cols
::::: col
::: legend
| n | what it is |
|--|--------------|
| 1 | Menu bar, from [File]{.ui} to [Help]{.ui} |
| 2 | Tool bar (selections, Wand, zoom, hand) |
| 3 | The image's tab, with its subtitle (channel, size, type, memory) |
:::
:::::
::::: col
::: legend
| n | what it is |
|--|--------------|
| 4 | Channel bar (`c: all` and its slider) |
| 5 | Status bar: coordinates, value, progress and [Cancel]{.ui} |
| 6 | A floating window (here Brightness/Contrast) |
:::
:::::
::::::

**The menus** are ImageJ's: [File]{.ui}, [Edit]{.ui}, [Image]{.ui}, [Process]{.ui}, [Analyze]{.ui}, [Plugins]{.ui}, [Window]{.ui}, [Help]{.ui}.

**The tool bar**, left to right: [Rectangle]{.ui}, [Oval]{.ui}, [Polygon]{.ui}, [Freehand]{.ui}, [Straight line]{.ui}, [Segmented line]{.ui}, [Angle]{.ui}, [Point]{.ui}, [Wand (tracing)]{.ui}, then [Zoom]{.ui} and [Scroll (hand)]{.ui}. Line, Point and Wand have options (double-click the button).

**Long steps** show a progress bar in the status bar. [Cancel]{.ui}, or <kbd>Esc</kbd>, stops them; a cancelled step leaves the image as it was, except a step you ran without undo (§ 13A.12), which keeps the channels already processed.

**Tool windows** (Brightness/Contrast, Threshold, Channels Tool, ROI Manager, Results, plots, tables) float above the images and can be moved.

### Every image in its own view

Each open image has a **tab**. You arrange them like the windows of a desktop, inside the Studio:

- drag a tab onto another panel: drop in the **centre** to add it as a tab there, on an **edge** to split the panel;
- each tab can be **minimised** to the dock [Minimised images]{.ui} (and restored), **docked**, **popped out** as a floating window, or closed;
- drag a divider to resize; double-click a divider to even the panels out; double-click a tab to give its group the whole area;
- [Window › Tile]{.ui} and [Window › Cascade]{.ui} rearrange everything; the layout comes back after a reload.

![After [Image › Color › Split Channels]{.ui}: the composite and its channel views in one grid, one channel minimised into the dock, while a tab is dragged.](img-en/ch13a/canaux-separes.png){.shot width=68%}

::: legend
| n | what it is |
|--|--------------|
| 1 | The composite image |
| 2 | A channel view (`C2-…`) |
| 3 | Drop zone of the dragged tab |
| 4 | The dock [Minimised images]{.ui} |
:::

<div class="pagebreak"></div>

### Keyboard shortcuts

As in ImageJ, most shortcuts are **plain keys** without modifier. [Help › Keyboard shortcuts…]{.ui} lists them all; the main ones:

:::: cols
::: col
| Key | Command |
|---|---|
| <kbd>Ctrl</kbd>+<kbd>S</kbd> | Save As › Tiff… |
| <kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Y</kbd> | Undo / Redo |
| <kbd>Shift</kbd>+<kbd>C</kbd> | Brightness/Contrast… |
| <kbd>Shift</kbd>+<kbd>T</kbd> | Threshold… |
| <kbd>Shift</kbd>+<kbd>D</kbd> | Duplicate… |
| <kbd>Shift</kbd>+<kbd>X</kbd> | Crop |
| <kbd>Shift</kbd>+<kbd>H</kbd> | Orthogonal Views |
:::
::: col
| Key | Command |
|---|---|
| <kbd>m</kbd> | Measure |
| <kbd>t</kbd> | Add to ROI Manager |
| <kbd>h</kbd> / <kbd>k</kbd> | Histogram / Plot Profile |
| <kbd>&lt;</kbd> <kbd>&gt;</kbd> | previous / next slice |
| <kbd>+</kbd> / <kbd>-</kbd> | zoom in / out |
| <kbd>l</kbd> | Find Commands… |
| <kbd>Space</kbd> (hold) | pan |
:::
::::

::: tip
Lost in the menus? [Plugins › Utilities › Find Commands…]{.ui} (<kbd>l</kbd>) finds a command by its name. <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> (Properties) and <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> (Smooth) are ImageJ's keys, but some browsers keep them for themselves: the menu entries always work.
:::

## 13A.5 Stacks: channels × slices × frames {.page}

An image of the Advanced view is an ImageJ **hyperstack**: C channels × Z slices × T frames. A projection is a stack of one slice; *Stack (no projection)*, the library and the TIFF files give real stacks.

![How the planes of a hyperstack are numbered, and the channel bar with its "all" position.](img-en/ch13a/hyperpile.svg){width=86%}

![A three-channel stack of 72 slices.](img-en/ch13a/pile.png){.shot width=66%}

::: legend
| n | what it is |
|--|--------------|
| 1 | The subtitle, as in ImageJ: `c:… z:…`, type, size |
| 2 | The channel slider, here on `c: all` |
| 3 | The `z` slider and its count `n/N` |
| 4 | The play button |
| 5 | The read-out, one value per channel (`value=a,b,c`) |
:::

- **Sliders**: one per dimension under the picture, `z` (slices) and `t` (frames), each with its count and a ▶ button that plays it. Speed (0.1 to 1000 frames per second), first and last frame and loop are in [Image › Stacks › Animation › Animation Options…]{.ui}.
- **Keys**: <kbd>&lt;</kbd> or <kbd>,</kbd> previous slice, <kbd>&gt;</kbd> or <kbd>.</kbd> next slice, <kbd>\\</kbd> starts or stops the animation, <kbd>/</kbd> runs Reslice.
- **The channel bar has one position more than there are channels.** Position `c: all` shows every channel together and the read-out lists every value; position `c: 2/3 (name)` shows that channel alone.

::: why
**Why `c: all`, when ImageJ has none?** In ImageJ the composite has no slider position of its own. Here the channels of a z-stack stay in **one** image, so you can see them together, measure one of them, or split them, without juggling three windows. It is a deliberate change from ImageJ.
:::

### Process all the images?

A filter or a pixel operation run on a stack asks **Process Stack?**: *Process all 216 images?* on the demo stack (3 channels × 72 slices; the number counts every plane: channels × slices × frames), with [Yes]{.ui}, [No]{.ui}, [Cancel]{.ui}:

- [Yes]{.ui} processes every plane (every channel, every slice, every frame);
- [No]{.ui} only the plane on screen; [Cancel]{.ui} nothing;
- a single-plane image is never asked; a multichannel image shown in **Composite** mode is processed whole, without the question (the question appears when one channel is shown).

![The question asked before a filter runs on a whole stack (Gaussian Blur on the demo stack, one channel shown).](img-en/ch13a/traiter-pile.png){.shot width=50%}

### The stack menus

| Menu | What it holds |
|---|---|
| [Image › Stacks]{.ui} | add / delete a slice, set the slice, Images to Stack, Stack to Images, Make Montage…, Reslice, Z Project…, 3D Project…, Orthogonal Views, Plot Z-axis Profile, Label…, Statistics, Measure Stack… |
| [Image › Stacks › Tools]{.ui} | Combine…, Concatenate…, Grouped Z Project…, Insert…, Make Substack… (`2-14`, `1-100-2`, `7,9,25,27`), Reduce…, Reverse |
| [Image › Hyperstacks]{.ui} | New Hyperstack…, Stack to Hyperstack…, Hyperstack to Stack, Reduce Dimensionality…, Make Subset…, Re-order Hyperstack, Temporal-Color Code |
| [Image › Type]{.ui} | 8, 16, 32-bit for a whole stack; RGB Color, RGB Stack, HSB Stack, Lab Stack, 8-bit Color |

::: tech
- An **RGB** image is three 8-bit planes shown as one picture; its read-out is `value=R,G,B` and the Channels tool says *RGB image: its red, green and blue planes are not channels.* Measurements read its luminance with weights 1/3, 1/3, 1/3, or 0.299, 0.587, 0.114 when [Edit › Options › Conversions… › Weighted RGB conversions]{.ui} is ticked.
- Measurements record where they were taken in the columns `Slice`, `Frame` and `Ch`; a selection remembers its slice, so ROI Manager › Show All draws each one on its own plane.
:::

## 13A.6 Measuring and segmenting

This is the usual Fiji routine, with the same menus.

::: steps
1. **Set the scale**: an image from the figure already carries the voxel size of its level, in µm. Check it in [Image › Show Info…]{.ui}.
2. **Choose what to measure**: [Analyze › Set Measurements…]{.ui} (area, mean, perimeter, shape descriptors, Feret, limit to threshold, redirect to another channel…).
3. **Select**: draw with the tool bar, or click with the Wand inside an object.
4. **Measure** (<kbd>m</kbd>), or add the selection to the ROI Manager (<kbd>t</kbd>) and measure them all at once.
5. **Keep the table**: in the Results window, [File]{.ui} saves it as CSV.
:::

::: example
On the demo embryo at full resolution a pixel measures 1.277 × 1.277 µm, so **one pixel = 1.632 µm²**. A selection of 10,000 pixels has an area of **16,316 µm²**, which is what the `Area` column shows once the image is calibrated.
:::

![Three oval selections in the ROI Manager, measured together with Multi Measure.](img-en/ch13a/resultats-roi.png){.shot width=90%}

::: legend
| n | what it is |
|--|--------------|
| 1 | The ROI Manager |
| 2 | The Results table: one row per channel, one group of columns per selection (AREA1 MEAN1 MIN1 MAX1 … AREA3 … MAX3) |
| 3 | The row number and the `CH` column: the channel of each row (a single plane has no `Slice` column) |
:::

**The Results window** is the table every Analyze command writes to: Measure, Analyze Particles, the ROI Manager, Histogram statistics. One row per measurement. Its numbers are written **exactly as ImageJ writes them**: a value copied from it is the same text as in Fiji. The window shows at most 20,000 rows on screen; save the table as CSV to get them all.

### Threshold and segment

![The Threshold window over a projection, with the red overlay.](img-en/ch13a/seuil.png){.shot width=88%}

::: legend
| n | what it is |
|--|--------------|
| 1 | The method |
| 2 | The lower and upper sliders |
| 3 | The overlay: the pixels kept, in red |
| 4 | [Apply]{.ui} |
:::

- [Image › Adjust › Threshold…]{.ui} (<kbd>Shift</kbd>+<kbd>T</kbd>): the sliders only change the **display** until you press [Apply]{.ui}. A pixel exactly on a threshold counts as above it.
- [Image › Adjust › Auto Threshold]{.ui} (the 17 global methods of Fiji, *Try all* included) and [Auto Local Threshold]{.ui} (9 local methods).
- [Process › Binary]{.ui}: Convert to Mask, Erode, Dilate, Open, Close-, Fill Holes, Outline, Skeletonize, Distance Map, Ultimate Points, **Watershed**, Voronoi.
- [Process › Find Maxima…]{.ui}: one point per local maximum, with a live preview; outputs Count, Point Selection, List, Segmented Particles…
- [Analyze › Analyze Particles…]{.ui}: counts and measures the objects of a thresholded 8, 16 or 32-bit image, slice by slice on a stack.
- **Fiji**: [Analyze › 3D Objects Counter]{.ui} (objects in 3D, through the slices), [Plugins › Skeleton › Skeletonize (2D/3D)]{.ui} and [Analyze › Skeleton › Analyze Skeleton (2D/3D)]{.ui}, [Analyze › Local Thickness]{.ui}, and [Plugins › Analyze › Cell Counter]{.ui} for counting by hand.

::: tech
- A polygon, freehand or wide-line selection covers exactly the pixels ImageJ covers (its `PolygonFiller` rule): a pixel centre on a left edge is outside, on a right edge inside. The triangle (0,0)–(4,0)–(0,4) covers **10 pixels**.
- Analyze Particles on a binary image with no threshold takes 255 as the objects. An RGB image must be thresholded with [Image › Adjust › Color Threshold…]{.ui} first.
- Heavy steps on a 5735 × 5735 image take seconds: measured in a browser, segmented Find Maxima about 10 s, Watershed about 11 s.
:::

## 13A.7 Co-localisation

[Analyze › Colocalization…]{.ui} compares two channels (or two images) pixel by pixel, over the whole image or inside a selection.

![Colocalization of channel 2 (GFP) and channel 3 (Pecam1) with Costes' automatic thresholds; the table is scrolled to its threshold columns.](img-en/ch13a/coloc.png){.shot width=88%}

::: legend
| n | what it is |
|--|--------------|
| 1 | The result table |
| 2 | The 2D histogram (log counts, regression line, thresholds) |
| 3 | The thresholds used (T1, T2, pixels above both, `THRESHOLDS = Costes (ok)`) |
:::

- **Thresholds**: [None (above zero)]{.ui}, [Manual]{.ui} or [Costes automatic]{.ui}; [Exclude zero-zero pixels]{.ui} leaves out the background where both channels are 0.
- **Results**: Pearson's r (all pixels, and above both thresholds), Manders' M1 and M2, the thresholded tM1 and tM2 (the column header names the denominator chosen in [tM1 / tM2 denominator]{.ui}), the Costes threshold, Li's ICQ and the overlap coefficient.
- [Analyze › Colocalization › Coloc 2]{.ui} runs Fiji's Coloc 2 with its own options.

::: example
**Manders' M1 on four pixels.** Channel 1 has the values 100, 50, 30 and 20 (total 200). Channel 2 is above its threshold on the first two pixels only. M1 = (100 + 50) / 200 = **0.75**: three quarters of the channel 1 signal sits where channel 2 is present.
:::

::: see
The **Graphs** tool of the viewer (§ 12.9) draws a density map of two channels with Pearson and Manders over the voxels of the volume on screen, in 3D. The Colocalization command works on one 2D image or one selection, with Costes' automatic thresholds; Coloc 2 adds Costes' significance test.
:::

## 13A.8 Filters, contrast and the frequency domain

Every filter dialog has a **[Preview]{.ui}** box: you see the result on the visible area before you commit. On a very large image, if memory is short, the dialog says *Not enough memory for a live preview* instead of the preview.

| Family and menu | Commands |
|------------|---------------------------------|
| **2D filters**, [Process › Filters]{.ui} | Gaussian Blur, Median (radius ≤ 100), Mean, Minimum, Maximum (radius ≤ 1000), Unsharp Mask, Convolve (kernel up to 31 × 31), Variance, Top Hat |
| **3D filters**, [Process › Filters]{.ui} | Gaussian Blur 3D, Median 3D, Mean 3D, Minimum 3D, Maximum 3D, Variance 3D (radius or sigma in X, Y and Z) |
| **Background**, [Process › Subtract Background…]{.ui} | rolling ball or sliding paraboloid, radius 50 pixels by default |
| **Contrast**, [Process › Enhance Contrast…]{.ui} and [Enhance Local Contrast (CLAHE)]{.ui} | 0.35 % saturated pixels by default; normalise, equalise |
| **Noise**, [Process › Noise]{.ui} | Despeckle, Remove Outliers, Remove NaNs, Add Noise, Salt and Pepper |
| **Image math**, [Process › Math]{.ui} and [Process › Image Calculator…]{.ui} | Add, Subtract, Multiply, Log, Gamma…; one image with another |
| **Frequency**, [Process › FFT]{.ui} | FFT, Inverse FFT, Bandpass Filter, Custom Filter, FD Math (padded size at most 8192 × 8192) |
| **Relief**, [Process › Shadows]{.ui} | shadows from 8 directions |
| **Fiji**, [Image › Adjust › Bleach Correction]{.ui} and [Plugins › Process › Anisotropic Diffusion 2D]{.ui} | bleaching correction of a timelapse stack; edge-preserving smoothing |

::: warning
**The background is already subtracted.** The pipeline removed the background of the processed volume (chapter 5). Running [Subtract Background…]{.ui} on it acts a **second time** on already-cleaned 8-bit data, which can eat faint signal. Use it on an image read from the **original TIFF**, which is raw.
:::

- **Light background is off by default** in Subtract Background, unlike ImageJ, because fluorescence images have a dark background. Your last choice is kept for the session.
- **Bleach Correction** (Simple Ratio, Exponential Fit, Histogram Matching) corrects the fading of a timelapse **on your copy**. The viewer itself still does not compensate bleaching (§ 5.13).
- The FFT of an **RGB** image transforms its brightness (HSB) and puts it back into the colours.

::: note
The viewer's own Gaussian filter (chapter 11) is a display setting of the 3D view. The filters here change the pixels of your copy, and can be undone while memory allows.
:::

## 13A.9 Views and figures {.page}

![A stack with its Orthogonal Views: the XZ and YZ cuts follow the crosshair.](img-en/ch13a/vues-orthogonales.png){.shot width=88%}

::: legend
| n | what it is |
|--|--------------|
| 1 | The XY image (the stack) |
| 2 | The XZ view |
| 3 | The YZ view |
| 4 | The crosshair: click any of the three images to move it |
:::

- [Image › Stacks › Orthogonal Views]{.ui} (<kbd>Shift</kbd>+<kbd>H</kbd>): XZ and YZ cuts beside the stack, updated live when you click or change slice. They are refused when the slices are more than 100 times as far apart as the pixels.
- [Image › Stacks › 3D Project…]{.ui}: a rotating projection of the stack (Nearest Point, Brightest Point or Mean Value; rotation about X, Y or Z), as a new stack.
- [Image › Hyperstacks › Temporal-Color Code]{.ui}: colours each frame of a timelapse by its time, in one image.
- **Lookup tables**: [Image › Lookup Tables]{.ui} holds ImageJ's tables (Fire, Grays, Ice, Spectrum, HiLo…) and the **34 tables of Fiji** (mpl-viridis, glasbey, Thermal…). [Image › Color › Display LUTs]{.ui} shows them all; [Edit LUT…]{.ui} changes one.
- **On the picture**: [Analyze › Tools › Calibration Bar…]{.ui}, [Analyze › Label]{.ui}, scale bar and grid ([Analyze › Tools]{.ui}), overlays ([Image › Overlay]{.ui}: Add Selection <kbd>b</kbd>, Flatten), [Image › Stacks › Make Montage…]{.ui}.
- **Plots**: [Analyze › Plot Profile]{.ui} (<kbd>k</kbd>), [Image › Stacks › Plot Z-axis Profile]{.ui}, [Analyze › Surface Plot...]{.ui}, [Analyze › Histogram]{.ui} (<kbd>h</kbd>). Plot and table windows export PNG and CSV.

![Temporal-Color Code: each plane of the stack coloured by its position, with its colour scale.](img-en/ch13a/code-couleur-temporel.png){.shot width=70%}

::: example
On the demo embryo, the slices are 5.54 µm apart and the pixels 1.28 µm wide: a ratio of about 4.3, well within the limit of 100: Orthogonal Views opens.
:::

::: note
Text drawn into an image (labels, calibration bar, plot titles) uses the browser's font at ImageJ's positions: it looks slightly different from a Fiji figure.
:::

## 13A.10 Opening other images: Open from Library and files {.page}

[File › Open from Library…]{.ui} brings **any dataset of the site** into the Advanced view, without opening it in the viewer.

![Open from Library on the timelapse demo, in Z-stack mode.](img-en/ch13a/bibliotheque.png){.shot width=92%}

:::::: cols
::::: col
::: legend
| n | what it is |
|--|--------------|
| 1 | [Search datasets]{.ui} |
| 2 | Type chips |
| 3 | The [TIFF]{.ui} badge: the dataset has an original TIFF (shown once the card is selected) |
| 4 | The dataset on screen ([On screen]{.ui}) |
:::
:::::
::::: col
::: legend
| n | what it is |
|--|--------------|
| 5 | Mode: [Z-stack (projection)]{.ui} or [Oblique plane]{.ui} |
| 6 | The result line, before anything is read |
| 7 | [Open]{.ui} |
:::
:::::
::::::

::: steps
1. Pick a dataset on the left (search, filter by type).
2. On the right, choose **Z-stack (projection)** (first and last slice, projection type, *Stack (no projection)* included, resolution, and the timepoint of a timelapse) or **Oblique plane** (yaw, pitch, roll, position, slab thickness). A photograph opens as it is.
3. Read the **Result** line: size, channels, bit depth and memory, and for a TIFF how much will be downloaded.
4. [Open]{.ui}. The status bar shows the progress; [Cancel]{.ui} stops it and no image is opened.
:::

- A card marked **TIFF** (click a card to see whether it carries the badge) reads its z-stacks from the **original TIFF**: raw intensities at the TIFF's own bit depth (16-bit stays 16-bit), only the slices of your range downloaded. Every other dataset opens from the processed volume (background subtracted, 8-bit).
- A TIFF exists only where the operator built the **download bundles** (§ 8.7). No badge anywhere? Ask the operator.
- A request that does not fit the memory of the view is refused **with its size, before anything is read**: *This stack needs … in memory and the Advanced view can use …*.

::: tech
The browser asks the server for the page table of the TIFF (`api/tiff-index`, headers only), then downloads only the strips it needs with byte ranges, at most **6 requests per second** per host, so that a firewall does not take the stream for an attack. On a host whose proxy refuses multi-range requests, it asks one range per request.
:::

### Files from your computer

- [File › Open…]{.ui} accepts TIFF, PNG, JPEG, GIF, BMP, text images, `.roi` selections, ROI sets (`.zip`) and lookup tables (`.lut`). Pictures larger than 268 million pixels are refused.
- TIFF stacks and hyperstacks are read **as ImageJ reads them** (channels, slices, frames, calibration, lookup tables). A multi-page TIFF without an ImageJ description opens as a **z-stack**. The composite TIFF of a download bundle opens as a real hyperstack.
- **Saving**: [File › Save As › Tiff…]{.ui} (<kbd>Ctrl</kbd>+<kbd>S</kbd>): an ImageJ hyperstack TIFF that Fiji reopens with its calibration, lookup tables and display ranges. [PNG…]{.ui} saves the picture as displayed, [Jpeg…]{.ui} the plane on screen (quality 85 by default), [Results…]{.ui} the measurement table.

## 13A.11 Your work is saved in this browser

Every step you take is **journalled in the browser** as you go (its IndexedDB storage). Nothing is sent to the server.

![Reopening a figure that has saved work.](img-en/ch13a/reprendre.png){.shot width=52%}

::: legend
| n | what it is |
|--|--------------|
| 1 | [Resume the saved work]{.ui} |
| 2 | [Start again from the data]{.ui} |
:::

- **Reopening the same figure** asks *Resume your work?* with the date of the saved work. [Start again from the data]{.ui} never deletes it: it stays in [File › Recover…]{.ui}. Work from both sources of a figure (original TIFF and processed volume) is offered separately. Library images opened beside the figure come back with it, in their panels.
- [File › Recover…]{.ui} lists every saved session (date, number of images) with [Restore]{.ui} and [Discard]{.ui}, and [Delete all saved work]{.ui}.
- **Held images.** If a tool or the memory an image needs is not available, it comes back as it was stored and a message says so (*Some images were only partly restored: your changes to them are not saved.*). The stored copy is kept untouched, but new changes to these images are **not saved**: reload when the tool is available, or save them as TIFF.
- **A partial restore keeps the stored copy.** If some images cannot come back (damaged copy, too large for this device), the others do, a message counts the missing ones, and the saved session is kept until you decide.
- **Leaving** with unsaved images asks *Unsaved work*: [Save as TIFF…]{.ui}, [Keep for later]{.ui} (stays in this browser) or [Discard]{.ui}. If the browser cannot store everything, the page stays open and says *Work not stored*.

### When the engine stops answering

The calculations run in a separate engine (a *Web Worker*). If it stays silent for **20 s** (**60 s** during a long step, **3 s** after you pressed [Cancel]{.ui}), the Studio asks *The calculation engine is not answering*: [Wait]{.ui} (the default) or [Restart engine]{.ui}, which then offers to recover your work from the last snapshot. Nothing is stopped without asking. If the engine crashed, *The calculation engine stopped* offers [Recover]{.ui} or [Not now]{.ui}.

::: remember
- The saved work lives in **this browser, on this computer**. Another browser, another computer, a private window or clearing the site's data: it is not there.
- Table and plot windows are not kept across a reload; the **Results** table is, up to 100,000 rows (save longer tables as CSV).
- The only durable copy is a **file**: save a TIFF.
:::

::: tech
Each plane is stored as its own block, so a stack larger than one browser value (about 133 MB in Chromium) is still saved. Closing the Studio in one tab never erases a session resumed in another tab.
:::

## 13A.12 Memory: what fits

A browser page cannot use all the memory of the computer. The Advanced view takes a **budget** and stays inside it, so that a large image is refused politely instead of crashing the tab.

- **The budget** is a quarter of the memory the browser reports, at least **512 MiB** and at most **2 GiB**; **1 GiB** when the browser does not report it. [Image › Show Info…]{.ui} states it: *Memory for this view: … MB (images, undo steps and caches share it).*
- **Images, undo copies and caches share it.** A step whose result fits only without its undo copy asks *Not enough memory to keep an undo step*: [Run without undo]{.ui} runs it, but it cannot be undone.
- **Refused before reading**: a resolution that does not fit is marked *too large for this device*; a library read that does not fit gives its size and the budget; a Z Project *Stack* that does not fit says *The stack does not fit in memory*. An image is limited to **1,048,576 planes** and **64 channels**.
- A grid of split channels that uses more than half of the budget warns *Memory is getting full: close the source image to free it.*

![How the budget is chosen and shared.](img-en/ch13a/memoire.svg){width=96%}

::: example
**A 5735 × 5735 plane, 3 channels.** At 8 bits it weighs 5735² × 3 bytes ≈ **94 MiB**; with its undo copy, 188 MiB: it fits everywhere. Converted to 32 bits it weighs **376 MiB**, 753 MiB with its undo copy: too much for a 512 MiB budget (2 GB device), fine for 1 or 2 GiB.
:::

::: tech
- Chromium browsers report the device memory rounded, at most 8 GB, which gives the 2 GiB ceiling. Firefox and Safari do not report it: 1 GiB.
- The picture on screen is drawn from tiles kept on the graphics card, in a separate cache of at most 256 MiB, taken from the platform's GPU budget once the viewer's volume is paid for, never below 32 MiB. It does not count in the budget above.
:::

## 13A.13 Where it differs from ImageJ and Fiji {.page}

The goal is ImageJ's behaviour, number for number. A few differences are deliberate; a few are known limits.

| Deliberate change | Why |
|---|---|
| [Clear]{.ui} and [Clear Outside]{.ui} use 0 (black), [Fill]{.ui} the maximum | fluorescence images have a dark background |
| Convert to Mask and Threshold [Apply]{.ui} create a **new** image | the source stays available for measurement |
| The channel bar has a `c: all` position | the channels of a stack stay in one image |
| Subtract Background: Light background off by default | dark background, as above |

**Known limits**:

- a few Fiji methods differ by a pixel or a grey level on some images (Auto Local Threshold Phansalkar, Auto Threshold Li on 16-bit, Bleach Correction Exponential Fit on rounding ties, Anisotropic Diffusion within one grey level);
- Analyze Skeleton may prune and list branches in another order; Coloc 2 stops its Costes search by another rule and writes fewer log columns; Directionality analyses at most 100 pieces;
- plot symbols are all drawn as squares; text uses the browser's font;
- two ImageJ commands are not in the Studio yet: [Image › Overlay › Add Image…]{.ui} and [Edit › Selection › Image to Selection…]{.ui}.

::: why
**Why rewrite rather than run Fiji?** Fiji is a Java programme: a browser cannot run it. ImageJ's code is in the public domain, so the Studio ports it. Fiji's plugins are under the GPL licence: their code was never read, and each command was rebuilt from published methods and checked against the outputs of a real Fiji. The platform contains none of Fiji's code, at the price of the small differences above.
:::

::: see
Chapter 13B: recording and running **ImageJ macros** in the Advanced view, and the folders of your computer a macro may use.
:::
