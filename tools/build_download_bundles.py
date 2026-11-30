#!/usr/bin/env python3
"""
build_download_bundles.py — Populate each dataset's download/ folder.

For every dataset under DATA_WEB/<type>/<folder>/ this builds the files the
Download Center's file explorer (api/downloads) will expose, in this order:

  1. <folder>_web.zip   — archive of the served/preprocessed dataset (bricks/,
                          metadata.json, thumbnail.webp). The download/ folder is
                          EXCLUDED, so the archive never contains the other
                          download artefacts (or itself). Built FIRST.
  2. <folder>.ims       — the original Imaris file, placed by HARD LINK (no byte
                          duplication; RAW_DATA and DATA_WEB live on the same
                          volume). Falls back to a copy across volumes.
  3. <folder>.tif       — a multi-channel ImageJ/Fiji composite hyperstack
                          (native bit depth, µm-calibrated from the .ims extent
                          and unit — pixel units when the file declares none,
                          per-channel display range + LUT) reconstructed from the .ims internal
                          resolution pyramid at ~TARGET_PX on the long XY side.
                          ImageJ flavour rather than OME because OME-XML has no
                          display-range field: Bio-Formats then opens the stack
                          across the full 0..65535 sweep and every channel reads
                          black until the user hits Reset in Brightness/Contrast.
                          The .ims beside it stays the interoperable master.
  4. <folder>_C{n}_<name>_MIP.png — per-channel maximum-intensity projection.
  5. README.txt         — provenance, dimensions, voxel size, channels, citation.

The .ims is read straight from the Imaris HDF5 pyramid (ResolutionLevel L), so
only the chosen (small) level is touched — never the full-resolution level 0.

A timelapse ('live') keeps every frame in its .ims and its web archive; the TIFF and
the MIPs are ONE frame of it — the first one a visitor can reach (the start of the
dataset's visible time range, else frame 0) unless --timepoint says otherwise — and the
README says which. A TIFF that shows a frame the visible range hides (the operator
narrowed it after the build) is rebuilt on the next run. One frame keeps the TIFF the
size of a fixed stack's; the .ims and the web archive beside it are the complete
acquisition, whatever the visible range.

Idempotent: existing artefacts are skipped unless --force. --refresh-web is what
the preprocessing pipeline passes right after it publishes a dataset: the archive and
the README describe the published bricks and metadata, so they are rebuilt; the .ims
link, the TIFF and the MIPs depend only on the source .ims and are rebuilt only when
that file changed. Each dataset is isolated in try/except so one failure never aborts
the batch.

Usage:
  py tools/build_download_bundles.py                 # all datasets, all artefacts
  py tools/build_download_bundles.py --datasets E8-1 # substring filter
  py tools/build_download_bundles.py --dry-run
  py tools/build_download_bundles.py --no-ims --no-archive   # only TIFF + MIP
  py tools/build_download_bundles.py --tiff-px 1024 --force
  py tools/build_download_bundles.py --dataset 3d/<folder> --ims <file.ims> --refresh-web
  py tools/build_download_bundles.py --dataset live/<folder> --timepoint 12
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import sys
import tempfile
import time
import warnings
import zipfile
from pathlib import Path

import numpy as np

# ── Paths / config ──────────────────────────────────────────────────────────
ROOT = Path(__file__).resolve().parent.parent          # WebPlatform root
DATA_WEB = ROOT / "DATA_WEB"
# Where the original .ims files live (done/ + todo/ are scanned recursively): the
# lab's workstation default, LUMEN_RAW_DATA_DIRS (os.pathsep-separated) when set, and
# --raw-dir in front of either.
RAW_DATA_DIRS = [
    Path(r"C:\Users\Administrator\Desktop\Fixed images for database\RAW_DATA"),
]
if os.environ.get("LUMEN_RAW_DATA_DIRS"):
    RAW_DATA_DIRS = [Path(p) for p in os.environ["LUMEN_RAW_DATA_DIRS"].split(os.pathsep) if p]
DATASET_TYPES = ("3d", "2d", "live")

TARGET_PX = 2048               # desired long XY side of the generated TIFF
# Hard ceiling on the in-flight volume (C·Z·Y·X·itemsize); if the level closest to
# TARGET_PX exceeds this, step down the pyramid so we never blow up disk/RAM.
# This is NOT the classic-TIFF 4 GiB offset limit: that one applies to the
# COMPRESSED file (~45% of the raw volume here), so capping the raw volume at 4
# GiB would cost real resolution — it halved 4 of the lab's 16 datasets when
# tried. An overflowing write is caught and retried one level coarser instead.
MAX_TIFF_BYTES = 6 * 1024**3

# False-colour fallbacks (mirror run_preprocess.THUMB_COLORS) when a channel has
# no display colour in metadata.json.
THUMB_COLORS = [
    (0, 255, 102), (255, 61, 255), (47, 107, 255), (255, 48, 48),
    (255, 255, 0), (255, 0, 255), (0, 255, 255),
]


# ── Imaris attribute decoding (mirrors preprocess/1-ims_metadata.attr_str) ──
def attr_str(group, key, default=""):
    if group is None:
        return default
    v = group.attrs.get(key, default)
    if isinstance(v, (bytes, np.bytes_)):
        return v.decode("utf-8", errors="replace").strip()
    if isinstance(v, np.ndarray):
        try:
            return b"".join(
                bytes(c) if isinstance(c, (bytes, np.bytes_)) else c.tobytes()
                for c in v
            ).decode("utf-8", errors="replace").strip()
        except Exception:
            return "".join(
                c.decode("utf-8", errors="replace") if isinstance(c, (bytes, np.bytes_)) else str(c)
                for c in v
            ).strip()
    return str(v).strip()


# Same table as preprocess/1-ims_metadata.UNIT_TO_UM (kept equal by
# tests/test_preprocess_pipeline.py): this tool also runs on its own and is copied
# alone into the pipeline pack, so it cannot rely on loading that script by path.
UNIT_TO_UM = {"um": 1.0, "µm": 1.0, "μm": 1.0, "micron": 1.0, "microns": 1.0,
              "micrometer": 1.0, "micrometre": 1.0, "nm": 1e-3, "mm": 1e3, "m": 1e6}


def ims_extent_um(info):
    """Physical extent (X, Y, Z) in micrometres from DataSetInfo/Image, or
    (None, reason) when the file does not carry one.

    The extent is the only calibration an .ims holds, written in the unit of
    Image:Unit. A missing or unreadable ExtMin/ExtMax, or a unit outside
    UNIT_TO_UM, is never replaced by a guess (0 and 1 would label a voxel 1/N µm),
    exactly as read_ims_metadata does — the stack is then declared uncalibrated."""
    def _ext(key):
        raw = attr_str(info, key, "")
        try:
            v = float(raw) if raw != "" else None
        except ValueError:
            return None
        return v if v is not None and np.isfinite(v) else None

    unit_raw = attr_str(info, "Unit", "um") or "um"
    to_um = UNIT_TO_UM.get(unit_raw.strip().lower())
    if to_um is None:
        return None, f"unknown extent unit {unit_raw!r}"
    lo = [_ext(f"ExtMin{a}") for a in range(3)]
    hi = [_ext(f"ExtMax{a}") for a in range(3)]
    if None in lo or None in hi:
        return None, "ExtMin/ExtMax incomplete"
    extent = tuple((hi[a] - lo[a]) * to_um for a in range(3))
    # A voxel of size 0 or below has no ImageJ representation (resolution = 1/size).
    if any(e <= 0.0 for e in extent):
        return None, "non-positive extent"
    return extent, None


def hex_to_rgb(value, fallback):
    m = re.match(r"^#?([0-9a-fA-F]{6})$", str(value or "").strip())
    if not m:
        return fallback
    h = m.group(1)
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


# ── Dataset discovery ───────────────────────────────────────────────────────
def _read_meta_json(d):
    """Per-dataset metadata.json — the authoritative source for channels/voxels.
    utf-8-sig tolerates a stray BOM (hand-edited files) without breaking the parse."""
    p = d / "metadata.json"
    if p.exists():
        try:
            return json.loads(p.read_text(encoding="utf-8-sig"))
        except Exception:
            return {}
    return {}


def load_datasets(filter_substr=None, types=DATASET_TYPES, exact_id=None):
    """Return [{id, type, folder, dir, meta}] for the dataset folders under DATA_WEB.
    The catalog is generated per request from these same metadata.json files, so the
    folders are the only index there is. `exact_id` ('<type>/<folder>') selects one
    dataset; `filter_substr` matches folder names loosely."""
    out = []
    for typ in types:
        base = DATA_WEB / typ
        if not base.is_dir():
            continue
        for d in sorted(base.iterdir()):
            if d.is_dir() and not d.name.startswith("."):
                out.append({"id": f"{typ}/{d.name}", "type": typ, "folder": d.name, "dir": d,
                            "meta": _read_meta_json(d)})
    if exact_id:
        out = [o for o in out if o["id"] == exact_id]
    if filter_substr:
        out = [o for o in out if filter_substr.lower() in o["folder"].lower()]
    return out


def find_ims(folder):
    """Locate <folder>.ims in any configured RAW_DATA dir (recursive)."""
    for base in RAW_DATA_DIRS:
        if not base.is_dir():
            continue
        exact = list(base.rglob(f"{folder}.ims"))
        if exact:
            return exact[0]
    return None


# ── Step 1 — archive of the preprocessed dataset (download/ excluded) ───────
def build_archive(ds_dir, folder, out_path, force, dry):
    if out_path.exists() and not force:
        return "skip (exists)"
    # Collect the servable files first; the download/ folder is excluded so the
    # archive never contains the other artefacts (or itself).
    files = [p for p in sorted(ds_dir.rglob("*"))
             if p.is_file() and not _excluded_from_archive(p.relative_to(ds_dir))]
    if not files:
        return "skip (no web data yet)"        # un-preprocessed dataset → no empty zip
    if dry:
        return f"would build ({len(files)} files)"
    # Dot-prefixed: the download listing hides it while it grows.
    tmp = out_path.with_name("." + out_path.name + ".tmp")
    try:
        with zipfile.ZipFile(tmp, "w", compression=zipfile.ZIP_STORED, allowZip64=True) as zf:
            for path in files:
                zf.write(path, arcname=str(Path(folder) / path.relative_to(ds_dir)))
        os.replace(tmp, out_path)
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise
    return f"{len(files)} files, {fmt_size(out_path.stat().st_size)}"


def _excluded_from_archive(rel: Path) -> bool:
    """download/ (the other artefacts, and the archive itself), dotfiles (temporary
    files, a publish marker) and the old entries a publish sets aside."""
    first = rel.parts[0]
    return (first == "download" or any(part.startswith(".") for part in rel.parts)
            or first.endswith(".pre-swap") or first in ("bricks.rollback", "bricks.v2-old"))


# ── Step 2 — original .ims via hard link (copy fallback) ────────────────────
def place_ims(ims_src, out_path, force, dry):
    if out_path.exists() and not force:
        return "skip (exists)"
    if dry:
        return f"would link {fmt_size(ims_src.stat().st_size)}"
    try:
        if out_path.exists() and os.path.samefile(ims_src, out_path):
            return "skip (same file)"
    except OSError:
        pass
    # Built beside the final name and swapped in: the served .ims is never partial,
    # and the previous one survives a failed copy.
    tmp = out_path.with_name("." + out_path.name + ".tmp")
    tmp.unlink(missing_ok=True)
    try:
        try:
            os.link(ims_src, tmp)                       # hard link, 0 extra bytes
            how = "hardlink"
        except OSError:
            shutil.copy2(ims_src, tmp)                  # cross-volume fallback
            how = "copy"
        os.replace(tmp, out_path)
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise
    return f"{how} {fmt_size(out_path.stat().st_size)}"


def _same_file(a: Path, b: Path) -> bool:
    """b is a, or a copy of it that has not changed since (copy2 keeps the mtime)."""
    try:
        if os.path.samefile(a, b):
            return True
        sa, sb = a.stat(), b.stat()
    except OSError:
        return False
    # 2 s: the mtime resolution of FAT/exFAT, where a cross-volume copy may land.
    return sa.st_size == sb.st_size and abs(sa.st_mtime - sb.st_mtime) < 2.0


def source_changed(ims_src: Path, placed_ims: Path, derived) -> bool:
    """Is the source .ims another file than the one download/ was built from?

    The placed copy (a hard link, or a copy) is the record of that file; without one,
    an artefact older than the source was made from an earlier version of it."""
    if placed_ims.exists():
        return not _same_file(ims_src, placed_ims)
    try:
        src_mtime = ims_src.stat().st_mtime
    except OSError:
        return False
    for path in derived:
        try:
            if path.stat().st_mtime < src_mtime:
                return True
        except OSError:
            continue
    return False


# ── Step 3/4 — ImageJ TIFF (+ per-channel MIP) from the .ims pyramid ────────
def list_levels(f, timepoint=0):
    """[(L, Xr, Yr, Zr)] from the Imaris ResolutionLevel groups (real sizes)."""
    dataset = f["DataSet"]
    out = []
    for key in dataset.keys():
        if not key.startswith("ResolutionLevel"):
            continue
        L = int(key.split()[-1])
        tp = dataset[key].get(f"TimePoint {timepoint}")
        if tp is None:
            continue
        ch0 = tp.get("Channel 0")
        if ch0 is None:
            continue
        xr = int(attr_str(ch0, "ImageSizeX", "0") or 0)
        yr = int(attr_str(ch0, "ImageSizeY", "0") or 0)
        zr = int(attr_str(ch0, "ImageSizeZ", "0") or 0)
        if not (xr and yr and zr):
            data = ch0.get("Data")
            if data is None:
                continue
            zr, yr, xr = (zr or data.shape[0], yr or data.shape[1], xr or data.shape[2])
        out.append((L, xr, yr, zr))
    return sorted(out, key=lambda lv: lv[0])


def ims_channel_names(f, n_ch):
    """Channel display names from DataSetInfo/Channel {i}; '' when missing or a
    generic 'Channel N' placeholder, so the caller can fall back cleanly."""
    info = f.get("DataSetInfo", {})
    names = []
    for i in range(n_ch):
        ch = info.get(f"Channel {i}") if hasattr(info, "get") else None
        nm = re.sub(r"\x00.*", "", attr_str(ch, "Name", "")).strip() if ch is not None else ""
        if re.match(r"^ch(annel)?\s*\d+$", nm, re.IGNORECASE):
            nm = ""
        names.append(nm)
    return names


def choose_level(levels, n_ch, target_px, max_bytes, itemsize=2):
    """Level whose long XY side is closest to target_px, stepping smaller if the
    in-flight volume would exceed max_bytes."""
    chosen = min(levels, key=lambda lv: abs(max(lv[1], lv[2]) - target_px))
    while chosen[1] * chosen[2] * chosen[3] * n_ch * itemsize > max_bytes:
        smaller = [lv for lv in levels if lv[0] > chosen[0]]
        if not smaller:
            break
        chosen = min(smaller, key=lambda lv: lv[0])
    return chosen


def ramp_lut(rgb):
    """Black→colour 8-bit ramp. ImageJ applies one per channel in composite mode,
    so the download opens in the same colours the platform shows."""
    lut = np.zeros((3, 256), dtype=np.uint8)
    for k in range(3):
        lut[k] = np.linspace(0, rgb[k], 256, dtype=np.uint8)
    return lut


def range_from_hist(hist, lo_pct=1.0, hi_pct=99.9):
    """Display range from an exact intensity histogram — the same 1st–99.9th
    percentile window _autoscale gives the MIP PNGs, so the stack opens looking
    like them instead of at the detector's full theoretical sweep."""
    total = int(hist.sum())
    if total <= 0:
        return 0.0, 1.0
    cdf = np.cumsum(hist)
    lo = float(np.searchsorted(cdf, total * lo_pct / 100.0))
    hi = float(np.searchsorted(cdf, total * hi_pct / 100.0))
    if hi <= lo:
        nz = np.nonzero(hist)[0]
        lo, hi = 0.0, (float(nz[-1]) if len(nz) else 1.0)
    return lo, max(hi, lo + 1.0)


