# 13B. ImageJ macros in the Advanced Studio

::: chapter-intro
- A **macro** is a recipe written in ImageJ's own macro language (`.ijm`). The Advanced view of the Studio (chapter 13A) runs it on the images you have open, in your browser.
- You can **write** a macro, **record** one while you click, **install** your favourites in the menu, and **process a whole folder** of images with one.
- A macro can never reach the network, the site's datasets or the server. It reads and writes only the folders of **your computer** that you hand to it, one by one.
:::

::: note
Everything in this chapter happens inside the **Advanced view** of the Studio, on a `3d` or `live` dataset, in a full page (never in a Compare panel nor on the 2D page). Chapter 13A explains how to open it. The macro menus sit in its ImageJ-style menu bar, in the same places as in Fiji.
:::

## 13B.1 A macro is a recorded recipe

::: analogy
**A lab protocol card.** "Blur with sigma 2, threshold, count the particles above 50 pixels": you could do it by hand on each image, or write it once on a card and let someone follow the card. A macro is that card, and the Studio follows it to the letter, every time.
:::

The language is the one of **ImageJ 1.54p**, complete: every built-in function and namespace of ImageJ either works, or stops with a sentence that names the reason. A macro written for Fiji therefore runs here unchanged, as long as the commands it calls exist in the Studio and it stays within the limits of § 13B.5. A missing command stops it with [*command* is not available to macros: this command is not in the Studio yet.]{.ui}

![The Plugins › Macros menu of the Advanced view.](img-en/ch13b/menu-macros.png){.shot width=100%}

::: legend
| n | what it is |
|---|---|
| 1 | [Install…]{.ui}: put a macro file in this menu (§ 13B.10) |
| 2 | [Run…]{.ui} (a macro file) and [Run code…]{.ui} (typed code) |
| 3 | [Edit…]{.ui}: the Macro Editor (§ 13B.2) |
| 4 | [Startup Macros…]{.ui} (§ 13B.10) |
| 5 | [Record…]{.ui}: the Recorder, also <kbd>U</kbd> (§ 13B.9) |
:::

### Where the macro commands live

| Menu path | What it opens |
|---|---|
| [Plugins]{.ui} › [Macros]{.ui} | [Install…]{.ui}, [Run…]{.ui}, [Run code…]{.ui}, [Edit…]{.ui}, [Startup Macros…]{.ui}, [Record…]{.ui}, [Macro Tools]{.ui}, [Remove Installed Macros]{.ui} |
| [Edit]{.ui} › [Options]{.ui} › [Startup…]{.ui} | the code run at each opening (§ 13B.10) |
| [Process]{.ui} › [Batch]{.ui} › [Macro…]{.ui} | one macro over a folder of images (§ 13B.12) |
| [Process]{.ui} › [Math]{.ui} › [Macro…]{.ui} | a formula applied to every pixel (§ 13B.12) |
| [Window]{.ui} › [Log]{.ui} | the window `print()` writes to |

### While a macro runs

- The macro runs in the Studio's **calculation engine**, a *worker* that works beside the page (§ 10.5). A long loop does not freeze the tab.
- The **menus and command shortcuts are off** during the run: the macro does not wait for you, and a click could not slip between two of its steps. The status line reads [Running macro]{.ui}.
- Leaving the Advanced view while a macro runs ([Back to Simple view]{.ui}, closing the Studio) asks [A macro is running. Stop it and leave?]{.ui}, with [Stop and leave]{.ui} and [Cancel]{.ui}.

::: example
The release notes measured a 512 × 512 loop that reads and writes every pixel (`setPixel(x, y, getPixel(x, y))`): about **0.2 s**, that is 262,144 reads and 262,144 writes.
:::

## 13B.2 Writing and running a macro

[Plugins]{.ui} › [Macros]{.ui} › [Edit…]{.ui} opens the **Macro Editor**: a text area with line numbers, a row of buttons and, underneath, the [Files]{.ui} section (§ 13B.6).

![The Macro Editor: a short macro, an error line in the gutter, the Files section open.](img-en/ch13b/editeur-macros.png){.shot width=90%}

