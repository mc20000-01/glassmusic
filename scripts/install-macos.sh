#!/usr/bin/env bash
# Install or update glassmusic on macOS from the latest GitHub release.
#
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/mc20000-01/glassmusic/main/scripts/install-macos.sh | bash
#   ./scripts/install-macos.sh [--version VERSION] [--zip] [--user] [--force]
#
# The app is copied to /Applications/glassmusic.app (or ~/Applications with
# --user) and the archive checksum is verified against SHA256SUMS first.
set -euo pipefail

REPO="${GLASSMUSIC_REPO:-mc20000-01/glassmusic}"
VERSION="${GLASSMUSIC_VERSION:-}"
ASSET_KIND="${GLASSMUSIC_MACOS_ASSET:-dmg}"
FORCE=0
USER_INSTALL="${GLASSMUSIC_USER_INSTALL:-0}"

die() { printf 'glassmusic installer: %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
Install or update glassmusic on macOS.

Options:
  --version VERSION   Install a specific release tag (default: latest)
  --zip               Use the .app.zip asset instead of the .dmg
  --user              Install to ~/Applications instead of /Applications
  --force             Reinstall even if the version is already installed
  -h, --help          Show this help

Environment:
  GLASSMUSIC_REPO          GitHub repo (default: mc20000-01/glassmusic)
  GLASSMUSIC_INSTALL_DIR   Override the directory that receives glassmusic.app
EOF
}

# --- release helpers (sourceable for offline tests) -------------------------
release_api_url() {
  if [ -n "${1:-}" ]; then
    printf 'https://api.github.com/repos/%s/releases/tags/%s' "$REPO" "$1"
  else
    printf 'https://api.github.com/repos/%s/releases/latest' "$REPO"
  fi
}

asset_url_from_json() {
  local json="$1" pattern="$2"
  grep -oE '"browser_download_url"[[:space:]]*:[[:space:]]*"[^"]+"' "$json" \
    | sed -E 's/^.*"(https:\/\/[^"]+)"$/\1/' \
    | grep -E "$pattern" \
    | head -n 1 || true
}

version_from_asset() {
  # $1 = asset URL, $2 = platform prefix, $3 = suffix regex
  local name="${1##*/}"
  name="${name#"$2"}"
  printf '%s\n' "$name" | sed -E "s/$3$//"
}

expected_from_sums() {
  awk -v name="$2" '$2 == name { print tolower($1); exit }' "$1"
}

sha256_of() {
  local file="$1"
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$file" | awk '{print tolower($1)}'
  elif command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$file" | awk '{print tolower($1)}'
  else
    die "need shasum or sha256sum to verify the download"
  fi
}

verify_download() {
  local file="$1" name="$2" sums="$3" expected actual
  expected=$(expected_from_sums "$sums" "$name")
  [ -n "$expected" ] || die "SHA256SUMS has no entry for $name"
  actual=$(sha256_of "$file")
  if [ "$actual" != "$expected" ]; then
    die "checksum mismatch for $name (expected $expected, got $actual)"
  fi
}

