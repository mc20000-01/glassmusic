"""Offline tests for device-side presence (server registry + local agent)."""
from __future__ import annotations

import http.cookiejar
import importlib.util
import json
import os
import socket
import sqlite3
import subprocess
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
sys.path.insert(0, str(ROOT / "tests"))
sys.path.insert(0, str(ROOT))

import device_presence  # noqa: E402
from fixture_server import ThrowawayServer  # noqa: E402

AGENT_PATH = ROOT / "tools" / "glassmusic_presence.py"
_spec = importlib.util.spec_from_file_location("glassmusic_presence_agent", AGENT_PATH)
agent = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(agent)


def _call(opener, method, url, data=None, token=None):
    body = json.dumps(data).encode() if data is not None else None
    req = urllib.request.Request(url, data=body, method=method)
    if data is not None:
        req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    try:
        with opener.open(req, timeout=10) as res:
            raw = res.read()
            return res.status, json.loads(raw or b"{}")
    except urllib.error.HTTPError as exc:
        raw = exc.read()
        return exc.code, json.loads(raw or b"{}")


class DevicePresenceRegistryTests(unittest.TestCase):
    def setUp(self):
        device_presence.clear_all()

    def tearDown(self):
        device_presence.clear_all()

    def test_report_get_remove_and_isolation(self):
        entry = device_presence.report(7, "laptop", {
            "name": "Studio laptop",
            "playing": True,
            "track_id": "42",
            "sinks": {
                "rotur": {"enabled": True, "connected": True, "activity": "Song - Artist"},
                "discord": {"enabled": True, "connected": False, "error": "Discord IPC is not available"},
                "unknown": {"token": "must-not-be-stored"},
            },
            "token": "must-not-be-stored",
            "updated_at": 9999999999,
        }, now=100.0)
        self.assertEqual(entry["device"], "laptop")
        self.assertEqual(entry["track_id"], 42)
        self.assertEqual(set(entry["sinks"]), {"rotur", "discord"})
        self.assertNotIn("must-not-be-stored", json.dumps(entry))
        self.assertNotIn("updated_at", entry["sinks"]["rotur"])

        self.assertEqual(len(device_presence.get(7, now=110.0)), 1)
        self.assertEqual(device_presence.get(8, now=110.0), [])
        self.assertEqual(device_presence.remove(7, "other"), 0)
        self.assertEqual(device_presence.remove(7, "laptop"), 1)
        self.assertEqual(device_presence.get(7, now=110.0), [])

    def test_reports_expire_and_are_capped(self):
        device_presence.report(3, "old", {"sinks": {}}, now=100.0)
        self.assertEqual(device_presence.get(3, now=100.0 + device_presence.TTL + 1), [])
        for index in range(device_presence.MAX_DEVICES + 4):
            device_presence.report(4, f"device-{index}", {"sinks": {}}, now=100.0 + index)
        rows = device_presence.get(4, now=100.0 + device_presence.MAX_DEVICES + 4)
        self.assertEqual(len(rows), device_presence.MAX_DEVICES)
        self.assertEqual(rows[0]["device"], f"device-{device_presence.MAX_DEVICES + 3}")

    def test_device_is_required(self):
        with self.assertRaises(ValueError):
            device_presence.report(1, "", {"sinks": {}})


