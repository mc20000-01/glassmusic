# Changelog

Every landed change gets a line here. Newest first.

- Bumped app/web version carriers to 4.3.4 (desktop, Android versionCode/name, iOS marketing/build version and User-Agent, web package version) and bumped shell/service-worker cache versions so clients pick up the new release shell.
- Fixed "downloads stopped working": the live service env file still pointed `DL_SCRIPT` at the pre-move `/home/server/mcmusic/src/...` path, so every request failed immediately with "No such file or directory". Corrected the env paths and added `resolve_dl_script()` so a stale `DL_SCRIPT` falls back to the downloader beside the running source tree (tested end-to-end with a real request URL).
- Interim request scans no longer wait behind a full library scan (`wait=False`): if a scan is already running the worker skips that pass, so a finished download cannot sit at "running" indefinitely. Also stopped a stray test fixture server that was holding memory.
- Request worker now runs interim library scans without duplicate-folding/enrichment (`scan_library(dedupe=False, enrich=False)`); previously those ran every 30 seconds during a download, which held the write lock and left completed requests showing "running" for a long time. Added `tests/test_library_scan.py`.
- Android MV playback now plays the URL the server resolved (so name-searched videos cached under another id work), stops polling when the server records `n/a`, shows "No music video found yet" with a retry, and no longer loops forever on a missing MV.
- MV downloads now cap video height at 720p and clean up yt-dlp partial files, so a 4K "official video" no longer aborts at the size limit and leaves only audio behind. Cover-art streams no longer count as a real video (verified end-to-end: a name search produced a 17.8 MB playable mp4).
- Download/MV reliability: yt-dlp requests now treat "all already known/downloaded" as a no-op success (rescan instead of false failure). Video caching verifies downloaded files are real videos (ffprobe/ftyp), logs invalid files, falls back to a YouTube name/artist "official music video" search when close, and records `n/a` MV metadata when no close match exists so bad IDs are not retried blindly (explicit prepare can retry later, and admins can attach a manual MV source via `POST /api/videos/<vid>/source`). Added offline `tests/test_video_cache.py`.

- Full-screen Lyrics pane is now reachable from the player bar (a dedicated control on wide docks, folded into More below 1200px) and from the now-playing sheet's "Full screen" link. Added `ui/e2e/lyrics-pane.spec.ts`: both entry points, the active-line highlight, transport controls, and screenshots at 800/1024/1280 with a viewport-bounds check. Added `maximize-2` to the generated icon registry for every client.

- Removed the Discord integration end to end: the bot, OAuth account linking, Rich Presence and channel platform, their routes and settings in the web, Qt, Android and iOS clients, `DISCORD_*` env vars, `discord.py`/`pypresence`, tests and setup docs. Schema v4 drops `discord_links`; the OriginChats bridge now starts from server boot so it does not depend on the removed bot.

- Ideas form: the form and its note now sit on a 720px measure, and the note describes the outcome in user terms instead of naming `userideas.md` or explaining that submissions are not executed.

- Phone shell: the desktop dock is replaced below 600px by a 64px mini player over a five-slot bottom tab bar (Home, Search, Artists, Playlists, More opens the drawer). The mini player shows artwork, title/artist, a 2px played rail, play/pause and next; tapping it expands the now-playing panel into a bottom sheet with its own grabber, transport and progress rail, a dimming scrim, Escape/close handling and a page scroll lock. The `PlayerBar` stays mounted at phone tier so Media Session and keyboard shortcuts keep working.

- Build: the font-CDN stripper now keeps the closing quote and optional `layer(...)` when matching `@import`, so Google Fonts URLs containing `;` (wght ranges) are removed whole. The old pattern truncated the URL at the first semicolon and left the built stylesheet invalid, which made every page render unstyled in CI.

- Full-screen Lyrics pane: new `/lyrics` route with flat sandUI surfaces (no gradients, blur or shadow), segmented Up next / Lyrics / Details tabs, the active lyric bolded inside a highlighted bar, and a bottom playback bar with real artwork, working transport and a click-to-seek scrubber. Closes on Escape, locks page scroll behind it, wraps correctly at 390px, and opens from the lyrics panel's expand control.

- Web UI overhaul (3/3): Home now opens on a collage of real covers with one tab per personalised shelf (the old chips played a shelf when clicked instead of switching to it) and a play-all on the section header; shelf and song rows show the album column; shelves and songs have skeletons. Artists strip profile links and leading handles at ingestion (`src/artists.py`, schema v3 re-index) and again on display, so "@name (https://…)" and "name" are one artist page; cards are uniform with a contained avatar, a two-line name and an A–Z filter whose empty letters are disabled. Devices no longer renders a stray "0" from `0 && <span>`, loopback/proxy addresses read as "Local network", and an empty or loading device list has its own state.

- Web UI overhaul (2/3): rebuilt the player bar as three columns on the 84px dock — now playing (48px art, one title/artist link, like), transport over a 4px seek rail with buffered and played fill plus a buffering pulse, and actions (lyrics, up next, devices, volume) around a 40px filled play disc. Secondary controls fold into More below 1200px, phones stack the dock at 112px, and landscape keeps a single 72px row. Lyrics, Up next and Devices now share one now-playing panel with a single tab group instead of two sheets with duplicate pills; on wide shells it is a real column beside the page and an overlay below 1100px. The old `LyricsPanel`/`queue-drawer` pair is gone. Verified with the build, `tsc`, the server-free shell/player checks at 13 viewport sizes (320×360 through 1536×800), the playful sheet suite and the ported structure/contrast suite.

- Web UI overhaul (1/3): rebuilt the shared foundation instead of patching pages. Global reset (`a` inherits ink, buttons inherit font/alignment), a single 12px radius scale, the sandUI colour names bridged to the live palette, an opacity disabled state and thin scrollbars; the shell is now a 56px/1fr/84px grid where only the routed page scrolls (the player was 132–176px tall); the search field has one border with the input borderless inside; sidebar links are 40px flex rows with hover and an active left indicator (they previously had no class, so they rendered as inline underlined text); track rows are full-width, left-aligned 56px rows. Build, type check and the ported structure/shell suites pass.

- Android mobile client: added Wrapped screen (opt-in monthly/yearly recaps with top tracks, artists and share link) and Following screen (followed artists/playlists, inbox of new items, follow/unfollow, artist/playlist/link targets), wired into the shell with Home and Downloads entry points. Android local build unavailable in this environment; CI remains the final gate.

- Web rebuild: finished the page-level sandUI rewrite. `Search`, `Artists`, `Artist`, `Set`, `Likes`, `Playlists`/`Playlist`, `Upload`, `Downloads`, `Ideas`, `Wrapped`, `Profile`/`Listeners`, `Admin`/`Terminal`, `Auth`/`Reset`, `NotFound` and `NotAllowed` now render native sandUI markup; the shell (`app.tsx`) no longer imports flufi components, and the inline forms use real `<label>`s with typed inputs. Every page keeps its data, player actions, admin confirmations and destructive-action guards. Verified with the build, the ported structure/accessible-name checks (all 17 routes), interaction sweeps, contrast, drawer/breakpoint and shell-guard suites. Shared components (`TrackList`, cards, covers, search rows) still use the sandUI fork, which remains the app's component kit.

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
