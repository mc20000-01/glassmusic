#!/usr/bin/env python3
"""Throwaway glassmusic server for the client integration tests.

Run as a script it boots the real Flask app against the DATA_DIR / MUSIC_DIR the
parent handed it, listens on ``$PORT`` and seeds one track row so the playlist
and playback endpoints have something to point at. Imported, it offers
``ThrowawayServer``, which starts and tears down that same script for a test
class. Nothing here touches the running glassmusic instance.
"""
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

from mutagen.id3 import ID3, TALB, TDRC, TIT2, TPE1, TRCK

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
SEED_PATH = "seeded.mp3"
INVITE = "test-invite"

# Ten silent MPEG-1 Layer III frames (128 kbps, 44.1 kHz). Mutagen needs a real
# audio stream before it will expose ID3 tags; a zero-byte file has no tags to
# read, so a scan would replace the seeded title with the filename stem.
_MP3_FRAME = b"\xff\xfb\x90\x64" + b"\x00" * 413


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


class ThrowawayServer:
    """A real server process with its own data, music dir and free port."""

    def __init__(self, invite: str = INVITE):
        self.invite = invite
        self.tmp = Path(tempfile.mkdtemp(prefix="glassmusic-it-"))
        self.music_dir = self.tmp / "music"
        self.data_dir = self.tmp / "data"
        self.music_dir.mkdir(parents=True, exist_ok=True)
        self.log_path = self.tmp / "server.log"
        self.base = ""
        self.proc = None
        self._log = None
        self._started = False

    # lifecycle ---------------------------------------------------------
    def start(self, extra_env: dict | None = None) -> "ThrowawayServer":
        if self._started:
            return self  # `with server.start():` must not boot a second process
        self._started = True
        # The real downloader must never run: approving a request would spawn
        # yt-dlp. This stand-in fails immediately, so a request reaches
        # "failed" and the suite stays offline.
        dl_script = self.tmp / "fake_download.py"
        dl_script.write_text("import sys\nsys.exit(1)\n")

        port = free_port()
        env = {
            k: v for k, v in os.environ.items()
            if not k.lower().startswith("rotur_")
        }
        env.update({
            "DATA_DIR": str(self.data_dir),
            "MUSIC_DIR": str(self.music_dir),
            "STAGING_DIR": str(self.music_dir / ".staging"),
            "DL_SCRIPT": str(dl_script),
            "AUTO_APPROVE": "0",
            "YT_ENRICH": "0",
            "INVITE_CODE": self.invite,
            "API_RATE_LIMIT": "100000",
            "API_AUTH_LIMIT": "1000",
            "GLASSMUSIC_NO_BOT": "1",
            "PORT": str(port),
            "PYTHONUNBUFFERED": "1",
            "PYTHONPATH": str(ROOT / "src"),
        })
        env.update(extra_env or {})
        self._log = open(self.log_path, "w")
        self.proc = subprocess.Popen(
            [sys.executable, str(HERE / "fixture_server.py")],
            env=env, stdout=self._log, stderr=subprocess.STDOUT, text=True,
        )
        self.base = f"http://127.0.0.1:{port}"
        self._wait_ready()
        return self

    def _wait_ready(self) -> None:
        deadline = time.time() + 30
        last = ""
        while time.time() < deadline:
            if self.proc.poll() is not None:
                break
            try:
                with urllib.request.urlopen(f"{self.base}/api/version", timeout=2) as res:
                    if res.status == 200:
                        return
            except (urllib.error.URLError, OSError, TimeoutError) as exc:
                last = str(exc)
            time.sleep(0.2)
        log = ""
        if self._log is not None:
            self._log.flush()
            try:
                log = self.log_path.read_text()[-4000:]
            except OSError:
                log = ""
        self.stop()
        raise RuntimeError(f"fixture server never answered ({last})\n{log}")

    def stop(self) -> None:
        self._started = False
        if self.proc is not None and self.proc.poll() is None:
            self.proc.terminate()
            try:
                self.proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                self.proc.kill()
                self.proc.wait(timeout=5)
        if self._log is not None:
            self._log.close()
            self._log = None
        shutil.rmtree(self.tmp, ignore_errors=True)

    def __enter__(self) -> "ThrowawayServer":
        return self.start()

    def __exit__(self, *_exc) -> None:
        self.stop()


# --------------------------------------------------------------------------- script mode
def seed() -> None:
    """Insert a library row backed by a real, ID3-tagged file on disk.

    The row's mtime and metadata match the file, so a rescan keeps "Seeded
    Song" instead of falling back to the filename; deleting the file is what
    makes a rescan drop it, which is the scan assertion both suites make.
    """
    full = os.path.join(MUSIC_DIR, SEED_PATH)
    with open(full, "wb") as fh:
        fh.write(_MP3_FRAME * 10)
    tags = ID3()
    tags.add(TIT2(encoding=3, text=["Seeded Song"]))
    tags.add(TPE1(encoding=3, text=["Test Artist"]))
    tags.add(TALB(encoding=3, text=["Test Album"]))
    tags.add(TDRC(encoding=3, text=["2026"]))
    tags.add(TRCK(encoding=3, text=["1"]))
    tags.save(full)
    with glassmusic.app.app_context():
        c = _db()
        c.execute(
            "insert or ignore into tracks(path,title,artist,album,track_no,genre,"
            "year,duration,mtime,added,themes) values(?,?,?,?,?,?,?,?,?,?,?)",
            (SEED_PATH, "Seeded Song", "Test Artist", "Test Album", 1, "",
             "2026", 180.0, os.path.getmtime(full), time.time(), "[]"),
        )
        # The artists API reads track_artists, which boot() indexed before the
        # seed row existed. Index it the same way a library scan would.
        from artists import backfill
        backfill(c)
        c.commit()
        row = c.execute("select id from tracks where path=?", (SEED_PATH,)).fetchone()
        print(f"SEEDED {row['id']}", flush=True)


if __name__ == "__main__":
    sys.path.insert(0, str(ROOT / "src"))
    import glassmusic  # noqa: E402  (imports config, initialises the schema, runs boot())
    from config import MUSIC_DIR  # noqa: E402
    from database import _db  # noqa: E402
    from werkzeug.serving import make_server

    seed()
    port = int(os.environ["PORT"])
    srv = make_server("127.0.0.1", port, glassmusic.app, threaded=True)
    print(f"READY {port}", flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
