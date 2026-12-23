#!/usr/bin/env python3
"""Device-side Rotur status and Discord Rich Presence companion.

Run this on the machine that is playing music. It polls the glassmusic server
for the account's current track, then publishes that state directly from the
device to:

* Rotur's status WebSocket, using a personal ``ROTUR_TOKEN`` kept on the device;
* Discord Rich Presence over the local Discord IPC socket, when a Discord
  application client id is configured.

Each cycle also reports the local sink status to the glassmusic server at
``POST /api/devices/presence``. The server never receives the Rotur token or any
Discord credential from this agent.

Example:
    GLASSMUSIC_TOKEN=mcd_... ROTUR_TOKEN=... \\
    GLASSMUSIC_DISCORD_CLIENT_ID=123456789012345678 \\
    python tools/glassmusic_presence.py --url https://glassmusic.sdisk.us
"""
from __future__ import annotations

import argparse
import json
import os
import platform
import signal
import socket
import struct
import sys
import threading
import time
import uuid

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

DEFAULT_URL = "https://glassmusic.sdisk.us"
USER_AGENT = "glassmusic-presence/1"

# Discord local IPC opcodes.
OP_HANDSHAKE = 0
OP_FRAME = 1
OP_CLOSE = 2
OP_PING = 3
OP_PONG = 4


class ApiError(RuntimeError):
    """A glassmusic API request failed. Messages never carry credentials."""


class AuthError(ApiError):
    """The glassmusic API token was rejected."""


# --------------------------------------------------------------------------- IPC framing
def encode_ipc_frame(opcode: int, payload) -> bytes:
    """Encode one Discord IPC frame: two little-endian uint32 then UTF-8 JSON."""
    if isinstance(payload, (bytes, bytearray)):
        data = bytes(payload)
    elif isinstance(payload, str):
        data = payload.encode("utf-8")
    else:
        data = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    return struct.pack("<II", int(opcode), len(data)) + data


def decode_ipc_frames(buffer: bytes) -> tuple[list[tuple[int, object]], bytes]:
    """Decode as many complete frames as ``buffer`` holds.

    Returns ``(frames, remainder)`` so callers can feed a socket stream in
    arbitrary chunks. A malformed JSON payload is returned as raw text instead
    of crashing the reader.
    """
    frames: list[tuple[int, object]] = []
    data = bytes(buffer)
    while len(data) >= 8:
        opcode, length = struct.unpack("<II", data[:8])
        if length > 2 * 1024 * 1024:
            raise ValueError("Discord IPC frame is too large")
        if len(data) < 8 + length:
            break
        raw = data[8:8 + length]
        try:
            payload: object = json.loads(raw.decode("utf-8")) if raw else None
        except (UnicodeDecodeError, ValueError):
            payload = raw.decode("utf-8", "replace")
        frames.append((opcode, payload))
        data = data[8 + length:]
    return frames, data


def candidate_ipc_paths(env: dict | None = None) -> list[str]:
    """Discord IPC socket candidates in the platform's search order."""
    env = os.environ if env is None else env
    override = (env.get("DISCORD_IPC_PATH") or "").strip()
    if override:
        return [override]
    if sys.platform == "win32":
        return [rf"\\.\pipe\discord-ipc-{index}" for index in range(10)]
    dirs: list[str] = []
    for key in ("XDG_RUNTIME_DIR", "TMPDIR", "TEMP", "TMP"):
        value = (env.get(key) or "").strip()
        if value and value not in dirs:
            dirs.append(value)
    if os.path.isdir("/tmp") and "/tmp" not in dirs:
        dirs.append("/tmp")
    try:
        run_user = f"/run/user/{os.getuid()}"
    except AttributeError:
        run_user = ""
    if run_user and os.path.isdir(run_user) and run_user not in dirs:
        dirs.append(run_user)
    return [os.path.join(directory, f"discord-ipc-{index}") for directory in dirs for index in range(10)]