# --- install -----------------------------------------------------------------
main() {
  while [ $# -gt 0 ]; do
    case "$1" in
      --version) [ $# -ge 2 ] || die "--version needs a value"; VERSION="$2"; shift 2 ;;
      --version=*) VERSION="${1#*=}"; shift ;;
      --zip) ASSET_KIND="zip"; shift ;;
      --dmg) ASSET_KIND="dmg"; shift ;;
      --user) USER_INSTALL=1; shift ;;
      --force) FORCE=1; shift ;;
      -h|--help) usage; exit 0 ;;
      *) die "unknown option: $1 (try --help)" ;;
    esac
  done
  [ "$(uname -s)" = "Darwin" ] || die "this script is for macOS (use install-linux.sh on Linux)"
  command -v curl >/dev/null 2>&1 || die "curl is required"

  local install_dir="${GLASSMUSIC_INSTALL_DIR:-/Applications}"
  if [ "$USER_INSTALL" = 1 ] && [ -z "${GLASSMUSIC_INSTALL_DIR:-}" ]; then
    install_dir="$HOME/Applications"
    mkdir -p "$install_dir"
  fi
  local dest="$install_dir/glassmusic.app"

  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT
  json="$tmp/release.json"
  curl -fsSL --retry 3 -H 'Accept: application/vnd.github+json' -H 'User-Agent: glassmusic-installer' \
    "$(release_api_url "$VERSION")" -o "$json"

  local url asset version
  if [ "$ASSET_KIND" = "zip" ]; then
    url=$(asset_url_from_json "$json" '/glassmusic-tauri-macos-[^/"]+\.app\.zip$')
    [ -n "$url" ] || die "no macOS .app.zip asset found in that release"
    asset="${url##*/}"
    version=$(version_from_asset "$url" 'glassmusic-tauri-macos-' '\.app\.zip')
  else
    url=$(asset_url_from_json "$json" '/glassmusic-tauri-macos-[^/"]+\.dmg$')
    if [ -z "$url" ]; then
      url=$(asset_url_from_json "$json" '/glassmusic-tauri-macos-[^/"]+\.app\.zip$')
      ASSET_KIND="zip"
    fi
    [ -n "$url" ] || die "no macOS .dmg or .app.zip asset found in that release"
    asset="${url##*/}"
    if [ "$ASSET_KIND" = "zip" ]; then
      version=$(version_from_asset "$url" 'glassmusic-tauri-macos-' '\.app\.zip')
    else
      version=$(version_from_asset "$url" 'glassmusic-tauri-macos-' '\.dmg')
    fi
  fi

  local current=""
  if [ -f "$dest/Contents/Info.plist" ]; then
    current=$(defaults read "$dest/Contents/Info.plist" CFBundleShortVersionString 2>/dev/null || true)
  fi
  if [ "$FORCE" != 1 ] && [ "$current" = "$version" ]; then
    printf 'glassmusic %s is already installed at %s\n' "$version" "$dest"
    exit 0
  fi

  local sums_url sums_file sums_asset
  sums_asset=$(asset_url_from_json "$json" '/SHA256SUMS$')
  if [ -n "$sums_asset" ]; then
    sums_url="$sums_asset"
  elif [ -n "$VERSION" ]; then
    sums_url="https://github.com/$REPO/releases/download/$VERSION/SHA256SUMS"
  else
    sums_url="https://github.com/$REPO/releases/latest/download/SHA256SUMS"
  fi
  sums_file="$tmp/SHA256SUMS"
  curl -fsSL --retry 3 -H 'User-Agent: glassmusic-installer' -o "$sums_file" "$sums_url" \
    || die "could not download SHA256SUMS from $sums_url"

  local downloaded="$tmp/$asset"
  curl -fsSL --retry 3 -H 'User-Agent: glassmusic-installer' -o "$downloaded" "$url"
  verify_download "$downloaded" "$asset" "$sums_file"

  local stage="$tmp/stage"
  mkdir -p "$stage"
  if [ "$ASSET_KIND" = "zip" ]; then
    ditto -x -k "$downloaded" "$stage"
  else
    local mnt="$tmp/mnt"
    mkdir -p "$mnt"
    hdiutil attach -nobrowse -readonly -mountpoint "$mnt" "$downloaded" >/dev/null
    # shellcheck disable=SC2064
    trap "hdiutil detach '$mnt' >/dev/null 2>&1 || true; rm -rf '$tmp'" EXIT
    local src
    src=$(find "$mnt" -maxdepth 2 -type d -name '*.app' | head -n 1)
    [ -n "$src" ] || die "no .app bundle found inside the downloaded disk image"
    ditto "$src" "$stage/glassmusic.app"
    hdiutil detach "$mnt" >/dev/null 2>&1 || true
  fi
  if [ ! -d "$stage/glassmusic.app" ]; then
    local found
    found=$(find "$stage" -maxdepth 2 -type d -name '*.app' | head -n 1)
    [ -n "$found" ] || die "no .app bundle found in the downloaded archive"
    mv "$found" "$stage/glassmusic.app"
  fi

  # Check that the bundle contains a binary for this Mac before replacing.
  local host_arch want bin archs
  host_arch=$(uname -m)
  case "$host_arch" in
    arm64) want="arm64" ;;
    x86_64) want="x86_64" ;;
    *) want="$host_arch" ;;
  esac
  bin="$stage/glassmusic.app/Contents/MacOS/glassmusic"
  if [ -f "$bin" ] && command -v lipo >/dev/null 2>&1; then
    archs=$(lipo -archs "$bin" 2>/dev/null || true)
    if [ -n "$archs" ] && ! printf '%s\n' " $archs " | grep -q " $want "; then
      die "this release contains $archs binaries, not $want for this Mac"
    fi
  fi

  local runner=()
  if [ -w "$install_dir" ] || [ -w "$dest" ]; then
    runner=(env)
  elif [ -n "${GLASSMUSIC_INSTALL_DIR:-}" ] && mkdir -p "$install_dir" 2>/dev/null && [ -w "$install_dir" ]; then
    runner=(env)
  else
    command -v sudo >/dev/null 2>&1 || die "cannot write $install_dir; use --user or run with sudo"
    runner=(sudo)
  fi

  "${runner[@]}" mkdir -p "$install_dir"
  # Stop a running copy so the bundle can be replaced cleanly.
  if command -v osascript >/dev/null 2>&1; then
    osascript -e 'tell application "glassmusic" to quit' >/dev/null 2>&1 || true
  fi
  "${runner[@]}" rm -rf "$dest"
  "${runner[@]}" ditto "$stage/glassmusic.app" "$dest"
  "${runner[@]}" xattr -dr com.apple.quarantine "$dest" >/dev/null 2>&1 || true

  # Optional terminal launcher in the user's PATH.
  local cli_dir="$HOME/.local/bin"
  mkdir -p "$cli_dir"
  if [ -x "$dest/Contents/MacOS/glassmusic" ]; then
    ln -sfn "$dest/Contents/MacOS/glassmusic" "$cli_dir/glassmusic"
  fi

  printf 'Installed glassmusic %s to %s\n' "$version" "$dest"
}

if [ -z "${BASH_SOURCE[0]:-}" ] || [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi
