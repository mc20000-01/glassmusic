"""Root-base hosted UI: safe /assets route, SPA deep links and SW cache.

The hosted bundle is built with base `/` so it matches Tauri desktop/mobile.
`/static/ui/...` stays served for previews and older cached shells.
"""
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "src"))

from glassmusic import app  # noqa: E402


class RootUiAssetsTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(prefix="root-ui-")
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.ui = self.root / "ui"
        (self.ui / "assets").mkdir(parents=True)
        (self.ui / "index.html").write_text(
            '<!doctype html><div id="app"></div>'
            '<script type="module" src="/assets/index-abc123.js"></script>',
            encoding="utf-8",
        )
        (self.ui / "assets" / "index-abc123.js").write_text(
            "console.log('glassmusic');", encoding="utf-8"
        )
        (self.ui / "assets" / "style-abc123.css").write_text(
            "body{color:#fff}", encoding="utf-8"
        )
        secret = self.root / "secret.txt"
        secret.write_text("do-not-serve", encoding="utf-8")
        try:
            os.symlink(secret, self.ui / "assets" / "escape.js")
        except OSError:
            pass
        self.patch = mock.patch("glassmusic.UI_DIR", str(self.ui))
        self.patch.start()
        self.addCleanup(self.patch.stop)
        self.client = app.test_client()

    def test_root_and_deep_links_serve_root_base_shell(self):
        for route in (
            "/", "/videos", "/settings", "/artist/artist%3A%3AExample",
            "/following", "/lyrics", "/prev", "/prev/", "/prev/admin",
            "/prev/videos", "/prev/settings",
        ):
            with self.subTest(route=route):
                resp = self.client.get(route)
                self.assertEqual(resp.status_code, 200)
                body = resp.get_data(as_text=True)
                self.assertIn("/assets/index-abc123.js", body)
                self.assertNotIn("/static/ui/assets/", body)
                self.assertIn("no-cache", resp.headers.get("Cache-Control", ""))

    def test_prev_mirror_routes_keep_preview_artifacts(self):
        with tempfile.TemporaryDirectory(prefix="prev-mirror-") as tmp:
            prev = Path(tmp) / "prev"
            (prev / "web").mkdir(parents=True)
            (prev / "web" / "index.html").write_text("preview web", encoding="utf-8")
            (prev / "android").mkdir(parents=True)
            (prev / "android" / "index.html").write_text("preview android", encoding="utf-8")
            with mock.patch("glassmusic.PREV_DIR", str(prev)):
                # /prev/web redirects to the live root shell so it stays in
                # lockstep with the main site (same Tauri-port client build).
                resp = self.client.get("/prev/web/")
                self.assertEqual(resp.status_code, 302)
                self.assertEqual(resp.headers.get("Location"), "/")
                # Android preview artifacts stay served from /prev/android.
                resp = self.client.get("/prev/android/")
                self.assertEqual(resp.status_code, 200)
                self.assertIn("preview android", resp.get_data(as_text=True))
                resp = self.client.get("/prev/admin")
                self.assertEqual(resp.status_code, 200)
                self.assertIn("/assets/index-abc123.js", resp.get_data(as_text=True))

    def test_assets_route_serves_files_with_immutable_cache(self):
        js = self.client.get("/assets/index-abc123.js")
        self.assertEqual(js.status_code, 200)
        self.assertEqual(js.get_data(as_text=True), "console.log('glassmusic');")
        self.assertIn("javascript", js.headers.get("Content-Type", ""))
        self.assertEqual(
            js.headers.get("Cache-Control"),
            "public, max-age=31536000, immutable",
        )

        css = self.client.get("/assets/style-abc123.css")
        self.assertEqual(css.status_code, 200)
        self.assertIn("text/css", css.headers.get("Content-Type", ""))

    def test_assets_route_rejects_missing_and_traversal_paths(self):
        for path in (
            "/assets/nope.js",
            "/assets/%2e%2e/secret.txt",
            "/assets/..%2fsecret.txt",
            "/assets/escape.js",
        ):
            with self.subTest(path=path):
                resp = self.client.get(path)
                self.assertEqual(resp.status_code, 404)
                self.assertNotIn("do-not-serve", resp.get_data(as_text=True))

    def test_legacy_static_prefix_still_works(self):
        self.assertEqual(app.static_url_path, "/static")
        resp = self.client.get("/static/sw.js")
        self.assertEqual(resp.status_code, 200)
        self.assertIn("glassmusic-shell-", resp.get_data(as_text=True))


class RootUiBuildContractTests(unittest.TestCase):
    def test_build_script_emits_root_base_bundle(self):
        script = (ROOT / "scripts" / "build_ui.sh").read_text(encoding="utf-8")
        self.assertIn("TAURI_BUILD=1 npm run build", script)

    def test_spa_scope_excludes_assets_and_keeps_videos(self):
        scope = (ROOT / "ui" / "src" / "common" / "routeScope.ts").read_text(encoding="utf-8")
        self.assertIn('"/assets"', scope)
        self.assertIn('"/video-cache"', scope)

    def test_service_worker_caches_assets_and_bumped_shell(self):
        sw = (ROOT / "web" / "sw.js").read_text(encoding="utf-8")
        self.assertIn('glassmusic-shell-v26', sw)
        self.assertIn('url.pathname.startsWith("/assets/")', sw)
        self.assertIn("|videos", sw)

    def test_playwright_uses_root_base(self):
        config = (ROOT / "ui" / "playwright.config.ts").read_text(encoding="utf-8")
        fixtures = (ROOT / "ui" / "e2e" / "fixtures.ts").read_text(encoding="utf-8")
        self.assertIn('url: "http://127.0.0.1:4173/"', config)
        self.assertIn("TAURI_BUILD=1 npm run preview", config)
        self.assertIn('page.goto("/",', fixtures)
        self.assertNotIn('page.goto("/static/ui/"', fixtures)


if __name__ == "__main__":
    unittest.main()