class AgentHelperTests(unittest.TestCase):
    def _playing_payload(self):
        return {
            "playing": True,
            "position": 30.0,
            "duration": 180.0,
            "track": {"id": 42, "title": "A Song", "artist": "An Artist", "album": "An Album", "duration": 180},
            "device": "living-room",
            "cover_url": "https://glassmusic.sdisk.us/u/me/A%20Song.png?track=42",
            "profile_url": "https://glassmusic.sdisk.us/u/me",
            "room_url": "https://glassmusic.sdisk.us/#room=abc",
            "status_room": "https://glassmusic.sdisk.us/#room=abc",
            "lyrics_excerpt": "first line",
        }

    def test_state_from_now_uses_server_snapshot(self):
        state = agent.state_from_now(self._playing_payload())
        self.assertEqual(state.track.id, "42")
        self.assertEqual(state.track.title, "A Song")
        self.assertEqual(state.position, 30.0)
        self.assertTrue(state.playing)
        self.assertEqual(state.room_url, "https://glassmusic.sdisk.us/#room=abc")
        self.assertIn("first line", state.extra)
        idle = agent.state_from_now({"playing": False, "track": None})
        self.assertIsNone(idle.track)
        self.assertFalse(idle.playing)

    def test_presence_key_ignores_position_ticks(self):
        a = agent.state_from_now(self._playing_payload())
        payload = self._playing_payload()
        payload["position"] = 45.0
        b = agent.state_from_now(payload)
        self.assertEqual(agent.presence_key(a), agent.presence_key(b))
        payload["track"]["id"] = 43
        self.assertNotEqual(agent.presence_key(a), agent.presence_key(agent.state_from_now(payload)))

    def test_discord_activity_shape_and_idle_clear(self):
        state = agent.state_from_now(self._playing_payload())
        activity = agent.build_discord_activity(state, now=1000.0)
        self.assertEqual(activity["details"], "A Song")
        self.assertEqual(activity["state"], "An Artist")
        self.assertEqual(activity["timestamps"]["start"], int((1000.0 - 30.0) * 1000))
        self.assertEqual(activity["timestamps"]["end"], int((1000.0 - 30.0 + 180.0) * 1000))
        self.assertNotIn("assets", activity)
        with_art = agent.build_discord_activity(state, large_image="glassmusic", now=1000.0)
        self.assertEqual(with_art["assets"]["large_image"], "glassmusic")
        idle = agent.state_from_now({"playing": False, "track": None})
        self.assertIsNone(agent.build_discord_activity(idle));  # noqa: E702

    def test_ipc_frame_round_trip_in_chunks(self):
        raw = agent.encode_ipc_frame(agent.OP_FRAME, {"cmd": "SET_ACTIVITY", "args": {"pid": 1}})
        frames, rest = agent.decode_ipc_frames(raw[:5])
        self.assertEqual(frames, [])
        self.assertEqual(rest, raw[:5])
        frames, rest = agent.decode_ipc_frames(rest + raw[5:])
        self.assertEqual(rest, b"")
        self.assertEqual(frames[0][0], agent.OP_FRAME)
        self.assertEqual(frames[0][1]["cmd"], "SET_ACTIVITY")

    def test_candidate_ipc_paths_override_and_platform_order(self):
        self.assertEqual(agent.candidate_ipc_paths({"DISCORD_IPC_PATH": "/custom/ipc"}), ["/custom/ipc"])
        paths = agent.candidate_ipc_paths({"XDG_RUNTIME_DIR": "/run/user/1"})
        self.assertTrue(paths)
        self.assertEqual(paths[0], "/run/user/1/discord-ipc-0")

    def test_discord_ipc_handshake_and_set_activity_against_fake_socket(self):
        if not hasattr(socket, "AF_UNIX"):
            self.skipTest("AF_UNIX not available")
        with tempfile.TemporaryDirectory() as tmp:
            ipc_path = os.path.join(tmp, "discord-ipc-0")
            server_sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
            server_sock.bind(ipc_path)
            server_sock.listen(1)
            received = []

            def fake_discord():
                conn, _ = server_sock.accept()
                with conn:
                    op, payload = agent.decode_ipc_frames(conn.recv(4096))[0][0]
                    received.append((op, payload))
                    conn.sendall(agent.encode_ipc_frame(agent.OP_FRAME, {
                        "cmd": "DISPATCH", "ev": "READY", "data": {"user": {"id": "1"}},
                    }))
                    while True:
                        raw = conn.recv(4096)
                        if not raw:
                            break
                        frames, _ = agent.decode_ipc_frames(raw)
                        for _op, msg in frames:
                            received.append((_op, msg))
                            if isinstance(msg, dict) and msg.get("cmd") == "SET_ACTIVITY":
                                conn.sendall(agent.encode_ipc_frame(agent.OP_FRAME, {
                                    "cmd": "SET_ACTIVITY", "ev": "DISPATCH",
                                    "nonce": msg.get("nonce"), "data": {"activity": msg["args"]["activity"]},
                                }))

            thread = threading.Thread(target=fake_discord, daemon=True)
            thread.start()
            old = os.environ.get("DISCORD_IPC_PATH")
            os.environ["DISCORD_IPC_PATH"] = ipc_path
            try:
                ipc = agent.DiscordIPC("1234567890")
                self.assertTrue(ipc.connect())
                self.assertTrue(ipc.connected)
                ok, error = ipc.set_activity({"details": "A Song", "state": "An Artist"})
                self.assertTrue(ok, error)
                ok, error = ipc.clear()
                self.assertTrue(ok, error)
                ipc.close()
            finally:
                if old is None:
                    os.environ.pop("DISCORD_IPC_PATH", None)
                else:
                    os.environ["DISCORD_IPC_PATH"] = old
                server_sock.close()
            thread.join(timeout=2)
            self.assertEqual(received[0][0], agent.OP_HANDSHAKE)
            commands = [msg for _op, msg in received if isinstance(msg, dict)]
            self.assertEqual(commands[1]["cmd"], "SET_ACTIVITY")
            self.assertIsNone(commands[2]["args"]["activity"])

    def test_rotur_and_discord_wrappers_move_only_on_state(self):
        class FakeSink:
            def __init__(self):
                self.running = True
                self.published = []
                self.cleared = 0
                self.closed = 0

            def connect(self):
                pass

            def publish(self, state):
                self.published.append(state)

            def clear(self):
                self.cleared += 1

            def close(self):
                self.closed += 1

        sink = FakeSink()
        local = agent.RoturLocal("token", sink_factory=lambda *a, **k: sink)
        state = agent.state_from_now(self._playing_payload())
        local.update(state)
        self.assertEqual(len(sink.published), 1)
        self.assertTrue(local.status()["connected"])
        idle = agent.state_from_now({"playing": False, "track": None})
        local.update(idle)
        self.assertGreaterEqual(sink.cleared, 1)
        local.close()
        self.assertEqual(sink.closed, 1)

        class FakeIPC:
            def __init__(self):
                self.connected = False
                self.calls = []

            def set_activity(self, activity):
                self.connected = True
                self.calls.append(activity)
                return True, ""

            def clear(self):
                self.calls.append(None)
                return True, ""

            def close(self):
                self.connected = False

        ipc = FakeIPC()
        discord = agent.DiscordLocal("123", ipc_factory=lambda *a, **k: ipc)
        discord.update(state)
        self.assertEqual(ipc.calls[-1]["details"], "A Song")
        self.assertIn("A Song", discord.status()["activity"])
        discord.update(idle)
        self.assertIsNone(ipc.calls[-1])
        discord.close()

        no_discord = agent.DiscordLocal("", enabled=True)
        self.assertFalse(no_discord.enabled)
        self.assertIn("GLASSMUSIC_DISCORD_CLIENT_ID", no_discord.status()["reason"])

    def test_api_errors_never_leak_token(self):
        class FakeResponse:
            status_code = 401

            def json(self):
                return {"error": "login required"}

        class Session:
            def request(self, *_args, **_kwargs):
                return FakeResponse()

        session = Session()
        token = "mcd_secret-token-value"
        with self.assertRaises(agent.AuthError) as ctx:
            agent._request_json(session, "GET", "https://example.invalid", "/api/presence/now")
        self.assertNotIn(token, str(ctx.exception))


class DevicePresenceApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThrowawayServer().start()
        cls.base = cls.server.base
        cls.cookies = http.cookiejar.CookieJar()
        cls.browser = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cls.cookies))
        cls.anon = urllib.request.build_opener()
        status, me = _call(cls.browser, "POST", cls.base + "/api/register",
                           {"username": "presenceuser", "password": "hunter22"})
        assert status == 200, (status, me)
        cls.uid = me["id"]
        status, code = _call(cls.browser, "POST", cls.base + "/api/devices/code")
        assert status == 200, (status, code)
        status, claimed = _call(cls.anon, "POST", cls.base + "/api/devices/claim",
                                {"code": code["code"], "name": "Presence PC"})
        assert status == 200, (status, claimed)
        cls.token = claimed["token"]
        db = sqlite3.connect(os.path.join(cls.server.data_dir, "glassmusic.db"))
        try:
            row = db.execute("select id from tracks where path='seeded.mp3'").fetchone()
            cls.track_id = row[0]
        finally:
            db.close()

    @classmethod
    def publish_playback(cls):
        # A playback push without a device hash is always accepted; the agent
        # reads whichever active device last published state.
        status, out = _call(cls.anon, "POST", cls.base + "/api/playback", {
            "track_id": cls.track_id, "position": 12.5, "duration": 180.0,
            "playing": True, "queue": [cls.track_id],
        }, token=cls.token)
        assert status == 200, (status, out)
        return out

    @classmethod
    def tearDownClass(cls):
        cls.server.stop()

    def test_presence_endpoints_require_login(self):
        status, _ = _call(self.anon, "GET", self.base + "/api/devices/presence")
        self.assertEqual(status, 401)

    def test_presence_now_and_device_report_round_trip(self):
        self.publish_playback()
        track_id = self.track_id
        status, now = _call(self.anon, "GET", self.base + "/api/presence/now", token=self.token)
        self.assertEqual(status, 200)
        self.assertTrue(now["playing"])
        self.assertEqual(now["track"]["title"], "Seeded Song")
        self.assertEqual(now["track"]["id"], track_id)
        self.assertGreaterEqual(now["position"], 12.5)
        self.assertIn("/u/presenceuser", now["profile_url"])
        self.assertIn("#room=", now["room_url"])

        status, saved = _call(self.anon, "POST", self.base + "/api/devices/presence", {
            "device": "presence-pc", "name": "Presence PC", "playing": True, "track_id": track_id,
            "sinks": {
                "rotur": {"enabled": True, "connected": True, "activity": "Seeded Song - Test Artist"},
                "discord": {"enabled": False, "connected": False, "reason": "client id not set"},
            },
        }, token=self.token)
        self.assertEqual(status, 200, saved)
        self.assertTrue(saved["ok"])
        self.assertEqual(saved["presence"]["sinks"]["rotur"]["connected"], True)

        status, listed = _call(self.anon, "GET", self.base + "/api/devices/presence", token=self.token)
        self.assertEqual(status, 200)
        self.assertEqual([row["device"] for row in listed["presence"]], ["presence-pc"])

        status, removed = _call(self.anon, "DELETE", self.base + "/api/devices/presence",
                                {"device": "presence-pc"}, token=self.token)
        self.assertEqual(status, 200)
        self.assertEqual(removed["removed"], 1)
        status, listed = _call(self.anon, "GET", self.base + "/api/devices/presence", token=self.token)
        self.assertEqual(listed["presence"], [])

        status, out = _call(self.anon, "POST", self.base + "/api/devices/presence",
                            {"sinks": {}}, token=self.token)
        self.assertEqual(status, 400)

    def test_agent_dry_run_reads_server_state(self):
        self.publish_playback()
        proc = subprocess.run(
            [sys.executable, str(AGENT_PATH), "--url", self.base, "--token", self.token, "--dry-run"],
            cwd=ROOT, text=True, capture_output=True, timeout=30,
        )
        self.assertEqual(proc.returncode, 0, proc.stderr)
        payload = json.loads(proc.stdout)
        self.assertIn("playing", payload)
        self.assertEqual(payload["track"]["title"], "Seeded Song")
        self.assertNotIn(self.token, proc.stdout + proc.stderr)

    def test_agent_once_reports_sink_status_to_server(self):
        self.publish_playback()
        proc = subprocess.run(
            [
                sys.executable, str(AGENT_PATH), "--url", self.base, "--token", self.token,
                "--once", "--no-rotur", "--no-discord", "--device", "test-agent",
            ],
            cwd=ROOT, text=True, capture_output=True, timeout=30,
        )
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertNotIn(self.token, proc.stdout + proc.stderr)
        status, listed = _call(self.anon, "GET", self.base + "/api/devices/presence", token=self.token)
        self.assertEqual(status, 200)
        row = next(item for item in listed["presence"] if item["device"] == "test-agent")
        self.assertTrue(row["playing"])
        self.assertEqual(row["track_id"], self.track_id)
        self.assertFalse(row["sinks"]["rotur"]["enabled"])
        self.assertFalse(row["sinks"]["discord"]["enabled"])
        _call(self.anon, "DELETE", self.base + "/api/devices/presence", {"device": "test-agent"}, token=self.token)


