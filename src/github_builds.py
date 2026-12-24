"""Public build fallback from the rolling GitHub Release.

A self-hosted server does not have to compile every client. When a local
artifact is missing, this module downloads the exact bytes from the public
`latest` release into apps/ so /api/builds, /apps/... and /downloads keep
working. Immutable `v<version>` releases are for history only; this fallback
never reads them. Local builds still win until the next sync; GitHub is the
fallback and the source of truth for a fresh install.
"""
from __future__ import annotations

import hashlib
import json
import logging
import os
import re
import shutil
import stat
import tempfile
import threading
import time
import urllib.error
import urllib.request
import zipfile
from datetime import datetime, timezone
from url_safety import require_https as _require_https

from config import PROJECT_DIR

REPO = os.environ.get("GLASSMUSIC_GITHUB_REPO", "mc20000-01/glassmusic").strip("/")
RELEASE = f"https://api.github.com/repos/{REPO}/releases/latest"
DOWNLOADS = f"https://github.com/{REPO}/releases/download/latest"
APPS = os.path.join(PROJECT_DIR, "apps")
# CI publishes the in-progress web/Android builds to a rolling prerelease named
# "preview"; the server mirrors them into web/prev/.artifacts/ for /prev/.
PREVIEW_RELEASE = f"https://api.github.com/repos/{REPO}/releases/tags/preview"
PREVIEW_DIR = os.path.join(PROJECT_DIR, "web", "prev", ".artifacts")
PREVIEW_WEB = "glassmusic-preview-web.zip"
PREVIEW_APK = "glassmusic-preview-android.apk"
PREVIEW_MANIFEST = "preview.json"
# Preview builds are also promoted to be the main apps: the preview APK becomes
# the main Android download and the preview web bundle replaces the root UI.
MAIN_ANDROID_DIR = os.path.join(APPS, "android")
MAIN_UI_DIR = os.path.join(PROJECT_DIR, "web", "ui")
CACHE_SECONDS = 300
SYNC_SECONDS = 600
UA = "glassmusic-selfhost/1.0"

_log = logging.getLogger(__name__)
_lock = threading.RLock()
_cached: tuple[float, list[dict]] | None = None
_preview_cached: tuple[float, list[dict]] | None = None
_sync_started = False

# Asset name -> directory inside apps/ and the stable alias every API points at.
ASSETS: dict[str, tuple[str, str]] = {
    "android": ("android", "mainbuild.apk"),
    "ios": ("ios", "mainbuild.zip"),
    "linux-appimage": ("linux", "glassmusic-x86_64.AppImage"),
    "linux-deb": ("linux", "mainbuild.deb"),
    "macos": ("macos", "mainbuild.zip"),
    "macos-dmg": ("macos", "mainbuild.dmg"),
    "windows": ("windows", "mainbuild.zip"),
    "windows-zip": ("windows", "mainbuild.zip"),
    "linux-source": ("linux", "glassmusic-linux-source.zip"),
    "tauri-linux-appimage": ("tauri", "glassmusic-x86_64.AppImage"),
    "tauri-linux-deb": ("tauri", "mainbuild.deb"),
    "tauri-macos": ("tauri", "mainbuild.zip"),
    "tauri-macos-dmg": ("tauri", "mainbuild.dmg"),
    "tauri-windows": ("tauri", "mainbuild-setup.exe"),
    "android-native": ("android-native", "mainbuild.apk"),
    "ios-native": ("ios-native", "mainbuild.zip"),
}

