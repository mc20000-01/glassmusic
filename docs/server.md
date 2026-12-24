# Server internals

This document describes the server as it exists in `src/`. It is for a
contributor adding endpoints or an operator diagnosing an install. For the
install/HTTPS/client walkthrough see [selfhost.md](selfhost.md); for user-facing
feature notes see the root `README.md`.

The short version: one Flask application (`src/glassmusic.py`) serves the web
client and the JSON API, one SQLite file is the source of truth, and one
gunicorn worker owns the in-process download queue, YouTube enrichment queue and
listen-along rooms. The music files live under `MUSIC_DIR`; everything the
server owns (database, session key, logs, caches) lives under `DATA_DIR`.

## 1. Startup

### Running it

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp glassmusic.env.example glassmusic.env          # edit it
( cd ui && npm ci && npm run build )        # writes web/ui/

./scripts/run.sh                            # launcher, any cwd
# or, from the repository root:
PYTHONPATH=.:src .venv/bin/gunicorn -w 1 --threads 8 \
  -b 127.0.0.1:8000 --timeout 600 glassmusic:app
# quick dev check only:
.venv/bin/python src/glassmusic.py
```

`scripts/run.sh` sets `PYTHONPATH="$root:$root/src"` and binds
`${GLASSMUSIC_BIND:-127.0.0.1:8000}`. `deploy/glassmusic.service.example` uses the
same gunicorn command, one worker, eight threads, a 600 s timeout and an
`EnvironmentFile` for `glassmusic.env`.

Use **one worker**: the download queue, listen-along rooms, enrichment queue and
stall watchdog are Python objects inside the worker process, not shared state in
SQLite. The example reverse proxy in `docs/selfhost.md` terminates TLS and
forwards to `127.0.0.1:8000`.

**Configuration is environment-only.** `src/config.py` reads `os.environ` at
import time; it does not parse `glassmusic.env` itself. `glassmusic.env` is loaded by
systemd's `EnvironmentFile`, or you can export the variables in the shell before
a direct run. `config.py` creates `MUSIC_DIR`, `DATA_DIR` and `DATA_DIR/logs` if
they do not exist.

| Variable | Meaning |
| --- | --- |
| `MUSIC_DIR` | Library root, default `<repo>/music`. The scanner walks it; downloads and imports write into it. |
| `DATA_DIR` | Server state root, default `<repo>/data`: `glassmusic.db`, `secret.key`, `logs/`, `video-cache/`. |
| `PUBLIC_URL` | Canonical origin for links in mail, embeds, profiles, room invites, `/get` and bots. Web requests fall back to the request origin when blank. |
| `INVITE_CODE` | Server-wide fallback invite for registrations after the first account. Admin-issued invite codes from `/api/admin/invite-codes` take priority. |
| `AUTO_APPROVE` | `1` (default) starts submitted requests immediately; `0` makes non-admin requests `pending`. |
| `SCAN_ON_START` | Startup scan is on unless set to `0`, `false` or `no`. `0` intentionally keeps an emptied library empty. |
| `DEDUPE_AFTER_SCAN`, `YT_ENRICH` | Default `1`; fold duplicates after scans and queue YouTube metadata enrichment. |
| `DL_SCRIPT`, `DL_ARGS`, `STAGING_DIR` | Downloader script (`src/yt_playlist_to_mp3.py`), its extra argv (default `--turbo`) and in-progress directory (default `<MUSIC_DIR>/.staging`). |
| `COOKIE_SECURE` | Set `1` to add `Secure` to the session cookie; default `0`. |
| `CORS_ORIGIN` | Empty means no cross-origin browser grant. Set to one exact origin only when a separate browser frontend calls the API. Native clients do not need CORS. |
| `TRUST_PROXY` | Set `1` only behind a proxy that overwrites `X-Forwarded-*`; enables `ProxyFix` so auth throttles see the real client IP. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `SMTP_STARTTLS`, `RESET_TTL` | Password-reset and build emails. With `SMTP_HOST` empty, reset endpoints still answer normally but send nothing. |
| `ROTUR_APP`, `ROTUR_SECRET`, `ROTUR_REDIRECT_URI`, `ROTUR_*` | Optional Rotur sign-in (OAuth 2 + PKCE). Callback is `<PUBLIC_URL>/api/auth/rotur/callback`. Rotur status now runs on the device (`tools/glassmusic_presence.py`), not the server. |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_REDIRECT_URI`, `DISCORD_SCOPE`, `GLASSMUSIC_DISCORD_ASSET` | Optional Discord sign-in (OAuth 2 authorization code). Callback is `<PUBLIC_URL>/api/auth/discord/callback`. Only the linked id/username is stored; API tokens are discarded. The public client id is also returned by `GET /api/presence/config` for device-side Rich Presence. |
| `GLASSMUSIC_BOT_TOKEN`, `GLASSMUSIC_BOT_USER`, `ORIGINCHATS_*`, `GLASSMUSIC_BASE` | Optional shared bot credential and OriginChats bridge. See `docs/rotur-api.md` for the external setup. |
| `API_RATE_*`, `API_AUTH_*`, `API_BAN_*`, `AUTH_THROTTLE_*`, `DASHBOARD_INTERVAL`, `ROTUR_BASE_URL`, `ROTUR_SCOPE`, `SHELL_VERSION` | Less commonly changed tuning/defaults defined in `src/config.py`. |

