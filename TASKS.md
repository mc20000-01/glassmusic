# Tasks

Living task list. Keep this split into the smallest useful steps and tick items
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
- [x] 6.3 Raw shell behind `MCMUSIC_ADMIN_SHELL=1`, 5s timeout, argv-only, cwd restricted.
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

## 9. Repo rules, docs and release — in progress

- [x] 9.1 `AGENTS.md` with rules: split tasks small, update changelog, test builds on GitHub CI only.
- [x] 9.2 `docs/server.md` explaining server startup, DB, routes, auth, scanner and imports.
- [x] 9.3 `CHANGELOG.md` updated for every landed change.
- [x] 9.4 Run all available local tests (unit/type checks), and verify build workflow in CI config.
- [x] 9.5 Commit all changes with a descriptive message and push to `origin`; CI verifies the pushed SHA.
- [x] 9.6 Fix SPA `/downloads` collision with the public client-build page; move grouped offline Downloads to `/offline`.
- [x] 9.7 Install dev preview dependencies in `.venv`, exercise `tools/screenshot_ascii.py` against the fixture server, and remove its Pillow deprecation warning.
- [x] 9.8 Fix the iOS CI compile error: use `contentModificationDateKey` with an explicit `Set<URLResourceKey>` in `OfflineLibrary.swift`.
- [x] 9.9 Update the stale iOS HTTPS-normalization test, responsive e2e route and server docs after the `/offline` move.
- [ ] 9.10 Re-run GitHub Actions CI/Release builds on the fixed SHA and publish the 4.3.3 release.
