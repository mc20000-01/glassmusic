#!/usr/bin/env bash
# Stage every current shippable client in the ignored ./builds folder.
#
#   ./scripts/collect_builds.sh
#
# Run by publish_apps.sh and by .github/workflows/release.yml, so the folder
# holds the same bytes that /api/builds and the GitHub Release serve. The
# staging folder is local only: no binary is tracked in git. Older copies may
# stay on disk for rollback, but SHA256SUMS lists only the current artifacts:
# that file is attached to the immutable release and must not describe files
# the release does not carry. After a publish, run write_release_manifest.py
# to regenerate the tracked text files from GitHub's asset digests.
set -euo pipefail
cd "$(dirname "$0")/.."

mkdir -p builds

android_dir=gui/android
gradle_file="$android_dir/app/build.gradle.kts"
apk="$android_dir/app/build/outputs/apk/release/app-release.apk"
android_version=$(grep -oP 'versionName\s*=\s*"\K[^"]+' "$gradle_file" | head -1 || true)
android_version=${android_version:-dev}
desktop_version=$(PYTHONPATH=app/linux python3 -c 'from glassmusic_linux.version import FALLBACK_VERSION; print(FALLBACK_VERSION)' 2>/dev/null || true)
desktop_version=${desktop_version:-0.0.0}

# Release output is the only thing that ships. A debug build must never be
# copied into a folder named after a release version.
if [ -f "$apk" ]; then
  sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$PWD/.toolchain/sdk}}"
  aapt=$(find "$sdk/build-tools" -type f -name aapt 2>/dev/null | sort -V | tail -n 1 || true)
  if [ -n "$aapt" ]; then
    badging=$("$aapt" dump badging "$apk" || true)
    apk_version=$(grep -m1 -o "versionName='[^']*'" <<<"$badging" | cut -d"'" -f2 || true)
    if [ "$apk_version" != "$android_version" ]; then
      echo "refusing to collect $apk: embedded version '$apk_version' != Gradle version '$android_version'" >&2
      exit 1
    fi
  fi
  cp "$apk" "builds/glassmusic-android-native-${android_version}.apk"
  echo "collected builds/glassmusic-android-native-${android_version}.apk"
else
  echo "no release APK at $apk (build gui/android with ./gradlew :app:assembleRelease)" >&2
fi

deb_src="apps/linux/glassmusic-desktop_${desktop_version}_all.deb"
if [ -f "$deb_src" ]; then
  find builds -maxdepth 1 -name 'glassmusic-desktop_*_all.deb' -delete
  cp "$deb_src" "builds/glassmusic-desktop_${desktop_version}_all.deb"
  echo "collected builds/glassmusic-desktop_${desktop_version}_all.deb"
else
  echo "no deb at $deb_src (run scripts/build_deb.sh first)" >&2
fi

if [ -f apps/linux/mainbuild.zip ]; then
  cp apps/linux/mainbuild.zip builds/glassmusic-linux-source.zip
  echo "collected builds/glassmusic-linux-source.zip"
fi

# CI builds a fresh AppImage directly into builds/ (build_appimage.sh). Only
# use a locally built copy at the repository root when CI did not make one.
if [ ! -f builds/glassmusic-x86_64.AppImage ] && [ -f glassmusic-x86_64.AppImage ]; then
  cp glassmusic-x86_64.AppImage builds/glassmusic-x86_64.AppImage
  echo "collected builds/glassmusic-x86_64.AppImage"
fi

(
  cd builds
  current_files=()
  for name in \
    "glassmusic-${android_version}.apk" \
    "glassmusic-android-native-${android_version}.apk" \
    "glassmusic-desktop_${desktop_version}_all.deb" \
    "glassmusic-x86_64.AppImage" \
    "glassmusic-linux-source.zip" \
    "glassmusic-macos-${desktop_version}.app.zip" \
    "glassmusic-${desktop_version}.dmg" \
    "glassmusic-windows-${desktop_version}.zip" \
    "glassmusic-ios-simulator-${desktop_version}.app.zip" \
    "glassmusic-ios-native-simulator-${desktop_version}.app.zip" \
    "glassmusic-tauri-linux-${desktop_version}.deb" \
    "glassmusic-tauri-linux-${desktop_version}.AppImage" \
    "glassmusic-tauri-macos-${desktop_version}.dmg" \
    "glassmusic-tauri-macos-${desktop_version}.app.zip" \
    "glassmusic-tauri-windows-${desktop_version}-setup.exe" \
    "glassmusic-tauri-macos-${desktop_version}.app.tar.gz" \
    "latest.json"; do
    if [ -f "$name" ]; then
      current_files+=("$name")
    fi
  done
  # Signed updater artifacts and latest.json are attached to the release and
  # must therefore appear in SHA256SUMS when present.
  for extra in *.sig; do
    [ -f "$extra" ] || continue
    already=0
    for name in "${current_files[@]}"; do
      if [[ $name == "$extra" ]]; then
        already=1
        break
      fi
    done
    if [ "$already" = 0 ]; then
      current_files+=("$extra")
    fi
  done
  if [ "${#current_files[@]}" -gt 0 ]; then
    sha256sum "${current_files[@]}" > SHA256SUMS
    echo "wrote builds/SHA256SUMS (${#current_files[@]} current artifacts)"
  else
    : > SHA256SUMS
    echo "wrote empty builds/SHA256SUMS (no current artifacts)" >&2
  fi
)