class DiscordIPC:
    """Minimal local Discord Rich Presence client with no third-party library."""

    def __init__(self, client_id: str, *, pid: int | None = None, log=None):
        self.client_id = str(client_id or "").strip()
        self.pid = os.getpid() if pid is None else int(pid)
        self.log = log or (lambda _msg: None)
        self.path: str | None = None
        self.last_error = ""
        self._sock: socket.socket | None = None
        self._stream = None

    @property
    def connected(self) -> bool:
        return self._sock is not None or self._stream is not None

    def close(self) -> None:
        for obj in (self._sock, self._stream):
            if obj is not None:
                try:
                    obj.close()
                except OSError:
                    pass
        self._sock = None
        self._stream = None
        self.path = None

    def _write_frame(self, opcode: int, payload) -> None:
        frame = encode_ipc_frame(opcode, payload)
        if self._sock is not None:
            self._sock.sendall(frame)
        elif self._stream is not None:
            self._stream.write(frame)
            self._stream.flush()
        else:
            raise ConnectionError("not connected")

    def _read_exact(self, length: int, timeout: float) -> bytes:
        deadline = time.time() + max(0.05, timeout)
        chunks = bytearray()
        while len(chunks) < length:
            remaining = deadline - time.time()
            if remaining <= 0:
                raise TimeoutError("Discord IPC timed out")
            if self._sock is not None:
                self._sock.settimeout(remaining)
                chunk = self._sock.recv(length - len(chunks))
            else:
                chunk = self._stream.read(length - len(chunks))
            if not chunk:
                raise ConnectionError("Discord IPC closed the connection")
            chunks.extend(chunk)
        return bytes(chunks)

    def _read_frame(self, timeout: float = 5.0) -> tuple[int, object]:
        header = self._read_exact(8, timeout)
        opcode, length = struct.unpack("<II", header)
        if length > 2 * 1024 * 1024:
            raise ValueError("Discord IPC frame is too large")
        payload_raw = self._read_exact(length, timeout) if length else b""
        if not payload_raw:
            return opcode, None
        try:
            return opcode, json.loads(payload_raw.decode("utf-8"))
        except (UnicodeDecodeError, ValueError):
            return opcode, payload_raw.decode("utf-8", "replace")

    def connect(self) -> bool:
        """Handshake with the first available Discord client. False if absent."""
        self.close()
        if not self.client_id:
            self.last_error = "Discord client id is not set"
            return False
        errors = []
        for path in candidate_ipc_paths():
            try:
                if sys.platform == "win32":
                    self._stream = open(path, "r+b", buffering=0)
                else:
                    sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
                    sock.settimeout(3.0)
                    sock.connect(path)
                    self._sock = sock
                self.path = path
                self._write_frame(OP_HANDSHAKE, {"v": 1, "client_id": self.client_id})
                deadline = time.time() + 5.0
                ready = False
                while time.time() < deadline and not ready:
                    _op, data = self._read_frame(max(0.2, deadline - time.time()))
                    if isinstance(data, dict) and data.get("ev") == "READY":
                        ready = True
                        break
                    if isinstance(data, dict) and data.get("ev") == "ERROR":
                        raise RuntimeError(str(data.get("message") or "Discord rejected the handshake"))
                if not ready:
                    raise TimeoutError("Discord did not send READY")
                self.last_error = ""
                return True
            except Exception as exc:  # noqa: BLE001 - try the next socket
                errors.append(str(exc))
                self.close()
        self.last_error = errors[-1] if errors else "Discord IPC is not available"
        return False

    def _request(self, cmd: str, args: dict, timeout: float = 5.0) -> tuple[bool, str]:
        if not self.connected and not self.connect():
            return False, self.last_error or "Discord IPC is not available"
        nonce = uuid.uuid4().hex
        message = {"cmd": cmd, "args": args, "nonce": nonce}
        try:
            self._write_frame(OP_FRAME, message)
            deadline = time.time() + timeout
            while time.time() < deadline:
                _op, data = self._read_frame(max(0.1, deadline - time.time()))
                if isinstance(data, dict) and data.get("nonce") == nonce:
                    if data.get("ev") == "ERROR":
                        body = data.get("data")
                        detail = body.get("message") if isinstance(body, dict) else data.get("message")
                        return False, str(detail or "Discord rejected the activity")[:200]
                    return True, ""
            # Discord normally replies to SET_ACTIVITY; if it did not, the
            # command was still written and the next update re-checks the link.
            return True, ""
        except Exception as exc:  # noqa: BLE001 - surface a readable status
            self.last_error = str(exc)[:200]
            self.close()
            return False, self.last_error

    def set_activity(self, activity: dict | None) -> tuple[bool, str]:
        ok, error = self._request("SET_ACTIVITY", {"pid": self.pid, "activity": activity})
        if ok:
            self.last_error = ""
        else:
            self.last_error = error
        return ok, error

    def clear(self) -> tuple[bool, str]:
        return self.set_activity(None)


