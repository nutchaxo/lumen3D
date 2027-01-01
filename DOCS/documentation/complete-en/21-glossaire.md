# 21. Glossary

::: chapter-intro
- Terms are listed in **alphabetical order**. Each definition fits in one or two sentences.
- "→ chapter N" sends you to where the word is explained in detail.
- Names in square brackets, like [Studio]{.ui}, are the ones you see on screen.
:::

::: glossary
Advanced view, Advanced Studio
: The second view of the Studio ([Advanced]{.ui}, next to [Simple]{.ui}), added by the Advanced Studio plugin: ImageJ and Fiji commands on a copy of the figure or of any dataset of the site, in your browser. The published data never changes. → chapter 13A

Apron (border)
: An extra voxel around a brick, copied from its neighbours, so that filtering leaves no seam between two bricks. Bricks of formats 4 to 6 are 66³ for 64³ of useful data. → chapter 7

Atlas
: A large 3D texture in graphics memory where the bricks to display are stored, like the pigeonholes of a locker. → chapter 10

Atomic
: Said of an operation that succeeds in full or not at all, with no intermediate state visible. Publishing a dataset is atomic. → chapters 8 and 17

Background conversion
: Converting a dataset on the server with no administration page open. A Python server does it by itself; a PHP host needs a scheduled task. → chapters 17 and 18

Background noise
: Stray signal present even where there is nothing to see (scattered light, sensor electronics). → chapter 5

Batch (of bricks)
: A set of bricks requested together from the loader, which handles its cancellation and returns a summary (delivered, failed, skipped). → chapter 10

Batch (macro)
: Running one macro on every image of a folder ([Process › Batch › Macro…]{.ui}) and saving the results in another folder, in the format you choose. → chapter 13B

Bit depth
: The number of bits per value: 8 bits give 256 levels, 16 bits give 65,536. → chapter 4

Blue-green (deployment)
: An update method: the new version is prepared next to the old one, tested, then swapped in; the old one stays available for a rollback. → chapter 18

Bounding box
: The parallelepiped that surrounds the whole volume. A click that reaches only this box, with no visible structure beneath, is not a valid measurement. → chapter 12

Brick
: A small cube of 64×64×64 voxels: the unit in which a volume is cut up and loaded. → chapter 7

Cache
: Memory where what has already been downloaded is kept so that it is not requested again. → chapter 10

Calibration (physical)
: The real size of a voxel, in micrometres, in each direction. Without it, the scale bar and measurements do not exist. → chapters 4 and 9

Catalogue
: Two meanings to tell apart: the list of the site's datasets, generated on demand from the files, and the signed list of plugins behind a marketplace, from which tools are installed. → chapters 3 and 15

Cell tracking
: Following each cell from frame to frame in a time-lapse (trajectories, lineages, divisions). → chapter 8

Channel
: One image of the same object for a given fluorescence colour (for example DAPI, Pecam1, Sox2). → chapter 4

Channel Split
: The panel of the [Decompose by channel]{.ui} tool: one picture per channel next to the 3D view. Its main picture carries a red frame that shows what the export captures. → chapter 12

Colocalization (Pearson, Manders)
: How much two channels light up the same places. Pearson's *r* measures how their intensities rise together (from −1 to 1); Manders' M1 and M2 give the share of each channel's signal that lies where the other has signal. The Graphs density map shows *r*, M1 and M2; [Analyze › Colocalization…]{.ui} of the Advanced view adds Costes' automatic thresholds. → chapters 12 and 13A

Column (compression)
: In format 5, one of the five ways to store a level: lossless, ±2, ±4, light (WebP 80), very light (WebP 50). Format 6 keeps only two: lossless (`ll`) and WebP Q30. Chosen in the quality matrix. → chapters 7 and 10

Confocal (microscope)
: A microscope that records only the light coming from a very thin plane of the specimen, plane after plane; the stack of planes forms the volume. → chapter 4

Context (page or panel)
: The situation a page runs in: alone, or embedded as a panel (Compare, split view). A plugin loads in a panel only if it has declared it can. → chapter 15

Cron (scheduled task)
: The clock of a host: it starts a command at regular intervals. On a PHP host, it is what keeps a background conversion going. → chapter 18

CSP (Content Security Policy)
: A rule given to the browser: run only scripts that carry a single-use code (nonce) and come from the site itself. → chapter 19

