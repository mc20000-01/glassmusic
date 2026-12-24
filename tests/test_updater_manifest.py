"""Offline tests for the signed Tauri updater `latest.json` generator."""
import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
_spec = importlib.util.spec_from_file_location(
    "write_updater_manifest", ROOT / "scripts" / "write_updater_manifest.py"
)
mod = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(mod)


class UpdaterManifestTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(prefix="updater-manifest-")
        self.addCleanup(tmp.cleanup)
        self.builds = Path(tmp.name)

    def _sig(self, name, body="dW50cnVzdGVkIGNvbW1lbnQ6IHNpZ25hdHVyZQ=="):
        (self.builds / f"{name}.sig").write_text(body + "\n", encoding="utf-8")

    def test_maps_signed_desktop_artifacts_to_updater_targets(self):
        self._sig("glassmusic-tauri-linux-4.4.1.AppImage")
        self._sig("glassmusic-tauri-linux-4.4.1.deb")
        self._sig("glassmusic-tauri-macos-4.4.1.app.tar.gz")
        self._sig("glassmusic-tauri-windows-4.4.1-setup.exe")
        self._sig("glassmusic-tauri-windows-4.4.1.msi")  # unsigned-by-us extra ignored

        manifest = mod.build_manifest(self.builds, "4.4.1", "mc20000-01/glassmusic")
        self.assertEqual("4.4.1", manifest["version"])
        platforms = manifest["platforms"]
        base = "https://github.com/mc20000-01/glassmusic/releases/latest/download"
        self.assertEqual(
            f"{base}/glassmusic-tauri-linux-4.4.1.AppImage",
            platforms["linux-x86_64"]["url"],
        )
        self.assertEqual(
            f"{base}/glassmusic-tauri-macos-4.4.1.app.tar.gz",
            platforms["darwin-aarch64"]["url"],
        )
        self.assertEqual(
            f"{base}/glassmusic-tauri-windows-4.4.1-setup.exe",
            platforms["windows-x86_64"]["url"],
        )
        self.assertEqual(
            "dW50cnVzdGVkIGNvbW1lbnQ6IHNpZ25hdHVyZQ==",
            platforms["windows-x86_64"]["signature"],
        )

    def test_rejects_missing_platform_or_version_mismatch(self):
        self._sig("glassmusic-tauri-linux-4.4.1.AppImage")
        with self.assertRaises(SystemExit):
            mod.build_manifest(self.builds, "4.4.1", "mc20000-01/glassmusic")
        self._sig("glassmusic-tauri-macos-4.4.0.app.tar.gz")
        with self.assertRaises(SystemExit):
            mod.build_manifest(self.builds, "4.4.1", "mc20000-01/glassmusic")


if __name__ == "__main__":
    unittest.main()
