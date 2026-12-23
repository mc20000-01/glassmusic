"""Followed artists and playlists, checked every four hours.

A follow is one row in ``follows`` owned by one account.  Every check compares
the current contents of the target with the JSON key list stored in
``follows.state``; only entries that were not there last time become rows in
``follow_updates``.  The first check after following something only records the
baseline, so following a big artist or playlist never dumps its back catalogue
into the inbox.

Targets:

* ``artist``   — every library track credited to that ``artist_key``.
* ``playlist`` — a local playlist (``local:<playlist id>``), a YouTube playlist
                 (``yt:<list id>``) or a YouTube channel/account
                 (``ytc:<channel path>``), read with yt-dlp in flat mode.
                 Nothing is downloaded automatically: a check reports the new
                 entries and the listener decides what to fetch.

The watcher (``start_watch``) wakes every ``WATCH_TICK`` seconds and checks the
follows that are at least ``CHECK_SECONDS`` (4 hours) old.  Remote failures are
recorded on the follow row, never raised, and never lose the previous state.
"""
from __future__ import annotations

import json
import logging
import os
import re
import threading
import time
from urllib.parse import parse_qs, urlsplit

from artists import norm_key

KINDS = ("artist", "playlist")
CHECK_SECONDS = 4 * 60 * 60
WATCH_TICK = 15 * 60
# A follow's last N item keys are enough to spot new entries; the cap also
# keeps a huge artist or playlist from writing an unbounded JSON blob.
MAX_STATE = 5000
MAX_UPDATES_PER_FOLLOW = 200
YT_HOSTS = {
    "youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com",
}
LIST_ID_RE = re.compile(r"^[0-9A-Za-z_-]{10,64}$")
# /@handle, /channel/UC..., /c/name and /user/name are the four public channel
# URL shapes; anything else is rejected before yt-dlp sees the link.
CHANNEL_RE = re.compile(r"^/(?:@[A-Za-z0-9_.-]{2,80}|(?:channel|c|user)/[A-Za-z0-9_.-]{2,80})$")
CHANNEL_TABS = ("/videos", "/featured", "/shorts", "/streams")

log = logging.getLogger(__name__)


# --------------------------------------------------------------------------- config
def check_interval() -> float:
    """Seconds between checks for one follow (4 hours by default)."""
    try:
        value = float(os.environ.get("GLASSMUSIC_FOLLOW_CHECK_SECONDS", CHECK_SECONDS))
    except (TypeError, ValueError):
        value = CHECK_SECONDS
    return max(60.0, value)


def is_due(follow, now: float, interval: float | None = None) -> bool:
    """True when this follow has waited a full interval (or never ran)."""
    interval = check_interval() if interval is None else interval
    try:
        last = float(follow["last_checked"] or 0)
    except (TypeError, ValueError):
        last = 0.0
    return now - last >= interval


# --------------------------------------------------------------------------- targets
def parse_youtube_target(url: str) -> tuple[str, str]:
    """(kind, value) for a YouTube playlist or channel link.

    ``kind`` is ``"list"`` (value = playlist id) or ``"channel"`` (value = the
    canonical channel URL). Raises ``ValueError`` for anything else so the
    route answers 400 instead of letting yt-dlp see arbitrary input.
    """
    parts = urlsplit(str(url or "").strip())
    if parts.scheme.lower() != "https":
        raise ValueError("link must be https")
    if (parts.hostname or "").lower() not in YT_HOSTS:
        raise ValueError("need a YouTube playlist or channel link")
    list_id = (parse_qs(parts.query).get("list") or [""])[0].strip()
    if list_id:
        if not LIST_ID_RE.match(list_id):
            raise ValueError("playlist link has no list id")
        return "list", list_id
    path = "/" + (parts.path or "").strip("/")
    for tab in CHANNEL_TABS:
        if path.endswith(tab):
            path = path[: -len(tab)]
            break
    if not CHANNEL_RE.match(path):
        raise ValueError("need a YouTube playlist or channel link")
    return "channel", "https://www.youtube.com" + path


def parse_playlist_url(url: str) -> str:
    """YouTube playlist id from an https playlist link (playlists only)."""
    kind, value = parse_youtube_target(url)
    if kind != "list":
        raise ValueError("need a YouTube playlist link")
    return value


def playlist_url(list_id: str) -> str:
    return "https://www.youtube.com/playlist?list=" + list_id