# --------------------------------------------------------------------------- state helpers
def state_from_now(payload: dict):
    """Turn the server's ``/api/presence/now`` JSON into a PlayerState."""
    from music_activity.state import PlayerState, Track

    track = payload.get("track") if isinstance(payload, dict) else None
    if not isinstance(track, dict) or track.get("id") in (None, ""):
        return PlayerState(track=None, playing=False)
    state = PlayerState(
        track=Track(
            id=str(track.get("id")),
            title=str(track.get("title") or "Unknown track")[:128],
            artist=str(track.get("artist") or "")[:128],
            album=str(track.get("album") or "")[:128],
            duration=max(0.0, float(track.get("duration") or 0)),
            cover_url=str(payload.get("cover_url") or "") or None,
            url=str(payload.get("profile_url") or payload.get("room_url") or "") or None,
        ),
        playing=bool(payload.get("playing")),
        position=max(0.0, float(payload.get("position") or 0)),
        extra=str(payload.get("status_room") or ""),
        room_url=str(payload.get("room_url") or ""),
        profile_url=str(payload.get("profile_url") or ""),
    )
    excerpt = str(payload.get("lyrics_excerpt") or "").strip()
    if excerpt:
        state.extra = " · ".join(part for part in (state.extra, excerpt) if part)
        state.status_lyrics_excerpt = excerpt
    return state


def presence_key(state) -> tuple:
    """What should trigger a new sink update (position ticks are not included)."""
    track = state.track
    return (
        track.id if track else None,
        bool(state.playing),
        state.extra,
        state.room_url,
        state.profile_url,
    )


def _clip_discord_text(value: str, fallback: str) -> str:
    text = " ".join(str(value or "").split()) or fallback
    if len(text) < 2:
        text = (text + " ") if text else fallback
    return text[:128]


def build_discord_activity(state, *, large_image: str | None = None, now: float | None = None) -> dict | None:
    """Build a Discord RPC activity for a playing state, or None when idle."""
    if state is None or state.track is None or not state.playing:
        return None
    # Discord timestamps are Unix epoch milliseconds.
    start_ms = int((time.time() if now is None else float(now)) * 1000 - state.position * 1000)
    activity: dict = {
        "details": _clip_discord_text(state.track.title, "glassmusic"),
        "state": _clip_discord_text(state.track.artist, "glassmusic"),
        "instance": False,
    }
    if state.track.duration and state.track.duration > 0:
        activity["timestamps"] = {
            "start": start_ms,
            "end": start_ms + int(state.track.duration * 1000),
        }
    art = str(large_image or "").strip()
    if art:
        activity["assets"] = {"large_image": art, "large_text": "glassmusic"}
    return activity


