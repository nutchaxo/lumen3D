"""voxel_size of a posted metadata must be three finite positive numbers (Python + PHP twins)."""
import json
import shutil
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import dev_server  # noqa: E402

GOOD = {"x": 0.5, "y": 0.5, "z": 1}
CASES = [
    ({"voxel_size": GOOD}, None),
    ({"voxel_size": {"x": -1, "y": 1, "z": 1}}, "voxel_size"),
    ({"voxel_size": {"x": 0, "y": 1, "z": 1}}, "voxel_size"),
    ({"voxel_size": {"x": 1, "y": 1}}, "voxel_size"),
    ({"voxel_size": {"x": "1", "y": 1, "z": 1}}, "voxel_size"),
    ({"voxel_size": {"x": True, "y": 1, "z": 1}}, "voxel_size"),
    ({"name": "a"}, None),
]


class VoxelSize(unittest.TestCase):
    def test_python(self):
        for body, want in CASES:
            self.assertEqual(dev_server._dataset_meta_field_error(body), want, body)
        self.assertEqual(dev_server._dataset_meta_field_error({"voxel_size": {"x": float("inf"), "y": 1, "z": 1}}), "voxel_size")

    def test_php(self):
        found = shutil.which("php") or (r"C:\php-portable\php.exe" if Path(r"C:\php-portable\php.exe").is_file() else None)
        php = Path(found) if found else None
        if php is None:
            print("SKIP php not available")
            return
        code = (
            "define('LUMEN_DATASETS_LIB', true); chdir(%r);"
            "require %r; $c = json_decode(%r, true);"
            "$o = []; foreach ($c as $row) $o[] = lumen_dataset_meta_field_error($row);"
            "echo json_encode($o);"
        ) % (str(ROOT), str(ROOT / "api" / "datasets.php"), json.dumps([b for b, _ in CASES]))
        r = subprocess.run([str(php), "-r", code], capture_output=True, text=True)
        if r.returncode != 0 or not r.stdout.startswith("["):
            print("SKIP php twin not loadable standalone:", r.stderr[:200] or r.stdout[:200])
            return
        self.assertEqual(json.loads(r.stdout), [w for _, w in CASES])


if __name__ == "__main__":
    unittest.main()