def tiff_info(folder, level, ch_names, vox, dtype, frame=None):
    """Free-text block surfaced by Fiji's Image ▸ Show Info. `frame` is
    (timepoint index, timepoint count) for one frame of a timelapse."""
    return "\n".join([
        f"Dataset: {folder}",
        f"Source: Imaris .ims ResolutionLevel {level}, native {dtype}"
        + (f", timepoint {frame[0]} of 0..{frame[1] - 1}" if frame else ""),
        (f"Voxel size (um): X={vox[0]:.6g} Y={vox[1]:.6g} Z={vox[2]:.6g}" if vox
         else "Voxel size: uncalibrated (no extent/unit in the .ims)"),
        "Channels: " + ", ".join(f"C{i + 1}={n}" for i, n in enumerate(ch_names)),
        "Voxel values are the raw acquisition intensities; only the stored "
        "display range is scaled (Image > Adjust > Brightness/Contrast).",
        "Lumen3D / IRIBHM Microscopy Platform",
    ])


class TiffTooLarge(RuntimeError):
    """The written stack overflowed the ImageJ flavour's 32-bit offsets."""


def write_imagej_tiff(path, vol, vox, metadata):
    """Write the composite hyperstack, refusing a silently truncated file: the
    ImageJ flavour is classic TIFF (32-bit offsets), and past ~4 GiB tifffile
    warns and keeps only the first IFD, which no reader can open. `vox` None =
    uncalibrated: one pixel per unit, the metadata's unit being 'pixel'."""
    import tifffile
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        tifffile.imwrite(
            str(path), vol, imagej=True, photometric="minisblack",
            compression="zlib",
            resolution=(1.0 / vox[0], 1.0 / vox[1]) if vox else (1.0, 1.0),
            resolutionunit="NONE", metadata=metadata,
        )
    for w in caught:
        if "truncat" in str(w.message).lower():
            path.unlink(missing_ok=True)
            raise TiffTooLarge(str(w.message))


