"""Unit tests for the dataset import staging store (upload_staging.py).

Covers the three things that make an import safe to accept from a browser:

  * the CLOSED path allowlist — anything the pipeline does not emit is refused
    before a byte is written, so no .php/.js/.htaccess can reach the staging tree
    or, later, DATA_WEB;
  * per-chunk integrity — a tampered, short or misplaced chunk never lands, and a
    partially received file resumes from an exact missing-chunk list;
  * whole-dataset validation — the manifest's brickToPack index must resolve
    inside the packs that actually arrived, and publishing is refused otherwise.

Plus the two behaviours the operator was promised: a dataset becomes editable as
soon as its coarse LOD is in, and an edit made while the upload is still running
is never overwritten by the rest of the transfer.

Run: py tests/test_upload_staging.py
"""
import copy
import hashlib
import json
import os
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import upload_staging as us  # noqa: E402


def sha(b):
    return hashlib.sha256(b).hexdigest()


META = {
    "id": "3d/DS", "name": "DS", "type": "3d",
    "dimensions": {"x": 64, "y": 64, "z": 64, "c": 1},
    "channels": [{"name": "c0"}],
}
# Shaped like what preprocess/3-chunk_packer.py writes. The per-level dimensions
# are load-bearing: the brick loader refuses a manifest without them, so the
# import refuses it too (a dataset the viewer cannot mount is not a valid import).
MANIFEST = {
    "version": 2, "brickSize": 64,
    "levels": [{"level": 0, "dimensions": {"x": 64, "y": 64, "z": 64}}],
    "brickTransport": {"brickToPack": {
        "b": {"url": "lod0/c0/pack_00.bin", "offset": 0, "length": 10}}},
}


class StagingCase(unittest.TestCase):
    """Redirects the whole store into a throwaway root for each test."""

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="lumen-upload-"))
        us.configure(self.tmp)
        us.ensure_dirs()

    def tearDown(self):
        us.configure(Path(ROOT))
        shutil.rmtree(self.tmp, ignore_errors=True)

    def send(self, folder, rel, data, type_dir="3d"):
        """Plan-free single-chunk send + finalize, for files below the chunk size."""
        st, pl = us.write_chunk(type_dir, folder, rel, 0, data, sha(data))
        self.assertEqual(st, 200, pl)
        st, pl = us.finalize_file(type_dir, folder, rel, None)
        self.assertEqual(st, 200, pl)
        return pl

    def stage_complete(self, folder="DS"):
        mb = json.dumps(META).encode()
        nb = json.dumps(MANIFEST).encode()
        pack = b"X" * 10
        thumb = b"RIFF" + b"0" * 20
        us.plan([{"type": "3d", "folder": folder, "files": [
            {"path": "metadata.json", "size": len(mb)},
            {"path": "bricks/manifest.json", "size": len(nb)},
            {"path": "bricks/lod0/c0/pack_00.bin", "size": len(pack)},
            {"path": "thumbnail.webp", "size": len(thumb)},
        ]}])
        for rel, blob in (("metadata.json", mb), ("bricks/manifest.json", nb),
                          ("bricks/lod0/c0/pack_00.bin", pack), ("thumbnail.webp", thumb)):
            self.send(folder, rel, blob)