::: legend
| n | what it is |
|---|---|
| 1 | [Run]{.ui}: the whole text (<kbd>Ctrl</kbd> + <kbd>Enter</kbd>) |
| 2 | [Run selection]{.ui}: the selected text, or the line of the cursor when nothing is selected (<kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Enter</kbd>) |
| 3 | [Abort]{.ui}: stop the run (<kbd>Esc</kbd>) |
| 4 | [Open…]{.ui} / [Save…]{.ui}: a `.ijm` or `.txt` file of your computer |
| 5 | [Install]{.ui}: the text becomes your installed macros (§ 13B.10) |
| 6 | The number of the line in error, in red |
| 7 | The [Files]{.ui} section: [Add folder…]{.ui}, [Choose read-only…]{.ui}, the drop zone, and one granted folder with its state, [Mode]{.ui} and [Write]{.ui} |
:::

::: steps
1. Type or paste the macro. The status line under the buttons says [Running…]{.ui}, then [Finished]{.ui}.
2. To try one line, put the cursor on it and press <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Enter</kbd> (like *Evaluate Line* in Fiji).
3. To keep the macro, click [Save…]{.ui}: the browser saves `<name>.ijm` where you choose.
:::

::: note
**The text survives a reload** of the page up to **60,000 characters**. A longer macro shows [This macro is too long to be kept after a reload.]{.ui}: save it as a file. [Open…]{.ui} and [Install…]{.ui} refuse a file over **1 MiB**.
:::

### Run… and Run code…

- [Run…]{.ui} opens your browser's file picker. The macro file you pick is added to the [Files]{.ui} section (§ 13B.6), under `/Files/`, and runs at once. Inside it, `File.directory` is `/Files/`: a macro that opens files sitting next to it on your disk needs that folder granted with [Add folder…]{.ui}.
- [Run code…]{.ui} opens a box [Macro code:]{.ui}, prefilled with the editor's text: handy for a few lines you paste from a colleague.
- A text that starts with `#include` pulls the named file **from your granted folders**, never from the network.

### The Log, the text windows and the errors

`print()` writes to the [Log]{.ui} window, with its [Clear]{.ui} and [Copy]{.ui} buttons; ImageJ's `\\Clear`, `\\Update:` and `\\Close` work. `print("[Notes]", …)` opens a text window named *Notes* in its own tab.

::: tech
**Two limits, two windows.** The [Log]{.ui} keeps the last **100,000 lines** (`LOG_MAX_LINES`, `ij-proc-macro.js`); older lines are replaced by one line [… n lines dropped]{.ui}. The `print()` lines of a [Process]{.ui} › [Math]{.ui} › [Macro…]{.ui} formula run by hand are kept with the step and handed to the Log at the end, at most **10,000** of them (`MAX_LOG` in `ij-macro-math.js`, `LOG_LINES_MAX` in `ij-engine.js`).
:::

An error opens [Macro Error]{.ui} with ImageJ's own text and its `<token>` marker. The link [Show in editor]{.ui} selects the faulty line, whose number turns red in the gutter.

![An error and the Log of the same run.](img-en/ch13b/erreur-macro.png){.shot width=80%}

::: legend
| n | what it is |
|---|---|
| 1 | ImageJ's error text, the faulty word between `<` and `>` |
| 2 | [Show in editor]{.ui} |
| 3 | The [Log]{.ui} window |
:::

## 13B.3 `run()` drives every command

Every command of the Advanced view can be called by its **ImageJ name** with ImageJ's **options string**: `run("Gaussian Blur...", "sigma=2")`. The keys are the first word of each field of the dialog, in lower case.

| You write | It means |
|---|---|
| `sigma=2` | a number field |
| `display` | a ticked checkbox (left out = unticked) |
| `size=50-Infinity` | a text field |
| `title=[My image]` | a value with spaces, in brackets |
| `sigma=&s` | the value of the macro variable `s` |
| `""` (empty options) | the dialog **is shown** and the macro waits for you, as in Fiji |

::: example
**Count the nuclei of the open projection.**

```
run("Gaussian Blur...", "sigma=2");
setAutoThreshold("Default dark");
run("Convert to Mask");
run("Analyze Particles...", "size=50-Infinity pixel display clear summarize");
print("Particles: " + nResults);
```

Five lines, one undo step (§ 13B.4). The [Results]{.ui} window lists one row per particle of at least 50 pixels; the Log prints their count. Without `pixel`, sizes are read in the image's calibrated unit (µm² on a projection of a dataset).
:::

