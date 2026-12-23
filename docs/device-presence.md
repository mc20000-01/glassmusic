# Device-side Rotur status and Discord Rich Presence

The server can publish Rotur activity for the web UI (see the Rotur section in
the README). The device-side companion in `tools/glassmusic_presence.py` is the
alternative that runs on the machine playing music:

- It polls the user's current playback from the glassmusic server.
- It publishes Rotur status directly from the device using a Rotur token that
  stays on that device.
- It publishes Discord Rich Presence over the local Discord IPC socket.
- It reports only the status of its local sinks to the server, so the web and
  other devices can see that rich presence is running there.

The server never receives the device's Rotur token or any Discord credential.
The server-side Rotur toggle and the device agent use the same Rotur activity
id; use one at a time for the same account.

## 1. Get a glassmusic device token

Create a device token with the normal pairing flow (web **Devices** → pairing
code, or `POST /api/devices/code` and `POST /api/devices/claim`). The token starts
with `mcd_`; pass it as `GLASSMUSIC_TOKEN`. Do not commit it or paste it into
logs. The agent sends it only in the `Authorization: Bearer` header.

## 2. Configure the local sinks

### Discord Rich Presence

1. Create an application in the Discord Developer Portal (Rich Presence does
   not need a bot).
2. Copy its **Application ID** into `GLASSMUSIC_DISCORD_CLIENT_ID`.
3. Optional: upload a Rich Presence asset and set `GLASSMUSIC_DISCORD_ASSET` to
   its key. Without it, Discord shows the track title and artist with
   timestamps.

The agent uses the local Discord IPC socket directly; it does not need a
Discord library, bot token or OAuth secret. Discord must be running on the same
machine. Typical socket locations are `$XDG_RUNTIME_DIR/discord-ipc-0` (Linux),
`$TMPDIR/discord-ipc-0` (macOS) and `\\.\pipe\discord-ipc-0` (Windows).
`DISCORD_IPC_PATH` overrides the search.

### Rotur status

Set `ROTUR_TOKEN` on the device to enable local Rotur status. The agent uses the
same Rotur status WebSocket protocol as the server (`music_activity` package)
and publishes the current track, artwork, room/profile buttons and optional
lyric excerpt. Leave it unset, or pass `--no-rotur`, to run Discord only.

## 3. Run the companion

Install the Python requirements on the device first (`requests` and
`websockets` are in `requirements.txt`):

```sh
GLASSMUSIC_TOKEN=mcd_... \
ROTUR_TOKEN=... \
GLASSMUSIC_DISCORD_CLIENT_ID=123456789012345678 \
python tools/glassmusic_presence.py --url https://glassmusic.sdisk.us
```

Options:

| Option | Environment | Purpose |
| --- | --- | --- |
| `--url URL` | `GLASSMUSIC_URL` | Server URL (default `https://glassmusic.sdisk.us`) |
| `--token TOKEN` | `GLASSMUSIC_TOKEN` | glassmusic device token (`mcd_...`) |
| `--device NAME` | `GLASSMUSIC_DEVICE` | Device name reported to the server (default hostname) |
| `--interval SEC` | `GLASSMUSIC_PRESENCE_INTERVAL` | Poll interval in seconds (default 5) |
| `--rotur-token TOKEN` | `ROTUR_TOKEN` | Rotur token kept on this device |
| `--discord-client-id ID` | `GLASSMUSIC_DISCORD_CLIENT_ID` | Discord application id |
| `--discord-asset KEY` | `GLASSMUSIC_DISCORD_ASSET` | Optional Discord Rich Presence asset |
| `--no-rotur`, `--no-discord` | | Disable one sink |
| `--dry-run`, `--check` | | Read current state and print it; do not connect sinks |
| `--once` | | Poll and update once, then exit |

The agent logs only generic status lines to stderr and never prints tokens.
Stop it with Ctrl+C or SIGTERM; it clears local activities and removes its
device report on a clean exit. To keep it running at login, use a user systemd
unit on Linux, a LaunchAgent on macOS, or Task Scheduler on Windows.

## Server API

All endpoints require a normal session cookie or a device bearer token, and
only see the authenticated account's data.

- `GET /api/presence/now` — current playback snapshot for the agent: `playing`,
  `position` (advanced to now while playing), `duration`, `track`, `device`,
  `cover_url`, `profile_url`, `room_url`, `status_room` and `lyrics_excerpt`.
- `GET /api/devices/presence` — list the account's unexpired device reports,
  newest first. Reports expire after 180 seconds.
- `POST /api/devices/presence` — body `{device, name, playing, track_id, sinks:
  {rotur: {...}, discord: {...}}}`. Only `enabled`, `connected`, `reason`,
  `error` and `activity` are kept from each sink; unknown fields such as tokens
  are ignored. Returns `{ok: true, presence: {...}}`.
- `DELETE /api/devices/presence` — body or query `device`; omitting it clears
  every report for the account.

Reports are stored in memory per account (`src/device_presence.py`) and are
cleared when the server restarts. They never contain credentials.
