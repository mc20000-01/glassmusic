"""Cheap repeat reads for embedded cover art."""
import os
import sys
import unittest
from types import SimpleNamespace
from unittest.mock import patch

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "src"))

from routes import library_routes  # noqa: E402


class CoverCacheTests(unittest.TestCase):
    def test_repeat_reads_reuse_the_same_sleeve(self):
        tid = 987654
        stat = SimpleNamespace(st_mtime_ns=123, st_size=456)
        with patch.object(library_routes, "_track_path", return_value=None), \
                patch.object(library_routes, "read_cover",
                             return_value=(b"art", "image/jpeg")) as read:
            first = library_routes._cover_bytes(tid, stat)
            second = library_routes._cover_bytes(tid, stat)
        self.assertEqual(first, (b"art", "image/jpeg"))
        self.assertEqual(second, first)
        read.assert_called_once()

    def test_replaced_file_gets_a_fresh_cache_key(self):
        tid = 987655
        changed = SimpleNamespace(st_mtime_ns=789, st_size=456)
        with patch.object(library_routes, "_track_path", return_value=None), \
                patch.object(library_routes, "read_cover",
                             return_value=(b"new", "image/png")) as read:
            library_routes._cover_bytes(tid, SimpleNamespace(st_mtime_ns=123, st_size=456))
            library_routes._cover_bytes(tid, changed)
        self.assertEqual(read.call_count, 2)


if __name__ == "__main__":
    unittest.main()
