"""Desktop build registry and Tauri release-asset mapping (offline)."""
import os
import sys
import tempfile
import unittest
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "src"))

import builds  # noqa: E402
import github_builds  # noqa: E402


def _asset(name):
    return {
        "name": name,
        "url": f"https://example.invalid/{name}",
        "size": 16,
        "digest": "ab" * 32,
        "created": "2026-12-21T00:00:00Z",
    }


TAURI_ASSETS = [
    _asset("glassmusic-4.4.0.apk"),
    _asset("glassmusic-android-native-4.4.0.apk"),
    _asset("glassmusic-ios-simulator-4.4.0.app.zip"),
    _asset("glassmusic-ios-native-simulator-4.4.0.app.zip"),
    _asset("glassmusic-tauri-linux-4.4.0.deb"),
    _asset("glassmusic-tauri-linux-4.4.0.AppImage"),
    _asset("glassmusic-tauri-macos-4.4.0.dmg"),
    _asset("glassmusic-tauri-macos-4.4.0.app.zip"),
    _asset("glassmusic-tauri-windows-4.4.0-setup.exe"),
    _asset("glassmusic-desktop_4.4.0_all.deb"),
    _asset("glassmusic-x86_64.AppImage"),
    _asset("glassmusic-macos-4.4.0.app.zip"),
    _asset("glassmusic-4.4.0.dmg"),
    _asset("glassmusic-windows-4.4.0.zip"),
]


class RegistryOrderTests(unittest.TestCase):
    def test_version_is_read_from_tauri_artifact_names(self):
        cases = {
            "glassmusic-tauri-linux-4.4.0.deb": "4.4.0",
            "glassmusic-tauri-linux-4.4.0.AppImage": "4.4.0",
            "glassmusic-tauri-macos-4.4.0.dmg": "4.4.0",
            "glassmusic-tauri-macos-4.4.0.app.zip": "4.4.0",
            "glassmusic-tauri-windows-4.4.0-setup.exe": "4.4.0",
            "glassmusic-x86_64.AppImage": None,
        }
        for name, expected in cases.items():
            self.assertEqual(expected, builds._version_from_filename(name), name)

    def test_tauri_desktop_kinds_come_before_qt_fallbacks(self):
        kinds = list(builds.BUILDS)
        tauri = [kind for kind in kinds if kind.startswith("tauri-")]
        self.assertEqual(
            ["tauri-linux-appimage", "tauri-linux-deb", "tauri-macos",
             "tauri-macos-dmg", "tauri-windows"],
            tauri,
        )
        last_tauri = max(kinds.index(kind) for kind in tauri)
        first_qt = min(kinds.index(kind) for kind in
                       ("linux-appimage", "linux-deb", "macos", "macos-dmg",
                        "windows", "windows-zip"))
        self.assertLess(last_tauri, first_qt)
        self.assertIn("Qt fallback", builds.BUILDS["linux-appimage"]["label"])

    def test_tauri_mobile_is_default_and_native_is_fallback(self):
        for kind in ("android", "ios"):
            self.assertIn("Ported Tauri", builds.BUILDS[kind]["hint"], kind)
        for kind in ("android-native", "ios-native"):
            self.assertIn("native fallback", builds.BUILDS[kind]["label"], kind)
            self.assertIn("fallback", builds.BUILDS[kind]["hint"], kind)
        kinds = list(builds.BUILDS)
        self.assertLess(kinds.index("android"), kinds.index("android-native"))
        self.assertLess(kinds.index("ios"), kinds.index("ios-native"))

    def test_describe_lists_versioned_tauri_builds_as_default(self):
        names = (
            "glassmusic-tauri-linux-4.4.0.deb",
            "glassmusic-tauri-linux-4.4.0.AppImage",
            "glassmusic-tauri-macos-4.4.0.dmg",
            "glassmusic-tauri-macos-4.4.0.app.zip",
            "glassmusic-tauri-windows-4.4.0-setup.exe",
        )
        with tempfile.TemporaryDirectory(prefix="builds-registry-") as root:
            tmp = os.path.join(root, "tauri")
            os.makedirs(tmp)
            for name in names:
                with open(os.path.join(tmp, name), "wb") as fh:
                    fh.write(b"fixture")
            table = {
                kind: dict(spec, dir=tmp)
                for kind, spec in builds.BUILDS.items()
                if kind.startswith("tauri-")
            }
            with mock.patch.object(builds, "BUILDS", table), \
                    mock.patch.object(github_builds, "assets", return_value=[]):
                for kind, filename in (
                    ("tauri-linux-deb", "glassmusic-tauri-linux-4.4.0.deb"),
                    ("tauri-linux-appimage", "glassmusic-tauri-linux-4.4.0.AppImage"),
                    ("tauri-macos", "glassmusic-tauri-macos-4.4.0.app.zip"),
                    ("tauri-macos-dmg", "glassmusic-tauri-macos-4.4.0.dmg"),
                    ("tauri-windows", "glassmusic-tauri-windows-4.4.0-setup.exe"),
                ):
                    row = builds.describe(kind)
                    self.assertTrue(row["available"], kind)
                    self.assertEqual(filename, row["file"])
                    self.assertEqual("4.4.0", row["version"])
                    self.assertTrue(row["url"].startswith("/apps/tauri/"))
                    self.assertIn("Default desktop client", row["hint"])


