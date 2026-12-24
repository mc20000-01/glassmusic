# glassmusic

A self-hosted music room. Your library, your playlists, your rules — streamed
from a server you own, with one speaker at a time and every other signed-in
device acting as a remote.

No feed. No algorithm. Only the records you put here.

New here? Follow [docs/selfhost.md](docs/selfhost.md) for a complete
self-hosting guide: install, environment, systemd, HTTPS reverse proxy, client
setup, backups and troubleshooting.

## What is in here

| Path | What it is |
| --- | --- |
| `src/` | Flask server: library, playlists, lyrics, requests, devices, playback |
| `ui/` | The web client (Preact + Vite); its `src/sandui/` fork supplies sandUI components and styles, built into `web/ui/` |
| `ui/vendor/sandui/` | Upstream sandUI source, kept as a reference for the fork |
| `web/` | Static assets served next to the client: icons, manifest, service worker, embeds |
| `app/tauri/` | Tauri 2 client — the default Android, iOS, Linux, macOS and Windows download (shared flufi-ui/sandUI web UI) |
| `gui/android/` | Native Jetpack Compose Android client (fallback), built and signed from `keystore/` |
| `app/ios/` | Native SwiftUI iOS client (fallback) |
| `app/linux/` | Qt 6 desktop client (fallback), shared with the macOS and Windows launch scripts |
| `app/3ds/` | Nintendo 3DS homebrew scaffold (pairing and library browsing) |
| `music_activity/` | Presence sinks shared by the server and the device-side companion (Rotur/originChats, Discord IPC) |
| `tools/glassmusic_presence.py` | Device-side Rotur status + Discord Rich Presence companion |
| `src/mix.py` | Deterministic mix scoring (artist, album, genre, tags/themes, playlists); no ranking model |
| `scripts/` | Install/update scripts, publish builds, cut a GitHub Release |
| `docs/` | Roadmap, platform notes, design research, self-hosting guide |

The clients all talk to the same server API. There is no sync service in the
middle and no account anywhere else: one `data/glassmusic.db` is the truth.
Next-track ordering is deterministic metadata scoring in `src/mix.py` (also
exposed as `GET /api/mix/<id>`); there is no ranking model. See
[docs/algo-learning.md](docs/algo-learning.md) for the weights and API shape.

## Install and update the desktop apps

These scripts fetch the latest GitHub release, verify its SHA-256 against
`SHA256SUMS`, then install or update the Tauri desktop app:

```sh
# Linux: per-user AppImage in ~/.local/bin/glassmusic + desktop entry
curl -fsSL https://raw.githubusercontent.com/mc20000-01/glassmusic/main/scripts/install-linux.sh | bash

# macOS: /Applications/glassmusic.app (add --user for ~/Applications)
curl -fsSL https://raw.githubusercontent.com/mc20000-01/glassmusic/main/scripts/install-macos.sh | bash

# Windows (PowerShell): silent NSIS setup, per-user install
irm https://raw.githubusercontent.com/mc20000-01/glassmusic/main/scripts/install-windows.ps1 | iex
```

Run the same command again to update. Use `--version VERSION` to pin a release,
`--deb` on Linux for the Debian package, `--zip` on macOS for the `.app.zip`,
or `--force` to reinstall. On Windows pass `-Version`, `-InstallDir` or `-Force`.
See [docs/install.md](docs/install.md) for paths, options and manual verification.

## Running it

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt        # Flask, gunicorn, mutagen, …
cp glassmusic.env.example glassmusic.env               # then edit it
( cd ui && npm ci && npm run build )             # writes web/ui/, what `/` serves
./scripts/run.sh                                  # launcher; works from any cwd
```

`run.sh` sets `PYTHONPATH` and starts one gunicorn worker on
`127.0.0.1:8000`, matching `deploy/glassmusic.service.example`. The raw
equivalents, both from the repository root, are:

```bash
.venv/bin/python src/glassmusic.py                  # quick dev-server check
PYTHONPATH=.:src .venv/bin/gunicorn -w 1 --threads 8 \
  -b 127.0.0.1:8000 --timeout 600 glassmusic:app    # production form