CSRF (anti-forgery token)
: An attack in which a third-party site makes a request without your knowledge, from your session. A secret token, required for every change, prevents it. → chapter 19

Cut copies
: In format 5, three re-cut copies of the volume (XY planes, XZ / YZ rows, small oblique bricks) that make the Studio's native cuts fast. → chapter 7

DAPI, Pecam1, Sox2
: The three channels of the demonstration dataset: DAPI stains DNA (the nuclei), Pecam1 marks the vessels, Sox2 the neural tissue. → chapter 4

Data format
: The way a dataset is laid out on disk; numbered 1 to 6. The current format is **6** (the pipeline writes it by default since 0.23.0). Older datasets are converted in place. → chapters 7 and 17

Data integrity
: The [Data integrity]{.ui} tab of the administration panel: a read-only check of every dataset, published or still importing, for missing or extra files and for the latest format. → chapter 14

Dead zone
: In formats 5 and 6, a threshold (0 to 12) below which a lossy-compressed brick puts small values back to 0, so the background stays black; written in one byte at the end of the brick. → chapter 7

Deconvolution
: A calculation that tries to undo the blur of the optics to sharpen the image. Lumen3D does not do it. → chapter 20

Dilation
: An operation that thickens the areas of a mask by one or more pixels. → chapter 5

Display bricks (WebP Q30)
: On a format 6 dataset, the copy of the bricks that the viewer shows by default: WebP at quality 30, much lighter than the lossless data. The Download Center offers it as [Download .q30.zip]{.ui}. → chapters 7 and 12

Ed25519 (signature)
: A digital signature method: a "wax seal" that only the publisher can apply and that anyone can verify. → chapter 19

Edition
: Which platform is installed: `official`, or `fork_<name>`. A plugin made for another edition is not loaded, unless you force it. → chapters 15 and 18

Embryonic day (E8.5)
: The age of a mouse embryo: E8.5 means eight and a half days after fertilisation. The platform reads the stage from the file name (E8-5 means E8.5). → chapter 8

ESS (Empty Space Skipping)
: Bricks whose voxels are all 0 are neither stored nor traversed, which saves bytes and computation. In formats 4 and 5 the rule is exact (a single non-zero voxel is enough to keep the brick); before, an occupancy threshold of 0.05 % also discarded nearly empty bricks. → chapters 7 and 9

Executor
: Whoever does the work of a data conversion: the browser or the server. It can change along the way, the journal is shared. → chapter 17

Exposure
: A global brightness setting applied to the display; it does not alter the data. → chapter 11

Fast loading
: The [Fast loading]{.ui} switch under the resolution list of a format 6 dataset. On (the default): the display comes from the WebP Q30 bricks, which download quickly. Off: it comes from the lossless bricks, which are larger. It is remembered in the browser. → chapter 10

Fiji
: A distribution of ImageJ with many extra tools, widely used in biology. The Advanced view offers some of them (Skeletonize, 3D Objects Counter, Bleach Correction…), written without Fiji's code and checked against Fiji 2.18.0's results. → chapter 13A

Finalisation
: The last step of a data conversion: the new files replace the old ones in a single move, then the format number is updated. → chapter 17

Fingerprint (hash, SHA-256)
: A short code computed from a file's content: if a single byte changes, the fingerprint changes. It is used to verify a download, a plugin, an import chunk. → chapters 15 and 19

Fluorophore
: A molecule that absorbs light and re-emits it in another colour; it is what labels a structure in the sample. One channel corresponds to one fluorophore. → chapter 4

Fork
: A version of Lumen3D developed and published by someone else. A site follows the official repository or one fork, and can come back. → chapter 18

Frozen core
: The part of the platform a fork must not modify: updater, signature checks, plugin barriers, security policy. The analysis of a fork checks it. → chapter 18

Gamma
: A setting that brightens or darkens the mid-tones without touching the extremes. → chapter 11

GPU
: The graphics card's processor, specialised in parallel computing; it runs the ray marching. → chapter 9

GPU budget
: The amount of graphics memory the viewer may fill with the volume's data. It is **detected** from the card's name (60 % of its memory), or estimated from the class of the card; it halves after each graphics-context loss of the week. There is no setting for it any more. → chapter 10

Granted folder
: A folder of your computer that you allow macros to use, in the [Files]{.ui} section of the Macro Editor, with a mode: [Read-only]{.ui}, [Ask]{.ui} or [Allow]{.ui}. A macro sees it as `/<Folder>/…` and can never go above it. → chapter 13B

