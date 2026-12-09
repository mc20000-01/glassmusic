"""Short-lived local cache of requested music videos.

The native app plays these files directly instead of embedding YouTube. A
request downloads its video into this cache next to the audio import; watching
slides the expiry forward by four hours, so frequently watched videos stay and
one-off views quietly disappear.

Only the cache index and the mp4 files live on disk. Nothing here makes a
prediction or influences the library, radio, queue or shuffle.
"""
from __future__ import annotations

import json
import logging
import os
import re
import shutil
import subprocess
import sys
import threading
import time

from config import DATA_DIR
from song_meta import video_id

TTL_SECONDS = 4 * 60 * 60
MAX_BYTES = 400 * 1024 * 1024
VID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")

CACHE_DIR = os.path.join(DATA_DIR, "video-cache")
INDEX_PATH = os.path.join(CACHE_DIR, "index.json")

_lock = threading.RLock()
_inflight: set[str] = set()
_index: dict[str, dict] | None = None
_log = logging.getLogger(__name__)


def _norm_text(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", str(value or "").lower()).strip()


def _clear_partials(vid: str) -> None:
    """Remove yt-dlp leftovers for one id (main partial and per-format parts)."""
    if not os.path.isdir(CACHE_DIR):
        return
    prefix = f"{vid}."
    for name in os.listdir(CACHE_DIR):
        if not name.startswith(prefix):
            continue
        if ".part" not in name:
            continue
        try:
            os.remove(os.path.join(CACHE_DIR, name))
        except OSError:
            pass


def _is_video_file(path: str) -> bool:
    """Return True only when the file looks like a real video container/stream."""
    if not path or not os.path.isfile(path) or os.path.getsize(path) < 1024:
        return False
    ffprobe = shutil.which("ffprobe")
    if ffprobe:
        try:
            proc = subprocess.run(
                [ffprobe, "-v", "error", "-select_streams", "v:0",
                 "-show_entries", "stream=codec_type:stream_disposition=attached_pic",
                 "-of", "default=noprint_wrappers=1", path],
                capture_output=True, text=True, timeout=20,
            )  # nosec B603
            out = (proc.stdout or "").strip().lower()
            # An audio file with embedded cover art exposes an attached_pic
            # video stream; that is not a playable music video.
            has_video = "codec_type=video" in out or out.strip() == "video"
            attached = "attached_pic=1" in out
            if proc.returncode == 0:
                return has_video and not attached
        except Exception:
            pass
    # Fallback: mp4/mov files should contain an ftyp box near the start.
    try:
        with open(path, "rb") as fh:
            head = fh.read(16)
        return b"ftyp" in head
    except OSError:
        return False


def _load() -> dict[str, dict]:
    global _index
    if _index is None:
        try:
            with open(INDEX_PATH, "r", encoding="utf-8") as fh:
                data = json.load(fh)
            _index = data if isinstance(data, dict) else {}
        except (OSError, ValueError):
            _index = {}
    return _index


def _save() -> None:
    os.makedirs(CACHE_DIR, exist_ok=True)
    tmp = INDEX_PATH + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(_index or {}, fh)
        fh.flush()
        os.fsync(fh.fileno())
    os.replace(tmp, INDEX_PATH)


def _path(vid: str) -> str:
    return os.path.join(CACHE_DIR, f"{vid}.mp4")


def _partial(vid: str) -> str:
    return os.path.join(CACHE_DIR, f"{vid}.part.mp4")


def _valid(vid: str) -> bool:
    return bool(VID_RE.fullmatch(str(vid or "")))


def _track_info(vid: str) -> dict:
    """Best known title/artist for a video id, for the Videos list."""
    try:
        from database import _db
        c = _db()
        row = c.execute(
            "select id, title, artist from tracks where yt_id=? order by id limit 1", (vid,)
        ).fetchone() or c.execute(
            "select t.id, t.title, t.artist from track_sources s "
            "join tracks t on t.id=s.track_id where s.yt_id=? order by t.id limit 1", (vid,)
        ).fetchone()
        if row:
            return {"track_id": row["id"], "title": row["title"], "artist": row["artist"]}
    except Exception:
        pass
    return {"track_id": None, "title": "", "artist": ""}


def _entry(vid: str, entry: dict, state: str = "ready") -> dict:
    info = _track_info(vid)
    last = float(entry.get("last") or 0)
    return {
        "yt_id": vid,
        "state": state,
        "mv": entry.get("mv") or ("resolved" if state == "ready" else "missing"),
        "title": entry.get("title") or info["title"] or vid,
        "artist": entry.get("artist") or info["artist"],
        "track_id": info["track_id"],
        "last": last,
        "expires": last + TTL_SECONDS,
        "bytes": int(entry.get("bytes") or 0),
        "url": f"/video-cache/{vid}.mp4" if state == "ready" else None,
    }


def sweep() -> None:
    """Remove videos untouched for four hours (and their stale index rows)."""
    with _lock:
        index = _load()
        now = time.time()
        changed = False
        for vid, entry in list(index.items()):
            if not _valid(vid) or now - float(entry.get("last") or 0) > TTL_SECONDS:
                for path in (_path(vid), _partial(vid)):
                    try:
                        os.remove(path)
                    except OSError:
                        pass
                index.pop(vid, None)
                changed = True
        if changed:
            _save()


def status(vid: str, url: str = "", prepare: bool = False) -> dict:
    """Return cache state, optionally starting a background download."""
    if not _valid(vid):
        return {"yt_id": vid or "", "state": "missing", "title": "", "artist": "",
                "track_id": None, "last": 0, "expires": 0, "bytes": 0, "url": None}
    sweep()
    meta = _read_mv_meta(vid)
    # If this id was resolved to a different MV candidate, serve that.
    alias = str(meta.get("resolved_yt_id") or "")
    if meta.get("state") == "alias" and _valid(alias) and alias != vid:
        aliased = status(alias, url=meta.get("source") or "", prepare=prepare)
        aliased["requested_yt_id"] = vid
        if aliased.get("state") == "ready":
            aliased["mv"] = "resolved"
        return aliased
    with _lock:
        index = _load()
        entry = index.get(vid)
        ready = bool(entry and os.path.isfile(_path(vid)) and os.path.getsize(_path(vid)) > 0 and _is_video_file(_path(vid)))
        if ready:
            entry["last"] = time.time()
            _save()
            return _entry(vid, entry)
        if vid in _inflight:
            return _entry(vid, entry or {}, state="preparing")
        if meta.get("state") == "na" and not prepare:
            info = _track_info(vid)
            return {
                "yt_id": vid, "state": "na", "mv": "n/a",
                "title": meta.get("title") or info["title"] or vid,
                "artist": meta.get("artist") or info["artist"],
                "track_id": info["track_id"], "last": 0, "expires": 0,
                "bytes": 0, "url": None,
                "reason": meta.get("reason") or "no close mv match",
            }
        if prepare:
            # If previously marked n/a, a manual/explicit request retries.
            info = _track_info(vid)
            _inflight.add(vid)
            threading.Thread(
                target=_download,
                args=(vid, url),
                kwargs={"title": info.get("title") or "", "artist": info.get("artist") or "", "allow_search": True},
                name=f"video-cache-{vid}",
                daemon=True,
            ).start()
            return _entry(vid, entry or {}, state="preparing")
    if meta.get("state") == "na":
        info = _track_info(vid)
        return {"yt_id": vid, "state": "na", "mv": "n/a", "title": meta.get("title") or info["title"] or vid,
                "artist": meta.get("artist") or info["artist"], "track_id": info["track_id"],
                "last": 0, "expires": 0, "bytes": 0, "url": None, "reason": meta.get("reason") or "no close mv match"}
    return _entry(vid, entry or {}, state="missing")


def touch(vid: str) -> None:
    """Called when a video is streamed; frequently watched copies survive."""
    if not _valid(vid):
        return
    with _lock:
        index = _load()
        entry = index.get(vid)
        if entry and os.path.isfile(_path(vid)):
            entry["last"] = time.time()
            _save()


def path(vid: str) -> str | None:
    """Resolved file path for an authenticated stream, or None."""
    if not _valid(vid) or not os.path.isfile(_path(vid)):
        return None
    if not _is_video_file(_path(vid)):
        _mark_mv_na(vid, "cached file was not a video")
        return None
    touch(vid)
    return _path(vid)


def listing() -> list[dict]:
    """Ready videos, most recently watched first."""
    sweep()
    with _lock:
        rows = [
            _entry(vid, entry)
            for vid, entry in _load().items()
            if os.path.isfile(_path(vid))
        ]
    return sorted(rows, key=lambda row: row["last"], reverse=True)


def _mv_meta_path(vid: str) -> str:
    return os.path.join(CACHE_DIR, f"{vid}.meta.json")


def _write_mv_meta(vid: str, data: dict) -> None:
    os.makedirs(CACHE_DIR, exist_ok=True)
    path = _mv_meta_path(vid)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(data, fh)
    os.replace(tmp, path)


def _read_mv_meta(vid: str) -> dict:
    try:
        with open(_mv_meta_path(vid), "r", encoding="utf-8") as fh:
            data = json.load(fh)
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _track_query(vid: str = "", title: str = "", artist: str = "") -> str:
    parts = []
    a = str(artist or "").strip()
    t = str(title or "").strip()
    if a and a.lower() not in {"unknown artist", "various artists"}:
        parts.append(a)
    if t:
        parts.append(t)
    q = " ".join(parts).strip()
    if not q and vid:
        q = vid
    return q


def _score_candidate(query: str, candidate: dict) -> float:
    """Simple closeness score for a YouTube search result."""
    q = _norm_text(query)
    title = _norm_text(candidate.get("title"))
    channel = _norm_text(candidate.get("channel") or candidate.get("uploader"))
    if not q or not title:
        return 0.0
    q_tokens = set(q.split())
    t_tokens = set(title.split())
    if not q_tokens or not t_tokens:
        return 0.0
    overlap = len(q_tokens & t_tokens) / max(1, len(q_tokens))
    score = overlap
    # Prefer entries that look like music videos.
    hay = f"{title} {channel}"
    if "official music video" in hay or "music video" in hay:
        score += 0.15
    if "official video" in hay or "official audio" in hay or "lyric video" in hay:
        score += 0.05
    # Penalize obvious mismatches.
    if "reaction" in hay or "tutorial" in hay or "karaoke" in hay:
        score -= 0.2
    return score


def _search_mv_candidate(title: str, artist: str) -> dict | None:
    """Search YouTube for a music-video candidate and return the best close match."""
    query = _track_query(title=title, artist=artist)
    if not query:
        return None
    search = f"ytsearch5:{query} official music video"
    cmd = [
        sys.executable, "-m", "yt_dlp",
        "--no-playlist", "--no-warnings", "--socket-timeout", "20",
        "--skip-download", "--dump-single-json", "--flat-playlist",
        search,
    ]
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=90)  # nosec B603
    except Exception as e:
        _log.warning("mv search failed for %r: %s", query, e)
        return None
    if proc.returncode != 0:
        _log.warning("mv search failed for %r: %s", query, (proc.stderr or proc.stdout or "")[-400:])
        return None
    try:
        data = json.loads(proc.stdout or "{}")
    except Exception:
        _log.warning("mv search returned invalid JSON for %r", query)
        return None
    entries = data.get("entries") or []
    best = None
    best_score = 0.0
    for entry in entries:
        if not isinstance(entry, dict):
            continue
        vid = str(entry.get("id") or "").strip()
        if not _valid(vid):
            continue
        cand = {
            "yt_id": vid,
            "title": str(entry.get("title") or "").strip(),
            "channel": str(entry.get("channel") or entry.get("uploader") or "").strip(),
            "url": str(entry.get("url") or f"https://www.youtube.com/watch?v={vid}"),
        }
        score = _score_candidate(query, cand)
        if score > best_score:
            best_score = score
            best = cand
    # Require a minimally close match so we don't attach random videos.
    if best and best_score >= 0.45:
        best["score"] = round(best_score, 3)
        _log.info("mv search selected %s for %r (score=%s)", best.get("yt_id"), query, best.get("score"))
        return best
    _log.info("mv search found no close match for %r (best=%s)", query, round(best_score, 3))
    return None