Other paths worth knowing: `web/` is served at `/static` (resolved by
`WEB_DIR` in `src/glassmusic.py`); `web/ui/index.html` is the one web app shell,
built from `ui/` with its forked sandUI kit in `ui/src/sandui/`; `apps/`
holds published client binaries served by `/apps/...`;
`DATA_DIR/logs/<request-id>.log` holds downloader output.

### What happens on import

At the bottom of `src/glassmusic.py`, blueprints are imported and registered, then
`init_db(app)` and `boot()` run:

1. `init_db(app)` (`src/database.py`) registers `close_db` as a Flask teardown
   handler and calls `ensure_schema()`.
2. `boot()` calls `ensure_schema()` again, optionally `scan_library()`, resets
   `requests` rows stuck in `running` to `approved`, and puts approved request
   ids on the in-memory `dl_q`.
3. `boot()` starts daemon threads for the download worker, YouTube enrichment
   worker, request stall watchdog and GitHub build cache sync.
4. If `ORIGINCHATS_BASE`, `ORIGINCHATS_TOKEN` and `ORIGINCHATS_CHANNEL` are set,
   it starts the OriginChats bridge on its own thread.

`app.secret_key` is read from `DATA_DIR/secret.key`, created once with
`secrets.token_hex(32)` and `chmod 600`. Losing that file invalidates web
sessions. The session cookie is `glassmusic_session`, HttpOnly, `SameSite=Lax`,
with a 90-day lifetime.

If `web/ui/index.html` is missing, `/` and all SPA deep links return a 503 page
asking for `./scripts/build_ui.sh`. That script builds the root-base (`/`)
bundle, so fingerprinted Vite files are served from `/assets/<path>` (cached
immutable) and the same `web/ui/` directory is what Tauri bundles. The legacy
`/static/ui/...` URLs stay served by Flask for previews and cached shells. The
client itself is offline-capable once built; the sandUI fork is bundled locally,
not loaded from a CDN.

## 2. SQLite schema and migrations

The database is `DATA_DIR/glassmusic.db` (`DB_PATH` in `src/config.py`). Each Flask
request gets a connection in `flask.g` via `database._db()`; `close_db` closes
it at teardown. CLI tools (`src/dedupe_library.py`, `src/zip_import.py`,
`src/lyrics.py`, `tools/*`) open `sqlite3` connections directly against the same
`DB_PATH`.

Connections set `busy_timeout=30000`, try `journal_mode=wal`, and enable
`foreign_keys=on`. Writes are committed in batches in the scanner so a large
walk does not hold the write lock for minutes.

`database.SCHEMA` is a `create table if not exists ...` script. There is no
separate migration tool: `ensure_schema()` runs the script, then `_ensure_cols()`
adds any columns in `NEW_COLS`, `NEW_USER_COLS`, `NEW_ROTUR_COLS`,
`NEW_PENDING_COLS` and `NEW_PLAYLIST_COLS` that are missing, plus
`playback.device`, `playback_commands.origin/target` and
`track_artists.artist_key`. A `users_protected_no_delete` trigger aborts deletes
of accounts whose `notes` contain `DO_NOT_DELETE`. `PRAGMA user_version` gates
one-off artist backfill/reindex jobs (v1 and v2), and the email index is created
after the column exists.

Table groups (see `src/database.py` for the exact DDL):

- **Library:** `tracks` (unique `path`, tags, YouTube stats, `lyrics`,
  `lyrics_source`, `yt_tags`, `artists`, `themes`), `track_artists` (normalized
  `artist_key` for collaborations), `track_sources` (every source URL/yt_id that
  produced a track), `plays`, `listening_events`, `likes`.
- **User content:** `users`, `playlists` (`system_kind` marks automatic Faves
  and Likes lists), `playlist_tracks`, `settings` (per-user JSON blob).
- **Imports:** `requests` (URL, status, log, timestamps).
- **Playback:** `playback` (one row per user: track, position, duration,
  playing, up to 200 queue ids, device), `playback_commands` (queued remote
  actions with `origin`/`target`), `devices`, `device_codes`, `device_tokens`.
- **Identity/integrations:** `password_resets`, `invite_codes`, `auth_failures`,
  `rotur_sessions`, `rotur_pending`, `discord_links`, `discord_pending`, `login_tickets`, `channel_links`,
  `music_channels`.
- **Rewind:** `rewind_snapshots` stores one frozen JSON recap per user, kind
  (`month`/`year`) and period key, with its local-time window and an optional
  `share_token`/`published` pair. A unique `(user_id, kind, period_key)` index
  makes catch-up generation idempotent; older rows are pruned to the current
  plus two previous snapshots per kind.
- **Listen-along rooms** are *not* in SQLite: they live in the `rooms` dict in
  `src/routes/system_routes.py`. Only the stable per-user `users.room_code` is
  persisted.

`database.track_dict()` is the shared track JSON shape. It includes `id`,
`title`, `artist`, `album`, `folder`, numbers/tags, `liked`, `explicit`,
YouTube stats, `added`, `has_lyrics`, `lyrics_source` and parsed `yt_tags`,
`themes` and `artists` lists. It is used by `/api/tracks`, search, playlists,
radio, playback state, rooms and recommendations, so adding a field there is the
usual way to expose it everywhere.

