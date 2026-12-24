# Self-hosting glassmusic

glassmusic is designed to run on one machine you control. The Flask server owns
the database, music files and sessions; the web, Android, iOS and desktop clients
are only frontends. There is no account or sync service in the middle.

This guide is the short path from a fresh machine to a working server. The
root `README.md` has extra detail on Rotur presence, embeds and library
maintenance.

## 1. What you need

- Linux server with Python 3.11+ and Node 20.19+ / 22.12+ (for Vite 7).
- A music directory the server user can read.
- A writable data directory for SQLite, sessions and caches.
- A public HTTPS address. Android 14+ blocks cleartext traffic except for the
  localhost/emulator-host destinations allowlisted in the app; iOS ATS allows
  local-network HTTP only.
- Optional: JDK 17 + Android SDK if you want to build the signed APK locally.
  CI already does this for you.

## 2. Install

```bash
git clone https://github.com/mc20000-01/glassmusic.git
cd glassmusic

python3 -m venv .venv
.venv/bin/pip install -r requirements.txt

cp glassmusic.env.example glassmusic.env
$EDITOR glassmusic.env
```

Set at least these values in `glassmusic.env`:

```dotenv
PUBLIC_URL=https://music.example.com
MUSIC_DIR=/srv/glassmusic/music
DATA_DIR=/srv/glassmusic/data
INVITE_CODE=change-me
```

- `PUBLIC_URL` is used for reset links, build links and the Android redirect.
  It must match the URL users actually visit.
- `MUSIC_DIR` is read-only library storage.
- `DATA_DIR` holds `glassmusic.db`; back it up.
- `INVITE_CODE` creates the first account. Change it before exposing the site.

Build the web client (this writes `web/ui/`, which `/` serves with its
fingerprinted files under `/assets/`):

```bash
./scripts/build_ui.sh
# or: ( cd ui && npm ci && TAURI_BUILD=1 npm run build )
```

Run it directly for a smoke test (from any working directory):

```bash
./scripts/run.sh
```

The launcher sets `PYTHONPATH` and binds `127.0.0.1:8000`. The equivalent
explicit command from the repository root is:

```bash
PYTHONPATH=.:src .venv/bin/gunicorn -w 1 --threads 8 -b 127.0.0.1:8000 \
  --timeout 600 glassmusic:app
```

Visit `https://<your-host>/auth` and create the first account with
`INVITE_CODE`. The first account is an admin.

## 3. Run as a service

An example unit is in `deploy/glassmusic.service.example`. Adjust the paths, user and
Python location, then install it:

```bash
sudo cp deploy/glassmusic.service.example /etc/systemd/system/glassmusic.service
sudo systemctl daemon-reload
sudo systemctl enable --now glassmusic.service
sudo systemctl status glassmusic.service
```

The unit does not build the UI. After every upgrade run:

```bash
git pull
( cd ui && npm ci && npm run build )
sudo systemctl restart glassmusic.service
```

## 4. Put HTTPS in front

glassmusic listens on plain HTTP locally. Terminate TLS at Caddy or nginx.

Caddy example:

```caddyfile
music.example.com {
    reverse_proxy 127.0.0.1:8000
}
```

nginx example:

```nginx
server {
    listen 443 ssl http2;
    server_name music.example.com;
    ssl_certificate     /etc/letsencrypt/live/music.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/music.example.com/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 600s;
        client_max_body_size 512M;
    }
}
```

Keep port 8000 firewalled from the public internet. Because the example proxy
replaces `X-Forwarded-For`, set `TRUST_PROXY=1` in `glassmusic.env` so per-IP auth
rate limits see the real client. Leave it unset for direct exposure; otherwise
a client could send its own `X-Forwarded-For` and evade the limit.

## 5. Connect the clients

### Web

Open `PUBLIC_URL`. The web client uses an HttpOnly cookie session and needs no
per-device setup.

Browser CORS is off by default. The server grants no usable cross-origin access
unless `CORS_ORIGIN` is set in `glassmusic.env` to one exact trusted origin (for
example `CORS_ORIGIN=https://music.example.com`). The same-origin web app and
the native clients need no value: Android, iOS and desktop HTTP stacks do not
enforce CORS. Only set it when a web frontend is served from a different origin.
State-changing requests that carry the session cookie are also origin-checked
before they run: a cross-site `Sec-Fetch-Site` or an `Origin` other than
`PUBLIC_URL`, the request's own origin, or the configured `CORS_ORIGIN` gets
HTTP 403. Bearer-token (native/bot) requests are exempt.

### Android

The Android download is the ported Tauri app: the same flufi-ui web client as
the browser and desktop apps, packaged with the existing `dev.glassmusic.app` id
and signing key. It installs over the older native app and keeps your data.
The native Jetpack Compose client stays published as a fallback download.

1. Open the app and, if needed, set **Server URL** in Settings to
   `https://music.example.com`.
2. Sign in with your email/username and password, or use Continue with Rotur.
3. There is no in-app updater in the Tauri app yet: download a newer build from
   `/downloads` and install it over the old one. The native fallback keeps its
   `/api/builds` in-app updater.

