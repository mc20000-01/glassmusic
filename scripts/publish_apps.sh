#!/usr/bin/env bash
# Publish built clients to /apps/... on the server.
#
# Three names land for each build, all the same bytes:
#   mainbuild.apk               stable link, always the newest
#   glassmusic-<version>.apk    readable, survives in the folder
#   mainbuild-<hash>.apk        content-addressed, safe to cache forever
# The web app reads /api/builds, which appends ?v=<digest> so an edge cache
# can never hand out yesterday's file.
#
# The ported Tauri APK is published to apps/android/ (the default Android
# download); the native Jetpack Compose APK goes to apps/android-native/
# (fallback). Either may be absent in a local build.
set -euo pipefail
cd "$(dirname "$0")/.."

mkdir -p apps/android apps/android-native apps/linux

android_dir=gui/android
gradle_file="$android_dir/app/build.gradle.kts"

if [ ! -f "$gradle_file" ]; then
  echo "missing $gradle_file" >&2
  exit 1
fi

version=$(grep -oP 'versionName\s*=\s*"\K[^"]+' "$gradle_file" | head -1)
if [ -z "$version" ]; then
  echo "could not read versionName from $gradle_file" >&2
  exit 1
fi

native_apk="$android_dir/app/build/outputs/apk/release/app-release.apk"
tauri_apk=$(find app/tauri/src-tauri/gen/android/app/build/outputs/apk \
  -type f -name '*-release.apk' ! -name '*unsigned*' 2>/dev/null | head -n 1 || true)

if [ ! -f "$tauri_apk" ] && [ ! -f "$native_apk" ]; then
  echo "no Tauri or native release APK found — build one first" >&2
  exit 1
fi

# Never publish a stale or differently signed APK under a new version name.
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$PWD/.toolchain/sdk}}"
aapt=$(find "$sdk/build-tools" -type f -name aapt 2>/dev/null | sort -V | tail -n 1 || true)
apksigner=$(find "$sdk/build-tools" -type f -name apksigner 2>/dev/null | sort -V | tail -n 1 || true)
if [ -z "$aapt" ] || [ -z "$apksigner" ]; then
  echo "Android build tools not found under $sdk (set ANDROID_HOME)" >&2
  exit 1
fi

publish_apk() {
  local apk=$1 dest=$2 name=$3 label=$4
  if [ -z "$apk" ] || [ ! -f "$apk" ]; then
    echo "no $label APK found — skipping apps/$dest"
    return 0
  fi
  local badging apk_version signer hash
  badging=$("$aapt" dump badging "$apk" || true)
  apk_version=$(grep -m1 -o "versionName='[^']*'" <<<"$badging" | cut -d"'" -f2 || true)
  if [ "$apk_version" != "$version" ]; then
    echo "refusing to publish $apk: embedded version '$apk_version' != Gradle version '$version'" >&2
    exit 1
  fi
  signer=$("$apksigner" verify --print-certs "$apk" | tr '[:upper:]' '[:lower:]' || true)
  local expected=0b0fd0fa35ff712901d42cab215d5e3cb706daef57bffa7ebef61cacda1dc4ce
  if ! grep -q "$expected" <<<"$signer"; then
    echo "refusing to publish $apk: unexpected signer certificate" >&2
    exit 1
  fi
  hash=$(sha256sum "$apk" | cut -c1-16)
  mkdir -p "apps/$dest"
  cp "$apk" "apps/$dest/mainbuild.apk"
  cp "$apk" "apps/$dest/${name}-${version}.apk"
  cp "$apk" "apps/$dest/mainbuild-${hash}.apk"
  printf 'published apps/%s/mainbuild.apk  (%s, v%s, %s)\n' \
    "$dest" "$(du -h "apps/$dest/mainbuild.apk" | cut -f1)" "$version" "$hash"
}

publish_apk "$tauri_apk" android "glassmusic" "Tauri"
publish_apk "$native_apk" android-native "glassmusic-android-native" "native"

# Keep the publish folder from turning into a museum: the ten newest
# hash-named builds and the current + one previous version stay.
newest() {
  # Retention applies only to the published apps/ folder, never to builds/.
  find "$1" -maxdepth 1 -type f -name "$2" -printf '%T@ %p\n' 2>/dev/null \
    | sort -nr | tail -n "+$3" | cut -d' ' -f2- | xargs -r rm -f
}
for dir in apps/android apps/android-native; do
  newest "$dir" 'mainbuild-*.apk' 11
  newest "$dir" 'glassmusic*.apk' 3
  # Pre-rename copies are superseded by the glassmusic-named ones.
  find "$dir" -maxdepth 1 -type f -name 'glassmusic-*.apk' -delete 2>/dev/null || true
done

if [ -d app/linux ]; then
  python3 - <<'PY'
import pathlib, zipfile
root = pathlib.Path("app")
out = pathlib.Path("apps/linux/mainbuild.zip")
out.parent.mkdir(parents=True, exist_ok=True)
skip = {".venv", "__pycache__", ".mypy_cache", ".pytest_cache", ".git"}
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for p in sorted((root / "linux").rglob("*")):
        if p.is_file() and not any(part in skip for part in p.parts):
            z.write(p, p.relative_to(root))
print(f"published apps/linux/mainbuild.zip ({out.stat().st_size} bytes)")
PY
fi

./scripts/collect_builds.sh