## 3. `tracks.path`, `folder`, and why `folder` is not `album`

`tracks.path` is the **library-relative** path, unique per row. The scanner
stores `os.path.relpath(full, MUSIC_DIR)`, using forward or back slashes
depending on the host. It is the canonical link between a DB row and the audio
file: `library_routes._track_path()` joins it to `MUSIC_DIR`, resolves symlinks
with `realpath`, and only returns a path still under `MUSIC_DIR` that exists.
Streaming, covers, lyrics sidecars and admin track deletion all go through it.

`folder` is derived from that path, never from the album tag:

```python
# src/database.py
def track_folder(path):
    rel = str(path or "").replace("\\", "/").strip("/")
    return os.path.dirname(rel)
```

So `Playlists/Chill/01 - Song.mp3` yields `"Playlists/Chill"`,
`Zip Imports\Artist\song.mp3` yields `"Zip Imports/Artist"`, and a file at the
library root yields `""`. The slash normalization makes Windows-scanned and
Unix-scanned libraries group identically. `track_dict()` calls this helper for
every API track row.

`album` is *tag-derived*. `library_scan.read_tags()` reads the `album` tag,
prefers an `album` from a `.yt.json` sidecar when present, and only falls back to
the song title. The downloader deliberately does **not** force the playlist name
into the album tag (`make_ydl_opts()` in `src/yt_playlist_to_mp3.py`); a playlist
folder such as `Playlists/Chill` describes the source, not a record. ZIP imports
use `Zip Imports/<artist>` or an existing artist folder, and direct imports use
`Direct Imports`. Clients use `folder` to group saved downloads by source while
keeping `album` for music metadata. See `tests/test_puller_meta.py` for the
root-path and Windows-path cases.

## 4. Library scan and import flows

### Scanner (`src/library_scan.py`)

`scan_library(conn)` walks `MUSIC_DIR`, skipping dot-directories (so `.staging`
and `.dupes` are ignored) and files whose extension is not in
`config.AUDIO_EXTS`. For each file it:

- reads tags with `mutagen` and falls back to the filename for title/artist;
- reads sidecars `<stem>.lrc` (synced/plain lyrics) and `<stem>.yt.json`
  (YouTube metadata written by the downloader/importer);
- parses credits/themes with `src/song_meta.py`, stores JSON in `tracks.artists`
  and `tracks.themes`, and indexes each credited artist in `track_artists` via
  `src/artists.py`;
- upserts the `tracks` row keyed by relative `path`, folding `.lrc`/`.yt.json`
  mtimes into the stored mtime so a late sidecar write is picked up next scan;
- deletes rows whose files no longer exist.

Unchanged rows are skipped only when mtime, themes, yt_id and artist are all
present, which covers the race where an MP3 lands before its `.yt.json`. After
the walk, `DEDUPE_AFTER_SCAN` runs `src/dedupe_library.py` (moves the extra file
to `<MUSIC_DIR>/.dupes` and preserves every source URL in `track_sources`), and
`YT_ENRICH` queues tracks that have a `yt_id` but no `yt_checked`.

Scans are triggered at boot (unless `SCAN_ON_START=0`), by
`POST /api/admin/scan`, after every download request, by the ZIP importer, and
periodically inside the legacy downloader subprocess.

### YouTube enrichment worker

`yt_worker()` consumes `library_scan.yt_q`. For each queued track it calls
`yt_dlp` with `skip_download`, updates likes/views/channel/date,
`explicit_auto`, themes/genre and fixes a missing "Unknown" artist. HTTP
429/403/"not a bot" responses activate a shared exponential backoff (up to
30 minutes) so all workers pause together. `GET /api/admin/enrich` reports
progress; `POST /api/admin/enrich` with `{"force": true}` clears `yt_checked`
so the next scan can re-queue rows.

### YouTube playlist downloads

`POST /api/requests` accepts an HTTPS YouTube URL (or a direct HTTPS audio/ZIP
link, below), rejects an exact active duplicate or a video already in the
library, and inserts a `requests` row with status `approved` (`AUTO_APPROVE=1`
or admin) or `pending`. `src/database.py:find_repeat_request()` also matches by
extracted video id, so `youtu.be/...` and `watch?v=...` count as the same
request.

The worker in `src/routes/system_routes.py` takes approved ids from `dl_q`,
marks them `running`, and for a YouTube URL runs:

```
sys.executable DL_SCRIPT <url> -o MUSIC_DIR --staging STAGING_DIR <DL_ARGS>
```

`DL_SCRIPT` defaults to `src/yt_playlist_to_mp3.py`. That downloader lists the
playlist (caching in `.playlist_cache.json`), skips ids in `.archive.txt` and in
the DB, downloads in parallel with yt-dlp (optionally aria2c), writes embedded
tags, `<stem>.yt.json`, `<stem>.lrc` from LRCLIB, and a `NN - Title.ext` file in
a folder named after the playlist. Files are staged under `STAGING_DIR` and
moved into `MUSIC_DIR` at the end. Output goes to `DATA_DIR/logs/<rid>.log`;
the worker syncs the tail into `requests.log` every ~2 s and scans the library
every ~30 s. On completion it scans again, and for successful YouTube imports
starts a video-cache download in a separate thread. Final status is `done`,
`failed` or `cancelled`.

