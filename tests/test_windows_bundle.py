"""Regression checks for the frozen Windows client.

The bundle bug was a launcher that imported ``glassmusic_linux.cli`` while the
PyInstaller command only collected package data. These checks keep the explicit
module flags in ``build.ps1`` and verify the Windows data locations.
"""
import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(ROOT / "app" / "linux"))

from glassmusic_linux import paths  # noqa: E402


class WindowsBundleTests(unittest.TestCase):
    def test_build_script_bundles_the_shared_client(self):
        text = (ROOT / "app" / "windows" / "build.ps1").read_text("utf-8")
        self.assertIn('--paths "$Linux"', text)
        self.assertIn("--hidden-import glassmusic_linux.cli", text)
        self.assertIn("--collect-submodules glassmusic_linux", text)
        self.assertIn("--collect-data glassmusic_linux", text)

    def test_build_script_smoke_tests_the_frozen_exe(self):
        text = (ROOT / "app" / "windows" / "build.ps1").read_text("utf-8")
        self.assertIn('if ($LASTEXITCODE -ne 0) { throw "PyInstaller failed', text)
        self.assertIn('$env:QT_QPA_PLATFORM = "offscreen"', text)
        self.assertIn(r'& "dist\glassmusic\glassmusic.exe" --selftest', text)
        self.assertIn("Failed to execute script", text)
        self.assertIn("$SmokeCode -ne 0", text)

    def test_windows_locations_use_appdata(self):
        with patch.object(sys, "platform", "win32"), patch.dict(
            os.environ,
            {"APPDATA": "C:/Users/mc/AppData/Roaming",
             "LOCALAPPDATA": "C:/Users/mc/AppData/Local"},
        ):
            self.assertEqual(
                paths.settings_file().as_posix(),
                "C:/Users/mc/AppData/Roaming/glassmusic/glassmusic-desktop.ini",
            )
            self.assertEqual(
                paths.audio_cache_dir().as_posix(),
                "C:/Users/mc/AppData/Local/glassmusic/audio",
            )

    def test_unix_locations_keep_xdg(self):
        with patch.object(sys, "platform", "linux"), patch.dict(
            os.environ,
            {"XDG_CONFIG_HOME": "/tmp/xdg-config", "XDG_CACHE_HOME": "/tmp/xdg-cache"},
        ):
            self.assertEqual(
                paths.settings_file(),
                Path("/tmp/xdg-config/glassmusic/glassmusic-desktop.conf"),
            )
            self.assertEqual(
                paths.audio_cache_dir(), Path("/tmp/xdg-cache/glassmusic/audio")
            )


if __name__ == "__main__":
    unittest.main()
