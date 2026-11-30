"""Dataset trash (admin Datasets tab "Delete" button).

Deleting a published dataset MOVES its folder to ``uploads/trash/<trashId>/data``
(a rename on the same volume: instant whatever the size) and writes
``uploads/trash/<trashId>/entry.json`` beside it. The trash is under ``uploads/``,
which is never web-served and never touched by an update.

* ``trashId`` is ``<type>__<folder>__<UTC stamp>-<random>``: it is unique per
  deletion, so the same dataset name can be deleted any number of times (delete,
  re-upload, delete again ...) and every copy stays in the trash side by side.
* An entry is kept ``RETENTION_DAYS`` days and then reclaimed (``purge_expired``,
  run on every list).
* Restoring puts the folder back under its original id. If a dataset of that name
  exists meanwhile (it was re-uploaded) the call answers 409 ``exists`` with a free
  ``suggested`` folder; the caller restores under that name or purges instead.

Twin of api/_trash_lib.php (same layout, same entry.json, same rules): a host can
move between the two backends without losing its trash.
"""

from __future__ import annotations

import errno
import json
import math
import os
import re
import secrets
import shutil
import stat
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path

RETENTION_DAYS = 60
TRASH_DIRNAME = "trash"
ENTRY_FILE = "entry.json"
DATA_DIRNAME = "data"
ALLOWED_TYPE_DIRS = ("3d", "2d", "live")

_SAFE_FOLDER_RE = re.compile(r"[A-Za-z0-9_][A-Za-z0-9._-]*\Z")
_TRASH_ID_RE = re.compile(r"[A-Za-z0-9_][A-Za-z0-9._-]{0,254}\Z")
# An entry whose data/ never arrived (killed between the two steps) is reclaimed
# once it is clearly not a delete in flight.
_ORPHAN_GRACE_S = 3600
# A '.purge-*' folder is out of sight and condemned; only a short grace so that an erase
# still running in another request is not raced.
_PURGE_GRACE_S = 120
# A copy into a '.part-*' folder (or the entry folder holding one) is in flight while
# anything in it, two levels deep, was written less than this long ago.
_COPY_GRACE_S = 86400

_MOVING: set[str] = set()
_MOVING_LOCK = threading.Lock()


def _moving(path) -> bool:
    with _MOVING_LOCK:
        return str(path) in _MOVING


def _newest_mtime(path: Path) -> float:
    """Newest mtime among a folder, its direct children and its grandchildren."""
    newest = 0.0
    try:
        newest = os.stat(path).st_mtime
        for c in os.scandir(path):
            try:
                newest = max(newest, c.stat(follow_symlinks=False).st_mtime)
                if c.is_dir(follow_symlinks=False):
                    for g in os.scandir(c.path):
                        try:
                            newest = max(newest, g.stat(follow_symlinks=False).st_mtime)
                        except OSError:
                            pass
            except OSError:
                pass
    except OSError:
        pass
    return newest


def _copy_in_flight(path: Path, now_ts: float) -> bool:
    return _moving(path) or now_ts - _newest_mtime(path) < _COPY_GRACE_S


def _holds_part(edir: Path) -> bool:
    try:
        return any(n.startswith(".part-") for n in os.listdir(edir))
    except OSError:
        return False


