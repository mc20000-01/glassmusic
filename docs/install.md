# Install and update glassmusic

The scripts download the latest GitHub release of the Tauri desktop app, verify
its SHA-256 against the release's `SHA256SUMS`, then install or update it. Run the
same command again to update. They do not need an API token or any build tools.

## One command for Linux and macOS

```sh
curl -fsSL https://glassmusic.sdisk.us/install.sh | bash
```

This wrapper detects the operating system (`Linux` or `Darwin`) and CPU tools,
then downloads and runs the matching installer. Re-run it to update to the
latest release. Options go after `bash -s --`:

```sh
curl -fsSL https://glassmusic.sdisk.us/install.sh | bash -s -- --version 4.4.0
curl -fsSL https://glassmusic.sdisk.us/install.sh | bash -s -- --deb
```

On Windows (PowerShell):

```powershell
irm https://glassmusic.sdisk.us/install.ps1 | iex
```

`GLASSMUSIC_INSTALL_BASE` overrides where the wrapper downloads the platform
script from (default `https://glassmusic.sdisk.us`).

## Linux (direct script)

```sh
curl -fsSL https://glassmusic.sdisk.us/install-linux.sh | bash
```

- Default: per-user AppImage (`glassmusic-tauri-linux-<version>.AppImage`) in
  `~/.local/share/glassmusic/apps/`, linked as `~/.local/bin/glassmusic`, with a
  desktop entry in `~/.local/share/applications/glassmusic.desktop`.
- `--deb`: install the Debian package with `apt-get`/`dpkg` instead (needs root
  or `sudo`).
- Environment overrides: `GLASSMUSIC_APP_DIR`, `GLASSMUSIC_BIN_DIR`,
  `GLASSMUSIC_REPO`, `GLASSMUSIC_VERSION`.
- The script keeps the current and previous AppImage for one-step rollback and
  prunes older ones.

## macOS (direct script)

```sh
curl -fsSL https://glassmusic.sdisk.us/install-macos.sh | bash
```

- Default: copies `glassmusic.app` to `/Applications/glassmusic.app` (uses
  `sudo` only if the directory is not writable). `--user` installs to
  `~/Applications/glassmusic.app` instead.
- Uses the `.dmg` asset by default; `--zip` (or a release without a dmg) uses
  `glassmusic-tauri-macos-<version>.app.zip`.
- Checks that the app binary supports this Mac's architecture before replacing
  the existing app, and removes the quarantine flag from the installed copy.
- `GLASSMUSIC_INSTALL_DIR` overrides the destination directory.

## Windows

Run in PowerShell:

```powershell
irm https://glassmusic.sdisk.us/install.ps1 | iex
```

Or from a checkout:

```powershell
.\scripts\install-windows.ps1 [-Version 4.4.0] [-InstallDir C:\Apps\glassmusic] [-Force]
```

- Downloads `glassmusic-tauri-windows-<version>-setup.exe`, verifies its SHA-256
  against `SHA256SUMS`, then runs the NSIS installer silently (`/S`).
- Re-running updates in place; it skips when the installed version already
  matches the latest release unless `-Force` is passed.
- Environment overrides: `GLASSMUSIC_REPO`, `GLASSMUSIC_VERSION`,
  `GLASSMUSIC_INSTALL_DIR`.

## Common options and safety

| Script | Pin version | Force reinstall | Alternative format |
| --- | --- | --- | --- |
| Linux | `--version 4.4.0` | `--force` | `--deb` / `--appimage` |
| macOS | `--version 4.4.0` | `--force` | `--zip` / `--dmg` |
| Windows | `-Version 4.4.0` | `-Force` | (NSIS setup only) |

Every installer requires `SHA256SUMS` from the release and aborts on a missing
entry or checksum mismatch. The download URL comes from the release JSON, so
pinned tags and mirrors work. Diagnostics never print the glassmusic token.