# Both brands match: released and cached artifacts predate the rename, and a
# server that still holds old files must keep serving them.
_PREFIX = r"^(?:glassmusic|glassmusic)-"
_APK = re.compile(_PREFIX + r"\d[\w.-]*\.apk$", re.I)
_IOS_ZIP = re.compile(_PREFIX + r"ios-simulator-.+\.app\.zip$", re.I)
_APPIMAGE = re.compile(_PREFIX + r"x86_64\.AppImage$", re.I)
_DEB = re.compile(r"^glassmusic-desktop_.+_all\.deb$", re.I)
_MACOS_ZIP = re.compile(_PREFIX + r"macos-.+\.zip$", re.I)
_MACOS_DMG = re.compile(r"^(?:glassmusic|glassmusic)-.+\.dmg$", re.I)
_WINDOWS_ZIP = re.compile(_PREFIX + r"windows-.+\.zip$", re.I)
_SOURCE_ZIP = re.compile(_PREFIX + r"linux-source\.zip$", re.I)
# Tauri desktop assets use their own prefix so the fallback never mixes them
# with the Qt desktop files that share the Linux/macOS/Windows extensions.
_TAURI_LINUX_DEB = re.compile(_PREFIX + r"tauri-linux-.+\.deb$", re.I)
_TAURI_LINUX_APPIMAGE = re.compile(_PREFIX + r"tauri-linux-.+\.AppImage$", re.I)
_TAURI_MACOS_ZIP = re.compile(_PREFIX + r"tauri-macos-.+\.app\.zip$", re.I)
_TAURI_MACOS_DMG = re.compile(_PREFIX + r"tauri-macos-.+\.dmg$", re.I)
_TAURI_WINDOWS = re.compile(_PREFIX + r"tauri-windows-.+-setup\.exe$", re.I)
# Native mobile fallback artifacts sit beside the Tauri mobile downloads.
_ANDROID_NATIVE = re.compile(_PREFIX + r"android-native-\d[\w.-]*\.apk$", re.I)
_IOS_NATIVE_ZIP = re.compile(_PREFIX + r"ios-native-simulator-.+\.app\.zip$", re.I)


def _request(url: str, timeout: int = 20, accept: str = "application/json") -> bytes:
    _require_https(url)
    req = urllib.request.Request(
        url,
        headers={"User-Agent": UA, "Accept": accept},
    )
    # _require_https() above guarantees an https URL with a host.
    with urllib.request.urlopen(req, timeout=timeout) as resp:  # nosec B310
        return resp.read()


def _release_rows(raw: dict) -> list[dict]:
    base = f"https://github.com/{REPO}/releases/download"
    rows = []
    for a in raw.get("assets", []):
        name = str(a.get("name") or "")
        digest = str(a.get("digest") or "")
        rows.append({
            "name": name,
            "url": str(a.get("browser_download_url") or f"{base}/{name}"),
            "size": int(a.get("size") or 0),
            "digest": digest.split(":", 1)[-1] if digest.startswith("sha256:") else digest,
            "created": str(a.get("created_at") or a.get("updated_at") or ""),
        })
    return rows


def assets(force: bool = False) -> list[dict]:
    """Assets on the public latest release; cached briefly and failure-tolerant."""
    global _cached
    with _lock:
        now = time.monotonic()
        if not force and _cached and now - _cached[0] < CACHE_SECONDS:
            return _cached[1]
    try:
        raw = json.loads(_request(RELEASE, timeout=15).decode("utf-8"))
        rows = _release_rows(raw)
        with _lock:
            _cached = (time.monotonic(), rows)
        return rows
    except (OSError, ValueError, urllib.error.HTTPError) as exc:
        _log.warning("GitHub release lookup failed: %s", exc)
        with _lock:
            return _cached[1] if _cached else []


def preview_assets(force: bool = False) -> list[dict]:
    """Assets on the rolling CI preview prerelease; failure-tolerant."""
    global _preview_cached
    with _lock:
        now = time.monotonic()
        if not force and _preview_cached and now - _preview_cached[0] < CACHE_SECONDS:
            return _preview_cached[1]
    try:
        raw = json.loads(_request(PREVIEW_RELEASE, timeout=15).decode("utf-8"))
        rows = _release_rows(raw)
        with _lock:
            _preview_cached = (time.monotonic(), rows)
        return rows
    except (OSError, ValueError, urllib.error.HTTPError) as exc:
        _log.warning("GitHub preview lookup failed: %s", exc)
        with _lock:
            return _preview_cached[1] if _preview_cached else []


