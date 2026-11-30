"""A '.tmp-<12 hex>' atomic-write leftover (PHP) is not an unexpected file on either backend."""
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import dataset_integrity as di  # noqa: E402


class PhpTmpLeftover(unittest.TestCase):
    def test_php_tmp_name_not_stray(self):
        with tempfile.TemporaryDirectory() as d:
            ds = Path(d)
            tree = ds / di.PIPELINE_TREES[0]
            tree.mkdir(parents=True)
            (tree / ".tmp-0123456789ab").write_bytes(b"x")
            (tree / "real-stray.bin").write_bytes(b"x")
            stray = di._unexpected_files(ds, "3d")
            self.assertFalse([s for s in stray if ".tmp-0123456789ab" in s], stray)


if __name__ == "__main__":
    unittest.main()