def _mark_mv_na(vid: str, reason: str, title: str = "", artist: str = "") -> dict:
    meta = {
        "yt_id": vid,
        "state": "na",
        "mv": "n/a",
        "reason": reason,
        "title": title,
        "artist": artist,
        "updated": time.time(),
    }
    _write_mv_meta(vid, meta)
    _log.warning("mv unavailable for %s (%s)", vid or "<unknown>", reason)
    return meta


def prepare_from_url(url: str) -> dict:
    """Cache the video behind a request URL once the audio import succeeds."""
    vid = video_id(url)
    if not vid:
        return {"yt_id": "", "state": "missing"}
    return status(vid, url=url, prepare=True)


def set_manual_source(original_vid: str, url: str) -> dict:
    """Attach an operator-supplied MV URL to an original (possibly n/a) id."""
    new_vid = video_id(url) or (str(url or "").strip() if _valid(url) else "")
    if not _valid(new_vid):
        return {"state": "missing", "error": "need a YouTube video link or 11-character id"}
    src = url if str(url or "").startswith("http") else f"https://www.youtube.com/watch?v={new_vid}"
    now = time.time()
    if _valid(original_vid) and original_vid != new_vid:
        _write_mv_meta(original_vid, {
            "yt_id": original_vid,
            "state": "alias",
            "mv": "resolved",
            "resolved_yt_id": new_vid,
            "source": src,
            "manual": True,
            "updated": now,
        })
    return status(original_vid if _valid(original_vid) else new_vid, url=src, prepare=True)


