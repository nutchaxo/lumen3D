"""Tracking importer robustness: declared-only registration, stale .gz, concurrent metadata
edit, truncated v3 index, non-finite workbook cells.

Run: python tests/test_audit_f61_tracking.py
"""
import gzip
import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PRE = ROOT / "preprocess"
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(PRE))

try:
    import numpy  # noqa: F401
    import bricks_v3_writer as v3
    import tracking_sources as TS
except Exception as exc:  # pragma: no cover
    print(f"SKIP: preprocess modules unavailable ({exc})")
    sys.exit(0)


def _load(name, filename):
    spec = importlib.util.spec_from_file_location(name, str(PRE / filename))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


IMP = _load("lumen_f61_importer", "5-tracking_importer.py")
EXTENT = {"min": [0.0, 0.0, 0.0], "max": [200.0, 200.0, 120.0]}


def _doc(n_cells=6, transforms=False):
    cells = []
    for i in range(n_cells):
        x, y, z = 20.0 + 25 * i, 30.0 + 20 * i, 10.0 + 15 * i
        cells.append({"id": i + 1, "track_id": 1000 + i, "region": "A", "color": "#ff0000",
                      "t": [1, 2], "x": [x, x + 1], "y": [y, y + 1], "z": [z, z + 1],
                      "x_raw": [x + 3, x + 4], "y_raw": [y, y + 1], "z_raw": [z, z + 1]})
    data = {"timepoints": [1, 2], "cells": cells}
    if transforms:
        ident = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
        data["stabilization"] = {"transforms": [{"t": 1, "matrix": ident},
                                                {"t": 2, "matrix": ident}]}
    return {"signature": IMP.SIGNATURE, "dataset_name": "E", "data": data}


class Audit(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.base = Path(self.tmp.name)
        self.ds = self.base / "ds"
        self.ds.mkdir()
        self.meta = {"type": "live", "id": "live/ds", "name": "ds",
                     "acquisitionExtentUm": EXTENT,
                     "dimensions": {"x": 64, "y": 64, "z": 32, "c": 1, "t": 2}}
        (self.ds / "metadata.json").write_text(json.dumps(self.meta), encoding="utf-8")

    def tearDown(self):
        self.tmp.cleanup()

    def _container(self, doc):
        p = self.base / "A.imaris_track"
        with gzip.open(str(p), "wb") as fh:
            fh.write(IMP.SIGNATURE.encode() + b"\n")
            fh.write(json.dumps(doc).encode("utf-8"))
        return p

    def test_declared_or_tiny_registration_does_not_crash(self):
        for doc in (_doc(transforms=True), _doc(n_cells=3)):
            meta = IMP.import_tracking(self._container(doc), self.ds, write_gzip=False,
                                       build_surface=False)
            reg = meta["registration"]
            if reg.get("qcSummary"):
                self.assertIsNone(reg["qcSummary"]["maxResidualUm"])

    def test_no_gzip_removes_stale_archive(self):
        (self.ds / "tracks.json.gz").write_bytes(b"old")
        IMP.import_tracking(self._container(_doc()), self.ds, write_gzip=False,
                            build_surface=False)
        self.assertFalse((self.ds / "tracks.json.gz").exists())
        self.assertEqual(len(json.loads((self.ds / "tracks.json").read_text())["cells"]), 6)

    def test_concurrent_metadata_edit_is_kept(self):
        mp = self.ds / "metadata.json"
        orig = IMP._occupied_boxes_um

        def edit(*a, **k):
            m = json.loads(mp.read_text(encoding="utf-8"))
            m["hidden"] = True
            mp.write_text(json.dumps(m), encoding="utf-8")
            return orig(*a, **k)

        IMP._occupied_boxes_um = edit
        try:
            meta = IMP.import_tracking(self._container(_doc()), self.ds, write_gzip=False,
                                       build_surface=False)
        finally:
            IMP._occupied_boxes_um = orig
        final = json.loads(mp.read_text(encoding="utf-8"))
        self.assertTrue(final.get("hidden"))
        self.assertIn("tracking", final)
        self.assertTrue(meta.get("hidden"))

    def test_truncated_index_is_a_value_error(self):
        import struct
        blob = struct.pack("<4sHHHH", v3.INDEX_MAGIC, v3.INDEX_VERSION, 3, 1, 0)
        with self.assertRaises(ValueError):
            v3.parse_index_bin(blob + b"\0" * 8)

    def test_non_finite_workbook_cells_are_skipped(self):
        self.assertIsNone(TS._as_float("nan"))
        self.assertIsNone(TS._as_float("inf"))
        self.assertEqual(TS._as_float("2"), 2.0)
        try:
            import openpyxl
            import h5py  # noqa: F401  (unit table lives in 1-ims_metadata)
        except Exception:
            return
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.append(["Position X", "Position Y", "Position Z", "Time", "ID"])
        ws.append(["NaN", 1, 1, 1, 1])
        ws.append([1, 1, 1, "inf", 2])
        ws.append([1, 2, 3, 1, 3])
        path = self.base / "t.xlsx"
        wb.save(str(path))
        out = TS.read_excel(path)
        self.assertEqual(len(out["rows"]), 1)


if __name__ == "__main__":
    unittest.main()