Graphs
: The [Graphs]{.ui} tool: a live graph of the data on screen. You choose what goes on X, which variables go on Y and how they are summarised (mean, maximum, count…); the plot follows every choice. In Compare, the curves of every dataset share one plot. → chapters 12 and 13

HDF5
: A scientific file format that stores large arrays of numbers, like a filing cabinet with drawers. Imaris files are one. → chapter 4

Health probe
: A small request (`/api/health`) that checks that the server answers with the right version after an update. → chapter 18

Histogram
: A graph that counts how many voxels have each intensity value; it helps set min and max. → chapter 11

Hyperstack
: An ImageJ image with several channels, slices and frames (C × Z × T). Every image of the Advanced view is one, even a single plane (1 × 1 × 1). → chapter 13A

i18n (internationalisation)
: The mechanism that lets the interface be shown in several languages (English, French, Spanish, Dutch…) and lets more be added. → chapter 16

Idempotent
: Said of an operation that can be repeated without harm: the result is the same as doing it once. This is what makes resumptions safe. → chapter 17

ImageJ
: The reference free software for analysing microscope images. The Advanced view follows ImageJ 1.54p: its menus, its dialogs and its macro language, with results checked against ImageJ's own (chapter 13A.13 lists where it differs). → chapters 13A and 13B

.ims file
: An Imaris file: an HDF5 container that holds the channels, the resolution levels and the metadata of an acquisition. → chapter 4

index.bin
: A binary file of formats 4 to 6 (one per column in formats 5 and 6) that says which pack holds each brick; it replaces the large JSON manifest. → chapter 7

Intensity
: The value of a voxel: how much light was measured at that spot. In the viewer it is relative (0 to 255), not calibrated. → chapters 4 and 11

Journal
: A file kept up to date during a long operation (import, conversion): it notes what is done, which makes it possible to resume after an interruption. → chapter 17

Kabsch (algorithm)
: A method that finds the rotation and shift that best align two clouds of points; used to stabilise a time-lapse. → chapter 8

Lineage, mitosis, fusion
: In cell tracking: the lineage is the sequence of a cell and its descendants; mitosis is a division into two cells; fusion joins two cells into one. → chapter 12

LOD (level of detail) / level
: A version of the volume at a given resolution; level 0 is the finest. → chapter 6

LOD0
: The finest level of detail: the native resolution of the acquisition. → chapter 6

Lossless copy (lossless level)
: The exact copy of a resolution, stored beside its display copy. Exports, downloads and the OME-Zarr export read it, at the resolution on screen; distance picks read the picture on screen. Its interface name is [Lossless]{.ui}. → chapters 7, 10 and 12

Lossless WebP
: A compressed image format that restores the original values exactly; it stores the brick mosaics. → chapter 6

Lossy, lossless compression
: With loss, the file is smaller but the values are slightly modified; lossless, the original values are recovered exactly. Bricks are stored losslessly; format 5 adds, for display only, ±2, ±4 and lossy columns; format 6 keeps only the lossless copy and the WebP Q30 copy. → chapters 6 and 7

LUT (lookup table)
: A table that gives each grey value a colour (Grays, Fire, Green…). In the Advanced view, [Image › Lookup Tables]{.ui} offers ImageJ's tables and the 34 tables of Fiji; a LUT changes the colours shown, not the values. → chapter 13A

Macro
: A small program in ImageJ's macro language (`.ijm` file) that repeats a series of commands. The Advanced view runs it in the background, with no access to the network, the site's datasets or the server. → chapter 13B

Manifest
: A file that describes the content of a dataset (levels, bricks, packs). → chapter 7

Marketplace
: The store of plugins inside the [Plugins]{.ui} tab. The official one is signed and approved for you; the plugins of any other wait for your own approval. → chapter 15

Mask
: A black-and-white image that says which pixels count (white) and which are discarded (black). → chapter 5

Matrix (quality)
: The "resolution × compression" table of the quality panel of a format-5 dataset: one row per level, one column per compression; each cell shows its size and graphics memory. A format 6 dataset shows the resolutions alone, with a note that the display is WebP Q30. → chapter 10

Median filter
: Replaces each value with the median of its neighbours: it removes isolated spots without blurring the edges. → chapter 5

Migration
: Updating an already published dataset to a more recent format, without going through the pipeline again. → chapter 17

MIP (maximum intensity projection)
: An image where each pixel takes the strongest value met along an axis. → chapters 7 and 12