def prepare_mv_by_name(title: str, artist: str = "") -> dict:
    """Find and cache an MV by song name when the source id is missing/bad."""
    title = str(title or "").strip()
    artist = str(artist or "").strip()
    if not title and not artist:
        return {"state": "missing"}
    candidate = _search_mv_candidate(title, artist)
    if not candidate:
        # Record n/a under a synthetic key so callers can see the outcome.
        key = "na:" + _norm_text(f"{artist} {title}")[:80]
        _mark_mv_na(key, "no close mv match", title=title, artist=artist)
        return {"yt_id": key, "state": "na", "mv": "n/a"}
    vid = candidate["yt_id"]
    url = candidate.get("url") or f"https://www.youtube.com/watch?v={vid}"
    return status(vid, url=url, prepare=True)


def _download(vid: str, url: str, *, title: str = "", artist: str = "", allow_search: bool = True) -> None:
    temp = _partial(vid)
    final = _path(vid)
    try:
        os.makedirs(CACHE_DIR, exist_ok=True)
        for stale in (temp, final):
            if os.path.exists(stale):
                os.remove(stale)
        target = url or f"https://www.youtube.com/watch?v={vid}"
        # Cap the video height so a 4K "official video" cannot blow past the
        # size limit and leave only an audio stream behind. A real MV at 720p
        # still looks right on phones/desktops and downloads quickly.
        cmd = [
            sys.executable, "-m", "yt_dlp",
            "--no-playlist", "--no-warnings", "--socket-timeout", "20",
            "--retries", "2", "--max-filesize", str(MAX_BYTES),
            "-f",
            "bestvideo[ext=mp4][height<=720]+bestaudio[ext=m4a]/"
            "bestvideo[height<=720]+bestaudio/"
            "best[ext=mp4][height<=720]/best[height<=720]/best",
            "--merge-output-format", "mp4",
            "-o", temp, target,
        ]
        # Fixed argv list; the video id is passed as data to yt-dlp, never as
        # part of a shell command.
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=15 * 60)  # nosec B603
        if proc.returncode != 0 or not os.path.isfile(temp) or os.path.getsize(temp) == 0:
            _log.warning("video cache %s download failed: %s", vid, (proc.stderr or proc.stdout or "")[-500:])
            if allow_search:
                _try_search_fallback(vid, title=title, artist=artist, reason="download failed")
            else:
                _mark_mv_na(vid, "download failed", title=title, artist=artist)
            return
        if os.path.getsize(temp) > MAX_BYTES:
            _log.warning("video cache %s exceeded size limit", vid)
            _mark_mv_na(vid, "file too large", title=title, artist=artist)
            return
        if not _is_video_file(temp):
            _log.warning("video cache %s produced a non-video file; rejecting", vid)
            if allow_search:
                _try_search_fallback(vid, title=title, artist=artist, reason="downloaded file was not a video")
            else:
                _mark_mv_na(vid, "downloaded file was not a video", title=title, artist=artist)
            return
        os.replace(temp, final)
        info = _track_info(vid)
        resolved_title = title or info["title"]
        resolved_artist = artist or info["artist"]
        with _lock:
            index = _load()
            index[vid] = {
                "last": time.time(),
                "title": resolved_title,
                "artist": resolved_artist,
                "bytes": os.path.getsize(final),
                "mv": "resolved",
                "source": url or f"https://www.youtube.com/watch?v={vid}",
            }
            _save()
        _write_mv_meta(vid, {
            "yt_id": vid,
            "state": "ready",
            "mv": "resolved",
            "title": resolved_title,
            "artist": resolved_artist,
            "source": url or f"https://www.youtube.com/watch?v={vid}",
            "updated": time.time(),
        })
    except Exception:
        _log.exception("video cache %s failed", vid)
        if allow_search:
            _try_search_fallback(vid, title=title, artist=artist, reason="exception")
    finally:
        with _lock:
            _inflight.discard(vid)
        _clear_partials(vid)


