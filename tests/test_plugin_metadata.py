"""Every plugin of the platform says what it is and shows what it does.

The Plugins tab and the marketplace draw a plugin from its `plugin.json`: a
description (what it does and when to use it), a logo, the Description block
(`sections`, with the real captures of `images` where the lab has data to show the
plugin at work) and, since a published version has to be described, a CHANGELOG.md
section for the version it declares. A plugin added without them shows an empty card.

Run: python tests/test_plugin_metadata.py
"""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import dev_server as ds  # noqa: E402
import tools.build_plugin_release as bpr  # noqa: E402

PLUGINS = sorted((p.parent for p in (ROOT / "js" / "modules").glob("*/*/plugin.json")), key=lambda p: p.as_posix())


class PluginMetadata(unittest.TestCase):
    def test_there_are_plugins(self):
        self.assertGreaterEqual(len(PLUGINS), 25)

    def test_every_plugin_presents_itself(self):
        for folder in PLUGINS:
            meta = json.loads((folder / "plugin.json").read_text(encoding="utf-8"))
            with self.subTest(meta["id"]):
                desc = meta.get("description")
                self.assertIsInstance(desc, str)
                self.assertGreaterEqual(len(desc), 60, "a description says what the plugin does and when to use it")
                self.assertTrue(desc[0].isupper() and desc.rstrip().endswith("."), "a sentence, capitalised, with its full stop")
                self.assertTrue(meta.get("logo"), "a logo")
                self.assertIsNone(bpr.images_problem(meta, folder))
                secs = meta.get("sections") or []
                self.assertGreaterEqual(len(secs), 3, "a Description: what it does, how to use it, what to know")
                for s in secs:
                    self.assertGreaterEqual(len((s.get("text") or "").strip()), 40)
                shots = meta.get("images") or []
                for s in secs:
                    if s.get("image") is not None:
                        self.assertTrue(shots, "a section points at a picture the plugin ships")
                for img in shots:
                    self.assertTrue(isinstance(img, dict) and img.get("caption"), "every capture says what it shows")
                    self.assertNotIn("cover.webp", img.get("path", ""), "the schematic covers are gone")

    def test_every_version_is_described(self):
        for folder in PLUGINS:
            meta = json.loads((folder / "plugin.json").read_text(encoding="utf-8"))
            with self.subTest(meta["id"]):
                self.assertIsNone(bpr.changelog_problem(folder, meta["version"]))

    def test_descriptions_are_not_copies_of_each_other(self):
        seen = {}
        for folder in PLUGINS:
            d = json.loads((folder / "plugin.json").read_text(encoding="utf-8"))["description"]
            self.assertNotIn(d, seen, f"{folder.name} repeats the description of {seen.get(d)}")
            seen[d] = folder.name


if __name__ == "__main__":
    unittest.main()
