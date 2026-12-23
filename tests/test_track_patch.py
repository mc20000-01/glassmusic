"""Admin-only track metadata edits: YouTube video id and explicit flag."""
import http.cookiejar
import json
import os
import sys
import unittest
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from fixture_server import ThrowawayServer  # noqa: E402


class TrackPatchTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThrowawayServer().start()
        cls.jar = http.cookiejar.CookieJar()
        cls.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cls.jar))
        status, cls.admin = cls.call("/api/register", {"username": "editor", "password": "secret1"})
        assert status == 200 and cls.admin["is_admin"], cls.admin
        status, found = cls.call("/api/tracks")
        assert status == 200 and found["tracks"], found
        cls.tid = found["tracks"][0]["id"]

    @classmethod
    def tearDownClass(cls):
        cls.server.stop()

    @classmethod
    def call(cls, path, payload=None, method=None, opener=None):
        data = json.dumps(payload).encode() if payload is not None else None
        req = urllib.request.Request(
            cls.server.base + path, data=data,
            headers={"Content-Type": "application/json"} if data else {},
            method=method or ("POST" if data is not None else "GET"),
        )
        try:
            with (opener or cls.opener).open(req, timeout=15) as res:
                return res.status, json.loads(res.read() or b"{}")
        except urllib.error.HTTPError as exc:
            body = json.loads(exc.read() or b"{}")
            exc.close()
            return exc.code, body

    def test_01_get_one_track(self):
        status, data = self.call(f"/api/tracks/{self.tid}")
        self.assertEqual(status, 200, data)
        self.assertEqual(data["id"], self.tid)
        self.assertIn("yt_id", data)

    def test_02_admin_sets_yt_id_from_url_and_raw_id(self):
        status, data = self.call(
            f"/api/tracks/{self.tid}",
            {"yt_id": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"},
            "PATCH",
        )
        self.assertEqual(status, 200, data)
        self.assertEqual(data["yt_id"], "dQw4w9WgXcQ")

        status, one = self.call(f"/api/tracks/{self.tid}")
        self.assertEqual(status, 200, one)
        self.assertEqual(one["yt_id"], "dQw4w9WgXcQ")

        # A sidecar beside the file keeps the override across a rescan.
        side = os.path.join(self.server.music_dir, os.path.splitext("seeded.mp3")[0] + ".yt.json")
        with open(side, encoding="utf-8") as fh:
            self.assertEqual(json.load(fh)["id"], "dQw4w9WgXcQ")

        status, data = self.call(f"/api/tracks/{self.tid}", {"yt_id": "aaaaaaaaaaa"}, "PATCH")
        self.assertEqual(status, 200, data)
        self.assertEqual(data["yt_id"], "aaaaaaaaaaa")

    def test_03_invalid_yt_id_is_rejected_and_empty_clears(self):
        status, error = self.call(f"/api/tracks/{self.tid}", {"yt_id": "https://example.com/nope"}, "PATCH")
        self.assertEqual(status, 400, error)

        status, data = self.call(f"/api/tracks/{self.tid}", {"yt_id": ""}, "PATCH")
        self.assertEqual(status, 200, data)
        self.assertIsNone(data["yt_id"])

    def test_04_non_admin_and_anonymous_cannot_patch(self):
        jar = http.cookiejar.CookieJar()
        guest = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
        status, me = self.call("/api/register", {"username": "guest", "password": "secret1",
                                                 "invite": "test-invite"}, opener=guest)
        self.assertEqual(status, 200, me)
        self.assertFalse(me["is_admin"])
        status, error = self.call(f"/api/tracks/{self.tid}", {"yt_id": "aaaaaaaaaaa"},
                                  "PATCH", opener=guest)
        self.assertEqual(status, 403, error)

        status, error = self.call(f"/api/tracks/{self.tid}", {"yt_id": "aaaaaaaaaaa"},
                                  "PATCH", opener=urllib.request.build_opener())
        self.assertEqual(status, 401, error)


if __name__ == "__main__":
    unittest.main()
