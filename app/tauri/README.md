# glassmusic Tauri 2 shell (staged)

This is a staged Tauri 2 desktop shell that wraps the existing built web UI (`web/ui`).

It is intentionally additive: the existing Qt desktop app and native mobile apps remain in place until parity is confirmed.

## Prerequisites

- Node.js + npm
- Rust toolchain (`cargo`, `rustc`)
- Tauri system dependencies for your OS (Linux: webkit2gtk/gtk/pkg-config etc.)

## Dev

```bash
cd app/tauri
npm install
npm run dev
```

This runs the Vite dev server from `ui/` and opens the Tauri window against it.

## Build

```bash
cd app/tauri
npm install
npm run build
```

`beforeBuildCommand` builds the web UI (`npm --prefix ../../ui run build`) and Tauri bundles the generated `web/ui` assets.

## Notes

- Server URL/auth behavior currently follows the web UI build. A native settings surface for server selection can be added as a follow-up.
- Android/iOS Tauri migration is tracked separately in `TASKS.md` (staged; do not replace native apps until parity is confirmed).
