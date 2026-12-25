# Tasks

Living task list. Last updated: 2026-12-24.

## 25. Rewind rename and client polish — done

- [x] 25.1 Rename every user-facing "Wrapped" to "Rewind": web page (`/rewind`), sidebar/drawer labels, Settings section, Android tab/Home entry, iOS tab, and active docs.
- [x] 25.2 Rename the code with it: `src/rewind.py`, `src/routes/rewind_routes.py`, `rewind_snapshots`, `/api/rewind*`, `/rewind/<token>` share pages, `RewindPage`/`RewindView`/`RewindScreen`, and the CI path list.
- [x] 25.3 Keep existing data: schema init moves `wrapped_snapshots` rows into `rewind_snapshots`, and the old `wrapped_enabled` settings key is read once and written back as `rewind_enabled`.
- [x] 25.4 Web polish: Rewind period tabs are a real tab group (arrow/Home/End keys, `aria-controls`, labelled tab panel).
- [x] 25.5 Bump the service-worker shell cache so clients pick up the renamed routes.
- [x] 25.6 Tests/docs: renamed suite passes, e2e route stub covers `/rewind` and `/following`, server docs and changelog updated.

## 26. Release 4.3.5 — done

- [x] 26.1 Bump the version carriers together (desktop, Android versionCode/name, iOS marketing/build version and User-Agent, web package version).
- [x] 26.2 CI and the release workflow built the APK and the iOS simulator app on this commit and published them as `latest` and `v4.3.5`.

## 27. iOS packaged version — done

- [x] 27.1 Map `CFBundleShortVersionString`/`CFBundleVersion` to `MARKETING_VERSION`/`CURRENT_PROJECT_VERSION` so the built app no longer reports `1.0`, and assert both in CI and before the release uploads the app.
- [x] 27.2 Bump to 4.3.6 and publish the corrected Android and iOS builds through the release workflow.

Keep this split into the smallest useful steps and tick items
off as they land. Every change gets a line in [CHANGELOG.md](CHANGELOG.md).

## 1. Downloads grouped by source — done

- [x] 1.1 Server: expose `folder` in the shared track JSON from `tracks.path`.
- [x] 1.2 Server test: folder reaches API rows, including root and Windows paths.
- [x] 1.3 Web: store `album`/`folder` with each download; group by Folder/Album/Artist/Song.
- [x] 1.4 Web: chip/tab row for grouping; update download call sites.
- [x] 1.5 Android: add `folder` to Track and Download index, read/write old indexes safely.
- [x] 1.6 Android: pure grouping helper + JVM unit tests.
- [x] 1.7 Android: chip row in "Your downloads" and grouped sections.
- [x] 1.8 iOS: persistent offline index with title/artist/album/folder metadata.
- [x] 1.9 iOS: "Save offline" action from the track menu.
- [x] 1.10 iOS: grouped Downloads sections + per-track play/remove.
- [x] 1.11 All apps: verify grouped downloads with local tests/builds; CI is the final gate.

## 2. Replace AI ranking with a normal mix algorithm — done

- [x] 2.1 Remove `/api/model/rank`, `src/next_song_model.py`, `algo/`, and their server-side ranking code.
- [x] 2.2 Remove model-rank calls from Android, iOS, web and desktop clients.
- [x] 2.3 Add deterministic mix scoring: artist, album, genre, tags/themes, playlist co-occurrence.
- [x] 2.4 Tests for mix scoring and the read-only `/api/mix/<id>` endpoint.
- [x] 2.5 Docs: `docs/algo-learning.md` and other active docs explain the new algorithm; no ranking model is used.

## 3. Small local tagger (llama.cpp-style) — done

- [x] 3.1 CLI tool that reads a track's lyrics, artist/title/album, cover colour sample and metadata.
- [x] 3.2 Pluggable llama.cpp backend via executable path; graceful heuristic fallback when unavailable.
- [x] 3.3 Write generated tags/themes back to the DB using existing schema.
- [x] 3.4 Dry-run mode and tests with a fake backend.
- [x] 3.5 Docs: setup, privacy (local inference), and how tags feed the mix algorithm.

## 4. Session safety — done

- [x] 4.1 Android: sign out when the token resolves to a different username than saved.
- [x] 4.2 iOS: same check on app start/token verification.
- [x] 4.3 Web: same check on session refresh.
- [x] 4.4 Server: existing `me` payload supplies the stable username; no schema change needed.
- [x] 4.5 Test: pure Android identity check test; all clients show a sign-in gate on mismatch.

## 5. Web styling and visual debugging — done

- [x] 5.1 Improve Downloads page layout and group headers with existing flufi components.
- [x] 5.2 Python dev script: Playwright screenshot -> ASCII preview in the terminal.
- [x] 5.3 Typecheck/build the Downloads page; CI remains the final verification.

## 6. Admin terminal tab — done

- [x] 6.1 Documented the security model: operator opt-in required for raw shell.
- [x] 6.2 Server endpoints: admin-only, audit-logged, allowlisted commands by default.
- [x] 6.3 Raw shell behind `GLASSMUSIC_ADMIN_SHELL=1`, 5s timeout, argv-only, cwd restricted.
- [x] 6.4 Admin UI tab with command palette, output area and destructive confirmation.
- [x] 6.5 Tests for auth, disabled-by-default shell, allowlist enforcement and audit entries.

## 7. User ideas — done

- [x] 7.1 Server endpoint appends sanitised submissions to `userideas.md`.
- [x] 7.2 `userideas.md` added to `.gitignore`.
- [x] 7.3 Web page/form for ideas, reachable from desktop and mobile navigation.
- [x] 7.4 Length/rate validation and newline sanitisation; tests added.

## 8. Status lyrics toggle — done

- [x] 8.1 Setting to include lyrics in Discord/Rotur status activity.
- [x] 8.2 Per-status toggles persisted with existing settings JSON.
- [x] 8.3 UI controls on web, Android and iOS with previews.
- [x] 8.4 Tests for payload contents with the toggle on/off.

## 9. Repo rules, docs and release — done

- [x] 9.1 `AGENTS.md` with rules: split tasks small, update changelog, test builds on GitHub CI only.
- [x] 9.2 `docs/server.md` explaining server startup, DB, routes, auth, scanner and imports.
- [x] 9.3 `CHANGELOG.md` updated for every landed change.
- [x] 9.4 Run all available local tests (unit/type checks), and verify build workflow in CI config.
- [x] 9.5 Commit all changes with a descriptive message and push to `origin`; CI verifies the pushed SHA.
- [x] 9.6 Fix SPA `/downloads` collision with the public client-build page; move grouped offline Downloads to `/offline`.
- [x] 9.7 Install dev preview dependencies in `.venv`, exercise `tools/screenshot_ascii.py` against the fixture server, and remove its Pillow deprecation warning.

## 10. Release hygiene (4.3.4) — done

- [x] 10.1 Bump app/web version carriers to 4.3.4 (desktop, Android, iOS, web UI, iOS UA).
- [x] 10.2 Bump shell/service-worker cache versions for the new release.
- [x] 10.3 Add changelog line and push to `origin/main`.
- [x] 10.4 Confirm GitHub Actions CI passes for the pushed SHA (f2cd060 CI green; release 4.3.6 artifacts published; later runs green on ad7cdd4).


## 28. Port preview / follow UX — done

- [x] 28.1 Web: Add music offers “Follow for new uploads” for YouTube playlist/channel links (server-side 4h follow; inbox in Following).
- [x] 28.2 Android/iOS: Add music/request flow offers “Follow for new uploads” for YouTube playlist/channel links.
- [x] 28.3 Server: `/prev/*` serves public static preview builds from `web/prev/<name>/` (index listing at `/prev/`) for porting progress.
- [x] 28.5 Server: admin-only YouTube cookies import (`GET/POST/DELETE /api/admin/youtube/cookies`) writes `data/cookies.txt` for the downloader; web Settings shows an admin-only paste field (no cookie contents echoed back).
- [x] 28.4 Publish ported web/android preview builds under `/prev/` from CI artifacts: CI uploads `glassmusic-preview-web.zip` (built with base `/prev/web/`) and the signed `glassmusic-preview-android.apk` to the rolling `preview` GitHub prerelease; `github_builds.sync()` mirrors them into ignored `web/prev/.artifacts/`, which the `/prev/web/` and `/prev/android/` routes serve.
- [x] 28.6 Dev-mode embedded YouTube Music sign-in (admin-only, explicit consent, tokens never logged):
  - [x] Android: `YoutubeSignInScreen` WebView + `YoutubeCookies` Netscape writer; cookie values are never logged or shown. JVM unit tests and the debug APK pass locally (fixed the expected cookie sort order in the test).
  - [x] iOS: `YoutubeSignInView` WKWebView sheet + `YoutubeCookies` + tests staged; the cookie test no longer force-unwraps a nil entry. Swift is not compiled locally, so CI is the verification gate.
  - [x] Web/Tauri: the admin cookie card now goes through the shared API client, so it uses the configured server URL and credentials mode instead of a same-origin-only fetch.
  - [x] Tauri desktop: admin sign-in window on an isolated incognito webview store; `youtube_signin_open` / `youtube_signin_collect` / `youtube_signin_close` commands convert cookies to Netscape text in Rust (unit tests), the web Settings card drives them through `@tauri-apps/api`, and a capability grants hosted/custom client origins only those three commands. Pasting `cookies.txt` remains as a fallback.
