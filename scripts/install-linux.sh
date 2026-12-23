#!/usr/bin/env bash
# Install or update glassmusic on Linux from the latest GitHub release.
#
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/mc20000-01/glassmusic/main/scripts/install-linux.sh | bash
#   ./scripts/install-linux.sh [--version VERSION] [--deb | --appimage] [--force]
#
# The default install is a per-user AppImage in ~/.local/bin/glassmusic with a
# desktop entry. --deb installs the system package through apt/dpkg instead.
set -euo pipefail

REPO="${GLASSMUSIC_REPO:-mc20000-01/glassmusic}"
FORMAT="${GLASSMUSIC_FORMAT:-appimage}"
VERSION="${GLASSMUSIC_VERSION:-}"
FORCE=0

die() { printf 'glassmusic installer: %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
Install or update glassmusic on Linux.

Options:
  --version VERSION   Install a specific release tag (default: latest)
  --appimage          Install/update the per-user AppImage (default)
  --deb               Install/update the Debian package with apt/dpkg
  --force             Reinstall even if the version is already installed
  -h, --help          Show this help

Environment:
  GLASSMUSIC_REPO     GitHub repo (default: mc20000-01/glassmusic)
  GLASSMUSIC_APP_DIR  AppImage directory (default: ~/.local/share/glassmusic)
  GLASSMUSIC_BIN_DIR  Command directory (default: ~/.local/bin)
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
  # $1 = release JSON file, $2 = asset filename regex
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
  # $1 = SHA256SUMS file, $2 = asset filename
  awk -v name="$2" '$2 == name { print tolower($1); exit }' "$1"
}

sha256_of() {
  local file="$1"
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$file" | awk '{print tolower($1)}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$file" | awk '{print tolower($1)}'
  else
    die "need sha256sum or shasum to verify the download"
  fi
}

verify_download() {
  # $1 = file, $2 = asset name, $3 = SHA256SUMS file
  local file="$1" name="$2" sums="$3" expected actual
  expected=$(expected_from_sums "$sums" "$name")
  [ -n "$expected" ] || die "SHA256SUMS has no entry for $name"
  actual=$(sha256_of "$file")
  if [ "$actual" != "$expected" ]; then
    die "checksum mismatch for $name (expected $expected, got $actual)"
  fi
}

# --- installers -------------------------------------------------------------
install_appimage() {
  local url="$1" asset="$2" sums_file="$3" version="$4"
  local app_dir="${GLASSMUSIC_APP_DIR:-${XDG_DATA_HOME:-$HOME/.local/share}/glassmusic}"
  local bin_dir="${GLASSMUSIC_BIN_DIR:-$HOME/.local/bin}"
  local desktop_dir="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
  local icon_dir="${XDG_DATA_HOME:-$HOME/.local/share}/icons/hicolor/128x128/apps"
  local target="$app_dir/apps/$asset"
  local link="$bin_dir/glassmusic"
  local current=""

  if [ -L "$link" ]; then
    current=$(readlink -f "$link" 2>/dev/null || true)
  fi
  if [ "$FORCE" != 1 ] && [ -n "$current" ] && [ "$current" = "$target" ] && [ -x "$target" ]; then
    printf 'glassmusic %s is already installed at %s\n' "$version" "$link"
    return 0
  fi

  mkdir -p "$app_dir/apps" "$bin_dir" "$desktop_dir" "$icon_dir"
  tmp=$(mktemp -d)
  # shellcheck disable=SC2064
  trap "rm -rf '$tmp'" RETURN
  curl -fsSL --retry 3 -H 'User-Agent: glassmusic-installer' -o "$tmp/$asset" "$url"
  verify_download "$tmp/$asset" "$asset" "$sums_file"
  install -m 0755 "$tmp/$asset" "$target.tmp"
  mv -f "$target.tmp" "$target"
  ln -sfn "$target" "$link"

  # Icon and desktop entry are best-effort; the app still runs without them.
  if curl -fsSL --retry 2 "https://raw.githubusercontent.com/$REPO/main/app/tauri/src-tauri/icons/128x128.png" \
      -o "$icon_dir/glassmusic.png" 2>/dev/null; then
    icon_line="$icon_dir/glassmusic.png"
  else
    icon_line="audio-x-generic"
  fi
  cat > "$desktop_dir/glassmusic.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=glassmusic
Comment=Self-hosted music player
Exec="$link" %U
Icon=$icon_line
Terminal=false
Categories=AudioVideo;Audio;Player;
StartupWMClass=glassmusic
EOF
  command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$desktop_dir" >/dev/null 2>&1 || true

  # Keep the current and previous release for one-step rollback; prune older
  # AppImages. The newly installed target has the newest mtime.
  find "$app_dir/apps" -maxdepth 1 -type f -name 'glassmusic-tauri-linux-*.AppImage' \
    -printf '%T@ %p\n' 2>/dev/null | sort -rn | awk 'NR > 2 { print $2 }' \
    | while IFS= read -r old; do rm -f "$old"; done

  printf 'Installed glassmusic %s to %s\n' "$version" "$link"
}