def kind_for(name: str) -> str | None:
    if _ANDROID_NATIVE.match(name):
        return "android-native"
    if _IOS_NATIVE_ZIP.match(name):
        return "ios-native"
    if _TAURI_LINUX_DEB.match(name):
        return "tauri-linux-deb"
    if _TAURI_LINUX_APPIMAGE.match(name):
        return "tauri-linux-appimage"
    if _TAURI_MACOS_ZIP.match(name):
        return "tauri-macos"
    if _TAURI_MACOS_DMG.match(name):
        return "tauri-macos-dmg"
    if _TAURI_WINDOWS.match(name):
        return "tauri-windows"
    if _APK.match(name):
        return "android"
    if _IOS_ZIP.match(name):
        return "ios"
    if _APPIMAGE.match(name):
        return "linux-appimage"
    if _DEB.match(name):
        return "linux-deb"
    if _MACOS_ZIP.match(name):
        return "macos"
    if _MACOS_DMG.match(name):
        return "macos-dmg"
    if _WINDOWS_ZIP.match(name):
        return "windows"
    if _SOURCE_ZIP.match(name):
        return "linux-source"
    if name in ("README.md", "SHA256SUMS"):
        return "checksums"
    return None


def match(kind: str) -> dict | None:
    """Latest release asset for one build kind."""
    wanted = kind_for(kind) or kind
    for asset in assets():
        if kind_for(asset["name"]) == wanted:
            return asset
    return None


def match_path(rel: str) -> dict | None:
    """Find the release asset that satisfies a missing /apps/<path> request."""
    rel = rel.replace("\\", "/").strip("/")
    name = os.path.basename(rel)
    folder = os.path.dirname(rel).lower()
    kind = None
    if folder == "tauri":
        lower = name.lower()
        if lower.endswith(".appimage"):
            kind = "tauri-linux-appimage"
        elif lower.endswith(".deb"):
            kind = "tauri-linux-deb"
        elif lower.endswith(".dmg"):
            kind = "tauri-macos-dmg"
        elif lower.endswith(".zip"):
            kind = "tauri-macos"
        elif lower.endswith(".exe"):
            kind = "tauri-windows"
    if kind is None and folder == "android-native" and name.lower().endswith(".apk"):
        kind = "android-native"
    if kind is None and folder == "ios-native" and name.lower().endswith(".zip"):
        kind = "ios-native"
    if kind is None:
        kind = kind_for(name)
    if kind is None:
        if name in ("mainbuild.apk",) or re.match(r"^mainbuild-[0-9a-f]{16}\.apk$", name):
            kind = "android"
        elif name == "mainbuild.zip" and folder == "ios":
            kind = "ios"
        elif name.lower().endswith(".appimage"):
            kind = "linux-appimage"
        elif name.lower().endswith(".deb"):
            kind = "linux-deb"
        elif name.lower().endswith(".dmg"):
            kind = "macos-dmg"
        elif name == "mainbuild.zip" and folder == "macos":
            kind = "macos"
        elif name == "mainbuild.zip" and folder == "windows":
            kind = "windows"
        elif name == "mainbuild.zip" and folder == "linux":
            kind = "linux-source"
    if not kind:
        return None
    # A requested versioned filename must not be answered with another version.
    versioned = (
        _APK.match(name) or _IOS_ZIP.match(name) or _MACOS_ZIP.match(name)
        or _WINDOWS_ZIP.match(name) or _MACOS_DMG.match(name) or _DEB.match(name)
        or _TAURI_LINUX_DEB.match(name) or _TAURI_LINUX_APPIMAGE.match(name)
        or _TAURI_MACOS_ZIP.match(name) or _TAURI_MACOS_DMG.match(name)
        or _TAURI_WINDOWS.match(name)
        or _ANDROID_NATIVE.match(name) or _IOS_NATIVE_ZIP.match(name)
    )
    for asset in assets():
        if kind_for(asset["name"]) != kind:
            continue
        if versioned and asset["name"] != name:
            continue
        return asset
    return None


def destinations(asset: dict) -> list[str]:
    """Local files that should contain these exact bytes."""
    name = asset["name"]
    kind = kind_for(name)
    if not kind or kind == "checksums":
        folder = "android" if name.endswith(".apk") else "linux"
        return [os.path.join(APPS, folder, name)]
    folder, stable = ASSETS[kind]
    paths = [os.path.join(APPS, folder, name)]
    if stable != name:
        paths.append(os.path.join(APPS, folder, stable))
    digest = asset.get("digest") or ""
    if re.fullmatch(r"[0-9a-f]{16,64}", digest):
        ext = os.path.splitext(name)[1]
        paths.append(os.path.join(APPS, folder, f"mainbuild-{digest[:16]}{ext}"))
    return list(dict.fromkeys(paths))


