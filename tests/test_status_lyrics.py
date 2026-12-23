"""Lyrics in Rotur status activities: toggles, excerpt and API payloads.

Everything here is offline: publishers are mocked and sink payloads are built
in-process. No Rotur socket or lyrics lookup is attempted.

    .venv/bin/python -m unittest discover -s tests -v
"""
import atexit
import json
import os
import shutil
import sys
import tempfile
import time
import unittest
import uuid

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
import status_lyrics  # noqa: E402
from auth import create_user  # noqa: E402
from routes import auth_routes, system_routes  # noqa: E402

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

    def test_shared_key_is_a_fallback_and_the_rotur_key_wins(self):
        self.assertFalse(status_lyrics.enabled({}, "rotur"))
        self.assertTrue(status_lyrics.enabled({"status_lyrics": True}, "rotur"))
        settings = {"status_lyrics": True, "rotur_lyrics": False}
        self.assertFalse(status_lyrics.enabled(settings, "rotur"))
        self.assertTrue(status_lyrics.enabled({"rotur_lyrics": True}, "rotur"))

    def test_only_the_rotur_sink_is_reported(self):
        self.assertEqual(status_lyrics.effective({"rotur_lyrics": True}), {"rotur": True})
        self.assertNotIn("discord", status_lyrics.effective({}))
        self.assertEqual(status_lyrics.SETTING_KEYS, ("status_lyrics", "rotur_lyrics"))


class StatusLyricsPayloadTest(unittest.TestCase):
    def setUp(self):
        self.app = Flask(__name__)
        self.app.secret_key = "status-lyrics-test"
        self.app.register_blueprint(auth_routes.bp)
        self.app.register_blueprint(system_routes.bp)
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
            c.execute(
                "insert into playback(user_id,track_id,position,duration,playing,queue,updated,device)"
                " values(?,?,?,?,?,?,?,?)",
                (self.uid, self.track_id, 12.0, 215.5, 1, "[]", time.time(), "test"),
            )
            c.commit()

    def _settings(self, values):
        with self.app.app_context():
            c = database._db()
            c.execute(
                "insert into settings(user_id,data) values(?,?) "
                "on conflict(user_id) do update set data=excluded.data",
                (self.uid, json.dumps(values)),
            )
            c.commit()

    def _now(self):
        with self.app.test_request_context("/api/presence/now", method="GET"):
            session["uid"] = self.uid
            raw = system_routes.presence_now()
        body = raw.get_json() if hasattr(raw, "get_json") else raw[0].get_json()
        status = raw.status_code if hasattr(raw, "status_code") else raw[1]
        return body, status

    def test_no_lyrics_when_toggle_is_off(self):
        self._settings({"theme": "violet"})
        body, status = self._now()
        self.assertEqual(status, 200)
        self.assertEqual(body["track"]["title"], "Test Track")
        self.assertEqual(body["lyrics_excerpt"], "")

    def test_lyrics_are_truncated_when_toggle_is_on(self):
        self._settings({"status_lyrics": True})
        expected = LONG_LINE[:status_lyrics.EXCERPT_LIMIT]
        body, status = self._now()
        self.assertEqual(status, 200)
        self.assertEqual(body["lyrics_excerpt"], expected)
        self.assertLessEqual(len(body["lyrics_excerpt"]), 90)

    def test_rotur_key_overrides_the_shared_key(self):
        self._settings({"status_lyrics": True, "rotur_lyrics": False})
        body, _ = self._now()
        self.assertEqual(body["lyrics_excerpt"], "")

        self._settings({"status_lyrics": False, "rotur_lyrics": True})
        body, _ = self._now()
        self.assertIn(LONG_LINE[:30], body["lyrics_excerpt"])

    def test_rotur_activity_endpoint_is_device_only(self):
        # Server-side Rotur publishing is gone; old clients get a clear 410.
        with self.app.test_request_context(
            "/api/auth/rotur/activity", method="POST",
            json={"track_id": self.track_id, "playing": True, "position": 1},
        ):
            session["uid"] = self.uid
            raw = auth_routes.rotur_activity()
        body, status = raw[0].get_json(), raw[1]
        self.assertEqual(status, 410)
        self.assertFalse(body["ok"])
        self.assertTrue(body["device_presence"])
        self.assertIn("glassmusic_presence.py", body["error"])

    def test_status_settings_endpoint_persists_only_lyrics_keys(self):
        self._settings({"theme": "violet", "volume": 0.4})
        with self.app.test_request_context(
            "/api/auth/status/lyrics", method="POST",
            json={"rotur_lyrics": True, "volume": 0.9},
        ):
            session["uid"] = self.uid
            body = auth_routes.status_lyrics_post().get_json()
        self.assertTrue(body["ok"])
        self.assertTrue(body["rotur_lyrics"])
        self.assertTrue(body["effective"]["rotur"])
        self.assertNotIn("discord_lyrics", body)
        with self.app.app_context():
            stored = status_lyrics.load(self.uid)
        self.assertEqual(stored["theme"], "violet")
        self.assertEqual(stored["volume"], 0.4)
        body, _ = self._now()
        self.assertIn(LONG_LINE[:30], body["lyrics_excerpt"])

    def test_status_settings_get_is_login_protected(self):
        with self.app.test_request_context("/api/auth/status/lyrics", method="GET"):
            raw = auth_routes.status_lyrics_get()
        self.assertEqual(raw[1], 401)


if __name__ == "__main__":
    unittest.main()
