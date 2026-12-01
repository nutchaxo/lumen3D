"""fast_server fallback (dev_server import broken): pages are never served."""
import http.client
import importlib.util
import os
import sys
import threading
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class TestFastFallback(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        saved = sys.modules.get("dev_server")
        sys.modules["dev_server"] = None  # import raises ImportError
        try:
            spec = importlib.util.spec_from_file_location("fast_server_fb", ROOT / "fast_server.py")
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
        finally:
            if saved is None:
                sys.modules.pop("dev_server", None)
            else:
                sys.modules["dev_server"] = saved
        assert mod._ds is None
        cls.cwd = os.getcwd()
        os.chdir(ROOT)
        cls.srv = mod.ServerClass(("127.0.0.1", 0), mod.Handler)
        cls.port = cls.srv.server_address[1]
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()
        os.chdir(cls.cwd)

    def _status(self, method, path):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        try:
            c.request(method, path)
            r = c.getresponse()
            r.read()
            return r.status
        finally:
            c.close()

    def test_pages_refused(self):
        self.assertEqual(self._status("GET", "/"), 404)
        self.assertEqual(self._status("GET", "/index.html"), 404)
        self.assertEqual(self._status("GET", "/index.html."), 404)
        self.assertEqual(self._status("HEAD", "/viewer.html"), 404)
        self.assertEqual(self._status("HEAD", "/"), 404)

    def test_static_served(self):
        self.assertEqual(self._status("GET", "/css/base.css"), 200)
        self.assertEqual(self._status("HEAD", "/css/base.css"), 200)


if __name__ == "__main__":
    unittest.main()
