"""A data update stopped between the two renames of its swap (bricks/ moved aside to
bricks.v4-old/, the new tree still in .bricks5-incoming/) must stay LISTED by the status of
both backends, with that update to finish first, and the integrity check-up must name the
folders. plan + finalize already resumed this state on both servers, but the status row
reported only a problem (`no_manifest`) with nothing pending, and the Data updates tab then
filed the dataset among the up-to-date ones ("format 4") with no way to resume it.

Builds a format-4 dataset with the real migrations, runs m005 to its finalize on the Python
server executor and kills that finalize between the two renames, then checks:
* the status rows of dataset_migrations.py and api/_migrations_lib.php: interrupted
  m005-matrix, pending [m005-matrix, m006-q30], no problem, the m005 job present;
* the integrity findings of both twins: interrupted_update (error) + not_latest_format;
* resuming on each backend (plan, then finalize until complete) reaches format 5 with a
  v5 tree, and the status then has only m006-q30 pending.

Run: python tests/test_interrupted_swap_status.py   (numpy, Pillow; php for the PHP half)
"""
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
    import numpy  # noqa: F401
    import dataset_migrations as dm
    import dataset_integrity as di
    import test_mig_php_parity as base
    from test_v3_py_migrations import make_3d
except Exception as exc:  # pragma: no cover
    print(f"SKIP: numpy/Pillow/dataset_migrations unavailable ({exc})")
    sys.exit(0)

PHP = base.PHP
DS = "3d/SYN3"
M5 = "m005-matrix"


class _Killed(BaseException):
    """The request dies: nothing after the raise runs, no handler restores anything."""


def _run_to_finalize(ds, mid):
    dm.plan_job(ds, mid)
    while True:
        r = dm.unit_run(ds, mid, 20)
        if r["done"] >= r["total"]:
            break


def _finalize(ds, mid):
    while not dm.finalize(ds, mid).get("complete"):
        pass


class InterruptedSwapStatus(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp(prefix="lumen-swapkill-"))
        src = base.Tree(cls.tmp / "src")
        for t in ("3d", "2d", "live"):
            (src.data_web / t).mkdir(parents=True)
        src.uploads.mkdir(parents=True, exist_ok=True)
        src.private.mkdir(parents=True, exist_ok=True)
        src.py()
        make_3d(src.data_web, X=140, Y=100, Z=24, C=1, voxel=(0.5, 0.5, 1.6))
        for mid in ("m002-planes", "m003-layer-mips", "m004-bricks-v3"):
            _run_to_finalize(DS, mid)
            _finalize(DS, mid)
        _run_to_finalize(DS, M5)
        real = dm._replace_in_or_restore

        def killed(*_a, **_k):
            raise _Killed()
        dm._replace_in_or_restore = killed          # dies after bricks/ -> bricks.v4-old/
        try:
            _finalize(DS, M5)
        except _Killed:
            pass
        finally:
            dm._replace_in_or_restore = real
        cls.src = src

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def _copy(self, name):
        dst = base.Tree(self.tmp / name)
        if not dst.base.exists():
            shutil.copytree(self.src.base, dst.base)
        return dst

    def test_state_is_the_killed_swap(self):
        names = sorted(p.name for p in (self.src.data_web / DS).iterdir())
        self.assertIn(".bricks5-incoming", names)
        self.assertIn("bricks.v4-old", names)
        self.assertNotIn("bricks", names)
        meta = json.loads((self.src.data_web / DS / "metadata.json").read_text(encoding="utf-8"))
        self.assertEqual(meta["formatVersion"], 4)

    def _check_row(self, row):
        self.assertEqual(row["formatVersion"], 4, row)
        self.assertEqual(row["interrupted"], M5, row)
        self.assertEqual(row["pending"], [M5, "m006-q30"], row)
        self.assertNotIn("problem", row)
        self.assertEqual(row["job"]["migration"], M5, row)

    def test_python_status_lists_it_with_its_update_to_finish(self):
        tree = self._copy("py-status")
        tree.py()
        self._check_row(dm.dataset_status("3d", "SYN3", tree.data_web / DS))
        r = di.check_published("3d", "SYN3")
        codes = {f["code"]: f for f in r["findings"]}
        self.assertEqual(codes["interrupted_update"]["level"], "error")
        self.assertEqual(codes["interrupted_update"]["detail"], M5)
        self.assertEqual(codes["not_latest_format"]["detail"], f"{M5},m006-q30")

    @unittest.skipIf(PHP is None, "php not found")
    def test_php_status_lists_it_with_its_update_to_finish(self):
        tree = self._copy("php-status")
        st, status = tree.php_handle("status")
        self.assertEqual(st, 200, status)
        self._check_row(next(r for r in status["datasets"] if r["id"] == DS))

    @unittest.skipIf(PHP is None, "php not found")
    def test_php_row_cache_follows_the_swap_folders(self):
        """The PHP row cache must not keep the interrupted row once the incoming tree is
        gone (bricks/ still absent, journal unchanged): the dataset is then broken."""
        tree = self._copy("php-cache")
        st, status = tree.php_handle("status")
        self.assertEqual(next(r for r in status["datasets"] if r["id"] == DS).get("interrupted"), M5)
        shutil.rmtree(tree.data_web / DS / ".bricks5-incoming")
        st, status = tree.php_handle("status")
        row = next(r for r in status["datasets"] if r["id"] == DS)
        self.assertNotIn("interrupted", row)
        self.assertEqual((row["problem"], row["pending"]), ("no_manifest", []), row)

    def _assert_resumed(self, tree):
        meta = json.loads((tree.data_web / DS / "metadata.json").read_text(encoding="utf-8"))
        self.assertEqual(meta["formatVersion"], 5)
        manifest = json.loads((tree.data_web / DS / "bricks" / "manifest.json").read_text(encoding="utf-8"))
        self.assertEqual(manifest["schema"], dm.V5_SCHEMA)
        self.assertFalse((tree.data_web / DS / ".bricks5-incoming").exists())

    def test_python_resume_completes_it(self):
        tree = self._copy("py-resume")
        tree.py()
        dm.plan_job(DS, M5)
        _finalize(DS, M5)
        self._assert_resumed(tree)
        row = dm.dataset_status("3d", "SYN3", tree.data_web / DS)
        self.assertEqual(row["pending"], ["m006-q30"], row)
        self.assertNotIn("interrupted", row)

    @unittest.skipIf(PHP is None, "php not found")
    def test_php_resume_completes_it(self):
        tree = self._copy("php-resume")
        st, out = tree.php_handle("plan", {"dataset": DS, "migration": M5})
        self.assertEqual(st, 200, out)
        for _ in range(1000):
            st, out = tree.php_handle("finalize", {"dataset": DS, "migration": M5})
            self.assertEqual(st, 200, out)
            if out.get("complete"):
                break
        self._assert_resumed(tree)
        st, status = tree.php_handle("status")
        row = next(r for r in status["datasets"] if r["id"] == DS)
        self.assertEqual(row["pending"], ["m006-q30"], row)
        self.assertNotIn("interrupted", row)


if __name__ == "__main__":
    unittest.main(verbosity=2)
