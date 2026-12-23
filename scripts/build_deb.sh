#!/usr/bin/env bash
# Build the Linux desktop client into a .deb.
#
#   ./scripts/build_deb.sh                 # -> apps/linux/glassmusic-desktop_<version>_all.deb
#
# The package ships the Python sources and uses the distribution's Qt 6
# bindings, so it stays small. Qt is a declared dependency, not vendored:
# bundling PySide6 would add hundreds of megabytes for no gain.
set -euo pipefail
cd "$(dirname "$0")/.."

version=$(PYTHONPATH=app/linux python3 -c 'from glassmusic_linux.version import FALLBACK_VERSION; print(FALLBACK_VERSION)')
version=${version:-0.0.0}
# A deb version must start with a digit.
case "$version" in [0-9]*) ;; *) version="0.${version}" ;; esac

src=app/linux
out=apps/linux
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT

root="$stage/glassmusic-desktop_${version}_all"
mkdir -p "$root/DEBIAN" \
         "$root/usr/lib/glassmusic-desktop" \
         "$root/usr/bin" \
         "$root/usr/share/applications" \
         "$root/usr/share/icons/hicolor/scalable/apps"

cp -a "$src/glassmusic_linux" "$root/usr/lib/glassmusic-desktop/"
find "$root/usr/lib/glassmusic-desktop" -name '__pycache__' -type d -prune -exec rm -rf {} +

cat > "$root/usr/bin/glassmusic-desktop" <<'LAUNCH'
#!/bin/sh
# Run the packaged client from the system Python and the system Qt bindings.
PYTHONPATH=/usr/lib/glassmusic-desktop${PYTHONPATH:+:$PYTHONPATH}
export PYTHONPATH
exec python3 -m glassmusic_linux.cli "$@"
LAUNCH
chmod 0755 "$root/usr/bin/glassmusic-desktop"

install -m 0644 "$src/glassmusic.desktop" "$root/usr/share/applications/glassmusic.desktop"
install -m 0644 "$src/glassmusic_linux/assets/glassmusic.svg" \
  "$root/usr/share/icons/hicolor/scalable/apps/glassmusic.svg"

size=$(du -sk "$root/usr" | cut -f1)
cat > "$root/DEBIAN/control" <<CONTROL
Package: glassmusic-desktop
Version: ${version}
Section: sound
Priority: optional
Architecture: all
Depends: python3 (>= 3.10), python3-pyside6.qtcore, python3-pyside6.qtgui, python3-pyside6.qtwidgets, python3-pyside6.qtmultimedia, python3-pyside6.qtsvg, python3-pyside6.qtdbus
Installed-Size: ${size}
Maintainer: glassmusic <glassmusic-support@sdisk.us>
Homepage: https://github.com/mc20000-01/glassmusic
Description: Native desktop client for a self-hosted glassmusic server
 Your library, your room, your rules. Streams from the server you own, with
 one speaker at a time and every other signed-in device acting as a remote.
 .
 Includes the Qt window and the no-dependency terminal client (--tui).
CONTROL

mkdir -p "$out"
deb="$out/glassmusic-desktop_${version}_all.deb"
dpkg-deb --root-owner-group --build "$root" "$deb" >/dev/null
echo "built $deb ($(du -h "$deb" | cut -f1))"