def visible_time_range(meta):
    """(start, end) of metadata.timeRange, 0-based inclusive, or None for the whole
    series. Same reading rule as js/core/time-range.js: anything malformed (not integers,
    negative, start > end, past the last frame) means no window."""
    raw = (meta or {}).get("timeRange")
    t = (meta or {}).get("dimensions", {}).get("t")
    if not isinstance(raw, dict) or not isinstance(t, int) or t < 2:
        return None
    s, e = raw.get("start"), raw.get("end")
    if not all(isinstance(v, int) and not isinstance(v, bool) for v in (s, e)):
        return None
    if s < 0 or e < s or e > t - 1 or (s == 0 and e == t - 1):
        return None
    return (s, e)


def resolve_timepoint(meta, requested):
    """The frame of a timelapse the TIFF and MIPs show. An explicit --timepoint wins;
    otherwise the first frame a visitor can reach (the whole series: frame 0)."""
    if requested is not None:
        return requested
    window = visible_time_range(meta)
    return window[0] if window else 0


def recorded_tiff_frame(tiff_path):
    """The timepoint a TIFF of this tool was built from (its Info block says
    'timepoint N of 0..M'), or None for a file without one or one that cannot be read."""
    try:
        import tifffile
        with tifffile.TiffFile(str(tiff_path)) as tf:
            info = (tf.imagej_metadata or {}).get("Info") or ""
    except Exception:
        return None
    m = re.search(r"timepoint (\d+) of 0\.\.\d+", str(info))
    return int(m.group(1)) if m else None