def channel_key(channel_url: str) -> str:
    """Stable ``ytc:`` key for a channel; the path alone is unique per host."""
    return "ytc:" + urlsplit(channel_url).path.strip("/")


def artist_follow(c, name: str) -> tuple[str, str] | None:
    """(display name, key) for a known artist, or None when no track credits it."""
    display = re.sub(r"\s+", " ", str(name or "")).strip()
    key = norm_key(display)
    if not key:
        return None
    row = c.execute(
        "select artist from track_artists where artist_key=? "
        "and artist <> '' and artist not like 'Unknown%' "
        "order by length(artist), artist collate nocase limit 1",
        (key,),
    ).fetchone()
    if not row:
        return None
    return str(row["artist"]), key


def local_playlist_key(playlist_id: int) -> str:
    return f"local:{int(playlist_id)}"


# --------------------------------------------------------------------------- storage
def create_follow(c, uid: int, kind: str, target: str, target_key: str,
                  source_url: str = "", now: float | None = None) -> tuple[dict, bool]:
    """Add a follow idempotently; returns (row, created)."""
    if kind not in KINDS:
        raise ValueError("kind must be artist or playlist")
    now = time.time() if now is None else now
    cur = c.execute(
        """insert or ignore into follows(
               user_id, kind, target, target_key, source_url, state, baseline,
               created, last_checked)
           values(?,?,?,?,?,'[]',0,?,0)""",
        (uid, kind, str(target)[:500], str(target_key)[:300], str(source_url)[:500], now),
    )
    c.commit()
    row = c.execute(
        "select * from follows where user_id=? and kind=? and target_key=?",
        (uid, kind, target_key),
    ).fetchone()
    return dict(row), bool(cur.rowcount)


def _load_state(follow) -> list[str]:
    try:
        state = json.loads(follow["state"] or "[]")
    except (TypeError, ValueError):
        return []
    if not isinstance(state, list):
        return []
    return [str(key) for key in state]


def _save_state(c, follow_id: int, keys: list[str]) -> None:
    # Keep the tail: for playlists that is the newest membership, for artists
    # it is the newest additions, which is what a later check needs to compare.
    kept = list(dict.fromkeys(keys))[-MAX_STATE:]
    c.execute("update follows set state=? where id=?", (json.dumps(kept), follow_id))


def _track_item(row) -> dict:
    return {
        "item_key": f"t{int(row['id'])}",
        "title": row["title"] or "",
        "artist": row["artist"] or "",
        "url": "",
        "track_id": int(row["id"]),
    }


def _library_track_id(c, yt_id: str) -> int | None:
    row = c.execute(
        "select id from tracks where yt_id=? union "
        "select track_id from track_sources where yt_id=? limit 1",
        (yt_id, yt_id),
    ).fetchone()
    return int(row[0]) if row else None


def yt_listing(url: str, limit: int = 200) -> list[dict]:
    """Flat YouTube playlist listing: ids and titles only, never downloads."""
    import yt_dlp

    opts = {
        "quiet": True,
        "no_warnings": True,
        "skip_download": True,
        "extract_flat": "in_playlist",
        "socket_timeout": 20,
        "playlistend": max(1, int(limit)),
    }
    with yt_dlp.YoutubeDL(opts) as ydl:
        info = ydl.extract_info(url, download=False) or {}
    items = []
    for entry in info.get("entries") or []:
        if not entry:
            continue
        vid = str(entry.get("id") or "").strip()
        if not vid:
            continue
        items.append({
            "item_key": "yt:" + vid,
            "title": entry.get("title") or vid,
            "artist": entry.get("uploader") or entry.get("channel") or "",
            "url": "https://www.youtube.com/watch?v=" + vid,
            "track_id": None,
        })
    return items