Plain HTTP is permitted only for `localhost`, `127.0.0.1` and the emulator host
`10.0.2.2`; all other server URLs must be HTTPS. Android's network security
config cannot express the RFC1918 ranges `10.0.0.0/8`, `172.16.0.0/12` or
`192.168.0.0/16` as CIDR rules, so a LAN server reached by IP needs HTTPS. If
you build your own APK, you can add a DNS name for that server to
`app/tauri/src-tauri/gen/android/app/src/main/res/xml/network_security_config.xml`
instead.

To build the Tauri APK locally instead of using CI:

```bash
export JAVA_HOME="$PWD/.toolchain/jdk"
export ANDROID_HOME="$PWD/.toolchain/sdk"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export NDK_HOME="$ANDROID_HOME/ndk/28.2.13676358"
rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
./scripts/build_ui_tauri.sh
npm --prefix app/tauri install
( cd app/tauri && npx tauri android build --ci --apk )
./scripts/publish_apps.sh
```

The native fallback builds with Gradle from `gui/android`:

```bash
( cd gui/android && ./gradlew :app:assembleRelease --no-daemon )
```

Never replace `keystore/glassmusic.p12` — it is what makes new APKs update the
existing app instead of conflicting with it.

### Builds without building locally

You do not need Android Studio or a desktop packaging host. The public
`latest` GitHub Release is a build fallback: when `apps/` has no local artifact,
`/api/builds`, `/apps/...`, `/get` and `/downloads` fetch the exact published
bytes and cache them in `apps/` (verified against the release SHA-256). An
on-demand pull is used first; a background sync refreshes the cache every ten
minutes. If the server cannot write or reach GitHub, `/apps/...` redirects
straight to the release asset instead of returning 404.

To refresh immediately after a release:

```bash
./scripts/pull_builds.sh
```

Open `PUBLIC_URL/downloads` for a public, no-sign-in build list. Local builds
always win until the next sync, so publishing from your own CI still works.

Verify a downloaded APK against the `SHA256SUMS` asset from the same GitHub
`latest` release before installing: download `SHA256SUMS` beside the assets and
run `sha256sum -c SHA256SUMS`. The repository also tracks
`builds/release-manifest.json`, a text record of the published asset names,
sizes and SHA-256 digests; no binaries are stored in git. Check that the APK's
signing certificate fingerprint (`keytool -printcert -jarfile glassmusic.apk`)
matches the fingerprint published on the releases page: the signing key is
intentionally public, so the checksum and fingerprint are what identify an
official build.

### Desktop

The default desktop client is the Tauri app (`app/tauri/`), built for Linux,
macOS and Windows by CI and published on the rolling `latest` release. It opens
the glassmusic web client in a desktop window and remembers the server URL from
Settings. On Linux the AppImage runs without installing; the `.deb` adds it to
the applications menu. The Tauri app also has the admin YouTube Music sign-in
window described in `app/tauri/README.md`.

The Qt desktop client (`app/linux/`, `app/macos/`, `app/windows/`) stays
available as a fallback build and can still be run from source:

```bash
.venv/bin/pip install -r app/linux/requirements.txt
./app/linux/glassmusic-desktop
```

The Qt fallback exposes MPRIS and media keys on Linux and its update check
prefers the Tauri desktop builds. macOS Qt builds are ad-hoc signed, so no paid
Apple Developer account is needed.
If Gatekeeper says the app is damaged or from an unidentified developer:

```bash
xattr -cr /Applications/glassmusic.app
```

Then right-click the app and choose **Open**. The same builds are attached to
the rolling `latest` GitHub Release; a new desktop version also gets an
immutable `v<version>` release, while `latest` remains the only release GitHub
marks as Latest.

## 6. Optional integrations

All are optional and disabled when blank:

- **SMTP** (`SMTP_*`) — password resets and build emails. Reset links use
  `PUBLIC_URL`, so set it correctly before enabling mail.
- **Rotur** (`ROTUR_APP`, `ROTUR_SECRET`, `ROTUR_REDIRECT_URI`) — Rotur sign-in
  and now-playing activity. The redirect URI must be
  `<PUBLIC_URL>/api/auth/rotur/callback`.

## 7. Backups and recovery

Back up together:

```text
data/glassmusic.db
data/admin-terminal.log   # if the admin terminal is used
userideas.md              # if the Ideas page is used
glassmusic.env
MUSIC_DIR
keystore/glassmusic.p12   # only if you build/sign APKs locally
```

`glassmusic.env` contains secrets and signing/provider credentials; keep it out of
git. `old/` is a local archive and is gitignored.

## 8. Troubleshooting

- `/` shows a 503 asking to build the UI — run `./scripts/build_ui.sh`.
- Android cannot sign in — check `PUBLIC_URL`, HTTPS, and that `/api/me` works
  from the phone's network. The earlier “login not sticking” symptom was Wi-Fi,
  not a server fault.
- Reset emails point to the wrong host — fix `PUBLIC_URL` and restart.
- In-app update says no update — `/api/builds` reads `apps/android/` first, then
  the public GitHub Release. Run `./scripts/publish_apps.sh` after placing a new
  signed APK locally, or `./scripts/pull_builds.sh` to refresh the release cache.

## 9. Where to find more

- `README.md` — full feature notes, embeds and presence setup.
- `requirements.md` — current implementation and parity task list.
- `docs/algo-learning.md` — learning-only next-song model notes.
- `docs/` — platform/design research.
- `/api/docs` on your server — API index.