class RoturLocal:
    """Publishes the current state over Rotur's socket from this device."""

    def __init__(self, token: str = "", *, rooms=None, app_url: str = DEFAULT_URL,
                 log=None, sink_factory=None):
        self.enabled = bool(token)
        self.reason = "" if self.enabled else "ROTUR_TOKEN is not set"
        self.error = ""
        self.sink = None
        self.activity = ""
        self._log = log or (lambda _msg: None)
        if not self.enabled:
            return
        try:
            from music_activity.sinks.rotur import RoturSink
            from music_activity.config import rotur_rooms
            factory = sink_factory or RoturSink
            self.sink = factory(
                token,
                rooms=list(rooms) if rooms else rotur_rooms(),
                app_name="glassmusic",
                app_url=app_url,
                log=self._log,
            )
            self.sink.connect()
        except Exception as exc:  # noqa: BLE001 - report the problem to the server
            self.error = str(exc)[:200]
            self.sink = None

    def update(self, state) -> None:
        if self.sink is None:
            return
        if state.track is not None and state.playing:
            self.activity = f"{state.track.title} - {state.track.artist}"[:240]
            try:
                self.sink.publish(state)
            except Exception as exc:  # noqa: BLE001
                self.error = str(exc)[:200]
        else:
            self.activity = ""
            try:
                self.sink.clear()
            except Exception as exc:  # noqa: BLE001
                self.error = str(exc)[:200]

    def status(self) -> dict:
        if not self.enabled:
            return {"enabled": False, "connected": False, "reason": self.reason}
        running = bool(self.sink and self.sink.running)
        out: dict = {"enabled": True, "connected": running}
        if self.activity:
            out["activity"] = self.activity
        if self.error:
            out["error"] = self.error
        elif not running:
            out["error"] = "Rotur connection is not running"
        return out

    def close(self) -> None:
        if self.sink is not None:
            try:
                self.sink.clear()
                self.sink.close()
            except Exception:  # noqa: BLE001
                pass
            self.sink = None


class DiscordLocal:
    """Publishes the current state to Discord Rich Presence on this device."""

    def __init__(self, client_id: str = "", *, enabled: bool = True, asset: str = "",
                 log=None, ipc_factory=None):
        self.asset = asset
        self.reason = ""
        self.error = ""
        self.activity = ""
        if not enabled:
            self.enabled = False
            self.reason = "disabled with --no-discord"
            self.ipc = None
            return
        if not str(client_id or "").strip():
            self.enabled = False
            self.reason = "set GLASSMUSIC_DISCORD_CLIENT_ID to enable Discord Rich Presence"
            self.ipc = None
            return
        self.enabled = True
        factory = ipc_factory or DiscordIPC
        self.ipc = factory(str(client_id).strip(), log=log)

    def update(self, state) -> None:
        if not self.enabled or self.ipc is None:
            return
        activity = build_discord_activity(state, large_image=self.asset or None)
        if activity is None:
            self.activity = ""
            ok, error = self.ipc.clear()
        else:
            self.activity = f"{activity['details']} - {activity['state']}"[:240]
            ok, error = self.ipc.set_activity(activity)
        self.error = "" if ok else str(error or self.ipc.last_error or "Discord IPC error")[:200]

    def status(self) -> dict:
        if not self.enabled:
            return {"enabled": False, "connected": False, "reason": self.reason}
        out: dict = {"enabled": True, "connected": bool(self.ipc and self.ipc.connected)}
        if self.activity:
            out["activity"] = self.activity
        if self.error:
            out["error"] = self.error
        return out

    def close(self) -> None:
        if self.ipc is not None:
            try:
                if self.ipc.connected:
                    self.ipc.clear()
            except Exception:  # noqa: BLE001
                pass
            try:
                self.ipc.close()
            except Exception:  # noqa: BLE001
                pass


