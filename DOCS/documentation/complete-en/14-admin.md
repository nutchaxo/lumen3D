# 14. The administration panel in brief

::: chapter-intro
- The administration panel is Lumen3D's **engine room**: it is where you put data online, set the look of the site and update the platform.
- It has **17 tabs in 4 groups**. You will only use a few of them day to day.
- This chapter is an **overview**. The step-by-step manual is the "**Administrator guide**", published in the panel's own [Documentation]{.ui} tab.
:::

## 14.1 What the panel is for, and how to reach it

The public site is the shop window: visitors look at embryos. The administration panel is the **back office**. It lets you:

- **put datasets online** and describe them (name, stage, colours, orientation);
- **choose what the public sees** (visible or hidden);
- **customise the site**: name, colours, pages, legal notices;
- **install plugins** and **update the platform**.

::: note
The panel has **no public link**. You open it by typing the address `admpan.html` after the site's address (for example `https://your-site/admpan.html`). It asks for a user name and a password. The password is created on the very first visit, using a 5-step wizard (account, identity, theme, texts, plugins).
:::

## 14.2 The 17 tabs, in 4 groups

The left-hand sidebar arranges the tabs into four groups. The breadcrumb at the top tells you where you are (for example [Data › Datasets]{.ui}).

![The administration panel: the sidebar with its four groups, the top bar and the Datasets tab (demo dataset).](img-en/ch14/admin-overview.png){.shot width=58%}

::: legend
| n | what it is |
|---|---|
| 1 | [Data]{.ui} group: the datasets |
| 2 | [Public site]{.ui} group: appearance, texts and pages seen by visitors, including [Page import / export]{.ui} |
| 3 | [Extensions]{.ui} group: a single tab, [Plugins]{.ui} |
| 4 | [System]{.ui} group: updates, security, documentation |
| 5 | Breadcrumb: group, then current tab |
| 6 | Light / dark theme of the panel |
| 7 | Language: French, English, Spanish, Dutch |
| 8 | Log out |
| 9 | [Collapse]{.ui}: fold the menu to its icons |
| 10 | [← Explorer]{.ui}: the public site, in a new tab |
:::

| Tab | What it does | How often |
|---|---|---|
| **Data** | | |
| [Datasets]{.ui} | List, preview, settings | often |
| [Import]{.ui} | Upload a pipeline folder | for every new dataset |
| [Data updates]{.ui} | Bring datasets to the latest format (6) | rarely |
| [Data integrity]{.ui} | Check every dataset for missing or extra files | after an import or an update |
| [Data types]{.ui} | Rename 3D, 2D, Live | once |
| [Statistics]{.ui} | Visits, views, downloads | occasionally |
| [Storage]{.ui} | Disk space used by the platform, by dataset | when the disk fills up |
| **Public site** | | |
| [Identity]{.ui} | Name, vocabulary, SEO, menu | at installation |
| [Appearance]{.ui} | Colours, font, rounding | at installation |
| [Pages]{.ui} | Visual page editor | sometimes |
| [Page import / export]{.ui} | Move pages between sites, keep up to 50 versions of each page | sometimes |
| [Legal]{.ui} | Legal texts, per language | once |
| **Extensions** | | |
| [Plugins]{.ui} | Install from a marketplace, enable, approve, update | sometimes |
| **System** | | |
| [Updates]{.ui} | Update the platform, choose where its updates come from | regularly |
| [Pipeline]{.ui} | Download the pack (ch. 4 to 8) | for every new pack |
| [Security]{.ui} | Password, permissions | rarely |
| [Documentation]{.ui} | Read the published guides | on demand |

::: remember
Two tabs start with "Updates": [Data updates]{.ui} (Data group: bring **your datasets** to the current format) and [Updates]{.ui} (System group: update **the platform**). Do not confuse them.
:::

::: tip
An orange "Unsaved changes" badge lights up at the top as soon as a tab holds changes that have not been saved yet. <kbd>Ctrl</kbd>+<kbd>S</kbd> saves the visible tab (Datasets, Data types, Identity, Appearance, Legal).
:::


## 14.3 Putting a dataset online

The pipeline (chapters 4 to 8) produces **one folder**. There are two ways to put it on the server.

![Two paths to put a dataset online.](img-en/ch14/flux-dataset.svg){width=100%}

::: example
**Route A**: you copy the folder into `DATA_WEB/3d/` by FTP. The dataset appears straight away: the catalogue is recomputed on every request from the `metadata.json` files, so there is nothing to regenerate.
:::

### The Import tab, step by step

![The Import tab, before any transfer (demo dataset).](img-en/ch14/admin-import.png){.shot width=66%}

[1]{.callout-num} Drop zone: drag the folder or click [Choose a folder]{.ui} · [2]{.callout-num} Reminder: transit through a private folder, only the expected files are accepted

