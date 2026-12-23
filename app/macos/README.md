# glassmusic for macOS

The macOS app is the **same native Qt client** as `app/linux`, packaged as a
`.app`. There is no second codebase to keep in sync: the rail, deck, screens,
theme tokens and Lucide icon geometry are identical, and PySide6 ships a real
Cocoa backend on macOS.

New to glassmusic? The [self-hosting guide](../../docs/selfhost.md) covers server
setup, HTTPS and connecting this desktop client.

```
app/macos/
  launcher.py   # frozen-app entry point (imports glassmusic_linux.cli)
  build.sh      # venv → PyInstaller → glassmusic.app (+ optional .dmg)
```

## What works out of the box

- Qt 6 window with the full client: home, search, library, albums, artists,
  liked, playlists, queue, requests, settings and admin.
- `--tui` still works from a checkout for headless use over SSH.
- Audio through QtMultimedia (CoreAudio on macOS).
- The same server contracts and theme keys as the web, Android and Linux
  clients, so a theme or accent picked anywhere renders the same here.

## What is Linux-only

The Linux build registers an MPRIS2 D-Bus service for desktop media keys.
macOS publishes the same metadata and media controls through
`MPNowPlayingInfoCenter` and the remote command center (supplied by the optional
`macos-media` extra). The Linux `.desktop` file and `install.sh` are not used on
macOS.

## Build

You need macOS, Xcode command-line tools (`sips`, `iconutil`), Python 3.10+
and an internet connection for the wheels.

```bash
cd app/macos
./build.sh
```

Output:

```
dist/glassmusic.app        # drag to /Applications
dist/glassmusic-4.0.1.dmg  # with MAKE_DMG=1, from the shared version
```

The script creates `.venv-macos/`, installs `app/linux` in editable mode plus
PyInstaller, builds the icon set from `web/icon-512.png`, and bundles
`glassmusic_linux` with `--collect-data` so the `mc` mark and assets travel with
the app.

Useful switches:

```bash
PYTHON=python3.12 ./build.sh          # pick an interpreter
ARCH=universal2 ./build.sh            # universal binary (needs universal wheels)
MAKE_DMG=1 ./build.sh                 # also write a .dmg
PUBLISH_APPS=0 ./build.sh             # build only, do not copy into apps/macos
VERSION=1.2 ./build.sh                # override the bundle version
```

## Running from a checkout

```bash
cd app/linux
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
./glassmusic-desktop
```

## Signing and Gatekeeper

Without `CODESIGN_ID`, `build.sh` ad-hoc signs the finished bundle so macOS
reports "unidentified developer" rather than "damaged". On macOS 15 (Sequoia)
right-click → **Open** no longer offers a bypass: use System Settings →
Privacy & Security → **Open Anyway**, or clear the quarantine flag:

```bash
xattr -cr /Applications/glassmusic.app
```

If the app is still inside the DMG, clear that first:
`xattr -c ~/Downloads/glassmusic-4.1.0.dmg`. The signature is verified in CI
after the version metadata is written, so a stale signature cannot ship.

For distribution to other people, set `CODESIGN_ID` to a Developer ID
certificate. When `APPLE_ID`, `APPLE_TEAM_ID` and `APPLE_APP_PASSWORD` are also
set, `build.sh` codesigns, notarizes and staples the `.app` before publishing
the zip/DMG to `apps/macos`. Release verification should include the packaged
`.app`, not just a source checkout: check Now Playing metadata and remote media
keys in the Control Center and on the keyboard.
