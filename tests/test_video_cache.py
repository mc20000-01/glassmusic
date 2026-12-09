"""Offline tests for MV cache validation, candidate selection and n/a fallback."""
import json
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "src"))

import video_cache  # noqa: E402


class _Proc:
    def __init__(self, returncode=0, stdout="", stderr=""):
        self.returncode = returncode
        self.stdout = stdout
        self.stderr = stderr


class VideoCacheTests(unittest.TestCase):
    def _mkfile(self, path):
        os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
        with open(path, "wb") as fh:
            fh.write(b"\x00" * 2048)

    def test_is_video_file_accepts_ffprobe_video(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "v.mp4")
            self._mkfile(p)
            old_which, old_run = video_cache.shutil.which, video_cache.subprocess.run
            try:
                video_cache.shutil.which = lambda name: "/usr/bin/ffprobe" if name == "ffprobe" else None
                video_cache.subprocess.run = lambda *a, **k: _Proc(0, "video\n")
                self.assertTrue(video_cache._is_video_file(p))
            finally:
                video_cache.shutil.which = old_which
                video_cache.subprocess.run = old_run

    def test_is_video_file_rejects_non_video(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "v.mp4")
            self._mkfile(p)
            old_which, old_run = video_cache.shutil.which, video_cache.subprocess.run
            try:
                video_cache.shutil.which = lambda name: "/usr/bin/ffprobe" if name == "ffprobe" else None
                video_cache.subprocess.run = lambda *a, **k: _Proc(0, "")
                self.assertFalse(video_cache._is_video_file(p))
            finally:
                video_cache.shutil.which = old_which
                video_cache.subprocess.run = old_run

    def test_is_video_file_rejects_cover_art(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "v.mp4")
            self._mkfile(p)
            old_which, old_run = video_cache.shutil.which, video_cache.subprocess.run
            try:
                video_cache.shutil.which = lambda name: "/usr/bin/ffprobe" if name == "ffprobe" else None
                video_cache.subprocess.run = lambda *a, **k: _Proc(
                    0, "codec_type=video\nattached_pic=1\n")
                self.assertFalse(video_cache._is_video_file(p))
            finally:
                video_cache.shutil.which, video_cache.subprocess.run = old_which, old_run

    def test_clear_partials_removes_only_part_files(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            old = video_cache.CACHE_DIR
            try:
                video_cache.CACHE_DIR = d
                for name in ("abcdefghijk.part.mp4", "abcdefghijk.part.f401.mp4.part",
                             "abcdefghijk.mp4", "abcdefghijk.meta.json"):
                    with open(os.path.join(d, name), "wb") as fh:
                        fh.write(b"x")
                video_cache._clear_partials("abcdefghijk")
                left = sorted(os.listdir(d))
            finally:
                video_cache.CACHE_DIR = old
        self.assertEqual(left, ["abcdefghijk.meta.json", "abcdefghijk.mp4"])

    def test_search_mv_candidate_picks_close_match(self):
        payload = {
            "entries": [
                {"id": "aaaaaaaaaaa", "title": "Completely Different Thing", "channel": "Random"},
                {"id": "bbbbbbbbbbb", "title": "Artist Name - Song Name (Official Music Video)", "channel": "Artist Name"},
            ]
        }
        old_run = video_cache.subprocess.run
        try:
            video_cache.subprocess.run = lambda cmd, **k: _Proc(0, json.dumps(payload))
            cand = video_cache._search_mv_candidate("Song Name", "Artist Name")
        finally:
            video_cache.subprocess.run = old_run
        self.assertIsNotNone(cand)
        self.assertEqual(cand["yt_id"], "bbbbbbbbbbb")
        self.assertGreaterEqual(cand["score"], 0.45)

    def test_search_mv_candidate_returns_none_when_not_close(self):
        payload = {"entries": [{"id": "aaaaaaaaaaa", "title": "Unrelated cooking vlog", "channel": "Chef"}]}
        old_run = video_cache.subprocess.run
        try:
            video_cache.subprocess.run = lambda cmd, **k: _Proc(0, json.dumps(payload))
            cand = video_cache._search_mv_candidate("Song Name", "Artist Name")
        finally:
            video_cache.subprocess.run = old_run
        self.assertIsNone(cand)

    def test_download_marks_na_when_not_video_and_no_match(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            old = (video_cache.CACHE_DIR, video_cache.INDEX_PATH, video_cache._index,
                   video_cache._inflight, video_cache.subprocess.run,
                   video_cache.shutil.which, video_cache._track_info)
            try:
                video_cache.CACHE_DIR = os.path.join(d, "cache")
                video_cache.INDEX_PATH = os.path.join(video_cache.CACHE_DIR, "index.json")
                video_cache._index = None
                video_cache._inflight = set()

                def fake_run(cmd, **kwargs):
                    if "--dump-single-json" in cmd:
                        return _Proc(0, json.dumps({"entries": []}))
                    out = cmd[-2]
                    self._mkfile(out)
                    return _Proc(0, "", "")

                video_cache.subprocess.run = fake_run
                video_cache.shutil.which = lambda name: None
                video_cache._track_info = lambda vid: {"track_id": 1, "title": "Song", "artist": "Artist"}
                video_cache._download("aaaaaaaaaaa", "https://www.youtube.com/watch?v=aaaaaaaaaaa",
                                      title="Song", artist="Artist", allow_search=True)
                meta = video_cache._read_mv_meta("aaaaaaaaaaa")
            finally:
                (video_cache.CACHE_DIR, video_cache.INDEX_PATH, video_cache._index,
                 video_cache._inflight, video_cache.subprocess.run,
                 video_cache.shutil.which, video_cache._track_info) = old
        self.assertEqual(meta.get("state"), "na")
        self.assertEqual(meta.get("mv"), "n/a")


if __name__ == "__main__":
    unittest.main()


class ManualSourceTests(unittest.TestCase):
    def test_set_manual_source_records_alias(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            old = (video_cache.CACHE_DIR, video_cache.INDEX_PATH, video_cache._index,
                   video_cache._inflight, video_cache.subprocess.run,
                   video_cache.shutil.which, video_cache._track_info, video_cache.status)
            try:
                video_cache.CACHE_DIR = os.path.join(d, "cache")
                video_cache.INDEX_PATH = os.path.join(video_cache.CACHE_DIR, "index.json")
                video_cache._index = None
                video_cache._inflight = set()
                video_cache.subprocess.run = lambda cmd, **k: _Proc(0, json.dumps({"entries": []}))
                video_cache.shutil.which = lambda name: None
                video_cache._track_info = lambda vid: {"track_id": 1, "title": "Song", "artist": "Artist"}
                video_cache.status = lambda vid, url="", prepare=False: {"state": "preparing"}
                video_cache.set_manual_source("aaaaaaaaaaa", "https://www.youtube.com/watch?v=bbbbbbbbbbb")
                alias = video_cache._read_mv_meta("aaaaaaaaaaa")
            finally:
                (video_cache.CACHE_DIR, video_cache.INDEX_PATH, video_cache._index,
                 video_cache._inflight, video_cache.subprocess.run,
                 video_cache.shutil.which, video_cache._track_info, video_cache.status) = old
        self.assertEqual(alias.get("resolved_yt_id"), "bbbbbbbbbbb")
        self.assertTrue(alias.get("manual"))
