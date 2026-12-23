"""Offline coverage for followed artists/playlists and the 4-hour checker.

Everything runs against an in-memory SQLite database built from the real
schema. Remote playlist reads are injected, so no test touches the network.
"""
import os
import sqlite3
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "src"))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import database  # noqa: E402
import follows  # noqa: E402
from artists import index_track  # noqa: E402

NOON = 1_800_000_000.0
FOUR_HOURS = 4 * 60 * 60


def make_db():
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    conn.executescript(database.SCHEMA)
    conn.execute("insert into users(id, username, pw) values(1, 'listener', 'x')")
    conn.execute("insert into users(id, username, pw) values(2, 'other', 'x')")
    conn.commit()
    return conn


def add_track(conn, tid, title, artist, added=NOON - 10_000, yt_id=None):
    conn.execute(
        """insert into tracks(id, title, artist, album, track_no, genre, year,
                              duration, added, path, yt_id)
           values(?,?,?,?,0,'', '', 180, ?, ?, ?)""",
        (tid, title, artist, title, added, f"{title}.mp3", yt_id),
    )
    index_track(conn, tid, artist, title)
    conn.commit()


def add_playlist(conn, pid, name, uid=1):
    conn.execute(
        "insert into playlists(id, user_id, name, created) values(?,?,?,?)",
        (pid, uid, name, NOON),
    )
    conn.commit()


def add_to_playlist(conn, pid, tid, pos=0):
    conn.execute(
        "insert or ignore into playlist_tracks(playlist_id, track_id, pos) values(?,?,?)",
        (pid, tid, pos),
    )
    conn.commit()


def get_follow(conn, follow_id):
    return conn.execute("select * from follows where id=?", (follow_id,)).fetchone()


def fake_listing(videos):
    def listing(_url):
        return [
            {"item_key": "yt:" + vid, "title": f"Video {vid}", "artist": "Channel",
             "url": "https://www.youtube.com/watch?v=" + vid, "track_id": None}
            for vid in videos
        ]
    return listing


class ArtistFollowTests(unittest.TestCase):
    def setUp(self):
        self.conn = make_db()
        add_track(self.conn, 1, "Old Song", "Aster", added=NOON - 100)
        self.follow, created = follows.create_follow(
            self.conn, 1, "artist", *follows.artist_follow(self.conn, "  aster "))
        self.assertTrue(created)

    def test_unknown_artist_is_rejected(self):
        self.assertIsNone(follows.artist_follow(self.conn, "Nobody At All"))

    def test_first_check_baselines_without_updates(self):
        self.assertEqual(follows.check_follow(self.conn, self.follow, now=NOON), 0)
        row = get_follow(self.conn, self.follow["id"])
        self.assertEqual(row["last_checked"], NOON)
        self.assertEqual(row["baseline"], 1)
        self.assertIn("t1", row["state"])
        self.assertEqual(follows.unseen_count(self.conn, 1), 0)

    def test_new_track_is_reported_once_and_scoped_to_its_owner(self):
        follows.check_follow(self.conn, self.follow, now=NOON)
        add_track(self.conn, 2, "New Song", "Aster", added=NOON + 5)
        self.assertEqual(
            follows.check_follow(self.conn, get_follow(self.conn, self.follow["id"]),
                                 now=NOON + FOUR_HOURS), 1)
        rows = self.conn.execute(
            "select * from follow_updates where user_id=1").fetchall()
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["title"], "New Song")
        self.assertEqual(rows[0]["track_id"], 2)
        self.assertEqual(rows[0]["kind"], "artist")
        self.assertEqual(follows.unseen_count(self.conn, 1), 1)
        self.assertEqual(follows.unseen_count(self.conn, 2), 0)
        # A second pass over the same state reports nothing new.
        self.assertEqual(
            follows.check_follow(self.conn, get_follow(self.conn, self.follow["id"]),
                                 now=NOON + 2 * FOUR_HOURS), 0)


