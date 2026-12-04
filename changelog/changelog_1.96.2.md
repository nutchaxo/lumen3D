## [CHANGED]
- **An image being loaded is a window of its own, with its own progress bar**: opening a stack in the Advanced Studio (Z Project, Stack, from the original TIFF or the processed volume) now creates the image window at once and shows a loading card in the middle of it (what is being read, the percentage, a Cancel button), instead of one bar at the bottom of the screen. Closing the window, or Cancel, stops only that load.
- **Z Project always opens one composite**: the *Process channels separately* option of 1.96.1 is gone. The flattened image is one composite with an element per channel (the channel slider, Image › Color › Split Channels when separate images are wanted), so there is no duplicate of the channels next to it.
- **Several images can load at the same time**: a load no longer holds the busy state of the commands, so *Projection Z…* (or any other command on another image) can be started while a first image is still downloading; the second image opens as a second window with its own bar. Each image takes the focus when it is done, unless you are working on another one.

## [FIXED]
- **Tick boxes were not on the same line as their text**: in the Studio's dialogs a tick box and its label were stacked on two lines; they are side by side now.