class ReleaseAssetMappingTests(unittest.TestCase):
    def test_kind_for_separates_tauri_from_qt_desktop(self):
        cases = {
            "glassmusic-4.4.0.apk": "android",
            "glassmusic-android-native-4.4.0.apk": "android-native",
            "glassmusic-ios-simulator-4.4.0.app.zip": "ios",
            "glassmusic-ios-native-simulator-4.4.0.app.zip": "ios-native",
            "glassmusic-tauri-linux-4.4.0.deb": "tauri-linux-deb",
            "glassmusic-tauri-linux-4.4.0.AppImage": "tauri-linux-appimage",
            "glassmusic-tauri-macos-4.4.0.dmg": "tauri-macos-dmg",
            "glassmusic-tauri-macos-4.4.0.app.zip": "tauri-macos",
            "glassmusic-tauri-windows-4.4.0-setup.exe": "tauri-windows",
            "glassmusic-desktop_4.4.0_all.deb": "linux-deb",
            "glassmusic-x86_64.AppImage": "linux-appimage",
            "glassmusic-macos-4.4.0.app.zip": "macos",
            "glassmusic-4.4.0.dmg": "macos-dmg",
            "glassmusic-windows-4.4.0.zip": "windows",
        }
        for name, kind in cases.items():
            self.assertEqual(kind, github_builds.kind_for(name), name)

    def test_stable_and_versioned_tauri_paths_resolve(self):
        with mock.patch.object(github_builds, "assets", return_value=TAURI_ASSETS):
            cases = {
                "tauri/glassmusic-x86_64.AppImage": "glassmusic-tauri-linux-4.4.0.AppImage",
                "tauri/mainbuild.deb": "glassmusic-tauri-linux-4.4.0.deb",
                "tauri/mainbuild.dmg": "glassmusic-tauri-macos-4.4.0.dmg",
                "tauri/mainbuild.zip": "glassmusic-tauri-macos-4.4.0.app.zip",
                "tauri/mainbuild-setup.exe": "glassmusic-tauri-windows-4.4.0-setup.exe",
                "tauri/glassmusic-tauri-linux-4.4.0.deb": "glassmusic-tauri-linux-4.4.0.deb",
            }
            for path, expected in cases.items():
                asset = github_builds.match_path(path)
                self.assertIsNotNone(asset, path)
                self.assertEqual(expected, asset["name"], path)
            self.assertIsNone(
                github_builds.match_path("tauri/glassmusic-tauri-linux-9.9.9.deb")
            )
            # Qt fallback paths still resolve to the Qt artifacts.
            fallback = github_builds.match_path("linux/mainbuild.deb")
            self.assertEqual("glassmusic-desktop_4.4.0_all.deb", fallback["name"])
            self.assertEqual(
                "glassmusic-4.4.0.apk",
                github_builds.match_path("android/mainbuild.apk")["name"],
            )
            self.assertEqual(
                "glassmusic-android-native-4.4.0.apk",
                github_builds.match_path("android-native/mainbuild.apk")["name"],
            )
            self.assertEqual(
                "glassmusic-ios-simulator-4.4.0.app.zip",
                github_builds.match_path("ios/mainbuild.zip")["name"],
            )
            self.assertEqual(
                "glassmusic-ios-native-simulator-4.4.0.app.zip",
                github_builds.match_path("ios-native/mainbuild.zip")["name"],
            )

    def test_destinations_stage_tauri_files_under_apps_tauri(self):
        with mock.patch.object(github_builds, "assets", return_value=TAURI_ASSETS):
            for asset in TAURI_ASSETS:
                kind = github_builds.kind_for(asset["name"])
                if not kind or not kind.startswith("tauri-"):
                    continue
                dests = github_builds.destinations(asset)
                self.assertTrue(
                    dests[0].endswith(os.path.join("apps", "tauri", asset["name"])),
                    dests,
                )
                self.assertTrue(
                    all(os.path.dirname(path).endswith(os.path.join("apps", "tauri"))
                        for path in dests)
                )
                self.assertIn(
                    os.path.join(github_builds.APPS, "tauri",
                                 github_builds.ASSETS[kind][1]),
                    dests,
                )
            for asset in TAURI_ASSETS:
                kind = github_builds.kind_for(asset["name"])
                if kind not in ("android-native", "ios-native"):
                    continue
                folder = kind
                dests = github_builds.destinations(asset)
                self.assertTrue(
                    all(os.path.dirname(path).endswith(os.path.join("apps", folder))
                        for path in dests),
                    dests,
                )


if __name__ == "__main__":
    unittest.main()
