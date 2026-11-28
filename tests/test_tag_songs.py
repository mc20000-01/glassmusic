"""Offline tests for tools/tag_songs.py: no model, no network, temp DB only."""
import contextlib
import io
import json
import os
import sqlite3
import struct
import sys
import tempfile
import unittest
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import tag_songs  # noqa: E402


class FakeBackend:
    """Deterministic injectable backend; records the context it was given."""

    name = "fake"

    def __init__(self, tags):
        self.tags = tags
        self.contexts = []

    def tag(self, context):
        self.contexts.append(dict(context))
        return list(self.tags)


class TaggerTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.music = os.path.join(self.tmp.name, "music")
        os.makedirs(self.music)
        self.db = os.path.join(self.tmp.name, "test.db")
        self.conn = sqlite3.connect(self.db)
        self.conn.row_factory = sqlite3.Row
        self.conn.executescript(
            "create table tracks(id integer primary key, path text, title text, "
            "artist text, album text, lyrics text, yt_tags text, themes text, "
            "genre text, year text)"
        )
        self.conn.executemany(
            "insert into tracks(id,path,title,artist,album,lyrics,yt_tags,themes,genre,year) "
            "values(?,?,?,?,?,?,?,?,?,?)",
            [
                (1, "song1.mp3", "Midnight Rain", "Artist A", "Album",
                 "i love you in the rain at night", None, None, "Indie Pop", "2019"),
                (2, "song2.mp3", "Already Tagged", "Artist B", "Album",
                 "", '["kept"]', '["oldtheme"]', "", ""),
                (3, "song3.mp3", "Third", "Artist C", "Album",
                 "", None, None, "", ""),
            ],
        )
        self.conn.commit()

    def tearDown(self):
        self.conn.close()
        self.tmp.cleanup()

    def invoke(self, extra=(), backend=None, conn=None):
        out, err = io.StringIO(), io.StringIO()
        argv = ["--db", self.db, "--music-dir", self.music, *extra]
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = tag_songs.main(argv, backend=backend,
                                  conn=self.conn if conn is None else conn)
        return code, json.loads(out.getvalue() or "[]"), err.getvalue()

    def row(self, track_id):
        return self.conn.execute("select * from tracks where id=?", (track_id,)).fetchone()

    @staticmethod
    def make_png(path, rgb, size=8):
        def chunk(kind, data):
            return (struct.pack(">I", len(data)) + kind + data +
                    struct.pack(">I", zlib.crc32(kind + data) & 0xffffffff))

        raw = b"".join(b"\x00" + bytes(rgb) * size for _ in range(size))
        image = (b"\x89PNG\r\n\x1a\n" +
                 chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)) +
                 chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))
        with open(path, "wb") as fh:
            fh.write(image)

    def test_fake_backend_tags_and_writes_both_columns(self):
        backend = FakeBackend([
            {"tag": "Lo-Fi Chill!", "confidence": 0.95},
            "sad",
        ])
        code, results, _err = self.invoke(["--limit", "1"], backend=backend)
        self.assertEqual(code, 0)
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["backend"], "fake")
        self.assertEqual(results[0]["tags"], [
            {"tag": "lo-fi-chill", "confidence": 0.95},
            {"tag": "sad", "confidence": 0.5},
        ])
        self.assertTrue(results[0]["written"])
        row = self.row(1)
        self.assertEqual(json.loads(row["yt_tags"]), ["lo-fi-chill", "sad"])
        self.assertEqual(json.loads(row["themes"]), ["lo-fi-chill", "sad"])
        self.assertEqual(json.loads(self.row(2)["themes"]), ["oldtheme"])
        self.assertEqual(backend.contexts[0]["title"], "Midnight Rain")
        # Lyrics/meta/cover stay local: the backend sees them, nothing is sent.
        self.assertIn("i love you", backend.contexts[0]["lyrics"])

    def test_dry_run_prints_without_writing(self):
        code, results, _err = self.invoke(
            ["--dry-run", "--limit", "1"], backend=FakeBackend([{"tag": "chill"}]))
        self.assertEqual(code, 0)
        self.assertEqual(results[0]["tags"], [{"tag": "chill", "confidence": 0.5}])
        self.assertFalse(results[0]["written"])
        self.assertIsNone(self.row(1)["yt_tags"])
        self.assertIsNone(self.row(1)["themes"])

    def test_fallback_when_llama_backend_is_unavailable(self):
        code, results, err = self.invoke([
            "--backend", "llama-cpp", "--limit", "1", "--only-untagged",
            "--model", os.path.join(self.tmp.name, "missing.gguf"),
            "--llama-bin", os.path.join(self.tmp.name, "no-llama"),
        ])
        self.assertEqual(code, 0)
        self.assertEqual(results[0]["backend"], "heuristic")
        tokens = {tag["tag"] for tag in results[0]["tags"]}
        self.assertTrue({"love", "rain", "night"} <= tokens)
        self.assertIn("indie-pop", tokens)
        self.assertIn("2010s", tokens)
        self.assertIn("using deterministic heuristic", err)
        self.assertIn("rain", json.loads(self.row(1)["themes"]))

    def test_missing_backend_without_fallback_is_a_clear_error(self):
        code, results, err = self.invoke([
            "--backend", "llama-cpp", "--no-fallback",
            "--model", os.path.join(self.tmp.name, "missing.gguf"),
            "--llama-bin", os.path.join(self.tmp.name, "no-llama"),
        ])
        self.assertEqual(code, 2)
        self.assertEqual(results, [])
        self.assertIn("llama.cpp backend unavailable", err)
        self.assertIn("model not found", err)
        self.assertIsNone(self.row(1)["themes"])

    def test_sanitisation_and_truncation(self):
        backend = FakeBackend([
            {"tag": "  Lo-Fi   Chill!! ", "confidence": 12.0},
            {"tag": "A" * 40, "confidence": 0.9},
            {"tag": "日本語", "confidence": 0.8},
            {"tag": "lo-fi chill", "confidence": 0.2},
            {"tag": "café vibes", "confidence": 0.7},
            {"tag": "sad", "confidence": float("nan")},
            {"tag": "x"},
            {"tag": "night", "confidence": 0.4},
            {"tag": "rain", "confidence": -3},
            {"tag": "home", "confidence": 0.3},
        ])
        code, results, _err = self.invoke(
            ["--limit", "1", "--max-tags", "5"], backend=backend)
        tags = results[0]["tags"]
        self.assertEqual(code, 0)
        self.assertEqual(len(tags), 5)
        self.assertEqual(tags[0], {"tag": "lo-fi-chill", "confidence": 1.0})
        self.assertEqual(tags[1], {"tag": "cafe-vibes", "confidence": 0.7})
        self.assertEqual(tags[2], {"tag": "sad", "confidence": 0.5})
        for item in tags:
            self.assertLessEqual(len(item["tag"]), tag_songs.MAX_TOKEN_LEN)
            self.assertRegex(item["tag"], r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
            self.assertGreaterEqual(item["confidence"], 0.0)
            self.assertLessEqual(item["confidence"], 1.0)
        self.assertEqual(len({item["tag"] for item in tags}), len(tags))

    def test_only_untagged_and_limit(self):
        backend = FakeBackend([{"tag": "chill"}])
        code, results, _err = self.invoke(
            ["--dry-run", "--only-untagged", "--limit", "1"], backend=backend)
        self.assertEqual(code, 0)
        self.assertEqual([result["id"] for result in results], [1])
        code, results, _err = self.invoke(
            ["--dry-run", "--only-untagged"], backend=backend)
        self.assertEqual([result["id"] for result in results], [1, 3])

    def test_cover_png_adds_shade_tags_without_pillow(self):
        self.make_png(os.path.join(self.music, "song1.png"), (10, 20, 60))
        code, results, _err = self.invoke(
            ["--limit", "1"], backend=tag_songs.HeuristicBackend())
        tokens = {tag["tag"] for tag in results[0]["tags"]}
        self.assertEqual(code, 0)
        self.assertIn("shade-blue", tokens)
        self.assertIn("shade-dark", tokens)

    def test_malformed_legacy_columns_are_tolerated(self):
        self.conn.execute("update tracks set yt_tags=?, themes=? where id=1",
                          ("not json", "[1, 2]"))
        self.conn.commit()
        code, results, _err = self.invoke(
            ["--limit", "1"], backend=tag_songs.HeuristicBackend())
        self.assertEqual(code, 0)
        stored = self.row(1)
        self.assertTrue(all(isinstance(v, str) for v in json.loads(stored["yt_tags"])))
        self.assertTrue(all(isinstance(v, str) for v in json.loads(stored["themes"])))


if __name__ == "__main__":
    unittest.main()