Admins can inspect all requests with `GET /api/admin/requests`, tail
`GET /api/admin/requests/<rid>/log`, and use the cancel/retry/delete endpoints.
`stall_watchdog()` requeues `approved` rows older than 120 s that are neither
running nor already queued; boot resets orphaned `running` rows the same way.

The downloader is also usable directly from the shell:

```bash
.venv/bin/python src/yt_playlist_to_mp3.py "https://youtube.com/playlist?list=..." \
  -o "$MUSIC_DIR" --staging "$MUSIC_DIR/.staging" --turbo
```

### ZIP imports

`tools/import_zip.py` is a thin wrapper around `src/zip_import.py`:

```bash
python tools/import_zip.py tracks.zip --dry-run
python tools/import_zip.py tracks.zip --no-search   # only embedded ids
python tools/import_zip.py tracks.zip --force       # re-import cached zip
```

`extract_members()` extracts only supported audio extensions into a temporary
`MUSIC_DIR/.staging/zipimport-*` directory (no path traversal: member names are
reduced to a safe basename). It reads tags, finds a YouTube id from an embedded
purl or via `ytsearch3:` when enabled, writes a `.yt.json` sidecar through
`yt_playlist_to_mp3.write_yt_sidecar()`, copies any zipped `.lrc`/`.yt.json`
siblings, and moves the audio into `folder_for()`: an existing artist folder, or
`Zip Imports/<artist>` (or `Zip Imports/<title>` when no artist is known).
`import_zip()` then calls `scan_library()`. A SHA-256 of each zip is recorded in
`DATA_DIR/.zip_import_done.json` to avoid re-importing the same archive.

The same importer is used by `POST /api/requests` when the URL ends in `.zip`:
the worker streams the file into `STAGING_DIR` with a 2 GB cap and calls
`import_zip()`.

### Direct single-file imports

A direct HTTPS link to `.mp3`/`.m4a`/`.aac`/`.opus`/`.flac`/`.wav`/`.webm`/
`.ogg` is validated by `request_url_problem()` in `system_routes.py`; `file:`,
plaintext HTTP, embedded credentials and unknown extensions are rejected. The
worker streams it to `STAGING_DIR`, then moves it to
`MUSIC_DIR/Direct Imports/<request-id>-<name>`. No YouTube search is done for
this path. The final `scan_library()` creates the track row. Files copied
manually into `MUSIC_DIR` are picked up by the next scan.

## 5. Authentication and security

`src/auth.py:_auth_uid()` resolves credentials in this order:

1. `session["uid"]` — the **web** credential, set by `POST /api/register`,
   `POST /api/login` and the Rotur OAuth callback.
2. `Authorization: Bearer mcd_...` or `X-GLASSMUSIC-BOT: <GLASSMUSIC_BOT_TOKEN>`.
   A `mcd_` token is a **device token**: only its SHA-256 hash and a short
   prefix are stored in `device_tokens`; raw values are never stored or listed.

Decorators: `@login_required` returns 401 when no identity resolves;
`@admin_required` additionally reads `users.is_admin` on every request and
returns 403. Keep admin checks on the server — UI checks are not sufficient.
The OriginChats channel endpoints use
`_require_bot_or_admin()` or a bot-only check in
`src/routes/channel_routes.py`.

Device pairing for native apps:

- `POST /api/devices/code` (signed in, e.g. from the web UI) creates an
  8-character, single-use code valid for five minutes (`device_codes`).
- `POST /api/devices/claim` (no session needed) trades that code for an
  `mcd_` bearer token, registers/updates a `devices` row and returns the user
  summary. A conditional update makes double claims lose cleanly.
- `POST /api/auth/app/login` does password verification and pairing in one call;
  `POST /api/auth/app/token` turns an existing browser/Rotur session into the
  same token, which is how the native clients land on bearer auth.
- `GET /api/devices/tokens` lists tokens by prefix only;
  `POST /api/devices/tokens/<id>/revoke` signs a device out.
  `POST /api/auth/app/logout` revokes the token used for that request.

`devices.device_hash` is the client-chosen playback identity sent on heartbeats
and playback pushes. `POST /api/devices/heartbeat` updates the current track,
position and paused state; `POST /api/devices/<id>/activate` selects the one
device allowed to make sound. `GET /api/devices/sync` returns that active
device's state.

Account creation: the first user is automatically admin. Later signups need an
admin-issued invite code or the server-wide `INVITE_CODE`. Passwords are hashed
with Werkzeug. `POST /api/auth/reset/request` mails a single-use hashed reset
token (if SMTP is configured) and deliberately answers the same way for unknown
addresses.

Request hardening in `src/glassmusic.py` and `src/auth_throttle.py`:

- `_csrf_guard()` rejects non-GET cookie-authenticated writes with a foreign
  `Origin` or `Sec-Fetch-Site: cross-site`. Bearer/bot requests and requests
  without the session cookie are exempt.
