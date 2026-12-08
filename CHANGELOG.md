# Changelog

Every landed change gets a line here. Newest first.

- Android mobile client: added Wrapped screen (opt-in monthly/yearly recaps with top tracks, artists and share link) and Following screen (followed artists/playlists, inbox of new items, follow/unfollow, artist/playlist/link targets), wired into the shell with Home and Downloads entry points. Android local build unavailable in this environment; CI remains the final gate.

- Web rebuild: rebuilt `Settings` and `Devices` on native sandUI controls (labels, disclosure buttons, pairing code, token rows), keeping account/link/sync and device management logic. Replaced the shell's flufi wrappers with native sandUI markup — `Topbar`, the desktop/mobile `LeftSidebar` and `PlayerBar` now render plain elements with the same ids, classes, accessible names and behaviours (drawer focus trap, 44px hit targets, Media Session, keyboard shortcuts). Rebuilt the `Home` page on native sandUI controls while keeping its shelves, filters and playback logic. Build, `tests/test_sandui_fork.py`, the ported structure/drawer checks and the shell layout guards pass locally.

- Server: added followed artists and playlists checked every 4 hours (`src/follows.py`). Follows keep a per-user inbox of new tracks/playlist entries with unread counts; the first successful check only records a baseline, remote YouTube playlists are read with yt-dlp in flat mode (nothing auto-downloads), failures are stored per follow, and the 15-minute watcher honours `MCMUSIC_FOLLOW_CHECK_SECONDS` (default 14400). New `GET|POST /api/follows`, `DELETE /api/follows/<id>`, `GET /api/follows/updates` and `POST /api/follows/updates/read` routes, with offline tests.

- Web a11y: restored 44px touch targets in the top bar and player bar, kept the playful play/pause blob morph, synced `--player-h` with the taller dock, kept the Wrapped hero flat (no gradient), removed blur/glass/shadow primitives, bundled Lexend again, and added `/wrapped` to the stubbed browser-route set.

- Wrapped: add opt-in monthly recaps plus a larger yearly recap rendered server-side per user. Yearly window runs Jan 1 00:00 to Dec 1 00:59 local time and publishes at 01:00 on Dec 1; monthly/yearly snapshots keep the current + two previous, private share links are opt-in, and exports include JSON, PNG, GIF, MP4 and an interactive slideshow.

- Web: ported sandUI's Chromium checks into the Playwright suite (`ui/e2e/sandui-ported.spec.ts`): accessible names and structure on every route, shell navigation at each breakpoint, the mobile drawer, a bounded non-destructive interaction sweep, and light/dark contrast checks.
- Web a11y: `FormalInput` now wraps its control in a real `<label>`, the collapsed icon rail has screen-reader names, the inactive sidebar layer is removed from the tab order/a11y tree, `/auth` has a heading, and avatars carry `alt` text.
- Web: polished the sandUI fork — tonal `accent-subtle` selected states, focus-visible rings, readable settings headings and hero copy, and clearer card/tab/table surfaces in both palettes.
- Web: forked sandUI into the music client instead of replacing it. The upstream kit is vendored under `ui/vendor/sandui/`, the forked component kit at `ui/src/sandui/` now backs every `flufi-ui/components` import, and the sandUI stylesheet follows mcmusic's active palette. All pages, playlists, playback, settings and admin keep working; service-worker shell cache bumped and offline tests added.

- Release: published v4.3.3 and refreshed the rolling `latest` release after CI and Release builds both went green on `f8334c9`.

- iOS tests: bare-host server URLs now expect the HTTPS default, with coverage for explicit HTTP URLs so older servers still work.
- Web tests/docs: responsive e2e covers `/offline` instead of the server-owned `/downloads`; server docs list `/offline`/`/ideas` and drop the removed MDL state file.

- iOS CI: fixed `OfflineLibrary.swift` resource keys so the iOS Simulator build compiles on current Xcode SDKs (`contentModificationDateKey`, explicit key set).

- Web: moved the grouped offline Downloads page to `/offline` so the sidebar reaches it instead of Flask's public client-build page at `/downloads`; added the SPA deep-link route.
- Dev tools: `tools/screenshot_ascii.py` accepts Playwright storage state for signed-in previews and no longer emits a Pillow `getdata()` deprecation warning.

- Repo: marked the release task complete after the first push; CI verifies the pushed SHA.

- Repo: added `AGENTS.md`, `TASKS.md`, `docs/server.md`, and refreshed active docs after the MDL removal.
- Downloads: server exposes each track's library `folder`; web, Android and iOS store title/artist/album/folder metadata and group downloads by Folder/Album/Artist/Song with chips.
- iOS: added a persistent offline index, Save/Remove offline track-menu actions, grouped Downloads rows, and session-username mismatch sign-out.
- Web: restyled Downloads (hero, stats, controls, group cards, empty states) and added `tools/screenshot_ascii.py` for Playwright screenshot -> terminal ASCII previews. Added Ideas page to desktop and mobile navigation.
- Android: download grouping tests; fixed two pre-existing compile errors in Likes and Search; removed MDL shuffle calls; sign out when the verified username changes.
- Desktop/Linux: removed MDL queue ranking and local random-shuffle special cases; radio now uses the deterministic mix endpoint.
- Server: removed `/api/model/rank`, `src/next_song_model.py` and `algo/`; added deterministic `src/mix.py` plus read-only `GET /api/mix/<id>` and rewired home/radio ordering.
- Server: added local `tools/tag_songs.py` tagger (optional llama.cpp, deterministic fallback) and docs; its tags feed the mix scorer.
- Server: added Ideas endpoint (`GET|POST /api/ideas`) writing sanitised one-line submissions to gitignored `userideas.md`, with count-only access for listeners and entries for admins.
- Server: added admin Terminal endpoints with allowlisted commands; raw shell is opt-in via `MCMUSIC_ADMIN_SHELL=1`, argv-only, 5s timeout, cwd restricted and audit-logged.
- Server: added per-status lyric toggles (`status_lyrics`, `rotur_lyrics`, `discord_lyrics`) and 90-char excerpts in Discord/Rotur activity; web, Android and iOS settings updated.
- Session safety: web, Android and iOS sign out when a stored session resolves to a different username; added Android identity tests.
