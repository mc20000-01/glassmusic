"""Offline checks for interim scans used by the request worker."""
import os
import sys
import tempfile
import types
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "src"))

import database  # noqa: E402
import library_scan  # noqa: E402


class ScanLibraryTests(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.old_music = library_scan.MUSIC_DIR
        self.old_enrich = library_scan.queue_enrich
        self.old_module = sys.modules.get("dedupe_library")
        library_scan.MUSIC_DIR = self._tmp.name

    def tearDown(self):
        library_scan.MUSIC_DIR = self.old_music
        library_scan.queue_enrich = self.old_enrich
        if self.old_module is not None:
            sys.modules["dedupe_library"] = self.old_module
        else:
            sys.modules.pop("dedupe_library", None)
        self._tmp.cleanup()

    def _track_calls(self):
        calls = []
        sys.modules["dedupe_library"] = types.SimpleNamespace(
            run=lambda **kwargs: calls.append("dedupe"))
        library_scan.queue_enrich = lambda conn: calls.append("enrich")
        return calls

    def _conn(self):
        conn = database._connect()
        database.ensure_schema(conn)
        return conn

    def test_interim_scan_does_not_wait_for_a_running_scan(self):
        calls = self._track_calls()
        conn = self._conn()
        library_scan.scan_lock.acquire()
        try:
            result = library_scan.scan_library(
                conn, dedupe=False, enrich=False, wait=False)
        finally:
            library_scan.scan_lock.release()
        self.assertFalse(result)
        self.assertEqual(calls, [])

    def test_interim_scan_skips_dedupe_and_enrich(self):
        calls = self._track_calls()
        library_scan.scan_library(self._conn(), dedupe=False, enrich=False)
        self.assertEqual(calls, [])

    def test_full_scan_runs_dedupe_and_enrich(self):
        calls = self._track_calls()
        library_scan.scan_library(self._conn(), dedupe=True, enrich=True)
        self.assertEqual(calls, ["dedupe", "enrich"])


if __name__ == "__main__":
    unittest.main()