class TestAllowlist(StagingCase):
    def test_accepts_what_the_pipeline_emits(self):
        for type_dir, rel in (
            ("3d", "metadata.json"),
            ("3d", "thumbnail.webp"),
            ("3d", "bricks/manifest.json"),
            ("3d", "bricks/lod0/c0/pack_00.bin"),
            ("3d", "bricks/lod3/rgba/pack_12.bin"),
            ("3d", "download/original.ims"),
            ("3d", "download/scan.ome.tif"),
            ("live", "bricks/t000/lod2/c0/pack_00.bin"),
            ("live", "model.glb"),
            ("live", "tracks.json.gz"),
            ("2d", "metadata.json"),
            ("2d", "preview.webp"),
            ("2d", "image.webp"),
            ("2d", "download/photo.tif"),
            ("3d", "planes/manifest.json"),
            ("3d", "planes/z00000.bin"),
            ("3d", "planes/z00256.bin"),
            ("live", "planes/t000/manifest.json"),
            ("live", "planes/t012/z00063.bin"),
            ("live", "planes/manifest.json"),             # a single-frame timelapse
        ):
            self.assertIsNotNone(us.classify_path(type_dir, rel), f"should allow: {rel}")

    def test_refuses_everything_else(self):
        for type_dir, rel in (
            ("3d", "evil.php"),
            ("3d", ".htaccess"),
            ("3d", "index.html"),
            ("3d", "bricks/lod0/c0/pack_00.bin.php"),
            ("3d", "../../api/admin_credential.json"),
            ("3d", "bricks/../../evil.js"),
            ("3d", "/etc/passwd"),
            ("3d", "download/evil.php"),
            ("3d", "download/nested/dir.ims"),
            ("3d", "bricks/lod0/c0/.hidden.bin"),
            ("3d", "bricks/t000/lod0/c0/pack_00.bin"),   # timepoints: live only
            ("3d", "config/instance.json"),
            ("3d", "a/b/c/d/e/f/g/h/i/j/k/l/m/deep.bin"),
            ("bogus", "metadata.json"),
            # The legacy spellings are not a type any more — nothing is staged under them.
            ("fixed", "metadata.json"),
            ("wholemount", "image.webp"),
            ("3d", "image.webp"),                        # display copies: 2D only
            ("2d", "bricks/manifest.json"),              # a photograph has no bricks
            ("2d", "bricks/lod0/c0/pack_00.bin"),
            ("2d", "model.glb"),
            ("2d", "planes/manifest.json"),               # a photograph has no planes
            ("3d", "planes/t000/z00000.bin"),             # frames: live only
            ("3d", "planes/z12.bin"),                     # 5-digit pad is the format
            ("3d", "planes/z00000.bin.php"),
            ("3d", "planes/index.html"),
            ("3d", "planes/.planes-incoming/z00000.bin"),
            ("live", "planes/t1/z00000.bin"),
            ("live", "planes/t000/sub/z00000.bin"),
            ("3d", "planes/z0000٣.bin"),             # a non-ASCII digit
            ("3d", "planes/z00000.bin\n"),
        ):
            self.assertIsNone(us.classify_path(type_dir, rel), f"should refuse: {rel}")

    def test_planes_travel_in_the_last_tier(self):
        for rel in ("planes/manifest.json", "planes/z00001.bin"):
            self.assertEqual(us.classify_path("3d", rel)[0], us.TIER_EXTRA)
        self.assertEqual(us.classify_path("live", "planes/t003/z00001.bin"),
                         (us.TIER_EXTRA, "planes_pack"))

    def test_a_format_2_dataset_with_planes_validates(self):
        """SPEC §11: the planes/ of a dataset made by preprocess >= 0.20.0 are staged,
        content-checked and do not make validate_dataset fail."""
        import struct as _struct
        mb = json.dumps(META).encode()
        nb = json.dumps(MANIFEST).encode()
        pack = b"X" * 10
        thumb = b"RIFF" + b"0" * 20
        pm = json.dumps({"schema": "lumen-planes-v1", "formatVersion": 2}).encode()
        plane = b"LPLN" + _struct.pack("<HHHHI", 1, 1, 1, 1, 0) + _struct.pack("<QI", 0, 0)
        files = (("metadata.json", mb), ("bricks/manifest.json", nb),
                 ("bricks/lod0/c0/pack_00.bin", pack), ("thumbnail.webp", thumb),
                 ("planes/manifest.json", pm), ("planes/z00000.bin", plane))
        us.plan([{"type": "3d", "folder": "P2", "files": [{"path": r, "size": len(b)} for r, b in files]}])
        for rel, blob in files:
            self.send("P2", rel, blob)
        v = us.validate_dataset("3d", "P2")
        self.assertTrue(v["ok"], v)

    def test_a_planes_file_is_content_checked(self):
        bad = b"NOPE" + b"\0" * 28
        us.plan([{"type": "3d", "folder": "PB", "files": [{"path": "planes/z00000.bin", "size": len(bad)}]}])
        st, pl = us.write_chunk("3d", "PB", "planes/z00000.bin", 0, bad, sha(bad))
        self.assertEqual(st, 200, pl)
        st, pl = us.finalize_file("3d", "PB", "planes/z00000.bin", None)
        self.assertNotEqual(st, 200, pl)
        self.assertIn("planes_pack", json.dumps(pl))
        short = b"LPLN" + bytes([1, 0, 4, 0, 8, 0, 8, 0, 0, 0, 0, 0])   # claims 4·8·8 entries
        self.assertEqual(us._validate_file_content("3d", "planes/z00000.bin", self._tmpfile(short), "planes_pack"),
                         (False, "planes_pack_bad_header"))
        self.assertEqual(us._validate_file_content("3d", "planes/manifest.json", self._tmpfile(b'{"schema":"x"}'),
                                                   "planes_manifest"), (False, "planes_manifest_invalid"))

    def _tmpfile(self, data):
        p = Path(self.tmp) / ("blob%d" % len(data))
        p.write_bytes(data)
        return p

    def test_the_journal_is_keyed_by_the_canonical_type(self):
        """One vocabulary: the staging directory, the journal file name and the
        `type` inside it all spell the type the same way (no alias, no
        translation table — a journal written by the PHP twin must match)."""
        self.assertEqual(us.journal_path("3d", "DS").name, "3d__DS.json")
        self.assertEqual(us.journal_path("2d", "WM").name, "2d__WM.json")
        us.plan([{"type": "3d", "folder": "DS", "files": [{"path": "metadata.json", "size": 3}]}])
        self.assertEqual(us.load_journal("3d", "DS")["type"], "3d")

    def test_plan_reports_refusals_without_accepting_them(self):
        p = us.plan([{"type": "3d", "folder": "DS", "files": [
            {"path": "metadata.json", "size": 10},
            {"path": "evil.php", "size": 10},
            {"path": "../../../api/admin_credential.json", "size": 10},
        ]}])
        d = p["datasets"][0]
        self.assertEqual([f["path"] for f in d["files"]], ["metadata.json"])
        self.assertEqual({r["path"] for r in d["rejected"]},
                         {"evil.php", "../../../api/admin_credential.json"})

    def test_chunk_endpoint_refuses_traversal_even_when_planned(self):
        us.plan([{"type": "3d", "folder": "DS", "files": [{"path": "metadata.json", "size": 3}]}])
        for bad in ("../../../api/admin_credential.json", "bricks/../../evil.php",
                    "/etc/passwd", "x.php", "../uploads/state/3d__DS.json"):
            st, pl = us.write_chunk("3d", "DS", bad, 0, b"xxx", sha(b"xxx"))
            self.assertEqual(st, 400, f"{bad} -> {pl}")
            self.assertEqual(pl["error"], "path_not_allowed")


class TestTiering(StagingCase):
    def test_coarsest_lod_is_the_preview_tier(self):
        files = [
            {"path": "metadata.json", "size": 1, "kind": "metadata", "tier": 0},
            {"path": "bricks/lod0/c0/pack_00.bin", "size": 1, "kind": "pack", "tier": 3},
            {"path": "bricks/lod2/c0/pack_00.bin", "size": 1, "kind": "pack", "tier": 2},
            {"path": "bricks/lod4/c0/pack_00.bin", "size": 1, "kind": "pack", "tier": 2},
        ]
        us.assign_tiers(files)
        tier = {f["path"]: f["tier"] for f in files}
        self.assertEqual(tier["bricks/lod4/c0/pack_00.bin"], us.TIER_PREVIEW)
        self.assertEqual(tier["bricks/lod2/c0/pack_00.bin"], us.TIER_MID)
        self.assertEqual(tier["bricks/lod0/c0/pack_00.bin"], us.TIER_FULL)

    def test_later_timepoints_never_gate_the_first_open(self):
        files = [
            {"path": "bricks/t000/lod2/c0/pack_00.bin", "size": 1, "kind": "pack", "tier": 2},
            {"path": "bricks/t007/lod2/c0/pack_00.bin", "size": 1, "kind": "pack", "tier": 3},
        ]
        us.assign_tiers(files)
        self.assertEqual(files[0]["tier"], us.TIER_PREVIEW)
        self.assertEqual(files[1]["tier"], us.TIER_FULL)


