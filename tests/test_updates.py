"""Version comparison, platform selection and download-page URL tests."""
from __future__ import annotations

import os
import unittest
from unittest.mock import patch

os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")

from glassmusic_linux.models import BuildInfo  # noqa: E402
from glassmusic_linux import updates  # noqa: E402


def build(**changes) -> BuildInfo:
    values = dict(kind="windows-zip", label="Windows", name="glassmusic for Windows",
                  available=True, file="glassmusic-windows-4.2.0.zip",
                  version="4.2.0", url="/apps/windows/glassmusic-windows-4.2.0.zip",
                  bytes=0)
    values.update(changes)
    return BuildInfo(**values)


class VersionTests(unittest.TestCase):
    def test_dotted_versions_only(self) -> None:
        self.assertEqual((4, 1, 0), updates.version_tuple("4.1.0"))
        self.assertEqual((), updates.version_tuple("x86_64"))
        self.assertEqual((), updates.version_tuple(""))

    def test_newer_requires_a_real_dotted_version(self) -> None:
        self.assertTrue(updates.is_newer("4.2.0", "4.1.0"))
        self.assertTrue(updates.is_newer("4.1.1", "4.1.0"))
        self.assertFalse(updates.is_newer("4.1.0", "4.1.0"))
        self.assertFalse(updates.is_newer("4.0.9", "4.1.0"))
        self.assertFalse(updates.is_newer("x86_64", "4.1.0"))


class SelectionTests(unittest.TestCase):
    def test_platform_preference(self) -> None:
        self.assertEqual(("tauri-macos-dmg", "tauri-macos", "macos-dmg", "macos"),
                         updates.platform_kinds("Darwin"))
        self.assertEqual(("tauri-windows", "windows-zip", "windows"),
                         updates.platform_kinds("Windows"))
        with patch.dict(os.environ, {}, clear=True):
            self.assertEqual(("tauri-linux-deb", "tauri-linux-appimage",
                              "linux-deb", "linux-appimage"),
                             updates.platform_kinds("Linux"))
        with patch.dict(os.environ, {"APPIMAGE": "/tmp/glassmusic.AppImage"}):
            self.assertEqual(("tauri-linux-appimage", "tauri-linux-deb",
                              "linux-appimage", "linux-deb"),
                             updates.platform_kinds("Linux"))

    def test_tauri_build_wins_over_qt_fallback(self) -> None:
        rows = [
            build(kind="linux-deb", version="4.4.0", url="/apps/linux/qt.deb"),
            build(kind="tauri-linux-deb", version="4.4.0",
                  file="glassmusic-tauri-linux-4.4.0.deb",
                  url="/apps/tauri/glassmusic-tauri-linux-4.4.0.deb"),
        ]
        found = updates.find_update(rows, "4.3.7", system="Linux")
        self.assertIsNotNone(found)
        self.assertEqual("tauri-linux-deb", found.kind)
        self.assertEqual("/apps/tauri/glassmusic-tauri-linux-4.4.0.deb", found.url)

    def test_finds_newest_platform_build_and_skips_unversioned(self) -> None:
        rows = [
            build(kind="android", version="9.9.9"),
            build(kind="linux-appimage", version="", file="glassmusic-x86_64.AppImage"),
            build(kind="linux-deb", version="4.2.0", url="/apps/linux/a.deb"),
            build(kind="linux-deb", version="4.1.0", url="/apps/linux/old.deb"),
        ]
        found = updates.find_update(rows, "4.1.0", system="Linux")
        self.assertEqual("4.2.0", found.version)
        self.assertEqual("/apps/linux/a.deb", found.url)

    def test_no_update_when_everything_is_current(self) -> None:
        rows = [build(version="4.1.0"), build(kind="android", version="9.0.0")]
        self.assertIsNone(updates.find_update(rows, "4.1.0", system="Windows"))


class DownloadPageTests(unittest.TestCase):
    def test_points_at_the_public_page_not_an_artifact(self) -> None:
        self.assertEqual("https://glassmusic.example/downloads",
                         updates.download_page("https://glassmusic.example/"))
        self.assertEqual("http://localhost:8000/downloads",
                         updates.download_page("http://localhost:8000"))


if __name__ == "__main__":
    unittest.main()
