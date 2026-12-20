"""m005-matrix and m006-q30 run by the PHP server executor (api/_migrations_x5.php) give the
same dataset as the Python server executor (dataset_migrations.py), decoded voxel by voxel.

Two format-4 datasets are built with the real migrations (a 3d one with two channels and an
anisotropic voxel, so cut bricks are deeper than one slice; a live one with two timepoints)
and copied: one copy is converted 4 → 5 → 6 by the Python server executor, the other by the
PHP one through the same HTTP actions the admin tab sends (`plan`, `unit_run`, `finalize`).
After each migration:

* every lossless image decodes to the same voxels on both: the `ll`, `b2`, `b4` bricks, the
  XY / XZ / YZ plane packs and every cut brick (the encoders differ, so the bytes may);
* the lossy columns (q80 / q50, then q30) hold the same bricks, each a valid stored form
  (lossy WebP + dead-zone byte, or a fallback image) whose quality against `ll` is within
  1 dB of the Python executor's;
* the tree passes format5.bricks_problem, the status row says the next version, and the
  journal credits the PHP units to the server executor.

A second PHP copy runs with a zero time budget, so every request makes one piece (a brick, a
level) and stops: the units span many requests (`partial` progress), and the result is the
same dataset, with no step left counted against the unit (journal.attempts).

Run: python tests/test_m005_m006_php_server.py   (php ≥ 8.1 with GD, numpy, Pillow)
"""
import hashlib
import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))

try:
    import numpy as np
    import dataset_migrations as dm
    import format5 as f5
    import test_mig_php_parity as base
    from test_v3_py_migrations import make_3d, make_live
except Exception as exc:  # pragma: no cover
    print(f"SKIP: numpy/Pillow/dataset_migrations unavailable ({exc})")
    sys.exit(0)

PHP = base.PHP
M5, M6 = "m005-matrix", "m006-q30"
DATASETS = ("3d/SYN3", "live/LIVE3")
# The one-piece-per-request run spawns one PHP process per piece: the 3d dataset alone keeps
# the test well inside the CI's per-test limit.
SLOW = ("3d/SYN3",)
LOSSLESS = ("ll", "b2", "b4")


def _sha(a) -> str:
    return hashlib.sha1(np.ascontiguousarray(a).tobytes()).hexdigest()


def decoded_tree(ds_dir: Path) -> dict:
    """{key: sha1 of the decoded voxels} of every lossless image of a v5 / v6 brick tree, and
    {key: decoded array} of every lossy brick (key = tree, store or column, level, channel, cell)."""
    bricks = ds_dir / "bricks"
    man = json.loads((bricks / "manifest.json").read_text(encoding="utf-8"))
    fmt = f5.schema_format(man["schema"])
    levels = man["levels"]
    exact, lossy = {}, {}
    for rel in f5.tree_rels(man):
        tree = bricks / rel if rel else bricks
        for cid in f5.columns_of(fmt):
            idx = f5.parse_index_bin((tree / f5.index_rel(cid)).read_bytes())
            for k, (gx, gy, gz, _packs) in enumerate(idx["levels"]):
                for c in range(idx["channels"]):
                    for cell in np.nonzero(idx["entries"][k][c]["length"])[0]:
                        e = idx["entries"][k][c][cell]
                        data = (tree / f5.brick_pack_rel(k, cid, c, int(e["pack"]))).read_bytes()[int(e["offset"]):int(e["offset"]) + int(e["length"])]
                        voxels = f5.decode_brick(data, cid)
                        key = (rel, cid, k, c, int(cell))
                        if cid in LOSSLESS:
                            exact[key] = _sha(voxels)
                        else:
                            lossy[key] = voxels
        for p in sorted(tree.glob("xy/l*/z*.bin")):
            data = p.read_bytes()
            for i, (off, ln) in enumerate(f5.parse_plane_pack(data)[4]):
                if ln:
                    exact[(rel, p.relative_to(tree).as_posix(), i)] = _sha(f5.unpng_gray8(data[off:off + ln]))
        for kind in ("xz", "yz"):
            for p in sorted(tree.glob(f"{kind}/l*/c*/b*.bin")):
                data = p.read_bytes()
                for i, (off, ln) in enumerate(f5.parse_orth_pack(data, kind)[4]):
                    if ln:
                        exact[(rel, p.relative_to(tree).as_posix(), i)] = _sha(f5.unpng_gray8(data[off:off + ln]))
        for k, L in enumerate(levels):
            ipath = tree / f5.cut_index_rel(k)
            idx = f5.parse_index_bin(ipath.read_bytes())
            bz = f5.cut_depth(L["voxelSize"])
            for c in range(idx["channels"]):
                for cell in np.nonzero(idx["entries"][0][c]["length"])[0]:
                    e = idx["entries"][0][c][cell]
                    rec = (tree / f5.cut_pack_rel(k, c, int(e["pack"]))).read_bytes()[int(e["offset"]):int(e["offset"]) + int(e["length"])]
                    for j, (off, ln) in enumerate(f5.parse_cut_record(rec)):
                        if ln:
                            exact[(rel, "cuts", k, c, int(cell), j)] = _sha(f5.decode_cut_brick(rec[off:off + ln], bz))
    return {"exact": exact, "lossy": lossy}


class PhpServerExecutor(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        if PHP is None:
            raise unittest.SkipTest("php not found")
        cls.tmp = Path(tempfile.mkdtemp(prefix="lumen-x5-"))
        src = base.Tree(cls.tmp / "src")
        for t in ("3d", "2d", "live"):
            (src.data_web / t).mkdir(parents=True)
        src.uploads.mkdir(parents=True)
        src.private.mkdir(parents=True)
        src.py()
        make_3d(src.data_web, X=300, Y=200, Z=40, C=2, voxel=(0.5, 0.5, 1.6))
        make_live(src.data_web, X=280, Y=100, Z=20, T=2)
        for ds in DATASETS:
            for mid in ("m002-planes", "m003-layer-mips", "m004-bricks-v3"):
                cls._py_migrate(ds, mid)
        caps = src.php([{"op": "caps"}])[0]
        if not (caps["migrations"][M5]["available"] and caps["migrations"][M6]["available"]):
            raise unittest.SkipTest(f"this PHP cannot run m005 / m006: {caps['migrations'][M5]} {caps['migrations'][M6]}")
        cls.src = src
        # Python server executor.
        cls.py = cls._clone("py")
        cls.py.py()
        cls.views = {"py": {}, "php": {}, "slow": {}}
        for ds in DATASETS:
            cls._py_migrate(ds, M5)
        cls.views["py"][5] = {ds: decoded_tree(cls.py.data_web / ds) for ds in DATASETS}
        for ds in DATASETS:
            cls._py_migrate(ds, M6)
        cls.views["py"][6] = {ds: decoded_tree(cls.py.data_web / ds) for ds in DATASETS}
        # PHP server executor, one request as long as the budget allows, then one piece per request.
        cls.php, cls.slow = cls._clone("php"), cls._clone("slow")
        cls.requests, cls.partials, cls.journals = {}, {}, {}
        for name, tree, zero, sets in (("php", cls.php, False, DATASETS), ("slow", cls.slow, True, SLOW)):
            for mid in (M5, M6):
                for ds in sets:
                    cls.requests[(name, ds, mid)], cls.partials[(name, ds, mid)], cls.journals[(name, ds, mid)] = \
                        cls._php_migrate(tree, ds, mid, zero)
                cls.views[name][5 if mid == M5 else 6] = {ds: decoded_tree(tree.data_web / ds) for ds in sets}
                if name == "php" and mid == M5:
                    # Format 5 as PHP made it: where the damaged-piece test starts its m006.
                    cls.php_v5 = base.Tree(cls.tmp / "php-v5")
                    shutil.copytree(tree.base, cls.php_v5.base)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    @classmethod
    def _clone(cls, name):
        dst = base.Tree(cls.tmp / name)
        shutil.copytree(cls.src.base, dst.base)
        return dst

    @staticmethod
    def _py_migrate(ds, mid):
        dm.plan_job(ds, mid)
        while True:
            r = dm.unit_run(ds, mid, 20)
            if r["done"] >= r["total"]:
                break
        while not dm.finalize(ds, mid).get("complete"):
            pass

    @staticmethod
    def _php_migrate(tree, ds, mid, zero_budget):
        def call(action, body):
            st, out = tree.php([{"op": "handle", "action": action, "body": body, "params": {}}], zero_floor=zero_budget,
                               extra={"execLimit": 60} if zero_budget else None)[0]
            if st != 200:
                raise AssertionError(f"{action} {ds} {mid}: {st} {out}")
            return out
        call("plan", {"dataset": ds, "migration": mid})
        requests, partials = 0, 0
        for _ in range(5000):
            out = call("unit_run", {"dataset": ds, "migration": mid, "maxSeconds": 0 if zero_budget else 20})
            requests += 1
            if out.get("partial"):
                partials += 1
            if out["done"] >= out["total"]:
                break
            if not out["processed"] and not out.get("partial"):
                raise AssertionError(f"no progress: {out}")
        # The journal as the units left it (finalize removes it once the dataset is converted).
        journal = json.loads((tree.uploads / "migrations" / f"{ds.replace('/', '__')}__{mid}.json").read_text(encoding="utf-8"))
        for _ in range(1000):
            if call("finalize", {"dataset": ds, "migration": mid}).get("complete"):
                break
        return requests, partials, journal

    def _compare(self, version):
        for ds in DATASETS:
            py, php = (self.views[n][version][ds] for n in ("py", "php"))
            self.assertGreater(len(py["exact"]), 100, ds)
            self.assertEqual(set(php["exact"]), set(py["exact"]), f"{ds} v{version}: lossless images differ in place")
            diff = [k for k in py["exact"] if php["exact"][k] != py["exact"][k]]
            self.assertEqual(diff[:5], [], f"{ds} v{version}: {len(diff)} lossless images decode differently")
            self.assertEqual(set(php["lossy"]), set(py["lossy"]), f"{ds} v{version}: lossy bricks differ in place")
            if ds in SLOW:
                slow = self.views["slow"][version][ds]
                self.assertEqual(slow["exact"], php["exact"], f"{ds} v{version}: the piece-by-piece run differs")
                self.assertEqual(set(slow["lossy"]), set(php["lossy"]))

    def _quality(self, version, cid):
        """Mean PSNR (dB) of column cid against the source voxels (the ll column of the same tree)."""
        out = {}
        for name in ("py", "php"):
            sse, n = 0.0, 0
            for ds in DATASETS:
                view = self.views[name][version][ds]
                tree = self.py.data_web / ds if name == "py" else self.php.data_web / ds
                for key, vox in view["lossy"].items():
                    if key[1] != cid:
                        continue
                    ref = self._ll_voxels(tree, key)
                    d = vox[1:-1, 1:-1, 1:-1].astype(np.int64) - ref[1:-1, 1:-1, 1:-1].astype(np.int64)
                    sse += float((d * d).sum())
                    n += d.size
            out[name] = 10 * np.log10(255.0 ** 2 / max(sse / max(n, 1), 1e-12))
        return out

    @staticmethod
    def _ll_voxels(ds_dir, key):
        rel, _cid, k, c, cell = key
        bricks = ds_dir / "bricks"
        tree = bricks / rel if rel else bricks
        idx = f5.parse_index_bin((tree / f5.index_rel("ll")).read_bytes())
        e = idx["entries"][k][c][cell]
        data = (tree / f5.brick_pack_rel(k, "ll", c, int(e["pack"]))).read_bytes()[int(e["offset"]):int(e["offset"]) + int(e["length"])]
        return f5.decode_brick(data, "ll")

    def test_format5_tree_decodes_like_python(self):
        self._compare(5)

    def test_format6_tree_decodes_like_python(self):
        self._compare(6)

    def test_lossy_quality_matches_python(self):
        for version, cids in ((5, ("q80", "q50")), (6, ("q30",))):
            for cid in cids:
                q = self._quality(version, cid)
                print(f"  {cid}: PSNR php {q['php']:.2f} dB, python {q['py']:.2f} dB", flush=True)
                self.assertGreater(q["php"], 30.0, f"{cid}: {q}")
                self.assertGreater(q["php"], q["py"] - 1.0, f"{cid}: {q}")

    def test_trees_valid_and_status_up_to_date(self):
        for tree, sets in ((self.php, DATASETS), (self.slow, SLOW)):
            tree.py()
            for ds in sets:
                self.assertIsNone(f5.bricks_problem(tree.data_web / ds, 6), ds)
                row = dm.dataset_status(*ds.split("/"), tree.data_web / ds)
                self.assertEqual((row["formatVersion"], row["pending"], row.get("problem")), (6, [], None), row)

    def test_units_credited_to_the_server(self):
        self.assertEqual(len(self.journals), (len(DATASETS) + len(SLOW)) * 2)
        for (name, ds, mid), j in self.journals.items():
            self.assertEqual(j.get("state"), "running", (name, ds, mid))
            self.assertEqual(j.get("executors", {}).get("browser", 0), 0, (name, ds, mid, j.get("executors")))
            self.assertGreater(j.get("executors", {}).get("server", 0), 0, (name, ds, mid, j.get("executors")))
            self.assertFalse(j.get("attempts"), (name, ds, mid, j.get("attempts")))

    def test_slow_run_spans_requests(self):
        for ds in SLOW:
            for mid in (M5, M6):
                self.assertGreater(self.requests[("slow", ds, mid)], self.requests[("php", ds, mid)], (ds, mid))
            # A stage-B super-block of several bricks, made one brick per request.
            self.assertGreater(self.partials[("slow", ds, M5)], 0, ds)

    def test_no_pieces_left(self):
        for tree in (self.php, self.slow):
            left = [p for p in (tree.uploads / "migrations").rglob(".pieces-v1")] if (tree.uploads / "migrations").exists() else []
            self.assertEqual([p for p in left if any(p.iterdir())], [])

    def test_a_damaged_piece_is_made_again(self):
        """A piece that does not make a valid unit (a damaged file, an older format) is
        refused at the commit and thrown away, and the next request makes it again."""
        tree = base.Tree(self.tmp / "damaged")
        shutil.copytree(self.php_v5.base, tree.base)
        ds = DATASETS[0]

        def call(action, body):
            return tree.php([{"op": "handle", "action": action, "body": body, "params": {}}], zero_floor=True)[0]
        self.assertEqual(call("plan", {"dataset": ds, "migration": M6})[0], 200)
        pieces = None
        for _ in range(200):
            st, out = call("unit_run", {"dataset": ds, "migration": M6, "maxSeconds": 0})
            self.assertEqual(st, 200, out)
            found = [p for p in (tree.uploads / "migrations").rglob("*.bin") if ".pieces-v1" in p.parts]
            if found:
                pieces = found[0]
                break
        self.assertIsNotNone(pieces, "no unit was left half made")
        pieces.write_bytes(b"not a q30 image")
        refused = False
        for _ in range(400):
            st, out = call("unit_run", {"dataset": ds, "migration": M6, "maxSeconds": 0})
            if st != 200:
                self.assertEqual((st, out.get("error")), (400, "bad_blob"), out)
                self.assertFalse(pieces.parent.exists(), "the refused pieces are thrown away")
                refused = True
                continue
            if out["done"] >= out["total"]:
                break
        self.assertTrue(refused, "the damaged piece reached a commit")
        self.assertEqual(out["done"], out["total"])
        for _ in range(1000):
            st, out = call("finalize", {"dataset": ds, "migration": M6})
            self.assertEqual(st, 200, out)
            if out.get("complete"):
                break
        self.assertEqual(decoded_tree(tree.data_web / ds)["exact"], self.views["php"][6][ds]["exact"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