class TestIntegrity(StagingCase):
    def setUp(self):
        super().setUp()
        self.cs = us.MIN_CHUNK_SIZE
        self.size = int(self.cs * 2.5)          # a partial tail chunk
        self.whole = b"B" * self.size
        us.plan([{"type": "3d", "folder": "DS", "files": [
            {"path": "bricks/lod0/c0/pack_00.bin", "size": self.size}]}], self.cs)

    def part(self, i):
        return self.whole[i * self.cs:(i + 1) * self.cs]

    def test_tampered_chunk_never_lands(self):
        st, pl = us.write_chunk("3d", "DS", "bricks/lod0/c0/pack_00.bin", 0,
                                self.part(0), "0" * 64)
        self.assertEqual(st, 422)
        self.assertEqual(pl["error"], "checksum_mismatch")
        self.assertFalse((us.STAGING_DIR / "3d/DS/bricks/lod0/c0/pack_00.bin").exists())

    def test_wrong_length_refused(self):
        blob = self.part(0)[:100]
        st, pl = us.write_chunk("3d", "DS", "bricks/lod0/c0/pack_00.bin", 0, blob, sha(blob))
        self.assertEqual(st, 400)
        self.assertEqual(pl["error"], "bad_chunk_length")

    def test_index_out_of_range_refused(self):
        blob = self.part(0)
        st, pl = us.write_chunk("3d", "DS", "bricks/lod0/c0/pack_00.bin", 99, blob, sha(blob))
        self.assertEqual(st, 400)
        self.assertEqual(pl["error"], "index_out_of_range")

    def test_out_of_order_then_resume_reassembles_exactly(self):
        for i in (2, 0):
            st, _ = us.write_chunk("3d", "DS", "bricks/lod0/c0/pack_00.bin", i,
                                   self.part(i), sha(self.part(i)))
            self.assertEqual(st, 200)
        st, _ = us.finalize_file("3d", "DS", "bricks/lod0/c0/pack_00.bin", None)
        self.assertEqual(st, 409, "an incomplete file must not finalize")

        replan = us.plan([{"type": "3d", "folder": "DS", "files": [
            {"path": "bricks/lod0/c0/pack_00.bin", "size": self.size}]}], self.cs)
        f = replan["datasets"][0]["files"][0]
        self.assertEqual(f["missing"], [1])
        self.assertEqual(f["received"], self.cs + (self.size - 2 * self.cs))

        us.write_chunk("3d", "DS", "bricks/lod0/c0/pack_00.bin", 1,
                       self.part(1), sha(self.part(1)))
        st, _ = us.finalize_file("3d", "DS", "bricks/lod0/c0/pack_00.bin", None)
        self.assertEqual(st, 200)
        self.assertEqual((us.STAGING_DIR / "3d/DS/bricks/lod0/c0/pack_00.bin").read_bytes(),
                         self.whole)

    def test_replaying_a_chunk_is_idempotent(self):
        for _ in range(3):
            st, _ = us.write_chunk("3d", "DS", "bricks/lod0/c0/pack_00.bin", 0,
                                   self.part(0), sha(self.part(0)))
            self.assertEqual(st, 200)
        entry = us.load_journal("3d", "DS")["files"]["bricks/lod0/c0/pack_00.bin"]
        self.assertEqual(us.received_bytes(entry), self.cs)


class TestTimelapsePacks(StagingCase):
    """A timelapse packs each frame under bricks/tNNN/, and every brickToPack url
    is relative to ITS OWN frame — the brick loader resolves them against
    `.../bricks/t007`. Resolving them against `bricks/` instead reported every pack
    of a fully transferred timelapse as missing and blocked the publish."""

    LIVE_META = {**META, "type": "live",
                 "dimensions": {"x": 64, "y": 64, "z": 64, "c": 1, "t": 2}}
    # Two frames, each indexing its own pack at its own offsets.
    LIVE_MANIFEST = {
        "version": 2, "brickSize": 64,
        "levels": [{"level": 0, "dimensions": {"x": 64, "y": 64, "z": 64}}],
        "brickTransport": {"brickToPack": {
            "b": {"url": "lod0/c0/pack_00.bin", "offset": 0, "length": 10}}},
        "timepoints": {
            "t000": {"path": "t000", "brickTransport": {"brickToPack": {
                "b": {"url": "lod0/c0/pack_00.bin", "offset": 0, "length": 10}}}},
            "t001": {"path": "t001", "brickTransport": {"brickToPack": {
                "b": {"url": "lod0/c0/pack_00.bin", "offset": 0, "length": 4}}}},
        },
    }

    def stage_live(self, frames=("t000", "t001"), pack=b"X" * 10):
        mb = json.dumps(self.LIVE_META).encode()
        nb = json.dumps(self.LIVE_MANIFEST).encode()
        files = [{"path": "metadata.json", "size": len(mb)},
                 {"path": "bricks/manifest.json", "size": len(nb)}]
        blobs = [("metadata.json", mb), ("bricks/manifest.json", nb)]
        for f in frames:
            rel = f"bricks/{f}/lod0/c0/pack_00.bin"
            files.append({"path": rel, "size": len(pack)})
            blobs.append((rel, pack))
        us.plan([{"type": "live", "folder": "DS", "files": files}])
        for rel, blob in blobs:
            self.send("DS", rel, blob, type_dir="live")

    def test_a_complete_timelapse_validates(self):
        self.stage_live()
        v = us.validate_dataset("live", "DS")
        self.assertTrue(v["ok"], v["errors"])

    def test_a_missing_frame_is_still_caught(self):
        self.stage_live(frames=("t000",))
        v = us.validate_dataset("live", "DS")
        self.assertFalse(v["ok"])
        self.assertIn("missing_pack:t001/lod0/c0/pack_00.bin", v["errors"])
        self.assertNotIn("missing_pack:t000/lod0/c0/pack_00.bin", v["errors"])

    def test_a_truncated_frame_pack_is_still_caught(self):
        self.stage_live()
        victim = us.STAGING_DIR / "live/DS/bricks/t000/lod0/c0/pack_00.bin"
        victim.write_bytes(b"X" * 4)
        v = us.validate_dataset("live", "DS")
        self.assertFalse(v["ok"])
        self.assertIn("truncated_pack:t000/lod0/c0/pack_00.bin", v["errors"])

    def test_a_frame_path_cannot_escape_the_bricks_tree(self):
        man = copy.deepcopy(self.LIVE_MANIFEST)
        man["timepoints"]["t000"]["path"] = "../../../etc"
        self.assertEqual(us._cross_check_packs(Path(self.tmp), man),
                         ["manifest_unsafe_pack_url"])

    def test_percent_encoded_dot_or_separator_is_refused(self):
        for bad in ("%2e%2e/x.bin", ".%2E/x.bin", "a%2fb.bin", "a%5Cb.bin"):
            self.assertIsNone(us._safe_rel(bad), bad)
            man = copy.deepcopy(self.LIVE_MANIFEST)
            man["timepoints"]["t000"]["path"] = bad
            self.assertEqual(us._cross_check_packs(Path(self.tmp), man),
                             ["manifest_unsafe_pack_url"], bad)


    def test_a_frame_that_indexes_nothing_invents_no_error(self):
        """The root index is the FIRST frame's; reusing it for another frame would
        report truncations that do not exist, since each frame has its own offsets."""
        self.stage_live()
        man = copy.deepcopy(self.LIVE_MANIFEST)
        man["timepoints"]["t001"].pop("brickTransport")
        ds_dir = us.staging_dataset_dir("live", "DS")
        self.assertEqual(us._cross_check_packs(ds_dir, man), [])