- `_api_gate()` applies an in-process sliding-window `RateGuard` to `/api/*`,
  with stricter buckets for login/register/pairing/download endpoints, and
  exposes `X-RateLimit-*` and `Retry-After` headers.
- `@throttled(...)` records failures in the `auth_failures` table per account
  (or code) and per IP, so restarts do not reset the window. `TRUST_PROXY=1`
  is required for the IP half to work behind the example proxy.
- CORS headers are emitted only when `CORS_ORIGIN` is set; the public embed and
  profile endpoints set `Access-Control-Allow-Origin: *` explicitly.

Never log tokens, passwords or request credentials.

## 6. API route groups

All blueprints are created in `src/routes/` with a module-level
`bp = Blueprint(..., __name__)`, imported by `src/routes/__init__.py`, and
registered in `src/glassmusic.py`. A few app-level routes live directly in
`src/glassmusic.py`.

| File / blueprint | Endpoints | Purpose |
| --- | --- | --- |
| `src/glassmusic.py` (app) | `GET /api`, `/api/docs`, `/api/version`; `GET|PUT /api/settings`; `GET /install.sh`, `/install-linux.sh`, `/install-macos.sh`, `/install.ps1` | API index, build fingerprint, per-user settings, install/update scripts. |
| `src/glassmusic.py` (app) | `GET /`, `/auth`, `/upload`, `/artists`, `/artist/<path>`, `/set/<path>`, `/playlists`, `/playlist/<path>`, `/search`, `/likes`, `/offline`, `/ideas`, `/listeners`, `/not-allowed`, `/settings`, `/devices`, `/admin`, `/rewind`, `/videos`, `/reset`, `/forgot`; `/assets/<path>`, `/static/*`, `/manifest.webmanifest`, `/sw.js`, icons | Web client shell (sandUI-forked components), PWA assets, fingerprinted root-base JS/CSS/fonts and legacy static files. Every SPA deep link returns the same `web/ui/index.html`. |
| `src/glassmusic.py` (app) | `GET /apps/<path>`, `/downloads`, `/get` | Published client binaries; `/get` redirects to the newest Android build, with GitHub Release fallback via `src/github_builds.py`. |
| `src/routes/auth_routes.py` (`auth_api`) | `POST /api/register`, `/api/login`, `/api/logout`, `/api/auth/app/login`, `/api/auth/app/token`, `/api/auth/app/logout`; `GET /api/me`; `POST /api/password`, `/api/auth/email`, `/api/auth/reset/{request,check,confirm}` | Password/bootstrap and device-token sign-in, account basics, email resets. |
| same | `GET /api/auth/rotur/{authorize,callback,status,key}`; `POST /api/auth/rotur/{claim,link,unlink,link-ticket}`; `POST /api/auth/rotur/{activity,live}` (410, device-side now); `POST /api/bot/rotur-ticket`; `GET /api/auth/discord/{authorize,callback,status}`; `POST /api/auth/discord/{claim,link-ticket,unlink}` | Rotur and Discord sign-in/linking, bot login handoff. Status/Rich Presence publishing is device-side only. |
| same | `GET /api/builds`; `POST /api/apk-email`, `/api/auth/apk-email`, `/api/builds/email` | Build registry and public build-email form. |
| same | `GET|POST /api/auth/status/lyrics` | Persisted per-status lyric excerpt toggle for Rotur activity. |
| `src/routes/library_routes.py` (`library_api`) | `GET /api/tracks`, `GET /api/tracks/<id>`, `/api/search`, `/api/albums`, `/api/album`, `/api/artists`, `/api/artist`; `GET /api/tracks/<id>/{stream,sources,lyrics,cover}` | Paginated library, one-track info, album/artist views, audio stream, source links, lyrics, cover art. |
| same | `PATCH /api/tracks/<id>` (admin), `DELETE /api/tracks/<id>` (admin) | Explicit-flag override and YouTube video id (`yt_id` accepts an 11-character id or a URL; blank clears; stale YT metadata is reset and an existing `.yt.json` sidecar is kept in sync); permanent delete of row/file and references. |
| `src/routes/personal_routes.py` (`personal_api`) | `POST /api/plays`, `/api/metrics`; `POST /api/like/<id>`, `GET /api/likes`; `GET|POST /api/playlists`, `GET|PATCH|DELETE /api/playlists/<id>`, `POST|DELETE /api/playlists/<id>/tracks[/<track>]` | Personal listening history, Faves/Likes, user playlists. |
| same | `GET /api/home`, `GET /api/mix/<id>`, `GET /api/radio/<id>`, `POST /api/download/collection` | Recommendations, deterministic mix ordering, radio (same scorer), queueing server imports for a collection. |
| `src/routes/system_routes.py` (`system_api`) | `GET /health`, `GET /api/ping`; `GET /u/<username>`, `/u/<username>/cover.png`, `/u/<username>/<song>.png`, `/api/public/now/<username>`, `/api/public/listening`, `/embed`, `/embeds` | Liveness, public profile/cover/now-playing payloads and embed gallery. |
| same | `POST /api/rooms`, `POST /api/rooms/<code>/state`, `GET|DELETE /api/rooms/<code>`, `GET /api/admin/rooms`, `DELETE /api/admin/rooms/<code>` | In-memory listen-along rooms. |
| same | `POST|GET /api/requests`, `POST /api/requests/<id>/<action>` (admin) | Submit, list and approve/reject download requests. |
| same | `GET /api/devices`, `POST /api/devices/heartbeat`, `POST /api/devices/<id>/activate`, `PATCH|DELETE /api/devices/<id>`, `POST /api/devices/{cleanup,clear}`, `GET /api/devices/sync`, `POST|GET device pairing/tokens`, `GET /api/admin/devices` | Cross-device presence and token management. |
| same | `GET|POST|DELETE /api/devices/presence`, `GET /api/presence/now`, `GET /api/presence/config` | Device-side Rotur/Discord presence reports (per account, 180 s TTL), the now-playing snapshot for the companion agent and the public Discord client id/ports for browser Rich Presence (`src/device_presence.py`, `src/discord_link.py`, `tools/glassmusic_presence.py`; see `docs/device-presence.md`). |
| same | `POST|GET /api/playback`, `POST /api/playback/command`, `GET /api/queue` | Playback snapshot, remote-control commands, queue snapshot. |
| same | `GET|POST /api/admin/invite-codes`, `DELETE /api/admin/invite-codes/<id>`, `GET /api/admin/stats`, `/api/admin/metrics`, `/api/admin/history/<uid>`, `/api/admin/algo`, `/api/admin/users`; `POST /api/admin/users/<uid>/admin`, `DELETE /api/admin/users/<uid>`; request logs/cancel/retry/delete; `/api/admin/scan`, `GET|POST /api/admin/enrich`, `GET|POST /api/admin/lyrics` | Admin overview, moderation, library maintenance. |
| `src/routes/channel_routes.py` (`channel_api`) | `GET|POST /api/channels`, `DELETE /api/channels/<id>`, `GET /api/channels/<id>/state`, `POST /api/channels/<id>/dashboard`, `POST /api/bot/enqueue`, `GET /api/bot/context` | Chat-channel bindings and bot-driven enqueue/control (bot token or admin). |
| `src/routes/video_routes.py` (`video_api`) | `GET /api/videos`, `GET /api/videos/<vid>`, `POST /api/videos/<vid>/prepare`, `GET /video-cache/<vid>.mp4` | Cached music-video list, status/preparation and authenticated stream. |
| `src/routes/ideas_routes.py` (`ideas_api`) | `GET|POST /api/ideas` | Submit one-line ideas to the gitignored `userideas.md`; admins can read entries. |
| `src/routes/terminal_routes.py` (`terminal`) | `GET /api/admin/terminal/status`, `POST /api/admin/terminal/run`, `POST /api/admin/terminal/shell` | Admin command palette; raw shell is opt-in via `GLASSMUSIC_ADMIN_SHELL=1`, audited to `data/admin-terminal.log`. |
| `src/routes/follow_routes.py` (`follows_api`) | `GET|POST /api/follows`, `DELETE /api/follows/<id>`, `GET /api/follows/updates`, `POST /api/follows/updates/read`, `POST /api/follows/updates/<id>/request` | Followed artists, local playlists, YouTube playlists and YouTube channels; the inbox of new items found by the 4-hour checker (`src/follows.py`), and a download request for one new item. |
| `src/routes/rewind_routes.py` (`rewind_api`) | `GET|PUT /api/rewind`, `POST /api/rewind/timezone`; `GET /api/rewind/<id>`, `POST|DELETE /api/rewind/<id>/share`, `GET /api/rewind/<id>/slideshow`, `GET /api/rewind/<id>/export/{json,png,gif,mp4}` | Opt-in monthly/yearly recaps, client-reported IANA timezone, private share links and exports. |
| same | `GET /rewind/<token>`, `/rewind/<token>/slideshow`, `/rewind/<token>/export/{json,png,gif,mp4}`, `GET /api/public/rewind/<token>` | Unauthenticated, token-gated recap pages and downloads (`noindex`, `no-store`); revoking the token revokes every route. |

