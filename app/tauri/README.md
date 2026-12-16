# glassmusic Tauri shell (staged)

This is a staged Tauri 2 desktop shell for the glassmusic web UI.

Current default: the app window loads `https://glassmusic.sdisk.us` for reliable same-origin behavior.
The web UI also supports a configurable server URL in Settings (stored locally) for packaged/custom-server use.

The existing Qt desktop, Android, and iOS native apps remain the production clients until Tauri reaches parity.

## Local dev

```bash
npm --prefix ui ci
npm --prefix app/tauri install
cd app/tauri
npx tauri dev
```

Note: `src-tauri/tauri.conf.json` currently points the main window at the hosted glassmusic URL.
For local bundled-UI experiments, build the web UI with `TAURI_BUILD=1` (Vite base `/`) and adjust the window URL/config.

## Build

```bash
npm --prefix ui ci
TAURI_BUILD=1 npm --prefix ui run build
npm --prefix app/tauri install
cd app/tauri
npx tauri build
```

`TAURI_BUILD=1` makes Vite emit assets with base `/` (required for Tauri/local bundles). The normal web build uses `/static/ui/` for Flask hosting.

CI builds Linux/macOS/Windows Tauri desktop bundles in staged jobs. Release workflow collects Tauri artifacts as staged optional artifacts.
