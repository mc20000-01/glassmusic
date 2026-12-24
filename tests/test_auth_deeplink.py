"""Offline tests for the Tauri glassmusic://oauth session hand-off."""
import sys
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "src"))

from glassmusic import app  # noqa: E402


class AuthDeeplinkTests(unittest.TestCase):
    def setUp(self):
        app.config["SECRET_KEY"] = "deeplink-test-secret"
        self.client = app.test_client()

    def test_valid_token_establishes_session_and_redirects_to_app(self):
        with mock.patch("routes.auth_routes.resolve_device_token", return_value=42) as resolve:
            resp = self.client.get("/api/auth/deeplink?token=mcd_validtoken123")
        self.assertEqual(302, resp.status_code)
        self.assertEqual("/", resp.headers.get("Location"))
        self.assertEqual("no-store", resp.headers.get("Cache-Control"))
        resolve.assert_called_once()
        self.assertEqual("mcd_validtoken123", resolve.call_args[0][1])
        with self.client.session_transaction() as sess:
            self.assertEqual(42, sess.get("uid"))
            self.assertTrue(sess.get("_permanent"))

    def test_invalid_or_missing_token_is_rejected_without_a_session(self):
        for url in ("/api/auth/deeplink", "/api/auth/deeplink?token=mcd_expired"):
            with self.subTest(url=url), mock.patch(
                "routes.auth_routes.resolve_device_token", return_value=None
            ):
                resp = self.client.get(url)
            self.assertEqual(401, resp.status_code)
            self.assertEqual("no-store", resp.headers.get("Cache-Control"))
            with self.client.session_transaction() as sess:
                self.assertNotIn("uid", sess)


if __name__ == "__main__":
    unittest.main()
