"""One canonical API URL contract across the Python clients and server fallbacks."""
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "app", "linux"))
sys.path.insert(0, os.path.join(ROOT, "src"))

from glassmusic_linux import server_url  # noqa: E402
from glassmusic_linux.tui import DEFAULT_SERVER as TUI_DEFAULT  # noqa: E402
from config import DEFAULT_PUBLIC_URL  # noqa: E402
from music_activity.config import DEFAULT_PUBLIC_URL as ACTIVITY_DEFAULT  # noqa: E402


class ServerUrlTests(unittest.TestCase):
    def test_all_python_defaults_agree(self):
        expected = "https://glassmusic.sdisk.us"
        self.assertEqual(server_url.DEFAULT_SERVER, expected)
        self.assertEqual(TUI_DEFAULT, expected)
        self.assertEqual(DEFAULT_PUBLIC_URL, expected)
        self.assertEqual(ACTIVITY_DEFAULT, expected)

    def test_normalize_never_leaves_an_api_suffix(self):
        self.assertEqual(
            server_url.normalize_server_url("https://music.example.com/api/"),
            "https://music.example.com",
        )
        self.assertEqual(
            server_url.normalize_server_url("  http://192.168.1.20:8000/api  "),
            "http://192.168.1.20:8000",
        )
        self.assertEqual(server_url.normalize_server_url(""), "https://glassmusic.sdisk.us")

    def test_bare_hosts_pick_the_right_scheme(self):
        self.assertEqual(
            server_url.normalize_server_url("music.example.com:8000"),
            "https://music.example.com:8000",
        )
        self.assertEqual(
            server_url.normalize_server_url("192.168.1.20:8000"),
            "http://192.168.1.20:8000",
        )
        self.assertEqual(
            server_url.normalize_server_url("localhost:8000"),
            "http://localhost:8000",
        )

    def test_validation_rejects_remote_plaintext(self):
        self.assertEqual(server_url.validate_server_url("https://music.example.com"),
                         "https://music.example.com")
        for local in ("http://127.0.0.1:8000", "http://localhost:8000",
                      "http://192.168.1.20:8000", "http://box.local:8000"):
            with self.subTest(local=local):
                self.assertEqual(server_url.validate_server_url(local), local)
        for bad in ("http://music.example.com", "file:///etc/passwd", ""):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                server_url.validate_server_url(bad)

    def test_url_builders_do_not_double_the_api_prefix(self):
        base = "https://music.example.com/api"
        self.assertEqual(server_url.api_url(base, "/tracks"),
                         "https://music.example.com/api/tracks")
        self.assertEqual(server_url.web_url(base, "downloads"),
                         "https://music.example.com/downloads")


if __name__ == "__main__":
    unittest.main()