`GET /api/docs` (`api_docs()` in `src/glassmusic.py`) is a hand-maintained index of
these endpoints. Update it when adding or removing an API route.

### Loopback build feed

`python src/build_feed.py` (or `PYTHONPATH=.:src python -m build_feed`) starts a
WebSocket on `ws://127.0.0.1:8765` (`GLASSMUSIC_BUILD_FEED_PORT`) that hands out
the builds this server made itself. It exists for clients that want to be told
when a build changes instead of polling `/api/builds`:

```jsonc
// client -> server
{"op": "list"}                          // registry entries
{"op": "file", "kind": "android"}      // stream one artifact
{"op": "ping"}
// server -> client
{"type": "builds", "generated": 1700000000, "builds": [...]}
{"type": "file", "kind": "android", "file": "glassmusic-4.3.4.apk",
 "bytes": 13245678, "sha256": "…"}       // then binary frames
{"type": "pong"} / {"type": "error", "error": "…"}
```

A connected client gets a fresh `builds` message when the files change (checked
every five seconds by stat, not by hashing). It is deliberately local-only: it
refuses any bind other than `127.0.0.1`/`::1`/`localhost`, and only advertises
artifacts in `apps/` on this machine — `builds.describe(remote=False)` skips the
GitHub Release fallback, so the feed never offers bytes it did not build. It is
not started by `boot()`; run it beside the server when you want it.