def _sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def _fresh(path: str, asset: dict) -> bool:
    if not os.path.isfile(path):
        return False
    if asset.get("size") and os.path.getsize(path) != asset["size"]:
        return False
    digest = asset.get("digest") or ""
    return bool(digest) and _sha256(path) == digest


def download(asset: dict, force: bool = False) -> bool:
    """Download one release asset into apps/, verifying GitHub's sha256."""
    target = destinations(asset)[0]
    os.makedirs(os.path.dirname(target), exist_ok=True)
    with _lock:
        if not force and _fresh(target, asset):
            return True
        # The server's background sync and a maintainer's pull script can run
        # at the same time. Unique temp files stop one process from deleting or
        # renaming another's half-written download.
        suffix = f".download.{os.getpid()}.{threading.get_ident()}"
        temp = target + suffix
        temps = [temp]
        try:
            url = _require_https(asset["url"])
            req = urllib.request.Request(
                url, headers={"User-Agent": UA, "Accept": "application/octet-stream"}
            )
            # _require_https() above guarantees an https asset URL.
            with urllib.request.urlopen(req, timeout=180) as resp, open(temp, "wb") as fh:  # nosec B310
                shutil.copyfileobj(resp, fh, 1024 * 1024)
            digest = asset.get("digest") or ""
            if digest and _sha256(temp) != digest:
                raise ValueError(f"checksum mismatch for {asset['name']}")
            os.replace(temp, target)
            for extra in destinations(asset)[1:]:
                os.makedirs(os.path.dirname(extra), exist_ok=True)
                tmp = extra + suffix
                temps.append(tmp)
                shutil.copyfile(target, tmp)
                os.replace(tmp, extra)
            _log.info("pulled %s from GitHub Release", asset["name"])
            return True
        except (OSError, ValueError, urllib.error.HTTPError) as exc:
            _log.warning("could not pull %s: %s", asset["name"], exc)
            for path in temps:
                try:
                    if os.path.exists(path):
                        os.remove(path)
                except OSError:
                    pass
            return False


def ensure(kind: str) -> bool:
    asset = match(kind)
    return bool(asset and download(asset))


def ensure_path(rel: str) -> bool:
    asset = match_path(rel)
    return bool(asset and download(asset))


def _within(root: str, path: str) -> bool:
    return path == root or path.startswith(root + os.sep)


def _download_to_temp(asset: dict, directory: str | None = None) -> str | None:
    """Fetch one release asset to a temp file, verifying its sha256.

    Files are staged in `directory` when given so a later os.replace() cannot
    fail with EXDEV when /tmp lives on another filesystem.
    """
    temp = ""
    try:
        url = _require_https(asset["url"])
        if directory:
            os.makedirs(directory, exist_ok=True)
        fd, temp = tempfile.mkstemp(prefix="glassmusic-preview-", suffix=".part", dir=directory)
        with os.fdopen(fd, "wb") as fh, urllib.request.urlopen(  # nosec B310
            urllib.request.Request(
                url, headers={"User-Agent": UA, "Accept": "application/octet-stream"}
            ),
            timeout=180,
        ) as resp:
            shutil.copyfileobj(resp, fh, 1024 * 1024)
        digest = asset.get("digest") or ""
        if digest and _sha256(temp) != digest:
            raise ValueError(f"checksum mismatch for {asset['name']}")
        return temp
    except (OSError, ValueError, urllib.error.HTTPError) as exc:
        _log.warning("could not pull preview %s: %s", asset.get("name", "asset"), exc)
        if temp:
            try:
                os.remove(temp)
            except OSError:
                pass
        return None