```

Use one worker: it owns the download queue and listen-along rooms. Direct runs
read environment variables from the shell, not from `glassmusic.env`; the systemd
unit loads that file via `EnvironmentFile`. All three commands are smoke-tested
in CI by `tests/test_server_startup.sh`.

The web client keeps every glassmusic feature but uses a fork of sandUI's
components and stylesheet: `ui/src/sandui/` maps the app's component imports
to sandUI-styled controls, and the forked palette bridge follows the theme you
choose in Settings. `web/ui/` is still the built output served by Flask; the
build uses the root (`/`) base so `/assets/...` matches the Tauri bundles, and
the legacy `/static/ui/...` paths keep working for previews and old shells. If
`web/ui/` is missing, `/` returns a short 503 page telling you to run
`./scripts/build_ui.sh`.

Configuration is environment-only. The names that matter:

- `PUBLIC_URL`, `MUSIC_DIR`, `DATA_DIR`
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`
- `ROTUR_APP`, `ROTUR_SECRET`, `INVITE_CODE`
- `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_REDIRECT_URI`
- `GLASSMUSIC_BOT_TOKEN`, `GLASSMUSIC_BOT_USER`

Install or update the desktop app on Linux/macOS with
`curl -fsSL https://glassmusic.sdisk.us/install.sh | bash`.

Nothing under `data/` (database, cookies, session key) or `glassmusic.env` is in
this repository, and `.gitignore` keeps it that way. Existing installs using
the old `*.db` filename or environment-variable prefix are migrated on startup;
the old module name remains as a compatibility shim for existing gunicorn units.

### Library maintenance

```bash
python tools/fix_music_db.py --fix-albums        # album tag = sidecar album, else song name
python tools/fetch_albums.py --workers 6         # ask YouTube for real albums, resumable
python tools/import_zip.py tracks.zip --dry-run  # list MP3s in a zip before importing
python tools/import_zip.py tracks.zip            # import, enrich from YouTube, dedupe
python src/dedupe_library.py --dry-run           # duplicate songs, what would merge
python src/dedupe_library.py                     # merge them, keep both links
```

### Rotur status and Discord Rich Presence (device-side)

Status and Rich Presence run on the user's device, never on the server. The
server stores neither Rotur tokens nor Discord history. `POST /api/auth/rotur/activity`
now returns HTTP 410 and points older clients at the device agent.

- **Browser and Tauri desktop:** when **Settings → Discord Rich Presence (this
  device)** is on, the web player connects directly to the local Discord client
  over its WebSocket RPC port (`ws://127.0.0.1:6463`-`6472`) using the public
  application id from `GET /api/presence/config`. No secret is sent.
- **Device companion (`tools/glassmusic_presence.py`):** runs on the machine
  that plays music and publishes both Rotur status and Discord Rich Presence
  over the local Discord IPC socket. It polls `GET /api/presence/now`, so it
  covers playback from the browser and every native app (Android, iOS, Qt,
  Tauri), and reports only sink status to `POST /api/devices/presence`.

```sh
GLASSMUSIC_TOKEN=mcd_... \
ROTUR_TOKEN=... \
python tools/glassmusic_presence.py --url https://glassmusic.sdisk.us
```

The Discord application id is read from `GET /api/presence/config` when
`GLASSMUSIC_DISCORD_CLIENT_ID` is not set. Pass `--no-rotur` or `--no-discord`
to run one sink. See [docs/device-presence.md](docs/device-presence.md).

### Discord sign-in

`GET /api/auth/discord/authorize` signs in (or links) a Discord account with
OAuth 2.0 using `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET`. Register
`<PUBLIC_URL>/api/auth/discord/callback` in the Discord developer portal. Only
the linked Discord id and username are stored (`discord_links`); Discord API
tokens are discarded after the profile lookup. The web login/settings pages,
Android, iOS and Qt clients all expose the same button; native clients use the
`?app=1&device_hash=` device-token redirect or a one-use link ticket.

## Builds

