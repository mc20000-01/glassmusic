"""CI preview artifacts for /prev/: sync, safe zip extraction and routing."""
import hashlib
import io
import os
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

import github_builds  # noqa: E402


def _zip_bytes(files: dict[str, bytes | str]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for name, data in files.items():
            zf.writestr(name, data)
    return buf.getvalue()


class ExtractWebPreviewTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(prefix="preview-sync-")
        self.addCleanup(tmp.cleanup)
        self.tmp = Path(tmp.name)

    def test_extracts_build_and_replaces_existing_copy(self):
        dest = self.tmp / "web"
        dest.mkdir()
        (dest / "index.html").write_text("old", encoding="utf-8")
        zip_path = self.tmp / "web.zip"
        zip_path.write_bytes(_zip_bytes({
            "index.html": "<html>new</html>",
            "assets/app-1.js": "console.log(1)",
        }))
        self.assertTrue(github_builds.extract_web_preview(str(zip_path), str(dest)))
        self.assertIn("new", (dest / "index.html").read_text(encoding="utf-8"))
        self.assertEqual("console.log(1)", (dest / "assets/app-1.js").read_text(encoding="utf-8"))
        leftovers = [p.name for p in self.tmp.iterdir() if p.name.startswith(".web-preview-")]
        self.assertEqual([], leftovers)

    def test_rejects_path_traversal_and_keeps_existing_build(self):
        dest = self.tmp / "web"
        dest.mkdir()
        (dest / "index.html").write_text("keep", encoding="utf-8")
        zip_path = self.tmp / "evil.zip"
        zip_path.write_bytes(_zip_bytes({
            "index.html": "evil",
            "../escape.txt": "bad",
        }))
        self.assertFalse(github_builds.extract_web_preview(str(zip_path), str(dest)))
        self.assertFalse((self.tmp / "escape.txt").exists())
        self.assertEqual("keep", (dest / "index.html").read_text(encoding="utf-8"))

    def test_rejects_archive_without_index(self):
        zip_path = self.tmp / "noindex.zip"
        zip_path.write_bytes(_zip_bytes({"assets/app.js": "x"}))
        dest = self.tmp / "web"
        self.assertFalse(github_builds.extract_web_preview(str(zip_path), str(dest)))
        self.assertFalse(dest.exists())


class SyncPreviewsTests(unittest.TestCase):
    def test_installs_manifest_apk_and_web_then_skips_fresh_assets(self):
        with tempfile.TemporaryDirectory(prefix="preview-install-") as tmp:
            root = Path(tmp)
            preview_dir = root / ".artifacts"
            apk_bytes = b"apk-bytes"
            manifest = b'{"commit": "abc1234", "android_version": "4.4.1"}\n'
            web_zip = _zip_bytes({
                "index.html": "<html>preview</html>",
                "assets/app.js": "console.log(1)",
            })
            sources = {
                "glassmusic-preview-android.apk": (root / "src.apk", apk_bytes),
                "preview.json": (root / "src.json", manifest),
                "glassmusic-preview-web.zip": (root / "src.zip", web_zip),
            }
            for path, data in sources.values():
                path.write_bytes(data)
            assets = [
                {
                    "name": name,
                    "url": f"https://example.invalid/{name}",
                    "size": len(data),
                    "digest": hashlib.sha256(data).hexdigest(),
                }
                for name, (path, data) in sources.items()
            ]
            downloads = []

            def fake_download(asset, directory=None):
                downloads.append(asset["name"])
                fd, temp = tempfile.mkstemp(prefix="preview-test-", dir=directory)
                with os.fdopen(fd, "wb") as fh:
                    fh.write(sources[asset["name"]][0].read_bytes())
                return temp

            main_android = root / "apps-android"
            main_ui = root / "web-ui"
            with mock.patch.object(github_builds, "PREVIEW_DIR", str(preview_dir)), \
                    mock.patch.object(github_builds, "MAIN_ANDROID_DIR", str(main_android)), \
                    mock.patch.object(github_builds, "MAIN_UI_DIR", str(main_ui)), \
                    mock.patch.object(github_builds, "preview_assets", return_value=assets), \
                    mock.patch.object(github_builds, "_download_to_temp", side_effect=fake_download):
                self.assertEqual(3, github_builds.sync_previews())
                self.assertEqual(3, len(downloads))
                self.assertEqual(3, github_builds.sync_previews())
                self.assertEqual(3, len(downloads))

            self.assertEqual(apk_bytes, (preview_dir / "android" / "glassmusic-preview.apk").read_bytes())
            self.assertEqual(manifest, (preview_dir / "preview.json").read_bytes())
            self.assertIn("preview", (preview_dir / "web" / "index.html").read_text(encoding="utf-8"))
            self.assertTrue((preview_dir / "web" / "assets" / "app.js").is_file())
            # The preview APK becomes the main Android download, and the
            # preview web build becomes the root UI.
            self.assertEqual(apk_bytes, (main_android / "mainbuild.apk").read_bytes())
            self.assertEqual(apk_bytes, (main_android / "glassmusic-4.4.1.apk").read_bytes())
            self.assertIn("preview", (main_ui / "index.html").read_text(encoding="utf-8"))
            self.assertTrue((main_ui / "assets" / "app.js").is_file())

    def test_promoted_preview_web_is_reinstalled_after_local_rebuild(self):
        with tempfile.TemporaryDirectory(prefix="preview-main-") as tmp:
            root = Path(tmp)
            preview_dir = root / ".artifacts"
            main_ui = root / "web-ui"
            main_ui.mkdir()
            (main_ui / "index.html").write_text("old local build", encoding="utf-8")
            web_zip = _zip_bytes({"index.html": "<html>preview</html>"})
            zip_path = root / "src.zip"
            zip_path.write_bytes(web_zip)
            asset = {
                "name": "glassmusic-preview-web.zip",
                "url": "https://example.invalid/glassmusic-preview-web.zip",
                "size": len(web_zip),
                "digest": hashlib.sha256(web_zip).hexdigest(),
            }
            def fake_download(asset, directory=None):
                fd, temp = tempfile.mkstemp(prefix="preview-test-", dir=directory)
                with os.fdopen(fd, "wb") as fh:
                    fh.write(web_zip)
                return temp

            with mock.patch.object(github_builds, "PREVIEW_DIR", str(preview_dir)), \
                    mock.patch.object(github_builds, "MAIN_UI_DIR", str(main_ui)), \
                    mock.patch.object(github_builds, "_download_to_temp",
                                      side_effect=fake_download):
                self.assertTrue(github_builds._download_web_preview(asset))
            self.assertIn("preview", (main_ui / "index.html").read_text(encoding="utf-8"))


class PreviewRouteTests(unittest.TestCase):
    def test_prev_web_redirects_to_root_shell_and_keeps_artifact_assets(self):
        from glassmusic import app
        with tempfile.TemporaryDirectory(prefix="preview-route-") as tmp:
            prev = Path(tmp) / "prev"
            (prev / "web").mkdir(parents=True)
            (prev / "web" / "index.html").write_text("tracked redirect", encoding="utf-8")
            (prev / "android").mkdir()
            (prev / "android" / "index.html").write_text("android landing", encoding="utf-8")
            artifacts = prev / ".artifacts"
            (artifacts / "web" / "assets").mkdir(parents=True)
            (artifacts / "web" / "index.html").write_text("preview web", encoding="utf-8")
            (artifacts / "web" / "assets" / "app.js").write_text("console.log(1)", encoding="utf-8")
            (artifacts / "android").mkdir(parents=True)
            (artifacts / "android" / "glassmusic-preview.apk").write_bytes(b"apk")
            with mock.patch("glassmusic.PREV_DIR", str(prev)), app.test_client() as client:
                resp = client.get("/prev/web/")
                self.assertEqual(302, resp.status_code)
                self.assertEqual("/", resp.headers.get("Location"))

                resp = client.get("/prev/web/settings?x=1")
                self.assertEqual(302, resp.status_code)
                self.assertEqual("/settings?x=1", resp.headers.get("Location"))

                # Artifact assets remain servable for cached preview bundles.
                resp = client.get("/prev/web/assets/app.js")
                self.assertEqual(200, resp.status_code)
                self.assertEqual(b"console.log(1)", resp.data)

                resp = client.get("/prev/android/")
                self.assertEqual(200, resp.status_code)
                self.assertIn("android landing", resp.get_data(as_text=True))
                resp = client.get("/prev/android/glassmusic-preview.apk")
                self.assertEqual(200, resp.status_code)
                self.assertEqual(b"apk", resp.data)
                self.assertEqual(404, client.get("/prev/../etc/passwd").status_code)

    def test_prev_web_redirects_when_no_artifacts(self):
        from glassmusic import app
        with tempfile.TemporaryDirectory(prefix="preview-fallback-") as tmp:
            prev = Path(tmp) / "prev"
            (prev / "web").mkdir(parents=True)
            (prev / "web" / "index.html").write_text("tracked redirect", encoding="utf-8")
            with mock.patch("glassmusic.PREV_DIR", str(prev)), app.test_client() as client:
                resp = client.get("/prev/web/")
                self.assertEqual(302, resp.status_code)
                self.assertEqual("/", resp.headers.get("Location"))


if __name__ == "__main__":
    unittest.main()
