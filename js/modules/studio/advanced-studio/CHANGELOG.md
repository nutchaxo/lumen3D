# Changelog — Advanced Studio

## 1.8.6 - 2026-12-18
- **A real description**: the plugin page now says what the plugin does, how to use it with the real button and label texts, and what to know before relying on it (data types, saved state, exports, limits), checked against the plugin's code.
- **Real pictures**: 4 annotated captures of the running viewer on a real mouse embryo dataset (E8.5, Egfl7-GFP / DAPI / Pecam1) replace the schematic cover drawing.
- **A logo**: the plugin has its own mark, its icon on a tile coloured by placement, in the plugin list, the marketplace and its page.

## 1.8.5 - 2026-12-17
- **Correct author**: the plugin is now credited to Morgan CLIMENT, who wrote it, instead of the lab name; shown in the Plugins tab and the marketplace.

## 1.8.4 - 2026-12-17
- **An example illustration**: a cover picture (`assets/cover.webp`, declared as `images` in `plugin.json`) shown in the Plugins tab and the marketplace. It is a schematic drawing of what the plugin does, not a screenshot.

## 1.8.3
- **An image being loaded is a window of its own, with its own progress bar**: opening a stack (Z Project, Stack, from the original TIFF or the processed volume) creates the image window at once and shows a loading card in the middle of it (what is being read, the percentage, a Cancel button), instead of one bar at the bottom of the screen. Closing the window, or Cancel, stops only that load.
- **Several images can load at the same time**: a load no longer holds the busy state of the commands, so another command can be started on another image while a first one is still downloading; the second image opens as a second window with its own bar.
- **Z Project always opens one composite**: the *Process channels separately* option of 1.8.2 is gone. The flattened image is one composite with an element per channel (channel slider, Image › Color › Split Channels when separate images are wanted).
- **Tick boxes are on the same line as their text**: in the Studio's dialogs a tick box and its label were stacked on two lines.

## 1.8.2
- **Process channels separately when flattening a stack**: the Z Project dialog gained a *Process channels separately* option, shown when the figure has several channels (removed again in 1.8.3).

## 1.8.1
- **Stability release, 100 findings fixed**: session restore reports per image and never deletes a stored session because one image could not be restored; every memory reservation is made before the allocation and released exactly once; long passes (colocalisation, stack statistics, inserting planes, median cut) can be cancelled; macro arrays are capped like ImageJ's *Out of memory*; oversized files are refused before they are read.

## 1.8.0
- **The last ImageJ 1.54p / Fiji commands**: 3D filters and 3D Project, Orthogonal Views, FFT extras (FD Math, Inverse, Redisplay), Shadows and the 34 Fiji lookup tables, Calibration Bar and Label, Window/Level and Color Balance, Color Threshold, the LUT editor, the gel analyzer, Line Graph, Surface Plot, Plot XY Profile, Magic Montage, and the Fiji tools Skeletonize 2D/3D, 3D Objects Counter, Temporal-Color Code, Anisotropic Diffusion 2D and Bleach Correction.

## 1.7.0
- **ImageJ macros are finished**: extension points for macro extensions, `open` / `save` / `raw` / `newImage` hooks, sequences, Bio-Formats-style reading of TIFF, BMP/PGM/FITS/GIF/AVI and LSM files, batch Convert and Measure, and the Overlay, Plot, Fit and text functions.

## 1.6.0
- **Macro Recorder, `#@` parameters, installed and startup macros, Batch and Math macros**: the Recorder writes what you do as a macro, `#@` parameters open their own dialog, macros can be installed in the menus or run at startup, and the Batch and Math macro dialogs are available.

## 1.5.0
- **Macros read and write your files**: file functions of a macro act on folders you grant in the Macro Editor's Files section, never on the server, the datasets or the network.

## 1.4.0
- **ImageJ macros in the Studio**: `.ijm` macros run in the Studio's worker, with an editor, a Log window and a Macro Error window.

## 1.3.0
- **ImageJ stacks**: images are channels × slices × frames with the StackWindow sliders, the Image › Stacks, Hyperstacks, Type and Color menus, 24-bit RGB images, the *Process Stack?* question, and TIFF stacks and hyperstacks read and written as ImageJ does.