def frame_outside_window(tiff_path, meta):
    """True when the TIFF on disk shows a frame the visible time range hides, so it is
    rebuilt on the frame a visitor can reach. A frame inside the window is left alone
    (an operator's own --timepoint choice survives)."""
    window = visible_time_range(meta)
    if window is None or not tiff_path.exists():
        return False
    frame = recorded_tiff_frame(tiff_path)
    return frame is not None and not window[0] <= frame <= window[1]


def _timepoint_count(f) -> int:
    res0 = f["DataSet"]["ResolutionLevel 0"]
    return sum(1 for k in res0.keys() if k.startswith("TimePoint")) or 1


def _slab_planes(data, zr) -> int:
    """Planes read per HDF5 call: one chunk layer, so each compressed chunk is
    decompressed once instead of once per plane it spans."""
    chunks = getattr(data, "chunks", None)
    return max(1, min(zr, chunks[0] if chunks else 16))


def build_tiff_and_mips(ims_src, ds_dir, folder, channels_meta, tiff_path,
                        mip_paths_for, want_tiff, want_mip, force, dry, timepoint=0):
    """Returns a status string. Reads ONE pyramid level (≈TARGET_PX) of ONE timepoint,
    streams it into a disk-backed memmap in the system temp dir (low RAM, never litters
    download/), writes a calibrated ImageJ composite hyperstack, and emits per-channel
    MIP PNGs."""
    import h5py

    tiff_done = tiff_path.exists() and not force
    if dry:
        return "would build tiff+mips"

    with h5py.File(str(ims_src), "r", rdcc_nbytes=64 * 1024 * 1024) as f:
        info = f.get("DataSetInfo", {}).get("Image", None)
        n_tp = _timepoint_count(f)
        if not 0 <= timepoint < n_tp:
            return f"timepoint {timepoint} out of range (0..{n_tp - 1})"
        frame = (timepoint, n_tp) if n_tp > 1 else None
        levels = list_levels(f, timepoint)
        if not levels:
            return "no resolution levels"
        tp0 = f["DataSet"]["ResolutionLevel 0"][f"TimePoint {timepoint}"]
        ch_keys = sorted([k for k in tp0.keys() if k.startswith("Channel")],
                         key=lambda s: int(s.split()[-1]))
        n_ch = len(ch_keys)

        # Channel names: prefer the curated catalog name, else the .ims name,
        # else a generic placeholder. Colours come from the catalog when present.
        cat = _pad(channels_meta, n_ch)
        ims_names = ims_channel_names(f, n_ch)
        ch_names = [(cat[i].get("name") or ims_names[i] or f"Channel {i+1}") for i in range(n_ch)]

        # The acquisition's bit depth is preserved. Promoting an 8-bit acquisition
        # to uint16 leaves every value in the bottom 0.4% of the range, which any
        # reader that trusts the declared depth renders as black.
        dtype = np.dtype(tp0[ch_keys[0]]["Data"].dtype)

        need_vol = want_tiff and not tiff_done
        if not need_vol and not want_mip:
            return "tiff skip (exists)" if want_tiff else "nothing to do"

        # Physical extent is level-independent → voxel size = extent / level dims.
        extent_um, uncalibrated = ims_extent_um(info)
        if need_vol and extent_um is None:
            print(f"  [tiff] {uncalibrated}: the TIFF is written uncalibrated (pixel units)",
                  file=sys.stderr)

        # Best level first, then every coarser one. Whether the compressed stack
        # clears the classic-TIFF offset limit is only knowable after writing it,
        # so an overflow steps down instead of leaving the dataset with no TIFF.
        best = choose_level(levels, n_ch, TARGET_PX, MAX_TIFF_BYTES, dtype.itemsize)
        candidates = [lv for lv in levels if lv[0] >= best[0]]

        # Exact per-channel histogram → display range. Only the integer types get
        # one; ImageJ already auto-scales float images when it opens them.
        nbins = (1 << (8 * dtype.itemsize)) if dtype.kind == "u" and dtype.itemsize <= 2 else 0

        status, mips = [], []
        for attempt, (L, Xr, Yr, Zr) in enumerate(candidates):
            vox = (
                extent_um[0] / max(Xr, 1),
                extent_um[1] / max(Yr, 1),
                extent_um[2] / max(Zr, 1),
            ) if extent_um else None
            base = f["DataSet"][f"ResolutionLevel {L}"][f"TimePoint {timepoint}"]
            hists = ([np.zeros(nbins, dtype=np.int64) for _ in range(n_ch)]
                     if need_vol and nbins else None)
            tmp_dir = Path(tempfile.mkdtemp(prefix="lumen_bundle_"))
            arr, mips = None, []
            try:
                if need_vol:
                    # ImageJ hyperstack axis order is TZCYX → (Z, C, Y, X) at T=1.
                    arr = np.memmap(tmp_dir / f"{folder}.vol.dat", dtype=dtype,
                                    mode="w+", shape=(Zr, n_ch, Yr, Xr))
                for ci, ck in enumerate(ch_keys):
                    data = base[ck]["Data"]
                    mip = np.zeros((Yr, Xr), dtype=dtype)
                    step = _slab_planes(data, Zr)
                    for z0 in range(0, Zr, step):        # one chunk layer at a time → low RAM
                        slab = data[z0:min(z0 + step, Zr), :Yr, :Xr]
                        for k, plane in enumerate(slab):
                            if arr is not None:
                                arr[z0 + k, ci] = plane
                            np.maximum(mip, plane, out=mip)  # MIP accrues in the same pass
                            if hists is not None:
                                hists[ci] += np.bincount(plane.ravel(), minlength=nbins)
                        del slab
                    mips.append(mip)

                if not need_vol:
                    break                               # MIP-only: nothing to write
                arr.flush()

                ranges, luts = [], []
                for ci in range(n_ch):
                    luts.append(ramp_lut(hex_to_rgb(cat[ci].get("color"),
                                                    THUMB_COLORS[ci % len(THUMB_COLORS)])))
                    if hists is not None:
                        ranges.extend(range_from_hist(hists[ci]))
                meta = {
                    "axes": "ZCYX",
                    "spacing": vox[2] if vox else 1.0,
                    "unit": "um" if vox else "pixel",
                    "mode": "composite", "LUTs": luts,
                    "Labels": [ch_names[c] for _ in range(Zr) for c in range(n_ch)],
                    "Info": tiff_info(folder, L, ch_names, vox, dtype, frame),
                }
                if ranges:
                    meta["Ranges"] = tuple(ranges)
                # Dot-prefixed: the download listing hides it while it grows.
                tmp_tif = tiff_path.with_name("." + tiff_path.name + ".tmp")
                try:
                    write_imagej_tiff(tmp_tif, np.asarray(arr), vox, meta)
                except TiffTooLarge as exc:
                    if attempt + 1 >= len(candidates):
                        raise RuntimeError(
                            f"no pyramid level fits an ImageJ TIFF ({exc})") from exc
                    print(f"  [tiff] L{L} {Xr}x{Yr}x{Zr} overflows the ImageJ TIFF "
                          f"offset limit — retrying one level coarser")
                    continue
                except BaseException:
                    tmp_tif.unlink(missing_ok=True)
                    raise
                os.replace(tmp_tif, tiff_path)
                status.append(f"tiff L{L} {Xr}x{Yr}x{Zr} {dtype} "
                              + (f"t{timepoint} " if frame else "")
                              + f"{fmt_size(tiff_path.stat().st_size)}")
                break
            finally:
                # Windows refuses to unlink a file that is still mapped, and a
                # raised exception keeps the np.asarray() view alive in its
                # traceback — so drop the mapping explicitly or the multi-GiB
                # scratch file survives the run.
                if arr is not None:
                    try:
                        arr._mmap.close()
                    except Exception:
                        pass
                del arr
                shutil.rmtree(tmp_dir, ignore_errors=True)

        if want_tiff and not need_vol:
            status.append("tiff skip (exists)")

        if want_mip:
            from PIL import Image
            made = 0
            for ci, mip in enumerate(mips):
                out = mip_paths_for(ci, ch_names[ci])
                if out.exists() and not force:
                    continue
                rgb = hex_to_rgb(cat[ci].get("color"), THUMB_COLORS[ci % len(THUMB_COLORS)])
                norm = _autoscale(mip)                  # 0..1 float
                img = np.zeros((mip.shape[0], mip.shape[1], 3), dtype=np.uint8)
                for k in range(3):
                    img[:, :, k] = np.clip(norm * rgb[k], 0, 255).astype(np.uint8)
                _atomic_write(out, lambda t: Image.fromarray(img, "RGB").save(str(t), format="PNG"))
                made += 1
            status.append(f"{made} MIP png")
        return "; ".join(status) or "nothing to do"


