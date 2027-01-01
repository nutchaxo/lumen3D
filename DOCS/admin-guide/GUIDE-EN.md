---
title: "Administrator's guide"
subtitle: "The Lumen3D admin panel, tab by tab"
eyebrow: "IRIBHM · ULB — Lumen3D"
version: "Web platform 1.101.3"
date: "December 2026"
abstract: "Everything you can do from the site's admin panel: manage and import datasets, bring them to the current format, customise the public site, install features, update the platform. Written for someone who has never seen this panel and cannot code."
lang: en
toc-class: compact
toc-title: "Contents"
cover-image: img-en/shell-overview.png
---

# How to read this guide {.unnumbered}

::: lead
This document explains **everything you can do from the site's admin panel**.
It is written for someone who has **never seen this panel** and who **cannot code**: no commands, no files to edit, everything is done with the mouse, in a browser.
:::

::: remember
**Two rules to remember before you start**

1. **Nothing is lost until you click [Save]{.ui}** (or [Publish]{.ui}). Feel free to click around and explore. The only exceptions, flagged each time they come up: a dataset's visibility eye, adding an image to the gallery, and data updates, which take effect immediately.
2. **The panel never changes the pixels of your images.** The values of the native level are kept voxel for voxel. It sets names, texts, colours and visibility; it can also **add or rebuild derived files** (import, data updates, gallery), always on request.
:::

## The panel in four groups

The left-hand menu arranges the 17 tabs into **four groups**, according to what you are doing. This guide follows the same order.

| Group | Tabs | Chapters |
|---|---|---|
| **Getting started** | Signing in, tour of the panel | 1 – 2 |
| **Data** | Datasets · Import · Data updates · Data integrity · Data types · Statistics · Storage | 3 – 7 |
| **Public site** | Identity · Appearance · Pages · Page import / export · Legal | 8 – 11 |
| **Extensions** | Plugins (the list, then its *Marketplace* view) | 12 – 13 |
| **System** | Updates (and the *Release notes* page) · Pipeline · Security · Documentation | 14 – 17 |
| **Appendices** | First-time setup · When something goes wrong · Glossary | A – C |

## Where to start

:::: cards
::: card
#### 🚀 I have just arrived
Chapters **1 and 2**, then **appendix B** ("When something goes wrong"). Ten minutes is enough.
:::
::: card
#### 📦 I have new data
Chapter **4** (Import), then **3** (Datasets) to name it and make it public.
:::
::: card
#### 🛠 I maintain the site
Chapters **5**, **12 to 14**: data updates, plugins, platform version.
:::
::::

Words in blue brackets, like [Save]{.ui}, are **the exact texts shown on screen**. The numbered red circles on the screenshots refer to the table right below them. All screenshots show a demonstration dataset.

# 1. Signing in to the panel

::: chapter-intro
- The panel has **no link** from the public site: you type its address.
- A user name, a password, and you have a **8-hour** session.
- After too many failed attempts, the panel makes you **wait 15 minutes**.
:::

## 1.1. The address

The admin panel is **not** reachable from a link on the public site: there is deliberately no "Admin" button on the visible pages, and the panel asks search engines not to index it.

To reach it, you have to **type the address by hand** in the browser's address bar:

```
https://<site-address>/admpan.html
```

Replace `<site-address>` with the site's usual address. For example, if the public site is `https://microscopy.example.be`, the panel is at `https://microscopy.example.be/admpan.html`.

::: tip
Bookmark this address in your browser: you will not have to remember it.
:::

## 1.2. Your credentials

::: note
**Access credentials**

- **User name:** [ ]{.field-line}
- **Password:** [ ]{.field-line}

*(To be filled in. Share this information only with the people who genuinely need to administer the site.)*
:::

In the PDF version of this guide, you can print this page and write by hand, or keep the file somewhere safe.

## 1.3. The sign-in screen