# --------------------------------------------------------------------------- API + loop
def _session(token: str):
    import requests
    session = requests.Session()
    session.headers.update({
        "Authorization": f"Bearer {token}",
        "Accept": "application/json",
        "User-Agent": USER_AGENT,
    })
    return session


def _request_json(session, method: str, base: str, path: str, *, body: dict | None = None,
                  timeout: float = 15.0) -> dict:
    import requests
    url = base.rstrip("/") + path
    try:
        response = session.request(method, url, json=body, timeout=timeout)
    except requests.RequestException as exc:
        raise ApiError(f"{method} {path} failed: {exc.__class__.__name__}") from exc
    if response.status_code in (401, 403):
        raise AuthError("the server rejected GLASSMUSIC_TOKEN (HTTP %d)" % response.status_code)
    if response.status_code >= 400:
        detail = ""
        try:
            payload = response.json()
            if isinstance(payload, dict):
                detail = str(payload.get("error") or "")
        except ValueError:
            pass
        raise ApiError(f"{method} {path} returned HTTP {response.status_code}" +
                       (f": {detail[:160]}" if detail else ""))
    try:
        data = response.json()
    except ValueError as exc:
        raise ApiError(f"{method} {path} returned invalid JSON") from exc
    return data if isinstance(data, dict) else {}


def build_report(device: str, state, rotur: RoturLocal, discord: DiscordLocal) -> dict:
    track = state.track
    track_id = None
    if track is not None:
        try:
            track_id = int(track.id)
        except (TypeError, ValueError):
            track_id = None
    return {
        "device": device,
        "name": platform.node()[:64],
        "playing": bool(state.playing and track is not None),
        "track_id": track_id,
        "sinks": {"rotur": rotur.status(), "discord": discord.status()},
    }


def _default_device() -> str:
    return (platform.node() or socket.gethostname() or "device")[:64]


def parse_args(argv=None):
    env = os.environ
    parser = argparse.ArgumentParser(
        description="Publish glassmusic playback as Rotur status and Discord Rich Presence from this device."
    )
    parser.add_argument("--url", default=env.get("GLASSMUSIC_URL", DEFAULT_URL),
                        help="glassmusic server URL (default: %(default)s)")
    parser.add_argument("--token", default=env.get("GLASSMUSIC_TOKEN", ""),
                        help="glassmusic device token (or GLASSMUSIC_TOKEN)")
    parser.add_argument("--device", default=env.get("GLASSMUSIC_DEVICE", ""),
                        help="device name/hash reported to the server (default: hostname)")
    parser.add_argument("--interval", type=float,
                        default=float(env.get("GLASSMUSIC_PRESENCE_INTERVAL", "5")),
                        help="poll interval in seconds (default: 5)")
    parser.add_argument("--once", action="store_true", help="poll/update once and exit")
    parser.add_argument("--dry-run", action="store_true",
                        help="fetch the current state and print it without connecting sinks")
    parser.add_argument("--no-rotur", action="store_true", help="disable local Rotur status")
    parser.add_argument("--rotur-token", default=env.get("ROTUR_TOKEN", ""),
                        help="personal Rotur token kept on this device (or ROTUR_TOKEN)")
    parser.add_argument("--no-discord", action="store_true", help="disable Discord Rich Presence")
    parser.add_argument("--discord-client-id", default=env.get("GLASSMUSIC_DISCORD_CLIENT_ID", ""),
                        help="Discord application client id (or GLASSMUSIC_DISCORD_CLIENT_ID)")
    parser.add_argument("--discord-asset", default=env.get("GLASSMUSIC_DISCORD_ASSET", ""),
                        help="optional uploaded Discord rich presence asset key")
    parser.add_argument("--check", action="store_true",
                        help="validate token and print the current server state, then exit")
    return parser.parse_args(argv)