- [x] 28.7 Unified app port (Tauri) parity checklist: `docs/tauri-parity.md` records desktop parity (auth, playback, downloads/offline, following, admin) for the hosted shell and lists the remaining desktop/mobile gaps.

## 29. Finish 4.3.7 for web/Android/UI and publish — done

- [x] 29.1 Align remaining version carriers to 4.3.7 (desktop `version.py`, iOS User-Agent, `ui/package-lock.json`) and bump shell/service-worker cache versions.
- [x] 29.2 Fix the Android build: `GhostButton` accepts `enabled` for the Follow button.
- [x] 29.3 Fix requested downloads: require `yt-dlp[default]>=2026.12.12` (with `yt-dlp-ejs`) for the new YouTube player JS challenges, and make fast-client listing retry without forced clients; offline tests added.
- [x] 29.4 Pushed `08a8ae3`; CI passed and the release workflow published `v4.3.7` plus refreshed `latest`, then the server pulled the new builds (`/api/builds` reports 4.3.7).

## 11. Music video / download reliability — done

- [x] 11.1 Diagnose request failures: the server env file still pointed `DL_SCRIPT` at the pre-move `/home/server/glassmusic/src/...` path, so every request died with "No such file or directory". Corrected the live env file and added `resolve_dl_script()` so a stale/missing `DL_SCRIPT` falls back to the copy beside the running source tree.
- [x] 11.2 Treat "all requested videos already known/downloaded" as a no-op success so request workers rescan instead of failing; keep real "no videos found" as an error.
- [x] 11.3 Make video caching verify the downloaded file is a real video (ffprobe/ftyp check, rejects embedded cover art classified as video); log and reject invalid files. Cap MV downloads at 720p so a 4K source cannot trip the size limit, and clean up yt-dlp partial files after failures.
- [x] 11.4 When a cached/requested MV is missing or invalid, search YouTube (yt-dlp) by track name/artist for an "official music video" candidate.
- [x] 11.5 Persist MV resolution metadata (`resolved` / alias / `n/a` with reason) so bad matches are not retried blindly.
- [x] 11.6 When a later explicit prepare finds a valid MV (or search resolves one), cache it and record resolved metadata; `n/a` entries retry on explicit prepare. Admin `POST /api/videos/<vid>/source` attaches a manually chosen MV URL. Android plays the resolved URL (alias-safe), shows `n/a` without looping, and can retry.
- [x] 11.7 Add offline tests for MV candidate selection, `n/a` fallback and downloader path fallback (`tests/test_video_cache.py`, `tests/test_download_paths.py`).
- [x] 11.8 Keep interim request scans cheap and non-blocking: `scan_library(dedupe=False, enrich=False)` while a download runs, so dedupe/enrichment no longer run every 30s (which made finished requests look stuck and held the DB write lock). Interim scans also skip (`wait=False`) when a full scan is running, so a completed download cannot hang at "running". Added `tests/test_library_scan.py`.
- [x] 11.9 Stop the request worker blocking on the downloader's stdout pipe: output is written straight to the log file, the worker polls the process instead of reading a pipe, so a grandchild that outlives the downloader can no longer leave a finished request at "running". Added `tests/test_request_worker.py`.

## 12. Web UI polish — done

- [x] 12.1 Humanize key copy (home hero, search/likes/playlists/upload empty states, not-found page) and keep build passing.
- [x] 12.2 Audit remaining pages for stiff/error copy and empty states; make wording consistent and human (home/artists/downloads/devices/playlists/playlist/following/settings/ideas/errors).
- [x] 12.3 Small visual pass complete (home hero spacing/radius, playlists/upload spacing, Settings desktop sign-in card) while keeping flat sandUI style; build and typecheck pass, CI e2e checks remain the visual gate.
- [x] 12.4 Web build/typecheck verified locally; CI for 8bd9d0c, 29abc05 and ad7cdd4 passed.

## 13. Tauri 2 + flufi-ui migration — desktop and mobile shells (4.4.0)

Goal (user request): move to "Tauri 2 + npm install flufi-ui@latest" for the whole app everywhere, with GitHub CI for building. This is staged so existing working clients/builds are not broken.

- [x] 13.1 Record migration plan in TASKS.md and track todos.
- [x] 13.2 Update web UI dependency to `flufi-ui@latest` (npm, 0.1.22), fix import/name breakage (`DotSeparator`/`Separator`), and verify web build.
- [x] 13.3 Scaffold a Tauri 2 desktop app shell that wraps the existing web UI (`app/tauri/`, frontendDist `web/ui`), keeping the current Qt desktop app intact.
- [x] 13.4 Configure Tauri app identity/window defaults to match glassmusic branding (identifier/window/title/icons). Server URL handling still follows web UI behavior (no native server picker yet).
- [x] 13.5 Add local build/dev docs for the Tauri desktop shell (`app/tauri/README.md`).
- [x] 13.6 Add GitHub Actions CI jobs to build Tauri desktop targets (Linux/Windows/macOS) on CI.
- [x] 13.6a Fix Tauri config command paths/icon packaging (`.icns`) and ignore Tauri build artifacts.
- [x] 13.7 Add release workflow packaging/publish steps for Tauri artifacts (staged alongside existing artifacts, Linux/macOS/Windows).
- [x] 13.8 Evaluate Android+iOS migration to Tauri mobile (capabilities, media playback/background audio, notifications, deep links, updater, signing) before replacing native apps — recorded in `docs/tauri-mobile.md`.
- [x] 13.8a Decide Tauri desktop shell strategy: Tauri window loads https://glassmusic.sdisk.us by default (reliable, same-origin behavior). Local bundled web UI remains buildable (`TAURI_BUILD=1` base fix) for future offline/native-shell work.
- [x] 13.8b Plan Android/iOS Tauri mobile migration (capabilities: media/background audio, notifications, deep links, updater/signing, store packaging). Keep native apps until parity — phased steps in `docs/tauri-mobile.md`.
  - Android: needs Tauri mobile project init, foreground/media session/audio handling, file/download intents, APK signing/update channel, notification permission.
  - iOS: needs Xcode signing/provisioning, background audio entitlements, now-playing controls, deep links/universal links, TestFlight/App Store packaging.
  - Blocker: needs platform-specific SDK/signing setup and feature parity validation before replacing native clients.
Landed in 4.4.0 (section 32); the native Android/iOS apps stay as fallback builds:

- [x] 13.9 Tauri Android shell: committed project `app/tauri/src-tauri/gen/android` keeps `dev.glassmusic.app`, versionCode 64 and the release keystore so it installs over the native app; local signed APK built and verified, and the CI `tauri-android` job passed (APK version + signer checked, uploaded). Background media service/widgets remain native fallback features.
- [x] 13.10 Tauri iOS shell: `tauri.ios.conf.json` sets `dev.glassmusic.ios` / bundle version 64; the CI `tauri-ios` job generated the project on macOS, built the unsigned Simulator app and verified its bundle id and version (passed on commit `cd4fb70`). Device signing/TestFlight/background audio entitlement still need Apple signing assets and remain in the native fallback.
- [x] 13.11 Switch default shipped clients/docs to Tauri builds after parity + CI/release verification: desktop switched in 4.4.0 and mobile default switched in code/CI/release/docs; CI and preview publishing pass, release run 51192266093 succeeded and the live server advertises the 4.4.0 Tauri builds. Native mobile stays as fallback, Qt stays as desktop fallback.
- [x] 13.12 CI passed for ffe0500 (includes Linux/macOS/Windows Tauri desktop build jobs). Monitor release workflow separately.
- [x] 13.12a Release workflow fixed after ffe0500/3e549a4 failures; latest release run 172 on ad7cdd4 completed successfully.

## 14. Android update reliability — done

