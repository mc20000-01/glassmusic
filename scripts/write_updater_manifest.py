#!/usr/bin/env python3
"""Write the signed Tauri updater `latest.json` from built desktop artifacts.

Tauri's bundler emits a minisign `.sig` next to every updater artifact when
`TAURI_SIGNING_PRIVATE_KEY` is set. This script collects those signatures into
the static manifest consumed by tauri-plugin-updater, mapping each file to the
platform target keys the updater queries. The plugin verifies signatures with
the public key embedded in `tauri.conf.json`; the private key never leaves the
build environment or the repository secret.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_REPO = os.environ.get("GITHUB_REPOSITORY", "mc20000-01/glassmusic")

# Each signed artifact can serve one or more updater target keys. The more
# specific `<os>-<arch>-<installer>` keys are tried before `<os>-<arch>`.
TARGETS: list[tuple[re.Pattern[str], list[str]]] = [
    (re.compile(r"^glassmusic-tauri-linux-(?P<v>\d+\.\d+\.\d+)\.AppImage$"),
     ["linux-x86_64-appimage", "linux-x86_64"]),
    (re.compile(r"^glassmusic-tauri-linux-(?P<v>\d+\.\d+\.\d+)\.deb$"),
     ["linux-x86_64-deb"]),
    (re.compile(r"^glassmusic-tauri-macos-(?P<v>\d+\.\d+\.\d+)\.app\.tar\.gz$"),
     ["darwin-aarch64-app", "darwin-aarch64"]),
    (re.compile(r"^glassmusic-tauri-windows-(?P<v>\d+\.\d+\.\d+)-setup\.exe$"),
     ["windows-x86_64-nsis", "windows-x86_64"]),
]


def build_manifest(builds: Path, version: str, repo: str) -> dict:
    platforms: dict[str, dict[str, str]] = {}
    base = f"https://github.com/{repo}/releases/latest/download"
    for sig in sorted(builds.glob("*.sig")):
        name = sig.name[:-len(".sig")]
        signature = sig.read_text(encoding="utf-8").strip()
        if not signature:
            raise SystemExit(f"empty signature file: {sig}")
        keys = []
        for pattern, targets in TARGETS:
            match = pattern.match(name)
            if match:
                if match.group("v") != version:
                    raise SystemExit(f"signature version mismatch: {sig} vs {version}")
                keys = targets
                break
        if not keys:
            continue
        for key in keys:
            # Prefer an installer-specific entry (e.g. .deb) over the generic
            # fallback only when the generic key is not already set by AppImage.
            if key in platforms and key.endswith(("x86_64", "aarch64")):
                continue
            platforms[key] = {
                "url": f"{base}/{name}",
                "signature": signature,
            }
    for os_name in ("linux", "darwin", "windows"):
        if not any(key.startswith(os_name + "-") for key in platforms):
            raise SystemExit(f"no signed updater artifact for {os_name} in {builds}")
    return {
        "version": version,
        "pub_date": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "notes": f"glassmusic {version}",
        "platforms": platforms,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--builds", type=Path, default=ROOT / "builds")
    parser.add_argument("--version", default="")
    parser.add_argument("--repo", default=DEFAULT_REPO)
    parser.add_argument("--output", type=Path, default=None)
    args = parser.parse_args()
    version = args.version
    if not version:
        match = re.search(
            r'^FALLBACK_VERSION\s*=\s*"([^"]+)"',
            (ROOT / "app/linux/glassmusic_linux/version.py").read_text(encoding="utf-8"),
            flags=re.M,
        )
        if not match:
            raise SystemExit("could not read FALLBACK_VERSION")
        version = match.group(1)
    manifest = build_manifest(args.builds, version, args.repo)
    out = args.output or (args.builds / "latest.json")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {out} ({len(manifest['platforms'])} platforms)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