Morphological opening
: Erosion followed by a dilation: it erases small isolated dots of a mask and keeps the large shapes. → chapter 5

Mosaic
: Several small images pasted into one large one; a brick is stored as a mosaic of its slices. → chapter 7

Nonce
: A random single-use code, drawn at each page load, which authorises the site's scripts. → chapter 19

Opacity
: A factor applied to a channel's intensity: 0 makes it invisible, 1 leaves it at full intensity. It is not the tissue's physical absorption, which exists (as a constant) only in Natural fluorescence mode. → chapter 11

Optical section, focal plane
: The image of a thin slice of the specimen, sharp at a given depth. The section thickness is the distance between two planes (3.0 µm in the demonstration dataset). → chapter 4

Orthogonal views
: Three views of a stack at right angles: the slice (XY) and the two side cuts (XZ, YZ), joined by a crosshair that moves all three ([Image › Stacks › Orthogonal Views]{.ui}, <kbd>Shift</kbd>+<kbd>H</kbd>). → chapter 13A

Pack
: A `.bin` file that groups many bricks to limit the number of downloads. → chapter 7

Page table
: A table that says where each brick is in the atlas, like a plan of the lockers. → chapter 10

Page version
: A saved copy of a page built in the editor. Each page keeps up to 50 versions; activating one first saves the live page as another version, so nothing is lost. → chapters 14 and 16

PBKDF2
: A method that turns a password into a fingerprint that is deliberately slow to compute (the server sets the number of rounds), to discourage mass guessing. → chapter 19

Percentile
: The value below which a given percentage of the measurements lie: the 99th percentile is exceeded by 1 % of the values. → chapter 5

Photobleaching
: Progressive loss of fluorescence of a sample lit for a long time. In a time series, the signal then drops without the structure changing. The Graphs tool plots the levels the pipeline measured; [Bleach Correction]{.ui} in the Advanced view corrects a copy. → chapters 5, 12 and 13A

Pivot
: The moment of the update when a supervisor replaces the old site folder with the new one, restarts the server and checks that it answers; otherwise it goes back. → chapter 18

Pixel
: The smallest element of a 2D image. → chapter 4

Planes
: The `planes/` folder of format 2: one file per z plane of the native level, to read an XY slice without loading 64 planes. → chapter 7 (and 17)

Plugin
: An optional tool added to the platform (measurement, capture, filter, graph…), installed from a marketplace or sent as a `.zip`. It lands in one of four places: the toolbar, the channel panel, the list of render modes or the Studio. → chapters 12 and 15

PNG
: A lossless image format; the planes of format 2 are 512×512 PNG tiles. → chapter 7 (and 17)

Poisson noise
: Random variation of a weak signal, due to the limited number of photons received: the weaker the signal, the grainier it looks. Camera noise is added to it. → chapter 5

Process Stack
: The question [Process all N images?]{.ui} that the Advanced view asks before a filter on a stack: [Yes]{.ui} treats every slice, [No]{.ui} only the one on screen. → chapter 13A

PSF (point spread function)
: The blurred shape that optics give to a point of light. Deconvolution tries to undo it; Lumen3D does not correct it. → chapter 20

Pyramid
: A set of versions of the volume at increasingly coarse resolutions, stacked like the floors of a pyramid. → chapter 6

Q30 (WebP Q30)
: The lossy WebP setting (quality 30, with a dead zone) of the display copy of format 6. It keeps the look of the volume at a fraction of the size of the lossless copy. → chapters 7 and 10

Quaternion
: Four numbers that describe a 3D rotation without gimbal lock; they are used to store an embryo's orientation. → chapter 12

Ray marching
: For each pixel of the screen, a ray is followed through the volume, accumulating colour and opacity. → chapter 9

Recorder
: The window that writes, as macro lines, what you do in the Advanced view ([Plugins › Macros › Record…]{.ui}); [Create]{.ui} turns the lines into a macro you can run again. → chapter 13B

Registration
: Aligning the successive frames of a time-lapse to compensate for the embryo's movement (Kabsch algorithm). → chapter 8

ROI, ROI Manager
: A region of interest: a selection drawn on an image (rectangle, oval, freehand…). The ROI Manager keeps a list of them so that the same regions can be measured on every slice or channel. → chapter 13A

Rollback
: Automatic return to the old version when the new one does not start. The Python server does it; PHP hosting does not. → chapters 18 and 19

