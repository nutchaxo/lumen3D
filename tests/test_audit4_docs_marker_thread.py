"""dev_server.py: the docs live-fetch marker is per thread."""
import sys
import threading
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import dev_server as ds


class DocsMarkerPerThread(unittest.TestCase):
    def test_threads_do_not_share_the_marker(self):
        ds._DOCS_LIVE.fetched = False
        seen = {}
        set_evt, read_evt = threading.Event(), threading.Event()

        def other():
            ds._DOCS_LIVE.fetched = True      # another request went to the network
            set_evt.set()
            read_evt.wait(5)

        t = threading.Thread(target=other)
        t.start()
        self.assertTrue(set_evt.wait(5))
        seen["main"] = getattr(ds._DOCS_LIVE, "fetched", False)
        read_evt.set()
        t.join()
        self.assertFalse(seen["main"])

    def test_fresh_thread_defaults_to_false(self):
        out = []
        t = threading.Thread(target=lambda: out.append(getattr(ds._DOCS_LIVE, "fetched", False)))
        t.start(); t.join()
        self.assertEqual(out, [False])


if __name__ == "__main__":
    unittest.main()