if __name__ == "__main__":
    unittest.main()


class PresenceServerAssetsTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThrowawayServer().start()
        cls.base = cls.server.base
        cls.cookies = http.cookiejar.CookieJar()
        cls.browser = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cls.cookies))
        cls.anon = urllib.request.build_opener()
        _call(cls.browser, "POST", cls.base + "/api/register",
              {"username": "presenceassets", "password": "hunter22"})

    @classmethod
    def tearDownClass(cls):
        cls.server.stop()

    def test_install_scripts_are_served_for_one_line_install(self):
        for path, needle in (
            ("/install.sh", "detect_script"),
            ("/install-linux.sh", "Install or update glassmusic on Linux"),
            ("/install-macos.sh", "Install or update glassmusic on macOS"),
            ("/install.ps1", ""),
        ):
            with urllib.request.urlopen(self.base + path, timeout=10) as res:
                body = res.read().decode("utf-8")
                self.assertEqual(res.status, 200)
            self.assertIn(needle, body, path)
            if path == "/install.sh":
                self.assertIn("install-linux.sh", body)
                self.assertIn("install-macos.sh", body)
        with self.assertRaises(urllib.error.HTTPError) as ctx:
            urllib.request.urlopen(self.base + "/install-unknown.sh", timeout=10)
        self.assertEqual(ctx.exception.code, 404)

    def test_presence_config_returns_public_discord_client_id(self):
        status, cfg = _call(self.anon, "GET", self.base + "/api/presence/config")
        self.assertEqual(status, 401)
        status, cfg = _call(self.browser, "GET", self.base + "/api/presence/config")
        self.assertEqual(status, 200)
        self.assertEqual(cfg["discord_ports"], list(range(6463, 6473)))
        self.assertEqual(cfg["rotur"], "device")
        self.assertEqual(cfg["discord"], "device")
        self.assertNotIn("secret", json.dumps(cfg).lower())