def trash_root(uploads: Path) -> Path:
    return Path(uploads) / TRASH_DIRNAME


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def _parse_iso(value) -> datetime | None:
    if not isinstance(value, str):
        return None
    try:
        return datetime.strptime(value, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def _rmtree(path: Path) -> None:
    def _onerror(func, p, _exc):
        # A read-only file (Windows) blocks its own unlink: clear the bit and retry.
        try:
            os.chmod(p, stat.S_IWRITE)
            func(p)
        except OSError:
            pass
    shutil.rmtree(path, onerror=_onerror)


class _NoSpace(Exception):
    """A file copy hit a full disk (shutil.copytree would flatten it to a string)."""


def _copy_file(src, dst, *, follow_symlinks=True):
    try:
        return shutil.copy2(src, dst, follow_symlinks=follow_symlinks)
    except OSError as exc:
        if exc.errno in (errno.ENOSPC, getattr(errno, "EDQUOT", errno.ENOSPC)) or getattr(exc, "winerror", None) == 112:
            raise _NoSpace() from exc
        raise


def _discard(path: Path) -> bool:
    """Take a folder out of sight with a same-volume rename, then erase it.

    Once the rename is done nothing can list a half-erased copy again; False means the
    folder is untouched under its own name."""
    tomb = path.parent / f".purge-{path.name[:100]}-{secrets.token_hex(4)}"
    try:
        os.rename(path, tomb)
    except OSError:
        return False
    _rmtree(tomb)
    return True


def _move_tree(src: Path, dst: Path, hide_src: bool = False) -> None:
    """Move a folder so that at no point are both copies incomplete.

    Same volume: a rename. Another volume: copy to a hidden sibling of ``dst``, rename it
    into place, then take ``src`` out of its public name with a same-volume rename (or
    just drop it when ``hide_src`` is false). A failure before ``dst`` is complete raises
    with ``src`` untouched; once ``dst`` is complete a failure to clear ``src`` never
    removes it, and ``src`` is left only under a hidden name.
    """
    try:
        os.rename(src, dst)
        return
    except OSError as exc:
        if exc.errno != errno.EXDEV:
            raise
    tmp = dst.parent / f".part-{dst.name[:60]}-{secrets.token_hex(4)}"
    held = (str(tmp), str(dst.parent))
    with _MOVING_LOCK:
        _MOVING.update(held)
    try:
        shutil.copytree(src, tmp, symlinks=True, copy_function=_copy_file)
        os.rename(tmp, dst)
    except _NoSpace:
        _rmtree(tmp)
        raise OSError(errno.ENOSPC, "No space left on device")
    except BaseException:
        _rmtree(tmp)
        raise
    finally:
        with _MOVING_LOCK:
            _MOVING.difference_update(held)
    if not hide_src:
        _rmtree(src)
        return
    tomb = src.parent / f".{src.name[:60]}.deleting-{secrets.token_hex(4)}"
    try:
        os.rename(src, tomb)
    except OSError:
        # src is still whole under its public name: the copy is the one to drop.
        _rmtree(dst)
        raise
    _rmtree(tomb)


def _is_copy_leftover(name: str) -> bool:
    """Half copies of either backend: '.part-*' (Python) and the PHP twin's
    '.<name>.restoring-*' / '.trashing-*' folders."""
    return (name.startswith(".part-") or name.startswith(".trashing-")
            or (name.startswith(".") and ".restoring-" in name))


def _sweep_leftovers(base: Path, now: datetime | None = None) -> None:
    """Remove hidden tombstones / half copies a crash left in a type folder."""
    now = now or _now()
    try:
        names = [n for n in os.listdir(base)
                 if n.startswith(".") and (_is_copy_leftover(n) or ".deleting-" in n or n.startswith(".purge-"))]
    except OSError:
        return
    for name in names:
        p = Path(base) / name
        try:
            if not p.is_dir():
                continue
            if _is_copy_leftover(name):
                if _copy_in_flight(p, now.timestamp()):
                    continue
                _rmtree(p)
                continue
            grace = _PURGE_GRACE_S if name.startswith(".purge-") else _ORPHAN_GRACE_S
            if now.timestamp() - p.stat().st_mtime > grace:
                _rmtree(p)
        except OSError:
            pass


def _tree_bytes(path: Path) -> int | None:
    total = 0
    try:
        for root, _dirs, files in os.walk(path):
            for name in files:
                try:
                    total += os.stat(os.path.join(root, name)).st_size
                except OSError:
                    pass
    except OSError:
        return None
    return total


def _write_json_atomic(path: Path, doc: dict) -> None:
    tmp = path.with_name(path.name + f".{secrets.token_hex(4)}.tmp")
    tmp.write_text(json.dumps(doc, indent=2, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, path)


def _split_id(dataset_id) -> tuple[str, str] | None:
    if not isinstance(dataset_id, str):
        return None
    parts = dataset_id.split("/", 1)
    if len(parts) != 2:
        return None
    type_dir, folder = parts[0].strip(), parts[1].strip()
    if type_dir not in ALLOWED_TYPE_DIRS:
        return None
    if folder in (".", "..") or not _SAFE_FOLDER_RE.fullmatch(folder):
        return None
    return type_dir, folder


def _entry_dir(uploads: Path, trash_id) -> Path | None:
    if not isinstance(trash_id, str) or not _TRASH_ID_RE.match(trash_id):
        return None
    return trash_root(uploads) / trash_id


def _read_entry(entry_dir: Path) -> dict | None:
    try:
        doc = json.loads((entry_dir / ENTRY_FILE).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    return doc if isinstance(doc, dict) else None


def _rebuild_entry(edir: Path) -> dict | None:
    try:
        text = (edir / ENTRY_FILE).read_text(encoding="utf-8")
    except FileNotFoundError:
        text = None
    except OSError:
        return None
    except ValueError:
        text = None
    if text is not None:
        try:
            if isinstance(json.loads(text), dict):
                return None
        except ValueError:
            pass
    head, sep, tail = edir.name.rpartition("__")
    type_dir, sep2, folder = head.partition("__")
    if (not sep or not sep2 or type_dir not in ALLOWED_TYPE_DIRS
            or folder in (".", "..") or not _SAFE_FOLDER_RE.fullmatch(folder)):
        return None
    try:
        deleted = datetime.strptime(tail.split("-", 1)[0], "%Y%m%dT%H%M%SZ").replace(tzinfo=timezone.utc)
    except ValueError:
        try:
            deleted = datetime.fromtimestamp(edir.stat().st_mtime, timezone.utc)
        except OSError:
            return None
    try:
        meta = json.loads((edir / DATA_DIRNAME / "metadata.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        meta = {}
    if isinstance(meta, dict) and isinstance(meta.get("id"), str):
        parts = _split_id(meta["id"])
        if parts and parts[0] == type_dir and parts[1].startswith(folder):
            folder = parts[1]
    entry = {
        "trashId": edir.name,
        "id": f"{type_dir}/{folder}",
        "type": type_dir,
        "folder": folder,
        "name": meta.get("name") if isinstance(meta, dict) and isinstance(meta.get("name"), str) and meta.get("name") else folder,
        "stage": meta.get("stage") if isinstance(meta, dict) and isinstance(meta.get("stage"), str) else None,
        "embryo": meta.get("embryo") if isinstance(meta, dict) and isinstance(meta.get("embryo"), str) else None,
        "deletedAt": _iso(deleted),
        "expiresAt": _iso(deleted + timedelta(days=RETENTION_DAYS)),
        "bytes": _tree_bytes(edir / DATA_DIRNAME),
    }
    try:
        _write_json_atomic(edir / ENTRY_FILE, entry)
    except OSError:
        return None
    return entry


def _public(entry: dict, now: datetime) -> dict:
    expires = _parse_iso(entry.get("expiresAt"))
    left = None
    if expires is not None:
        left = max(0, math.ceil((expires - now).total_seconds() / 86400))
    return {
        "trashId": entry.get("trashId"),
        "id": entry.get("id"),
        "type": entry.get("type"),
        "folder": entry.get("folder"),
        "name": entry.get("name"),
        "stage": entry.get("stage"),
        "embryo": entry.get("embryo"),
        "deletedAt": entry.get("deletedAt"),
        "expiresAt": entry.get("expiresAt"),
        "daysLeft": left,
        "bytes": entry.get("bytes"),
    }


def move_to_trash(data_web: Path, uploads: Path, dataset_id) -> tuple[int, dict]:
    split = _split_id(dataset_id)
    if split is None:
        return 400, {"error": "Invalid dataset ID"}
    type_dir, folder = split
    src = Path(data_web) / type_dir / folder
    if not src.is_dir() or src.is_symlink():
        return 404, {"error": "Dataset not found"}

    meta = {}
    try:
        loaded = json.loads((src / "metadata.json").read_text(encoding="utf-8"))
        if isinstance(loaded, dict):
            meta = loaded
    except (OSError, ValueError):
        pass

    now = _now()
    trash_id = f"{type_dir}__{folder[:150]}__{now.strftime('%Y%m%dT%H%M%SZ')}-{secrets.token_hex(3)}"
    edir = trash_root(uploads) / trash_id
    try:
        edir.mkdir(parents=True, exist_ok=False)
    except OSError as exc:
        return 500, {"error": "trash_unavailable", "detail": str(exc)}

    entry = {
        "trashId": trash_id,
        "id": f"{type_dir}/{folder}",
        "type": type_dir,
        "folder": folder,
        "name": meta.get("name") if isinstance(meta.get("name"), str) and meta.get("name") else folder,
        "stage": meta.get("stage") if isinstance(meta.get("stage"), str) else None,
        "embryo": meta.get("embryo") if isinstance(meta.get("embryo"), str) else None,
        "deletedAt": _iso(now),
        "expiresAt": _iso(now + timedelta(days=RETENTION_DAYS)),
        "bytes": None,
    }
    try:
        _write_json_atomic(edir / ENTRY_FILE, entry)
        dst = edir / DATA_DIRNAME
        _move_tree(src, dst, hide_src=True)
    except OSError as exc:
        _discard(edir) or _rmtree(edir)
        if exc.errno == errno.ENOSPC:
            return 507, {"error": "insufficient_disk"}
        # A folder another process holds open (a migration, an antivirus scan) cannot
        # be renamed on Windows: say so instead of leaving a half move.
        return 409, {"error": "busy", "detail": str(exc)}

    _sweep_leftovers(src.parent, now)
    entry["bytes"] = _tree_bytes(edir / DATA_DIRNAME)
    try:
        _write_json_atomic(edir / ENTRY_FILE, entry)
    except OSError:
        pass
    return 200, {"ok": True, "trashId": trash_id, "expiresAt": entry["expiresAt"]}


def purge_expired(uploads: Path, now: datetime | None = None, data_web: Path | None = None) -> list[str]:
    """Reclaim every entry past its expiry and every orphaned half entry."""
    now = now or _now()
    removed: list[str] = []
    if data_web is not None:
        for type_dir in ALLOWED_TYPE_DIRS:
            _sweep_leftovers(Path(data_web) / type_dir, now)
    root = trash_root(uploads)
    if not root.is_dir():
        return removed
    _sweep_leftovers(root, now)
    for edir in sorted(root.iterdir()):
        if not edir.is_dir() or not _TRASH_ID_RE.match(edir.name):
            continue
        entry = _read_entry(edir)
        has_data = (edir / DATA_DIRNAME).is_dir()
        if has_data and entry is None:
            # An entry still holding its data is never an orphan: rebuild what is
            # missing, or leave it alone when the file cannot be read right now.
            entry = _rebuild_entry(edir)
            if entry is None:
                continue
        if entry is None or not has_data:
            try:
                age = now.timestamp() - edir.stat().st_mtime
            except OSError:
                continue
            if _moving(edir) or (_holds_part(edir) and _copy_in_flight(edir, now.timestamp())):
                continue
            if age > _ORPHAN_GRACE_S:
                _discard(edir) or _rmtree(edir)
                removed.append(edir.name)
            continue
        expires = _parse_iso(entry.get("expiresAt"))
        if expires is not None and expires <= now:
            if _discard(edir):
                removed.append(edir.name)
    return removed


def list_entries(uploads: Path, now: datetime | None = None, data_web: Path | None = None) -> dict:
    now = now or _now()
    try:
        purge_expired(uploads, now, data_web)
    except OSError:
        pass
    rows = []
    root = trash_root(uploads)
    if root.is_dir():
        for edir in root.iterdir():
            if not edir.is_dir() or not (edir / DATA_DIRNAME).is_dir():
                continue
            entry = _read_entry(edir)
            if entry is None or entry.get("trashId") != edir.name:
                continue
            rows.append(_public(entry, now))
    rows.sort(key=lambda r: r.get("deletedAt") or "", reverse=True)
    return {"entries": rows, "retentionDays": RETENTION_DAYS}


def _free_folder(data_web: Path, type_dir: str, folder: str) -> str:
    base = Path(data_web) / type_dir
    candidate = f"{folder}-restored"
    n = 2
    while (base / candidate).exists():
        candidate = f"{folder}-restored-{n}"
        n += 1
    return candidate


def restore(data_web: Path, uploads: Path, trash_id, folder=None) -> tuple[int, dict]:
    edir = _entry_dir(uploads, trash_id)
    entry = _read_entry(edir) if edir is not None and edir.is_dir() else None
    if entry is None or not (edir / DATA_DIRNAME).is_dir():
        return 404, {"error": "Not in trash"}
    type_dir = entry.get("type")
    original = entry.get("folder")
    if (type_dir not in ALLOWED_TYPE_DIRS or not isinstance(original, str)
            or original in (".", "..") or not _SAFE_FOLDER_RE.fullmatch(original)):
        return 500, {"error": "corrupt_entry"}
    target_folder = original
    if folder is not None and folder != "":
        if not isinstance(folder, str) or folder in (".", "..") or not _SAFE_FOLDER_RE.fullmatch(folder):
            return 400, {"error": "Invalid folder name"}
        target_folder = folder
    base = Path(data_web) / type_dir
    target = base / target_folder
    if target.exists():
        return 409, {"error": "exists", "folder": target_folder,
                     "suggested": _free_folder(data_web, type_dir, target_folder)}
    try:
        base.mkdir(parents=True, exist_ok=True)
        _move_tree(edir / DATA_DIRNAME, target, hide_src=True)
    except FileExistsError:
        return 409, {"error": "exists", "folder": target_folder,
                     "suggested": _free_folder(data_web, type_dir, target_folder)}
    except OSError as exc:
        if exc.errno == errno.ENOSPC:
            return 507, {"error": "insufficient_disk"}
        return 409, {"error": "busy", "detail": str(exc)}
    _sweep_leftovers(base)

    new_id = f"{type_dir}/{target_folder}"
    # metadata.json names its own id; a renamed restore must agree with the folder.
    meta_path = target / "metadata.json"
    try:
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        if isinstance(meta, dict) and (meta.get("id") != new_id or meta.get("type") != type_dir):
            meta["id"] = new_id
            meta["type"] = type_dir
            _write_json_atomic(meta_path, meta)
    except (OSError, ValueError):
        pass
    _discard(edir) or _rmtree(edir)
    return 200, {"ok": True, "id": new_id}


def purge(uploads: Path, trash_id) -> tuple[int, dict]:
    edir = _entry_dir(uploads, trash_id)
    if edir is None or not edir.is_dir():
        return 404, {"error": "Not in trash"}
    if not _discard(edir):
        return 500, {"error": "purge_incomplete"}
    return 200, {"ok": True}


def empty(uploads: Path) -> tuple[int, dict]:
    root = trash_root(uploads)
    count = 0
    if root.is_dir():
        for edir in list(root.iterdir()):
            if edir.is_dir() and _TRASH_ID_RE.match(edir.name):
                if _discard(edir):
                    count += 1
    return 200, {"ok": True, "removed": count}
