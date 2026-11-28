"""Lyrics in status activities: toggles, excerpt and API payloads.

Everything here is offline: publishers are mocked and sink payloads are built
in-process. No Discord IPC, Rotur socket or lyrics lookup is attempted.

    .venv/bin/python -m unittest discover -s tests -v
"""
import atexit
import json
import os
import shutil
import sys
import tempfile
import unittest
import uuid
from unittest import mock

# Routes need the real schema. Only claim DATA_DIR when no earlier test module
# already did; the directory is removed at process exit, not on import.
_OWN_TMP = None
if not os.environ.get("DATA_DIR"):
    _OWN_TMP = tempfile.mkdtemp(prefix="mcm-status-lyrics-test-")
    os.environ["DATA_DIR"] = _OWN_TMP
    atexit.register(shutil.rmtree, _OWN_TMP, True)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "src"))

from flask import Flask, session  # noqa: E402

import database  # noqa: E402
import rotur  # noqa: E402
import status_lyrics  # noqa: E402
from auth import create_user  # noqa: E402
from music_activity.sinks.discord import DiscordSink  # noqa: E402
from music_activity.sinks.rotur import RoturSink  # noqa: E402
from routes import auth_routes  # noqa: E402

LONG_LINE = "A very long first lyric line that keeps going and going past the status excerpt limit"
LYRICS = (
    "[ar:Test Artist]\n[ti:Test Track]\n[00:00.00]\n"
    f"[00:12.34]{LONG_LINE}\n"
    "[00:20.00]A second line that must never appear\n"
)


class StatusLyricsHelperTest(unittest.TestCase):
    def test_excerpt_is_the_first_real_line_without_lrc_tags(self):
        text = status_lyrics.excerpt(LYRICS)
        self.assertTrue(text.startswith(LONG_LINE[:30]))
        self.assertNotIn("[", text)
        self.assertNotIn("Test Artist", text)
        self.assertNotIn("A second line", text)

    def test_excerpt_is_capped_and_empty_input_is_safe(self):
        text = status_lyrics.excerpt(LYRICS)
        self.assertLessEqual(len(text), status_lyrics.EXCERPT_LIMIT)
        self.assertEqual(text, LONG_LINE[:status_lyrics.EXCERPT_LIMIT])
        self.assertEqual(status_lyrics.excerpt("[ar:X]\n[00:01.00]"), "")
        self.assertEqual(status_lyrics.excerpt(None), "")

    def test_shared_key_is_a_fallback_and_per_sink_keys_win(self):
        self.assertFalse(status_lyrics.enabled({}, "rotur"))
        self.assertTrue(status_lyrics.enabled({"status_lyrics": True}, "rotur"))
        self.assertTrue(status_lyrics.enabled({"status_lyrics": True}, "discord"))
        settings = {"status_lyrics": True, "rotur_lyrics": False}
        self.assertFalse(status_lyrics.enabled(settings, "rotur"))
        self.assertTrue(status_lyrics.enabled(settings, "discord"))
        settings = {"status_lyrics": False, "discord_lyrics": True}
        self.assertTrue(status_lyrics.enabled(settings, "discord"))
        self.assertFalse(status_lyrics.enabled(settings, "rotur"))