```bash
# Build the signed Tauri Android client with the pinned JDK 17 / Android SDK/NDK.
export JAVA_HOME="$PWD/.toolchain/jdk"
export ANDROID_HOME="$PWD/.toolchain/sdk"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export NDK_HOME="$ANDROID_HOME/ndk/28.2.13676358"
export PATH="$JAVA_HOME/bin:$PATH"
./scripts/build_ui_tauri.sh
npm --prefix app/tauri install
( cd app/tauri && npx tauri android build --ci --apk )

# Publish stable names into apps/ (ignored by git); /get and /api/builds read it.
./scripts/publish_apps.sh

# Create/refresh the GitHub Release with every published file
./scripts/release.sh
```

The native Android client (`gui/android/`) still builds with Gradle and is published as the fallback APK.

`https://<your-server>/get` still redirects to the newest published Android
build, and `/api/builds` is the list the website and the email form read.
`builds/` is an ignored staging area; GitHub Releases and the server's `apps/`
cache are the artifact store, and only a small text manifest is tracked.

## Embeds

Any page can show what one of your users is playing with a single custom
element. `/embeds` on your server is a live gallery of every widget with copy
buttons, a theme/accent picker and a starter stylesheet:

```html
<script src="https://<your-server>/static/embed/widgets.js"
        data-glassmusic-base="https://<your-server>" defer></script>

<glassmusic-now user="sandisk"></glassmusic-now>
```

| Tag | Shape |
| --- | --- |
| `glassmusic-now` | Cover, title, artist, live progress, listening state |
| `glassmusic-turntable` | Spinning vinyl that stops when playback pauses |
| `glassmusic-card` | Larger profile-style card, artwork and username first |
| `glassmusic-bar` | One-line horizontal bar |
| `glassmusic-marquee` | Scrolling ticker |
| `glassmusic-badge` | Inline pill for bios and link-in-bio pages |
| `glassmusic-now-playing`, `glassmusic-profile`, `glassmusic-ticker` | Aliases of `now`, `card` and `marquee` |

Attributes: `user` (required, except with `demo`), `theme` (`system`, `violet`,
`indigo`, `sky`, `aqua` or `mint`; add `-light` or `-dark` to pin one half),
`accent` (any CSS colour),
`compact` (presence), `refresh` (seconds, minimum 5, default 12), `maxlen`
(default `0`), `speed` (seconds per scroll pass, 3–60, default 18) and `demo`
(presence). Titles, artist lines and badge text longer than `maxlen` characters
scroll like the ticker instead of being cut off with an ellipsis; leave it at
`0` to keep them static, and use `speed` to set how long one pass takes. `demo`
renders built-in sample data without polling, so a gallery or a draft page works
before any username is known (a real `user` wins if both are set). Widgets render in a
shadow root, so page CSS only reaches the outside: width, margins,
`--mc-radius`, `--mc-font` and the colour variables.

Colours come from the `theme` and `accent` attributes unless your own CSS
declares them, in which case the page wins. The built-in palettes are Violet,
Indigo, Sky, Aqua and Mint, each with a light and dark half; a bare family name
follows the visitor's system appearance. On a flufi-ui page the widgets also
inherit `--back`, `--text`, `--accent` and `--back-border`. A site-wide override
is just:

```css
glassmusic-now, glassmusic-card, glassmusic-bar {
  --mc-bg: #171721;    /* card background      */
  --mc-bg2: #222130;   /* raised surface       */
  --mc-fg: #ffffff;    /* primary text         */
  --mc-dim: #aaaab7;   /* secondary text       */
  --mc-line: #35344b;  /* borders              */
  --mc-accent: #9f7eff; /* dot, progress, links */
  --mc-radius: 10px;   /* flufi one-radius      */
}
```

The same variables also work as `style="--mc-fg: …"` on an individual tag.
Widgets poll `/api/public/now/<username>`; `/api/public/listening` lists
recently active users, and both send `Access-Control-Allow-Origin: *` so an
embed can live on any domain.

## A note on email

Gmail and several other providers reject `.apk` attachments outright — even
inside a zip — and drop the message before it reaches the inbox. The build
email therefore always includes a download button and a direct link, and the
attached copy is named `….apk.bin`. It is the real APK; rename it after
downloading, or just use the link.

## License

Not chosen yet. Treat the code as all rights reserved until a LICENSE file is
added.