def _atomic_write(out, writer):
    """writer(tmp) fills a dot-prefixed temp beside `out`, which then replaces it, so a
    failed write never leaves a truncated published file."""
    tmp = out.with_name("." + out.name + ".tmp")
    try:
        writer(tmp)
        os.replace(tmp, out)
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise


def _pad(channels_meta, n):
    cm = list(channels_meta or [])
    while len(cm) < n:
        cm.append({})
    return cm


def _autoscale(plane):
    """Robust 0..1 normalisation (1st–99.9th percentile) for a MIP of any depth."""
    p = plane.astype(np.float32)
    lo = float(np.percentile(p, 1.0))
    hi = float(np.percentile(p, 99.9))
    if hi <= lo:
        hi = float(p.max()) or 1.0
        lo = 0.0
    return np.clip((p - lo) / (hi - lo), 0.0, 1.0)


# ── Step 5 — README ─────────────────────────────────────────────────────────
def write_readme(out_path, ds, ims_src, force, dry, timepoint=0):
    if out_path.exists() and not force:
        return "skip (exists)"
    if dry:
        return "would write"
    lines = _readme_photo(ds) if ds["type"] == "2d" else _readme_volume(ds, ims_src, timepoint)
    lines += [
        "",
        "Citation: cite the IRIBHM Microscopy Platform (Lumen3D, IRIBHM @ ULB) and "
        "the original experiment/publication when available.",
        f"Generated: {time.strftime('%Y-%m-%d %H:%M:%S')}",
    ]
    _atomic_write(out_path, lambda t: t.write_text("\n".join(lines), encoding="utf-8"))
    return "ok"