class StatusLyricsPayloadTest(unittest.TestCase):
    def setUp(self):
        self.app = Flask(__name__)
        self.app.secret_key = "status-lyrics-test"
        self.app.register_blueprint(auth_routes.bp)
        database.init_db(self.app)
        with self.app.app_context():
            # Never delete shared fixture users: a protected test account may
            # be present, and other modules reuse the same DATA_DIR database.
            c = database._db()
            self.uid = create_user(c, f"lyrics{uuid.uuid4().hex[:8]}", "secret1")
            cur = c.execute(
                "insert into tracks(path,title,artist,album,duration,lyrics) "
                "values(?,?,?,?,?,?)",
                (f"/music/lyrics-{uuid.uuid4().hex[:8]}.flac",
                 "Test Track", "Test Artist", "Test Album", 215.5, LYRICS),
            )
            c.commit()
            self.track_id = cur.lastrowid

    def _settings(self, values):
        with self.app.app_context():
            c = database._db()
            c.execute(
                "insert into settings(user_id,data) values(?,?) "
                "on conflict(user_id) do update set data=excluded.data",
                (self.uid, json.dumps(values)),
            )
            c.commit()

    def _post(self, sink, body=None, uid=True):
        path = f"/api/auth/{sink}/activity"
        payload = {"track_id": self.track_id, "playing": True, "position": 12}
        payload.update(body or {})
        with self.app.test_request_context(path, method="POST", json=payload):
            if uid:
                session["uid"] = self.uid
            if sink == "rotur":
                with mock.patch.object(rotur, "push_activity", return_value=(True, "")) as push:
                    raw = auth_routes.rotur_activity()
                    state = push.call_args.args[1]
            else:
                with mock.patch.dict(os.environ, {"DISCORD_APP_ID": "1234567890"}), \
                        mock.patch("pypresence.utils.get_ipc_path", return_value="/tmp/discord-ipc-0"), \
                        mock.patch("routes.auth_routes.discord_presence.available", return_value=(True, "")), \
                        mock.patch.object(auth_routes.discord_presence, "publish",
                                          return_value=(True, "")) as publish:
                    raw = auth_routes.discord_activity_push()
                    state = publish.call_args.args[1]
        body_json, status = (raw if isinstance(raw, tuple) else (raw, raw.status_code))
        return body_json.get_json(), status, state

    def _discord_kwargs(self, state):
        calls = []

        class Rpc:
            def update(self, **kwargs):
                calls.append(kwargs)

        sink = DiscordSink("123", log=lambda _msg: None)
        sink._rpc = Rpc()
        sink._update(state)
        return calls[-1]

    def _rotur_status(self, state):
        return RoturSink("test").activity(state)["status"]

    def test_no_lyrics_when_toggle_is_off(self):
        self._settings({"theme": "violet"})
        for sink in ("rotur", "discord"):
            with self.subTest(sink=sink):
                body, status, state = self._post(sink)
                self.assertEqual(status, 200)
                self.assertNotIn("lyrics", body["activity"])
                self.assertEqual(body["activity"]["details"], "Test Track")
                self.assertNotIn("status_lyrics_excerpt", vars(state))
                if sink == "rotur":
                    self.assertNotIn(LONG_LINE[:30], self._rotur_status(state))
                else:
                    self.assertNotIn(LONG_LINE[:30], self._discord_kwargs(state)["details"])

    def test_lyrics_are_truncated_when_toggle_is_on(self):
        self._settings({"status_lyrics": True})
        expected = LONG_LINE[:status_lyrics.EXCERPT_LIMIT]
        for sink in ("rotur", "discord"):
            with self.subTest(sink=sink):
                body, status, state = self._post(sink)
                self.assertEqual(status, 200)
                self.assertEqual(body["activity"]["lyrics"], expected)
                self.assertLessEqual(len(body["activity"]["lyrics"]), 90)
                if sink == "rotur":
                    self.assertIn(expected, self._rotur_status(state))
                else:
                    self.assertIn(expected, self._discord_kwargs(state)["details"])
                    self.assertEqual(body["activity"]["state"], "Test Artist")

    def test_per_integration_keys_are_independent(self):
        self._settings({"rotur_lyrics": True, "discord_lyrics": False})
        _, _, rotur_state = self._post("rotur")
        _, _, discord_state = self._post("discord")
        self.assertIn(LONG_LINE[:30], self._rotur_status(rotur_state))
        self.assertNotIn(LONG_LINE[:30], self._discord_kwargs(discord_state)["details"])

    def test_status_settings_endpoint_persists_only_lyrics_keys(self):
        self._settings({"theme": "violet", "volume": 0.4})
        with self.app.test_request_context(
            "/api/auth/status/lyrics", method="POST",
            json={"rotur_lyrics": True, "discord_lyrics": False, "volume": 0.9},
        ):
            session["uid"] = self.uid
            body = auth_routes.status_lyrics_post().get_json()
        self.assertTrue(body["ok"])
        self.assertTrue(body["rotur_lyrics"])
        self.assertFalse(body["discord_lyrics"])
        self.assertTrue(body["effective"]["rotur"])
        with self.app.app_context():
            stored = status_lyrics.load(self.uid)
        self.assertEqual(stored["theme"], "violet")
        self.assertEqual(stored["volume"], 0.4)
        _, _, rotur_state = self._post("rotur")
        self.assertIn(LONG_LINE[:30], self._rotur_status(rotur_state))

    def test_status_settings_get_is_login_protected(self):
        with self.app.test_request_context("/api/auth/status/lyrics", method="GET"):
            raw = auth_routes.status_lyrics_get()
        self.assertEqual(raw[1], 401)


if __name__ == "__main__":
    unittest.main()