Sample (rendering)
: A value read at one point of the volume during ray marching. A ray takes hundreds of them. → chapter 9

Sandbox
: A cage in which a third-party plugin runs: it sees neither the page nor your cookies, and can ask only for what it has explicitly been allowed. → chapter 15

Saturation
: A value that exceeds the maximum representable and is clipped. The pipeline deliberately saturates the brightest 0.1 % of voxels (`sig_max`). → chapter 5

Shader
: A small program run by the graphics card; the viewer's does the ray marching. → chapter 9

Signature
: See Ed25519. → chapter 19

Specimen
: The name the institution gives to what it observes (embryo, organ…); it changes throughout the interfaces. → chapter 16

SRI (Subresource Integrity)
: The expected fingerprint of a script or style sheet, written into the page: if the loaded file differs, the browser refuses it. → chapter 19

Stack (C × Z × T)
: In the Advanced view, an image made of several planes: C channels, Z slices and T frames. ImageJ numbers the planes channel first, then slice, then frame (counting c, z and t from 0: plane `t·C·Z + z·C + c + 1`). → chapter 13A

Staging
: A private area where imported files arrive before publication; it is never reachable by URL. → chapters 17 and 19

Stereomicroscope
: A low-magnification microscope that gives a colour image of the whole embryo; it produces the 2D-type photographs. → chapter 12

Storage
: The [Storage]{.ui} tab of the administration panel: how the disk of the platform is used (published data, imports and trash, code, other files, free space), per dataset. → chapter 14

Streaming
: Progressive loading: what has arrived is displayed and completed continuously, without waiting for the whole file. → chapter 10

Studio
: The figure tool: cropping, annotations, scale bars and image export for publication (its [Simple]{.ui} view). With the Advanced Studio plugin it gains a second view, [Advanced]{.ui}, that analyses the figure like ImageJ. → chapters 12, 13 and 13A

Super-block
: A group of 4×4×4 neighbouring bricks that a pack stores together so that a region is read in one piece. → chapter 7

Three.js
: A JavaScript library that simplifies 3D display in the browser. → chapter 2

Tier
: A priority group of an import: the files that make a dataset openable (metadata, coarsest level) go first. → chapter 17

Time-lapse
: A series of acquisitions of the same specimen over time, each frame being a 3D volume. → chapter 4

Token
: A small code that proves a right: the anti-forgery (CSRF) token of a change, or a "token bucket" that limits the number of requests admitted per second. → chapter 19

Transfer function
: A rule that converts a volume value into colour and opacity. In Lumen3D, it is the chain of window, gamma, opacity and colour in the channel panel; chapter 11 describes it without using this term. → chapter 11

Trilinear interpolation
: Estimating a value between voxels by blending the eight neighbours, which gives a smooth image. → chapter 9

Unit (of conversion)
: A piece of work in a data conversion: a layer of 64 planes, of one channel, for one 512×512 tile. → chapter 17

Visible time range
: The frames of a timelapse that a visitor can reach, chosen by the administrator. The timeline offers only these frames; the data, the `.ims` download and the exports keep the whole series (the download TIFF and MIPs show the first visible frame). → chapters 12, 14 and 17

Voxel
: A pixel in 3D: a small cube with an intensity value. Its real size (in µm) is the calibration. → chapter 4

VRAM
: Graphics-card memory. Its budget limits the atlas size the viewer can use. → chapter 10

WebGL context (loss of)
: A reset of the graphics card by the browser or the driver: the textures disappear. The viewer reloads the view with a reduced memory budget. → chapter 19

WebGL2
: A browser technology that gives access to the graphics card, notably to 3D textures. → chapter 9

White label
: The platform's ability to take on the name, colours, texts and data types of the institution that hosts it, without writing code. → chapter 16

Widget
: A block of content on a page built in the editor (text, image, button…), placed in a column of a section. → chapter 16

Windowing
: Choosing the displayed min and max values: below, black; above, full intensity. → chapter 11

Worker (Web Worker)
: A background process of the browser: it decodes and computes without freezing the screen. → chapter 10

X-gal
: A stain that turns cells expressing a reporter gene blue; the 2D viewer can isolate this stain. → chapter 12

Z Project
: Flattening the slices of a stack into one image along Z: maximum, average, sum, standard deviation… In the Studio it is the dialog that opens the Advanced view on a figure. → chapter 13A

Z-stack
: The set of successive planes of a volume, stacked along the Z axis. → chapter 12

:::