def _readme_photo(ds):
    """A '2d' dataset is one calibrated photograph: no voxels, no channels, and no
    .ims to re-read — the original TIFF beside it comes from the importer."""
    meta = ds["meta"]
    dims = meta.get("dimensions", {})
    px = (meta.get("pixelSizeUm") or {}).get("x")
    acq = meta.get("acquisition", {})
    return [
        f"Dataset : {ds['folder']}",
        f"Type    : {ds['type']} (calibrated photograph)",
        f"Stage   : {meta.get('stage', '?')}    Line: {meta.get('line') or '?'}"
        f"    Staining: {meta.get('staining') or '?'}",
        "",
        f"Image      : {dims.get('x','?')} x {dims.get('y','?')} px, RGB 8-bit",
        "Pixel size : " + (f"{px:.4f} um/px" if isinstance(px, (int, float)) else "unknown"),
        f"Microscope : {acq.get('microscope') or '-'}    camera {acq.get('camera') or '-'}",
        f"Source     : {acq.get('sourceFile') or '-'}",
        "",
        "Files in this folder:",
        f"  {ds['folder']}_web.zip   archive of the web dataset "
        "(image.webp + preview.webp + thumbnail + metadata)",
        "  <original>.tif           untouched ImageJ/Leica export, present when the "
        "import ran with --with-downloads",
    ]


