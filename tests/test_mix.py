"""Offline tests for deterministic mix scoring and its read-only endpoint."""
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "src"))

from mix import MAX_SHARED, WEIGHTS, mix, score  # noqa: E402


def _track(tid, **fields):
    return {"id": tid, **fields}


class MixScoreTests(unittest.TestCase):
    def setUp(self):
        self.seed = _track(
            1, artist="Seed Artist", album="Seed Album", genre="Rock",
            yt_tags=["Chill", "Night Drive"], themes=["Night"],
        )

    def test_artist_outranks_all_lower_signals_combined(self):
        same_artist = _track(2, artist="Seed Artist")
        everything_else = _track(
            3, artist="Somebody Else", album="Seed Album", genre="Rock",
            yt_tags=["Chill", "Night Drive"], themes=["Night"],
        )
        self.assertGreater(score(self.seed, same_artist, {3: 50}),
                           score(self.seed, everything_else, {3: 50}))
        self.assertEqual([2, 3], [t["id"] for t in
                                  mix(self.seed, [everything_else, same_artist], {3: 50})])

    def test_tier_order_album_genre_tags_themes_playlist(self):
        album = _track(10, album="Seed Album")
        genre = _track(11, genre="rock")
        tags = _track(12, yt_tags=["chill", "night drive"])
        theme = _track(13, themes=["night"])
        playlist = _track(14)
        counts = {14: MAX_SHARED}

        scores = [score(self.seed, t, counts) for t in (album, genre, tags, theme, playlist)]
        self.assertEqual(sorted(scores, reverse=True), scores)
        self.assertEqual([10, 11, 12, 13, 14],
                         [t["id"] for t in mix(self.seed, [playlist, theme, tags, genre, album], counts)])

    def test_capped_lower_tiers_still_cannot_beat_artist(self):
        greedy = _track(
            20, album="Seed Album", genre="Rock",
            yt_tags=["Chill"] * 40, themes=["Night"] * 40,
        )
        self.assertLess(score(self.seed, greedy, {20: 100}), WEIGHTS["artist"])
        self.assertEqual([21, 20], [t["id"] for t in
                                    mix(self.seed, [greedy, _track(21, artist="seed artist")], {20: 100})])

    def test_json_strings_aliases_and_case_are_normalised(self):
        seed = _track(
            1, artist="DJ Seed", artists=["DJ Seed"], album="First Album",
            genre="Indie Pop", yt_tags='["Lo-Fi", "Rainy"]', themes="Calm, Night",
        )
        candidate = _track(
            2, artist="Other", artists=["dj seed", "Guest"], album="first album",
            genre="indie   pop", yt_tags='["lo-fi"]', themes=["NIGHT"],
        )
        self.assertEqual(
            WEIGHTS["artist"] + WEIGHTS["album"] + WEIGHTS["genre"] + WEIGHTS["tag"] + WEIGHTS["theme"],
            score(seed, candidate),
        )

    def test_id_tiebreak_is_stable_and_input_order_independent(self):
        candidates = [_track(9), _track(2), _track(5)]
        self.assertEqual([2, 5, 9], [t["id"] for t in mix(self.seed, candidates)])
        self.assertEqual([2, 5, 9], [t["id"] for t in mix(self.seed, list(reversed(candidates)))])
        self.assertEqual([2, 5], [t["id"] for t in mix(self.seed, candidates, limit=2)])

    def test_missing_fields_and_bad_counts_are_harmless(self):
        self.assertEqual(0, score({}, {}))
        self.assertEqual(0, score(self.seed, _track(3), {"3": "not-a-number"}))
        self.assertEqual([1], [t["id"] for t in mix(self.seed, [_track(1)])])
        self.assertEqual([], mix(self.seed, [_track(1)], limit=0))


class MixEndpointTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import glassmusic  # noqa: E402  (imports only after sys.path setup)
        from database import _db  # noqa: E402

        cls.app = glassmusic.app
        cls.app.config.update(TESTING=True)
        cls.uid = 987654321
        cls.paths = ["mix-test-seed.mp3", "mix-test-artist.mp3", "mix-test-album.mp3",
                     "mix-test-genre.mp3", "mix-test-co.mp3", "mix-test-plain.mp3"]
        cls.rows = [
            ("MixTestArtist", "MixTestSeedAlbum", "MixTestGenre"),
            ("MixTestArtist", "Other Album", ""),
            ("Other Artist", "MixTestSeedAlbum", ""),
            ("Other Artist", "Other Album", "MixTestGenre"),
            ("Other Artist", "Other Album", ""),
            ("Nobody", "Other Album", ""),
        ]
        with cls.app.app_context():
            c = _db()
            c.execute(
                "insert into users(id,username,pw,created,notes) values(?,?,?,?,?)",
                (cls.uid, "mix-test-user", "", 0, ""),
            )
            ids = []
            for path, (artist, album, genre) in zip(cls.paths, cls.rows):
                ids.append(c.execute(
                    "insert into tracks(path,title,artist,album,genre,added) values(?,?,?,?,?,?)",
                    (path, path, artist, album, genre, 0),
                ).lastrowid)
            (cls.seed_id, cls.artist_id, cls.album_id,
             cls.genre_id, cls.co_id, cls.plain_id) = ids
            pid = c.execute(
                "insert into playlists(user_id,name,created,system_kind) values(?,?,?,?)",
                (cls.uid, "Mix test playlist", 0, ""),
            ).lastrowid
            c.execute("insert into playlist_tracks values(?,?,?)", (pid, cls.seed_id, 0))
            c.execute("insert into playlist_tracks values(?,?,?)", (pid, cls.co_id, 1))
            c.commit()
            cls.playlist_id = pid

    @classmethod
    def tearDownClass(cls):
        from database import _db  # noqa: E402

        with cls.app.app_context():
            c = _db()
            c.execute("delete from playlist_tracks where playlist_id=?", (cls.playlist_id,))
            c.execute("delete from playlists where id=?", (cls.playlist_id,))
            c.executemany("delete from tracks where path=?", [(p,) for p in cls.paths])
            c.execute("delete from users where id=?", (cls.uid,))
            c.commit()

    def _client(self):
        client = self.app.test_client()
        with client.session_transaction() as sess:
            sess["uid"] = self.uid
        return client

    def test_mix_endpoint_is_deterministic_and_read_only(self):
        client = self._client()
        first = client.get(f"/api/mix/{self.seed_id}?limit=200")
        second = client.get(f"/api/mix/{self.seed_id}?limit=200")
        self.assertEqual(200, first.status_code)
        self.assertEqual(200, second.status_code)
        self.assertEqual(first.get_json(), second.get_json())
        all_ids = [row["id"] for row in first.get_json()["tracks"]]
        self.assertNotIn(self.seed_id, all_ids)
        self.assertEqual(
            [self.artist_id, self.album_id, self.genre_id, self.co_id],
            all_ids[:4],
        )

    def test_limit_and_unknown_seed(self):
        client = self._client()
        limited = client.get(f"/api/mix/{self.seed_id}?limit=2")
        self.assertEqual(2, len(limited.get_json()["tracks"]))
        self.assertEqual(404, client.get("/api/mix/99999999").status_code)

    def test_model_rank_route_is_gone(self):
        rules = {rule.rule for rule in self.app.url_map.iter_rules()}
        self.assertNotIn("/api/model/rank", rules)
        self.assertIn("/api/mix/<int:tid>", rules)


if __name__ == "__main__":
    unittest.main()