class TestContentValidation(StagingCase):
    def test_malformed_metadata_is_refused_at_finalize(self):
        bad = b'{"type":"3d","dimensions":{"x":0,"y":1,"z":1,"c":1},"channels":[{}]}'
        us.plan([{"type": "3d", "folder": "DS", "files": [
            {"path": "metadata.json", "size": len(bad)}]}])
        us.write_chunk("3d", "DS", "metadata.json", 0, bad, sha(bad))
        st, pl = us.finalize_file("3d", "DS", "metadata.json", None)
        self.assertEqual(st, 422)
        self.assertEqual(pl["reason"], "metadata_bad_dimensions")

    def test_metadata_type_must_match_its_folder(self):
        # 'fixed' is not a type any more: it is as wrong as any other mismatch.
        for folder, wrong in (("DS", "live"), ("DS2", "fixed")):
            bad = json.dumps({**META, "type": wrong}).encode()
            us.plan([{"type": "3d", "folder": folder, "files": [
                {"path": "metadata.json", "size": len(bad)}]}])
            us.write_chunk("3d", folder, "metadata.json", 0, bad, sha(bad))
            st, pl = us.finalize_file("3d", folder, "metadata.json", None)
            self.assertEqual(st, 422, wrong)
            self.assertEqual(pl["reason"], "metadata_type_mismatch", wrong)

    def test_thumbnail_must_be_a_real_image(self):
        blob = b"<?php system($_GET[0]); ?>"
        us.plan([{"type": "3d", "folder": "DS", "files": [
            {"path": "thumbnail.webp", "size": len(blob)}]}])
        us.write_chunk("3d", "DS", "thumbnail.webp", 0, blob, sha(blob))
        st, pl = us.finalize_file("3d", "DS", "thumbnail.webp", None)
        self.assertEqual(st, 422)
        self.assertEqual(pl["reason"], "thumbnail_not_image")

    def test_a_manifest_the_viewer_could_not_mount_is_refused(self):
        """Checking only that `levels` is non-empty let a manifest with no
        per-level dimensions through: the import reported "integrity verified"
        and the viewer then rejected it at mount time. Catch it in staging, where
        the operator can still fix and re-drop."""
        bad = json.dumps({"version": 2, "levels": [{"level": 0}]}).encode()
        us.plan([{"type": "3d", "folder": "DS", "files": [
            {"path": "bricks/manifest.json", "size": len(bad)}]}])
        us.write_chunk("3d", "DS", "bricks/manifest.json", 0, bad, sha(bad))
        st, pl = us.finalize_file("3d", "DS", "bricks/manifest.json", None)
        self.assertEqual(st, 422)
        self.assertEqual(pl["reason"], "manifest_level_0_no_dimensions")

    def test_a_manifest_with_a_zero_axis_is_refused(self):
        bad = json.dumps({"version": 2, "levels": [
            {"level": 0, "dimensions": {"x": 64, "y": 0, "z": 64}}]}).encode()
        us.plan([{"type": "3d", "folder": "DS", "files": [
            {"path": "bricks/manifest.json", "size": len(bad)}]}])
        us.write_chunk("3d", "DS", "bricks/manifest.json", 0, bad, sha(bad))
        st, pl = us.finalize_file("3d", "DS", "bricks/manifest.json", None)
        self.assertEqual(st, 422)
        self.assertEqual(pl["reason"], "manifest_level_0_bad_y")

    def test_truncated_pack_blocks_the_publish(self):
        mb = json.dumps(META).encode()
        nb = json.dumps(MANIFEST).encode()
        pack = b"X" * 4                      # manifest claims 10 bytes
        us.plan([{"type": "3d", "folder": "DS", "files": [
            {"path": "metadata.json", "size": len(mb)},
            {"path": "bricks/manifest.json", "size": len(nb)},
            {"path": "bricks/lod0/c0/pack_00.bin", "size": len(pack)},
        ]}])
        for rel, blob in (("metadata.json", mb), ("bricks/manifest.json", nb),
                          ("bricks/lod0/c0/pack_00.bin", pack)):
            self.send("DS", rel, blob)
        v = us.validate_dataset("3d", "DS")
        self.assertFalse(v["ok"])
        self.assertIn("truncated_pack:lod0/c0/pack_00.bin", v["errors"])
        st, _ = us.publish_dataset("3d", "DS")
        self.assertEqual(st, 409)

    def test_a_file_written_out_of_band_blocks_the_publish(self):
        self.stage_complete()
        (us.STAGING_DIR / "3d/DS/shell.php").write_bytes(b"<?php ?>")
        v = us.validate_dataset("3d", "DS")
        self.assertFalse(v["ok"])
        self.assertIn("stray_files", v["errors"])
        st, _ = us.publish_dataset("3d", "DS")
        self.assertEqual(st, 409)


class TestStateMachine(StagingCase):
    def test_editable_once_metadata_manifest_and_coarse_lod_are_in(self):
        mb = json.dumps(META).encode()
        nb = json.dumps(MANIFEST).encode()
        coarse, native = b"C" * 6, b"N" * 10
        us.plan([{"type": "3d", "folder": "DS", "files": [
            {"path": "metadata.json", "size": len(mb)},
            {"path": "bricks/manifest.json", "size": len(nb)},
            {"path": "bricks/lod4/c0/pack_00.bin", "size": len(coarse)},
            {"path": "bricks/lod0/c0/pack_00.bin", "size": len(native)},
        ]}])
        self.send("DS", "metadata.json", mb)
        self.assertEqual(us.dataset_state("3d", "DS"), us.STATE_UPLOADING)
        self.send("DS", "bricks/manifest.json", nb)
        self.assertEqual(us.dataset_state("3d", "DS"), us.STATE_UPLOADING)
        self.send("DS", "bricks/lod4/c0/pack_00.bin", coarse)
        self.assertEqual(us.dataset_state("3d", "DS"), us.STATE_EDITABLE,
                         "coarse LOD in -> openable and editable while lod0 streams")
        self.send("DS", "bricks/lod0/c0/pack_00.bin", native)
        self.assertEqual(us.dataset_state("3d", "DS"), us.STATE_STAGED)

    def test_stalled_after_the_grace_period(self):
        self.stage_complete()
        j = us.load_journal("3d", "DS")
        j["files"]["bricks/lod0/c0/pack_00.bin"]["done"] = False
        j["lastChunkAt"] = "2020-01-01T00:00:00+00:00"
        us.save_journal(j)
        self.assertEqual(us.dataset_state("3d", "DS"), us.STATE_STALLED)

    def age_out(self, folder):
        """Backdate a journal past the grace period. save_journal re-stamps
        updatedAt, so the stale value is written straight to the file."""
        p = us.journal_path("3d", folder)
        doc = json.loads(p.read_text())
        doc["updatedAt"] = "2020-01-01T00:00:00+00:00"
        doc["lastChunkAt"] = "2020-01-01T00:00:00+00:00"
        p.write_text(json.dumps(doc))

    def test_gc_reclaims_an_expired_unfinished_import(self):
        self.stage_complete("FRESH")
        self.stage_complete("DEAD")
        # Make DEAD incomplete, then age it out: an upload that died mid-transfer.
        j = us.load_journal("3d", "DEAD")
        j["files"]["bricks/lod0/c0/pack_00.bin"]["done"] = False
        us.save_journal(j)
        self.age_out("DEAD")

        result = us.gc()
        self.assertEqual(result["removed"], ["3d/DEAD"])
        self.assertFalse((us.STAGING_DIR / "3d/DEAD").exists())
        self.assertTrue((us.STAGING_DIR / "3d/FRESH").exists())

    def test_gc_never_reclaims_a_finished_dataset_awaiting_publish(self):
        """The grace period covers uploads that DIED. A dataset that is complete
        and validated is finished work waiting on a human click — deleting tens of
        gigabytes of it because the operator was away a week is not what the
        7-day rule was for."""
        self.stage_complete("READY")
        self.age_out("READY")
        self.assertEqual(us.dataset_state("3d", "READY"), us.STATE_STAGED)

        result = us.gc()
        self.assertEqual(result["removed"], [])
        self.assertTrue((us.STAGING_DIR / "3d/READY").exists())
        # And it must not advertise a countdown it will never honour.
        self.assertIsNone(us.describe("3d", "READY")["expiresInS"])