def _try_search_fallback(vid: str, *, title: str = "", artist: str = "", reason: str = "") -> None:
    """Try to find a real MV by name when the direct video id is unusable."""
    info = _track_info(vid)
    q_title = title or info.get("title") or ""
    q_artist = artist or info.get("artist") or ""
    candidate = _search_mv_candidate(q_title, q_artist)
    if not candidate:
        _mark_mv_na(vid, reason or "no close mv match", title=q_title, artist=q_artist)
        return
    cand_vid = candidate["yt_id"]
    cand_url = candidate.get("url") or f"https://www.youtube.com/watch?v={cand_vid}"
    # Avoid loops: if search points to same bad id, mark n/a.
    if cand_vid == vid:
        _mark_mv_na(vid, reason or "search returned same non-video id", title=q_title, artist=q_artist)
        return
    with _lock:
        index = _load()
        existing = index.get(cand_vid)
        ready = bool(existing and os.path.isfile(_path(cand_vid)) and os.path.getsize(_path(cand_vid)) > 0)
        if ready:
            _write_mv_meta(vid, {
                "yt_id": vid,
                "state": "alias",
                "mv": "resolved",
                "resolved_yt_id": cand_vid,
                "title": q_title,
                "artist": q_artist,
                "source": cand_url,
                "updated": time.time(),
            })
            return
        if cand_vid in _inflight:
            return
        _inflight.add(cand_vid)
    # Download the candidate; do not recurse forever.
    _download(cand_vid, cand_url, title=q_title, artist=q_artist, allow_search=False)
    # Record mapping for original id.
    if os.path.isfile(_path(cand_vid)):
        _write_mv_meta(vid, {
            "yt_id": vid,
            "state": "alias",
            "mv": "resolved",
            "resolved_yt_id": cand_vid,
            "title": q_title,
            "artist": q_artist,
            "source": cand_url,
            "updated": time.time(),
        })
    else:
        _mark_mv_na(vid, reason or "candidate download failed", title=q_title, artist=q_artist)
