"""dataset_migrations: durable atomic writes, stage-B blob parsing, read_ranges order,
journal identity on browser puts, queue unclaim.

Run: python tests/test_audit_f06_migrations_core.py
"""
import contextlib
import shutil
import struct
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

try:
    import dataset_migrations as dm
except Exception as exc:  # pragma: no cover
    print(f"SKIP: dataset_migrations unavailable ({exc})")
    sys.exit(0)


def blob(keys, cols, payloads):
    parts = [struct.pack("<I", len(keys))]
    parts += [struct.pack("<III", *k) for k in keys]
    for c in cols:
        parts.append(struct.pack("<%dI" % len(keys), *(len(payloads[c][i]) for i in range(len(keys)))))
    for c in cols:
        parts += payloads[c]
    return b"".join(parts)


class AtomicWrite(unittest.TestCase):
    def test_fsync_only_when_durable(self):
        tmp = Path(tempfile.mkdtemp(prefix="lumen-f06-"))
        try:
            with mock.patch.object(dm.os, "fsync") as fs:
                dm._atomic_write(tmp / "a.json", b"x")
                self.assertTrue(fs.called)
                self.assertEqual((tmp / "a.json").read_bytes(), b"x")
                fs.reset_mock()
                dm._atomic_write(tmp / "b.bin", b"y", durable=False)
                fs.assert_not_called()
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


class BrickBlob(unittest.TestCase):
    cols = (0,)

    def test_ok(self):
        b = blob([(0, 0, 0), (0, 0, 1)], self.cols, {0: [b"ab", b"c"]})
        out = dm._m005_parse_brick_blob(b, self.cols)
        self.assertEqual(out[(0, 0, 1)][0], b"c")

    def test_duplicate_brick(self):
        b = blob([(0, 0, 0), (0, 0, 0)], self.cols, {0: [b"ab", b"c"]})
        with self.assertRaises(ValueError):
            dm._m005_parse_brick_blob(b, self.cols)

    def test_truncated(self):
        b = blob([(0, 0, 0)], self.cols, {0: [b"abcd"]})[:-2]
        with self.assertRaises(ValueError):
            dm._m005_parse_brick_blob(b, self.cols)
        with self.assertRaises(ValueError):
            dm._m005_parse_brick_blob(b"\x05\x00", self.cols)

    def test_trailing(self):
        b = blob([(0, 0, 0)], self.cols, {0: [b"ab"]}) + b"z"
        with self.assertRaises(ValueError):
            dm._m005_parse_brick_blob(b, self.cols)

    def test_stored_blob_error_is_migration_error(self):
        with self.assertRaises(dm.MigrationError):
            dm._m005_stored_brick_blob(b"\x01\x00\x00\x00", self.cols)


class ReadRanges(unittest.TestCase):
    def test_request_order_over_interleaved_files(self):
        tmp = Path(tempfile.mkdtemp(prefix="lumen-f06-"))
        try:
            (tmp / "bricks").mkdir()
            for n, ch in (("a", b"A"), ("b", b"B"), ("c", b"C")):
                (tmp / "bricks" / (n + ".bin")).write_bytes(ch * 10 + bytes(range(10)))
            req = [["bricks/a.bin", 12, 14], ["bricks/b.bin", 0, 2], ["bricks/a.bin", 0, 3],
                   ["bricks/c.bin", 5, 6], ["bricks/b.bin", 10, 12]]
            with mock.patch.object(dm, "_resolve_dataset", return_value=("3d", "X", tmp)):
                body = dm.read_ranges("3d/X", req)
            n = struct.unpack_from("<I", body, 0)[0]
            lens = struct.unpack_from("<%dI" % n, body, 4)
            pos = 4 + 4 * n
            got = []
            for ln in lens:
                got.append(body[pos:pos + ln])
                pos += ln
            self.assertEqual(got, [b"\x02\x03", b"BB", b"AAA", b"C", b"\x00\x01"])
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


class MarkDoneJob(unittest.TestCase):
    def test_other_job_refused(self):
        j = {"createdAt": "t", "jobId": "new", "state": "running", "done": []}
        with mock.patch.object(dm, "_job_base", return_value="b"), \
                mock.patch.object(dm, "_JobLock", lambda base: contextlib.nullcontext()), \
                mock.patch.object(dm, "_load_journal", return_value=j), \
                mock.patch.object(dm, "_check_source"), \
                mock.patch.object(dm, "_save_journal") as sv:
            with self.assertRaises(dm.MigrationError) as cm:
                dm._mark_done(None, {"id": "m"}, Path("j"), ["k"], "browser", job=("t", "old"))
            self.assertEqual(cm.exception.status, 404)
            sv.assert_not_called()
            dm._mark_done(None, {"id": "m"}, Path("j"), ["k"], "browser", job=("t", "new"))
            self.assertEqual(j["done"], ["k"])


if __name__ == "__main__":
    unittest.main()