class TestReplan(StagingCase):
    """A second drop of the same folder is the resume path, and it has to leave the
    journal in a state the dataset can actually reach publication from."""

    def test_an_unfinished_file_the_drop_no_longer_has_is_dropped(self):
        mb = json.dumps(META).encode()
        nb = json.dumps(MANIFEST).encode()
        pack = b"X" * 10
        full = [{"path": "metadata.json", "size": len(mb)},
                {"path": "bricks/manifest.json", "size": len(nb)},
                {"path": "bricks/lod0/c0/pack_00.bin", "size": len(pack)},
                {"path": "bricks/lod9/c0/pack_00.bin", "size": 4096}]
        us.plan([{"type": "3d", "folder": "DS", "files": full}])
        for rel, blob in (("metadata.json", mb), ("bricks/manifest.json", nb),
                          ("bricks/lod0/c0/pack_00.bin", pack)):
            self.send("DS", rel, blob)
        # lod9 never arrives, and a re-run of the pipeline stops emitting it.
        self.assertEqual(us.dataset_state("3d", "DS"), us.STATE_UPLOADING)
        us.plan([{"type": "3d", "folder": "DS", "files": full[:3]}])

        journal = us.load_journal("3d", "DS")
        self.assertNotIn("bricks/lod9/c0/pack_00.bin", journal["files"],
                         "an unfinished file absent from the drop must not block publish forever")
        v = us.validate_dataset("3d", "DS")
        self.assertTrue(v["ok"], v)
        self.assertEqual(us.publish_dataset("3d", "DS")[0], 200)

    def test_a_finished_file_absent_from_the_drop_is_kept(self):
        self.stage_complete()
        us.plan([{"type": "3d", "folder": "DS", "files": [
            {"path": "metadata.json", "size": len(json.dumps(META).encode())}]}])
        journal = us.load_journal("3d", "DS")
        self.assertIn("bricks/lod0/c0/pack_00.bin", journal["files"],
                      "bytes already on disk are real — never discard them")
        self.assertTrue((us.STAGING_DIR / "3d/DS/bricks/lod0/c0/pack_00.bin").exists())

    def test_tiers_are_refreshed_when_a_later_drop_adds_a_coarser_level(self):
        mb = json.dumps(META).encode()
        nb = json.dumps(MANIFEST).encode()
        native = b"N" * 10
        us.plan([{"type": "3d", "folder": "DS", "files": [
            {"path": "metadata.json", "size": len(mb)},
            {"path": "bricks/manifest.json", "size": len(nb)},
            {"path": "bricks/lod0/c0/pack_00.bin", "size": len(native)}]}])
        for rel, blob in (("metadata.json", mb), ("bricks/manifest.json", nb),
                          ("bricks/lod0/c0/pack_00.bin", native)):
            self.send("DS", rel, blob)
        # lod0 was the only level, so it WAS the preview tier.
        self.assertEqual(us.load_journal("3d", "DS")["files"]["bricks/lod0/c0/pack_00.bin"]["tier"],
                         us.TIER_PREVIEW)
        # A fuller drop adds lod4; lod0 is no longer what makes the dataset openable.
        us.plan([{"type": "3d", "folder": "DS", "files": [
            {"path": "metadata.json", "size": len(mb)},
            {"path": "bricks/manifest.json", "size": len(nb)},
            {"path": "bricks/lod0/c0/pack_00.bin", "size": len(native)},
            {"path": "bricks/lod4/c0/pack_00.bin", "size": 4096}]}])
        files = us.load_journal("3d", "DS")["files"]
        self.assertEqual(files["bricks/lod0/c0/pack_00.bin"]["tier"], us.TIER_FULL)
        self.assertEqual(files["bricks/lod4/c0/pack_00.bin"]["tier"], us.TIER_PREVIEW)

    def test_a_locked_metadata_never_makes_received_exceed_total(self):
        """totalBytes is summed from LOCAL sizes; reporting the edited file's size
        as `received` let the dataset read past 100%."""
        self.stage_complete()
        us.write_staged_metadata("3d", "DS", {"name": "A very much longer name than the original"})
        replan = us.plan([{"type": "3d", "folder": "DS", "files": [
            {"path": "metadata.json", "size": len(json.dumps(META).encode())}]}])
        d = replan["datasets"][0]
        self.assertEqual(d["files"][0].get("skip"), "locked")
        self.assertLessEqual(d["receivedBytes"], d["totalBytes"])


class TestBitmap(StagingCase):
    def test_received_bytes_is_exact_for_a_partial_tail(self):
        chunk = us.MIN_CHUNK_SIZE
        size = chunk * 3 + 17                     # a very short last chunk
        entry = {"size": size, "chunkSize": chunk,
                 "bits": us._bitmap_encode(bytearray(1))}
        bits = us._bitmap_decode(entry["bits"], us._bits_len(size, chunk))
        for i in (0, 3):                          # first chunk + the 17-byte tail
            us._bit_set(bits, i)
        entry["bits"] = us._bitmap_encode(bits)
        self.assertEqual(us.received_bytes(entry), chunk + 17)
        self.assertEqual(us.missing_chunks(entry), [1, 2])

    def test_padding_bits_cannot_inflate_the_count(self):
        """A hand-edited journal with the last byte's unused bits set must not make
        the file look more complete than it is."""
        chunk = us.MIN_CHUNK_SIZE
        size = chunk * 2                          # 2 bits used, 6 padding
        entry = {"size": size, "chunkSize": chunk, "bits": us._bitmap_encode(bytearray([0xFF]))}
        self.assertEqual(us.received_bytes(entry), size)
        self.assertEqual(us.missing_chunks(entry), [])
        # …and one genuinely-missing chunk still reads as missing.
        entry["bits"] = us._bitmap_encode(bytearray([0xFE]))
        self.assertEqual(us.received_bytes(entry), chunk)
        self.assertEqual(us.missing_chunks(entry), [0])