class PlaylistFollowTests(unittest.TestCase):
    def setUp(self):
        self.conn = make_db()
        add_track(self.conn, 1, "First", "Aster")
        add_track(self.conn, 2, "Second", "Birch")
        add_playlist(self.conn, 7, "Chill")
        add_to_playlist(self.conn, 7, 1, 0)
        self.follow, _ = follows.create_follow(
            self.conn, 1, "playlist", "Chill",
            follows.local_playlist_key(7), source_url="playlist:7")

    def test_membership_added_after_baseline_is_new(self):
        follows.check_follow(self.conn, self.follow, now=NOON)
        add_to_playlist(self.conn, 7, 2, 1)
        row = get_follow(self.conn, self.follow["id"])
        self.assertEqual(follows.check_follow(self.conn, row, now=NOON + 1), 1)
        update = self.conn.execute("select * from follow_updates").fetchone()
        self.assertEqual(update["title"], "Second")
        self.assertEqual(update["track_id"], 2)

    def test_removed_track_does_not_get_reported(self):
        follows.check_follow(self.conn, self.follow, now=NOON)
        self.conn.execute("delete from playlist_tracks where playlist_id=7")
        self.conn.commit()
        row = get_follow(self.conn, self.follow["id"])
        self.assertEqual(follows.check_follow(self.conn, row, now=NOON + 1), 0)


class RemotePlaylistTests(unittest.TestCase):
    URL = "https://www.youtube.com/playlist?list=PL1234567890abcdef"

    def setUp(self):
        self.conn = make_db()
        list_id = follows.parse_playlist_url(self.URL)
        self.follow, _ = follows.create_follow(
            self.conn, 1, "playlist", follows.playlist_url(list_id),
            "yt:" + list_id, source_url=follows.playlist_url(list_id))

    def test_url_validation(self):
        self.assertEqual(follows.parse_playlist_url(self.URL), "PL1234567890abcdef")
        for bad in ("http://www.youtube.com/playlist?list=PL1234567890abcdef",
                    "https://example.com/playlist?list=PL1234567890abcdef",
                    "https://www.youtube.com/watch?v=abcdefghijk",
                    ""):
            with self.assertRaises(ValueError):
                follows.parse_playlist_url(bad)

    def test_first_read_baselines_then_new_video_is_reported(self):
        self.assertEqual(follows.check_follow(
            self.conn, self.follow, now=NOON, listing=fake_listing(["aaa", "bbb"])), 0)
        row = get_follow(self.conn, self.follow["id"])
        self.assertEqual(follows.check_follow(
            self.conn, row, now=NOON + FOUR_HOURS,
            listing=fake_listing(["ccc", "aaa", "bbb"])), 1)
        update = self.conn.execute("select * from follow_updates").fetchone()
        self.assertEqual(update["item_key"], "yt:ccc")
        self.assertEqual(update["url"], "https://www.youtube.com/watch?v=ccc")

    def test_video_already_in_library_is_linked_to_its_track(self):
        add_track(self.conn, 5, "Downloaded", "Aster", yt_id="zzz")
        follows.check_follow(self.conn, self.follow, now=NOON,
                             listing=fake_listing(["aaa"]))
        row = get_follow(self.conn, self.follow["id"])
        follows.check_follow(self.conn, row, now=NOON + 1,
                             listing=fake_listing(["aaa", "zzz"]))
        update = self.conn.execute("select * from follow_updates").fetchone()
        self.assertEqual(update["item_key"], "yt:zzz")
        self.assertEqual(update["track_id"], 5)

    def test_failed_first_read_still_baselines_when_it_recovers(self):
        def broken(_url):
            raise RuntimeError("network down")

        follows.check_follow(self.conn, self.follow, now=NOON, listing=broken)
        row = get_follow(self.conn, self.follow["id"])
        self.assertIn("network down", row["last_error"])
        self.assertEqual(row["baseline"], 0)
        self.assertEqual(follows.check_follow(
            self.conn, row, now=NOON + FOUR_HOURS,
            listing=fake_listing(["aaa", "bbb"])), 0)
        row = get_follow(self.conn, self.follow["id"])
        self.assertEqual(row["last_error"], "")
        self.assertEqual(follows.check_follow(
            self.conn, row, now=NOON + 2 * FOUR_HOURS,
            listing=fake_listing(["aaa", "bbb", "ccc"])), 1)


class ChannelFollowTests(unittest.TestCase):
    CHANNEL = "https://www.youtube.com/@asterband"

    def setUp(self):
        self.conn = make_db()
        kind, channel = follows.parse_youtube_target(self.CHANNEL)
        self.assertEqual(kind, "channel")
        self.follow, created = follows.create_follow(
            self.conn, 1, "playlist", channel,
            follows.channel_key(channel), source_url=channel)
        self.assertTrue(created)

    def test_channel_urls_are_normalised_and_validated(self):
        self.assertEqual(follows.parse_youtube_target(self.CHANNEL),
                         ("channel", self.CHANNEL))
        for url in ("https://www.youtube.com/@asterband/videos",
                    "https://m.youtube.com/@asterband",
                    "https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv",
                    "https://www.youtube.com/c/asterband"):
            kind, value = follows.parse_youtube_target(url)
            self.assertEqual(kind, "channel")
            self.assertTrue(value.startswith("https://www.youtube.com/"))
        for bad in ("http://www.youtube.com/@asterband",
                    "https://example.com/@asterband",
                    "https://www.youtube.com/watch?v=abcdefghijk",
                    "https://www.youtube.com/",
                    ""):
            with self.assertRaises(ValueError):
                follows.parse_youtube_target(bad)
        # Playlists still parse, and playlist-only parsing rejects channels.
        self.assertEqual(
            follows.parse_youtube_target(
                "https://www.youtube.com/playlist?list=PL1234567890abcdef"),
            ("list", "PL1234567890abcdef"))
        with self.assertRaises(ValueError):
            follows.parse_playlist_url(self.CHANNEL)

    def test_new_channel_upload_is_reported_once(self):
        self.assertEqual(follows.check_follow(
            self.conn, self.follow, now=NOON,
            listing=fake_listing(["one", "two"])), 0)
        row = get_follow(self.conn, self.follow["id"])
        self.assertEqual(follows.check_follow(
            self.conn, row, now=NOON + FOUR_HOURS,
            listing=fake_listing(["three", "one", "two"])), 1)
        update = self.conn.execute("select * from follow_updates").fetchone()
        self.assertEqual(update["item_key"], "yt:three")
        self.assertEqual(update["url"], "https://www.youtube.com/watch?v=three")
        self.assertEqual(update["kind"], "playlist")


class ScheduleTests(unittest.TestCase):
    def test_default_interval_is_four_hours(self):
        old = os.environ.pop("GLASSMUSIC_FOLLOW_CHECK_SECONDS", None)
        try:
            self.assertEqual(follows.check_interval(), FOUR_HOURS)
            os.environ["GLASSMUSIC_FOLLOW_CHECK_SECONDS"] = "7"
            self.assertEqual(follows.check_interval(), 60.0)
        finally:
            os.environ.pop("GLASSMUSIC_FOLLOW_CHECK_SECONDS", None)
            if old is not None:
                os.environ["GLASSMUSIC_FOLLOW_CHECK_SECONDS"] = old

    def test_due_boundary(self):
        follow = {"last_checked": NOON}
        self.assertFalse(follows.is_due(follow, NOON + FOUR_HOURS - 1, FOUR_HOURS))
        self.assertTrue(follows.is_due(follow, NOON + FOUR_HOURS, FOUR_HOURS))
        self.assertTrue(follows.is_due({"last_checked": 0}, NOON, FOUR_HOURS))

    def test_check_due_only_runs_stale_follows(self):
        conn = make_db()
        add_track(conn, 1, "Old", "Aster")
        fresh, _ = follows.create_follow(
            conn, 1, "artist", "Aster", "aster")
        stale, _ = follows.create_follow(
            conn, 2, "artist", "Aster", "aster")
        conn.execute("update follows set last_checked=?, baseline=1 where id=?",
                     (NOON - 3 * 60 * 60, fresh["id"]))
        conn.execute("update follows set last_checked=0 where id=?", (stale["id"],))
        conn.commit()
        self.assertEqual(follows.check_due(conn, now=NOON), 0)
        rows = conn.execute("select id, last_checked, baseline from follows").fetchall()
        by_id = {r["id"]: r for r in rows}
        self.assertEqual(by_id[fresh["id"]]["last_checked"], NOON - 3 * 60 * 60)
        self.assertEqual(by_id[stale["id"]]["last_checked"], NOON)
        self.assertEqual(by_id[stale["id"]]["baseline"], 1)


class FollowsApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from fixture_server import ThrowawayServer
        cls.server = ThrowawayServer().start()

    @classmethod
    def tearDownClass(cls):
        cls.server.stop()

    def setUp(self):
        import http.cookiejar
        import urllib.request
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(
            urllib.request.HTTPCookieProcessor(self.jar))

    def call(self, path, payload=None, method=None):
        import json
        import urllib.error
        import urllib.request
        data = json.dumps(payload).encode() if payload is not None else None
        req = urllib.request.Request(
            self.server.base + path, data=data,
            headers={"Content-Type": "application/json"} if data else {},
            method=method or ("POST" if data is not None else "GET"),
        )
        try:
            with self.opener.open(req, timeout=15) as res:
                return res.status, json.loads(res.read() or b"{}")
        except urllib.error.HTTPError as exc:
            body = exc.read()
            try:
                body = json.loads(body or b"{}")
            except ValueError:
                pass
            exc.close()
            return exc.code, body

    def test_follows_round_trip(self):
        status, _ = self.call("/api/follows")
        self.assertEqual(status, 401)
        status, data = self.call("/api/register", {
            "username": "follower", "password": "secret1"})
        self.assertEqual(status, 200, data)

        status, data = self.call("/api/follows")
        self.assertEqual(status, 200, data)
        self.assertEqual(data["follows"], [])
        self.assertEqual(data["check_seconds"], 4 * 60 * 60)

        status, data = self.call("/api/follows", {
            "kind": "artist", "name": "Test Artist"})
        self.assertEqual(status, 200, data)
        self.assertTrue(data["created"])
        follow_id = data["follow"]["id"]
        self.assertEqual(data["follow"]["kind"], "artist")

        status, data = self.call("/api/follows", {
            "kind": "artist", "name": "Test Artist"})
        self.assertEqual(status, 200, data)
        self.assertFalse(data["created"])

        status, data = self.call("/api/follows", {
            "kind": "artist", "name": "Nobody At All"})
        self.assertEqual(status, 404, data)
        status, data = self.call("/api/follows", {
            "kind": "playlist", "url": "http://example.com/playlist?list=PLxyz"})
        self.assertEqual(status, 400, data)
        status, data = self.call("/api/follows", {"kind": "playlist", "playlist_id": 999})
        self.assertEqual(status, 404, data)

        status, data = self.call("/api/follows/updates")
        self.assertEqual(status, 200, data)
        self.assertEqual(data["updates"], [])
        status, data = self.call("/api/follows/updates/read", {})
        self.assertEqual(status, 200, data)

        # A YouTube channel follows exactly like a playlist.
        status, data = self.call("/api/follows", {
            "kind": "playlist", "url": "https://www.youtube.com/@e2e-channel"})
        self.assertEqual(status, 200, data)
        channel_id = data["follow"]["id"]
        status, data = self.call("/api/follows/updates/9999/request", {})
        self.assertEqual(status, 404, data)

        status, data = self.call("/api/follows/%d" % channel_id, method="DELETE")
        self.assertEqual(status, 200, data)
        status, data = self.call("/api/follows/%d" % follow_id, method="DELETE")
        self.assertEqual(status, 200, data)
        status, data = self.call("/api/follows/%d" % follow_id, method="DELETE")
        self.assertEqual(status, 404, data)


if __name__ == "__main__":
    unittest.main()