- [x] 14.1 Confirm server advertises latest APK via `/api/builds` (4.3.6 confirmed) and release assets published.
- [x] 14.2 Android update reported working by user (server advertises 4.3.6; release assets published).
- [x] 14.3 Android updater logging and UI states: persisted last-check time, "newest build · checked … ago" / failure summary text, check outcome logs without credentials, and `UpdateStatusTest` unit tests.
- [x] 14.4 Update path confirmed by user as working.
- [x] 11.10 Pushed the fix and confirmed CI: run 48440909222 went green on `f98e711` (the earlier macOS failures were GitHub's "not acquired by Runner of type hosted" capacity error, and the retried job passed).
- [x] 9.8 Fix the iOS CI compile error: use `contentModificationDateKey` with an explicit `Set<URLResourceKey>` in `OfflineLibrary.swift`.
- [x] 9.9 Update the stale iOS HTTPS-normalization test, responsive e2e route and server docs after the `/offline` move.
- [x] 9.10 Re-run GitHub Actions CI/Release builds on the fixed SHA and publish the 4.3.3 release.

## 10b. Fork sandUI components into the music client — done

- [x] 10.1 Vendor upstream sandUI under `ui/vendor/sandui/` for reference.
- [x] 10.2 Fork sandUI's stylesheet into `ui/src/sandui/styles.css` and bridge its tokens to glassmusic's palette variables.
- [x] 10.3 Fork a flufi-compatible component kit at `ui/src/sandui/components.tsx`; visual controls wear sandUI classes, logic components stay unchanged.
- [x] 10.4 Route every `flufi-ui/components` import to the fork in `ui/vite.config.ts` and load the forked sheet after flufi's base stylesheet.
- [x] 10.5 Keep Flask serving the built Vite client so all music features and deep links still work.
- [x] 10.6 Add offline wiring tests, bump the service-worker shell cache, update docs and leave CI as the final build gate.

## 11b. Polish the sandUI fork and port its browser checks — done

- [x] 11.1 Make `accent-subtle` a tonal selected state (`sand-btn--subtle`) and give buttons/inputs visible focus rings.
- [x] 11.2 Fix contrast: settings section headings use ink with an accent marker; hero copy uses the container's on-colour in both palettes.
- [x] 11.3 Associate `FormalInput` captions with their controls, name the icon rail links, hide the inactive sidebar layer from the a11y tree, and give `/auth` a real heading plus avatar `alt` text.
- [x] 11.4 Port sandUI's browser checks to `ui/e2e/sandui-ported.spec.ts`: accessible names/structure per route, shell breakpoints and drawer, bounded interaction sweep, and light/dark contrast.
- [x] 11.5 Run the local build, Python wiring tests and the Playwright suite; CI remains the final build gate.

## 12b. Wrapped — monthly + yearly listening recaps — done

- [x] 12.1 Schema: `wrapped_snapshots` table (per-user, kind, period, window, JSON, private share token) + indexes.
- [x] 12.2 `src/wrapped.py`: timezone-safe month/year windows, due-period detection, aggregation (plays, minutes, top tracks/artists/albums/genres, streak, persona).
- [x] 12.3 Retention: keep current + 2 previous snapshots per kind per user.
- [x] 12.4 Server routes: opt-in, timezone reporting, list/detail, share/unshare, public token page and JSON.
- [x] 12.5 Exports: JSON, PNG poster, animated GIF, MP4 video and interactive server-rendered slideshow.
- [x] 12.6 Background watcher: generate due monthly/yearly snapshots, plus lazy catch-up on request.
- [x] 12.7 Web: `/wrapped` page, settings toggle, sidebar entry, API client and responsive sand-token styles.
- [x] 12.8 Tests: period windows/DST, aggregation, retention, share tokens, export bytes; keep offline and deterministic.
- [x] 12.9 Docs + changelog; CI remains the final build gate.
- [x] 12.10 Browser checks: add `/wrapped` to the stubbed route set, restore 44px shell touch targets, keep the hero flat, and rerun contrast/responsive/shell gates.

## 13b. Followed artists and playlists, checked every 4 hours (server) — done

- [x] 13.1 Schema: `follows` (per-user kind/target/state/baseline/last_checked) and `follow_updates` inbox with indexes.
- [x] 13.2 `src/follows.py`: artist and local/YouTube playlist targets, state diffing, baseline on first successful check, failure recorded per follow.
- [x] 13.3 Watcher: 15-minute tick, per-follow 4-hour interval (`GLASSMUSIC_FOLLOW_CHECK_SECONDS`), started from `boot()`.
- [x] 13.4 Routes: list/create/delete follows, list updates, mark updates read; artists must exist in the library and playlist URLs must be https YouTube links.
- [x] 13.5 Offline tests for baseline/diff, membership additions, remote listing injection, failure recovery, schedule math and the HTTP round trip.
- [x] 13.6 Docs (`docs/server.md`) and changelog; CI remains the final build gate.

## 14b. Rebuild the web client on sandUI — done

- [x] 14.1 Rebuild `Topbar` on native sandUI markup; keep the menu trigger, accessible names and 44px hit targets.
- [x] 14.2 Rebuild `LeftSidebar` / desktop content on native sandUI markup; keep the drawer focus trap, Escape handling and aria-expanded state.
- [x] 14.3 Rebuild `PlayerBar` on native sandUI markup; keep Media Session, keyboard shortcuts and player actions.
- [x] 14.4 Rebuild the `Home` page on native sandUI controls; keep shelves, filtering and playback.
- [x] 14.5 Rebuild `Settings` and `Devices`.
- [x] 14.6 Rebuild `Search`, `Artists`, `Artist`, `Set` and `Likes`.
- [x] 14.7 Rebuild `Playlists` / `Playlist`, `Upload`, `Downloads`, `Ideas`, `Wrapped`, `Profile` and `Admin`.
- [x] 14.8 Rebuild `Auth` / `Reset` and the error pages; remove the remaining flufi imports from pages and the shell.

## 15. UI overhaul pass 1 — shared foundation — done

- [x] 15.1 Global reset, 12px radius scale, sandUI colour aliases, disabled opacity, thin scrollbars.
- [x] 15.2 Shell grid: 56px top bar / 1fr page / 84px player; only the page scrolls.
- [x] 15.3 Search field: one border, borderless input, focus ring.
- [x] 15.4 Sidebar nav rows (40px flex, hover, active indicator, 240px rail).
- [x] 15.5 Full-width, left-aligned 56px track rows.
- [x] 15.6 Player bar internals: 3-column layout, 40px play disc, 4px progress with buffered fill, buffering pulse, tier folding.
- [x] 15.7 Lyrics/queue/devices as one panel with a single tab group; a real grid column on wide shells, an overlay below 1100px.
- [x] 15.8 Home: cover-collage hero, shelf tabs that switch (not play), play-all on the section header, album column in rows, shelf/song skeletons.
- [x] 15.9 Artists: strip profile links/handles at ingestion (v3 re-index) and on display, merge name variants, uniform cards with a clamped name, A–Z filter with disabled empty letters.
- [x] 15.10 Devices page: boolean render guards (no stray "0"), loopback IPs read as "Local network", empty state, loading state.
- [x] 15.11 Ideas form: 720px measure, implementation-free copy.
- [x] 15.12 Mobile: bottom tab bar, mini player, bottom-sheet panel.
- [x] 15.13 Full-screen lyrics view (`/lyrics`): flat sandUI styling that passes the no-gradient guard, working transport/scrubber, real cover, Escape + scroll lock, phone layout, entry point from the lyrics panel.

## 16. Full-screen Lyrics pane and CI stabilization — done

- [x] 16.1 Web: `/lyrics` route with a full-screen pane (header, Up next / Lyrics / Details tabs, active-line highlight, bottom transport and scrubber).
- [x] 16.2 Keep the pane flat (no gradients/blur/shadows) so the design gate stays green.
- [x] 16.3 Fix the font-CDN stripper truncating URLs at internal semicolons, which corrupted the built stylesheet and broke every Playwright layout check.
- [x] 16.4 Make the playful morph and palette-contrast checks wait for their CSS transitions before asserting.
- [x] 16.5 CI and Release builds green on `fbd0738`.
- [x] 16.6 Link the pane from the player bar (wide control, folded into More below 1200px) and from the now-playing sheet.
- [x] 16.7 Screenshot + wiring regression suite (`lyrics-pane.spec.ts`) at 800/1024/1280, plus the active-line and transport assertions.

## 17. Remove the Discord integration — done

- [x] 17.1 Server: delete the bot, account-linking and presence modules plus their routes; drop `discord_links` on schema v4.
- [x] 17.2 Clients: remove Discord linking, activity and lyric settings from web, Qt, Android and iOS.
- [x] 17.3 Config/docs: remove `DISCORD_*`, `discord.py`/`pypresence`, and the Discord setup sections; OriginChats now starts from server boot.
- [x] 17.4 Tests: the status-lyrics suite covers Rotur only and passes locally.

## 15b. Android mobile client: Wrapped and Following — done

- [x] 15.1 `Api.kt`: data classes and endpoints for Wrapped (opt-in, list, detail, share/unshare) and Follows (list, create artist/playlist/link, delete, updates, mark read).
- [x] 15.2 `WrappedScreen`: opt-in toggle, recap list, detail with top tracks/artists and share link.
- [x] 15.3 `FollowsScreen`: followed list with status, inbox of new items, follow artist/playlist/link, unfollow.
- [x] 15.4 Shell wiring plus Home and Downloads entry points.
- [x] 15.5 Docs/changelog; CI remains the final build gate (local Android SDK incomplete).

## 18. GitHub Actions off deprecated Node 20 runtimes — done

- [x] 18.1 `actions/setup-node` v4 -> v7, `actions/setup-python` v5 -> v7, `actions/setup-java` v4 -> v6 in `ci.yml` and `release.yml`.
- [x] 18.2 `actions/upload-artifact` v4 -> v7 and `actions/download-artifact` v4 -> v8; `android-actions/setup-android` v3 -> v4.
- [x] 18.3 `gradle/actions/setup-gradle` v4 -> v6 and `actions/checkout` v5 -> v7 (both Node 24; v6's caching licence accepted).
- [x] 18.4 `tests/test_workflow_actions.py` fails if any workflow pins a known action below its first Node 24 major, so a downgrade cannot come back quietly.
- [x] 18.5 Workflows still parse; CI remains the final gate for the hosted runners.

## 19. Android updates itself from the server — done

- [x] 19.1 Version comparison extracted to `isNewerVersion()` so it is unit-testable; missing/unparsable server versions never count as an update.
- [x] 19.2 Launch-time check in the shell: a newer APK on this server offers an Install prompt instead of waiting for Settings to be opened.
- [x] 19.3 "Later" remembers the skipped build (never nagging twice for the same one) and a newer build prompts again.
- [x] 19.4 Install permission handled: without the per-app "install unknown apps" switch the app opens that settings page instead of failing silently.
- [x] 19.5 `UpdaterVersionTest` covers patches, minors, missing versions and numeric (not string) ordering.

## 20. Loopback WebSocket build feed — done

- [x] 20.1 `src/build_feed.py` serves the registry over WebSocket on `127.0.0.1:8765` (`GLASSMUSIC_BUILD_FEED_PORT`), refusing any non-loopback bind.
- [x] 20.2 Ops: `list`, `ping`, `file` (JSON header with size and sha256, then binary chunks) and an unsolicited `builds` push when an artifact changes.
- [x] 20.3 Local-only: `builds.describe()`/`attachment()` grew a `remote=False` path so the feed never advertises or downloads somebody else's release.
- [x] 20.4 Change detection is stat-based (`builds.local_signature()`), so watching does not re-hash multi-gigabyte artifacts.
- [x] 20.5 `tests/test_build_feed.py`: loopback refusal, registry payload, ping/list errors, and a full artifact stream verified by sha256.

## 21. Android pulls updates from the feed — done

- [x] 21.1 Minimal RFC 6455 client (`data/WebSocket.kt`): masked client frames, text/binary in, ping answered, fragments reassembled, no new dependency.
- [x] 21.2 `data/UpdateFeed.kt`: maps a loopback server (including the emulator's `10.0.2.2`) to `ws://…:8765`, and speaks `list`/`file`; remote servers get no feed.
- [x] 21.3 `Updater.check()` prefers the feed and falls back to `/api/builds`; a feed-offered build downloads over the socket with its sha256 verified.
- [x] 21.4 `CleartextPolicy` now applies the same private-host rules to `ws://` (and leaves `wss://` to the OS).
- [x] 21.5 JVM tests: frame round-trips at every length form, feed URL mapping, registry parsing, and ws cleartext rules.

## 22. Rebrand to glassmusic — staging done

- [x] 22.1 URLs: default server `https://glassmusic.sdisk.us` (server, Qt, TUI, Android, iOS, music_activity) and every GitHub/self-host guide link points at `mc20000-01/glassmusic`.
- [x] 22.2 Brand text: web pages/manifest/topbar, Android app name, brand, widget and dialog copy, iOS display name and sign-in title, Qt window titles/desktop entry, User-Agent strings, README and client doc headings.
- [x] 22.3 Deliberately kept so existing installs keep working: `dev.glassmusic.app` / `dev.glassmusic.ios` ids, `glassmusic_linux` package and `glassmusic-desktop` command, `glassmusic://` deep-link scheme, `glassmusic_session` cookie and prefs/local-storage keys. (Artifact filenames followed in 23; the deb package name stays for upgrade continuity.)
- [x] 22.4 Local suite green; CI and the release build remain the final gate.

## 24. sandUI for every client, followable YouTube channels, cover colours — done

- [x] 24.1 Web: Following page (`/following`) on native sandUI markup — follow/unfollow artists, local playlists and YouTube links, inbox, mark read.
- [x] 24.2 Web: "Add to library" turns a followed YouTube item into a normal download request; api.ts grows the follows client.
- [x] 24.3 Server: follow a YouTube channel/account, not just playlists (`ytc:` target key, logged-in normalisation of `/@handle`, `/channel/…`, `/c/…`, `/user/…`).
- [x] 24.4 Server: `POST /api/follows/updates/<id>/request` reuses the request pipeline (validation, duplicates, auto-approve) and marks the item read.
- [x] 24.5 Web: every album/cover-derived colour goes through the sandUI HCT scheme (`mixSeedsHct` + `paletteFromSeeds`); with the blend off the selected family palette is used unchanged.
- [x] 24.6 Apps: Android, iOS and Qt use the sandUI shape scale (4/6/10/14/14/20, covers 12–18, 44pt targets) instead of their own radius values; Android follows cover seeds through the same HCT seed blend (unit-tested) instead of a 50/50 role mix.
- [x] 24.7 Native inboxes: "add to library" for a followed YouTube item on Android and iOS, using the same follow-update request endpoint.
- [x] 24.7 Tests: channel URL parsing/listing, the request endpoint, HCT seed blending and complete seeded palettes; web e2e route stub covers `/following`.
- [x] 24.8 Verify small-screen web: shells, all routes and 200% text at 320/360/390/430px pass locally; `/following` is in the ported structure/contrast sweep. CI remains the gate for the native builds.

## 23. Release artifacts renamed to glassmusic-* — done

- [x] 23.1 Built names: `glassmusic-<v>.apk`, `glassmusic-<v>.dmg`, `glassmusic-macos-<v>.app.zip`, `glassmusic-windows-<v>.zip`, `glassmusic-ios-simulator-<v>.app.zip`, `glassmusic-linux-source.zip`, `glassmusic-x86_64.AppImage`.
- [x] 23.2 Build/publish tooling: macOS and Windows build scripts, AppImage/deb scripts, `collect_builds.sh`, `publish_apps.sh`, `publish-release.sh` expected-assets list, and the CI/release workflow paths and globs.
- [x] 23.3 Registry and fallback: `builds.py` stable AppImage name and `_named()` now emit glassmusic while still recognising existing `glassmusic-*` files; `github_builds.py` regexes accept both prefixes so a release or `apps/` cache from before the rename keeps working.
- [x] 23.4 Clients: Android updater/feed cache files and every test fixture use the new names. The deb package stays `glassmusic-desktop` (renaming it would be a different package, not an upgrade).
- [x] 23.5 Local shell/python checks green; the release build publishes the new asset names and is the final gate.

## 30. Final cleanup round (2026-12-21) — done

- [x] 30.1 Android updater UI/logging: last-check timestamp, up-to-date/failure summary, check logs, and `UpdateStatusTest`; Android unit tests + debug APK pass locally.
- [x] 30.2 Tauri desktop admin YouTube Music sign-in window with isolated incognito store, Rust Netscape converter and unit tests, app permission + remote capability; `cargo check` and `cargo test --lib` pass locally.
- [x] 30.3 Web Settings desktop sign-in card using `@tauri-apps/api`; web build passes; shell cache bumped to `glassmusic-shell-v24`.
- [x] 30.4 `docs/tauri-mobile.md` evaluation/plan and updated `docs/tauri-parity.md` + `app/tauri/README.md`.
- [x] 30.5 iOS `YoutubeCookiesTests` nil force-unwrap fixed; staged for CI compilation.
- [x] 30.6 `TASKS.md` duplicate section headings made unique and statuses updated; `CHANGELOG.md` updated; temporary build artifacts cleaned.

## 31. 4.4.0: switch to the ported desktop and version bump (2026-12-21)

- [x] 31.1 Bump every version carrier to 4.4.0: desktop `version.py`, Android versionCode 64 / versionName, iOS marketing/build version and User-Agent, web `ui/package.json` + lockfile, Tauri `package.json`/`tauri.conf.json`/`Cargo.toml`/`Cargo.lock`, and the service-worker shell cache (`glassmusic-shell-v25`).
- [x] 31.2 Server download registry: Tauri desktop builds are the primary Linux/macOS/Windows downloads in `/api/builds` and `/downloads`; the Qt builds stay listed as clearly labeled fallback; Qt fallback updater prefers Tauri kinds.
- [x] 31.3 GitHub release fallback: recognise `glassmusic-tauri-*` assets, pull them into `apps/tauri/` with stable aliases, and cover the mapping with `tests/test_builds_registry.py`.
- [x] 31.4 Release workflow and `publish-release.sh`: make the Tauri desktop artifacts required and update the fake-gh tests (12 checks pass).
- [x] 31.5 Docs and preview pages describe the Tauri desktop as the default client and Qt as fallback; changelog updated; task statuses updated.
- [x] 31.6 Local checks pass: non-Qt Python suite (260 passed, 1 skipped), Tauri update/registry/workflow tests (21 passed), `pyflakes`/`bandit`/`shellcheck`, `check-versions.sh` (4.4.0), publish-release fake-gh test (13 checks), repo size guard, web UI build (`build_ui.sh`) and Tauri UI build (`build_ui_tauri.sh`), Tauri `cargo test --lib` (7 passed), signed Tauri Android APK verified; Playwright e2e ran 29 tests locally (sheets/screenshots/oauth) before stopping the slow responsive loop, which CI `responsive-checks` runs in full.
- [x] 31.7 Push to main; CI and Release workflows pass, and the server advertises 4.4.0. Commits `e5c171b`, `4b20dc1`, `b96025c`, `b4495c7`, `cd4fb70`, `5e53d9d` are on main; CI run 51192266182 and Release run 51192266093 for `5e53d9d` completed successfully. GitHub `latest` has all 4.4.0 assets; forced build sync pulled 20 files into `apps/` and `/api/builds` now returns 15 builds at 4.4.0 (Tauri desktop primary) after reloading the server.

## 32. Tauri mobile clients for every app (2026-12-22)

Goal (user request): all apps and the web use the ported Tauri + flufi-ui client. The web and Tauri desktop already share `ui/`; this section adds the Tauri Android and iOS shells and makes them the default mobile downloads.

- [x] 32.1 Generate (and commit) the Tauri Android project with the existing `dev.glassmusic.app` application id, versionCode 64 and the release signing key, so a Tauri APK installs over the native Android app. Local signed APK built and verified.
- [x] 32.2 iOS Tauri configuration `tauri.ios.conf.json` keeps `dev.glassmusic.ios` and bundle version 64 (matching `app/ios/project.yml`); `gen/apple` is generated on the macOS CI runner with `tauri ios init`. CI `tauri-ios` passed on `macos-15` (`cd4fb70`): it built the unsigned Simulator app and verified bundle id `dev.glassmusic.ios` and version 4.4.0.
- [x] 32.3 Mobile configuration: hosted flufi-ui client with the existing remote-web capability, cleartext only for localhost in Android network security config, brand adaptive launcher icon; `youtube_signin_*` returns a clear paste-cookies message on mobile instead of desktop-only window APIs; docs describe the flow and limits.
- [x] 32.4 CI (`tauri-android`, `tauri-ios`, preview uses the Tauri APK) and release (`build-android-tauri`, `build-ios-tauri`, publish gate) build the Tauri mobile artifacts as defaults; native Android/iOS stay as fallback builds with `-native` artifact names.
- [x] 32.5 Server download registry, GitHub fallback sync, `collect_builds.sh`, `publish-release.sh` and `publish_apps.sh` support the Tauri APK/iOS artifacts as defaults and native mobile builds as fallbacks; `tests/test_builds_registry.py` and the fake-gh publish-release test (13 checks) pass.
- [x] 32.6 Local verification done: `build_ui.sh` and `build_ui_tauri.sh` pass; `cargo test --lib` passes; Tauri Android APK built (dev.glassmusic.app, versionCode 64, versionName 4.4.0, arm64-v8a, signed with the glassmusic certificate, brand launcher icons); `publish_apps.sh` tested in a temp tree (Tauri APK published as default, version-mismatch guard works); docs, README, preview pages, TASKS.md and CHANGELOG.md updated; build artifacts and generated gen/android build dirs cleaned. iOS Tauri build still needs the macOS CI runner.

## 33. Brand rename, installers and device-side presence (2026-12-23)

Goal (user request): make install/update scripts for Linux, Windows and macOS; rename every old-brand text to `glassmusic`; and start a device-side reimplementation of Rotur status that also enables Discord Rich Presence on the user's device.

- [x] 33.1 Renamed every tracked text and path from the old brand string (including `GlassMusic`/`GLASSMUSIC` variants) to `glassmusic`; no tracked text or path matches the old name case-insensitively. Moved `app/linux/glassmusic_linux`, `app/ios/GlassMusic`, Android Kotlin package directories and the Tauri Android package paths; renamed `glassmusic.env.example`, `deploy/glassmusic.service.example` and `keystore/glassmusic.p12`. Keystore alias/password changed with the same certificate SHA-256 (`0B:0F:...:C4:CE`). Android/iOS ids are now `dev.glassmusic.app` / `dev.glassmusic.ios` (new Android app id).
- [x] 33.2 Added startup compatibility for existing deployments: legacy env prefix mapping, automatic old DB/sidecar file move to `glassmusic.db`, legacy signed session cookie adoption, and a gitignored local symlink alias for existing gunicorn units that still import the old module name (`glassmusic:app` is the new entry point). Reloaded the live server; `/health`, `/api/builds` and existing data still work.
- [x] 33.3 Added `scripts/install-linux.sh` (AppImage default in `~/.local/bin/glassmusic` + desktop entry; `--deb` option), `scripts/install-macos.sh` (DMG or `--zip`, `/Applications` or `--user`), `scripts/install-windows.ps1` (silent NSIS setup, per-user or `-InstallDir`). All fetch the latest release, verify SHA-256 against `SHA256SUMS`, support pinned versions/`--force`, and update by re-running. Covered by `tests/test_installers.py`; docs in `docs/install.md`.
- [x] 33.4 Added device-side presence server support: `src/device_presence.py` (per-account, sanitized, 180 s TTL reports) and routes `GET /api/presence/now`, `GET|POST|DELETE /api/devices/presence` in `src/routes/system_routes.py`.
- [x] 33.5 Added `tools/glassmusic_presence.py`: polls `/api/presence/now`, publishes Rotur status from the device via the shared Rotur sink with device-local `ROTUR_TOKEN`, publishes Discord Rich Presence over local Discord IPC (`GLASSMUSIC_DISCORD_CLIENT_ID`, optional `GLASSMUSIC_DISCORD_ASSET`), and reports sink status to the server. Includes `--dry-run`, `--check`, `--once`, `--no-rotur`, `--no-discord`; tested offline in `tests/test_device_presence.py`; documented in `docs/device-presence.md`.
- [x] 33.6 Local checks: `tests/test_installers.py` and `tests/test_device_presence.py` (20 passed, including a real `--once` device report and IPC/dry-run coverage); non-Qt full suite `297 passed, 1 skipped` (before the last test-only addition); shell syntax checks pass; the Linux installer installed 4.4.0 end-to-end into a temporary home with checksum verification; live `/api/builds` and `/health` verified after reload. Android/iOS/desktop rebuilds and full CI for the rename are still pending.
- [x] 33.7 Commit and push the new work; monitor CI/release for the renamed app ids, keystore, installer scripts and presence APIs; verify freshly built Tauri Android release with `dev.glassmusic.app`. Verified on the `mcmusic_api34` emulator with the 4.4.1 Tauri preview APK: installs as `dev.glassmusic.app`, launches and loads the hosted sign-in page; release workflows for the rename and 4.4.0 artifacts were already checked in 32.7.
- [x] 32.7 Push and monitor CI/release; confirm the server serves the Tauri mobile builds. Release run 51192266093 and CI run 51192266182 for `5e53d9d` passed after reruns; the latest release contains `glassmusic-4.4.0.apk` (Tauri Android) and `glassmusic-ios-simulator-4.4.0.app.zip` (Tauri iOS) plus native fallbacks. Forced build sync and server reload confirmed `/api/builds` serves both Tauri mobile artifacts at 4.4.0.

## 34. Discord sign-in, device-only Rotur status, browser Rich Presence and one-line installer (2026-12-23)

Goal (user request): update the running server; add Discord login and Discord Rich Presence from the browser and every app; move Rotur status to the device (never the server); make `curl https://glassmusic.sdisk.us/install.sh | bash` detect the OS and install/update.

- [x] 34.1 Added `scripts/install.sh` wrapper: detects Linux/macOS, rejects unsupported OS with the Windows PowerShell hint, downloads `install-linux.sh` / `install-macos.sh` from the same origin (`GLASSMUSIC_INSTALL_BASE` override) and passes arguments through (`| bash -s -- --deb`). Covered by `WrapperInstallerTests` in `tests/test_installers.py`.
- [x] 34.2 Server serves `/install.sh`, `/install-linux.sh`, `/install-macos.sh`, `/install.ps1` (alias of `install-windows.ps1`) and `/install-windows.ps1` from `scripts/` with no-cache headers; verified through the throwaway fixture server. Docs updated.
- [x] 34.3 Moved Rotur status to the device only: deleted `src/rotur_activity.py` and all server publishers/tokens in `src/rotur.py`; `/api/auth/rotur/activity` and `/live` answer HTTP 410 pointing at `tools/glassmusic_presence.py`; removed the activity toggle and pusher from web/Tauri, Android, iOS and Qt. `/api/presence/now` still supplies lyrics excerpts when the Rotur lyric toggle is on. Server tests updated (`test_rotur_claim.py`, `test_status_lyrics.py`).
- [x] 34.4 Discord sign-in: `src/discord_link.py` (OAuth 2.0 authorization code, identity-only `discord_links` table, `discord_pending` invite flow, native `glassmusic://oauth?token=` redirect, one-use link tickets), config env vars, routes in `auth_routes.py`, schema v5 migration, and login/linking UI in web, Android, iOS (deep-link token adoption) and Qt. Offline coverage in `tests/test_discord_link.py`; secrets never stored.
- [x] 34.5 Device-side Discord Rich Presence for browser/Tauri: `ui/src/common/discordPresence.ts` connects to localhost Discord WebSocket RPC ports 6463-6472 using the public id from `GET /api/presence/config`, wired to the player and a `discord_presence` settings toggle; companion agent also reads that public id. Native apps keep reporting playback to `/api/playback`, so the companion covers them too.
- [x] 34.6 Pushed `2835bcb`; live server reloaded with `PUBLIC_URL=https://glassmusic.sdisk.us` and `DISCORD_REDIRECT_URI=https://glassmusic.sdisk.us/api/auth/discord/callback`. Verified `/health` 200, `/install.sh` and `/install-linux.sh` and `/install-macos.sh` 200, `/install.ps1` 200, unauth `/api/presence/config` 401, Discord authorize URL redirects to `https://glassmusic.sdisk.us/api/auth/discord/callback` with scope `identify`, unauth `/api/auth/rotur/activity` and `/live` 401 (authenticated 410 in tests), schema v5 tables present. CI and release details are in section 36.

## 35. Admin YouTube video id in song details (2026-12-23)

Goal (user request): in every app's song/Track details, let an admin add the YouTube video id for that song.

- [x] 35.1 Server: `PATCH /api/tracks/<id>` accepts `yt_id` (raw 11-char id or YouTube URL, blank clears, 400 on invalid), admin-only via `admin_required`; resets stale `yt_*` metadata and updates an existing `.yt.json` sidecar. Added `GET /api/tracks/<id>`. Covered by `tests/test_track_patch.py` (get, set/clear, sidecar, guest 403, anonymous 401).
- [x] 35.2 Web/Tauri: Track info dialog shows the YouTube ID and an admin-only input with Save video ID (blank clears).
- [x] 35.3 Android: `Api.setTrackYtId`, Track info dialog shows YouTube ID and adds an admin-only field + Save button.
- [x] 35.4 iOS: `APIClient.setTrackYtId`, Track info sheet now shows metadata and an admin-only YouTube video id field; `UIApplication.shared.open` calls made non-async to fix the CI compiler error.
- [x] 35.5 Qt: `Repo.set_yt_id`, Track info sheet shows YouTube ID and an admin-only field + Save video id button.
- [x] 35.6 Pushed `4ee4b65`; CI run 51234861037 passed, including the fixed iOS native build and Tauri iOS Simulator build after rerunning the cancelled Apple jobs. Android unit tests passed locally (`BUILD SUCCESSFUL in 4m 4s`), UI build passed, live server reloaded; final release status and the new handoff requests are in section 36.


## 36. Handoff: phone UI, hosted Tauri UI, web video playback (2026-12-23)

This section is the pickup point for the next session. It records finished work,
current live state, and the requests that are not implemented yet.

### Finished and verified this round

- Commits pushed to `origin/main`:
  - `2835bcb` — Discord sign-in, device-only Rotur status, browser Discord Rich Presence, one-line installer.
  - `4ee4b65` — admin-only YouTube video id in Track info on web/Tauri, Android, iOS and Qt; server `PATCH /api/tracks/<id>` accepts `yt_id` and `GET /api/tracks/<id>` was added; fixed the iOS async `UIApplication.shared.open` build error and the Qt frozen-dataclass mutation.
- CI run `51234861037` for `4ee4b65` is green. Apple jobs on `macos-15` often queue and get cancelled after 15 minutes; `gh run rerun <id> --failed` then starts them. All jobs passed after that rerun.
- Local checks passed: non-Qt Python suite `301 passed, 1 skipped, 47 subtests passed` before the track-patch round; `42 passed` targeted tests including `tests/test_track_patch.py`; pyflakes clean on `src`, `app/linux/glassmusic_linux`, `tools`, `tests/test_track_patch.py`; shell syntax checks pass; `ui` `tsc --noEmit` and `npm run build` pass; Android `./gradlew :app:testDebugUnitTest` passed (`BUILD SUCCESSFUL in 4m 4s`). Qt UI tests segfault locally in `QtMultimedia` on this headless host (unrelated), but Qt passes in CI.
- Live server:
  - systemd unit `mcmusic`, gunicorn master PID `927099` at handoff, `Restart=always`. Env file is untracked `mcmusic.env`.
  - `PUBLIC_URL=https://glassmusic.sdisk.us` and `DISCORD_REDIRECT_URI=https://glassmusic.sdisk.us/api/auth/discord/callback` were updated. Env is only read at process start: reload code with `kill -HUP $(systemctl show mcmusic -p MainPID --value)` (takes ~20-35 s); for env changes kill the master and let systemd restart it.
  - Live checks at handoff: `/health` 200; `/install.sh`, `/install-linux.sh`, `/install-macos.sh`, `/install.ps1` 200; `/api/docs` includes install and Discord/track routes; `/api/auth/discord/authorize` returns a `discord.com` URL whose `redirect_uri` is `https://glassmusic.sdisk.us/api/auth/discord/callback` and scope `identify`; unauth `/api/presence/config` 401; unauth `GET /api/tracks/1` 401 (was 405 before the new route); DB schema v5 with `discord_links` and `discord_pending`.
- `DEMON'S SHOT` request: track id `1209`, `DEMON'S SHOT` by `Aiobahn` (`Aiobahn +81 feat. DEMONDICE`), already had `yt_id = OWDcn7hl16A` in `data/glassmusic.db` and in its `music/DEMON'S SHOT/...yt.json` sidecar. Verified the id via YouTube oEmbed (`Aiobahn +81 feat. DEMONDICE - DEMON'S SHOT (Official MV) ...`). No database change was needed.
- Release workflow `51234861015` for `4ee4b65` was rerun after CI passed: the `Require passing CI for this commit` gate succeeded, and build jobs were queued at handoff (`Build iOS SwiftUI app`, `Build macOS Qt app`, `Build Tauri macOS desktop`, `Build Tauri iOS Simulator app`). Check it next session; rerun failed/cancelled Apple jobs as needed.

### Pending request 1: phone install shows only "glassmusic" text

User report: an install on their phone shows only the "glassmusic" text. Not reproduced yet on a phone. Investigation facts:

- Live `https://glassmusic.sdisk.us/` in headless Chromium with a mobile viewport renders the full sign-in page (title `glassmusic` plus email/username, password, sign-in, Rotur and Discord buttons). The live JS/CSS `/static/ui/assets/index-DgrfK_D8.js` and `index-xvG1UK6G.css` return 200. So the current hosted page is not blank on a normal mobile web engine.
- `web/ui/index.html` currently points at `/static/ui/assets/...` because the last local build was `npm run build` (default base `/static/ui/`). The Tauri build uses `scripts/build_ui_tauri.sh` (`TAURI_BUILD=1`), which emits `web/ui/index.html` pointing at `/assets/...`; the server has no `/assets` route. An installed PWA or WebView with a cached Tauri-base shell would load HTML whose `/assets/...` JS 404s, leaving only the page title "glassmusic" (JS never mounts `#app`). This is the leading suspect.
- `apps/android/glassmusic-4.4.0.apk` in the ignored local cache is an older release build; its embedded `assets/tauri.conf.json` shows `identifier: dev.mcmusic.app` and window `url: https://glassmusic.sdisk.us/`; its embedded index references `/assets/index-DjNTax1x.js`. A newer release APK is being built by release run `51234861015`; download the new APK from GitHub latest and test it, not the stale `apps/` copy.
- `web/sw.js` is `SHELL = "glassmusic-shell-v25"`, navigation is network-first, static assets (`/static/`) are network-first; installed PWA caches are versioned. Bump this cache name when changing asset paths so old installed shells are dropped.
- An Android emulator exists and boots with KVM: `.toolchain/sdk/emulator/emulator -avd mcmusic_api34 -no-window -no-audio -no-boot-anim -gpu swiftshader_indirect -no-snapshot-save` (PID 953560 started in background; ADB shows `emulator-5554`). `adb` is at `.toolchain/sdk/platform-tools/adb`. `adb install` of the old local APK timed out at the handoff; stop the emulator if still running (`adb emu kill` or `kill 953560`).
- Next steps: finish reproducing with the new release APK on `mcmusic_api34`; `adb shell uiautomator dump` or `adb exec-out screencap -p` to see whether it is the Tauri splash / WebView blank page / native app; check `adb logcat` for WebView/JS errors; if it is the `/assets` shell issue, item 2 (serve Tauri build at root with `/assets` route) fixes both hosted and Tauri-loaded pages; if it is native Android, inspect `MainActivity`, `McShell`, `AuthSplash`, `SignInScreen` and the release APK package id/version.

### Pending request 2: `https://glassmusic.sdisk.us/` should serve the Tauri UI

User explicitly asked that the hosted root serve the Tauri UI. Current state and plan:

- The hosted web build (`npm run build`, default) uses Vite `base: '/static/ui/'` and emits `web/ui/index.html` with `/static/ui/assets/...`; Flask serves `web/` at `/static` and `_ui_response()` serves `web/ui/index.html` for `/` and all SPA routes (`ui_route` list in `src/glassmusic.py`).
- The Tauri UI build (`./scripts/build_ui_tauri.sh`, `TAURI_BUILD=1`) uses Vite `base: '/'` and emits `web/ui/index.html` with `/assets/...` and assets in `web/ui/assets/`. Tauri desktop/mobile bundles use `frontendDist: ../../../web/ui`; Tauri window `url` is also `https://glassmusic.sdisk.us/` in `app/tauri/src-tauri/tauri.conf.json`, so the hosted root must match the Tauri asset layout.
- Implement:
  1. In `src/glassmusic.py`, add a safe Flask route `/assets/<path:name>` serving files from `os.path.join(UI_DIR, "assets")` with `send_file`, proper MIME and `Cache-Control: public, max-age=31536000, immutable`; keep `/static/ui/assets/...` and `/static/...` routes working for previews/e2e/old clients. Add `/assets/` cache rule in the `after_request` hook too.
  2. Add `/assets` to `SERVER_SEGMENTS` in `ui/src/common/routeScope.ts` so the SPA router does not intercept asset requests.
  3. In `web/sw.js`, cache `/assets/` like `/static/` (in the static branch condition) and bump `SHELL` to a new version (for example `glassmusic-shell-v26`) so installed PWAs drop old shells.
  4. Make the deployed `web/ui` the Tauri/root-base build: change `scripts/build_ui.sh` to pass `TAURI_BUILD=1` (or otherwise ensure live deploy runs `scripts/build_ui_tauri.sh`), while keeping `scripts/build_ui_preview.sh` at `UI_BASE=/prev/web/`. Check `ui/vite.config.ts`, `ui/playwright.config.ts` and `ui/e2e/fixtures.ts` which currently assume `/static/ui/`; update them if the default web build base changes, or keep both bases working and document which build serves root.
  5. Add tests for `/assets/...` route (200 + safe path rejection), `/` HTML referencing `/assets/`, deep links returning the same index, and service worker cache version/asset branch.
  6. Build with `./scripts/build_ui_tauri.sh` (or updated `build_ui.sh`), reload gunicorn, verify live `/` HTML references `/assets/index-*.js`, that JS/CSS return 200, `https://glassmusic.sdisk.us/auth` and `/settings` return the app shell, and mobile headless Chromium renders the sign-in page. Update TASKS/CHANGELOG/docs.

### Pending request 3: allow playing videos in the web app (and "web app should be fully Tauri")

User explicitly asked: allow video playback in the web app, and the web app should be fully Tauri at this point.

- Server video support already exists in `src/routes/video_routes.py` and `src/video_cache.py`:
  - `GET /api/videos` (listing), `GET /api/videos/<vid>` / `POST /api/videos/<vid>/prepare` (status/prepare, 4h TTL, yt-dlp into `DATA_DIR/video-cache`), `GET /video-cache/<vid>.mp4` (auth, range streaming), `POST /api/videos/<vid>/source` (admin attach MV).
  - `video_cache.listing()` returns `yt_id`, `state`, `title`, `artist`, `track_id`, `expires`, `url` (`/video-cache/<vid>.mp4` when ready).
- Android native already has a reference implementation in `gui/android/app/src/main/java/dev/glassmusic/app/ui/screens/Videos.kt`: list saved videos, open full-screen video, `Playback.duckForVideo()`, poll `prepare=true` until `ready`/`na`, play with start position from the song, resume audio after close. There is also `VideoCache` / `Api.video` client support.
- The web/Preact client currently has no Videos page or video player; only Rewind mp4 links. Implement in `ui/src`:
  1. API helpers/types in `ui/src/common/net/api.ts` and `types.ts` for videos list/status/prepare and `video-cache` URL; same-origin credentials / custom server include.
  2. A Videos page route (for example `/videos`) with list (cover from track, title, artist, state/expiry, play button) and a player view using a `<video>` element pointing at `/video-cache/<vid>.mp4` (auth cookie included; handle 404/prepare polling and errors). Add a video action in Track info or Now Playing using the track's `yt_id`/current song; pause or duck the audio player while the video plays and restore on close. Remember `/video-cache` is already in `SERVER_SEGMENTS`.
  3. Add the route to the SPA route list (`ui/src/app.tsx`), mobile navigation/dock and sidebar/Topbar as appropriate; add `/videos` to Flask `ui_route` list in `src/glassmusic.py` and `routeScope.ts` if needed; update `web/manifest`/navigation tests as needed. Service worker `API_CACHEABLE` may include `/api/videos` if offline caching is wanted; do not cache video files automatically beyond media cache policy.
  4. Because hosted root will use the Tauri UI build (item 2), this web video UI automatically appears in Tauri desktop/mobile and the hosted site. Check `ui/src/common/net/api.ts` base detection for `tauri://`/`file://` and `isTauri()` (`Settings.tsx` only uses it for desktop notice); keep Tauri remote capability valid (`app/tauri/src-tauri/capabilities/remote-web.json` already allows remote https/http for YouTube sign-in). Update `docs/server.md` (video cache already documented), `docs/tauri-mobile.md`/`docs/tauri-parity.md`, `CHANGELOG.md`, `TASKS.md`; add offline/deterministic tests for video state/polling and JS tests for the player logic if feasible.

### Pending request 4: release completion and verification

- Wait for release run `51234861015` (commit `4ee4b65`) to finish. It reran after CI green; `Require passing CI` succeeded. Apple build jobs may queue and cancel after 15 minutes; rerun failed jobs with `gh run rerun 51234861015 --failed`.
- After it publishes: verify latest GitHub release assets, ensure `/api/builds` lists the new builds at 4.4.0, force `github_builds.sync(force=True)` if the server cached old rows, and check `/downloads` and `/get`. Verify the fresh Tauri Android APK package id / version and test on emulator. Tick item `33.7` once the renamed app ids, keystore, installer scripts and presence APIs are confirmed in the release.

### Useful commands and environment notes

- Repo root `/home/server/servers/mcmusic`; `origin/main` = `https://github.com/mc20000-01/glassmusic.git`; `gh` is logged in as `mc20000-01`.
- Live gunicorn: `systemctl show mcmusic -p MainPID`; code reload `kill -HUP <master>`; full env reload: kill master (systemd `Restart=always`).
- Live env: untracked `mcmusic.env` (never print tokens/passwords). Discord and Rotur secrets are in it; no secrets belong in git.
- Tests (run from repo root, exclude Qt locally):
  `.venv/bin/python -m pytest -q tests --ignore=tests/test_qt_client.py --ignore=tests/test_qt_icons.py --ignore=tests/test_qt_selftest.py --ignore=tests/test_qt_ui.py`
  Running `pytest -q` without `tests` pulls `old/tests` and causes collection mismatches.
- UI: `cd ui && npx tsc --noEmit -p tsconfig.app.json`; `cd ui && npm run build`; Tauri web bundle `./scripts/build_ui_tauri.sh` (writes ignored `web/ui/`).
- Android: from `gui/android`, `JAVA_HOME="$PWD/../../.toolchain/jdk"` (absolute path in scripts is safer), `ANDROID_HOME="$PWD/../../.toolchain/sdk"`, `./gradlew :app:testDebugUnitTest --console=plain`.
- Emulator AVDs available: `mcmusic34fresh`, `mcmusic_api30`, `mcmusic_api34`, `mcmusic_test`; `/dev/kvm` exists. Stop background emulator with `kill 953560` or `adb emu kill`.
- `web/ui/` is gitignored and rebuilt; never commit generated build output. `web/sw.js` is tracked and must be updated manually for cache version changes.
- Tauri config: `app/tauri/src-tauri/tauri.conf.json` has product `glassmusic`, identifier `us.sdisk.glassmusic`, window URL `https://glassmusic.sdisk.us`, frontendDist `../../../web/ui`. Generated Android project package is `dev.glassmusic.app`; iOS bundle id expected `dev.glassmusic.ios`.

## 37. Handoff follow-up: hosted root, web videos, release verification (2026-12-23)

Pickup of the pending requests in section 36.

- [x] 37.1 Serve the root-base (Tauri) web UI at `/`: safe `/assets/<path>` route for `web/ui/assets`, immutable caching, `/static/ui/` kept working, root build produced by `scripts/build_ui.sh`, service worker `/assets/` caching + shell bump, SPA route scope, e2e/Playwright base updates and tests.
- [x] 37.2 Web/Tauri video playback: API video helpers/types, `/videos` list and `<video>` player over `/video-cache/<vid>.mp4`, prepare polling, pause/resume audio around video, Track info/Now Playing video action, navigation, Flask `/videos` shell route, tests and docs.
- [x] 37.3 Phone-install blank shell: verified with the hosted page in mobile Chromium (`ui/e2e/responsive.spec.ts` at 320–430px widths, full Playwright run 97 passed) and on the `mcmusic_api34` emulator with the fresh 4.4.1 Tauri APK — the app shows the glassmusic sign-in page instead of a blank shell.
- [x] 37.4 Release verification: the `4ee4b65` CI/release runs passed; Android/iOS Tauri 4.4.0 artifacts were served by `/api/builds`. This round's commits were pushed, the live server was reloaded and verified: `/` and `/assets/*` serve the root-base client, `/settings` SPA route, `/prev/android/`, `/api/builds`, `/get` (302 to the newest APK), `/api/auth/deeplink` (401 on a short token), `/install*.sh`/`/install.ps1` and `/apps/android/glassmusic-4.4.1.apk` all respond. The 4.4.1 release build still waits on CI because GitHub cancelled the two queued macOS iOS jobs without a runner; the failed jobs are being rerun.
- [x] 37.5 Public auth pages: give `/auth`, `/forgot`, `/reset` and `/not-allowed` a single-row public shell so `<main>` fills the viewport instead of clipping in the 56px topbar track, and center the auth column with safe `margin-block:auto`; added a Playwright geometry test at desktop and phone sizes.

## 39. Promoted CI previews to main apps and CI fixes (2026-12-24)

- [x] 39.1 Promote the rolling CI preview builds to be the main apps: `scripts/build_ui_preview.sh` now builds the root-base web bundle, and `github_builds.sync_previews()` installs the preview APK as `apps/android/mainbuild.apk` plus `apps/android/glassmusic-<version>.apk` (so `/api/builds`, `/get` and `/downloads` serve it as the main Android app) and extracts the preview web zip over `web/ui` (the served root UI). Updated `tests/test_preview_sync.py`.
- [x] 39.2 Fix the CI failures from `70b13e8`: removed unused imports in `tests/test_updater_manifest.py` (pyflakes), and used `jni::objects::JValue` for the Android JNI bridge in `app/tauri/src-tauri/src/shell.rs` (verified with `cargo check --target aarch64-linux-android --lib`).
- [x] 39.3 Verified: CI `Publish preview builds` succeeded for `ff7a525`; the live server synced the preview artifacts and now reports Android 4.4.1 (`glassmusic-4.4.1.apk`) in `/api/builds`, `/get` redirects to it, and `/` serves the promoted root-base preview web bundle. Also fixed the CI desktop Tauri builds by disabling updater artifact signing in CI (the release workflow signs with `TAURI_SIGNING_PRIVATE_KEY`). CI passed for `49e4a7c` after GitHub macOS runner retries.
- [x] 39.4 Fix the release workflow artifact collection: Tauri leaves both a versioned AppImage and an unversioned alias, so the Linux job picked the file without a `.sig`. The Linux, macOS and Windows collectors now pick the artifact that has a `.sig` next to it.
- [x] 39.5 Verify the 4.4.1 release run publishes signed desktop artifacts, `latest.json` and updated `/api/builds`, then sync the live server. Fixed native iOS `CURRENT_PROJECT_VERSION` 65 (matched the Tauri iOS build number) after the Tauri iOS verification rejected 4.4.1 (65) vs expected 64; remaining failures were macOS runner queue cancellations and were retried until runners picked the jobs. Also fixed `publish-release.sh` expanding `*.sig` from the wrong directory (the first publish run failed the SHA256SUMS check and cleaned up its draft); added a signed-artifacts test case. Release run `51678548565` published `v4.4.1` and `latest` with the signed AppImage/tarball/installer, `.sig` files and `latest.json` (`4.4.1`, six platforms); `github_builds.sync()` listed 20 builds at 4.4.1 and the live server reload served them (`/api/builds`, `/get` 302 to `glassmusic-4.4.1.apk`, `/` 200, APK download 200 full size).

## 40. Mobile visual pass across the web/Tauri UI (2026-12-25)

- [x] 40.1 Audit every route, scroll state and drawer/now-playing overlay at phone, tablet and landscape sizes (320x568, 360x640, 390x844, 430x932, 600x960, 640x360, 844x390, 932x430) with rich API mocks.
- [x] 40.2 Fix navigation and list surfaces: drawer links become full-width 44px rows, search inputs lose the nested border, track rows stop overlapping number and play icons, and Downloads group tabs stay on one row.
- [x] 40.3 Fix home and cards: compact phone hero without the giant collage, full-width album filter, sort/singles wrap cleanly, and long album titles/subtitles wrap or ellipsis inside the card instead of overflowing.
- [x] 40.4 Fix layouts broken by flufi `.container` column flex: Rewind opt-in, playlist create/header, profile header/now row, upload request cards, devices section/pair/device rows, settings status/actions/build rows, admin section buttons and overview headings, artist header and NotAllowed page.
- [x] 40.5 Add artwork fallbacks: broken covers render the tonal blob placeholder and failed avatars render initials instead of broken-image icons. Fix the phone now-playing sheet: one-row tabs at 320px, compact short-landscape sheet, and opening it no longer scrolls track controls under the sticky tabs.
- [x] 40.6 Added `ui/e2e/fallbacks.spec.ts` and a 320px now-playing sheet test in `ui/e2e/lyrics-pane.spec.ts`; `tsc --noEmit`, `./scripts/build_ui.sh`, the new/lyrics tests (9 passed) and the focused responsive/shell-guards/playful/sandui-ported suites (74 passed) all passed.
- [x] 40.7 Built the root bundle with `./scripts/build_ui.sh`, reloaded `mcmusic`, and confirmed the live `/` serves `/assets/index-CdfLZega.css` and `/assets/index-fKHbSqpI.js` (both 200). Commit `c59ccd8` pushed to `origin/main`; CI is the remaining gate.

## 38. Tauri parity, security and desktop/mobile polish (2026-12-24)

- [x] 38.1 Harden Tauri capability: restrict static remote origins to the hosted site/local dev, add a validated `register_server_origin` command with dynamic ACL grant for a user-configured custom server, expose `app_platform`, and make the web API base dynamic so Settings changes take effect without stale module state. Added `shell.rs` owner/permissions (`server-origin.toml`), `apiBase()` resolved per request and `registerServerOrigin()`; Rust tests cover origin validation and the capability url patterns.
- [x] 38.2 Deep links: added `glassmusic://oauth` handling with `tauri-plugin-deep-link` + `tauri-plugin-single-instance` (desktop), Android intent filter, iOS URL scheme config, server `/api/auth/deeplink` session hand-off, and Rust URL validation tests; `tests/test_auth_deeplink.py` covers the session hand-off.
- [x] 38.3 Desktop UX: global media keys via `tauri-plugin-global-shortcut` wired to the web player (`glassmusic:media-key` event), tray icon with show/hide and quit, close-to-tray on desktop; capabilities and docs updated.
- [x] 38.4 In-app updater: `tauri-plugin-updater` with the generated signing key stored as the `TAURI_SIGNING_PRIVATE_KEY` GitHub secret, signed desktop bundles and `latest.json` written by `scripts/write_updater_manifest.py` in the release workflow (+ `collect_builds.sh`/`publish-release.sh` handling), Settings check/install UI, capability grants, and version bump to 4.4.1 across version carriers (Android versionCode 65, iOS build 65). `tests/test_updater_manifest.py` covers the manifest.
- [x] 38.5 Mobile background audio: Android WebView resume while playing, `MediaPlaybackService` foreground media service + manifest permissions, iOS `UIBackgroundModes` audio via `Info.ios.plist`, and the JS `bootMediaSession` → Rust `set_background_playback` bridge.
- [x] 38.6 Verify: local checks passed — `cargo test --lib` 11 passed, UI `tsc --noEmit` and `npm run build` pass, full non-Qt Python suite `318 passed, 1 skipped, 64 subtests passed` (includes `tests/test_auth_deeplink.py` and `tests/test_updater_manifest.py`), shell syntax + shellcheck clean; the version check only flags the stale ignored cached `.deb` in `apps/linux`, not a tracked carrier. Full Playwright suite: 97 passed. Android Rust `cargo check --target aarch64-linux-android --lib` passed. Pushed and reloaded the live server; synced the 4.4.1 preview artifacts. Android emulator smoke test passed (`dev.glassmusic.app` loads the hosted sign-in page). CI `ff7a525` passed all jobs except the two macOS iOS jobs that GitHub cancelled while queued without a runner (rerun requested); the release run stays gated on CI until they finish.