class TestRechunkAfterRefusal(StagingCase):
    """A chunk refused as too large (a proxy body limit the server cannot see) makes
    the client re-plan smaller. Resuming at the recorded size would be refused
    forever, so an unfinished file planned larger is re-expressed at the new size
    — keeping the bytes already stored. Twin: section 6c of test_upload_php.php."""

    REL = "bricks/lod0/c0/pack_00.bin"

    def plan_at(self, chunk, size):
        r = us.plan([{"type": "3d", "folder": "DS", "files": [{"path": self.REL, "size": size}]}], chunk)
        return r["datasets"][0]["files"][0]

    def test_a_partial_file_resumes_at_the_smaller_size_without_resending(self):
        cs = us.MIN_CHUNK_SIZE
        size = 4 * cs + 100
        whole = bytes((i * 7) & 0xFF for i in range(size))
        first = self.plan_at(2 * cs, size)
        self.assertEqual(first["chunkSize"], 2 * cs)
        head = whole[:2 * cs]
        st, pl = us.write_chunk("3d", "DS", self.REL, 0, head, sha(head), first["fileId"])
        self.assertEqual(st, 200, pl)

        again = self.plan_at(cs, size)
        self.assertEqual(again["chunkSize"], cs, "the smaller size is used, not the recorded one")
        self.assertEqual(again["missing"], [2, 3, 4], "the stored half is not sent again")
        self.assertEqual(again["received"], 2 * cs)
        self.assertNotEqual(again["fileId"], first["fileId"], "a new incarnation of the file")

        # A chunk of the old geometry still on the wire is refused, never misplaced.
        st, pl = us.write_chunk("3d", "DS", self.REL, 1, whole[2 * cs:4 * cs],
                                sha(whole[2 * cs:4 * cs]), first["fileId"])
        self.assertEqual((st, pl.get("error")), (409, "file_not_planned"))

        for i in again["missing"]:
            part = whole[i * cs:(i + 1) * cs]
            st, pl = us.write_chunk("3d", "DS", self.REL, i, part, sha(part), again["fileId"])
            self.assertEqual(st, 200, pl)
        st, pl = us.finalize_file("3d", "DS", self.REL, None)
        self.assertEqual(st, 200, pl)
        self.assertEqual((us.STAGING_DIR / "3d/DS" / self.REL).read_bytes(), whole)

    def test_a_file_with_nothing_received_starts_over_at_the_smaller_size(self):
        cs = us.MIN_CHUNK_SIZE
        size = 3 * cs
        self.plan_at(2 * cs, size)
        again = self.plan_at(cs, size)
        self.assertEqual(again["chunkSize"], cs)
        self.assertEqual(again["missing"], [0, 1, 2])
        self.assertEqual(again["received"], 0)
        record = us.read_table_record("3d", "DS", again["fileId"])
        self.assertEqual(record[:2], (size, cs), "the file table carries the new geometry")

    def test_same_or_larger_request_keeps_the_recorded_size(self):
        cs = us.MIN_CHUNK_SIZE
        first = self.plan_at(cs, 3 * cs)
        again = self.plan_at(4 * cs, 3 * cs)
        self.assertEqual((again["chunkSize"], again["fileId"]), (cs, first["fileId"]))

    def test_a_file_no_larger_than_the_new_size_is_left_alone(self):
        cs = us.MIN_CHUNK_SIZE
        first = self.plan_at(4 * cs, cs)
        again = self.plan_at(cs, cs)
        self.assertEqual((again["chunkSize"], again["fileId"]), (4 * cs, first["fileId"]),
                         "one chunk either way: a chunk already on the wire stays valid")

    def test_a_non_multiple_size_keeps_only_whole_new_chunks(self):
        cs = us.MIN_CHUNK_SIZE
        entry = {"size": 10 * cs, "chunkSize": 3 * cs, "bits": us._bitmap_encode(bytearray([0b0101]))}
        out = us._rechunked(entry, 2 * cs)
        self.assertEqual(us.missing_chunks(out), [1, 2, 4])
        self.assertEqual(us.received_bytes(out), 4 * cs)