- A macro written for an **older ImageJ** keeps working: old option names (`radius=` of Gaussian Blur, `noise=` of Find Maxima, `red=`/`green=` of Merge Channels…) are translated as ImageJ does.
- An option the dialog does not know is **named** instead of silently ignored: “*command*: the option "*key*" cannot be read by the Studio’s dialog.”
- A choice that is not in the list stops the macro with ImageJ's exact error.

### Commands a macro may not run

A few commands would change the Studio around the macro. They answer [*command* is not available to macros: *reason*]{.ui}:

| Command | Reason given |
|---|---|
| [File]{.ui} › [Open from Library…]{.ui}, the Z Project of the entry | [macros may not open the site's datasets.]{.ui} |
| [Back to Simple view]{.ui}, [Close Studio]{.ui} | [it would close the Studio the macro runs in.]{.ui} |
| [Recover…]{.ui} | [it replaces the open session.]{.ui} |
| [Undo]{.ui}, [Redo]{.ui} | [a macro run is one undo step.]{.ui} |
| [Startup Macros…]{.ui}, [Edit]{.ui} › [Options]{.ui} › [Startup…]{.ui} | [it changes what runs each time the Studio opens.]{.ui} |
| [Remove Installed Macros]{.ui} | [it changes the installed macros.]{.ui} |
| [Record…]{.ui} | [a macro may not drive the Recorder.]{.ui} |

## 13B.4 One run, one undo step

::: remember
- After a macro, [Edit]{.ui} › [Undo]{.ui} brings **each image the run changed** back to its state before the run, however many commands it ran.
- During the run, Undo is refused: “Undo is not available while a macro runs: the whole run is one undo step.”
- If the engine stops in the middle of a macro, the recovered work is the state **before the run** (the journal of § 13A.11 is written once, at the end).
:::

- **Batch mode** (`setBatchMode(true)`): the macro's images stay hidden and temporary. They are never saved with your session, and those still open at the end are closed, unless the macro shows them.
- Each image is committed on its own: [Abort]{.ui} keeps the edits already finished on the other images.
- Short of memory, an image can lose its copy from before the run. The warning says so: “Undo is not available for the macro's changes to *title*: not enough memory.”

::: tip
`Image Calculator` without `create` changes the **first image** when a macro runs it, as in ImageJ. From the menu, its dialog has no such box and the result always opens in a new window.
:::

## 13B.5 What a macro may never do

A macro is code that someone else may have written. The Studio therefore gives it a closed room with a few doors, all of which you open yourself.

![The macro runs in the Studio's engine. It reaches the folders you granted and two browser workspaces, never the network, the site's datasets or the server's files.](img-en/ch13b/bac-a-sable.svg){width=92%}

| Refused | What you see |
|---|---|
| The network: URLs, network paths | [Macros cannot use the network.]{.ui} |
| The site's datasets | [macros may not open the site's datasets.]{.ui} |
| A folder you did not grant | “Folder not granted: *path* — choose it in the Files section of the Macro Editor.” |
| `exec()` (run a programme of the computer) | [exec() is not available in the browser.]{.ui} |
| `eval()` of another script language | [Only macro code can be evaluated in the browser.]{.ui} |
| Macro extensions `Ext.*` | [Macro extensions are not available.]{.ui} |
| The debugger (`debug`) | [The macro debugger is not available.]{.ui} |

::: warning
**`call()` answers only ten Java targets**, the ones a macro uses for small chores: `ij.Prefs.get` and `ij.Prefs.set`, `ij.IJ.freeMemory`, `currentMemory`, `maxMemory` and `pad`, `RoiManager.getName`, `ThresholdAdjuster.setMode`, `ImageWindow.setNextLocation`, `ImagePlus.setDefault16bitRange`. Any other `call()` stops the macro and lists these.
:::

::: tech
`ij.Prefs.set` keeps at most **256 preferences, 8 KB each, 64 KB in all**, in this browser (`localStorage` key `lumen3d.studio.macroPrefs`). `ij.IJ.pad` is limited to a length of **4096**. `setDefault16bitRange` accepts only 0 (automatic): a fixed range (8 to 16 bits) is refused, because the Studio sets the 16-bit display range itself.
:::

::: why
In Fiji, a macro runs with all your rights on the computer: it can delete a folder or send a file anywhere. In a web page that would be unacceptable, since the page comes from a server. So the rule is reversed: **nothing is allowed until you allow it**, folder by folder (§ 13B.6). The site's datasets stay out of reach because a macro must not be able to download a whole collection in a loop.
:::

## 13B.6 Files: the folders you grant

A macro sees **virtual paths**, never the real paths of your disk. Each folder you grant becomes a root: grant `D:\Lab\Embryos` and the macro sees `/Embryos/`.

| Path in a macro | Where it really is |
|---|---|
| `/Embryos/E85/stack.tif` | the file `stack.tif` in the sub-folder `E85` of the folder you granted |
| `/tmp/` | a scratch folder **inside the browser**, one per opening of the Studio; it is cleared the next time the Studio opens, so keep nothing there |
| `/Downloads/` | a browser workspace whose files come back to you through [Download results]{.ui} (§ 13B.7) |
| `getDirectory("home")` | `/home/` |
| `C:\Users\me\data\` (written in an old macro) | the folder you choose for it once, under [Paths written in macros]{.ui} |

`..` stops at the root: a macro cannot climb above the folder you gave it. The names `tmp`, `home`, `macros`, `luts`, `imagej` and `Downloads` are reserved for the Studio's own roots.

::: example
A colleague's macro starts with `dir = "C:\\Users\\anna\\data\\";`. Paste it in the editor: the [Files]{.ui} section finds that path and shows, under [Paths written in macros]{.ui}, a button [Choose the folder for C:\\Users\\anna\\data\\…]{.ui} with a [Use for]{.ui} list of the path's levels. Pick your own folder `Data`: the row now reads [C:\\Users\\anna\\data\\ → /Data/]{.ui} and the macro runs unchanged.
:::

### Granting a folder, step by step

::: steps
1. In the Macro Editor, open [Files]{.ui}. With nothing granted it says “No folder yet. Macros can only use the folders you add here.”
2. Click [Add folder…]{.ui} (or drop a folder on the section) and choose the folder. On Chrome and Edge, [Choose read-only…]{.ui} grants it without writing.
3. Set its [Mode]{.ui}: [Read-only]{.ui}, [Ask]{.ui} (**the default**) or [Allow]{.ui}.
4. Check its state: [Ready]{.ui}, [Needs your permission]{.ui} (click [Allow again…]{.ui}) or [Choose again]{.ui} (click [Choose again…]{.ui}).
:::

| Mode | Reading | New file | Replace, delete, rename an existing file |
|---|---|---|---|
| [Read-only]{.ui} | yes | refused | refused |
| [Ask]{.ui} | yes | yes | the macro **pauses** and asks you |
| [Allow]{.ui} | yes | yes | yes |

The [Write]{.ui} column says where writes land: [In the folder]{.ui} (Chrome, Edge) or [Browser workspace]{.ui} (Firefox, Safari, § 13B.7). If Chrome refuses the write permission, the folder falls back to the browser workspace and the section says so.

::: warning
On Chrome and Edge the section warns: “Chrome refuses some folders (a drive root, your user profile, system folders): choose a sub-folder.” Grant `D:\Lab\Embryos`, not `D:\`.
:::

### The pause of the Ask mode

Under [Ask]{.ui}, the first time a run wants to replace, delete or rename an existing file, the macro stops and a card appears in the editor; the status line reads [Waiting for you…]{.ui}.

![The macro wants to replace a file of a folder in Ask mode.](img-en/ch13b/pause-demander.png){.shot width=75%}

::: legend
| n | what it is |
|---|---|
| 1 | The message, e.g. [The macro wants to replace /demo-images/results.txt.]{.ui} |
| 2 | [Allow for this run]{.ui}: the rest of this run may write freely |
| 3 | [Refuse (macro error)]{.ui}: the macro stops with an error |
:::

A third button, [Abort]{.ui}, stops the run.

### Pickers: counted first, opened on a click

A browser opens a folder or file picker only after a click of yours. So before the run, the editor **counts** the pickers the macro will ask for (`getDirectory("Choose a Directory")`, `File.openDialog`…) and shows [This macro asks for *n* folders and *n* files]{.ui}, with one button [Choose: *prompt*]{.ui} per picker. Cancelling a picker stops the macro, as in Fiji.

Inside a run, a Studio command never opens a picker itself: such a command stops the macro and says it “needs a file chosen by hand: it cannot run from a macro.” Outside a run, [File]{.ui} › [Open…]{.ui} works as usual.

## 13B.7 Firefox and Safari: results come back as downloads

Firefox and Safari do not let a page write into a folder of your computer. The Studio therefore reads the folder as a **copy**, and every write goes to a browser workspace laid over it.

![On Firefox and Safari: the folder is read as a snapshot, the writes stay in the browser, and Download results gives them back.](img-en/ch13b/firefox.svg){width=92%}

::: steps
1. Run the macro as usual. The [Files]{.ui} section counts the changes: [3 changed files]{.ui}.
2. Click [Download results]{.ui}.
3. **Three files or fewer**, and nothing deleted or renamed: one link per file, [Download *name*]{.ui}.
4. Otherwise: one archive `<folder>-results.zip`. Unzip it where the folder is and every file lands in its place.
:::

![The Files section in a browser without the folder picker, after Download results: three links, one per file.](img-en/ch13b/firefox-resultats.png){.shot width=75%}

::: legend
| n | what it is |
|---|---|
| 1 | [3 changed files]{.ui} |
| 2 | [Download results]{.ui} |
| 3 | [Discard changes]{.ui} |
:::

- If files were **deleted or renamed**, the archive holds a `README.txt` that lists them, because a ZIP cannot delete a file: do it by hand.
- [Discard changes]{.ui} asks “Discard the 3 changes made to Embryos? They exist only in this browser.”
- The archive is uncompressed and switches to **ZIP64** beyond 4 GiB or 65,535 entries, so a large result never breaks it.
- The folders must be chosen again at each visit in these browsers.

::: warning
**Safari may erase the workspace.** “Safari may delete this browser workspace after 7 days without a visit: download the results you want to keep.” Download your results the same day.
:::

::: example
A batch writes 40 TIFFs into `/Embryos/out/` on Firefox. More than 3 files, so [Download results]{.ui} builds `Embryos-results.zip` (label [Building the archive]{.ui}). Unzipped in the folder that holds `Embryos`, it recreates `Embryos/out/` with the 40 files.
:::

## 13B.8 Formats a macro can open and save

These formats are reachable **from a macro** (`open()`, `saveAs()`, `run("…")`), on your granted folders. Several have **no menu entry** in the Studio: they exist for macros only.

| Family | Read | Write |
|---|---|---|
| Images | TIFF (stacks and hyperstacks), PNG, JPEG, ZIP of a TIFF, BMP, PGM, FITS, GIF, AVI, OME-TIFF, LSM, DICOM | TIFF, PNG, JPEG, ZIP, BMP, PGM, FITS, GIF (also animated), AVI, Raw |
| Series | image sequences of a folder (start, step, count, filter, sorting), `Stack From List...` | image sequence |
| Raw data | 8 to 64-bit, 24-bit RGB (planar or BGR), 24-bit integer, 32-bit ARGB / ABGR, 1-bit bitmap | Raw |
| Analysis | ROI and ROI sets, Results, tables, text, XY coordinates, LUT | the same |

- The **Bio-Formats** importer works for **TIFF files only**. On a `.ims`, `.czi`, `.lif`, `.nd2`… it answers “Bio-Formats is not available in the browser: save the image as TIFF in Fiji (File › Save As › Tiff…) and open the TIFF.”
- A GIF of an RGB image with more than 256 colours is refused: convert it with [Image]{.ui} › [Type]{.ui} › [8-bit Color]{.ui} first.
- A file that would not fit in the Studio's memory (§ 13A.12) is refused **before** it is read: “Not enough memory to create this image in the browser.”

::: tip
To bring an `.ims` acquisition into a macro, start from the **TIFF of the download bundle** (Download Center, chapter 12): the Advanced view reads it with its original bit depth.
:::

## 13B.9 The Recorder {.page}

The Recorder writes the macro **for you** while you work: the fastest way to learn the options string of a command.

![The Recorder after a Gaussian Blur and a threshold.](img-en/ch13b/enregistreur.png){.shot width=85%}

::: legend
| n | what it is |
|---|---|
| 1 | [Record:]{.ui} [Macro]{.ui} |
| 2 | The recorded lines, in ImageJ 1.54p's words |
| 3 | [Create]{.ui}: copy them into the Macro Editor |
:::

::: steps
1. [Plugins]{.ui} › [Macros]{.ui} › [Record…]{.ui}, or press <kbd>U</kbd>. The [Recorder]{.ui} window opens, [Name:]{.ui} `Macro.ijm`.
2. Work as usual. Commands with the options you chose, selections, the image you switch to, the tools, and the Threshold, Brightness & Contrast, ROI Manager and Channels windows are written down.
3. Click [Create]{.ui}. If the editor holds unsaved text, the Recorder asks before replacing it ([Replace]{.ui}).
:::

- [Run]{.ui} in the Recorder runs the selected lines, or the line of the cursor (<kbd>Ctrl</kbd> + <kbd>Enter</kbd>).
- What a running macro does is **never** recorded: only your own clicks.
- A command that exists only in the Studio is followed by the comment `// Studio only`: Fiji would not know it.
- A file you picked outside your granted folders is written as a commented line with its **name only**, ending `// folder unknown: chosen outside the folders granted to macros`. A real path of your computer is never written down.

## 13B.10 Installed and startup macros

**Installing** a macro file puts each of its `macro "Name"` blocks in the menu [Plugins]{.ui} › [Macros]{.ui}, as in Fiji.

::: steps
1. [Plugins]{.ui} › [Macros]{.ui} › [Install…]{.ui}, then pick a `.ijm` or `.txt` file (or click [Install]{.ui} in the Macro Editor).
2. A message confirms [3 macros installed]{.ui}.
3. A block named `macro "Measure nuclei [n]"` gets the shortcut <kbd>N</kbd>, when that key is free. Keys already taken, or kept by the browser, are listed in the [Install Macros]{.ui} box.
:::

- An `AutoRun` macro runs at install, as in ImageJ.
- Blocks named `macro "… Tool"` appear in the [Macro Tools]{.ui} window ([Plugins]{.ui} › [Macros]{.ui} › [Macro Tools]{.ui}), not on the toolbar.
- [Remove Installed Macros]{.ui} empties the menu, back to the startup set if there is one.
- A set installed **by a running macro** lasts for this opening only.

**Startup macros** come back at each opening: [Plugins]{.ui} › [Macros]{.ui} › [Startup Macros…]{.ui} holds a set of macros installed each time ([Save]{.ui}, [Revert]{.ui}); [Edit]{.ui} › [Options]{.ui} › [Startup…]{.ui} holds code that runs each time (its list [Add code:]{.ui} offers [Black background]{.ui}, [Set default directory]{.ui}, [Add to overlay]{.ui}).

| At each opening of the Advanced view, in this order | Runs code? |
|---|---|
| 1. The startup set is installed | no |
| 2. The startup code runs (if longer than 4 characters) | **yes** |
| 3. Your last installed set comes back in the menu | **no**, not until you pick one of its rows |
| 4. The `AutoRun` macro of the startup set runs | **yes** |

::: why
A macro you installed yesterday must not run by itself today: you may have forgotten what it does, or someone may have used the same browser. So a restored set waits for your click. Only the startup code and the startup `AutoRun`, which you wrote for that very purpose, run on their own. A macro may change none of these.
:::

## 13B.11 Script parameters `#@` {.page}

A macro that starts with Fiji's **script parameters** opens **one dialog before the run** (titled *Macro* from the editor, or with the file's name for [Run…]{.ui}).

