# Tauri desktop client parity checklist

The Tauri 2 desktop client (`app/tauri/`) is the default Linux, macOS and
Windows download. It wraps the same Preact web client that Flask serves. By
default its window loads `https://glassmusic.sdisk.us`, so the client uses one
codebase for web and desktop and keeps same-origin session cookies and
service-worker caching.

This checklist records what is at parity and what is still desktop- or
mobile-specific.

## Feature parity (desktop shell, hosted mode)

| Area | Status | Notes |
| --- | --- | --- |
| Auth | Done | Same-origin sign-in, session cookie, reset and Rotur linking work in the embedded webview. |
| Playback | Done | HTML audio transport, Media Session metadata and keyboard shortcuts come from the web client. |
| Videos | Done | The web UI's `/videos` page lists cached music videos, prepares missing ones and plays them in an HTML `<video>` over the authenticated `/video-cache/<vid>.mp4` stream; music pauses while a video plays and resumes after. Track info links to the song's video when it has a YouTube id. |
| Downloads / offline | Done | Download requests, grouped offline library and service-worker caching use the same web UI. |
| Following | Done | Artists, playlists and YouTube links, inbox and "Add to library" come from the web UI. |
| Admin | Done | Admin pages, terminal and the admin-only YouTube cookie card use the web UI; the cookie card now honours the configured server URL. |
| Admin YouTube sign-in | Done | The desktop shell opens a dedicated incognito YouTube Music window, converts its isolated cookie store to Netscape `cookies.txt` in Rust (`youtube_signin_open` / `youtube_signin_collect` / `youtube_signin_close`, unit-tested), and the web UI uploads it through the admin API. Pasting `cookies.txt` remains as a fallback (also useful if Google rejects the embedded browser). |
| Custom server | Done | Settings → Server URL stores the server locally; the client defaults to `https://glassmusic.sdisk.us` outside http(s) origins. |

## Remaining desktop gaps

- **Auto-update:** the Tauri client has no Tauri updater plugin or signed update
  channel yet. Reinstall from the release page (or Settings -> Server URL for a
  custom server) until the updater is configured.
- **Packaging/signing:** CI and the release workflow build Linux (deb/AppImage),
  macOS (app/dmg) and Windows (NSIS) bundles and require all of them before
  publishing. `/api/builds` and `/downloads` list them as the default desktop
  downloads, with the Qt builds kept as clearly labeled fallbacks.

## Tauri mobile shells

Android and iOS now ship the Tauri app too: the Android APK keeps the existing
`dev.glassmusic.app` id and signing key so it installs over the native app, and
the iOS Simulator app keeps `dev.glassmusic.ios`. The native Android and iOS apps
remain published as fallback downloads. See
[`docs/tauri-mobile.md`](tauri-mobile.md) for build steps and the known limits
(background audio, widgets, deep links and in-app updates still live in the
native fallback apps).