def _readme_volume(ds, ims_src, timepoint=0):
    meta = ds["meta"]
    dims = meta.get("dimensions", {})
    vox = meta.get("voxel_size", {})
    chans = meta.get("channels", [])
    lines = [
        f"Dataset : {ds['folder']}",
        f"Type    : {ds['type']}",
        f"Stage   : {meta.get('stage', '?')}    Embryo: {meta.get('embryo', '?')}",
        "",
        "Dimensions (voxels) : "
        f"X={dims.get('x','?')}  Y={dims.get('y','?')}  Z={dims.get('z','?')}  "
        f"C={dims.get('c','?')}  T={dims.get('t','?')}",
        "Voxel size (µm)     : "
        f"X={vox.get('x','?')}  Y={vox.get('y','?')}  Z={vox.get('z','?')}",
        "",
        "Channels:",
    ]
    for i, c in enumerate(chans):
        lines.append(f"  C{i+1}: {c.get('name','?')}  color={c.get('color','?')}  "
                     f"gamma={c.get('gamma','?')}")
    n_tp = dims.get("t") if isinstance(dims.get("t"), int) else 1
    one_frame = f" — timepoint {timepoint} of 0..{n_tp - 1} only" if n_tp > 1 else ""
    window = visible_time_range(meta)
    lines += [
        "",
        "Files in this folder:",
        f"  {ds['folder']}_web.zip   archive of the web/preprocessed dataset "
        "(bricks + metadata + thumbnail" + (", every timepoint)" if n_tp > 1 else ")"),
        f"  {ds['folder']}.ims       original Imaris acquisition"
        + (f"  ({fmt_size(ims_src.stat().st_size)})" if ims_src and ims_src.exists() else " (not available)"),
        f"  {ds['folder']}.tif       multi-channel ImageJ/Fiji composite hyperstack "
        f"(native bit depth, µm-calibrated, ~{TARGET_PX}px), from the .ims pyramid{one_frame}",
        f"  {ds['folder']}_C*_*_MIP.png   per-channel maximum-intensity projection{one_frame}",
    ]
    if n_tp > 1:
        lines.append(f"  The .ims holds all {n_tp} timepoints.")
    if window:
        lines.append(f"  The site shows timepoints {window[0]}..{window[1]} only; the "
                     "archive and the .ims still hold the whole acquisition.")
    return lines


# ── helpers ─────────────────────────────────────────────────────────────────
def fmt_size(n):
    n = float(n)
    for unit in ("B", "KB", "MB", "GB", "TB"):
        if n < 1024 or unit == "TB":
            return f"{n:.1f} {unit}" if unit != "B" else f"{int(n)} B"
        n /= 1024