def extract_web_preview(zip_path: str, dest: str) -> bool:
    """Unpack the CI web preview zip into dest, replacing it atomically.

    Rejects absolute paths, path traversal and symlinks so a malformed archive
    cannot write outside the preview directory.
    """
    dest = os.path.abspath(dest)
    parent = os.path.dirname(dest)
    try:
        os.makedirs(parent, exist_ok=True)
        staging = tempfile.mkdtemp(prefix=".web-preview-", dir=parent)
    except OSError as exc:
        _log.warning("could not stage preview web build: %s", exc)
        return False
    try:
        entries = []
        with zipfile.ZipFile(zip_path) as zf:
            for info in zf.infolist():
                if info.is_dir():
                    continue
                if stat.S_ISLNK(info.external_attr >> 16):
                    raise ValueError("symlink in preview archive")
                rel = os.path.normpath(info.filename.replace("\\", "/"))
                if rel in (".", "") or rel.startswith("..") or os.path.isabs(rel):
                    raise ValueError(f"unsafe path in preview archive: {info.filename}")
                target = os.path.realpath(os.path.join(staging, rel))
                if not _within(staging, target):
                    raise ValueError(f"unsafe path in preview archive: {info.filename}")
                entries.append((info, target))
            for info, target in entries:
                os.makedirs(os.path.dirname(target), exist_ok=True)
                with zf.open(info) as src, open(target, "wb") as dst:
                    shutil.copyfileobj(src, dst)
        if not os.path.isfile(os.path.join(staging, "index.html")):
            raise ValueError("preview archive has no index.html")
        backup = None
        try:
            if os.path.exists(dest):
                backup = f"{dest}.old.{os.getpid()}.{threading.get_ident()}"
                os.replace(dest, backup)
            os.replace(staging, dest)
        except OSError:
            if backup and not os.path.exists(dest):
                try:
                    os.replace(backup, dest)
                except OSError:
                    pass
            raise
        if backup:
            shutil.rmtree(backup, ignore_errors=True)
        return True
    except (OSError, ValueError, zipfile.BadZipFile) as exc:
        _log.warning("could not extract preview web build: %s", exc)
        shutil.rmtree(staging, ignore_errors=True)
        return False


def _download_preview_file(asset: dict, target: str, force: bool = False) -> bool:
    os.makedirs(os.path.dirname(target), exist_ok=True)
    with _lock:
        if not force and _fresh(target, asset):
            return True
        temp = _download_to_temp(asset, os.path.dirname(target))
        if not temp:
            return False
        try:
            os.replace(temp, target)
            _log.info("pulled preview %s from GitHub Release", asset["name"])
            return True
        except OSError as exc:
            _log.warning("could not install preview %s: %s", asset["name"], exc)
            return False
        finally:
            try:
                if os.path.exists(temp):
                    os.remove(temp)
            except OSError:
                pass


def _marker_matches(marker: str, digest: str) -> bool:
    if not digest:
        return False
    try:
        with open(marker, encoding="utf-8") as fh:
            return fh.read().strip() == digest
    except OSError:
        return False


def _write_marker(marker: str, digest: str) -> None:
    if not digest:
        return
    try:
        os.makedirs(os.path.dirname(marker), exist_ok=True)
        with open(marker, "w", encoding="utf-8") as fh:
            fh.write(digest)
    except OSError:
        pass


def _main_web_fresh(digest: str) -> bool:
    return (
        _marker_matches(os.path.join(PREVIEW_DIR, "main-web.digest"), digest)
        and os.path.isfile(os.path.join(MAIN_UI_DIR, "index.html"))
    )


def _preview_android_version() -> str | None:
    """Android version from the synced preview manifest, when it is valid."""
    path = os.path.join(PREVIEW_DIR, PREVIEW_MANIFEST)
    try:
        with open(path, encoding="utf-8") as fh:
            version = str(json.load(fh).get("android_version") or "")
    except (OSError, ValueError, AttributeError):
        return None
    version = version.strip()
    if re.fullmatch(r"\d+(?:\.\d+){1,3}", version):
        return version
    return None