def current_items(c, follow, listing=None) -> list[dict]:
    """The target's contents right now, in display order.

    Raises when a remote listing fails so the caller can record the error and
    leave the previous state untouched.
    """
    kind = follow["kind"]
    key = follow["target_key"]
    if kind == "artist":
        rows = c.execute(
            """select distinct t.id, t.title, t.artist
                 from track_artists a join tracks t on t.id=a.track_id
                where a.artist_key=?
                order by t.added, t.id""",
            (key,),
        ).fetchall()
        return [_track_item(r) for r in rows]
    if key.startswith("local:"):
        pid = int(key.split(":", 1)[1])
        rows = c.execute(
            """select t.id, t.title, t.artist
                 from playlist_tracks p join tracks t on t.id=p.track_id
                where p.playlist_id=?
                order by p.pos, t.id""",
            (pid,),
        ).fetchall()
        return [_track_item(r) for r in rows]
    if key.startswith("yt:") or key.startswith("ytc:"):
        fallback = playlist_url(key[3:]) if key.startswith("yt:") else ""
        items = (listing or yt_listing)(follow["source_url"] or fallback)
        for item in items:
            if item.get("track_id") is None and item["item_key"].startswith("yt:"):
                item["track_id"] = _library_track_id(c, item["item_key"][3:])
        return items
    raise ValueError(f"unknown follow target {key!r}")


def _record_updates(c, follow, items, now: float) -> int:
    added = 0
    for item in items:
        cur = c.execute(
            """insert or ignore into follow_updates(
                   follow_id, user_id, kind, item_key, title, artist, url,
                   track_id, found, seen)
               values(?,?,?,?,?,?,?,?,?,0)""",
            (int(follow["id"]), int(follow["user_id"]), follow["kind"],
             item["item_key"][:200], str(item.get("title") or "")[:500],
             str(item.get("artist") or "")[:500], str(item.get("url") or "")[:1000],
             item.get("track_id"), now),
        )
        added += max(0, cur.rowcount)
    return added


def trim_updates(c, follow_id: int, keep: int = MAX_UPDATES_PER_FOLLOW) -> None:
    """Keep only the newest ``keep`` updates of one follow."""
    c.execute(
        """delete from follow_updates where follow_id=? and id not in (
               select id from follow_updates where follow_id=?
               order by found desc, id desc limit ?)""",
        (follow_id, follow_id, max(0, int(keep))),
    )


def check_follow(c, follow, now: float | None = None, listing=None) -> int:
    """Check one follow and return how many new items were recorded.

    Remote failures are stored on the follow row instead of raised; the check
    still counts as done so a broken feed is retried on the normal 4-hour
    cadence rather than on every watcher tick.  ``baseline`` flips only after a
    successful read, so a feed that fails on its first check still baselines
    (instead of reporting everything as new) when it recovers.
    """
    now = time.time() if now is None else now
    first = not int(follow["baseline"] or 0)
    try:
        items = current_items(c, follow, listing=listing)
    except Exception as exc:  # network, yt-dlp, bad playlist, ...
        c.execute(
            "update follows set last_checked=?, last_error=? where id=?",
            (now, str(exc)[:300], int(follow["id"])),
        )
        c.commit()
        log.warning("follows: check failed for follow %s: %s", follow["id"], exc)
        return 0

    previous = set(_load_state(follow))
    new_items = [] if first else [i for i in items if i["item_key"] not in previous]
    added = _record_updates(c, follow, new_items, now)
    _save_state(c, int(follow["id"]), [i["item_key"] for i in items])
    c.execute(
        "update follows set last_checked=?, last_error='', baseline=1 where id=?",
        (now, int(follow["id"])),
    )
    if new_items:
        trim_updates(c, int(follow["id"]))
    c.commit()
    return added


def check_due(c, now: float | None = None, interval: float | None = None,
              listing=None) -> int:
    """Run every follow whose 4-hour clock has elapsed; return updates added."""
    now = time.time() if now is None else now
    interval = check_interval() if interval is None else interval
    rows = c.execute(
        "select * from follows where last_checked <= ? order by last_checked",
        (now - interval,),
    ).fetchall()
    added = 0
    for row in rows:
        added += check_follow(c, row, now=now, listing=listing)
    return added


def unseen_count(c, uid: int) -> int:
    row = c.execute(
        "select count(*) n from follow_updates where user_id=? and seen=0", (uid,)
    ).fetchone()
    return int(row["n"] or 0) if row else 0


# --------------------------------------------------------------------------- watcher
def start_watch(app, tick: float = WATCH_TICK) -> None:
    """Daemon loop: check due follows (default every 15 minutes, 4h per follow)."""

    def loop() -> None:
        from database import _db

        while True:
            try:
                with app.app_context():
                    c = _db()
                    check_due(c)
                    c.close()
            except Exception:
                log.exception("follows: watcher pass failed")
            time.sleep(max(60.0, float(tick)))

    threading.Thread(target=loop, name="follows-watch", daemon=True).start()