class TestOperatorEdits(StagingCase):
    def test_an_edit_survives_a_re_drop_of_the_same_folder(self):
        self.stage_complete()
        st, _ = us.write_staged_metadata("3d", "DS", {"name": "Renamed by operator"})
        self.assertEqual(st, 200)

        mb = json.dumps(META).encode()
        replan = us.plan([{"type": "3d", "folder": "DS", "files": [
            {"path": "metadata.json", "size": len(mb)}]}])
        self.assertEqual(replan["datasets"][0]["files"][0].get("skip"), "locked")

        # Even a client that ignores the plan and re-sends the chunk is a no-op.
        st, pl = us.write_chunk("3d", "DS", "metadata.json", 0, mb, sha(mb))
        self.assertEqual(st, 200)
        self.assertEqual(pl.get("skipped"), "locked")
        self.assertEqual(us.read_staged_metadata("3d", "DS")["name"], "Renamed by operator")

    def test_an_edit_keeps_the_pipeline_format_version(self):
        """formatVersion describes the files the pipeline produced: an edit posting
        another value (a stale draft) leaves it as it is (twin: tests/test_upload_php.php)."""
        self.stage_complete()
        meta_path = us.staging_dataset_dir("3d", "DS") / "metadata.json"
        doc = json.loads(meta_path.read_text(encoding="utf-8"))
        doc["formatVersion"] = 6
        meta_path.write_text(json.dumps(doc), encoding="utf-8")
        st, _ = us.write_staged_metadata("3d", "DS", {"name": "Edited", "formatVersion": 4})
        self.assertEqual(st, 200)
        stored = us.read_staged_metadata("3d", "DS")
        self.assertEqual(stored["formatVersion"], 6)
        self.assertEqual(stored["name"], "Edited")

    def test_an_edit_cannot_make_the_metadata_invalid(self):
        self.stage_complete()
        st, pl = us.write_staged_metadata("3d", "DS", {"channels": []})
        self.assertEqual(st, 400)
        self.assertEqual(pl["error"], "metadata_no_channels")

    def test_computed_view_fields_never_reach_metadata_json(self):
        """The editor round-trips whatever `get` handed it, including the fields the
        server computed for the view. Persisting those would leave a PUBLISHED
        dataset permanently flagged "staging" once the file is moved into DATA_WEB."""
        self.stage_complete()
        us.write_staged_metadata("3d", "DS", {
            "name": "Edited", "staging": True, "stagingState": "editable",
            "stagingEditable": True, "path": "staging:3d/DS",
            "totalBytes": 999, "receivedBytes": 999, "publishedExists": False,
            "expiresInS": 42, "key": "3d/DS",
        })
        on_disk = json.loads((us.STAGING_DIR / "3d/DS/metadata.json").read_text())
        self.assertEqual(on_disk["name"], "Edited")
        for leaked in ("staging", "stagingState", "stagingEditable", "path", "key",
                       "totalBytes", "receivedBytes", "publishedExists", "expiresInS"):
            self.assertNotIn(leaked, on_disk, f"{leaked} must not be persisted")

        us.publish_dataset("3d", "DS")
        published = json.loads((self.tmp / "DATA_WEB/3d/DS/metadata.json").read_text())
        self.assertNotIn("staging", published)

    def test_proxy_volume_sources_never_reach_metadata_json(self):
        """The editor's view points volume sources at the session-gated blob proxy;
        saved back verbatim they survived publication and answered 401 to visitors."""
        self.stage_complete()
        proxy = "api/upload.php?action=blob&ds=3d%2FDS&path="
        us.write_staged_metadata("3d", "DS", {"name": "Edited", "volumeSources": [
            {"kind": "bricks", "label": "Chunked", "path": proxy, "manifestPath": proxy + "bricks/manifest.json"}]})
        src = json.loads((us.STAGING_DIR / "3d/DS/metadata.json").read_text())["volumeSources"][0]
        self.assertEqual(src["path"], "DATA_WEB/3d/DS")
        self.assertEqual(src["manifestPath"], "DATA_WEB/3d/DS/bricks/manifest.json")
        self.assertEqual((src["kind"], src["label"]), ("bricks", "Chunked"))

    def test_an_edit_cannot_retype_or_rehome_the_dataset(self):
        self.stage_complete()
        us.write_staged_metadata("3d", "DS", {"type": "live", "folderName": "../evil", "id": "../evil"})
        meta = us.read_staged_metadata("3d", "DS")
        self.assertEqual(meta["type"], "3d")
        self.assertEqual(meta["folderName"], "DS")
        # One id shape everywhere: '<type>/<folder>'.
        self.assertEqual(meta["id"], "3d/DS")


class TestPublish(StagingCase):
    def test_publish_moves_and_hides_by_default(self):
        self.stage_complete()
        st, pl = us.publish_dataset("3d", "DS")
        self.assertEqual(st, 200, pl)
        published = self.tmp / "DATA_WEB/3d/DS/metadata.json"
        self.assertTrue(published.exists())
        self.assertTrue(json.loads(published.read_text())["hidden"],
                        "a fresh import must not appear in the public explorer unasked")
        self.assertFalse((us.STAGING_DIR / "3d/DS").exists())
        self.assertIsNone(us.load_journal("3d", "DS"))

    def test_publish_refuses_to_clobber_without_overwrite(self):
        self.stage_complete()
        us.publish_dataset("3d", "DS")
        self.stage_complete()
        st, pl = us.publish_dataset("3d", "DS")
        self.assertEqual(st, 409)
        self.assertEqual(pl["error"], "already_exists")

    def test_publish_with_overwrite_replaces_atomically(self):
        self.stage_complete()
        us.publish_dataset("3d", "DS")
        self.stage_complete()
        us.write_staged_metadata("3d", "DS", {"name": "Second import"})
        st, _ = us.publish_dataset("3d", "DS", overwrite=True)
        self.assertEqual(st, 200)
        meta = json.loads((self.tmp / "DATA_WEB/3d/DS/metadata.json").read_text())
        self.assertEqual(meta["name"], "Second import")
        # No leftover scaffolding from the swap.
        leftovers = [p.name for p in (self.tmp / "DATA_WEB/3d").iterdir() if p.name.startswith(".")]
        self.assertEqual(leftovers, [])

    def test_replan_sees_an_already_published_dataset(self):
        self.stage_complete()
        us.publish_dataset("3d", "DS")
        p = us.plan([{"type": "3d", "folder": "DS", "files": [
            {"path": "metadata.json", "size": 10}]}])
        self.assertTrue(p["datasets"][0]["published"],
                        "a resume must know the dataset already went live")

    def test_discard_removes_payload_and_journal(self):
        self.stage_complete()
        us.discard_dataset("3d", "DS")
        self.assertFalse((us.STAGING_DIR / "3d/DS").exists())
        self.assertIsNone(us.load_journal("3d", "DS"))


META_2D = {
    "id": "2d/WM", "name": "WM", "type": "2d",
    "dimensions": {"x": 1920, "y": 1440, "z": 1, "c": 3},
    "image": {"native": "image.webp", "preview": "preview.webp", "width": 1920, "height": 1440},
    "channels": [],
}


class Test2D(StagingCase):
    """One photograph per dataset: no bricks, the display copies are the mount."""

    BLOBS = {"metadata.json": json.dumps(META_2D).encode(),
             "preview.webp": b"RIFF" + b"0" * 20, "image.webp": b"RIFF" + b"1" * 40,
             "thumbnail.webp": b"RIFF" + b"2" * 20}

    def stage(self, files=("metadata.json", "preview.webp", "image.webp", "thumbnail.webp")):
        us.plan([{"type": "2d", "folder": "WM", "files": [
            {"path": rel, "size": len(blob)} for rel, blob in self.BLOBS.items()]}])
        for rel in files:
            self.send("WM", rel, self.BLOBS[rel], type_dir="2d")

    def test_complete_2d_dataset_validates_and_publishes(self):
        self.stage()
        v = us.validate_dataset("2d", "WM")
        self.assertTrue(v["ok"], v["errors"])
        st, pl = us.publish_dataset("2d", "WM")
        self.assertEqual(st, 200, pl)
        self.assertTrue((us.DATA_WEB / "2d" / "WM" / "image.webp").is_file())

    def test_missing_native_image_blocks_publish(self):
        self.stage(files=("metadata.json", "preview.webp", "thumbnail.webp"))
        v = us.validate_dataset("2d", "WM")
        self.assertIn("missing_image", v["errors"])
        self.assertNotIn("missing_manifest", v["errors"])
        st, _ = us.publish_dataset("2d", "WM")
        self.assertEqual(st, 409)

    def test_metadata_without_image_block_is_refused(self):
        bad = json.dumps({k: v for k, v in META_2D.items() if k != "image"}).encode()
        us.plan([{"type": "2d", "folder": "WM", "files": [
            {"path": "metadata.json", "size": len(bad)}]}])
        us.write_chunk("2d", "WM", "metadata.json", 0, bad, sha(bad))
        st, pl = us.finalize_file("2d", "WM", "metadata.json", None)
        self.assertEqual(st, 422)
        self.assertEqual(pl["reason"], "metadata_no_image")

    def test_native_image_must_be_a_real_image(self):
        blob = b"<?php system($_GET[0]); ?>"
        us.plan([{"type": "2d", "folder": "WM", "files": [
            {"path": "image.webp", "size": len(blob)}]}])
        us.write_chunk("2d", "WM", "image.webp", 0, blob, sha(blob))
        st, pl = us.finalize_file("2d", "WM", "image.webp", None)
        self.assertEqual(st, 422)
        self.assertEqual(pl["reason"], "image_not_image")

    def test_openable_once_the_preview_landed(self):
        self.stage(files=("metadata.json", "thumbnail.webp", "preview.webp"))
        self.assertEqual(us.dataset_state("2d", "WM"), us.STATE_EDITABLE)

    def test_a_volume_still_waits_for_its_manifest(self):
        mb = json.dumps(META).encode()
        us.plan([{"type": "3d", "folder": "DS", "files": [
            {"path": "metadata.json", "size": len(mb)}, {"path": "bricks/manifest.json", "size": 5}]}])
        self.send("DS", "metadata.json", mb)
        self.assertEqual(us.dataset_state("3d", "DS"), us.STATE_UPLOADING)