def _promote_preview_apk(asset: dict) -> bool:
    """Copy the preview APK to the main Android download slots.

    Writes both the stable `mainbuild.apk` alias and the versioned
    `glassmusic-<version>.apk` name, so /api/builds, /get and /downloads
    advertise the preview build as the main Android app.
    """
    source = os.path.join(PREVIEW_DIR, "android", "glassmusic-preview.apk")
    if not os.path.isfile(source):
        return False
    digest = asset.get("digest") or ""
    version = _preview_android_version()
    targets = [os.path.join(MAIN_ANDROID_DIR, "mainbuild.apk")]
    if version:
        targets.append(os.path.join(MAIN_ANDROID_DIR, f"glassmusic-{version}.apk"))
    if digest and _marker_matches(os.path.join(PREVIEW_DIR, "android.digest"), digest):
        if all(os.path.isfile(t) for t in targets):
            return True
    try:
        os.makedirs(MAIN_ANDROID_DIR, exist_ok=True)
        for target in targets:
            temp = f"{target}.promote.{os.getpid()}.{threading.get_ident()}"
            shutil.copyfile(source, temp)
            os.replace(temp, target)
    except OSError as exc:
        _log.warning("could not promote preview APK: %s", exc)
        return False
    _write_marker(os.path.join(PREVIEW_DIR, "android.digest"), digest)
    _log.info("promoted preview APK as main Android build")
    return True


def _download_web_preview(asset: dict, force: bool = False) -> bool:
    dest = os.path.join(PREVIEW_DIR, "web")
    marker = os.path.join(PREVIEW_DIR, "web.digest")
    digest = asset.get("digest") or ""
    with _lock:
        if (
            not force
            and digest
            and os.path.isfile(os.path.join(dest, "index.html"))
            and _marker_matches(marker, digest)
            and _main_web_fresh(digest)
        ):
            return True
        os.makedirs(PREVIEW_DIR, exist_ok=True)
        temp = _download_to_temp(asset, PREVIEW_DIR)
        if not temp:
            return False
        try:
            if not extract_web_preview(temp, dest):
                return False
            _write_marker(marker, digest)
            # The preview web build is the main site UI: publish it at the root
            # slots (web/ui) so `/` serves the CI build of main.
            if not _main_web_fresh(digest):
                if not extract_web_preview(temp, MAIN_UI_DIR):
                    _log.warning("could not promote preview web build as main UI")
                else:
                    _write_marker(os.path.join(PREVIEW_DIR, "main-web.digest"), digest)
                    _log.info("promoted preview web build as main UI")
            _log.info("pulled preview %s from GitHub Release", asset["name"])
            return True
        except OSError as exc:
            _log.warning("could not install preview %s: %s", asset["name"], exc)
            return False
        finally:
            try:
                if os.path.exists(temp):
                    os.remove(temp)
            except OSError:
                pass


def sync_previews(force: bool = False) -> int:
    """Pull the CI web/Android preview artifacts served under /prev/."""
    count = 0
    by_name = {a["name"]: a for a in preview_assets(force=force)}
    manifest = by_name.get(PREVIEW_MANIFEST)
    if manifest and _download_preview_file(
        manifest, os.path.join(PREVIEW_DIR, PREVIEW_MANIFEST), force=force
    ):
        count += 1
    apk = by_name.get(PREVIEW_APK)
    if apk and _download_preview_file(
        apk, os.path.join(PREVIEW_DIR, "android", "glassmusic-preview.apk"), force=force
    ):
        count += 1
        _promote_preview_apk(apk)
    web = by_name.get(PREVIEW_WEB)
    if web and _download_web_preview(web, force=force):
        count += 1
    return count


def sync(force: bool = False) -> int:
    """Pull every public client into apps/ and the previews into web/prev/."""
    count = 0
    for asset in assets(force=force):
        if not kind_for(asset["name"]):
            continue
        if download(asset, force=force):
            count += 1
    try:
        count += sync_previews(force=force)
    except Exception:
        _log.exception("GitHub preview sync failed")
    return count


def start_sync() -> None:
    """Background refresh, so a fresh server fills itself without a build."""
    global _sync_started
    with _lock:
        if _sync_started:
            return
        _sync_started = True

    def loop():
        while True:
            try:
                sync()
            except Exception:
                _log.exception("GitHub build sync failed")
            time.sleep(SYNC_SECONDS)

    threading.Thread(target=loop, name="github-build-sync", daemon=True).start()


def built_stamp(asset: dict) -> str:
    raw = asset.get("created") or ""
    try:
        when = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        return when.astimezone(timezone.utc).strftime("%d %b %Y")
    except ValueError:
        return "GitHub Release"