::: example
```
#@ Integer (label="Minimum size (pixels)", value=50) minSize
#@ String (choices={"Default", "Otsu", "Triangle"}) method
#@ Boolean (label="Show results") show
setAutoThreshold(method + " dark");
run("Convert to Mask");
run("Analyze Particles...", "size=" + minSize + "-Infinity pixel display clear");
```

The dialog shows a number field (50), a list (Default, Otsu, Triangle) and a checkbox. Next time it opens with the values you typed last.
:::

- [Cancel]{.ui} runs nothing.
- A `File` or folder parameter offers your granted folders and `/tmp/`.
- `#@output` values (and an implicit `result`) appear in the [Outputs]{.ui} window, columns [Name]{.ui} and [Value]{.ui}.
- A parameter that cannot be given stops the macro **before** it runs, in a box [Script parameters]{.ui}: an unknown service, an unsupported type, an unreadable line, or an image parameter with no image open ([#@ ImagePlus imp: an image must be open.]{.ui}).

## 13B.12 Processing a folder and per-pixel formulas {.page}

### Process › Batch › Macro…

One macro applied to **every image of a folder**, as in Fiji's BatchProcessor.

![The Batch Process panel, input and output in the browser's scratch folder.](img-en/ch13b/traitement-lot.png){.shot width=85%}

::: legend
| n | what it is |
|---|---|
| 1 | [Input…]{.ui} / [Output…]{.ui}: a granted folder or `/tmp/` |
| 2 | [Output format:]{.ui} |
| 3 | [Add macro code:]{.ui}: ready-made snippets |
| 4 | The code applied to each image |
| 5 | [Test]{.ui}: the first image only |
| 6 | [Process]{.ui}: every image of the folder |
:::

::: steps
1. [Process]{.ui} › [Batch]{.ui} › [Macro…]{.ui}: the [Batch Process]{.ui} panel opens.
2. Choose [Input…]{.ui} and [Output…]{.ui}. Optionally fill [File name contains:]{.ui}.
3. Pick an [Output format:]{.ui}: TIFF, 8-bit TIFF, JPEG, GIF, PNG, PGM, BMP, FITS, Text Image, ZIP or Raw.
4. Type the code, or insert one from [Add macro code:]{.ui} (Add Border, Convert to RGB, Crop, Gaussian Blur, Invert, Max Dimension, Measure, Print Index and Title, Resize, Scale, Show File Info, Unsharp Mask).
5. [Test]{.ui} on the first image, then [Process]{.ui}. The progress reads [12/40: E85-03.tif]{.ui}; Cancel stops between two images.
:::

- The variable `i` holds the index of the image, as in Fiji.
- No undo step is left: the results are files.
- Errors appear in a box [Batch Processor]{.ui}: [Please choose an input folder]{.ui}, [There is no macro code in the text area]{.ui}, [File is too large]{.ui} (a code file over ImageJ's 30,000 characters)…

### Process › Math › Macro…

A **formula applied to every pixel** of the open image: the dialog [Expression Evaluator]{.ui}, field [Code:]{.ui}, default `v=v+50*sin(d/10)`.

| Variable | Meaning |
|---|---|
| `v` | the value of the pixel (what you change) |
| `x`, `y`, `z` | the coordinates of the pixel |
| `w`, `h` | the width and height of the image |
| `a`, `d` | the angle and the distance from the centre |

::: example
`v = v * 2` doubles every pixel. On a 16-bit image, a pixel of 1,200 becomes 2,400; a code without `=`, such as `v*2`, is read as `v = v*2`.
:::

- Works on 8, 16 and 32-bit and RGB images, on a selection and on stacks; a multi-channel image offers [Process all channels]{.ui}.
- **Preview** shows the result live before you confirm. The whole formula is **one undo step**.
- A formula that loops for ever can be cancelled; the Studio stays usable.

## 13B.13 What the browser keeps for macros

Nothing of what follows is sent to the server. It all stays **in this browser, on this computer** (chapter 20, annex B).

| Where in the browser | What it keeps |
|---|---|
| `localStorage` `lumen3d.studio.macroPrefs` | the `ij.Prefs.set` preferences of your macros |
| `localStorage` `lumen3d.ij.prefs` (key `mac.editorText`) | the text of the Macro Editor (≤ 60,000 characters) |
| IndexedDB `lumen3d-ij-macro` | granted folders and aliases, Files settings, installed and startup macros, `#@` values, Batch settings, the Math code, the startup code |
| Private file system `lumen3d-ij-macro` | `/tmp/` (one folder per opening), the Firefox/Safari workspaces, the archive being built |

::: warning
**Clearing the site data** in the browser settings erases all of this: your granted folders, your installed macros and, on Firefox and Safari, the results you have **not yet downloaded**.
:::

::: see
Chapter 13A explains the Advanced view itself (§ 13A.11 for the work it saves, § 13A.12 for its memory). Chapter 20, annex B, lists every other thing this browser remembers for the platform.
:::