class TestLargeImportCost(StagingCase):
    """A timelapse import runs to tens of thousands of files: planning it and
    closing each file must not cost O(files) per file under the dataset lock."""

    def test_plan_of_20000_files_numbers_ids_contiguously_and_fast(self):
        import time
        n = 20000
        files = [{"path": f"bricks/lod0/c0/pack_{i:05d}.bin", "size": 10} for i in range(n)]
        t0 = time.perf_counter()
        res = us.plan([{"type": "3d", "folder": "BIG", "files": files}])
        elapsed = time.perf_counter() - t0
        self.assertLess(elapsed, 15.0, f"plan of {n} files took {elapsed:.1f} s")
        ds = res["datasets"][0] if "datasets" in res else res
        self.assertNotIn("error", ds)
        journal = us.load_journal("3d", "BIG")
        ids = sorted(e["id"] for e in journal["files"].values())
        self.assertEqual(ids, list(range(n)))
        self.assertEqual(journal["nextId"], max(ids) + 1)
        # A second drop adding files keeps numbering after the first.
        more = files + [{"path": "bricks/lod0/c0/pack_99999.bin", "size": 10}]
        us.plan([{"type": "3d", "folder": "BIG", "files": more}])
        journal = us.load_journal("3d", "BIG")
        self.assertEqual(journal["files"]["bricks/lod0/c0/pack_99999.bin"]["id"], n)
        self.assertEqual(journal["nextId"], n + 1)

    def _three_packs(self, folder):
        rels = [f"bricks/lod0/c0/pack_{i:02d}.bin" for i in range(3)]
        us.plan([{"type": "3d", "folder": folder,
                  "files": [{"path": r, "size": 10} for r in rels]}])
        for r in rels:
            st, pl = us.write_chunk("3d", folder, r, 0, b"X" * 10, sha(b"X" * 10))
            self.assertEqual(st, 200, pl)
        return rels

    def test_file_done_leaves_the_journal_alone_when_the_log_says_it_all(self):
        rels = self._three_packs("FD")
        jp = us.journal_path("3d", "FD")
        before = jp.read_bytes()
        for r in rels:
            st, pl = us.finalize_file("3d", "FD", r, "ab" * 32)
            self.assertEqual(st, 200, pl)
        self.assertEqual(jp.read_bytes(), before, "file_done rewrote the journal")
        self.assertTrue(us.log_path("3d", "FD").exists())
        # A fresh load (a restart, or the other backend) still reads every file done.
        journal = us.load_journal("3d", "FD")
        self.assertTrue(all(journal["files"][r]["done"] for r in rels))
        again = us.plan([{"type": "3d", "folder": "FD",
                          "files": [{"path": r, "size": 10} for r in rels]}])
        ds = again["datasets"][0] if "datasets" in again else again
        self.assertTrue(all(f.get("skip") == "complete" for f in ds["files"]))

    def test_file_done_compacts_once_the_log_is_long(self):
        rels = self._three_packs("FC")
        st, _ = us.finalize_file("3d", "FC", rels[0], None)
        self.assertEqual(st, 200)
        self.assertTrue(us.log_path("3d", "FC").exists())
        # Records naming no planned id are ignored by the fold; they only lengthen it.
        missing = len(us.load_journal("3d", "FC")["files"]) + 1000
        for i in range(us._LOG_COMPACT_RECORDS):
            us._append_log("3d", "FC", missing, i)
        st, _ = us.finalize_file("3d", "FC", rels[1], None)
        self.assertEqual(st, 200)
        self.assertFalse(us.log_path("3d", "FC").exists(), "the long log was not compacted")
        on_disk = json.loads(us.journal_path("3d", "FC").read_text(encoding="utf-8"))
        self.assertTrue(on_disk["files"][rels[0]]["done"])
        self.assertTrue(on_disk["files"][rels[1]]["done"])
        self.assertTrue(on_disk["files"][rels[2]]["done"])   # every chunk in: folded done

    def test_file_done_clearing_an_invalid_flag_is_written(self):
        rels = self._three_packs("FI")
        st, _ = us.finalize_file("3d", "FI", rels[0], None)
        self.assertEqual(st, 200)
        with us._journal_lock(us.dataset_key("3d", "FI")):
            journal = us.load_journal("3d", "FI")
            journal["files"][rels[0]]["invalid"] = "pack_bad"
            us.save_journal(journal)
        st, _ = us.finalize_file("3d", "FI", rels[0], None)
        self.assertEqual(st, 200)
        on_disk = json.loads(us.journal_path("3d", "FI").read_text(encoding="utf-8"))
        self.assertNotIn("invalid", on_disk["files"][rels[0]])
        self.assertTrue(on_disk["files"][rels[0]]["done"])


class TestServerWiring(unittest.TestCase):
    """The staging root must be unreachable as a static path, on every backend."""

    def test_uploads_is_a_forbidden_static_root(self):
        import dev_server
        for p in ("uploads", "uploads/", "uploads/staging/3d/DS/metadata.json",
                  "UPLOADS/staging/x.bin", "uploads\\staging\\x.bin",
                  "x/../uploads/state/3d__DS.json", "%75ploads/staging/x.bin"):
            self.assertTrue(dev_server._is_forbidden_static(p), f"must block: {p!r}")

    def test_uploads_is_protected_from_the_self_updater(self):
        import dev_server
        self.assertTrue(dev_server._is_protected_rel("uploads/staging/3d/DS/metadata.json"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