def run(args) -> int:
    base = str(args.url or DEFAULT_URL).rstrip("/")
    token = str(args.token or "").strip()
    if not token:
        print("glassmusic presence: GLASSMUSIC_TOKEN or --token is required", file=sys.stderr)
        return 2
    device = str(args.device or "").strip()[:64] or _default_device()
    interval = max(1.0, float(args.interval or 5))

    if args.dry_run or args.check:
        try:
            payload = _request_json(_session(token), "GET", base, "/api/presence/now")
        except AuthError as exc:
            print(f"glassmusic presence: {exc}", file=sys.stderr)
            return 2
        except ApiError as exc:
            print(f"glassmusic presence: {exc}", file=sys.stderr)
            return 1
        state = state_from_now(payload)
        track = state.track
        print(json.dumps({
            "playing": state.playing,
            "track": ({"id": track.id, "title": track.title, "artist": track.artist} if track else None),
            "position": round(state.position, 1),
            "rotur": {
                "configured": bool(not args.no_rotur and str(args.rotur_token or "").strip()),
                "enabled": not args.no_rotur,
            },
            "discord": {
                "configured": bool(not args.no_discord and str(args.discord_client_id or "").strip()),
                "enabled": not args.no_discord,
            },
        }, sort_keys=True))
        return 0

    discord_client_id = str(args.discord_client_id or "").strip()
    discord_asset = str(args.discord_asset or "").strip()
    if not args.no_discord and not discord_client_id:
        # The server's Discord application id is public and shared with the
        # browser Rich Presence client; the user can still override it locally.
        try:
            cfg = _request_json(_session(token), "GET", base, "/api/presence/config")
            discord_client_id = str(cfg.get("discord_client_id") or "").strip()
            if not discord_asset:
                discord_asset = str(cfg.get("discord_asset") or "").strip()
        except ApiError:
            pass

    rotur = RoturLocal(
        "" if args.no_rotur else str(args.rotur_token or "").strip(),
        app_url=base,
        log=lambda msg: print(f"presence: {msg}", file=sys.stderr),
    )
    discord = DiscordLocal(
        discord_client_id,
        enabled=not args.no_discord,
        asset=discord_asset,
        log=lambda msg: print(f"presence: {msg}", file=sys.stderr),
    )

    stop = threading.Event()

    def _handle_signal(_signum, _frame):
        stop.set()

    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            signal.signal(sig, _handle_signal)
        except (ValueError, OSError):
            pass

    session = _session(token)
    last_key = None
    dirty = True
    exit_code = 0
    try:
        while not stop.is_set():
            try:
                payload = _request_json(session, "GET", base, "/api/presence/now")
            except AuthError as exc:
                print(f"glassmusic presence: {exc}", file=sys.stderr)
                exit_code = 2
                break
            except ApiError as exc:
                print(f"glassmusic presence: {exc}", file=sys.stderr)
                if args.once or args.dry_run or args.check:
                    exit_code = 1
                    break
                stop.wait(interval)
                continue

            state = state_from_now(payload)
            key = presence_key(state)
            if key != last_key or dirty:
                rotur.update(state)
                discord.update(state)
                last_key = key
                dirty = False

            report = build_report(device, state, rotur, discord)
            try:
                _request_json(session, "POST", base, "/api/devices/presence", body=report)
            except AuthError as exc:
                print(f"glassmusic presence: {exc}", file=sys.stderr)
                exit_code = 2
                break
            except ApiError as exc:
                print(f"glassmusic presence: {exc}", file=sys.stderr)
                if args.once:
                    exit_code = 1
                    break

            if args.once:
                break
            stop.wait(interval)
    finally:
        rotur.close()
        discord.close()
        if not args.once and stop.is_set():
            try:
                _request_json(session, "DELETE", base, "/api/devices/presence",
                              body={"device": device}, timeout=5.0)
            except ApiError:
                pass
    return exit_code


def main(argv=None) -> int:
    args = parse_args(argv)
    return run(args)


if __name__ == "__main__":
    raise SystemExit(main())
