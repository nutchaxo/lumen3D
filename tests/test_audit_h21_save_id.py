"""A metadata save whose body names another dataset is refused (409 id_mismatch);
a staged request id, an absent id and an empty id are accepted."""
import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import dev_server  # noqa: E402


class SaveIdGuard(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self._orig = dev_server.DATA_WEB
        dev_server.DATA_WEB = self.tmp
        d = self.tmp / "3d" / "demo"
        d.mkdir(parents=True)
        self.meta = d / "metadata.json"
        self.meta.write_text(json.dumps({"id": "3d/demo", "name": "Demo"}), encoding="utf-8")

    def tearDown(self):
        dev_server.DATA_WEB = self._orig
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_other_dataset_refused(self):
        st, pl = dev_server._save_dataset_locked("3d/demo", {"id": "3d/other", "name": "X"})
        self.assertEqual((st, pl.get("error")), (409, "id_mismatch"))
        self.assertEqual(json.loads(self.meta.read_text(encoding="utf-8"))["name"], "Demo")

    def test_missing_and_empty_id_saved(self):
        self.assertEqual(dev_server._save_dataset_locked("3d/demo", {"name": "A"})[0], 200)
        self.assertEqual(dev_server._save_dataset_locked("3d/demo", {"id": "", "name": "B"})[0], 200)

    def test_staged_id_saved(self):
        self.assertEqual(dev_server._save_dataset_locked("3d/demo", {"id": "staging:3d/demo", "name": "C"})[0], 200)
        self.assertFalse(dev_server._body_id_mismatch("staging:3d/demo", {"id": "3d/demo"}))
        self.assertTrue(dev_server._body_id_mismatch("staging:3d/demo", {"id": "3d/other"}))


if __name__ == "__main__":
    unittest.main()
