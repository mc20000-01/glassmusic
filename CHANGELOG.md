# Changelog

Every landed change gets a line here. Newest first.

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