![The panel's sign-in screen (demonstration dataset).](img-en/login.png){.shot width=62%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | Your **user name** (`admin` by default). |
| 2 | Your **password**. |
| 3 | [Sign in]{.ui} opens the panel. The <kbd>Enter</kbd> key does the same. |
:::

This is a real form: your browser's password manager (Chrome, Firefox…) can remember and fill in **both the user name and the password**.

If sign-in fails, a message appears above the fields. It tells you **why**:

| Message | What it means |
|---|---|
| "Incorrect credentials." | The user name or the password is wrong. |
| "Too many attempts. Try again in N min." or "Too many attempts. Try again later." | Too many recent failures: wait (§1.4). |
| "Cannot reach the server. Check the connection and try again." | The server did not answer: the network is down, or the server is stopped. |
| "The server could not process the sign-in (HTTP {status}). Try again, or check the server logs." | A server fault, not a wrong password. The HTTP number helps the host. |
| "Sign-in is unavailable: the server cannot record attempts. Check the permissions of the api/ folder." | The server cannot write its attempt counter: a permissions problem (chapter 16). |

So a correct password is no use until the message is "Incorrect credentials.": fix the network or server problem first.

## 1.4. Repeated attempts and session length

::: warning
**The panel protects itself against repeated attempts.** Each failure is counted **before** the password is checked, per address: after **10 failures in 15 minutes**, access is blocked for **15 minutes** ("Too many attempts. Try again in N min.", in the panel's language; the same message applies to the password change, plugin approval and installing from the marketplace). A site-wide ceiling of 200 attempts per 15 minutes also protects the site against an attack coming from several addresses.
:::

- A wrong user name costs **the same time** as a wrong password: nobody can guess which accounts exist.
- The session lasts **8 hours**, then you must sign in again. It also ends whenever the password is changed.
- On a Python server, **every** session also ends when the password file is replaced or deleted on the server, or when the host runs `python dev_server.py --set-password`. A change made in the Security tab keeps your session and closes the others.
- The session token is **not** readable by the site's pages; it disappears when you sign out.

::: tech
Behind a "reverse proxy" server, the server must know the proxy's address (the `--trusted-proxy` option, the `LUMEN_TRUSTED_PROXIES` variable or the `api/trusted-proxies.json` file). Otherwise every visitor looks like the proxy and they all share the same attempt counter. This is a hosting setting, to be requested from the person who manages the server.
:::

::: warning
**The password is not written anywhere on the server.** It is turned into an irreversible fingerprint (see chapter 16). Nobody, not even the host, can recover it. **If you lose it**, the only solution is described in [appendix B](#appendix-b--when-something-goes-wrong).
:::

# 2. A tour of the panel

::: chapter-intro
- A left-hand menu in **4 groups**, a top bar, a work area.
- An orange badge warns you when you have **unsaved changes**.
- <kbd>Ctrl</kbd> + <kbd>S</kbd> saves the open tab.
:::

Once you are signed in, the screen is split into three areas that never change: the **menu**, the **top bar**, and the **work area** where the chosen tab is displayed.

## 2.1. The left-hand menu

![Overview of the panel: the four-group menu and the top bar.](img-en/shell-overview.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | **Data** group: Datasets, Import, Data updates, Data integrity, Data types, Statistics, Storage. |
| 2 | **Public site** group: Identity, Appearance, Pages, Page import / export, Legal. |
| 3 | **Extensions** group: Plugins. |
| 4 | **System** group: Updates, Pipeline, Security, Documentation. |
| 5 | **Breadcrumb**: the open "group › tab". |
| 6 | Light / dark **theme** of the panel (your display only). |
| 7 | **Language** of the panel: French, English, Spanish, Dutch. |
| 8 | **Sign out.** |
| 9 | [Collapse]{.ui}: folds the menu into icons to save room (your choice is remembered). |
| 10 | [← Explorer]{.ui}: opens the public site in a new tab, handy to check the effect of a change. |
:::

The [Collapse]{.ui} button folds the menu into icons only. A **small coloured dot** appears next to [Updates]{.ui} when a new version of the platform exists. Another appears next to [Import]{.ui} while a transfer is running.

On a phone, the menu becomes a drawer ([Menu]{.ui} button). The panel is still designed for a **wide screen**: the dataset editor in particular.

::: note
**Narrow window (860 px wide or less).** The Datasets tab hides its preview. Without a preview, [🧭 Define orientation]{.ui} and the default view are disabled, with this reminder: "Widen the window to show the preview: the reference frame and the default view are set by looking at the volume.". The sample side and the axis names stay editable. Widening the window brings the preview back.
:::

## 2.2. The top bar

![The top bar with the "Unsaved changes" badge.](img-en/shell-topbar.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The **breadcrumb**: group then tab. |
| 2 | The orange **"Unsaved changes"** badge. |
| 3 | The panel's **theme**. |
| 4 | The panel's **language**. |
| 5 | Your **user name**. |
| 6 | **Sign out**. |
:::

## 2.3. Unsaved changes

As soon as you change something without saving it, the orange badge appears. It is a **reminder**, not an error: as long as it is there, your changes are visible only to you.

- It is computed **tab by tab** (Datasets, Data types, Identity, Appearance, Legal, Pages). It no longer lights up just because you **opened** a dataset.
- If you switch tab with changes pending: "Unsaved changes. Continue without saving?". Answering yes **really discards** the changes. Answering no **keeps you on the tab**, with your changes intact.
- <kbd>Ctrl</kbd> + <kbd>S</kbd> (<kbd>Cmd</kbd> + <kbd>S</kbd> on Mac) **saves the visible tab**: Datasets, Data types, Identity, Appearance, Legal.

::: note
**Session expired while you were working?** The panel brings back the sign-in screen with the message "Session expired, your unsaved changes are kept. Sign in again to continue.". The tabs stay in place behind it: after signing in again, your work is still there.
:::

::: note
**Panel open in two browser tabs?** If you sign in again in one, the other keeps an outdated token. A save refused for that reason is **retried once automatically** with a fresh token. If that is not enough: "Your session changed in another tab. Reload this page and try again.". Reload, then make the change again.
:::

While an **import is running**, signing out and links that leave the panel ask for confirmation (chapter 4). Tabs load the first time you open them: a first visit may take a fraction of a second.

- A tab that cannot load shows, at the top, "Could not load this tab. Reload the page." and a [Retry]{.ui} button, which reloads the tab from the start.
- **Messages** (at the bottom of the screen) stay for 3 to 8 seconds depending on their length, and do not disappear while the mouse is over them. An **error message stays** until you close it (the ✕ cross). At most five messages are visible at once.

## 2.4. The tabs at a glance

| Tab | What it is for | How often |
|---|---|---|
| **Datasets** | Name, describe, orient, show or hide each dataset | Frequent |
| **Import** | Send the folder produced by the pipeline, from the browser | Frequent |
| **Data updates** | Bring published datasets to the current data format | Occasional |
| **Data integrity** | Check every dataset for missing or extra files, and for its format | Occasional |
| **Data types** | The public name of the three categories (3D, 2D, Live) | Rare |
| **Statistics** | See how much the site is visited | Occasional |
| **Storage** | See where the platform's disk space goes | Occasional |
| **Identity** | Site name, vocabulary, footer, menu | Rare |
| **Appearance** | Colours, font and rounded corners of the public site | Rare |
| **Pages** | Edit the content of pages (home, about…) | Frequent |
| **Page import / export** | Move pages between sites, keep several versions of each page | Occasional |
| **Legal** | Legal text | Rare |
| **Plugins** | Install, enable, approve, update, uninstall the viewer's features | Rare |
| **Updates** | Update the **platform**, plugins and the Pipeline pack | Occasional |
| **Pipeline** | Download the tool that prepares new data | Rare |
| **Security** | Password and permissions | Rare |
| **Documentation** | Read and download the published guides | Occasional |

::: warning
**Two tabs have "Updates" in their name, and they do not do the same thing.** [Data updates]{.ui} (Data group) upgrades the **format of the published datasets**. [Updates]{.ui} (System group) updates **the software**: platform, plugins, processing pack.
:::

# 3. Datasets

::: chapter-intro
- This is the tab you will open most often: it **describes** the datasets and decides **which ones are public**.
- Three columns: the **list**, the **preview** (the real viewer), the **settings**.
- A dataset arrives through the **Import** tab (or by FTP); here, you make it presentable.
:::

![The Datasets tab with a dataset open (demonstration dataset).](img-en/tab-datasets.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The total number of datasets. |
| 2 | The **search**: name, stage, specimen. |
| 3 | The **filters** by type (see §3.2). |
| 4 | The dataset selected in the list. |
| 5 | The **preview**: the real viewer, with the channel sidebar. |
| 6 | The dataset's **settings** (right-hand column). |
:::

::: analogy
**A library and its catalogue cards.** The volumes are the books, put on the shelves by the pipeline. This tab does not write the books: it fills in **the card** for each one (readable title, description, orientation, cover image) and decides whether it is **on the public shelves** or in storage.
:::

## 3.1. How does a dataset get here?

You do not **create** a dataset from the panel. There are two routes:

::: steps
1. The microscope's raw images are processed by the **pipeline** (chapter 15).
2. The resulting folder is sent to the server: either through the **Import** tab (drag and drop in the browser, chapter 4), or copied into `DATA_WEB` by FTP.
3. It **appears immediately** in this list: there is nothing to regenerate, no button to click.
:::

::: warning
A dataset **published by the Import** arrives **hidden** from the public explorer. You must come here, open it and switch on [Visibility]{.ui} (or click the eye on its row). A dataset copied by FTP, on the other hand, is visible straight away.
:::

## 3.2. The left-hand column: finding a dataset

:::::: cols-wide-right
::::: col
![The list, with one hidden dataset (the first).](img-en/datasets-list.png){.shot width=100%}
:::::
::::: col
::: legend
| n | what it is |
|-|----------------------|
| 1 | The **number** of datasets. |
| 2 | The **search**: type part of a name and the list filters live; the cross clears it. |
| 3 | The **filters**: [All]{.ui}, **one filter per data type** ([3D]{.ui}, [2D]{.ui}, [Live]{.ui}), [Hidden]{.ui} and [Import]{.ui}. |
| 4 | The embryo's **stage**. |
| 5 | The **hidden** badge: this dataset is not public. |
| 6 | The **eye**: shows or hides the dataset **immediately**, without going through [Save]{.ui}. |
| 7 | The **coloured dot**: [Configured]{.ui} (green) or [Not configured]{.ui} (amber). |
:::
:::::
::::::

- The names of the type filters are **the ones you chose** in the Data types tab (chapter 6). There are **three** types: cell tracking is a layer of a *Live* dataset, not a separate type.
- The [Import]{.ui} filter shows datasets whose transfer is not published (§3.10).
- The **coloured dot is not an integrity check**: green means the dataset has already been saved at least once from this panel (or has a thumbnail); amber means it never has.

::: note
The eye changes visibility **right away** (toast "Dataset hidden from the explorer." or "Dataset visible in the explorer."). It is the only change to a dataset that does not go through [Save]{.ui}.
:::

::: warning
**"⚠ Metadata unreadable" badge.** This dataset's description file (`metadata.json`) is damaged, or still being copied. The dataset stays in the list, under its folder name, but a click does not open it: a message says "The dataset description file is damaged or being uploaded. Nothing was changed; try again in a moment.". If the badge stays, the file must be repaired or copied again onto the server (for example by importing the folder again).
:::

An empty list shows "No dataset found.". If the list cannot load: "Unable to load the datasets. Check that PHP is running." and a [Retry]{.ui} button.

## 3.3. The middle column: the preview

:::::: cols-wide-right
::::: col
![The preview: the real viewer inside the panel.](img-en/datasets-preview.png){.shot width=100%}
:::::
::::: col
::: legend
| n | what it is |
|-|----------------------|
| 1 | The **3D viewer** (or 2D for a photograph), as a visitor sees it. |
| 2 | The dataset's name and its **dimensions** (`X×Y×Z · n channels`, or `X×Y px`). |
| 3 | [📸 Reset the preview]{.ui}: freezes the current view as the dataset's **thumbnail** in the explorer. |
:::
:::::
::::::

You can rotate the volume, change colours, adjust contrast: exactly like a visitor. Loading a large volume takes a few seconds (the data arrives in small blocks).

::: note
Only plugins that agree to be **embedded** ("panel" context) load in the preview: Presentation Mode, Download Center, Screenshot and a few others do not appear there. **This is not a bug** (see chapter 12).
:::

::: tip
**Reset the preview**: orient the volume the way you want it to appear in the explorer, then click. The button goes through "Capturing…" then "Saving…"; a toast confirms "Preview updated ✓". The button also works for a **2D photograph**: frame it, then click.
:::

If the preview has not finished loading, or does not answer within **8 seconds**, the button is released with "The preview did not answer. Wait until it has finished loading, then try again.". If the capture fails: "The preview could not be captured. Try again; if it keeps failing, reload the preview.".

### What the preview saves, and what it forgets

Some settings made in the preview are **picked up by the panel** and saved when you click [Save]{.ui}:

- the **channel settings**: name, colour, min / max / gamma, shown or hidden;
- the **brightness** (Exposure);
- the **orientation** if you are in the middle of defining it (§3.8).

Everything else — camera position, render mode, quality, background, cutting plane — is for looking around and is **not kept**.

### Render quality

The preview is the real viewer, so its sidebar holds the **Render quality** panel. What it shows depends on the dataset's data format (chapter 5):

- **Format 5**: a **Resolution** list and a **Quality** list. Each resolution row gives its download size and the graphics memory it takes, with a mark: green (the card holds it comfortably), amber (close to the budget), red (too large).
- **Format 6**: the **Resolution** list alone, with its size in WebP Q30 and its graphics memory. Under it, the **Fast loading** checkbox (on by default): on, the volume loads the compressed WebP Q30 data; off, it loads the lossless data, which is larger to download.
- **[How to choose?]{.ui}** (format 5) opens the dialog *Choosing a resolution and a quality*. Its qualities are labelled **Exact** (every voxel as acquired), **±2 levels**, **±4 levels**, **WebP 80** and **WebP 50** (the lightest).
- **Current GPU budget** states how much graphics memory the viewer allows the volume.

::: remember
**There is no GPU memory setting and no GPU compression setting any more.** The viewer estimates the card's memory on its own. A value stored by an older version is erased when the page loads. **Zoom detail** and **Lossless once the view rests** were removed in platform 1.72.0: the quality you choose is the one shown, and the whole volume stays loaded.
:::

Two rendering points:

- **Dragging the volume no longer lowers its quality.** The picture is the same while you move it and when it is still.
- **In Fluorescence (Imaris-like) mode** (the default), changing the display settings (window, gamma, channel colours, brightness) updates the picture at once. Exports render the volume again.

::: tech
The budget comes from a table of known cards when the browser names the card; otherwise from a fallback by kind of renderer: software 256 MiB; integrated 512 MiB to 2 GiB depending on the device's memory; discrete 3 to 4 GiB; unknown 1 to 2 GiB. For a known card it is min(0.6 × its memory, its memory − 2 GiB), never below 1 GiB nor above 16 GiB. Each graphics context loss in the last week halves the budget (floor 256 MiB).
:::

## 3.4. The right-hand column: the settings

:::::: cols-wide-right
::::: col
![The top of the right-hand column: visibility and identification.](img-en/datasets-config-top.png){.shot width=100%}
:::::
::::: col
::: legend
| n | what it is |
|-|----------------------|
| 1 | [Save]{.ui} (<kbd>Ctrl</kbd> + <kbd>S</kbd>): saves the form. |
| 2 | [↺ Reset]{.ui}: cancels your unsaved changes. |
| 3 | **Visibility**: the switch applies **immediately**. |
| 4 | **Display name**: the name visitors will see. |
| 5 | **Stage** (and **Embryo**, next to it): the filtering labels. |
| 6 | **Description**: free text for the public sheet. |
| 7 | **Source folder** (and **Dimensions**): in grey, not editable. |
:::
:::::
::::::

Column header: the dataset's name and, below it, "type · identifier" (for example "3D · 3d/Embryo-E105-Em3-Pecam1").

**Visibility** — a [Visible]{.ui} badge ("Shown in the public explorer.") or [Hidden]{.ui} ("Not shown in the public explorer."). A hidden dataset stays on the server and can still be reached by its exact address, but no longer appears in lists. Useful during a check, or for a paper not yet published.

**Identification**

- **Display name** — replaces the folder's technical name. If you **empty** it, the previous name is kept.
- **Stage** and **Embryo** (the label uses the word from your Terminology) — pre-filled from the folder name; correct them if the detection got it wrong. The numeric stage is recomputed on save.
- **Description** — whatever helps a colleague: stainings, conditions, peculiarities.
- **Source folder** and **Dimensions** — read from the files. For a volume: "X × Y × Z px · n channel(s)"; for a photograph: "X × Y px · 0.xxx µm/px" or "Uncalibrated".

::: tech
[Save]{.ui} **merges** the form into `metadata.json` (atomic write, under a lock). A dataset's **type** and **identifier** are never changed from the panel. Result: toast "Dataset saved ✓" or "Error while saving.".

Two refusals protect your data:

- you have just clicked another dataset and it has not finished loading: "The dataset is still loading, save again in a moment." (saving, deleting and thumbnail capture wait; the server also refuses a form that does not target the right dataset);
- the dataset was deleted in the meantime (from another tab, for example): "This dataset no longer exists. The list has been refreshed.". Its folder is **not** recreated.
:::

A malformed dataset is **refused** rather than mounted wrongly: toast "Malformed dataset, mount refused (reason)", with one of these reasons: empty response, missing identifier, invalid type, missing or invalid dimensions, missing channels, missing or invalid image block.

## 3.5. The image gallery

A gallery lets you attach **annotated captures, diagrams and figures** to a dataset. They appear in the viewer, bottom right, as thumbnails that enlarge on click.

:::::: cols-wide-right
::::: col
![The "Image gallery" section with three demonstration images.](img-en/datasets-gallery.png){.shot width=100%}
:::::
::::: col
::: legend
| n | what it is |
|-|----------------------|
| 1 | The **drop zone**: drag images in, or click to browse. |
| 2 | The **caption** (optional, 400 characters). |
| 3 | ↑ ↓: **move** the image in the display order. |
| 4 | 🗑: **delete** the image (confirmation, then "Image deleted ✓"). |
| 5 | Formats: PNG, JPEG, WebP, GIF — 8 MB max. |
:::
:::::
::::::

- **40 images at most** per dataset ("Maximum 40 images per dataset.").
- The **bytes are sent immediately** when you add them. The **order** and the **captions** are saved by [Save]{.ui}.
- While several images are uploading, **opening another dataset stops the remaining uploads**: "Another dataset was opened: {count} image(s) not sent.". Go back to the dataset and add them again.
- The format is recognised from the file's **real content**, never from its name. The 8 MB ceiling follows the server's limit if that is lower.
- Thumbnails (320 px) are made by the server so the list stays light.
- A dataset **re-imported as a replacement keeps its gallery** (chapter 4).
- On an unpublished import, the zone is disabled: "Publish the import before attaching images to it.".

Possible errors: "“X”: unsupported format (PNG, JPEG, WebP, GIF).", "“X” exceeds 8 MB.", "Could not upload “X”: …", "Could not delete the image.".

## 3.6. Physical calibration, display and visible time range

:::::: cols-wide-right
::::: col
![The middle of the column: calibration, exposure, start of the orientation.](img-en/datasets-config-bottom.png){.shot width=100%}
:::::
::::: col
::: legend
| n | what it is |
|-|----------------------|
| 1 | **Voxel X / Y / Z**: the real size of a voxel, in µm. |
| 2 | **Visibility (Exposure)**: the brightness on opening. |
| 3 | **Sample side** (§3.8). |
| 4 | [🧭 Define orientation]{.ui} (§3.8). |
:::
:::::
::::::

**Physical calibration — the most important field.** The three values `Voxel X / Y / Z` (step of 0.001) give the real size of a point of the image, in micrometres. **All the visitors' measurements depend on them**: the distance tool, the scale bar, the dimensions shown.

::: warning
These values are read from the microscope file and are normally correct. **Change them only if you have a specific reason to believe they are wrong**: a wrong value skews every published measurement, without any warning. An **empty** field keeps the previous value. A zero, negative or non-numeric value is **refused**: the field turns red, nothing is saved and a message says "Voxel size must be a positive number.".
:::

`Voxel Z` is often much larger than X and Y (for example `0.52 / 0.52 / 3.40`): this is normal, the gap between two slices exceeds the in-plane resolution.

**Display settings** — the **Visibility (Exposure)** slider (from 0.20× to 5.00×) sets the brightness on opening; it follows the one in the preview. If a dataset looks too dark, raise it: visitors can still adjust it.

These two sections are **hidden for a 2D photograph** (§3.9).

### Visible time range (Live series)

On a **Live** dataset (a time series), a [Visible time range]{.ui} section appears between [Display settings]{.ui} and [3D orientation]{.ui}. It chooses **the first and the last timepoint a visitor can reach**: the viewer's timeline then runs only between the two. Useful for hiding the still-blurry start of an acquisition, or an uninteresting end.

![The "Visible time range" section of a Live series, with the range reduced to frames 1 → 2.](img-en/datasets-time-range.png){.shot width=95%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The **track**: the whole acquisition; the lit band is the visible range. |
| 2 | The **start handle** (the end handle is the second bar on the track). |
| 3 | The [First visible frame]{.ui} field; beside it, [Last visible frame]{.ui}. |
| 4 | The **summary line**: "Frames {start} → {end} · {count} of {total} timepoints visible". |
| 5 | [Show the whole series]{.ui}: clears the range (shown only when a range is set). |
| 6 | The **preview**, which shows the frame of the handle being moved. |
:::

**How to do it:**

::: steps
1. Open the Live series in the list.
2. Drag a handle. Or click the bare track: the nearest handle jumps there. From the keyboard, on a handle: arrows ±1 frame, <kbd>Page Up</kbd> / <kbd>Page Down</kbd> ±10, <kbd>Home</kbd> = first frame, <kbd>End</kbd> = last frame. You can also type the numbers in the two fields.
3. Watch the preview: it **jumps to the frame** of the handle you are moving.
4. Click [Save]{.ui}.
:::

- The handles do not cross: a range of **a single frame** is allowed, a reversed range is not.
- A range that covers the whole series is not stored: the summary line then says "The whole series is visible ({total} timepoints)".

::: warning
**Frame numbers start at 0**: a 4-frame series runs from 0 to 3. These are the numbers the viewer's counter shows.
:::

**What the range changes, and what it never changes.**

- It changes **only the viewer's timeline**: a visitor cannot play, scrub or open by link a frame outside the range (a shared link lands on the nearest visible frame).
- It cuts **nothing**: the bricks, the downloads (`.ims`, `_web.zip` archive) and the exports keep the whole series.
- The panel's own preview always shows the whole series.

- The range **survives reprocessing** by the pipeline and a **new import** of the same dataset: it is one of the fields you filled in yourself.
- The TIFF file and the MIP images in a series' download folder show the **first visible frame** (frame 0 with no range). A TIFF already built on a frame that is now hidden is rebuilt the next time the download files are built (chapter 15).

## 3.7. Configuring the channels

A volume contains several **channels**, one per fluorescent staining. This is where you decide what they look like **by default**. The settings are made in the **preview's sidebar** and saved by [Save]{.ui}.

![Channel settings in the preview's sidebar.](img-en/datasets-channels.png){.shot width=70%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The **checkbox**: channel shown or hidden on opening. |
| 2 | The channel's **name**: click and type to rename it. |
| 3 | The display **colour**. |
| 4 | The settings **summary** (min–max, gamma, opacity). |
| 5 | The **detailed panel**: histogram and sliders, through the chevron. |
:::

- **The name.** Channels arrive named "Channel 1", "Channel 2"…. Replace them with the real staining: `DAPI`, `GFP`, `Pecam1`.
- **The colour.** Some are assigned from the name: `DAPI` becomes blue, `GFP` green, `Pecam1` magenta. Otherwise, fallback colours: green, magenta, blue, red.
- **Shown or hidden.** Untick an uninformative channel (empty, autofluorescence): it stays available, but the visitor does not see it first.
- **Min / max / gamma.** The histogram shows the distribution of intensities; the handles set the low threshold, the high threshold and the gamma. [Auto]{.ui}, [Soft]{.ui}, [Contrast]{.ui} offer ready-made settings, [Reset]{.ui} goes back to the start.
- **Solo channel** is a switch: pressing it a second time restores the previous display.

::: warning
**These settings are cosmetic, not destructive.** They change the *display*, never the data. Do not forget [Save]{.ui}: without it, channel settings are lost when you switch dataset.
:::

## 3.8. The specimen's orientation

The **3D orientation** section has four settings, from top to bottom: the **sample side**, the **reference frame**, the **displayed axes** and the **default view**.

![The 3D orientation section with the axes gizmo in the preview.](img-en/datasets-orientation.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | **Sample side**: two radio buttons. |
| 2 | [🧭 Define orientation]{.ui}: places the axes gizmo in the preview. |
| 3 | **Displayed axes**: tick, hide, rename. |
| 4 | **Default view**: the dataset's opening pose. |
| 5 | [📌 Use the current view]{.ui}: captures the preview's pose. |
:::

### Sample side

Two choices: "Right side up — the file shows the sample from above" (default) or "Upside down — the file shows it from below (turned over on display)".

::: tip
A confocal stack exported from Imaris is **usually upside down**. Choose the side that looks like the sample **seen from the top of the microscope**.
:::

As soon as you tick a choice, the preview **lies flat** (an animation of about a second), with the face chosen as the *top* turned towards you: this is what the Z-stack browser will show.

![The preview after choosing "Upside down".](img-en/datasets-sample-side.png){.shot width=88%}

The side is taken into account by the initial view, the view reset button, the "3d" view and the Z-stack browser. It **does not change the frame or the default view**.

### Reference frame and axes

The [🧭 Define orientation]{.ui} button (which becomes [❌ Cancel orientation]{.ui}) is used to indicate where the front, top and right of the specimen are. It starts from the alignment already saved. Three coloured axes appear on the volume, in the preview (see the figure above).

| Axis | Colour | Shown as |
|---|---|---|
| **Red 1 / Red 2** | red | R1 / R2 |
| **Green 1 / Green 2** | green | G1 / G2 |
| **Blue 1 / Blue 2** | blue | B1 / B2 |

The axes **impose no nomenclature**: in the **Displayed axes** list, untick an axis to hide it, or rename it (12 characters, for example "anterior", "dorsal"). Changes are visible live in the preview.

**How to do it:**

::: steps
1. Click [🧭 Define orientation]{.ui} (status: "Adjust the embryo on the axes (then Save)...").
2. Rotate the volume until the specimen is aligned with the axes.
3. Click [💾 Save]{.ui}. The status becomes "Orientation defined ✓".
:::

[❌ Cancel orientation]{.ui} leaves without changing anything. With no orientation: "(No orientation defined)".

::: note
At step 3, the panel first asks the preview for the orientation. If the preview does not answer in time (volume not yet displayed), **nothing is saved**, the axes stay in place and a message says "The preview did not return the orientation. Wait until the volume is shown, then save again.".
:::

### Default view

The **Default view** list chooses how the dataset **opens**: "None — volume's raw orientation", or one of the six "facing the camera, up" presets that use **your axis names** (for example "Red 1 facing the camera, Green 1 up"), or "Custom (captured view)".

The [📌 Use the current view]{.ui} button captures the pose set in the preview (toast "Default view set — save to apply it."). With a default view, the dataset opens **directly in that pose, without showing the axes**.

Choosing a default view **while** you are defining the orientation is refused: "Finish defining the orientation first (Save), then choose the default view.". Once the orientation is saved, the preview uses it at once: a view captured afterwards rests on the new frame.

::: note
The orientation settings depend on the **Orientation Axes** plugin (chapter 12): if it is missing, the panel says so ("The “Orientation Axes” plugin is not responding — install it to define a default view."). The view is stored as an *anatomical* pose: refining the frame later does not make it obsolete.
:::

::: warning
A dataset whose side was switched under version 1.55.7 of the platform has a skewed frame: **define its orientation again**.
:::

## 3.9. 2D photographs

A **2D** dataset is **one calibrated photograph** from a stereomicroscope. The preview opens the 2D page; the right-hand column adapts.

![An open 2D photograph: no voxel calibration, dimensions in px and µm/px.](img-en/datasets-2d.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The **2D preview**: photograph, scale bar, "Specimen" panel. |
| 2 | **Dimensions**: "X × Y px · 0.xxx µm/px" (or "Uncalibrated"). |
:::

- **Physical calibration** and **Display settings** are **absent**.
- The section is called **Orientation**: rotation and mirror (2D Orientation plugin), with no axes or default view.
- No channels: none is created on save.

## 3.10. Datasets being imported

A dataset being sent appears **in this list** (the [Import]{.ui} filter), with a status badge in place of the eye. Opening it shows a **status banner** at the top of the right-hand column.

:::::: cols-wide-right
::::: col
![An "Uploading — editable" dataset.](img-en/datasets-staging-banner.png){.shot width=100%}
:::::
::::: col
::: legend
| n | what it is |
|-|----------------------|
| 1 | The **status banner** (icon, state, help sentence). |
| 2 | **Visibility**: greyed out, an import is not public yet. |
| 3 | The identification fields: **editable** as soon as the state is "editable". |
| 4 | [Save]{.ui}. |
:::
:::::
::::::

| State | What you can do in the Datasets tab |
|---|---|
| **Uploading — not editable** | Nothing: form locked, preview replaced by a message. |
| **Uploading — editable** | Edit everything **except** Visibility and Gallery. |
| **Uploaded — ready to publish** | Same. Publishing is done in the Import tab. |
| **Interrupted** | Nothing: form locked. |

The banner and the form **update by themselves** when the state changes. The [Edit]{.ui} button in the Import tab opens the right dataset, here. Once a dataset is **editable**, its preview loads in this tab (fixed in platform 1.72.1).

If you **publish** the import open here (from the Import tab or the dock), the editor reopens it at once as a published dataset. If you **delete** it, the editor closes. In both cases unsaved changes do not carry over: the dock first asks "Unsaved changes. Continue without saving?". Save before publishing.

## 3.11. When no dataset is selected

![Datasets, nothing selected.](img-en/tab-datasets-empty.png){.shot width=80%}

This is the tab's welcome screen: "No dataset selected — Click a dataset in the list to preview it here.". There is no button to "regenerate the catalog": the list is recomputed every time it is displayed. To delete a dataset, see § 3.12.

## 3.12. Deleting a dataset

Deleting a published dataset **does not erase it at once**. The trash icon on its row, labelled "Delete (trash, 60 days)", moves its folder to the **trash**. The dataset leaves the lists. The tab's [Trash]{.ui} button, with a counter of entries, opens the trash.

::: note
**The trash keeps each deletion for 60 days**, then erases it for good. Each entry shows its deletion date and the days left. For each entry you can:

- [Restore]{.ui}: puts it back. If a dataset with the same name exists, the panel asks for another name.
- [Delete permanently]{.ui}: erases it at once, after confirmation ("This cannot be undone.").
- [Empty the trash]{.ui}: erases every entry, after confirmation.
:::

If a restore fails, the dataset stays in the trash and a message gives the reason:

| Message | What to do |
|---|---|
| "Could not restore: not enough disk space" | Free some space on the server, then try again. |
| "Could not restore: the folder is in use by another process (conversion running?)" | Wait for the conversion to finish (chapter 5), then try again. |
| "Could not restore: this trash entry is damaged" | The entry cannot be put back: ask the host. |

::: tech
When the trash and the data are on **two different disks**, a deletion or a restore first **copies** the folder into a hidden folder, then puts it in place in one step once the copy is complete. At no point are both copies incomplete at the same time. An interrupted copy is cleaned up only after 24 hours without a write.
:::

::: tip
A dataset **still importing** has no trash icon: discard it from the [Import]{.ui} tab (chapter 4) instead.
:::

# 4. Import — sending data from the browser

::: chapter-intro
- You **drag in the folder** produced by the pipeline: no more FTP.
- The transfer is **resumed** where it stopped, and **verified** byte by byte.
- Nothing is public until you click [Publish]{.ui} (then the eye, in Datasets).
:::

::: analogy
**A tracked parcel, delivered to a locker.** Your files travel to a private area of the server, unreachable by URL. On arrival, the server **weighs and checks** the parcel. Only you then decide to **put it on the shelves** (Publish), then to **open it to the public** (the eye).
:::

## 4.1. The empty tab

![The Import tab, before anything is dropped.](img-en/import-empty.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | [Refresh]{.ui}: re-reads the pending imports on the server. |
| 2 | The **drop zone**: drag a folder into it (or click anywhere in it). |
| 3 | [Choose a folder]{.ui}: the browser's folder picker. |
| 4 | The **security banner**: private area, validation before publication, only expected files. |
:::

You can drop **the whole `DATA_WEB`**, a `3d` / `2d` / `live` folder, or **a single dataset**: the type is read from each dataset's `metadata.json`, at any depth. You must drop **the dataset's folder, not its contents**: the folder name becomes the identifier.

::: tip
A folder dropped **beside** the zone is ignored: the browser does not leave the page and the transfer in progress is not lost.
:::

## 4.2. A transfer in progress

![Two states of the same transfer: overall progress and the dataset card.](img-en/import-running.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The **overall progress**: [Progress]{.ui}, [Transferred]{.ui}, [Speed]{.ui}, [Time left]{.ui}, and the bar. |
| 2 | [Pause]{.ui} (becomes [Resume]{.ui}); next to it, [Stop]{.ui}. |
| 3 | A **dataset card**: name, type, bytes, number of files. |
| 4 | The **status badge** (see §4.3). |
| 5 | [Edit]{.ui}: opens the dataset in the Datasets tab, before the transfer ends. |
| 6 | The **"n file(s) ignored"** menu: what was refused in this dataset. |
:::

- [Stop]{.ui} asks for confirmation: "Files already uploaded are kept, and the transfer resumes if you drop the folder again.".
- [Stop]{.ui} also works while the panel is **reading and preparing** the folder: the transfer then does not start. A [Pause]{.ui} requested at that moment is kept, and [Resume]{.ui} is offered.
- [Retry]{.ui} appears if some files are still failing. It does not send again a dataset you deleted in the meantime.
- If the network drops: "Connection lost. The transfer resumes by itself when the network returns.".
- A file you **modified** (even if it became smaller) and dropped again is sent anew and finishes normally. A file refused for its content starts again from zero: correct it, drop the folder again, and it will be sent again.
- The "already published" mention appears if a published dataset has the same name.

## 4.3. The five states of an import

| State | What it means | What to do |
|---|---|---|
| **Uploading — not editable** | The files needed to open it have not all arrived (metadata, manifest, thumbnail, coarsest level). | Wait. |
| **Uploading — editable** | "Openable at low resolution: you can already rename it, tune the channels and set the preview while the rest streams in." | [Edit]{.ui}, [Save]{.ui}. |
| **Uploaded — ready to publish** | "Transfer complete and integrity verified. Publish it to move it into the published datasets." | [Edit]{.ui}, [Check]{.ui}, [Publish]{.ui}, [Delete]{.ui}. |
| **Interrupted** | "Drop the same folder again to resume where the transfer stopped." | Drop the **same folder** again. |
| **Published** | Moved into the published datasets, **hidden** from the public until you enable it. | Go to Datasets. |

::: warning
An **interrupted** import is not kept forever: the card shows "purged in {d}", and after **7 days** without resuming the server frees the space. An "Uploaded — ready to publish" import, on the other hand, is **never** purged automatically.
:::

::: why
**Why "editable" so early?** The files go in **tiers**: first `metadata.json`, the manifest and the thumbnail, then the coarsest level of each channel, the intermediate levels, the native level, and finally `planes/`, `mips/` and `download/`. After the first two tiers, a dataset can be opened and edited, **minutes** after the start of a transfer that may last hours. The `metadata.json` you edit is then **locked**: the rest of the transfer does not overwrite it. A thumbnail you captured ([📸 Reset the preview]{.ui}) is locked in the same way: dropping the folder again does not replace it with the pipeline's.
:::

## 4.4. When the transfer is finished

![An "Uploaded — ready to publish" dataset.](img-en/import-staged.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The dataset card: 100 %, all files. |
| 2 | The **Uploaded — ready to publish** state. |
| 3 | [Edit]{.ui}: rename, set channels and orientation. |
| 4 | [Check]{.ui}: runs the integrity validation. |
| 5 | [Publish]{.ui}: moves the dataset into the published datasets. |
| 6 | [Delete]{.ui}: erases the files already sent. |
:::

**[Check]{.ui}** re-reads everything that arrived and checks that every brick index points to packs that are really present. Toast "Dataset valid ✓", or "Validation failed:" followed by codes (for example `missing_pack:…`: a pack is missing; `truncated_pack:…`: a pack is truncated; `incomplete_files`; `stray_files`; `index_hash_mismatch`).

**[Publish]{.ui}**: toast "Dataset published ✓ (hidden from the explorer — enable it in the Datasets tab)".

A **second** click on [Publish]{.ui} (a double-click, or two browser tabs on the panel) is refused by the server: the freshly published dataset is never replaced by a half-empty folder. A refusal shows "Publication refused: {reason}". If the reason is that a published dataset already has this name, the panel asks the replacement question below.

::: warning
**Publishing does not make the dataset public.** It arrives **hidden**. Go to Datasets, open it, switch on [Visibility]{.ui}.
:::

**Replacing an already published dataset**: if the name already exists, the panel asks "A published dataset already has this name. Replace it? Its image gallery and the fields you filled in (name, orientation, captions…) are kept when the new import does not provide them.". After the replacement, a toast lists what was kept (the gallery, etc.). Note: a `metadata.json` produced by the pipeline always contains a name, so **the new name** is the one displayed. The orientation, the gallery and the visible time range (§3.6) are carried over from the old version. A change saved in Datasets during the replacement is not lost.

**[Delete]{.ui}**: "Permanently delete the files already uploaded for this dataset?", then "Import deleted.". Available in every state except **Published**.

## 4.5. Ignored files

![The refused files, with the reason.](img-en/import-rejected.png){.shot width=88%}

Only the files the pipeline produces are accepted. **Everything else is refused before a single byte is written**: `.php` and `.js` files, hidden files, upward paths (`../`), files outside a dataset folder.

| Reason shown | What it means |
|---|---|
| file type not expected by the platform | The pipeline does not write this kind of file. |
| outside a dataset folder (no metadata.json) | The file is not inside a dataset. |
| path refused, invalid size | Unacceptable name or size. |
| unreadable item(s) while reading the folder | Local permissions to check. |

These are **warnings**, not blocks: the rest of the import carries on. The same unreadable-item count appears as a banner above the import, and the browser console names each file or folder it could not read.

## 4.6. The floating dock

As soon as an import needs reporting, a small **dock** anchors at the bottom right, **in every tab**: you can work elsewhere while it uploads. It has three sizes, remembered in the browser.

:::: cols
::: col
![The bubble.](img-en/import-dock-bubble.png){.shot width=70%}

| n | what it is |
|-|----------------------|
| 1 | Progress ring and percentage. One click enlarges it. |
:::
::: col
![The bar (default size).](img-en/import-dock-bar.png){.shot width=88%}

| n | what it is |
|-|----------------------|
| 1 | Chevron: shrink to a bubble. |
| 2–4 | Status title, bar, speed and time left. |
| 5 | [Details]{.ui}: opens the panel. |
:::
::::

![The panel: one row per dataset, with its buttons.](img-en/import-dock-panel.png){.shot width=70%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | Title "Dataset import". |
| 2 | The overall progress. |
| 3 | One **row per dataset**: name, state, bar, bytes, files. |
| 4 | [Edit]{.ui}, [Publish]{.ui}, [Delete]{.ui}. |
| 5 | Open the Import tab, shrink. |
:::

The dock's status titles: "Transfer in progress", "Transfer paused", "Transfer complete", "Finished with {n} failed file(s)", "Connection lost, resuming automatically", "Pending imports"…

## 4.7. Leaving during a transfer

![The message shown when you try to leave.](img-en/import-exit-guard.png){.shot width=70%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | [Stay on this page]{.ui}: the transfer continues. |
| 2 | [Pause and leave]{.ui}: the transfer is paused, the files sent are kept. |
:::

This message appears when you click **sign out** or a link that leaves the panel. Closing or reloading the tab triggers the browser's usual dialog; the transfer is paused beforehand. To resume: **drop the same folder again**.

## 4.8. Under the hood

::: tech
- The transfer runs in a **Web Worker**: the interface stays smooth. Raw blocks of **8 MiB**, **4 blocks in parallel**.
- If the server refuses a block that is too large (a PHP host with strict limits, or a "proxy" server in front, such as nginx with its 1 MiB default limit), the block size is reduced for the **whole browser session**, never below **256 KiB**: "Block size reduced to {n} — drop the folder again to resume.". Bytes already stored are kept; [Retry]{.ui} resumes.
- Each block carries a **SHA-256 fingerprint** checked **before** writing. A **server journal** remembers the blocks received: dropping the same folder again resumes **to the nearest block**; a file already complete is not sent again.
- The journal is the same under both servers (Python or PHP): an import started under one can resume under the other.
- Accepted formats: **formats 2 to 6** (`planes/`, `mips/`, v3 bricks and `index.bin`, the format-5 matrix with its per-compression indexes and its cut copies `xy/`, `xz/`, `yz/`, `cuts/`, sent last, and the format-6 tree, which holds only the `ll` and `q30` columns). A compression column the platform does not know is refused.
:::

## 4.9. If something goes wrong

| Message | What to do |
|---|---|
| No file detected in this drop. | The folder is empty or unreadable: drop it again. |
| No dataset found: the folder must contain a metadata.json. | Drop the folder produced by the pipeline. |
| Drop the dataset FOLDER, not its contents… | Drop the parent folder. |
| Dataset type not found… | `metadata.json` must declare `"type"`: `3d`, `2d` or `live`. |
| Imports require a secure connection (HTTPS, or localhost)… | Open the panel over `https://`: the SHA-256 fingerprints require it. |
| Not enough disk space on the server (… needed, … free) | Free up some space. The check is made **before** sending. |
| "X" is larger than the server accepts for one file. | A server limit, to discuss with the host. |
| Session expired — sign in again, then drop the folder once more. | Sign in again, drop the folder again. The message only appears after about 30 seconds of renewal attempts (5 tries): a brief outage does not show it. |
| Publication refused: {reason} | The server refused the publication (for example a second click on [Publish]{.ui}). Refresh the list; see §4.4. |
| Failure on {path} / {n} file(s) could not be sent. | [Retry]{.ui}, or drop the folder again. |
| The server is not responding… / The transfer engine failed to start. | Check the connection, reload the page, drop the folder again. |
| Everything is already uploaded — nothing to transfer. | Information: the dataset is already complete. |
| Validation failed: `foreign_column:…` | The folder holds a compression the platform does not know (a file from another tool, or a mix of formats). | Rebuild the dataset with the pipeline, or convert it with `tools/convert_dataset.py`, then drop it again. |
| "n item(s) in the folder could not be read and will be missing from the import." | The browser could not read some files or folders (permissions, a file in use). | Close whatever uses them, then drop the folder again. The console names each one (`[import] unreadable file:`). |

# 5. Data updates — the datasets' format

::: chapter-intro
- A published dataset has a **format** (1 to 6). The current format is **6**.
- This tab upgrades them **in place**, like a software update.
- You choose **who does the work**: this browser or the server. Nothing is mandatory.
- A dataset can also be converted **in the background**, with the page closed (§5.11).
:::

::: analogy
**Moving a library to new shelving.** The books (your pixels) do not change; we add **indexes** and **better-arranged shelves** so they come out faster. If the move is interrupted, we pick up at the crate where we stopped.
:::

## 5.1. Why, and for whom

Each volume dataset (`3d`, `live`) carries a **data format** (`formatVersion`, absent = format 1). A dataset that came out of pipeline **0.23.0 or a newer one** arrives in **format 6**, the pipeline's default, and nothing is left to do. A format-5 dataset needs only the **5 → 6** step; a format-4 dataset needs the **4 → 5** and **5 → 6** steps. **2D photographs** are never concerned.

::: note
**Data updates are not needed for the site to work.** The viewer always reads formats 1 to 6; the Studio falls back to the bricks if `planes/` is missing. They **speed up** some Studio operations and **improve** display quality.
:::

## 5.2. The five steps

They follow one another in order: a dataset in format 1 receives all five.

| Step | Title on screen | What it creates | What it brings |
|---|---|---|---|
| **1 → 2** | Plane-major copy of the native level (fast XY cuts in the Studio) | `planes/`: one file per z plane, lossless 512² PNG tiles (≈ 1.3× the native level in disk space). The bricks are not touched. | A native XY slice reads **one plane** instead of a layer of 64 planes: tens of times fewer bytes, pixel-identical result. |
| **2 → 3** | Maximum projections of each brick layer (fast whole-stack z-stack figures) | `mips/`: one maximum projection per layer of 64 planes. | A z-stack figure over the whole stack reads ~3 packs instead of about 150. |
| **3 → 4** | Brick pyramid v3: halved in Z too, 1-voxel border, binary index | **Rebuilds** `bricks/`: 66³ bricks with a border, levels reduced in Z too, `index.bin`. | Seamless filtering, lighter atlases for 1 to 2 channels. |
| **4 → 5** | Resolution × compression matrix: full-depth levels at 256·2ᵏ, five compressions, fast cuts | **Rebuilds** `bricks/`: levels of 4096, 2048… 256 voxels across that keep every slice; each in five compressions (lossless, ±2, ±4, light, very light); copies for XY, XZ / YZ and oblique cuts. | Visitors choose a resolution and a quality in the Render quality panel; lighter downloads; fast native cuts in every direction; measurements and exports always lossless. |
| **5 → 6** | One display quality: WebP Q30 at every level, lossless kept for exports | **Adds** a WebP Q30 copy of each brick beside the lossless one, in place, then deletes the other compressions. | Faster loading (**Fast loading**, § 3.3); exports stay lossless. |

::: warning
**The 3 → 4 and 4 → 5 steps rebuild the `bricks/` tree.** The 5 → 6 step changes the files in place. The **native level is kept voxel for voxel**; the coarser levels are recomputed. The old tree is deleted **after** the version change, unless the [Keep the previous version]{.ui} box is ticked (it is then kept beside the new one, as `bricks.previous/`, for comparison with the *Chunk debug* tool; it takes the bricks' space a second time, so delete it once the comparison is done, from **Previous versions kept** in § 5.8). For precious data, keep a backup copy, as for any operation on files.
:::

::: note
**Format 5 takes much more disk space**: it stores the same volume several times. On the demonstration dataset, 9 MB of bricks become about 80 MB. The panel refuses to start if the result does not fit (§ 5.9). Format 6 keeps two compressions instead of five.
:::

## 5.3. Overview of the tab

### The scan on opening

When the tab opens, and each time you click [Refresh]{.ui}, the panel reads the datasets **a small group at a time**, showing where it is.

![The scan under way: the bar moves, the lists fill up below it.](img-en/tab-dataupdates-scan.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The **Scanning the datasets** card and its counter: read / found, percentage. |
| 2 | [Stop]{.ui}: ends the scan right away. |
| 3 | The **progress bar**. |
| 4 | "Now reading …": the dataset being read ("+ n more" when they are read as a group). |
| 5 | The running count: "n to update", "n up to date", "n to check". |
| 6 | The **Datasets to update** list, which fills up as the scan goes. |
:::

- A row that has been read is **usable at once**: no need to wait for the end to click [Update]{.ui}.
- [Update all]{.ui}, [Refresh]{.ui} and the **speed test** wait for the scan to finish ("Available once the scan is done.").
- At the end, the card shrinks to one line: "34 datasets read in 6 s", with the final count.
- If you come back to the tab while a conversion is running, the scan is not started again.

::: warning
**A stopped scan has not read everything.** After [Stop]{.ui}, an expired session or a host that no longer answers, the card says "Scan stopped after 12 of 34 datasets. Refresh to read the rest.". [Update all]{.ui} then stays greyed out. An unreadable dataset is named: "A dataset could not be read (…). Refresh to try again.".
:::

### The three lists

| List | What it holds |
|---|---|
| **Datasets to update** | Those with at least one step to do, or a repair. |
| **To check (n)** | Those with a **problem** and nothing to convert, with the reason in plain words. |
| **Up to date (n)** | Those in the latest format (a collapsible section, open during the scan). |

The possible reasons in **To check**:

| Message | What to do |
|---|---|
| the dataset has no brick manifest | Import it again (chapter 4). |
| the brick manifest of the dataset is not valid · the brick files of the dataset are inconsistent | Run **Data integrity** (§7.3) for the detail; import again, or restore a backup. |
| the folder of this dataset leads outside the data folder | The folder is a link: put the real folder in its place. |
| this dataset could not be read | [Refresh]{.ui}; if it persists, look at the server's log. |

### During a conversion

![The tab during a conversion: one dataset on this browser, the other on the server.](img-en/dupd-running.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | [Pause]{.ui} (or [Resume]{.ui}); next to it [Refresh]{.ui} and [Update all]{.ui}. |
| 2 | The **two-queue strip**: one badge per executor, with its state. |
| 3 | A **dataset card**: name, type, the format change (for example "format 4 → 6"), estimated units and size, numbered **steps**. |
| 4 | The **executor selector**: [This browser]{.ui} or [The server]{.ui}. |
| 5 | The **progress** area: "step i of n", bar, percentage, units done, **time left**, units per minute. |
| 6 | The cross: **cancel**: "Discard the progress of this update? The dataset stays as it was." |
:::

From top to bottom: the header and its buttons, the scan line, the **Datasets to update** card (with the background box, §5.11, and the lists), the **Speed test** card, then two sections: **Data formats** and **History**.

[Update all]{.ui} processes every ready dataset, one per executor at a time. It leaves out those that are **In another tab** (§5.7) and those handed to the **background** (§5.11).

Each dataset's progress starts at **0 %**. Units that hold no data are counted as done and listed beside the bar ("{n} without data, already done"), so the percentage reflects real work. A dataset keeps its size on its row while it runs ("({mb} left)").

A dataset that another tab of this browser is updating shows **In another tab**, with no buttons: the hint says to follow it there. It is left out of [Update all]{.ui}. When several tabs of this browser convert datasets, a notice says that they share one request quota.

All up to date: "Every dataset is in the latest format.". No published volume: "No published volume dataset.".

## 5.4. This browser or the server?

Two "executors" can do the work:

| Executor | Who computes | What is needed |
|---|---|---|
| **This browser** | Your browser downloads the bricks, reassembles them (Web Workers) and sends the result back **unit by unit**. | A browser that can compress, re-read PNGs identically and encode lossless WebP. |
| **The server** | The server converts by itself, in small time-bounded requests. Suited to shared hosting. | Reading and writing WebP (PHP's GD or Python's Pillow): lossless from the 3 → 4 step on, lossy for 4 → 5 and 5 → 6. Also zlib, NumPy on the Python side, at least 128 MiB per request and 10 s of execution. |

- The choice is made **per dataset**, **before** starting; it is **locked while running**, and can be changed between runs.
- An executor that cannot do the job is **greyed out**, with a tooltip saying why (for example "the server cannot decode lossless WebP images").
- Each executor has **its own queue**: one dataset on the browser and another on the server convert **at the same time**.
- A step the chosen executor cannot do is handed to the other. If neither can: "no executor" in red.
- The **★** badge marks the executor that was **fastest in the speed test**.
- **All on:** [This browser]{.ui} / [The server]{.ui}, at the top of the card, sets every dataset at once.
- Both write to **the same journal** on the server: you can switch executor and resume.

::: tip
On shared hosting where the [The server]{.ui} option is greyed out, **[This browser]{.ui} always works**: it does the work, the server merely stores.
:::

::: note
**The 4 → 5 and 5 → 6 steps on a PHP host.** Since version **1.101.0**, a PHP server does **every** step itself. Yet [This browser]{.ui} is still proposed by default for these two steps, even when the speed test names the server the winner: the test converts a simple block and does not see this gap.
:::

| On PHP, steps 4 → 5 and 5 → 6 | This browser | The server |
|---|---|---|
| **Speed** | The fastest: several workers at once | One unit at a time; about **3 to 4 times slower** than a Python server |
| **Page closed** | The conversion pauses | It can go on in the **background** (§5.11) |
| **When to choose it** | You are in front of the screen | A big volume to convert overnight, a modest computer |

::: tech
One unit of the 4 → 5 step can need about a minute of PHP, more than shared hosting grants one request. The server therefore does it **in pieces**, saved one by one: a cut request loses only the piece in progress. The two executors can take turns on the same dataset. On the demonstration dataset E8 (an old format 1), the 4 → 5 step took **339 units and 4 minutes** in the browser.
:::

## 5.5. The speed test

A single button: [Run the test (5 s)]{.ui} (then [Run again]{.ui}). For 5 seconds (two racing bars, one per executor), the browser **and** the server convert **at the same time** the same synthetic block (a 64³ brick shipped with the platform). **No dataset is read or modified.**

![The result: the fastest becomes the default choice.](img-en/dupd-speedtest-result.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | [Run again]{.ui} the test. |
| 2 | The score of **This browser**. |
| 3 | The **Fastest** badge. |
| 4 | The **verdict**: "The server is 1.2× faster: it is proposed by default for every dataset." |
:::

If both are equally fast: "Both executors are as fast: pick either.". A side that cannot be used shows **its reason** instead of a score. The result is kept in this browser ("Tested on …"). The test is unavailable while an update is running and while the datasets are being scanned.

## 5.6. Running an update, step by step

::: steps
1. (Optional) Run the **speed test**.
2. For each dataset, choose the **executor** (the ★ one is suggested by default).
3. Click [Update]{.ui}, or [Update all (n)]{.ui}.
4. **Keep the tab open** until the end: "closing it or leaving it pauses the updates". To be able to close it, use the background (§5.11).
5. A toast "{name} updated to format {v}" confirms each finished dataset.
:::

The main button is called [Repair]{.ui} if the dataset says it is up to date but its structure is missing or invalid ("repair" badge), [Resume]{.ui} if a job is paused, [Retry]{.ui} after a failure.

## 5.7. During the conversion

![The Data updates tab at rest: the scan done, and for each dataset its format, its number of units and its size.](img-en/tab-dataupdates.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | [Update all (n)]{.ui} button. |
| 2 | The line of the **finished scan** and its count. |
| 3 | [Keep the previous version]{.ui} checkbox. |
| 4 | Dataset row: format 5 → 6, number of units, size. |
| 5 | Executor choice: [This browser]{.ui} / [The server]{.ui}. |
| 6 | [In the background]{.ui} (§5.11) and [Update]{.ui}. |
:::

States shown: **Waiting for its turn** ("next on the server"), **Running**, **Pausing…**, **Paused** (with the cause: tab left, page closed, session expired, server unreachable), **Assembling** ("Assembling planes x/y", "assembling and publishing…"), **Failed** (with the cause).

- **Workers.** This browser runs up to **four** conversion workers: **two** on a computer with less than 8 GB of memory, and never more than half of its processor cores.
- **Restart by itself.** A job that fails restarts on its own up to **five** times, after 10 seconds, then 30 seconds, 1 minute, 2 minutes and 5 minutes (toast "… restarting by itself in 10 s (attempt 1)"). The count starts again as soon as new units have finished. A sixth failure in a row, with no progress in between, stays **Failed**. Some failures never restart by themselves: a unit that exceeds the server's time limit, no executor able to run the step, a job that could not be prepared or was cancelled, and an expired session (sign in again first).
- **Offline.** If the server does not answer after several attempts, the update pauses as **offline** and waits for you. Press [Resume]{.ui} when the connection is back.
- **[Pause]{.ui}** pauses all queues; **[Resume]{.ui}** restarts where they stopped.
- **Leaving the tab**: "An update is running. Leaving this tab pauses it (you can resume later). Leave?". **Nothing is lost**: the server journal lets you resume after a reload, a cut or a change of executor.

::: warning
**Do not start the same update in several tabs**, and do not restart it in a loop. In version 1.59.1, a flood of requests led a host to **ban an operator's address**. Since 1.59.2, **all** the tab's requests go through a **governor** (6 in flight at most; since 1.59.3, 4 to 6 per second, because each unit reads all its input data in a single request; it slows down and pauses when the host answers slowly or returns 429 / 503). You may see: "The host is answering slowly: requests are paced down so that it does not block this address." or "Connection lost — waiting for the network, nothing is lost.". **Let it run.**
:::

## 5.8. The bottom sections

![The "Data formats" and "History" sections unfolded.](img-en/dupd-folds.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | **Data formats**: the most recent format and the list of the five updates ("1 → 2"… "5 → 6"). |
| 2 | **History**: the latest operations (1,000 at most), remembered in this browser. |
| 3 | [Clear]{.ui}: empties the history. |
:::

A history row reads "format {v} · {n} units · {duration} · {executor}", or shows the **reason for the failure**. Conversions done in the background are not listed there: they have their own box (§5.11). The sections keep their open or closed state while the tab refreshes.

The **Previous versions kept (n)** section lists the datasets whose replaced bricks are still on disk (see the *Keep the previous version* box in § 5.2), with their size and two buttons: [Open the previous version]{.ui} and [Delete]{.ui}. Deleting asks for confirmation and leaves the dataset as it is.

## 5.9. Safeguards and errors

- **Disk**: the panel refuses to start if the result will not fit ("not enough disk space on the server (needed / free)").
- **Original data**: never modified before the final switch; the final step is **resumable** and runs under the same lock as the dataset editor.
- **Dataset re-processed in the meantime**: "the dataset was re-processed since the update started" → [Retry]{.ui} starts again from zero. A deleted dataset is **never re-created**.
- **Server too slow for one unit** (shared hosting): the step switches **to the browser** by itself after two dead requests. Only requests the host cut off (time or memory limit) count; an ordinary error that the server handled does not.
- **Size of uploads (PHP host)**: a request never exceeds the smaller of **32 MiB** and `post_max_size` − 64 KiB (at least 1 MiB). A larger result is sent **in pieces** and put back together by the server; an assembled unit can weigh up to **256 MiB**. This also holds for the 1 → 2 and 3 → 4 steps done in the browser: a format-1 or format-3 dataset converts even with a small `post_max_size`.
- **Lock**: each update works under a lock file in `uploads/migrations/`. If the server cannot take it (no write permission, or a **folder** sitting where the file should be), the step is refused instead of running unlocked.
- **Interrupted after the final switch**: once the new format is in place, [Retry]{.ui} finishes the job, and the cross (cancel) is refused ("Could not discard the job.") so that the converted tree is never erased. Click [Retry]{.ui}.
- **Host that disables PHP functions** (`link`, `chmod`, `set_time_limit`…): the conversion now runs to the end (since **1.101.3**). When `link` is missing, lossless files are **copied** instead of linked: allow a little more room during the 4 → 5 step.
- **Interrupted switch**: if the server was cut during the final swap of folders, the dataset **stays listed** with [Resume]{.ui}; one click finishes the swap.
- **Protected format**: saving a dataset in the Datasets tab never changes its format any more. A dataset that went back to its old number by mistake (before 1.100.1) is listed here again; its update takes only **a few seconds**, with nothing reconverted.

| Message | What to do |
|---|---|
| Session expired — sign in again, then resume. | Sign in again, [Resume]{.ui}. |
| Update of {name} failed: … | Read the cause; [Retry]{.ui}, or change executor. |
| Neither executor can run every step of: … | Try [This browser]{.ui}, or re-process with the pipeline. |
| Update of {name} stopped: the server cannot convert a unit in time. | Run it again in this browser. |
| Could not read the update status. | [Refresh]{.ui}. |
| … The server cannot lock this update's journal file. Check the permissions of the uploads/migrations folder. | Remove any **folder** at `uploads/migrations/<…>.lock`, or run **Security › Repair permissions** (§ 16.3), then [Retry]{.ui}. |
| … a converted unit is larger than this server's memory allows; raise memory_limit in the PHP settings | Ask the host to raise `memory_limit`, or convert in this browser. |
| … a converted unit is larger than the server accepts in one request ({limit}); raise post_max_size in the PHP settings | Ask the host to raise `post_max_size`. |
| Could not discard the job. | Most often the update has passed its final switch: click [Retry]{.ui} to finish it. Otherwise check the connection and try again. |
| A dataset row shows `status_failed (<class>: <message>)` | The server could not read the status of this one dataset (a PHP error). The other datasets are not affected. | Read the message and the PHP error log. Raise `memory_limit` or `max_execution_time` if it names memory or time, then [Refresh]{.ui}. |
| "The file list of "{folder}" exceeds the server's request size limit (post_max_size)." | Import: the file list of one folder is larger than the server accepts in one request. | Ask the person who manages the host to raise `post_max_size`. |

## 5.10. Converting on a computer, then importing

For a very large dataset, or a host that is too slow, the conversion can run **on a computer** with Python (the processing workstation, for example):

::: steps
1. Copy the dataset folder (for example `DATA_WEB/3d/<folder>`) to the computer, into a copy of the platform.
2. Run `python tools/convert_dataset.py DATA_WEB/3d/<folder>`. `--list` only shows the pending steps; `--keep-previous` keeps the old tree.
3. An interrupted conversion **resumes** where it stopped if you run the command again.
4. Drag the converted folder into the **Import** tab (chapter 4): it accepts a format-5 or format-6 dataset and checks it whole before letting you publish it.
:::

## 5.11. Converting in the background, page closed

::: tldr
- [In the background]{.ui}, on a dataset's row, hands its whole conversion **to the server**.
- On a **Python server**, there is nothing to set up. On a **PHP host**, you need a **scheduled task**.
- The tab tells you whether the page **can be closed**, or not yet.
:::

::: analogy
**A night watchman.** Normally your open page tells the server "keep going". In the background, a watchman comes by every few minutes, moves the work forward, notes the time of the visit, then leaves. With no watchman, the work waits.
:::

![The background box on a PHP host, with one dataset under way.](img-en/tab-dataupdates-background.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The **state**: "Background conversion is on" or "No background conversion yet". |
| 2 | The **last visit**: "A scheduled task came by … ago". |
| 3 | The **Convert without keeping this page open** section: the setup. |
| 4 | The **command line** for the host's cron, with [Copy]{.ui}. |
| 5 | [Create the address]{.ui}: the secret address for an online cron service. |
| 6 | A dataset "Converting in the background", its progress and [Take out of the background]{.ui}. |
:::

### Setting up the task (PHP host)

One of the two methods is enough:

| Method | How often | What to do |
|---|---|---|
| **The host's cron** (in its control panel) | Every **10 minutes** | Copy the command shown, of the form `php "/…/api/migrations-cron.php"`. |
| **An online cron service** (cron-job.org, for example) | Every **5 minutes** | Click [Create the address]{.ui}, copy it, give it to the service. |

::: tip
**Prefer the host's cron if there is one**: each visit works for up to **9 minutes**. A call of the secret address works for **25 seconds** at most.
:::

::: warning
**The address is shown only once**: copy it at once. Whoever has it can only make the queued conversions move forward, nothing else. [Create a new address]{.ui} replaces the old one; [Forget the address]{.ui} deletes it.
:::

### Knowing whether the page can be closed

PHP cannot tell whether a host offers scheduled tasks. Each visit therefore leaves a **timestamped trace**, and the box reads it:

| What the box says | Can you close the page? |
|---|---|
| "This server converts the datasets sent to the background itself, whether this page is open or not." (Python server) | **Yes.** |
| "A scheduled task came by … ago: the datasets sent to the background go on when this page is closed." (a visit in the **last 20 minutes**) | **Yes.** |
| "No scheduled task has come by on this host. …" | **Not yet.** Set the task up. |
| "The last scheduled task came by … ago." | **No**: the task has stopped. Check it at the host or the cron service. |

As long as no task comes by, a dataset sent to the background **waits**: "n dataset(s) wait for the next scheduled run.".

### Sending a dataset, taking it back

::: steps
1. First tick [Keep the previous version]{.ui} if you want it: the choice is taken when the dataset is sent.
2. Click [In the background]{.ui} on the dataset's row: "{name} will be converted in the background.".
3. Its state goes from "Waiting for the background" to "Converting in the background". The tab, if open, refreshes every 30 seconds.
4. At the end, the box says "converted in the background (format 6)". The line goes away after **7 days**, or with the cross.
:::

- Datasets go **one after the other**, all their steps in a row.
- The button appears only if the server can do **all** the dataset's steps, and if it is not already running in the page.
- [Take out of the background]{.ui} gives control back to you. **Nothing is lost**: [Resume]{.ui} goes on from the same place, in the page.

### When a visit stops

- An error stops **only the dataset concerned**; the others go on.
- If the host cuts the work (memory, time), the dataset is **tried once more** at the next visit. At the second cut in a row, it is **set aside** with its reason.
- [Retry in the background]{.ui} puts it back in the queue and keeps the units already done.

| Reason shown | What to do |
|---|---|
| the server ran out of memory (on PHP: its memory_limit) | Ask the host to raise `memory_limit`, or convert in [This browser]{.ui}. |
| the server stopped the request at its time limit (on PHP: max_execution_time) | Try again; otherwise raise that limit, or use [This browser]{.ui}. |
| the host ended the server process without a word… | A limit of the hosting: use [This browser]{.ui}. |
| an unexpected error on the server | Open **Technical details** (below). |

::: tip
**Technical details**, a folded section under the message, shows what the server answered. [Copy]{.ui} puts that text on the clipboard: send it to whoever maintains the platform. Neither SFTP nor the PHP log is needed.
:::

# 6. Data types — the public name of each category

::: chapter-intro
- The platform files every dataset under one of **three categories**: 3D, 2D, Live.
- You decide the **word** the public sees for each one.
- You change **display names only**: never a folder, an address or a file.
:::

![The Data types tab.](img-en/tab-dataset-types.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | [Default names]{.ui}: empties the fields (you must then [Save]{.ui}). |
| 2 | [Save]{.ui} (<kbd>Ctrl</kbd> + <kbd>S</kbd>), active only if something changed. |
| 3 | The type's **technical identifier** (`3d`, `2d`, `live`): not editable. |
| 4 | The number of published **datasets** of this type. |
| 5 | **Short name (multilingual)**: one row per language (EN, FR, ES, NL). |
| 6 | **Long title (home page)**: collapsible section. |
:::

| Category | What it contains | Default name (English) |
|---|---|---|
| **3D** (`3d`) | A fixed volume: a multichannel 3D image stack | 3D · "3D imaging" |
| **2D** (`2d`) | A calibrated stereomicroscope photograph | 2D · "2D imaging" |
| **Live** (`live`) | A 4D time series, possibly with its cell tracking | Live · "Live imaging" |

- **Short name** — badges, filters, lists. **Long title** — the large cards on the home page.
- **Leave a field empty to keep the default name**: the platform then falls back on its own translation, in the visitor's language.
- [Default names]{.ui} asks "Restore the default translated names for every type?". It **empties** the fields; it does not write fixed text.
- Result: toast "Type names saved." (or "Save failed.").

::: note
**What this tab does not change.** Not the server folders (`DATA_WEB/3d/`, `DATA_WEB/2d/`, `DATA_WEB/live/`), nor the page addresses, nor the links your visitors have already saved, nor anything inside the datasets. It **does not create** categories: the three types are the ones the software knows how to display. Cell tracking is **not** a type: it is a layer of a Live dataset.
:::

The page variables `{type3d}`, `{type2d}` and `{typeLive}` (chapter 10) pick up these names. The tab writes only the `datasetTypes` block of the configuration: it does not overwrite what you did in Identity. It warns you if you leave it with changes.

# 7. Statistics, storage and integrity

::: chapter-intro
- Who visits the site, and which datasets they open.
- Where the platform's disk space goes.
- Whether every dataset is complete and in the latest format.
:::

## 7.1. Who looks at what

![The Statistics tab.](img-en/tab-stats.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | [Refresh]{.ui}: reloads the figures. |
| 2 | Three **counters**, cumulative since installation. |
| 3 | The small curve of the **last 30 days**. |
| 4 | The detail **by dataset**; click a header (Dataset, Views, Downl.) to sort. |
:::

- **Visits** — one per browser tab, on whichever public page the visitor lands on first (home, explorer, viewer, 2D page…); neither the admin panel nor a page embedded in another (a Compare panel, the admin preview, the page editor) counts. A visitor arriving directly on a dataset therefore counts one visit and one view.
- **Dataset views** — times a dataset (volume or 2D photograph) was opened, once per tab: the most telling indicator.
- **Downloads** — complete downloads of a file from a dataset's `download/` folder (the Download Center), counted the same way on a Python or a PHP host; a partial resume is not counted again. Under each figure, a line of the tab recalls its definition.

The "By dataset" table gives views, downloads and last visit. With no data: "No usage data yet.". Renaming a type does not change these figures. A hidden dataset that received views is listed under its displayed name, on a PHP host as on Python.

- **First load impossible**: the tab shows "Could not load the statistics." and a [Retry]{.ui} button.
- **Refresh impossible** while figures are on screen: they stay, and an error message repeats the same sentence.

::: note
**No personal data is collected.** These are simple counters: no tracking cookie, no IP address stored, no external service. Nothing leaves the server. The server also rate-limits the statistics beacons.
:::

## 7.2. Storage — where the disk space goes

::: chapter-intro
- A report of **how much disk space** the platform uses, and what for.
- A bar shows the whole disk: published data, imports and trash, the platform's own files, other files, and free space.
- The figures are kept for **10 minutes**; [Recompute]{.ui} counts again.
:::

::: analogy
**The inventory of a storage unit.** The bar is the unit seen from the door. The cards and the table say which box takes how much room, and the largest folders of each dataset come first.
:::

![The Storage tab: the volume bar, the cards and the table per dataset.](img-en/tab-storage.png){.shot width=75%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | [Recompute]{.ui} button |
| 2 | The **Volume breakdown** bar |
| 3 | **Total capacity** card |
| 4 | **Published data** card |
| 5 | **By dataset** table (header and first rows) |
:::

### The bar: five parts

| Part | What it counts |
|---|---|
| **Published data** | The datasets published in `DATA_WEB`: volumes, photographs and timelapses. |
| **Imports & trash** | Imports still arriving or waiting for publication, the datasets in the trash (kept for 60 days), and the work files of data updates. |
| **Platform & code** | The platform's own files: programs, scripts and translations. |
| **Other on the volume** | Files on the same disk that do not belong to the platform, for example another site on a shared host. |
| **Available** | The free space of the disk, read at each request. |

::: note
**Free space is the disk's, not a quota.** The volume is the one hosting the installation; if it is shared with other services, they are grouped under "Other on the volume". On a shared host, the host may impose a quota stricter than the disk. The tab shows the disk's real free space; the quota does not appear there. A file linked into two places is counted once.
:::

### The cards and the table

- One **card** per group of the bar lists its parts with their sizes: **Platform volume** (total capacity, used, available), *Published data*, *Imports & trash* (with the 60-day trash), *Platform & code* (scripts, translations).
- The **By dataset** table gives, for each dataset: its name, its type, its size, its number of files, its share, and its **Breakdown by folder**.
- The breakdown lists the **four largest folders** of the dataset, largest first, for example `bricks`, `planes`, `mips` or `download`. Files directly in the dataset folder appear as "(root)". A fifth folder is not shown.

### Recompute and the cache

- Counting the whole platform takes a few seconds, so the server keeps the result for **10 minutes** (600 seconds). Reopening the tab within that time shows the same figures at once.
- [Recompute]{.ui} forces a new count, for example after an import or a deletion. While it runs the tab says "Measuring storage…".
- If the measurement fails, the tab shows "Could not measure the storage." and a [Retry]{.ui} button.
- The free space is read again at every request, even within the 10 minutes.

::: tech
The count is kept in memory by the Python server, and in a `storage-scan.json` file on a PHP host. Both servers classify each file the same way; the tests `tests/test_storage_report.py` and `tests/test_storage_report_php.php` check that they agree.
:::

## 7.3. Data integrity — checking every dataset

::: chapter-intro
- A **check-up** of every dataset, published or still importing: is anything missing, is anything extra, is it in the latest format?
- It **reports** and tells you how to fix each finding. It does not repair anything by itself.
- Nothing runs on its own: you start it with [Run the check-up]{.ui}.
- The card says **when** the check ran: "Checked at 14:32".
:::

::: analogy
**A building inspector's round.** The inspector goes through every flat, notes what is missing or out of place, and leaves a card saying what to do. The inspector does not move the furniture.
:::

![The Data integrity tab: the summary and the table of datasets.](img-en/tab-integrity.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | [Run again]{.ui} button |
| 2 | Checkbox “Only datasets with findings” |
| 3 | Status pill “1 finding(s)” (warning) |
| 4 | [Recheck]{.ui} button (one dataset) |
| 5 | The time of the check: "Checked at …" |
:::

### What is checked

- **Metadata**: `metadata.json` exists and is valid, and its type and identifier match the folder.
- **Thumbnail**: `thumbnail.webp` is there.
- **Format**: the dataset is in the latest format (6), or the format it is in.
- **Bricks** (formats 4 to 6): the brick manifest and its index files exist, and every pack the manifest names is present and not shorter than the manifest says.
- **Extra files**: files that no import would accept, and the leftovers of an interrupted swap (`*.pre-swap`).
- **Data updates**: an update that stopped before the end, one that is working on the dataset right now, or a dataset the data updates cannot read (see below).
- **Gallery**: the images listed in `metadata.json` exist, and no image in the folder is left unlisted.
- **Cell tracking**: the tracking files named in the metadata exist.
- **Imports still arriving**: checked as far as they have been received, with the same validation as [Check]{.ui} in the Import tab (chapter 4).

### The screen

| Part | What it does |
|---|---|
| [Run the check-up]{.ui}, then [Run again]{.ui} | Checks every dataset, two at a time. The table stays empty until you start it. |
| Progress counter (done / total) | How many datasets have been checked so far. |
| **Healthy · Warnings · Errors** | The number of datasets in each state. |
| **Only datasets with findings** | Hides the healthy datasets. |
| One row per dataset | Its status, type, format and findings. [Details]{.ui} shows the fix for each finding. |
| [Recheck]{.ui} | On a row with a warning or an error: checks that one dataset again and updates only its row. |

::: note
If the list of datasets itself cannot load, a red alert says so under the buttons: check the server log, then run the check-up again.
:::

### The statuses

| Status | When | What you do |
|---|---|---|
| **OK** | Nothing to report. | Nothing. |
| **Warning** | Something is missing or unusual, but the dataset can still open: thumbnail missing, not in the latest format, repair pending, leftovers of an interrupted swap, a data update stopped before the end (when the folder in service is still there), unexpected files, gallery images not listed, or, for an import, a published dataset with the same name. | Follow the fix. |
| **Error** | Something the dataset needs is missing or damaged: `metadata.json` missing or invalid, a brick pack missing, a gallery image listed but missing, a tracking file missing, a data update stopped while the folder in service is missing (the dataset does not open), a dataset the data updates cannot read, a check that could not finish, an import whose journal has gone, an import that fails validation. | Fix it before you rely on the dataset. |

::: note
Three findings are information only and never make a row warn: a **previous brick tree kept** (§ 5.8), a **data update working on the dataset** and an **import still running**.
:::

### How a finding is fixed

Each finding says what is wrong and what to do, in the panel's language. The main ones:

| Finding | What to do |
|---|---|
| Not in the latest format | Open [Data updates]{.ui} and run the pending conversion (chapter 5). |
| Repair pending | Open [Data updates]{.ui}: the repair is listed there and runs like a conversion. |
| Thumbnail missing | In Datasets, reset the preview (§ 3.3) to create the thumbnail. |
| Metadata type or identifier disagrees with the folder | In Datasets, edit and save again: the save rewrites type and identifier from the folder. |
| Missing or truncated pack | Re-import the dataset: only the missing or damaged files are sent again (chapter 4). |
| Gallery image missing, or file not listed | In Datasets, Gallery: remove the missing entries, or save to reconcile the list. |
| Leftovers of an interrupted swap | Run the conversion again from Data updates. Delete the `*.pre-swap` leftovers only once the dataset opens correctly. |
| Unexpected files | Delete them over SFTP, if you did not put them there on purpose. |

### The findings tied to data updates

| Finding shown | What to do |
|---|---|
| "A data update stopped before it finished." (with the folder names) | Open **Data updates**. If the dataset is listed there, resume its update. If it is up to date and opens fine, those folders are leftovers: they can be deleted. |
| "A data update is working on this dataset." | Nothing: wait for it to finish. |
| "The data updates cannot read this dataset: bricks/manifest.json is missing." | Resume an interrupted update if there is one; otherwise import the dataset again. |
| "The dataset folder is a link to a place outside its type folder: …" | Put the folder itself in its type folder, instead of a link. |

::: note
**When you come back to this tab**, the rows that an update may have changed (old format, update running or interrupted) are **re-read by themselves**: the format shown is the right one. The other rows keep the result of the last check; [Run again]{.ui} re-reads everything.
:::

### Rechecking one dataset

Once you have fixed a finding, press [Recheck]{.ui} on its row. Only that dataset is checked again, and only its row changes.

### When the check fails

| Message on the row | Real cause | What to do |
|---|---|---|
| `Your session expired: sign in again, then press Recheck.` (HTTP 401) | Your session ended. | Sign in again, then run the check-up. |
| `HTTP <code>:` followed by the start of the answer | The server refused or failed the request; the excerpt is the server's own words. | Note the code. On a PHP host, read the server's error log. |
| `HTTP {status}: empty answer from the server (a gateway or PHP timeout, or PHP ran out of memory).` | The host cut the request, usually for time or memory. | Press [Recheck]{.ui} on this dataset alone. If it persists, ask for a higher `memory_limit` or `max_execution_time`. |
| `Network error: the server could not be reached.` | The connection was lost. | Check the connection, then press [Run again]{.ui}. |
| `PHP stopped:` followed by `memory_limit=…`, `max_execution_time=…s` or `fatal_error` | PHP stopped during the check; the text names the limit that was reached (memory, duration, or another cause). | Ask the host to raise that limit. The full error text is in the server's PHP log, not on screen. |
| `check_failed` (an error finding) | The server could not finish this dataset's check; the detail gives only the **name of the error** (for example `OSError`), the rest stays in the server log. | Follow the fix text of the finding, or [Recheck]{.ui} alone. |

::: tech
- Two datasets are checked at a time. The Python server writes nothing during the check.
- On a PHP host, the check first runs the identity repair that the catalogue runs on each request: a `metadata.json` whose type or identifier disagrees with its folder can be rewritten, and a folder left under a former type name can be moved.
:::

# 8. Identity — the site's name and vocabulary

::: chapter-intro
- Rename the site **entirely**, without touching the code.
- The **word** for your objects of study (embryo, sample, organ…) is used **everywhere**.
- Every text exists **per language**: EN, FR, ES, NL.
:::

This is what lets the same platform serve an embryology lab or a neuroscience institute. The page's real title: "Identity & branding".

![The Identity tab: names, terminology, tagline and SEO.](img-en/tab-branding.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | [Reset]{.ui}: goes back to the default values ("Business content will be removed."). |
| 2 | [Save]{.ui}: active as soon as a field changes. |
| 3 | **Identity** card: your site's names. |
| 4 | **Terminology** card: the word for your objects of study. |
| 5 | **Tagline & SEO** card. |
| 6 | A **multilingual** field: one row per language. |
:::

## 8.1. Multilingual fields

**(MULTILINGUAL)** fields show **one row per available language**: `EN`, `FR`, `ES`, `NL`.

::: tip
**Always fill in at least `EN`.** It is the fallback version: if a visitor reads the site in Dutch and `NL` is empty, they see the English text, never a blank.
:::

## 8.2. The "Identity" card

| Field | What it is for | Example |
|---|---|---|
| **Instance name** | The full name, used in page titles | `IRIBHM Microscopy Platform` |
| **Short name** | Used where space is tight | `Lumen3D` |
| **Product name** | The software's name in texts | `Lumen3D` |
| **Monogram (2–3 chars)** | The letters in the logo badge | `IR` |
| **Logo emoji** | The emoji shown next to the name | 🔬 |
| **Organization** | Your laboratory or institution | `IRIBHM — ULB` |
| **Organization link** | The address of its website: the organization's name links to it in the public footer | `https://…` |

## 8.3. The "Terminology" card — the most useful

You define **the word for what you image** ("The noun for the imaged object (sample, organ, embryo…)."), in the **singular** and the **plural**, in each language.

This word is then used **automatically** throughout the public interface: titles, filters, statistics, descriptions. Write `embryo / embryos` and the site will talk about embryos; write `sample / samples`, and it will talk about samples. Everywhere, with no other change. In the Datasets editor, the field is called "Embryo" or "Sample"… depending on your choice.

## 8.4. The "Tagline & SEO", "Footer" and "Navigation" cards

![Footer and navigation.](img-en/tab-branding-nav.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | **Footer** card: the copyright notice (per language). |
| 2 | A footer **link**: [Label]{.ui} + address (`http://`, `https://`, `mailto:` or a relative address of this site), shown before "Legal"; the cross removes it. |
| 3 | [Add a link]{.ui}. |
| 4 | **Navigation** card. |
| 5 | The checkboxes that decide the public menu's entries. |
:::

- **Tagline** — the subtitle shown under the site's name.
- **Description (SEO)** — the summary shown by Google and social networks: two clear sentences are enough.
- **Keywords (SEO)** — a few terms separated by commas.
- **Navigation** — the boxes "Show "Explorer"", "Show "Compare"", "Show "About"", "Show "Legal"". Unticking removes the entry from the menu **without deleting the page**.

::: warning
**"Legal" is ticked on a fresh installation.** If you untick it, the link and the page disappear: tick it again once your legal notice is written (chapter 11).
:::

::: note
**Custom pages** created in the Pages tab are added to the menu **by themselves** on their first publication (chapter 10): there is nothing to tick here for them any more.
:::

::: note
**A footer link that does not appear.** An address that starts with any other prefix (`javascript:`, `data:`…) or with `//` is never shown on the public site, even if an invisible character hides it. Correct the address.
:::

::: tech
**The browser-tab icon** (favicon) has no field in this tab. To replace the supplied icon, write `brand.favicon` in `config/instance.json`: a path inside the installation, or an `http(s)://` address.
:::

Resetting asks "Reset identity to defaults? Business content will be removed.". Toasts: "Identity saved." / "Identity reset.". Saving rewrites **only this tab's keys**: a change made in the meantime in Data types or Pages is not overwritten. <kbd>Ctrl</kbd> + <kbd>S</kbd> saves; a warning appears if you leave with changes.

# 9. Appearance — the site's colours

::: chapter-intro
- Colours, font and rounded corners of the **public site**, with a **live preview**.
- Nothing is applied before [Save]{.ui}.
- Buttons stay **readable**: the contrast is computed for you.
:::

![The Appearance tab.](img-en/tab-appearance.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | **Brand colors**. |
| 2 | **Typography**: the font. |
| 3 | **Shapes**: the roundness of corners. |
| 4 | **Live preview**: not yet published. |
| 5 | [Save]{.ui}: applies the theme to the public site. |
| 6 | [Reset]{.ui}: "Reset the theme to defaults?". |
:::

## 9.1. The colours

| Colour | Where it appears |
|---|---|
| **Primary color** | The dominant one: main buttons, links, active items |
| **Accent color** | The secondary one, for highlights |
| **Success** | Confirmations (green by default) |
| **Error** | Error messages (red by default) |
| **Warning** | Alerts (orange by default) |

Click a colour square to open the picker: **the preview updates instantly**. The main buttons are derived from the instance colour and always reach **WCAG AA** contrast: the server darkens their colour just enough for white text to be readable on it (4.5 : 1), even on a bright orange or turquoise, as the preview already shows; the saved theme is applied before the first display.

::: tip
Keep Success / Error / Warning **close to green / red / orange**: they are universal cues.
:::

## 9.2. Typography and shapes

- **Font** — Inter (default), System, Grotesque, Serif, Rounded.
- **Corner radius** — Standard, Sharp, Soft, Round: from angular to very rounded, on buttons and cards.

## 9.3. Publishing the theme

Nothing is applied to the public site before [Save]{.ui} ("Theme saved." / "Failed to save the theme."). <kbd>Ctrl</kbd> + <kbd>S</kbd> works; the tab warns you if you leave it with changes.

If the server saves the theme but cannot rewrite its stylesheet, the message says so: "The theme was saved, but the stylesheet could not be updated. Public pages keep the previous look until it is saved again." Check the write permissions of the `config/` folder (§ 16.3). A value that contains `/*` or a lone quote no longer breaks the stylesheet.

::: warning
**Check the contrast.** A very light primary colour on a light background becomes unreadable. After saving, open the public site and check that everything reads well, in light **and** dark themes.
:::

# 10. Pages — the visual editor, versions and import / export

::: chapter-intro
- Edit the content of the site's pages **as in page-layout software**: 27 elements, sections, columns, translation, variables, without writing a line of code.
- The draft is saved by itself; **nothing is public before [Publish]{.ui}**.
- Keep up to **50 versions** of each page, and move pages from one site to another (§ 10.9 to § 10.12).
:::

This is the panel's richest feature.

## 10.1. Choosing a page

![The Pages tab.](img-en/tab-pages.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The **page** to edit. |
| 2 | [New page]{.ui}. |
| 3 | The **language** you are editing. |
| 4 | [Edit with the editor]{.ui}: opens the full-screen editor. |
| 5 | [Delete]{.ui}: erases a page you created. |
| 6 | [Export]{.ui}: opens the **Page import / export** tab (§ 10.11). |
| 7 | [Import]{.ui}: opens the same tab (§ 10.12). |
:::

Two pages exist from the start: **`home`** (the home page) and **`about`** (About). The *(built-in)* mention means they still use the supplied template: from your first publication, your version takes over. They **cannot** be deleted ("reset them" from the editor).

The home and About templates no longer contain a "Tracking" or "Wholemount" card: those categories no longer exist.

## 10.2. The editor

The editor opens **in its own tab** to use the whole screen.

![The page editor.](img-en/editor-overview.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | **Exit**: goes back to the panel. |
| 2 | The page being edited. |
| 3 | The language being edited. |
| 4 | **Undo / Redo** (<kbd>Ctrl</kbd> + <kbd>Z</kbd> / <kbd>Ctrl</kbd> + <kbd>Y</kbd>). |
| 5 | **Desktop / tablet / mobile** preview. |
| 6 | **Publish**: makes the version visible to the public. |
| 7 | The **sidebar**: elements to insert, settings of the selection. |
| 8 | **The real page**: its real menu, its real footer, its real theme. |
:::

### The top bar

![The editor's bar.](img-en/editor-topbar.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 – 2 | **Undo** and **Redo**. |
| 3 | **Open**: shows the published page in a new tab, for comparison. |
| 4 | **Default**: goes back to the original template. Erases your layout. |
| 5 | **Draft**: saves without publishing. |
| 6 | **Publish**: puts your version online. |
:::

::: remember
**Draft ≠ Publish.** Until you click [Publish]{.ui}, visitors see the old version. You can work for several days without breaking anything.
:::

### The save indicator

The editor **automatically saves the draft**, never the published version. A badge tells you where you stand:

| Badge | Meaning |
|---|---|
| ● Unsaved | Changes are waiting. |
| ✓ Saved hh:mm | The draft is up to date. |
| ⚠ Autosave failed, click to retry | New automatic attempt, and when the network returns. |
| 🔒 Open in another tab, click to take over | Lock between two editing tabs of the **same page**, in this browser. |
| ⚠ Modified elsewhere - click to choose | The page was saved elsewhere (another browser, another computer) since you opened it. |
| ⚠ Page unreadable, reload before editing | The content could not be read: the editor refuses to save, so as not to replace the page with an empty one. Reload. |

- Taking back control of a page open elsewhere asks "This page is open in another tab. Saving here will overwrite its changes. Continue?".
- A save coming from a **stale** tab never overwrites a newer version: the badge changes to "⚠ Modified elsewhere - click to choose". A click offers two choices, one after the other:
  - **overwrite** ("This page was modified elsewhere. Saving here will overwrite those changes (a copy is kept in the history). Continue?"): the server's version is first stored among the page's versions, under the name "Before overwrite" (§ 10.10), then your draft is saved;
  - otherwise, **reload** the server's version ("Reload the server version? Changes made in this tab will be lost.").
- Switching page saves the old one first; if that fails: "The last changes to this page could not be saved. Switch page anyway?". Exiting: "Unsaved changes. Exit without publishing?".

## 10.3. Adding an element

The **Elements** tab of the sidebar contains everything that can be placed in a page.

![The element palette.](img-en/editor-palette.png){.shot width=50%}

- **Click** an element: it is added at the end of the page.
- **Drag it** to the wanted spot: drop zones appear.

The **Search an element…** field filters the list: there are **27**.

**Basics**

| Element | What it is |
|---|---|
| **Heading** | A section heading |
| **Text** | A paragraph |
| **Image** | An image |
| **Icon** | A pictogram |
| **Button** | A clickable button |
| **Badges** | Small coloured labels |

**Content**

| Element | What it is |
|---|---|
| **Hero** | The large introduction banner |
| **Call-to-action** | A panel that invites a click |
| **Icon card** | Icon + title + text |
| **Quote** | A highlighted quotation |
| **Gallery** | Several images in a grid |
| **Profile** | A person's card |
| **Copyable citation** | A reference with a "Copy" button |
| **Animated counter** | A number that counts up |
| **Video** | An embedded video |
| **Logo strip** | A row of partner logos |

**Lists & data**

| Element | What it is |
|---|---|
| **Accordion / FAQ** | Questions that unfold |
| **Timeline** | A sequence of dated steps |
| **Stats** | A row of key figures |
| **Latest datasets** | **Fills itself in** with your recent datasets |
| **Icon list** | A bulleted list with illustrations |
| **Tabs** | Content spread over tabs |
| **Link list** | A list of links |
| **Info sheet** | A label / value table |

**Structure**

| Element | What it is |
|---|---|
| **Divider** | A horizontal line |
| **Spacer** | An adjustable empty space |
| **HTML** | Free HTML code — **for experienced users only** |

::: tip
**Elements that fill themselves in.** *Latest datasets* and *Stats* draw on the site's data: number of datasets, specimens, tracked cells. The figure updates when you add data.
:::

::: note
The **HTML** element is cleaned by an **allow-list**: links, video/audio and table borders are kept; scripts, event handlers, SVG and dangerous links are removed.
:::

## 10.4. Editing an existing element

**Click it in the page**: it is outlined in green and the sidebar switches to its settings.

![A selected element.](img-en/editor-selected.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The **breadcrumb**: `Section 2 › Column 1 › Animated counter`. Each level is clickable. |
| 2 | The three settings tabs: **Content**, **Style**, **Advanced**. |
:::

### The mini toolbars

![An element's toolbar.](img-en/editor-widget-toolbar.png){.shot width=60%}

**Only one toolbar is visible at a time**: the one for the innermost level under your cursor (element, then column, then section).

| Level | Buttons |
|---|---|
| **Element** | ⠿ move handle · ⧉ duplicate · 🗑 delete |
| **Column** | ‹ › move · ⚙ settings · ⧉ · 🗑 |
| **Section** | ⌃ ⌄ move up / down · ▥ add a column · ⚙ settings · ⧉ · 🗑 |

### The three settings tabs

**Content** — what is written: texts, images, links, data source. **Style** — colours, sizes, spacing, alignment, corner radii. **Advanced** — margins, hover behaviour, **visibility by device**, custom CSS.

:::: cols
::: col
![Style tab.](img-en/editor-settings-style.png){.shot width=88%}
:::
::: col
![Advanced tab.](img-en/editor-settings-advanced.png){.shot width=88%}
:::
::::

::: note
**Media library images.** In the **Content** tab, [Choose an image]{.ui} opens the site's media library; "Click or drop an image to upload" adds one. PNG, JPG, WebP, GIF and AVIF formats, **8 MB** at most. On a PHP host left at its defaults (`post_max_size` of 8 MB), the practical limit is about **6 MB**, because the image travels encoded inside the request. Beyond that: "Empty or too large file (8 MB at most).". Two images with the same name do not overwrite each other.
:::

::: tip
To edit a text faster, **double-click** it in the page and type. <kbd>Enter</kbd> confirms, <kbd>Esc</kbd> cancels.
:::

### Keyboard shortcuts

| Shortcut | Action |
|---|---|
| <kbd>Ctrl</kbd> + <kbd>Z</kbd> | Undo |
| <kbd>Ctrl</kbd> + <kbd>Y</kbd> (or <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd>) | Redo |
| <kbd>Ctrl</kbd> + <kbd>S</kbd> | Save a draft |
| <kbd>Ctrl</kbd> + <kbd>D</kbd> | Duplicate the selected element |
| <kbd>Ctrl</kbd> + <kbd>C</kbd> / <kbd>V</kbd> | Copy / paste an element |
| <kbd>Delete</kbd> (or <kbd>Backspace</kbd>) | Delete the element |
| <kbd>Esc</kbd> | Deselect |

On a Mac, replace <kbd>Ctrl</kbd> with <kbd>Cmd</kbd>. Shortcuts are disabled while you are typing in a field.

## 10.5. Sections, columns and mobile

A page is built on three levels: **Section** (a full-width band) › **Column** (a vertical split) › **Element**.

Six column layouts: **1** (full width), **2**, **3**, **4** equal columns, **⅔ ⅓** and **⅓ ⅔**. On a phone, the columns **automatically stack on top of each other**.

![Mobile preview.](img-en/editor-mobile.png){.shot width=70%}

The three icons (desktop / tablet / mobile) resize the preview. **Check on mobile before publishing**: a good share of visitors are on a phone.

## 10.6. Animated background, translation, variables

:::: cols3
::: col
![Background tab.](img-en/editor-side-background.png){.shot width=88%}

**Background**: *No background*, *Mouse* (reacts to the cursor), *Passive* (plays by itself). Respects the "reduce motion" preference.
:::
::: col
![Translate tab.](img-en/editor-side-translate.png){.shot width=88%}

**Translate** lists **all the texts** of the page and flags the missing ones ("24 texts · 7 missing translations").
:::
::: col
![Variables tab.](img-en/editor-side-variables.png){.shot width=88%}

**Variables**: a text defined **once**, reused everywhere with `{name}`.
:::
::::

**Recommended translation method**: write the whole page in one language, then go to the Translate tab to translate it in one go.

**Variables** — create one (name, for example `contact`; value, `microscopy@ulb.be`), write `{contact}` in any text, and the value is displayed. The day the address changes, you fix it in **one place only**. Naming rules: a letter, then letters, digits or `_`, 32 characters at most.

Some variables already exist: `{brand}` (site name), `{specimen}` (your object of study), `{org}`, `{year}`, and for the categories `{type3d}`, `{type2d}`, `{typeLive}` (chapter 6).

## 10.7. Creating a new page

::: steps
1. In the **Pages** tab, click [New page]{.ui}.
2. Answer the **two prompts**: "Page identifier (letters, digits, dashes):" (lowercase, digits, `-`, `_`, 64 characters) then "Menu label:".
3. Build the page in the editor.
4. Click **Publish**.
:::

Toast: "Page created. It will appear in the menu after publication.". The page is added to the menu **hidden**; it becomes **visible on first publication**: **nothing to tick in Identity**. It is then at the address `https://<your-site>/page.html?slug=protocols` (for the identifier `protocols`).

Errors:

- "Invalid identifier.": the identifier does not follow the rules.
- "This page already exists.": a page of that name exists, even if it was created or imported from another tab. Nothing is overwritten.
- "Save failed.": the server refused the creation; no page is created and the editor does not open.
- "Page saved, but the menu could not be updated.": the page exists; add it to the menu from **Identity › Navigation**.

Deleting asks "Delete this page?" and really erases the configuration file. **The page's versions are kept, though**: a page that had at least one saved version can be restored from the **Page import / export** tab (§ 10.12). A page that was never versioned is lost: before deleting, click [Save the current state as a version]{.ui} (§ 10.10) if you want to be able to go back.

## 10.8. Recommended workflow

::: steps
1. **Edit with the editor**, make your changes.
2. **Draft** from time to time (on top of the automatic save).
3. Check in **mobile preview**.
4. Complete the **Translate** tab.
5. **Publish**, then **Open** to check the result online.
:::

## 10.9. The Page import / export tab {.page}

This tab of the **Public site** group keeps the **history** of each page and moves pages from one site to another. The [Export]{.ui} and [Import]{.ui} buttons of the Pages tab lead here too.

![The Page import / export tab: one card per page, with its state.](img-en/tab-pages-io.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The **Page import / export** entry of the menu, between Pages and Legal. |
| 2 | [Refresh]{.ui}: reads the pages and their versions again. |
| 3 | [Import a file…]{.ui} (§ 10.12). |
| 4 | [Export…]{.ui} (§ 10.11). |
| 5 | The version of this site: "This site: v1.101.3". |
| 6 | The **drop zone**: drop a page file, or click to choose one. |
| 7 | A card "In sync with “…”": the live page is identical to this version. |
| 8 | A card "Modified since “…”": the page has changed since this version. |
| 9 | A card "Deleted page — restorable". |
:::

One card per page: **Home** and **About**, every custom page of the menu, and the deleted pages whose history was kept. Each card gives the page name, its number of versions ("No version", "1 version", "{n} versions") and a status chip:

| Chip | What it means |
|---|---|
| In sync with “{name}” | What visitors see is exactly this version. |
| Modified since “{name}” | The page was changed after this version: consider saving its state. |
| Not versioned | The page has content, but no version is kept. |
| Default page — nothing stored | Home or About still on the supplied template. |
| Deleted page — restorable | The page no longer exists, its history does (§ 10.12). |
| Cannot be read | The content of the page could not be read. |

::: note
**A server that is too old.** If the tab shows "This server does not know page versions yet: update the platform (Updates tab), then reload this page.", the server's code predates 1.87.0: update it (chapter 14).
:::

## 10.10. A page's versions

A **version** is a complete copy of a page (published text, draft, title), with a name and a note. Click a card's name to unfold its versions.

![An open card: three versions and the More actions menu.](img-en/pages-io-versions.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The version's **name** and its **origin**: *automatic*, *imported*, *saved* or *copy*. |
| 2 | The *active* badges (the last version activated) and *on the site* (identical to the live page). |
| 3 | ✓ [Activate]{.ui}: puts this version online. The row buttons are icons; their name appears on hover. |
| 4 | [Edit in the page editor]{.ui}. |
| 5 | The pencil: [Rename]{.ui}. |
| 6 | The arrow: [Export this version]{.ui}. |
| 7 | The "…" menu [More actions]{.ui}: [Activate as a draft]{.ui}, [Edit the note]{.ui}, [Update from the live page]{.ui}, [Duplicate]{.ui}, [Delete]{.ui}. |
| 8 | The card's actions: [Save the current state as a version]{.ui}, [Open in the editor]{.ui}, [Export the page]{.ui}, [Export with all versions]{.ui}, [Delete the history]{.ui}. |
:::

**Keeping the current state.** [Save the current state as a version]{.ui} asks "Name of this version:" (by default "Saved {date}"). Do it before a big change: it is your way back.

**Activate, or activate as a draft.**

- [Activate]{.ui} puts the version **online**: visitors see it at once ("“{name}” is now live.").
- [Activate as a draft]{.ui} only places it in the page's **draft**: visitors see nothing change; you publish it afterwards from the editor.
- Before changing the page, the server stores the live page as an **automatic** version named "Before activation", unless it is already identical to a stored version. The message then adds "The previous state was kept as a version.".

**Editing an old version.** [Edit in the page editor]{.ui} places the version in the draft (the previous state is kept the same way) and opens the editor **in a new tab**. If the browser blocks that new tab, allow pop-ups for this site. The new tab saves normally; an older editor tab open on the same page yields to it without saving anything.

::: warning
**50 versions at most per page.** Beyond that: "This page already keeps the maximum number of versions. Delete some first.". An activation that has to keep a "Before activation" copy is refused the same way when the history is full. The active version cannot be deleted: activate another one first.
:::

- A version **name** is 120 characters at most, a **note** 2,000. <kbd>Enter</kbd> confirms a name, <kbd>Esc</kbd> cancels.
- A version created by a **newer** platform than this site carries a ⚠ before its version number; activating it first asks for confirmation.
- [Delete the history]{.ui} erases all the page's versions; the page itself stays as it is.

## 10.11. Exporting pages

::: steps
1. Click [Export…]{.ui}: the "Export pages" window opens.
2. Tick the pages to take along.
3. Tick [Include all the versions of each page]{.ui} for a full backup; otherwise only the current state goes.
4. Leave [Include the media library images these pages use]{.ui} ticked, then click [Download]{.ui}.
:::

A single page can also be exported from its card ([Export the page]{.ui}, [Export with all versions]{.ui}) or from a version ([Export this version]{.ui}).

The file name says where it comes from: `<site>_<pages>_<ddMMyyHHmm>.json`, in local time. Example: `bemine.be_about_1911261445.json` is the `about` page of the `bemine.be` site, exported on 19 November 2026 at 2:45 pm. Several pages are written `home+about`, or `5-pages` when the list would be too long.

- The media library images used by the pages travel **inside the file**. An image that is missing or larger than **8 MB** is left out, with a message that names it.
- A file without multiple versions is in the `lumen-pages/1` format, readable by an older site; with all the versions, it is `lumen-pages/2`. This site reads both.

## 10.12. Importing pages

Drop the file on the drop zone, or click [Import a file…]{.ui}. A file larger than **128 MB** is refused. The file is **verified** first: nothing is written until you click the import button.

**The verification.** Each line has a level: **OK** (✓), **Warning** (⚠) or **Error**. It checks the file's structure, its format, the version of the platform that made it, the elements used, the size limits, the images (8 MB each at most), the variables and the pages that already exist. The brand variables (`{brand}`, `{brandShort}`, `{org}`, `{specimen}`) are never flagged.

**The verdict.**

- **The whole file is refused** ("This file cannot be imported. Nothing was written.") if it comes from a **newer** platform than this site, if it has a newer format, or if it is unreadable. Update this site first.
- **A single page is blocked** if it uses an element this site does not have, or a newer page format: "{n} version(s) cannot be imported on this site; the others can.".
- Otherwise: "The file can be imported. {n} point(s) to check." or "All checks passed: the file is compatible with this site.".

![A verified file: one warning, the verdict, then what will be imported.](img-en/pages-io-import.png){.shot width=60%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The **Verification** list: one check per line. |
| 2 | A **Warning** line (here, images that are not in the file). |
| 3 | The **verdict**, at the top of the panel. |
| 4 | The "Import “…”" box of a version. |
| 5 | The **Target page** field: import under another name. |
| 6 | The **Action** choice (by default "Add as a version only"). |
| 7 | Make it live now, or only put it in the draft. |
| 8 | [Import {n} version(s)]{.ui}. |
:::

**Choosing, version by version.** Under **What will be imported**, each version has its box, its **Target page** and its **Action**:

| Target page | Possible actions |
|---|---|
| A page that exists | "Add as a version only (the live page is not touched)", **the default**; or "Replace the live page (the current state is kept)" |
| A new page | "Create the page and make this version live"; or "Add as a version only (the live page is not touched)" |

At the bottom, choose [Make the imported version live now]{.ui} or [Put it in the draft only (visitors keep seeing the current version)]{.ui}. With the draft, the labels become "Create the page with this version as its draft" and "Replace the draft (the live page stays; the current state is kept)".

::: steps
1. Read the verification and the verdict.
2. Untick what you do not want, change the target or the action if needed.
3. Click [Import {n} version(s)]{.ui}. If a page is to be replaced, a confirmation reminds you that what it shows is kept in its history.
4. Read the **Result of the import**: one line per version, then a summary message.
:::

::: remember
**An import destroys nothing.** A replaced page keeps what it showed as an automatic "Before import" version, which you can reactivate at any time (§ 10.10).
:::

- A **new page** is added to the menu; it only appears there once published. If the menu cannot be updated, the result says so: add it from **Identity › Navigation**.
- A variable already defined on this site keeps **this site's value**; an unknown variable will be displayed as written.
- An image already present in identical form is reused, not copied a second time.

### Restoring a deleted page

A page deleted in the Pages tab keeps its history. Its card carries the chip "Deleted page — restorable" and the sentence "This page no longer exists on the site; its history was kept. Activate a version to bring it back.".

- Click [Restore the page]{.ui}: the active version (failing that, the first of the list) comes back online, and the page returns to its place in the menu.
- Or activate another of its versions (§ 10.10).
- [Delete the history]{.ui} of a deleted page makes it disappear **for good**: the confirmation says so.

# 11. Legal

![The Legal tab.](img-en/tab-legal.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The **Language** selector. |
| 2 | [Add a section]{.ui}: a **title** and a **text**. |
| 3 | [Save]{.ui}: publishes. |
| 4 | [Reset]{.ui}. |
:::

A simple editor, with a fixed layout, for the legal text. Sections are displayed in the order you create them; each has a "Section title", a "Text…" and a [Delete]{.ui} button. With no section: "No sections. Add one.". Result: "Legal notice saved.". <kbd>Ctrl</kbd> + <kbd>S</kbd> saves. [Save]{.ui} becomes active as soon as a section is added, edited or deleted, and stays active until you save, even if you switch the editing language.

**Usual sections:** site publisher, host, intellectual property, personal data, contact.

::: warning
**On a fresh installation**, the "Show "Legal"" box is ticked (the link is in the footer), and the legal page shows six template sections (Publisher, Data protection & privacy, Cookies & local storage, Intellectual property, Disclaimer & liability, Contact) whose [bracketed] placeholders you replace with your own details.

**Two things not to forget.** (1) The page stays invisible as long as the box "Show "Legal"" is not ticked in **Identity › Navigation**. (2) Legal content depends on your country and your institution: ask the competent department rather than copying a template found online.
:::

# 12. Plugins — the viewer's features

::: chapter-intro
- Almost everything a visitor can do is provided by a **plugin**, a small independent module.
- **By default, a plugin is not allowed to run**: you are the one who authorises it.
- Everything happens in **one tab**: the list, each plugin's page and the **Marketplace** view (chapter 13).
:::

This is the most technical chapter, but also the one that gives the most control. Take the time to read §12.1: the rest follows from it.

## 12.1. What is a plugin, here?

::: analogy
**A workbench and its tools.** The viewer is a minimal workbench. Measuring a distance, taking a capture, adjusting a histogram, choosing a render mode: each feature is **a tool stored on the workbench**. You decide which ones are put on it.
:::

Each plugin occupies one of **four slots**:

| Slot | Where it appears for the visitor | Examples |
|---|---|---|
| **Tools** (toolbar) | The buttons at the top of the viewer | Distance measurement, screenshot, presentation mode, graphs |
| **Channels** (per channel) | The settings under each fluorescence channel | Histogram, Gaussian blur |
| **Render modes** (shaders) | The drop-down menu that chooses how the volume is drawn | Fluorescence (Imaris-like), Natural fluorescence (depth), Structure (DVR) |
| **Studio views** | One more view in the figure Studio, next to the Simple view | Advanced Studio (the [Advanced]{.ui} view) |

## 12.2. The screen

![The top of the Plugins tab: the two buttons, then one row per plugin.](img-en/tab-plugins.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | [Marketplace]{.ui}: opens the view where new plugins are installed (chapter 13). |
| 2 | [Upload a custom plugin]{.ui}: **sends** a `.zip` plugin from your computer (§12.10). |
| 3 | One **card per slot**, with its `active / total` counter. |
| 4 | The **logo**, the **name** and the **trust level** (§12.4). |
| 5 | Version · author · folder · code **fingerprint**, then the **description** on two lines. |
| 6 | The active / inactive **switch**. |
| 7 | [Revoke]{.ui}: withdraws the authorisation (§12.5). Absent on a `bundled` or `dev` plugin. |
:::

The four cards: "Tools (toolbar)", "Channels (per-channel)", "Render modes (shaders)", "Studio views". **Click a row** to open the plugin's page (§12.9).

Empty list: "No plugins installed — Plugins are installed on demand from the marketplace.": click [Marketplace]{.ui}, at the top. If the list does not load: "Could not load the plugin list." and [Retry]{.ui}.

## 12.3. Enabling or disabling a plugin

Flip the switch. The change is saved immediately and takes effect **the next time the viewer loads**: ask a visitor to reload their page, or reload the Datasets tab's preview. Disabling deletes nothing: you can re-enable at any time.

::: warning
**The switch is not always there.** An **untrusted** plugin has none: you must approve it first (§12.5). A **protected** plugin (the last active render mode) or an **incompatible** one has one, greyed out.
:::

::: note
**One safeguard only**: there must always be **at least one active render mode**. If you try to disable the last one: "At least one render mode must stay active.".
:::

**One operation at a time.** While a plugin installation, update or uninstall is running (in Plugins, its Marketplace view or Updates), a second one is refused: "A plugin operation is already in progress.". Wait for the first to finish.

## 12.4. Trust levels — why they exist

A plugin is **real code** that runs in the visitors' browsers. A malicious plugin could display anything. The platform therefore starts from the opposite of the usual assumption: **by default, a plugin is not allowed to run**. Each plugin carries a label:

| Label | Meaning | What it implies |
|---|---|---|
| **`bundled`** | Shipped with the site's official release, code identical to the published one | Trusted. Nothing to do. |
| **`approved`** | You allowed it to run in the page | Trusted because **you** decided so. |
| **`sandbox`** | Allowed, but **locked in a sandbox**: isolated from the rest of the page and from the panel | The safest mode. |
| **`dev`** | A local plugin on a development machine started with the `--dev-trust-local` flag | Does not exist on a production site. Without this flag, a clone has **no** trusted local plugin. |
| **`untrusted`** | **Refused**: the plugin is not loaded at all | See §12.5. |
| **`protected`** | The last active render mode | The switch is greyed out. |
| **`incompatible`** | It requires another version of the platform | Greyed out; see chapter 14. |
| **`update available`** | A newer, compatible version exists | See §12.6. |
| **`unsupported (forced)`** | Built for another edition of the platform; you chose to run it anyway | See §14.7. |

**The fingerprint** (a code such as `#06c7945439b8`, under each name) signs the exact content of the files. Your authorisation is **tied to that exact fingerprint**: if someone changes a single character of the plugin, the fingerprint changes, the authorisation lapses and the plugin goes back to **untrusted**. An approved plugin therefore cannot be swapped behind your back.

## 12.5. Approving an untrusted plugin

You will meet this case for any plugin that does not come from the official marketplace:

- a plugin you **uploaded as a `.zip`** (§12.10);
- a plugin from a **marketplace you added** (§13.5);
- a plugin **dropped on the server** by FTP;
- an approved plugin **whose files have changed**.

![An unapproved plugin.](img-en/plugins-untrusted.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The red **untrusted** label: the plugin is not loaded. |
| 2 | [Approve (sandboxed)]{.ui}: the plugin runs isolated. **Recommended choice.** |
| 3 | [Approve (in-page)]{.ui}: the plugin runs with the full powers of the page. |
:::

::: steps
1. Click one of the two buttons.
2. A window summarises what you are approving: the code **fingerprint** and the **capabilities** granted.
3. The panel asks you to **retype your password**: "Confirm your admin password to approve:".
4. "Plugin approved ✓ (reload the viewer)": active on the next load.
:::

::: why
**Why ask for the password again?** Approving is the only action that allows outside code to run. Even if someone sat down at your open screen, they could not approve anything without your password.
:::

::: warning
**"In-page" rather than "sandboxed"?** Almost never, unless you have read the code or it comes from someone you trust. **Channel** and **render mode** plugins technically cannot be sandboxed: they talk directly to the graphics card. Neither can **Studio views** (Advanced Studio): they always run in the page.
:::

Messages: "Incorrect password.", "The plugin content changed — reload the list and re-check." (the fingerprint moved in the meantime), "Approval revoked ✓" after [Revoke]{.ui}.

If the server cannot write its register of authorisations: "The plugin approval could not be saved. Check that the server can write to its data folder, then try again.". Nothing is approved; try **Security › [Repair permissions]{.ui}** (§16.3), then start again.

## 12.6. Updating a plugin

![The update from the Plugins tab, with the news unfolded.](img-en/plugins-update.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The **banner** counts the plugins concerned. |
| 2 | [Update all]{.ui}: from two plugins on; **a single password** for the batch. |
| 3 | The row: **update available** label, the `v1.0.0 → v1.1.0` path, [Update]{.ui}. |
| 4 | **What's new (n)**: what each version between yours and the latest brings. |
:::

**Read What's new before you click**: one foldable line per version, the latest one open. The same block exists in the marketplace and in **Updates**. Plugin notes are written in English.

- The button appears only if **a newer version exists AND it declares itself compatible** with your platform. Otherwise: "Requires a newer platform"; update the platform first (chapter 14).
- The copy that works is **set aside, not deleted**: if anything fails afterwards, it is put back.
- This is also the case when the approval of the new version cannot be saved: the old version comes back and the update is reported as failed.

::: note
**A plugin is updated only from the source it came from.** A plugin from the official marketplace comes back approved. A plugin from a third-party marketplace comes back **untrusted**: its content has changed, approve it again (§12.5). A plugin uploaded as a `.zip` is updated by uploading the new file.
:::

An [Update all]{.ui} batch stops with a clear sentence after a wrong password, a block for repeated attempts or a refused catalog (§13.1).

## 12.7. In a panel, a split view, the preview

A plugin must declare that it knows how to **be driven from outside** in order to load when the page is **embedded**: the Datasets tab's preview, the panels of the *Compare* page, the panes of the split view. Otherwise it is loaded only on the full page.

The eleven **"page only"** plugins — Presentation Mode, Download Center, Decompose by Channel, Screenshot, Screenshot (sandboxed), Chunk Debug, Split View, Figure Panel Builder, Tracking Charts, Cell Distance, Advanced Studio — therefore do not appear in the preview. **This is not a bug.**

**Graphs** does the opposite: it loads on the full page, in the preview, in each *Compare* panel **and on the Compare page itself**, where it opens a drawer under the panels that overlays the data of all the datasets shown.

A plugin can also be **limited to data types**: the five 2D plugins load only on a photograph; the five tracking plugins only on a Live dataset that has tracking; Advanced Studio only on a 3D or Live volume.

## 12.8. The 30 plugins of the catalog

The catalog has **30**: 24 tools, 2 channel settings, 3 render modes and 1 Studio view. A fresh installation has **none**: they are installed on demand, by the wizard (step 5) or from the Marketplace view. The wizard ticks the **23** plugins marked "recommended" for you; the **7** others (Calibrated Grid, Chunk Debug, Display Adjustments, Figure Panel Builder, Orientation 2D, Screenshot (sandboxed), Split View) are ticked by hand.

**Render modes**

| Plugin | What it does for the visitor |
|---|---|
| **Fluorescence (Imaris-like)** | The default rendering: each channel emits its colour, as on a fluorescence microscope |
| **Natural fluorescence (depth)** | Each fluorophore glows in its own colour; dense structures hide what is behind them |
| **Structure (DVR)** | Volume rendering with depth and shading, which brings out shapes |

**Channels**

| Plugin | What it does |
|---|---|
| **Histogram Controls** | The intensity histogram and the min / max / gamma sliders |
| **Gaussian Filter** | A blur slider to smooth a channel's noise |

**Tools (volumes and time series)**

| Plugin | What it does |
|---|---|
| **Measure Distance** | Click two points to get the real distance in µm |
| **Slice through Volume** | An orientable flat cut through the volume |
| **Z-Stack Browser** | Browse the slices: animated flat opening, 3D notch, top / bottom trimming, adjustable thickness bar, "Rotation" slider |
| **Decompose by Channel** | Show the channels side by side |
| **Download Center** | Fetch the files of the `download/` folder and the measurements CSV |
| **Screenshot** | Capture the 3D view as a PNG |
| **Screenshot (sandboxed)** | The same capture, in a sandbox: the example of an isolated plugin |
| **Presentation Mode** | Full screen without interface, for projecting |
| **Orientation Axes** | The red / green / blue 1-2 frame, renamable (§3.8) |
| **Toggle Grid**, **Toggle Axes**, **Hide / Show 3D Volume** | Show or hide the grid, the axes, the volume |
| **Chunk Debug** | Technical diagnostics. **Can safely be disabled** in production |

**Tool shared by volumes, series and photographs**

| Plugin | What it does |
|---|---|
| **Graphs** ([Graphs]{.ui} button for the visitor) | Live graphs of the data on screen: intensity profiles, histograms, colocalisation, cell-tracking measurements. PNG and CSV export. Also works in *Compare*, one colour per dataset |

**2D photograph tools**

| Plugin | What it does |
|---|---|
| **Calibrated Grid** | A grid calibrated in µm or mm over the photograph |
| **Display Adjustments** | Brightness, contrast, gamma (display only) |
| **Orientation 2D** | Rotation and mirror of the photograph |
| **Split View** | Two views side by side |
| **Figure Panel Builder** | Compose several photographs into one figure at a common scale |

**Cell-tracking tools (Live series with tracking)**

| Plugin | What it does |
|---|---|
| **Tracking Trails** | The trajectories over the volume |
| **Tracking Surface** | The embryo's surface inside the volume |
| **Cell Inspector** | Metrics, lineage, neighbours of a cell |
| **Tracking Charts** | Population, speed and mitosis charts |
| **Cell Distance** | Distances between cells |

**Studio views**

| Plugin | What it does |
|---|---|
| **Advanced Studio** | An ImageJ / Fiji-style editor for the Studio figure (the [Advanced]{.ui} view): stacks, measurements, filters, macros. Requires platform **1.88.0 or later**; only on a 3D or Live volume, on the full page |

::: note
**Slice through Volume** and **Z-Stack Browser** are **mutually exclusive**: opening one closes the other.
:::

::: note
**Advanced Studio costs nothing when the page loads.** Its files are requested only the first time a visitor opens the Studio. It works on a **copy** in the visitor's browser: the server's data is never modified. It reads a dataset's **original TIFF** when its `download/` folder holds one (§15.3). Its usage guide is in the full documentation, chapters 13A and 13B.
:::

## 12.9. A plugin's page {.page}

Click a plugin in the list: its page says everything the panel knows about it.

![The page of an installed plugin (Graphs).](img-en/plugin-page.png){.shot width=80%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | [Back to plugins]{.ui}. |
| 2 | The logo, the name, the version, the author, the slot and the labels. |
| 3 | The **actions**: switch, [Revoke]{.ui} (or the two approval buttons), [Uninstall]{.ui}. |
| 4 | **Description**: what the plugin does, how to use it, with captioned pictures. |
| 5 | The **identity card** (table below). |
| 6 | **Release notes**: one foldable entry per version, with its date. |
:::

| Card field | What it says |
|---|---|
| **Version**, **Published on**, **Installed on** | The version in place, its publication date, the installation date |
| **Author**, **Placement** | Who wrote it, and where it appears (§12.1) |
| **Source** | "Official marketplace", "Marketplace "…"", "Custom plugin (sent as a .zip)" or "Dropped by hand on the server" |
| **Compatibility** | The platform versions accepted, and `compatible` or the reason for the refusal |
| **Data types**, **Contexts** | On which datasets and in which pages it loads (§12.7) |
| **Execution** | "Sandbox (isolated)", "In-page (full trust)" or "Not approved yet: it does not run" |
| **Capabilities** | What a sandboxed plugin asks to be able to do |
| **Fingerprint** | The signature of its exact content (§12.4) |

A field with no information is not shown. Descriptions and notes are written by the plugin's author, in English for the project's own.

### Uninstalling

[Uninstall]{.ui} is **on the plugin's page**. The panel asks "Uninstall "{name}"? Its folder is deleted from the server.", then confirms: "Plugin uninstalled.". You can reinstall it afterwards.

- **One refusal only**: the **last render mode** ("Cannot: last render mode.").
- A `bundled` plugin has no such button.
- If the server cannot remove the folder (access rights): "Uninstall failed.". Run **Security › [Repair permissions]{.ui}** (§16.3), then try again.

## 12.10. Adding a custom plugin (.zip)

A colleague gave you a plugin as a `.zip`? No FTP needed: upload it from the tab.

::: steps
1. Click [Upload a custom plugin]{.ui} and choose the `.zip` file (it holds `plugin.json` at its root).
2. The server checks the archive, then: "Plugin "{name}" v{version} added. Approve it in the list to activate it.".
3. The plugin is there, but **untrusted**: it does not run.
4. Check where it comes from, then approve it (§12.5).
:::

::: warning
**Despite its name, this button saves nothing to your computer**: it *sends* a file to the site.
:::

**The plugin already exists?** The panel asks: ""{path}" is already installed (v1.0.0). Replace it with v1.1.0? The new content will have to be approved again.". If the replacement fails, the old copy is put back.

| Refusal | What it means |
|---|---|
| "This file is not a valid .zip archive." · "The file is empty." | The file is damaged, or is not a `.zip`. |
| "This file is too large (… MB at most)." | The limit is **8 MB**, or less if the host accepts less per request. |
| "The package is refused: …" | The archive holds a forbidden file (a server script, a hidden file, a path leaving the folder) or an incorrect `plugin.json`. |
| "Unsupported plugin placement…" | The plugin aims at a slot your version does not know. |
| "This plugin ships with the platform: it cannot be replaced by a file." | A `bundled` plugin is not replaced this way. |

# 13. Marketplace — installing new plugins

::: chapter-intro
- The **Marketplace** is a view of the **Plugins** tab: it works like an **app store**.
- An official plugin: one click + your **password**, and it is verified, installed and **approved**.
- You can **add other marketplaces**; their plugins are **never** approved for you.
:::

To open it: **Plugins** tab, [Marketplace]{.ui} button. [Back to plugins]{.ui} returns to the list.

![The Marketplace view: the sources, the filters and one card per plugin.](img-en/plugin-market.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The **sources**: [Official]{.ui}, then the marketplaces you added. |
| 2 | [Add a marketplace]{.ui} (§13.5). |
| 3 | The **signature verified** (or **unsigned**) label of the chosen source. |
| 4 | The **search** and the filters by slot. |
| 5 | A **card**: logo, name, version, author, publication date, description. |
| 6 | The card's **labels** (§13.3). |
| 7 | Its state or button: [Install]{.ui}, [Update]{.ui}, or "Installed". |
:::

Plugins are arranged by slot: tools, channels, render modes, Studio views. **Click a card** to open the plugin's page (§13.4). [Refresh]{.ui} reads the catalog again.

## 13.1. Installing a plugin

::: steps
1. Find the plugin's card (search or filters).
2. Click [Install]{.ui}.
3. "Install this plugin? Confirm with your admin password:".
4. "Installing (download + verification)…" then "Plugin installed and approved ✓".
:::

The server checks that the file matches **bit for bit** what the catalog announces. At the slightest difference, the installation is **cancelled**: "Update failed (verification failed)." (the message is the same for an installation).

| Refusal | What it means |
|---|---|
| "Wrong password." · "Already installed." | Try again, or nothing to do. |
| "The server still runs the code of version … while its files are version …. Restart it, or ask the host to clear opcache, before installing plugins." | The server is running older code than its files: nothing is installed until this is sorted out. See §14.6. |
| "This plugin targets the placement \"…\", which this platform does not support." | Your version does not know this slot; the button is normally already greyed out. Update the platform (chapter 14). |
| "The plugin approval could not be saved…" | The plugin could not be approved: see §12.5. |
| "This plugin was installed from another source: uninstall it first." | A copy from elsewhere is in place (§12.9 to uninstall it). |
| "A plugin operation is already in progress." | Another installation or update is running: wait for it to finish. |

::: why
**Older catalog refused (anti-rollback).** Each signed catalog carries an **increasing serial number**. The server refuses a catalog older than one it has already accepted: "Catalog refused: it is older (no. … ) than a catalog this server already accepted. It could reinstall plugin versions that have since been fixed.". There is **nothing to do** on your side, and this message cannot be bypassed.
:::

## 13.2. Updating, uninstalling

- **Update**: an installed plugin's card shows [Update]{.ui} as soon as a newer **and** compatible version exists. To do everything at once, use [Update all]{.ui} in the plugin list (§12.6).
- **Uninstall**: no longer here, but on the plugin's page, in the list of installed plugins (§12.9).

## 13.3. The card labels

| Label | Meaning |
|---|---|
| **`sandbox`** | Shown on **all** toolbar plugins. How a plugin really runs is read on its page, **Execution** line (§12.9): Screenshot (sandboxed) runs isolated; the others, Graphs included, run in the page. |
| **`full trust`** | The plugin runs in the page, with all its rights: unavoidable for render modes and channels, which drive the graphics card, and for Studio views. |
| **`compatible`** | The version offered works with your platform. |
| **`incompatible`** | The version offered requires another version, or another edition, of the platform. |
| **`Installed`** | Already in place, at the latest version. |
| **`installed from another source`** | A copy from another marketplace, or from a `.zip`, is in place. |

::: note
**An installed plugin can carry `incompatible`**: it is its **next** version that waits for a newer platform ("Requires a newer platform"). The one running on your site keeps working.
:::

Possible messages: "The catalog could not be loaded. Try again.", "Catalog unavailable: …" with the reason, "No plugin in this marketplace.", "No plugin matches this search.".

## 13.4. A plugin's page, before installing it

![A plugin's page in the marketplace.](img-en/plugin-market-page.png){.shot width=80%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | [Back to the marketplace]{.ui}. |
| 2 | The chosen **picture**, and the thumbnails of the others. |
| 3 | [Install]{.ui}, [Update]{.ui} or "Installed". |
| 4 | The **card**: version, date, author, slot, compatibility, source. |
| 5 | **Description**: short, illustrated sections. |
| 6 | **Version history**: what each version changed. |
:::

If the plugin is installed and a newer version exists, a **What's new** block is added: only the versions you do not have yet.

## 13.5. Adding another marketplace

Another laboratory can publish its own plugin catalog. Add its address: its plugins appear next to the official ones.

![The "Add a marketplace" form.](img-en/plugin-market-add.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | **Catalog address**: it starts with `https://`. |
| 2 | **Name** (optional): the one shown in the list of sources. |
| 3 | **Ed25519 public key** (optional): fill it in if the author signs the catalog and gives you the key. |
| 4 | [Add]{.ui}: asks for your password. |
:::

::: steps
1. Click [Add a marketplace]{.ui}, paste the address, then [Add]{.ui}.
2. Type your password. The catalog is read and checked **before** it is kept.
3. "Marketplace "{name}" added ({n} plugin(s))." — it becomes the source shown.
4. Install a plugin: it arrives **inactive**.
5. The panel takes you back to the list: approve it by hand (§12.5).
:::

::: warning
**The panel never approves a third-party plugin for you.** It checks that the file is the one the catalog announces, not that its code is harmless. Add only the marketplace of someone you trust, and prefer [Approve (sandboxed)]{.ui}.
:::

- **With a key**, the catalog's signature is required on every read. **Without a key**, it carries the **unsigned** label: "This catalog is not signed: its content is not guaranteed. Every plugin will have to be approved by hand.".
- A plugin remembers its source and **is updated only from it**.
- [Remove this marketplace]{.ui} takes it off the list; "Plugins already installed stay in place.".
- The list (20 marketplaces at most) is kept through platform updates.

| Refusal | What it means |
|---|---|
| "The address must start with https://." | An `http://` address is not accepted. |
| "This address leads to this server's own network, not to a public site: it is refused." | A catalog on your internal network needs a server setting (the `LUMEN_MARKETPLACE_ALLOW_PRIVATE=1` variable). |
| "The server answered with an error (…) (redirections are not followed)." | Give the file's final address, not a shortcut. |
| "This file is not a plugin catalog." | The address leads to a page, not to the catalog file. |
| "The catalog's signature does not match the given key." | Check the key with the author. |
| "This catalog does not give the package's fingerprint: installation refused." | The catalog is incomplete: report it to its author. |

# 14. Updates — moving the site forward

::: chapter-intro
- This tab updates **the software**: the platform, the plugins, and flags the **Pipeline pack**.
- Before installing, a **check report** says what will be affected.
- A version that does not start is **automatically replaced** by the old one.
- The site follows a **source**: the official repository, or a *fork* you choose (§14.7).
:::

::: warning
**Do not confuse it** with the [Data updates]{.ui} tab (chapter 5), which upgrades the **format** of your datasets.
:::

![The Updates tab (site up to date).](img-en/tab-updates.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | [Check]{.ui}: reruns all the checks. |
| 2 | **Installed versions**: Web Platform and Preprocessing pipeline. |
| 3 | **Update source**: where the versions come from (§14.7). |
| 4 | **GitHub update**: "You are up to date." or "Update available: vX". |
| 5 | **Plugin updates**. |
| 6 | **Processing pack**: is the Pipeline pack up to date? |
:::

Two version numbers are shown, for two independent components: **Web Platform** (the site: **this is the one that counts**) and **Preprocessing pipeline** (the tool of chapter 15, which evolves at its own pace). An unknown value is not displayed. On a fork, the version carries its name (`1.101.3-fork_mylab`) and the **Installed edition** is added.

## 14.1. Starting a platform update

When a new version exists, its **release notes** are displayed. Read them: they describe what changes.

![An available update: the notes of each skipped version (example: a site left on 1.100.0).](img-en/updates-release-notes.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | One **badge per version** brought; the last is marked "will be installed". |
| 2 | The notes of the chosen version, as a **collapsible tree** (ADDED, OPTIMIZED, FIXED, CHANGED). |
| 3 | [Show details]{.ui} / [Titles only]{.ui}. |
| 4 | [Open in a page]{.ui}: the *Release notes* page (§14.3). |
| 5 | [Update now]{.ui}. |
:::

If your site has **skipped several versions**, each has its badge ("4 new versions"): you read what **each** version brings, not just the last. The notes have been in **English** since 1.55.0 (the oldest are in French).

::: steps
1. Click [Update now]{.ui}.
2. The **check report** appears (below).
3. Click [Confirm update]{.ui}.
4. Let it run: a bar of steps scrolls by.
:::

![The check report before installation.](img-en/updates-preflight.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The **report**: plugins compatible with the new version, plugins quarantined, possible blockage. |
| 2 | [Confirm update]{.ui}: does not appear if something **blocks**. |
| 3 | [Cancel]{.ui}. |
:::

The report tells you, **before** anything is installed: how many plugins will remain compatible; which ones will be **quarantined** because they do not work with the new version yet (they are not deleted and **re-enable themselves** as soon as an update makes them compatible); whether something blocks. If the check itself fails, no report is shown: an error message ("Failed to start the update." followed by the reason) and the [Update now]{.ui} button becomes clickable again.

While the installation runs, the progress card stays displayed even if you change the panel's language or click [Check]{.ui}: it is simply redrawn in the new language, and a second update cannot be started. The buttons come back only on failure or refusal.

The steps that scroll by: **Checks → Backup → Download → Integrity → Staging → Boot check → Swap plan → Switching over → Server restart**. The server restarts: **sign in again**. Success is announced only when the **new version really answers**.

## 14.2. The safeguards

- **A full backup** is made before anything else.
- **The downloaded file is verified**, and this is **mandatory**: only the archive named after the version, listed in the signed `SHA256SUMS` (Ed25519 signature, pinned key), is applied. Never GitHub's "source" zip. Otherwise: "This release cannot be verified (no checksum for its archive) and was not applied." with the reason.
- **The new version is tested before it goes live.** If it does not start: "automatic rollback done": the site still works, nothing to repair.
- **Your data is preserved**: `DATA_WEB`, credentials, statistics, Identity / Pages / Appearance settings. No re-processing of datasets is required.
- **Abandoned files are cleaned up**: those the old version supplied and the new one no longer contains are deleted. Your plugins and your data are never touched.
- **Every published version has passed the whole test suite** before being built.

::: tech
The **first** update to a version ≥ 1.57 is verified by checksum only (the signing key was not yet in the old version); the following ones verify the signature. `.htaccess` lines **outside** the `# BEGIN LUMEN3D` / `# END LUMEN3D` block survive updates; the update to 1.57 replaces the root `.htaccess` **once** (re-enter any host-specific line then, such as an `AddHandler`).
:::

| Message | What it means |
|---|---|
| You are up to date | Nothing to do. |
| GitHub API rate limit reached | Too many checks in a short time; retry in a few minutes. |
| Unable to reach GitHub | A network problem on the server side; retry later. |
| No release published on GitHub yet. | No version has been published yet. |
| This host's PHP certificate store is unusable | Report it to the person who manages the server (a `cacert.pem` file to upload). |
| Update completed successfully. The server restarted — please sign in again. | Success; [Got it]{.ui} closes the "Last update" card. |
| The new version failed to start — automatic rollback done. The previous version is running. | The site is back on the old version; there is nothing to repair. |
| The server is not answering. Check logs/update-pivot-*.log and reload the page. | Reload; report it if it persists. |
| Failed to start the update. (reason) | The update did not start, or stopped; the reason in brackets is translated (the technical detail stays in the server log). See the common reasons below. |
| The server runs older code than its files | A banner at the top of the tab: see §14.6. |

### The most common reasons behind "Failed to start the update." {.page}

| Reason shown | What to do |
|---|---|
| pre-update checks failed | Run [Check]{.ui} again, then retry. |
| the download failed · GitHub could not be reached · the release archive could not be downloaded | A network problem on the server side: retry later. |
| the downloaded release could not be verified · the release signature is missing or invalid · the downloaded archive does not match its checksum | The archive is refused for safety: nothing was installed. Retry later; if it persists, report it. |
| not enough free disk space | Free some space on the server, then run it again. |
| a file could not be written: check the permissions of the site folder (the update can be run again) | Run **Security › [Repair permissions]{.ui}** (§16.3), then run it again. |
| another update is already running | Wait for the first one to finish. |
| the new version failed its start-up check | Nothing to repair: the version in place keeps serving the site. Report the message. |
| unexpected error: see the server log | Pass the log to the person who manages the server. |

## 14.3. The "Release notes" page

The [Open in a page]{.ui} button opens `admpan.html?changelog=1` in a new tab: a page **without a menu**, for comfortable reading.

![The Release notes page: "New in this update".](img-en/changelog-page.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | [Expand all]{.ui} (and [Collapse all]{.ui}). |
| 2 | The **new** label: an upcoming version. |
| 3 | The **will be installed** label: the most recent. |
| 4 | The "New in this update" group. |
:::

If you are up to date: "Nothing to install: you are up to date.". Each version, each section and each entry folds separately. While loading: "Loading release notes…"; on failure: "Release notes unavailable.".

## 14.4. Updating plugins

A **Plugin updates** card answers the same question for modules: "{n} plugin(s) to update", with [Update all]{.ui} (a single password). A plugin whose new version requires a newer platform appears in a second list, **"Updates waiting on the platform"**, with the reason: it is not hidden away. This is the case for **Advanced Studio** on a site older than 1.88.0: update the platform first, then the plugin.

Under each plugin, **What's new (n)** unfolds: read what the update brings before you start it. This card handles only the official marketplace's plugins; those from another marketplace are updated in the **Plugins** tab (§12.6).

![Plugin updates.](img-en/updates-plugins.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The **number** of plugins to handle. |
| 2 | For each: the installed version and the version it would go to. |
| 3 | [Update all]{.ui}: a single password for the batch. |
| 4 | **What's new (n)**: the notes of the versions to come. |
:::

## 14.5. The processing pack

The **Processing pack** card compares the Pipeline pack **installed here** with the one attached to the **latest GitHub release**. States: "The processing pack is up to date. (v0.23.3)" or "New processing pack: vX (here: vY)" with [Download the pack]{.ui}.

It installs **on the processing workstation, not on this server**: download it and replace the folder used there. **The platform does not need updating** to get a newer pack. If GitHub is unreachable: "Could not reach GitHub to check the processing pack.".

## 14.6. When the server runs older code than its files

After an update or a file upload by SFTP, the server sometimes keeps **the old code in memory**: the files on disk are new, but they are not the ones answering. The panel detects it and shows a yellow banner at the top of the **Updates** tab.

::: analogy
**A book already learnt by heart.** PHP keeps a "compiled" copy of every file (the *opcache*) to go faster. If you replace the book on the shelf without it noticing, it goes on reciting the old edition.
:::

![The "older code than its files" banner (Python server).](img-en/updates-stale-code.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The title: "The server runs older code than its files". |
| 2 | The **two versions**: that of the code answering, that of the files. |
| 3 | The **remedy** suited to your server (here: restart `dev_server.py`). |
| 4 | [Re-check]{.ui}. |
:::

The banner says, for example: "The server still runs the code of version 1.95.0 while its files are version 1.101.3. Plugin installs are refused until this is fixed.". On a PHP host, a line "Details for your host: …" adds the raw facts to pass on to it. The banner disappears during an update and is recomputed at every [Check]{.ui}.

### What to do, depending on the server {.page}

| Situation | What the panel does | What you do |
|---|---|---|
| **Python server** (`dev_server.py`) | It only reports: it never restarts by itself. | Stop and restart `dev_server.py`, then [Re-check]{.ui}. |
| **PHP host**, usual case | The server repairs itself: it puts in place the files left waiting and empties its in-memory copy. The tab re-checks by itself, up to 4 times at 1.5 s intervals. The [Try to fix automatically]{.ui} button is offered. | Nothing, if the banner goes away; otherwise click the button (below). |
| PHP, other processes keep the old code | "… If the warning stays, ask your host to restart PHP." | Wait a little; otherwise, ask the host to restart PHP. |
| PHP cannot change some files (they belong to another account) | It lists them, with "PHP runs as …". | Upload them again by SFTP, or ask the host to give the PHP user write access. |
| An update stopped half-way (code newer than the files) | "Run the update again (Verify, then update)…" | [Check]{.ui}, then [Update now]{.ui}. |

### The "Try to fix automatically" button

::: steps
1. Click [Try to fix automatically]{.ui} (PHP hosts only). The button shows "Fixing…".
2. The server puts the waiting files in place, empties the opcache where the host allows it, refreshes the date of the correct files and, if a file could not be written, repairs the permissions and **reinstalls the version on disk** (downloaded and verified like an update).
3. The card lists what was done, one line per action (for example "Opcache: cleared 12 files"), then re-checks. If PHP must re-read its files after a delay, the card announces it ("Automatic re-check at 14:32.") and the tab re-checks by itself.
4. Success: "The server now runs the new code.". Otherwise: "Nothing could be fixed from here."; move on to the remedy shown.
:::

::: warning
**Uploading by SFTP: turn off "preserve timestamps".** PHP re-reads a file only if its **date** has changed. A file uploaded with its old date is never re-read: the old code stays in service. In your SFTP client, turn off the option that keeps file dates (or open and re-save the file in the host's file manager).
:::

::: note
**A site left on a version older than 1.84.1 cannot detect this by itself**: the check did not exist yet. If such a site seems to ignore an update, upload the new version's `api/` folder **once** by hand (dates not preserved), or ask the host to clear the opcache. After that, every update is one click.
:::

## 14.7. The update source: official repository or fork

::: tldr
- By default, the site follows the **official repository**. **If nobody asked you to change it, leave it so.**
- A **fork** is a version of the platform modified and published by someone else.
- [Analyse]{.ui} changes nothing; **switching** reinstalls everything and asks for the fork's name and your password.
:::

::: analogy
**Changing garage.** The official repository is the manufacturer's garage. A fork is another garage, starting from the same model and adding its own parts. You may go there, but it will overhaul **the whole** car its own way.
:::

The **Update source** card shows **Official** or **Fork**, the repository followed and the fingerprint of its key.

### Analysing a fork

::: steps
1. Click [Update from a fork…]{.ui}.
2. Paste the **Address of the fork on GitHub**.
3. Click [Analyse]{.ui} and read the report. **Nothing is installed.**
:::

![The analysis report of a fork, before the switch (fictitious example).](img-en/tab-updates-source.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The fork's name, its repository, and the "GitHub fork of the official repository" label if GitHub confirms it. |
| 2 | **Release to install**, **Installed now**, **Based on official**, **Frozen core**. |
| 3 | The **key fingerprints**: compare them with the ones the fork's author published. |
| 4 | The **warnings**, in red. |
| 5 | The confirmation: the fork's name and the **Admin password**. |
| 6 | [Switch to this fork and reinstall]{.ui}. |
:::

What the analysis checks:

| Check | Why it matters |
|---|---|
| The release's **signature**, with the key the fork announces | Proves the files really come from their author. Without a valid signature, the switch is impossible. |
| **Frozen core**: "identical to the official release", "n unit(s) modified" or "not comparable" | The frozen core groups the updater, signature checks, plugin checks and the security policy. A fork should not touch it. |
| **Version number** | A fork **older** than your site might no longer open datasets converted since. |
| **Installed plugins** | The list of those that will no longer load, and an alert if no render mode remains. |

::: warning
**The fork's code runs on your server with full rights.** The analysis proves *who* published that code, not that it is harmless. Switch only to a fork whose author you know.
:::

### Switching

Type the fork's name and your password, then click [Switch to this fork and reinstall]{.ui}. The reinstall is **forced**: every file is replaced, even if the version number is the same. Your data, your settings and your password are kept.

- The version is then shown with the fork's name: `1.101.3-fork_mylab`.
- **Official updates stop**; versions and plugins come from the fork.
- The [Keep the installed plugins running anyway (forced, unsupported by the fork)]{.ui} box, present when plugins are concerned, stops you losing them at the switch.
- If the fork republishes a version with other files, the **GitHub update** card says so and offers [Reinstall every file now]{.ui}.

**The reinstall did not finish?** The card shows **Switch pending**:

| Button | Effect |
|---|---|
| [Reinstall now]{.ui} | Starts the reinstall again. |
| [Cancel the switch]{.ui} | Goes back to the previous source. Impossible if part of the files has already been replaced: run the reinstall again then. |

### Plugins of another edition

Each plugin is built for an **edition**: the official one, or a fork's. Elsewhere, it is `incompatible` and does not load. You can override this, plugin by plugin:

- on the **plugin's page**: [Force on this platform (unsupported)]{.ui}, then [Stop forcing]{.ui} to go back;
- in the **marketplace**: [Force install (unsupported)]{.ui}.

The **`unsupported (forced)`** label keeps reminding you. Forcing holds only for the plugin's **current files**: if they change, it lapses. A plugin that asks for another platform *version* cannot be forced.

### Going back to the official repository

::: steps
1. Click [Back to the official repository…]{.ui}.
2. Read the list of plugins **that will no longer load**, and the alert, if any, that no render mode would remain.
3. Type `official`, then your password.
4. Click [Return to the official repository and reinstall]{.ui}.
:::

The latest official release is installed **whatever its number**. Official plugins work again.

| Card message | What to do |
|---|---|
| "Not a GitHub repository address (https://github.com/owner/repository)." · "Repository not found on GitHub (private, renamed or deleted)." | Check the address. |
| "Its latest release carries no fork.json: it is not a Lumen3D fork release." | That repository is not meant to be followed. |
| "Its release is not signed (no SHA256SUMS.sig)." · "Its release signature does not match the key its fork.json declares." | Do not insist: tell the fork's author. |
| "The fork changed since the analysis: analyse it again." | Click [Analyse]{.ui} and read the report again. |
| "Another fork with the same name is installed here: go back to the official repository first." | Go through the official repository, then switch. |
| "This PHP server cannot check signatures (the sodium extension is missing): ask the host to enable it." | Ask the host to enable the `sodium` extension. |

# 15. Pipeline — preparing new data

::: chapter-intro
- This tab processes **nothing** on the server: it has you **download a pack**.
- The pack runs on a **powerful computer**, typically the analysis workstation.
- The resulting folder is then sent through the **Import** tab.
:::

![The Pipeline tab: the data path and the two editions.](img-en/tab-pipeline.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The **data path** in four steps. |
| 2 | "Shipped with platform vX": the pack version shipped with this site. |
| 3 | **Light edition** (recommended). |
| 4 | **Complete edition** (offline). |
| 5 | [Download]{.ui}. |
:::

**Why separate it?** Converting a volume takes an enormous amount of memory: count on about **32 GB of RAM** for a 3789 × 3789 × 178 volume. No shared web server can do that.

## 15.1. The principle

| Step | What it is |
|---|---|
| **Raw files** | What comes out of the microscope: `.ims` for volumes, Excel export for tracking, `.tif` for photographs |
| **`RUN.bat`** | The launcher, on a Windows workstation |
| **Dataset** | What the pack produces: tiled volumes, photograph, trajectories |
| **`DATA_WEB\`** | The server's folder: the dataset appears in the catalog immediately |

The pack contains **two pipelines** (volumes with tracking, tracking analysis), the **2D photograph import**, sample inputs (usable right away to get a feel for it), and a launcher that **checks its own integrity** (SHA-256).

::: note
**Two numbers, and that is normal.** The tab's badge shows `pipeline v0.23.3` and the launcher `pack v0.23.3`: the version **of the pack**, not of the site. Since 0.23.0, the pipeline writes **format 6** by default (the `--format 4` and `--format 5` options remain available), **keeps the curation** done in the panel when a dataset is re-processed (hidden, name, orientation…) and **publishes all or nothing**.
:::

When a newer version of the pack is published, a **banner** appears at the top: "New pack version: v… — This server offers v…. Download the new one below — the platform does not need updating for this." with [Download v…]{.ui}; for the light edition, [Installed version]{.ui} keeps the server's pack accessible.

While the tab reads the state of the packs, the download button shows "Checking…". If that read fails: "Could not read the state of the processing packs." with a [Retry]{.ui} button. The editions are not missing: only the read failed.

## 15.2. Which edition to choose

A single question: **does the processing workstation have access to the internet?**

| | **Light edition** *(recommended)* | **Complete edition** *(offline)* |
|---|---|---|
| For whom | A workstation connected to the internet | A workstation off the network, or an environment to freeze |
| Size | ~3 MB | ~70 MB (≈ 200 MB unpacked) |
| Internet | **once**, on first launch | **never** |
| Python | installed by the pack, apart from the system | embedded, versions pinned |

The light edition **never** modifies the Python already installed on the workstation.

::: warning
The complete edition is attached to the version published on GitHub, not to the site. If it is unavailable, the panel says so ("This edition is not attached to the latest published release. Use the light edition…") and the light edition remains downloadable.
:::

## 15.3. How to use it

![The "Usage" card.](img-en/tab-pipeline-usage.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The three **usage** steps. |
| 2 | The warning: the Excel file name must contain the interval between frames. |
:::

::: steps
1. Unzip the archive on the processing workstation, double-click **`RUN.bat`**.
2. Drop the `.ims` files in `input\` and the Excel exports in `tracking\DATA\<sample>\`.
3. Copy the resulting folder into the server's `DATA_WEB\`, **or, without FTP access, drag it into the Import tab** (chapter 4). It appears in the catalog immediately.
:::

::: warning
**The Excel file name must contain the interval between frames** (for example `30min`): the analysis reads its time base from it.
:::

The launcher's menu offers: **[1]** Imaris volume preprocessing (`.ims` → `output\`, tracking included); **[2]** Imaris tracking analysis (Excel → `tracking\OUTPUT\`); **[3]** 2D photograph import (`.tif` → `output\2d\`); **[4]** Attach tracking to an already processed dataset; **[5]** Check the environment only; **[0]** Quit.

::: warning
**A pack older than 0.23.3 skipped the tracking of Live series.** With an old pack, option **[1]** produced time series **without their cell tracking**, with no message. Download the current pack, then process the series again, or attach its tracking with option **[4]**.
:::

::: tip
**So that biologists can analyse the raw intensities.** At option **[1]**, the launcher asks "Generer aussi les archives de telechargement (plus long) ?" (in French: also generate the download archives, which takes longer). Answer `o` (for *oui*, yes): the dataset's `download/` folder then receives, among other things, an **original TIFF** (raw intensities, no background subtraction). Besides the Download Center, the Studio's Advanced view (the Advanced Studio plugin) reads this TIFF: its cards carry the **TIFF** label in "Open from Library…", and only the slices needed are downloaded. Without this TIFF, it works on the processed volume (background subtracted, 8-bit).
:::

::: note
**A dataset that is busy at publication time.** If the server keeps files of the dataset open when the pipeline publishes, it waits up to **2 minutes**. After that, the published dataset stays intact and the finished preparation is kept in `DATA_WEB\.unpublished_<type>__<folder>`; the console prints the command that publishes it without processing everything again: `run_preprocess.py --publish-staged "<this folder>"`.
:::

::: see
The detail of what each step does (noise cleaning, pyramid, bricks, tracking) is in the **full documentation**, chapters 4 to 8.
:::

# 16. Security — password and permissions

::: chapter-intro
- Changing the password requires the **old one**.
- A change **signs out all your other sessions**.
- The password is **never** stored in plain text.
:::

![The Security tab.](img-en/tab-security.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | **Change password**: current, new, confirmation. |
| 2 | **Secure storage**: how it is kept. |
| 3 | **File permissions**: the state, and [Repair permissions]{.ui}. |
| 4 | [Change password]{.ui}. |
:::

## 16.1. Changing the password

Fill in the three fields and click [Change password]{.ui}. You must know the old one: this stops someone who finds your session open from locking you out.

- **8 characters minimum** ("Password too short (8 characters minimum).").
- Other messages: "The passwords do not match.", "Current password is incorrect.", "Failed to change the password.", then "Password changed ✓".
- You **stay signed in**, but **all other sessions are closed**. Passwords already stored are re-hashed at a higher cost at the next sign-in.

::: tip
Aim for **12 characters or more**. A phrase that is easy to remember beats a complicated word: `microscope-embryo-2026` is far stronger than `M1cr0!`.
:::

## 16.2. How the password is stored

- **Never in plain text.** The server keeps only an irreversible fingerprint (salted PBKDF2-HMAC-SHA256). You cannot get back to the password from the fingerprint.
- **The credentials file is never served.** Even by typing its exact address, you get an error.
- **If the file is deleted**, the panel offers to create a password again: this is the emergency door (appendix B).
- **The initial creation can never overwrite** an existing password.
- **Repeated attempts are slowed down** (§1.4) and sessions last 8 hours.

## 16.3. Repairing permissions

Useful on some shared hosts, where the site runs under a different system account from the one used for FTP: files created by the site become unreadable or not modifiable. **Symptom:** a save fails for no apparent reason.

The status line says, for example, "PHP (www-data) ≠ site owner (…)" or "PHP runs as the site owner (…)". In the first case, click [Repair permissions]{.ui}: the operation is harmless and reapplies the correct rights (toast "{n} entries fixed ({failed} failures)."). If failures remain, the message names up to **three** of the paths concerned (followed by "…" if there are more): pass them on to the host. The server's private stores (sessions, attempt counters, locks, secrets) get rights reserved to the owner alone (`0700` for folders, `0600` for files): this is intended. On a Windows server: "Windows host: POSIX permissions do not apply.": nothing to do.

# 17. Documentation — the platform's guides

::: chapter-intro
- This is where you will find **this document**, and all those that will be published.
- They come from the **project's repository**: a corrected guide arrives **without updating the site**.
- **Your language** is chosen automatically.
:::

![The Documentation tab.](img-en/tab-docs.png){.shot width=88%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | [Refresh]{.ui}: re-reads the list from the repository. |
| 2 | One **card per document**, all languages and versions combined. |
| 3 | The **language** offered (yours is chosen automatically). |
| 4 | [Read]{.ui}: opens the document in the panel; next to it, [Download]{.ui}. |
| 5 | [Previous versions]{.ui}. |
:::

## 17.1. Where these documents come from

Not from this installation: they are published in the repository and fetched when displayed. If the server cannot reach GitHub, the list is not shown and a banner tells you why ("Could not reach GitHub to read the document list."); this is not a failure of the site, only of this list. Other messages: "GitHub API rate limit reached…", "The DOCS/ folder does not exist in the repository yet.".

The list is cached for **ten minutes**: a document published just now may take a moment to appear. [Refresh]{.ui} forces a re-read. After an error from GitHub, the server tries again after **one minute** (**five minutes** if GitHub's limit has been reached) and, meanwhile, keeps showing the last list it read correctly, if it has one.

## 17.2. Choosing the language and reading

The available languages (Français, English, Nederlands, Español, Deutsch, Italiano, Português, Multilingual) are shown as buttons. The choice is made in this order: **your interface language**, otherwise **English**, otherwise **Multilingual**, otherwise the first available: never an empty card because a translation is missing.

[Previous versions]{.ui} unfolds the older editions: a corrected document **does not replace** the old one, it is added to it. [Read]{.ui} displays the document in the panel; [New tab]{.ui} opens it full size, [Close]{.ui} closes it.

::: note
**Not every format can be displayed.** PDFs, images (`png`, `jpg`) and text (`txt`, `md`) are read in the panel. The others (Word, spreadsheet, archive) have no [Read]{.ui} button: they are downloaded. This is a security choice.
:::

## 17.3. Publishing a document

Reserved for the person who manages the repository, but good to know so you can ask for the right thing. A document is published by dropping a file in the repository's `DOCS/` folder, named according to a strict rule:

```
261007 - GUIDE-ADMIN - EN.pdf
└─┬──┘   └────┬────┘   └┬┘
  │           │         └── the language
  │           └──────────── the document's identifier, the same from one version to the next
  └──────────────────────── the date YYMMDD: this is the version number
```

- **The date** orders the versions: the most recent is offered, the others stay accessible. This guide, dated **2 November 2026**, becomes "the most recent" compared with the October 2026 editions.
- **The identifier** must stay **identical** from one version to the next, otherwise the panel sees two different documents.
- A file that does not follow the rule is **flagged as ignored** ("Files ignored (name does not match)") at the bottom of the tab: a typing mistake shows.

# Appendix A — First-time setup

::: chapter-intro
- It concerns only the **very first start-up** of a new site.
- A **5-step** wizard; only the first step is mandatory.
- The password from step 1 also authorises the plugin installations of step 5.
:::

When no administrator account exists, opening `admpan.html` triggers the **Guided setup**. A 5-segment bar shows progress; at the bottom: [Back]{.ui} (from step 3), [Skip]{.ui}, [Next]{.ui} (then [Finish]{.ui}). If you click [Skip]{.ui}, the wizard ends immediately: values already entered are kept, **the following steps are not done** (so **no plugin is installed** if you skip before step 5: do it in Plugins › Marketplace).

## Step 1 — Admin account

![Wizard, step 1.](img-en/wizard-1-account.png){.shot width=75%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The **progress** (5 segments). |
| 2 | **User name** (`admin` by default). |
| 3 | **New password**: **8 characters minimum**. |
| 4 | **Confirm password**. |
| 5 | [Next]{.ui}. |
:::

This is **the only mandatory step**. The creation is **exclusive**: it can never overwrite an existing account ("A password already exists. Reload the page to sign in."). The session is opened afterwards: you do not sign in again. Errors: "Password too short (8 characters minimum).", "The passwords do not match.".

## Step 2 — Identity

![Wizard, step 2.](img-en/wizard-2-identity.png){.shot width=75%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | **Instance name**. |
| 2 | **Organization** (optional). |
| 3 | **Object (singular)** and **(plural)**: the word for your objects of study. |
| 4 | [Skip]{.ui}. |
:::

Editable afterwards in **Identity** (chapter 8).

## Step 3 — Theme

![Wizard, step 3.](img-en/wizard-3-theme.png){.shot width=75%}

One **brand colour** out of six. The colour the site uses now is outlined (green on a new installation, none when the site has a colour of its own). **Nothing is written unless you click a colour**; a clicked colour changes only the brand colours and keeps the font, the corners and every other setting of **Appearance**. Can be refined afterwards in **Appearance** (chapter 9).

## Step 4 — Texts

![Wizard, step 4.](img-en/wizard-4-texts.png){.shot width=75%}

The **tagline** and the **footer line**. Editable afterwards in **Identity**.

## Step 5 — Plugins

![Wizard, step 5 (every plugin is ticked here because all were already installed on the demonstration copy; on a new site only the recommended ones are).](img-en/wizard-5-plugins.png){.shot width=42%}

::: legend
| n | what it is |
|-|----------------------|
| 1 | The **Rendering** group (the render modes). |
| 2 | The **Channels** group. |
| 3 | The **Tools** group. |
| 4 | The **Studio** group (Advanced Studio). |
| 5 | A recommended plugin, **already ticked**. |
| 6 | [Finish]{.ui}. |
:::

The list, grouped **Rendering / Channels / Tools / Studio**, comes from the signed catalog ("Loading the catalog…"). Recommended plugins are **already ticked**; untick what you do not need. An incompatible plugin is greyed out "(incompatible)". If the catalog is unreachable: "Catalog unavailable — you can install plugins later from the Catalog tab."; today that means the **Plugins** tab, [Marketplace]{.ui} button.

[Finish]{.ui} installs the selection ("Installing plugins… (i/n)", "{n} plugin(s) installed.") and opens the panel. **The step 1 password authorises these installations**: nothing is asked twice.

::: note
The wizard writes only the brand, the object, the organization, the footer and the colour you clicked. A field left empty, or a colour not clicked, keeps what the site already has.
:::

# Appendix B — When something goes wrong

::: chapter-intro
- Almost everything can be **undone** with a "Reset" button.
- An interrupted transfer **resumes** if you drop the same folder again.
- "automatic rollback done" messages **require nothing from you**.
:::

### "I forgot the administrator password"

It is **impossible** to recover it: the server keeps only an irreversible fingerprint. The solution needs access to the server's files (FTP, SFTP, the host's file manager):

::: steps
1. Delete, or better **rename**, the file `api/admin_credential.json`.
2. Reopen `admpan.html`: the first-time setup wizard reappears.
3. Create a new password.
:::

**Nothing else is lost**: no datasets, no pages, no settings. Once the account is created, click [Skip]{.ui}: the identity, the texts and the theme stay as they were (they change only if you fill in a field or click a colour). During this short window, anyone opening the page could create the account in your place: do it in one go.

### "Too many attempts. Try again in N min."

After 10 failures in 15 minutes, access is blocked for 15 minutes; the message gives the remaining wait in minutes. Wait, then try again with the right password. Behind a proxy, see §1.4.

### "I changed something and the site is broken"

| Tab | How to go back |
|---|---|
| **Identity** | [Reset]{.ui} |
| **Appearance** | [Reset]{.ui} |
| **Pages** | [Default]{.ui} in the editor, then **Publish** |
| **Legal** | [Reset]{.ui} |
| **Data types** | [Default names]{.ui}, then [Save]{.ui} |
| **Datasets** | [↺ Reset]{.ui} (before saving); the eye can be flipped back |
| **Data updates** | The **cancel** cross: the dataset stays as it was |
| **Import** | [Delete]{.ui} erases the files sent (never a published dataset) |

### "A dataset does not appear in the list"

1. Look at the filters: [Hidden]{.ui} and [Import]{.ui} hide rows; go back to [All]{.ui}.
2. If it comes from an **import**: [Publish]{.ui}, then **switch on visibility** (a dataset published by the Import is hidden by default).
3. Check that it is really in `DATA_WEB/3d/`, `DATA_WEB/2d/` or `DATA_WEB/live/` (folder names are fixed; renaming a *type* changes only the display) and that its folder contains a `metadata.json`.
4. Reload the page. There is **no catalog to regenerate**.
5. If you deleted it by mistake, it may be in the trash (§ 3.12): open the trash and restore it.

On a PHP host, if the tab is entirely empty, the list's answer could not be read: ask the person who manages the server to check `api/datasets.php?action=list`.

### "⚠ Metadata unreadable" on a Datasets row

**Cause:** this dataset's `metadata.json` file is damaged, or still being copied. A click does not open it, and nothing is changed. **Solution:** wait for a copy in progress to finish, then reload. If the badge stays, copy the folder to the server again or import it again (§3.2).

### "My import stopped" / "Connection lost"

- **Connection lost**: nothing to do, the transfer resumes by itself when the network returns.
- **Interrupted import** (tab closed, outage): **drop the same folder again**. It resumes to the nearest block. Without a resume, the server frees the space after **7 days**.
- **Not enough disk space**: free up some room, then drop again.
- **A validation fails** (`missing_pack`, `truncated_pack`…): drop the folder again to resend what is missing, then [Check]{.ui} again.

### "The Server option is greyed out in Data updates"

The host cannot read or write WebP, lacks NumPy (Python server) or zlib, or limits memory or time too much. The tooltip gives the reason. **Use [This browser]{.ui}**: it does not depend on the server's abilities.

A **PHP** host also does every step since **1.101.0**. If the tooltip says "on this server, this update runs in the browser", the platform is incomplete or old: update it (chapter 14).

### "No background conversion yet"

**Cause:** no scheduled task has come by on this host for 20 minutes. **Solution:** set it up (§5.11). If it already exists, look at what the address answers in the cron service's log:

| Answer | What it means | What to do |
|---|---|---|
| `"ok":true` | The visit took place (`"busy":true`: another visit was already working). | Nothing: the box will say so. |
| `403` · `bad_token` | The address was replaced or forgotten, or copied wrongly. | Create a new address. |
| `503` · `not_installed` | The platform update is incomplete, or PHP keeps the old code. | Run the update again, or see §14.6. |
| `500` · `run_failed` | The visit was cut. `reason` says why; `fate` says whether the dataset will be tried again (`retry`) or set aside (`failed`). | Read the tab's box (§5.11). |
| `500` · `internal_error` | An error before the work. `reason` gives the server's own words. | Pass `reason` on to whoever maintains the platform. |

### "Background conversion stopped": a dataset set aside

**Cause:** an error, or two cuts in a row by the host (memory, time). The other datasets go on. **Solution:** read the reason, then [Retry in the background]{.ui}. If it comes back, convert that dataset in [This browser]{.ui}: the units already done are kept. To ask for help, attach the **Technical details** text (§5.11).

### "Call to undefined function link()" (or another function)

**Cause:** some hosts disable PHP functions (`link`, `chmod`, `set_time_limit`…). Before **1.101.3**, the conversion stopped at its last step. **Solution:** update the platform (chapter 14), then [Retry in the background]{.ui} or [Update]{.ui}: only the last step is redone.

### Data integrity says "v4", but nothing is offered in Data updates

**Cause:** most often, the result shown predates the conversion. **Solution:** come back to the tab, the row is re-read by itself (§7.3), or click [Run again]{.ui}. If the dataset is in **To check** (§5.3), it has a problem: the reason is written beside it.

### "My address was blocked by the host during a data update"

Keep **a single tab** open, do not restart in a loop, wait: the network governor slows down by itself (6 requests in flight at most) and resumes. If the block persists, contact the host.

### "My address was blocked when I opened the viewer"

**Cause:** platform version **1.87.0** sent a burst of requests when the viewer opened (247 for a 3D volume), which a host that blocks spikes takes for an attack. **Solution:** update the platform to **1.87.1 or later** (chapter 14): plugin files are then kept for a week by the browser, requested six at a time at most, and the Studio's only the first time it is opened. A second visit requests no plugin file at all. If your address is still blocked, ask the host to unblock it.

### "The server runs older code than its files"

**Cause:** after an update or an SFTP upload, the server keeps the old code in memory. Plugin installations are refused as long as this lasts. **Solution:** follow the remedy shown by the banner of the Updates tab (§14.6).

### "A feature has disappeared from the viewer"

Look at the **Plugins** tab: the plugin is probably disabled, or went to **untrusted** after its files were modified (§12.5). In the Datasets preview, "page only" plugins are absent: this is normal (§12.7).

### "The Advanced view does not appear in the Studio"

**Possible causes:** the **Advanced Studio** plugin is not installed or is disabled (Plugins tab); the platform is older than **1.88.0** (the marketplace marks it `incompatible`); the Studio is open on a **2D photograph**, in a *Compare* panel or in the Datasets preview, where this plugin does not load (§12.7). **[Advanced]{.ui} button present but greyed out:** the figure is not an axis-aligned slice (oblique plane), it is a *Compare* figure, or it is a slice of a stabilised series; a tooltip gives the reason. **Solution:** install or enable the plugin, update the platform, or open the figure from the viewer on the full page, with an XY, XZ or YZ slice or the Z-stack browser.

### "This file cannot be imported. Nothing was written." (Page import / export)

**Cause:** the pages file comes from a platform **newer** than this site, uses a newer file format, or is unreadable. The check list says which ("… update this site first."). **Solution:** update this site (chapter 14), then import again (§10.12). If only some pages are blocked, the others can be imported.

### "A save fails without a clear message"

Try **Security › [Repair permissions]{.ui}** (§16.3): it is the most frequent cause on shared hosts.

### "My plugin uploaded as a .zip, or from another marketplace, does nothing"

**Cause:** it is waiting for your approval: it carries the **untrusted** label. **Solution:** approve it in the **Plugins** tab (§12.5), then reload the viewer.

### "Switch pending" in Updates

**Cause:** the site changed source, but the reinstall did not finish. **Solution:** [Reinstall now]{.ui}, or [Cancel the switch]{.ui} if the button is offered (§14.7).

### "The Python server stopped during the update"

**Cause:** on a **Python** server left on a version from 1.42.5 to 1.98.1, the one-click update could not complete: the server stopped, or came back on the old version. **Solution:** restart `dev_server.py`, then have the files of a version 1.98.2 or later installed **once by hand**. After that, every update is one click. PHP hosts are not concerned.

### "The update failed"

If the message says "automatic rollback done", **there is nothing to do**: the site is back on its previous version. Try again later, or report the error message.

### "A volume looks compressed or blurred"

On a format-6 dataset, **Fast loading** is on by default: the display loads the WebP Q30 data. Untick it under the resolution list to load the lossless data. Exports always use the lossless data, whatever the checkbox says. Distances are picked on the picture on screen, so they follow the checkbox.

### "The viewer shows a coarser resolution than I chose"

The panel says "Shown at {n}: the GPU does not hold {n}." The graphics card cannot hold the chosen resolution within the GPU budget, so the next coarser one is shown. The panel can also say "The other {x} MB of the {y} MB budget hold volumes that stay loaded.": other volumes you have open share the same budget. Close them, or choose the coarser resolution on purpose.

### "A dataset row says In another tab"

Another tab of the same browser is updating that dataset, so this tab leaves it alone. Follow the update there. If that tab is stuck, close it, then press [Resume]{.ui} here: the server's journal lets the work continue.

### "The server cannot lock this update's journal file"

Or "The server could not lock this update job, so it was not started…". **Cause:** the server cannot create the data update's lock in `uploads/migrations/`, for lack of write access, or because a **folder** sits where the `<…>.lock` file should be. The update does not start without a lock, for safety. **Solution:** remove that folder if it exists, or run **Security › [Repair permissions]{.ui}** (§16.3), then [Retry]{.ui} (§5.9).

### "The Data integrity check reports an error"

See § 7.3: the message on the row gives the cause (session, timeout, network) and what to do.

### "The panel is unreadable / the drop-down menus are white on white"

Do a **hard reload**: <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>R</kbd> (Windows) or <kbd>Cmd</kbd> + <kbd>Shift</kbd> + <kbd>R</kbd> (Mac). The browser sometimes keeps old files in memory.

### "Could not load this tab. Reload the page."

**Cause:** the tab's code could not load or stopped on opening (for example after a network cut). **Solution:** click [Retry]{.ui} at the top of the tab; if the message comes back, do a hard reload (previous entry).

### "Your session changed in another tab. Reload this page and try again."

**Cause:** you signed in again in another tab of the browser; this one holds an outdated security token, and the automatic second attempt was not enough (§2.3). **Solution:** reload the page, then make the change again.

# Appendix C — Small glossary

::: chapter-intro
- The technical words met in this guide, **one line each**.
- Sorted by theme: data, extensions, pages, security.
:::

### Data

| Term | What it means here |
|---|---|
| **Channel** | A fluorescent staining (DAPI, GFP, Pecam1…). A dataset often contains several, superimposed. |
| **Voxel** | The equivalent of a pixel in three dimensions. Its real size is given by the calibration (§3.6). |
| **Brick** | A small cube of volume (64×64×64 voxels, or 66³ with a border in formats 4 to 6). The site loads them on demand to display volumes of several gigabytes without downloading everything. |
| **LOD** | *Level of Detail*: several resolutions of the same volume. The site first shows a coarse version, then refines. |
| **Dataset type** | One of the three categories: `3d` (fixed volume), `2d` (calibrated photograph), `live` (4D time series, possibly with its cell tracking). These are the server's folders; the name seen by the public is set in **Data types** (chapter 6). |
| **Data format** (`formatVersion`) | The "level of fitting-out" of a published dataset, from 1 to 6 (current: 6). Upgraded in **Data updates**. |
| **Planes** (`planes/`) | Format 2: a copy of the native level **plane by plane** (lossless PNG), for fast XY slices in the Studio. |
| **Layer projections** (`mips/`) | Format 3: the maximum projection of each layer of 64 planes, for fast z-stack figures. |
| **Brick pyramid v3** | Format 4: 66³ bricks with a one-voxel border, levels reduced in Z too, `index.bin`. Brings seamless filtering. |
| **Matrix (format 5)** | Format 5: the same volume at several resolutions (every slice kept) and in five compressions (lossless, ±2, ±4, light, very light), plus copies for fast cuts. Visitors choose a resolution and a quality in the Render quality panel; exports stay lossless. |
| **Format 6** | The current format: each resolution is stored twice, losslessly (`ll`) and in WebP quality 30 (`q30`). The viewer shows `q30` by default; exports read `ll`, and distances are picked on the picture on screen. Created by the pipeline 0.23.0, or upgraded from format 5 in **Data updates** (5 → 6). |
| **Q30** | WebP lossy compression at quality 30: much smaller files, the display default of format 6. |
| **Lossless level** (`ll`) | The voxels exactly as acquired. Read by every export and by the Studio's figures; the screen reads it when Fast loading is off. |
| **Fast loading** | The Render quality option of a format-6 dataset: on, the display loads Q30; off, it loads the lossless level. |
| **GPU budget** | The graphics memory the viewer allows itself for a volume, estimated from the card. A resolution the card cannot hold is replaced by the next coarser one. |
| **Storage** | The tab that shows where the disk space goes (section 7.2). |
| **Data integrity** | The tab that checks every dataset for missing or extra files and for its format (section 7.3). |
| **Sample side** | A setting that says whether the file shows the sample from above ("right side up") or from below ("upside down"). |
| **Default view** | The pose in which a dataset opens, saved from the preview. |
| **Visible time range** | For a Live series, the first and last time points the visitor can reach on the viewer's timeline. It never cuts the data: downloads and exports keep the whole series (§3.6). |

### Transfers and data updates

| Term | What it means here |
|---|---|
| **Staging / pending import** | The private area where an import's files arrive, never served by URL, before you click [Publish]{.ui}. |
| **Executor** | Who does the computing for a data update: **this browser** or **the server**. Each has its own queue. |
| **Background** | The queue of datasets the server converts on its own, with the page closed (§5.11). |
| **Scheduled task (cron)** | A regular appointment: the host, or an online service, triggers an action every few minutes. |
| **Network governor** | The safeguard that limits the number of requests sent to the host (6 in flight, 4 to 6 per second) so that it does not block your address. |
| **In another tab** | A dataset that another tab of the same browser is updating: its row has no buttons and waits for that tab. |
| **Journal** | The notebook kept by the server of what has already arrived or been converted: it lets you **resume** in the right place. |

### Extensions, pages, security

| Term | What it means here |
|---|---|
| **Plugin** | A module that adds a feature to the viewer (§12.1). |
| **Marketplace** | The plugin store, in the Plugins tab. The official one is signed; you can add others (chapter 13). |
| **Fork** | A version of the platform modified and published by someone else, which the site can follow instead of the official repository (§14.7). |
| **Edition** | The family of a version or a plugin: official, or a fork's (§14.7). |
| **Frozen core** | The parts of the platform a fork must not modify: updates, signatures, plugin checks, security. |
| **Sandbox** | An isolated way of running: the plugin works, but cannot reach the rest of the page. |
| **Studio view** (`studio` slot) | The fourth plugin slot: one more view in the figure Studio. For now just one, the Advanced view of Advanced Studio (§12.8). |
| **Advanced view** | The Studio's ImageJ / Fiji-style view, provided by Advanced Studio. It works on a copy in the visitor's browser. |
| **Graphs** (Graphs plugin) | The tool that plots the data on screen live (intensities, colocalisation, tracking), also in *Compare* (§12.8). |
| **Stale code** (banner) | The server still runs the old code while its files are newer. Reported at the top of the Updates tab (§14.6). |
| **Opcache** | The compiled copy that PHP keeps of every file to go faster; it can delay an update from taking effect (§14.6). |
| **Fingerprint** | A signature of a file's exact content: if the file changes by one character, the fingerprint changes. |
| **Slug** | A page's short address (`protocols` in `page.html?slug=protocols`). |
| **Section / Column / Element** | The three building levels of a page (§10.5). |
| **Draft** | A version that is saved but **not yet visible** to the public. |
| **Page version** | A saved copy of a page, kept in its history (50 at most per page). It can be reactivated; a safety copy "Before activation" is taken first (§10.10). |
| **Page import / export** | The tab that saves pages to a file and imports them again, on this site or another, after a check (§10.9). |
| **SEO** | The texts that search engines and social networks display. |

---

*Document written for version **1.101.3** of the platform (pipeline 0.23.3, data format 6). Screenshots show a demonstration dataset (synthetic embryos); colours may differ if the theme has been modified.*