# ── main ────────────────────────────────────────────────────────────────────
def process(ds, args):
    folder = ds["folder"]
    dl = ds["dir"] / "download"
    print(f"\n=== {ds['id']} ===")
    if not args.dry_run:
        dl.mkdir(parents=True, exist_ok=True)
        # Temporaries of an interrupted run (older versions left them undotted, so listed).
        for stale in (f"{folder}_web.zip.tmp", f"{folder}.tif.tmp",
                      f".{folder}_web.zip.tmp", f".{folder}.tif.tmp", f".{folder}.ims.tmp"):
            try:
                (dl / stale).unlink(missing_ok=True)
            except OSError:
                pass
    refresh = bool(getattr(args, "refresh_web", False))

    # 1. archive FIRST (download/ is excluded regardless of order)
    if not args.no_archive:
        try:
            print(f"  [archive] {build_archive(ds['dir'], folder, dl / f'{folder}_web.zip', args.force or refresh, args.dry_run)}")
        except Exception as exc:
            print(f"  [archive] FAILED: {exc}")

    # A photograph has no .ims to re-read: steps 2-4 are meaningless, and its
    # original TIFF + README are placed by preprocess/2d_importer.py.
    # The README is never forced here, so the importer's richer one always wins.
    if ds["type"] == "2d":
        try:
            print(f"  [readme] {write_readme(dl / 'README.txt', ds, None, False, args.dry_run)}")
        except Exception as exc:
            print(f"  [readme] FAILED: {exc}")
        return

    ims_src = Path(args.ims) if getattr(args, "ims", None) else find_ims(folder)
    if ims_src is None and not (args.no_ims and args.no_tiff):
        print(f"  [.ims] not found in RAW_DATA for '{folder}' — skipping ims/tiff/mip")

    tiff_out = dl / f"{folder}.tif"
    # Decided before step 2 re-links the .ims, which is what records the source.
    from_new_source = refresh and ims_src is not None and source_changed(
        ims_src, dl / f"{folder}.ims",
        [tiff_out] + sorted(q for q in (dl.iterdir() if dl.is_dir() else ())
                            if q.name.startswith(f"{folder}_C") and q.name.endswith("_MIP.png")))
    if from_new_source:
        print("  [.ims] the source differs from the one download/ was built from — "
              "rebuilding the .ims, TIFF and MIPs")

    # The frame of a timelapse the TIFF and MIPs show: the first one the site offers
    # unless --timepoint says otherwise. A TIFF built before the operator narrowed the
    # visible range may show a frame no visitor can reach: rebuild it (and its MIPs).
    timepoint = resolve_timepoint(ds["meta"], getattr(args, "timepoint", None))
    stale_frame = (getattr(args, "timepoint", None) is None and not args.no_tiff
                   and frame_outside_window(tiff_out, ds["meta"]))
    if stale_frame:
        print(f"  [tiff] it shows a timepoint outside the visible time range — "
              f"rebuilding the TIFF and MIPs on timepoint {timepoint}")
    rebuild = args.force or from_new_source or stale_frame

    # 2. original .ims (hard link)
    if not args.no_ims and ims_src is not None:
        try:
            print(f"  [.ims] {place_ims(ims_src, dl / f'{folder}.ims', args.force or from_new_source, args.dry_run)}")
        except Exception as exc:
            print(f"  [.ims] FAILED: {exc}")

    # 3/4. ImageJ composite TIFF + per-channel MIP
    if (not args.no_tiff or not args.no_mip) and ims_src is not None:
        channels_meta = ds["meta"].get("channels", [])
        def mip_path(ci, name):
            safe = re.sub(r"[^A-Za-z0-9._-]+", "_", str(name)).strip("_") or f"C{ci+1}"
            return dl / f"{folder}_C{ci+1}_{safe}_MIP.png"
        try:
            print(f"  [tiff/mip] {build_tiff_and_mips(ims_src, ds['dir'], folder, channels_meta, tiff_out, mip_path, not args.no_tiff, not args.no_mip, rebuild, args.dry_run, timepoint)}")
        except Exception as exc:
            print(f"  [tiff/mip] FAILED: {exc}")
        # Drop the superseded OME-TIFF only once its replacement is on disk —
        # left in place it stays the file operators download, and it opens black.
        legacy = dl / f"{folder}.ome.tif"
        if legacy.exists() and tiff_out.exists() and not args.dry_run:
            legacy.unlink()
            print(f"  [tiff] removed superseded {legacy.name}")

    # 5. README — names the frame the TIFF on disk holds (a kept one may differ).
    readme_frame = timepoint
    if not args.dry_run and tiff_out.exists():
        recorded = recorded_tiff_frame(tiff_out)
        if recorded is not None:
            readme_frame = recorded
    try:
        print(f"  [readme] {write_readme(dl / 'README.txt', ds, ims_src, args.force or refresh or stale_frame, args.dry_run, readme_frame)}")
    except Exception as exc:
        print(f"  [readme] FAILED: {exc}")


def main():
    global TARGET_PX, DATA_WEB, RAW_DATA_DIRS
    ap = argparse.ArgumentParser(description="Populate each dataset's download/ folder.")
    ap.add_argument("--datasets", help="case-insensitive substring filter on folder name")
    ap.add_argument("--dataset", help="exactly one dataset, as '<type>/<folder>'")
    ap.add_argument("--ims", help="the dataset's source .ims (default: searched in the raw dirs)")
    ap.add_argument("--timepoint", type=int, default=None,
                    help="frame of a timelapse the TIFF and MIPs show (default: the first "
                         "frame of the visible time range, else 0)")
    ap.add_argument("--types", default=",".join(DATASET_TYPES),
                    help="comma list: 3d,2d,live (a 2d dataset gets the "
                         "web archive only — its original TIFF and README come from the importer)")
    ap.add_argument("--data-web", help="override the DATA_WEB directory (default: <repo>/DATA_WEB)")
    ap.add_argument("--raw-dir", help="directory to search first for the source .ims (prepended to RAW_DATA_DIRS)")
    ap.add_argument("--tiff-px", type=int, default=TARGET_PX, help="target long XY side of the TIFF")
    ap.add_argument("--no-archive", action="store_true")
    ap.add_argument("--no-ims", action="store_true")
    ap.add_argument("--no-tiff", action="store_true")
    ap.add_argument("--no-mip", action="store_true")
    ap.add_argument("--force", action="store_true", help="rebuild artefacts that already exist")
    ap.add_argument("--refresh-web", action="store_true",
                    help="after a (re)publication: rebuild the web archive and the README of a "
                         "volume, and the .ims link, TIFF and MIPs only when the source .ims "
                         "is another file than the one download/ was built from")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    TARGET_PX = args.tiff_px
    if args.data_web:
        DATA_WEB = Path(args.data_web)
    if args.raw_dir:
        RAW_DATA_DIRS = [Path(args.raw_dir)] + RAW_DATA_DIRS
    types = tuple(t.strip() for t in args.types.split(",") if t.strip())

    datasets = load_datasets(args.datasets, types, exact_id=args.dataset)
    if not datasets:
        print("No datasets matched.")
        return 1
    print(f"{len(datasets)} dataset(s) to process "
          f"(archive={not args.no_archive} ims={not args.no_ims} "
          f"tiff={not args.no_tiff} mip={not args.no_mip} target={TARGET_PX}px "
          f"dry_run={args.dry_run})")
    t0 = time.time()
    for ds in datasets:
        try:
            process(ds, args)
        except Exception as exc:
            print(f"  [dataset] FAILED: {exc}")
    print(f"\nDone in {time.time() - t0:.0f}s.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