Once a transfer is running, a card appears under the drop zone. It shows the overall progress (percentage, volume transferred, speed, time remaining), the dataset's state (see below) and the buttons [Edit]{.ui}, [Verify]{.ui}, [Publish]{.ui} and [Delete]{.ui}, depending on that state.

The states of a dataset being imported:

| State shown | What it means |
|---|---|
| [Uploading — not editable]{.pill .amber} | the files essential for opening it are not all there yet |
| [Uploading — editable]{.pill .blue} | can be opened at low resolution: rename it and set the channels while the rest arrives |
| [Uploaded — ready to publish]{.pill .green} | transfer complete and verified; it only remains to publish |
| [Interrupted]{.pill .grey} | drag the same folder in again to resume; without a resume, it is purged after 7 days |

::: analogy
**A move by shuttle truck.** The folder leaves in small numbered boxes (8 MiB blocks) bound for a private warehouse. If the truck breaks down, we restart from the last box delivered. The most useful boxes (the card, the map, the coarse view) go first: you can start decorating before everything has arrived.
:::

::: warning
A dataset published by Import is **hidden by default**. Go to [Datasets]{.ui}, then turn on the eye (or the [Visibility]{.ui} switch) to show it to the public.
:::

::: note
**Two safeguards of the transfer.**

- A block refused as too large by a proxy or a firewall (HTTP 413) lowers the block size for the rest of the browser session, down to 256 KiB. The bytes already stored are kept: drop the folder again to resume ("Block size reduced to {n} — drop the folder again to resume.").
- A second [Publish]{.ui} of the same import (a double click, two tabs) is refused. If the dataset already exists, the panel asks whether to replace it; otherwise it says "Publication refused: {reason}".
:::

The Import tab accepts every format from **1 to 6**, including the format 5 and 6 trees written by the pipeline or by the local conversion tool (`tools/convert_dataset.py`). A file of a column that the dataset's format does not have is refused (`foreign_column`).


## 14.4 Editing a dataset

Click a dataset in the [Datasets]{.ui} tab's list: the preview opens in the centre, the settings on the right. Here is what you can set there:

| Section | What you decide there |
|---|---|
| [Visibility]{.ui} | visible or hidden in the explorer (**applied immediately**) |
| [Identification]{.ui} | display name, stage, embryo, description |
| [Image gallery]{.ui} | up to 40 images (8 MB max) with captions, shown in the viewer |
| [Physical calibration]{.ui} | voxel size X, Y, Z in µm |
| [Display settings]{.ui} | default exposure |
| [Visible time range]{.ui} (Live only) | the first and the last frame a visitor can reach; the acquisition and its downloads stay whole (chapter 12) |
| [3D orientation]{.ui} | sample side, reference frame, displayed axes, default view |
| Channels (in the preview) | name, colour, min, max, gamma of each channel |

::: remember
What the editor saves is a **setting**: it is merged into the dataset's `metadata.json`. The panel never touches the pixels of the native level. The camera position, the render mode or the slice plane are not kept: they belong to the visitor.
:::

The [Reset the preview]{.ui} button (under the preview) makes the current view the explorer's thumbnail. The 3D orientation (axes, default view) is explained in chapter 12.

The editor refuses what would damage a dataset, with a message rather than a silent change:

| Situation | What the panel does |
|---|---|
| A voxel size of 0, negative or not a number | refused at [Save]{.ui}, with the message "Voxel size must be a positive number." (an empty field keeps the previous value) |
| [Save]{.ui} pressed while the next dataset is still loading | refused: "The dataset is still loading, save again in a moment." (one dataset's settings never land in another) |
| A damaged `metadata.json` | the row shows [⚠ Metadata unreadable]{.pill .amber}; the editor does not open and the file is left untouched |
| A window 860 px wide or less | the preview column is hidden; the orientation and the default view, which are set by looking at the volume, wait for a wider window |

## 14.5 Data updates

The way datasets are stored has evolved six times (**formats 1 to 6**, see chapter 7). An old dataset remains readable, but it can be **brought to the current format without going through the pipeline again**, like updating software.

Each step adds one structure: `planes/` (format 2, fast native XY slices in the Studio), `mips/` (format 3, maximum projection of each layer of 64 planes), a v3 brick pyramid (format 4, 66³ bricks with a one-voxel border), the **format 5 matrix** (every level in several compressions, cut copies; section 7.11), and finally **format 6** (the lossless and WebP Q30 columns only, which is what the viewer displays).

::: why
The native level is kept voxel for voxel in every step, and the lossless copy is never removed. The old tree is deleted only after the dataset's version has changed. A dataset produced by pipeline 0.23.0 or later arrives in format 6 directly. Older datasets show only the steps still missing.
:::

**The scan.** When you open the tab, it reads your datasets one after the other and shows it: a progress bar, the name of the dataset being read, and the running count (for example [3 to update]{.ui}, [30 up to date]{.ui}, [1 to check]{.ui}).

- You can already start an update on a row while the scan goes on. [Update all]{.ui} and the speed test wait for its end.
- A dataset that has a problem and nothing to convert goes to its own list, [To check]{.ui}, with a sentence that says why.
- A scan that stops early says so ("Scan stopped after 12 of 34 datasets. Refresh to read the rest.").

::: note
**What the tab shows during a job.** Every job starts at **0 %**. Units with no data under them (the empty background around the sample) count as done from the start, and the number is written beside the bar ("n without data, already done"). The size of a dataset stays on its row while its job runs or is paused. A dataset that another tab of the same browser is converting shows [In another tab]{.ui} and has no buttons: one tab converts a dataset at a time. When several tabs of one browser convert at once, a notice says how many share the request quota.
:::

![The Data updates tab during a conversion (demonstration dataset).](img-en/ch14/dupd-running.png){.shot width=80%}

[1]{.callout-num} [Pause]{.ui} · [2]{.callout-num} The two queues: this browser and the server, each with its running dataset · [3]{.callout-num} A dataset card: its format, its steps · [4]{.callout-num} Choice of executor, dataset by dataset (locked while running) · [5]{.callout-num} The progress · [6]{.callout-num} Cancel. The details are in the *Administrator guide*, chapter 5.

::: warning
**Keep the tab open** during an update, unless you sent the dataset to the background (below). Leaving it pauses the update; nothing is lost, you resume later. Do not open several tabs at once: a host has already blocked the address of an operator who sent too many requests. The tab's network governor limits the rate to avoid this.
:::

**Without keeping the page open.** [In the background]{.ui}, on a dataset's row, hands the conversion to the server, which goes on when the page is closed. A Python server does it by itself; a PHP host needs a scheduled task, which the tab helps you set up. → section 17.19

**Which one converts?** Both the browser and the server can do every step, on Python and on PHP. On a PHP host the browser stays the default for formats 5 and 6: PHP is about 3 to 4 times slower than a Python server on the same machine.

If a job fails, the tab **restarts it by itself** after 10 s, then 30 s, 1 min, 2 min and 5 min. Five failures in a row, with no new unit finished in between, stop it: the job then stays stopped. Work already done is kept, and you can resume the job by hand.

::: tech
**Past the point of no return.** Once the last step of a conversion has put the new tree in place, the job can only move forward: [Retry]{.ui} finishes it and [Cancel]{.ui} is refused (`finalize_in_progress`), so a dataset is never left half converted. Two other refusals name their cause: the server cannot lock the job's journal file (`lock_unavailable`: check the permissions of `uploads/migrations`), or, on PHP, a converted unit is larger than the server's memory allows (raise `memory_limit`).
:::

These updates are **not mandatory**: the viewer reads formats 1 to 6. The newer formats make the Studio and the display faster and give the lossless data its own copy.

## 14.6 Data integrity

The [Data integrity]{.ui} tab is a **read-only** check of every dataset, published or still being imported. Nothing is modified.

For each dataset it looks for what is **missing** (metadata, thumbnail, brick manifest and index, every pack the manifest names and its length, the planes and mips of its format, the gallery images listed in `metadata.json`) and what is **extra** (leftover folders of an interrupted swap, files no import would accept, gallery images not listed). It also says whether the dataset is in the **latest format**.

- [Run the check-up]{.ui} checks everything; the button then reads [Run again]{.ui}.
- [Recheck]{.ui} on a row with a warning or an error checks only that dataset again.
- An update that stopped halfway is named: [A data update stopped before it finished.]{.ui} (with the folders concerned), or [A data update is working on this dataset.]{.ui} while it runs.
- When you come back to the tab, the datasets a data update may have changed are read again by themselves. The card says when the check-up ran (for example [Checked at 14:05]{.ui}).
- Each finding says **what to do** about it (re-import, [Data updates]{.ui}, edit the gallery, delete the leftovers…), in the four languages of the panel.

::: note
A check that cannot finish says why: the HTTP status and the start of the answer, or, on a PHP host, the fatal error itself (memory or time limit).
:::

## 14.7 Storage

The [Storage]{.ui} tab shows where the disk of the platform goes.

- Above the **capacity bar** [2]{.callout-num}, the [Total capacity]{.ui} [3]{.callout-num} of the volume. The bar splits the volume into published data, imports and trash, code, other files on the same volume, and free space.
- Three cards list the content of the first three groups ([Published data]{.ui} [4]{.callout-num}, [Imports & trash]{.ui}, [Platform & code]{.ui}). A **per-dataset table** [5]{.callout-num} gives each dataset its size, number of files, share of the total and detail by folder.
- The free space is that of the **volume**, not your hosting quota. [Recompute]{.ui} [1]{.callout-num} forces a new measurement. The result is kept for **10 minutes**, so reopening the tab is instant.
- A file linked into two places (a hard link) is counted once, as it is on the disk.

![The Storage tab after a new measurement (demonstration machine).](../admin-guide/img-en/tab-storage.png){.shot width=50%}

<!-- Screenshot pending (DOCS/admin-guide/img-en/tab-integrity.png): add the figure with its callouts when it exists. -->

## 14.8 Plugins and the marketplace

Plugins are the viewer's tools (chapter 12). They are **not shipped with the platform**: you install them on demand, as in an app store. Everything happens in **one tab**, [Plugins]{.ui}.

- The **list** shows four cards (Tools, Channels, Render modes, [Studio views]{.ui}): for each plugin, its logo, what it does, a switch and a trust label (`bundled`, `approved`, `sandbox`, `untrusted`…).
- **Click a plugin** to open its page: Description with pictures, version, author, source, compatibility, release notes, and the buttons to update or uninstall it.
- [Marketplace]{.ui} opens the store. The **official** marketplace is signed: installing from it asks for your **password**, then the plugin is installed and approved.
- You can [Add a marketplace]{.ui} from someone else, or [Upload a custom plugin]{.ui} (a `.zip`). These plugins **install inactive**: nothing runs until you approve each one yourself.
- A plugin that has an update shows [What's new]{.ui}, so that you read what changes before you click.
- The official marketplace holds **30 plugins**. Two of them stand out: **Graphs** (plots of the dataset on screen, also in the Compare page) and **Advanced Studio**, the only Studio view (ImageJ-style processing of a Studio figure, chapter 13A; it needs platform 1.88.0 or later).
- Some plugins do not appear in the Datasets tab's preview, nor in the Compare page: they declare themselves compatible with the full page only. Advanced Studio is one of them. This is not a fault.
- One plugin operation runs at a time: while an installation or an update runs, a second one is refused with "A plugin operation is already in progress." (chapter 15).


## 14.9 Updating the platform

From [System › Updates]{.ui}, a button starts the update. What happens behind the scenes was designed so that **a site is never left broken**.

![The update switch-over and its safety net.](img-en/ch14/mise-a-jour-plateforme.svg){width=100%}

::: analogy
**The blue-green move.** The new flat is set up next to the old one; you check that the water and electricity work, and only then do you move in. If something is wrong, you go back to the old one, which was left untouched.
:::

- The tab shows the **release notes** of every version that will be installed, and checks your plugins beforehand: any that would be incompatible are set aside, then re-enabled later.

::: warning
This complete safety net (switch-over checked by a health probe, **automatic return** to the old version) exists on a **Python** server. On **PHP** hosting, the update is done in a single request, with the same SHA-256 and signature checks, but **without automatic rollback**: the files already copied stay in place. → chapter 18.
:::

- The [Update source]{.ui} card says where the updates come from: the official repository, or a **fork** (a version of Lumen3D published by someone else). Leave it on [Official]{.ui} unless you know the author of the fork. → section 18.21
- It also shows the version of the **Pipeline pack** ([Pipeline]{.ui} tab): this is a different piece of software, which is installed on the processing workstation, not on the server.
- A warning card, "The server runs older code than its files", appears when the server still runs the code of an earlier version than the files on its disk (a cache of the host kept the old code). It names both versions and the remedy that fits; plugin installations are refused until it is fixed. → chapter 18 and the *Administrator guide*, §14.6.

## 14.10 Customising the site (white label)

Lumen3D is not tied to one laboratory: everything the public sees can be set without writing code.

| Tab | What you customise there |
|---|---|
| [Identity]{.ui} | instance name, name of the "specimen" (embryo, organ…), tagline, footer, menu links |
| [Appearance]{.ui} | brand colour, font, rounding, with live preview |
| [Pages]{.ui} | visual editor: sections, columns, widgets; the draft is saved automatically |
| [Page import / export]{.ui} | the **versions** of each page (up to 50; activating one keeps a copy of the live page first) and the transfer of pages between sites, checked before anything is written (chapter 16) |
| [Legal]{.ui} | text sections, one language at a time |
| [Data types]{.ui} | the **name** given to "3d", "2d" and "live" in badges and filters |

::: note
Renaming a data type changes only the **displayed text**: never the folders, identifiers or addresses. The names of the specimen and of the types adapt automatically throughout the site.
:::

::: see
For the detail of every screen, error messages and special cases, see the "**Administrator guide**" ([Documentation]{.ui} tab). For the panel's security, see chapter 19.
:::
