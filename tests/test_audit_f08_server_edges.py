"""dev_server edge cases: TIFF strip bounds, docs listing cache, gzip q-values, catalog cache reset."""
import os
import struct
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))
os.chdir(ROOT)
import dev_server  # noqa: E402
import tiff_index_fixtures as fx  # noqa: E402


def _patched(data, typ, value_bytes):
    b = bytearray(data)
    ifd = struct.unpack_from("<I", b, 4)[0]
    for i in range(struct.unpack_from("<H", b, ifd)[0]):
        at = ifd + 2 + 12 * i
        if struct.unpack_from("<H", b, at)[0] == 279:
            struct.pack_into("<H", b, at + 2, typ)
            struct.pack_into("<I", b, at + 4, 1)
            b[at + 8:at + 12] = value_bytes
    return bytes(b)


class TiffBounds(unittest.TestCase):
    def _parse(self, data):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "a.tif"
            p.write_bytes(data)
            return dev_server._tiff_parse(str(p))

    def test_bad_counts_are_malformed(self):
        base = fx.build([fx.page(4, 2, 8, rows_per_strip=2)])
        self._parse(base)
        for typ, raw in ((8, b"\xff\xff\x00\x00"), (4, struct.pack("<I", 0xFFFFFFF0))):
            with self.assertRaises(dev_server._TiffError) as cm:
                self._parse(_patched(base, typ, raw))
            self.assertEqual(cm.exception.code, "malformed")


class DocsCache(unittest.TestCase):
    def setUp(self):
        dev_server._DOCS_CACHE.clear()
        dev_server._DOCS_CACHE.update(at=0.0, payload=None)

    def test_error_retried_and_good_survives(self):
        entries = [{"type": "file", "name": "260101 - guide - EN.pdf", "size": 3}]
        with mock.patch.object(dev_server, "_http_get_json", side_effect=[OSError("timeout"), entries, OSError("x")]) as m:
            self.assertEqual(dev_server._docs_list()["error"], "unreachable")
            dev_server._DOCS_CACHE["at"] -= dev_server._DOCS_ERR_TTL + 1
            self.assertEqual(len(dev_server._docs_list()["docs"]), 1)
            r = dev_server._docs_list(force=True)
            self.assertEqual(len(r["docs"]), 1)
            self.assertNotIn("error", r)
            self.assertEqual(m.call_count, 3)


class Gzip(unittest.TestCase):
    def test_cases(self):
        for h, want in (("gzip", True), ("gzip;q=0", False), ("*", True), ("gzip;q=0, *", False),
                        ("x-gzip;q=0.5, *;q=0", True), ("", False), (None, False), ("br, gzip;q=0.8", True)):
            self.assertEqual(dev_server._accepts_gzip(h), want, h)


if __name__ == "__main__":
    unittest.main()