The Android client uses it automatically: when the configured server is
loopback (`127.0.0.1`, `localhost`, `::1`, or `10.0.2.2` from an emulator) the
updater asks the feed first and streams the APK over the same socket, checking
the header's sha256 itself; a remote server has no feed and keeps using
`/api/builds` over HTTPS/HTTP.

## 7. Playback, covers, lyrics, video cache

**Streaming.** The browser/native client owns the audio element. It calls
`GET /api/tracks/<id>/stream`, which uses `send_file(..., conditional=True)` for
range requests/seeking. `POST /api/playback` stores the current track,
position, duration, playing flag, queue and device; a push from a non-active
device is ignored. `GET /api/playback` returns the saved state plus pending
commands and marks delivered commands consumed. `POST /api/playback/command`
accepts `play`, `pause`, `toggle`, `skip`, `next`, `prev`, `enqueue`, `remove`,
`seek`, `play_track`; a normal user can only command their own account, bots may
target a linked user. `GET /api/queue` resolves the published queue ids to
track rows. `playback` is one row per user; `playback_commands` carries
`origin`/`target` so a command is not echoed back to the device that sent it.

**Rooms.** `POST /api/rooms` creates a room with the account's persistent
`users.room_code`; `GET /api/rooms/<code>` returns track/position/host-away
state, `POST .../state` pushes an update (host only), and `DELETE` closes it.
Rooms expire naturally after six hours of no updates and are considered "away"
after 45 s. They are process-local, hence the one-worker rule.

**Covers.** `library_routes.read_cover()` reads embedded art from MP3 ID3
`APIC`, M4A/AAC `covr` and FLAC pictures. `GET /api/tracks/<id>/cover` is
login-required, uses an ETag based on file mtime/size and caches the last 128
parsed sleeves. The public profile endpoints
`/u/<username>/cover.png` and `/u/<username>/<song>.png?track=<id>` in
`system_routes.py` serve the current track's cover (or a named song's cover) for
embeds and status cards, falling back to `icon-512.png`, with permissive CORS
and no-store headers.

**Lyrics.** The scanner imports `<stem>.lrc` or embedded `USLT`/`LYRICS`/`©lyr`
tags into `tracks.lyrics` and `lyrics_source` (`lrc`/`tag`). The downloader can
also write a `.lrc` from LRCLIB. `GET /api/tracks/<id>/lyrics` performs a lazy
LRCLIB lookup on first request and saves the result; `src/lyrics.py` also
provides the admin-triggered backfill (`POST /api/admin/lyrics`, status at
`GET /api/admin/lyrics`, ~0.4 s between requests).

**Video cache.** `src/video_cache.py` keeps recently requested music videos in
`DATA_DIR/video-cache/` with an `index.json`. `POST /api/videos/<vid>/prepare`
(or `GET /api/videos/<vid>?prepare=1`) starts a daemon thread that runs yt-dlp
into `<vid>.part.mp4`, then atomically renames to `<vid>.mp4`. Each copy has a
four-hour idle TTL (watching extends it), a 400 MB per-file cap, and is swept on
status/list calls. Successful YouTube request imports call
`video_cache.prepare_from_url()` automatically. `GET /video-cache/<vid>.mp4`
streams a cached file with range support and refreshes its TTL; clients can play
the picture locally instead of embedding YouTube.

**Requests queue.** `POST /api/requests` and `GET /api/requests` cover
submission and the caller's history (admins see all rows). Status flows
`pending -> approved -> running -> done|failed|cancelled` (or `rejected` from
admin action). The queue itself is `dl_q` in `system_routes.py`; SQLite holds
the durable state and the log tail. `POST /api/download/collection` reuses this
queue by looking up `track_sources.url` for liked/faved/playlist tracks — it is
a *server import* request, not a client offline download.

## 8. Background workers and settings

Started by `boot()` as daemon threads:

- **Download worker** — consumes `dl_q`; one process, one queue.
- **YouTube enrichment worker** — consumes `library_scan.yt_q` with shared
  rate-limit backoff.
- **Request stall watchdog** — every 60 s, requeues approved rows left behind
  by a crash or restart.
- **GitHub build sync** — `src/github_builds.start_sync()` refreshes the
  `apps/` cache from the public GitHub Release every ten minutes, so `/get`,
  `/api/builds` and `/apps/...` work on a fresh server. The same pass mirrors
  the rolling `preview` prerelease (CI's `/prev/web/` build, signed Android
  preview APK and `preview.json`) into the ignored `web/prev/.artifacts/`
  folder served by `/prev/`; `scripts/pull_builds.sh` forces an immediate
  sync.
- **Follows watcher** — `src/follows.start_watch()` wakes every 15 minutes and
  runs `check_due()` for follows whose 4-hour clock (`GLASSMUSIC_FOLLOW_CHECK_SECONDS`,
  default 14400) has elapsed. A follow stores the item keys it saw last time in
  `follows.state`; only genuinely new entries become `follow_updates` rows, and
  the first successful check only records the baseline. Artist and local
  playlist checks read SQLite; a YouTube playlist or channel (`/@handle`,
  `/channel/…`, `/c/…`, `/user/…`) is listed with yt-dlp in flat mode. Nothing
  is downloaded automatically: `POST /api/follows/updates/<id>/request` turns
  one inbox item into a normal download request (same validation, duplicate
  check and auto-approve rules as `/api/requests`) and marks it read. A failed
  remote read is stored in `follows.last_error` without losing the previous
  state.
