"""Offline checks for the downloader's fast-client fallbacks."""
import os
import sys
import unittest
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "src"))

import yt_playlist_to_mp3 as yt  # noqa: E402


class FastClientFallbackTests(unittest.TestCase):
    def test_format_unavailable_matches_sabr_image_only_errors(self):
        for message in (
            "ERROR: [youtube] x: Requested format is not available.",
            "ERROR: Only images are available for download.",
            "ERROR: No video formats found!",
        ):
            self.assertTrue(yt._is_format_unavailable(RuntimeError(message)), message)
        self.assertFalse(yt._is_format_unavailable(RuntimeError("HTTP Error 403")))

    def test_listing_retries_without_fast_client(self):
        calls = []

        class FakeYDL:
            def __init__(self, opts):
                self.opts = opts
                calls.append(opts)

            def __enter__(self):
                return self

            def __exit__(self, *exc):
                return False

            def extract_info(self, url, download=False):
                if self.opts.get("extractor_args"):
                    raise yt.yt_dlp.utils.DownloadError(
                        "ERROR: [youtube] x: Requested format is not available."
                    )
                return {
                    "title": "Test playlist",
                    "entries": [{"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"}],
                }

        with mock.patch.object(yt.yt_dlp, "YoutubeDL", FakeYDL):
            rows = yt.list_playlist_entries(
                "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                max_retries=2,
                fast_client=True,
            )
        self.assertEqual(len(rows), 1)
        self.assertEqual(len(calls), 2)
        self.assertIn("extractor_args", calls[0])
        self.assertNotIn("extractor_args", calls[1])


if __name__ == "__main__":
    unittest.main()
