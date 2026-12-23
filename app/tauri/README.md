# glassmusic Tauri client (desktop, Android and iOS)

This is the Tauri 2 client for the glassmusic web UI (flufi-ui + sandUI fork).
It is the default Android, iOS, Linux, macOS and Windows download; the native
Android/iOS apps and the Qt desktop app stay available as fallbacks.

The app window loads `https://glassmusic.sdisk.us` by default for reliable
same-origin behavior. The web UI also supports a configurable server URL in
Settings (stored locally) for packaged/custom-server use.

## Mobile builds

The Android project is committed at `src-tauri/gen/android` with application id
`dev.glassmusic.app` and the existing release signing key, so a Tauri APK installs
over the native Android app. iOS uses the same configuration with bundle id
`dev.glassmusic.ios`; its `gen/apple` project is generated on the macOS CI runner.

```bash
./scripts/build_ui_tauri.sh
npm --prefix app/tauri install
cd app/tauri
npx tauri android build --ci --apk                      # needs SDK + NDK 28.2 + Rust targets
npx tauri ios init --ci --skip-targets-install          # macOS only
npx tauri ios build --ci --no-sign --target aarch64-sim # macOS only
```

See `docs/tauri-mobile.md` for platform configuration and known limits.

## Admin YouTube Music sign-in

The shell exposes three Rust commands used by the web UI's admin YouTube
cookies card:

- `youtube_signin_open` opens `https://music.youtube.com/` in a dedicated
  incognito webview window, so its cookies live in an isolated store.
- `youtube_signin_collect` reads that store, keeps only YouTube/Google hosts,
  restores the leading domain dot the cookie crate strips, and returns Netscape
  `cookies.txt` text. The web UI uploads it to `/api/admin/youtube/cookies`;
  values are never logged.
- `youtube_signin_close` clears the isolated browsing data and closes the
  window.

`permissions/youtube-signin.toml` allows only these three commands, and
`capabilities/remote-web.json` grants that permission to the hosted/custom
web client origin (http/https) in the `main` window. Local bundled UI gets the
same permission from `capabilities/default.json`.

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

CI builds Linux/macOS/Windows Tauri desktop bundles. The release workflow
requires those Tauri artifacts and publishes them with the other clients; the
server's build registry lists them as the default desktop downloads.

See `docs/tauri-parity.md` for the feature parity checklist and
`docs/tauri-mobile.md` for the Android/iOS Tauri evaluation and plan.
