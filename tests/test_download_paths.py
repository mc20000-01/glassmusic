"""Offline checks for the downloader path fallback."""
import os
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "src"))

from routes import system_routes  # noqa: E402


class DownloadPathTests(unittest.TestCase):
    def test_resolve_dl_script_uses_existing_override(self):
        with tempfile.TemporaryDirectory() as d:
            target = os.path.join(d, "downloader.py")
            open(target, "w").close()
            old = system_routes.DL_SCRIPT
            try:
                system_routes.DL_SCRIPT = target
                self.assertEqual(system_routes.resolve_dl_script(), target)
            finally:
                system_routes.DL_SCRIPT = old

    def test_resolve_dl_script_falls_back_when_override_missing(self):
        with tempfile.TemporaryDirectory() as d:
            fallback = os.path.join(d, "yt_playlist_to_mp3.py")
            open(fallback, "w").close()
            old_script, old_here = system_routes.DL_SCRIPT, system_routes.HERE
            try:
                system_routes.DL_SCRIPT = os.path.join(d, "missing", "downloader.py")
                system_routes.HERE = d
                self.assertEqual(system_routes.resolve_dl_script(), fallback)
            finally:
                system_routes.DL_SCRIPT, system_routes.HERE = old_script, old_here


if __name__ == "__main__":
    unittest.main()