- **Rewind watcher** — `src/rewind.start_watch()` wakes every 15 minutes and
  calls `ensure_due()` for opted-in accounts. The same catch-up runs lazily on
  `/api/rewind`, so a long-running process is not required for correctness.
  Monthly snapshots cover complete months in the listener's timezone; the
  yearly snapshot waits for Dec 1 01:00 local time.

Other asynchronous work:

- `src/video_cache.py` spawns a short-lived download thread per prepared video.
- `src/lyrics.py` starts a backfill thread only when an admin calls
  `POST /api/admin/lyrics`.
- `src/yt_playlist_to_mp3.py` uses its own thread pool while a download request
  is running, including a maintenance/repair pass when asked.
- `src/originchats.py` starts a bridge thread from `boot()` when its three
  `ORIGINCHATS_*` values are set.
- Similar tracks are ordered by `src/mix.py`, a deterministic scorer using
  artist, album, genre, tags/themes and playlist co-occurrence. No ranking model
  or network call is involved. `/api/mix/<id>` and `/api/radio/<id>` expose it;
  `GET /api/admin/algo` reports its weights. `tools/tag_songs.py` can generate
  local tag suggestions that the scorer reads from `yt_tags`/`themes`.

Per-user settings live in `settings.data` as JSON. `GET|PUT /api/settings` in
`src/glassmusic.py` whitelists keys against `DEFAULT_SETTINGS` (theme, accent,
density, covers, autoplay, volume, prefetch, offline audio, the Rotur activity
toggle, `rewind_enabled`, `timezone`, and so on), clamps
`iconStroke`, validates `timezone` with `zoneinfo.ZoneInfo` (falling back to
UTC) and adds a computed `room_url` to the GET response. Only keys present in
the PUT body are stored. Rewind writes merge instead of replacing the blob so
the web client can report a timezone without clobbering unrelated settings.
Clients that predate the Rewind rename send `wrapped_enabled`; `GET`/`PUT
/api/settings` read that key once and store it as `rewind_enabled`, and schema
init moves old `wrapped_snapshots` rows into `rewind_snapshots` so existing
recaps and share tokens survive the rename.
Server-wide behaviour is controlled by the environment variables in section 1,
not by these per-user settings.

## 9. Adding a new endpoint

1. Put it in the existing blueprint that owns the domain (`auth_routes.py`,
   `library_routes.py`, `personal_routes.py`, `system_routes.py`,
   `channel_routes.py`, `video_routes.py`). For a genuinely new group, create
   `src/routes/<name>_routes.py` with `bp = Blueprint("<name>_api", __name__)`.
2. Decorate with `@bp.get/post/put/patch/delete(...)` and apply
   `@login_required` or `@admin_required` from `src/auth.py` when the route is
   not deliberately public. Bot-only routes use `is_bot_request()` or the
   helpers in `channel_routes.py`.
3. For a new blueprint, add the import and name to `src/routes/__init__.py`,
   then import it and call `app.register_blueprint(...)` in `src/glassmusic.py`
   next to the existing registrations, before `init_db(app)` and `boot()`.
4. Add the route to `api_docs()` in `src/glassmusic.py` so `/api/docs` stays
   accurate. App-level pages/PWA/fallback routes belong directly in
   `src/glassmusic.py`, not in a blueprint.
5. Reuse `database._db()`, `track_dict()` and the auth decorators rather than
   opening a second connection model. Keep admin checks on the server, never
   log credentials, and add offline/deterministic tests under `tests/`.

## 10. File index

| Path | Role |
| --- | --- |
| `src/glassmusic.py` | Flask app, middleware, app-level routes, settings, boot, blueprint registration. |
| `src/config.py` | All environment defaults and directory creation. |
| `src/database.py` | Schema, migrations, connections, `track_dict`, `folder`, playback/device helpers. |
| `src/library_scan.py` | Library walk, tag/sidecar parsing, scan trigger, YouTube enrichment worker. |
| `src/yt_playlist_to_mp3.py` | Playlist downloader CLI; sidecars, staging, dedupe, retry/rate-limit logic. |
| `src/zip_import.py`, `tools/import_zip.py` | ZIP importer and its CLI wrapper. |
| `src/dedupe_library.py` | Duplicate folding, `.dupes` quarantine, source/URL preservation. |
| `src/auth.py`, `src/auth_throttle.py` | Session/device/bot identity, pairing, admin guard, failure throttles. |
| `src/routes/*.py` | Blueprint implementations; see section 6. |
| `src/video_cache.py`, `src/lyrics.py`, `src/mix.py` | Cached videos, lyrics lookup/backfill, deterministic mix scoring. |
| `src/rewind.py` | Rewind period math, aggregation, retention, server-rendered pages and PNG/GIF/MP4 exports. |
| `src/github_builds.py`, `src/builds.py` | Release cache and published-client registry. |
| `src/originchats.py`, `src/music_channels.py` | Chat control bridge and channel bindings. |