install_deb() {
  local url="$1" asset="$2" sums_file="$3" version="$4"
  local current=""
  current=$(dpkg-query -W -f='${Version}' glassmusic 2>/dev/null || true)
  if [ "$FORCE" != 1 ] && [ "$current" = "$version" ]; then
    printf 'glassmusic %s is already installed\n' "$version"
    return 0
  fi
  tmp=$(mktemp -d)
  # shellcheck disable=SC2064
  trap "rm -rf '$tmp'" RETURN
  curl -fsSL --retry 3 -H 'User-Agent: glassmusic-installer' -o "$tmp/$asset" "$url"
  verify_download "$tmp/$asset" "$asset" "$sums_file"
  if [ "$(id -u)" -eq 0 ]; then
    DEBIAN_FRONTEND=noninteractive apt-get install -y "$tmp/$asset" \
      || { dpkg -i "$tmp/$asset" && DEBIAN_FRONTEND=noninteractive apt-get -f install -y; }
  else
    command -v sudo >/dev/null 2>&1 || die "--deb needs root or sudo"
    sudo DEBIAN_FRONTEND=noninteractive apt-get install -y "$tmp/$asset" \
      || { sudo dpkg -i "$tmp/$asset" && sudo DEBIAN_FRONTEND=noninteractive apt-get -f install -y; }
  fi
  printf 'Installed glassmusic %s with dpkg/apt\n' "$version"
}

main() {
  while [ $# -gt 0 ]; do
    case "$1" in
      --version) [ $# -ge 2 ] || die "--version needs a value"; VERSION="$2"; shift 2 ;;
      --version=*) VERSION="${1#*=}"; shift ;;
      --deb) FORMAT="deb"; shift ;;
      --appimage) FORMAT="appimage"; shift ;;
      --force) FORCE=1; shift ;;
      -h|--help) usage; exit 0 ;;
      *) die "unknown option: $1 (try --help)" ;;
    esac
  done
  [ "$(uname -s)" = "Linux" ] || die "this script is for Linux (use install-macos.sh on macOS)"
  case "$(uname -m)" in
    x86_64|amd64) ;;
    *) [ "$FORMAT" = "appimage" ] && die "only the x86_64 AppImage is published; try --deb on other architectures" ;;
  esac
  command -v curl >/dev/null 2>&1 || die "curl is required"

  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT
  json="$tmp/release.json"
  curl -fsSL --retry 3 -H 'Accept: application/vnd.github+json' -H 'User-Agent: glassmusic-installer' \
    "$(release_api_url "$VERSION")" -o "$json"

  local url asset version sums_url sums_file
  if [ "$FORMAT" = "deb" ]; then
    url=$(asset_url_from_json "$json" '/glassmusic-tauri-linux-[^/"]+\.deb$')
    [ -n "$url" ] || die "no Linux .deb asset found in that release"
    asset="${url##*/}"
    version=$(version_from_asset "$url" 'glassmusic-tauri-linux-' '\.deb')
  else
    url=$(asset_url_from_json "$json" '/glassmusic-tauri-linux-[^/"]+\.AppImage$')
    [ -n "$url" ] || die "no Linux AppImage asset found in that release"
    asset="${url##*/}"
    version=$(version_from_asset "$url" 'glassmusic-tauri-linux-' '\.AppImage')
  fi
  if [ -n "$VERSION" ]; then
    sums_url="https://github.com/$REPO/releases/download/$VERSION/SHA256SUMS"
  else
    sums_url="https://github.com/$REPO/releases/latest/download/SHA256SUMS"
  fi
  sums_file="$tmp/SHA256SUMS"
  # Prefer the asset URL from the release JSON so mirrors/tags keep working.
  local sums_asset
  sums_asset=$(asset_url_from_json "$json" '/SHA256SUMS$')
  if [ -n "$sums_asset" ]; then sums_url="$sums_asset"; fi
  curl -fsSL --retry 3 -H 'User-Agent: glassmusic-installer' -o "$sums_file" "$sums_url" \
    || die "could not download SHA256SUMS from $sums_url"

  if [ "$FORMAT" = "deb" ]; then
    install_deb "$url" "$asset" "$sums_file" "$version"
  else
    install_appimage "$url" "$asset" "$sums_file" "$version"
  fi
}

if [ -z "${BASH_SOURCE[0]:-}" ] || [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi
