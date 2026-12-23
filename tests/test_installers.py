"""Offline checks for the Linux/macOS/Windows install and update scripts."""
from __future__ import annotations

import hashlib
import json
import os
import stat
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LINUX = ROOT / "scripts" / "install-linux.sh"
MACOS = ROOT / "scripts" / "install-macos.sh"
WINDOWS = ROOT / "scripts" / "install-windows.ps1"

RELEASE = {
    "tag_name": "latest",
    "assets": [
        {
            "name": "glassmusic-tauri-linux-4.4.0.AppImage",
            "browser_download_url": "https://github.com/mc20000-01/glassmusic/releases/download/latest/glassmusic-tauri-linux-4.4.0.AppImage",
        },
        {
            "name": "glassmusic-tauri-linux-4.4.0.deb",
            "browser_download_url": "https://github.com/mc20000-01/glassmusic/releases/download/latest/glassmusic-tauri-linux-4.4.0.deb",
        },
        {
            "name": "glassmusic-tauri-macos-4.4.0.dmg",
            "browser_download_url": "https://github.com/mc20000-01/glassmusic/releases/download/latest/glassmusic-tauri-macos-4.4.0.dmg",
        },
        {
            "name": "glassmusic-tauri-macos-4.4.0.app.zip",
            "browser_download_url": "https://github.com/mc20000-01/glassmusic/releases/download/latest/glassmusic-tauri-macos-4.4.0.app.zip",
        },
        {
            "name": "glassmusic-tauri-windows-4.4.0-setup.exe",
            "browser_download_url": "https://github.com/mc20000-01/glassmusic/releases/download/latest/glassmusic-tauri-windows-4.4.0-setup.exe",
        },
        {
            "name": "SHA256SUMS",
            "browser_download_url": "https://github.com/mc20000-01/glassmusic/releases/download/latest/SHA256SUMS",
        },
    ],
}


class InstallerTests(unittest.TestCase):
    def test_scripts_exist_and_are_executable(self):
        self.assertTrue(LINUX.is_file())
        self.assertTrue(MACOS.is_file())
        self.assertTrue(WINDOWS.is_file())
        for path in (LINUX, MACOS):
            self.assertTrue(os.stat(path).st_mode & stat.S_IXUSR, path)
            proc = subprocess.run(["bash", "-n", str(path)], capture_output=True, text=True)
            self.assertEqual(proc.returncode, 0, proc.stderr)

    def test_asset_selection_and_versions(self):
        with tempfile.TemporaryDirectory() as tmp:
            release = Path(tmp) / "release.json"
            release.write_text(json.dumps(RELEASE), encoding="utf-8")
            # Run with the fixture path as an argument to the sourced helper.
            proc = subprocess.run(
                [
                    "bash", "-c",
                    """
                    set -euo pipefail
                    source "$SCRIPT"
                    url=$(asset_url_from_json "$1" '/glassmusic-tauri-linux-[^/"]+\\.AppImage$')
                    echo "$url ${url##*/} $(version_from_asset "$url" 'glassmusic-tauri-linux-' '\\.AppImage')"
                    deb=$(asset_url_from_json "$1" '/glassmusic-tauri-linux-[^/"]+\\.deb$')
                    echo "$deb ${deb##*/} $(version_from_asset "$deb" 'glassmusic-tauri-linux-' '\\.deb')"
                    sums=$(asset_url_from_json "$1" '/SHA256SUMS$')
                    echo "$sums"
                    """,
                    "bash", str(release),
                ],
                cwd=ROOT,
                env={**os.environ, "SCRIPT": str(LINUX)},
                text=True,
                capture_output=True,
                check=True,
            )
            lines = proc.stdout.strip().splitlines()
            self.assertEqual(
                lines[0],
                "https://github.com/mc20000-01/glassmusic/releases/download/latest/glassmusic-tauri-linux-4.4.0.AppImage "
                "glassmusic-tauri-linux-4.4.0.AppImage 4.4.0",
            )
            self.assertIn("glassmusic-tauri-linux-4.4.0.deb 4.4.0", lines[1])
            self.assertTrue(lines[2].endswith("/SHA256SUMS"))

    def test_macos_asset_selection(self):
        with tempfile.TemporaryDirectory() as tmp:
            release = Path(tmp) / "release.json"
            release.write_text(json.dumps(RELEASE), encoding="utf-8")
            proc = subprocess.run(
                [
                    "bash", "-c",
                    """
                    set -euo pipefail
                    source "$SCRIPT"
                    dmg=$(asset_url_from_json "$1" '/glassmusic-tauri-macos-[^/"]+\\.dmg$')
                    echo "$(version_from_asset "$dmg" 'glassmusic-tauri-macos-' '\\.dmg')"
                    zip=$(asset_url_from_json "$1" '/glassmusic-tauri-macos-[^/"]+\\.app\\.zip$')
                    echo "$(version_from_asset "$zip" 'glassmusic-tauri-macos-' '\\.app\\.zip')"
                    """,
                    "bash", str(release),
                ],
                cwd=ROOT,
                env={**os.environ, "SCRIPT": str(MACOS)},
                text=True,
                capture_output=True,
                check=True,
            )
            self.assertEqual(proc.stdout.strip().splitlines(), ["4.4.0", "4.4.0"])

    def test_checksum_verification(self):
        with tempfile.TemporaryDirectory() as tmp:
            asset = Path(tmp) / "glassmusic-tauri-linux-4.4.0.AppImage"
            asset.write_bytes(b"fake release payload")
            digest = hashlib.sha256(asset.read_bytes()).hexdigest()
            sums = Path(tmp) / "SHA256SUMS"
            sums.write_text(f"{'0' * 64}  other-file\n{digest}  {asset.name}\n", encoding="utf-8")
            proc = subprocess.run(
                [
                    "bash", "-c",
                    """
                    set -euo pipefail
                    source "$SCRIPT"
                    echo "$(expected_from_sums "$1" "$2")"
                    verify_download "$3" "$2" "$1"
                    """,
                    "bash", str(sums), asset.name, str(asset),
                ],
                cwd=ROOT,
                env={**os.environ, "SCRIPT": str(LINUX)},
                text=True,
                capture_output=True,
                check=True,
            )
            self.assertEqual(proc.stdout.strip(), digest)
            bad = Path(tmp) / "bad"
            bad.write_bytes(b"tampered")
            proc = subprocess.run(
                ["bash", "-c", 'set -euo pipefail; source "$SCRIPT"; verify_download "$3" "$2" "$1"',
                 "bash", str(sums), asset.name, str(bad)],
                cwd=ROOT,
                env={**os.environ, "SCRIPT": str(LINUX)},
                text=True,
                capture_output=True,
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("checksum mismatch", proc.stderr)

    def test_windows_script_has_safety_checks(self):
        text = WINDOWS.read_text(encoding="utf-8")
        for needed in (
            "glassmusic-tauri-windows-",
            "SHA256SUMS",
            "Get-FileHash",
            "-Algorithm SHA256",
            "Start-Process",
            "'/S'",
            "DisplayVersion",
        ):
            self.assertIn(needed, text)


if __name__ == "__main__":
    unittest.main()
