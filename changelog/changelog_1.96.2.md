## [CHANGED]
- **An image being loaded is a window of its own, with its own progress bar**: opening a stack in the Advanced Studio (Z Project, Stack, from the original TIFF or the processed volume) now creates the image window at once and shows a loading card in the middle of it (what is being read, the percentage, a Cancel button), instead of one bar at the bottom of the screen. Closing the window, or Cancel, stops only that load.
- **Several images can load at the same time**: a load no longer holds the busy state of the commands, so *Projection Z…* (or any other command on another image) can be started while a first image is still downloading; the second image opens as a second window with its own bar. Each image takes the focus when it is done, unless you are working on another one.

## [FIXED]
- **The Process channels separately tick box was not on the same line as its text**: in the Studio's dialogs a tick box and its label were stacked on two lines; they are side by side now.
- **Process channels separately split the active image, not the one just loaded**: the split now runs on the image the load made, and waits for a running operation instead of silently doing nothing.
