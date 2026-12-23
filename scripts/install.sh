#!/usr/bin/env bash
# Detect the operating system and install or update glassmusic.
#
# Usage:
#   curl -fsSL https://glassmusic.sdisk.us/install.sh | bash
#   curl -fsSL https://glassmusic.sdisk.us/install.sh | bash -s -- --version 4.4.0
#
# The wrapper detects Linux or macOS and downloads the matching installer from
# the same server (or GLASSMUSIC_INSTALL_BASE). Run it again to update.
set -euo pipefail

BASE="${GLASSMUSIC_INSTALL_BASE:-https://glassmusic.sdisk.us}"
BASE="${BASE%/}"

die() { printf 'glassmusic installer: %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
Detect the OS and install or update glassmusic.

All options are passed through to the platform installer:
  --version VERSION   Install a specific release tag (default: latest)
  --force             Reinstall even if the version is already installed
  --deb, --user, --zip, --appimage, --dmg   Platform-specific options

Environment:
  GLASSMUSIC_INSTALL_BASE   Where install-<os>.sh is downloaded from
                            (default: https://glassmusic.sdisk.us)
EOF
}

detect_script() {
  # $1 = uname -s, stdin = optional /proc/version text
  local system="$1"
  case "$system" in
    Linux*)
      { cat; } 2>/dev/null | grep -qi microsoft || true
      printf 'install-linux.sh\n'
      ;;
    Darwin*) printf 'install-macos.sh\n' ;;
    MINGW*|MSYS*|CYGWIN*|Windows_NT*)
      die "this wrapper runs on Linux and macOS. On Windows run: irm ${BASE}/install.ps1 | iex"
      ;;
    *) die "unsupported operating system: ${system:-unknown}" ;;
  esac
}

if [ "${1:-}" = "-h" ] || [ "${1:-}" = "--help" ]; then
  usage
  exit 0
fi

system=$(uname -s 2>/dev/null || printf unknown)
script=$(detect_script "$system")

if command -v curl >/dev/null 2>&1; then
  fetch() { curl -fsSL --retry 3 --connect-timeout 15 "$1"; }
elif command -v wget >/dev/null 2>&1; then
  fetch() { wget -qO- "$1"; }
else
  die "need curl or wget to download ${script}"
fi

tmp=$(mktemp "${TMPDIR:-/tmp}/glassmusic-install.XXXXXX") || die "could not create a temporary file"
cleanup() { rm -f "$tmp"; }
trap cleanup EXIT HUP INT TERM

printf 'glassmusic installer: %s detected, downloading %s\n' "$system" "$script" >&2
fetch "${BASE}/${script}" > "$tmp" || die "could not download ${BASE}/${script}"
bash "$tmp" "$@"
