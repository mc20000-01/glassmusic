"""Server-rendered monthly and yearly listening recaps.

The recap is opt-in per account.  Every snapshot is computed once, stored as
frozen JSON in ``rewind_snapshots`` and then used by the web page, the public
share page and every export.  All period boundaries are local-time boundaries
in the timezone the client reported, so "December" means the listener's
December, including DST changes.

Yearly recap window (listener's timezone):
    starts  Jan 1 00:00
    ends    Dec 1 00:59:59.999 (exclusive at 01:00)
    publish Dec 1 01:00

Retention keeps the newest three snapshots of each kind per account: the
current one plus the two previous ones.
"""
from __future__ import annotations

import io
import json
import logging
import os
import re
import shutil
import subprocess
import tempfile
import time
from datetime import datetime, timedelta
from functools import lru_cache
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from config import DATA_DIR

# --------------------------------------------------------------------------- time
DEFAULT_TIMEZONE = "UTC"
KEEP_PER_KIND = 3
EVENT_WEIGHTS = {"play": 1.0, "complete": 1.5, "skip": -1.5, "seek": 0.25}
FAMILY_ACCENTS = {
    "sand": "#efbcd5", "violet": "#9f7eff", "indigo": "#7c8cff",
    "sky": "#6dc8ff", "aqua": "#4fe0c1", "mint": "#72e3a6",
}
EXPORT_DIR = os.path.join(DATA_DIR, "rewind-exports")


class ExportError(RuntimeError):
    """An export needs an optional tool (Pillow/ffmpeg) that is unavailable."""


def valid_timezone(name: str | None) -> str:
    """Return an IANA name when it is valid, else an empty string."""
    value = str(name or "").strip()[:64]
    if not value or value in ("localtime", "Factory"):
        return ""
    try:
        ZoneInfo(value)
        return value
    except (ZoneInfoNotFoundError, ValueError, OSError):
        return ""


def zone(name: str | None) -> ZoneInfo:
    return ZoneInfo(valid_timezone(name) or DEFAULT_TIMEZONE)


def month_window(year: int, month: int, tz_name: str | None) -> tuple[float, float]:
    tz = zone(tz_name)
    start = datetime(year, month, 1, tzinfo=tz)
    if month == 12:
        end = datetime(year + 1, 1, 1, tzinfo=tz)
    else:
        end = datetime(year, month + 1, 1, tzinfo=tz)
    return start.timestamp(), end.timestamp()


def year_window(year: int, tz_name: str | None) -> tuple[float, float]:
    """Jan 1 00:00 through Dec 1 00:59:59.999, local time."""
    tz = zone(tz_name)
    start = datetime(year, 1, 1, tzinfo=tz)
    end = datetime(year, 12, 1, 1, 0, tzinfo=tz)
    return start.timestamp(), end.timestamp()


def year_publish_at(year: int, tz_name: str | None) -> float:
    return datetime(year, 12, 1, 1, 0, tzinfo=zone(tz_name)).timestamp()


def recent_months(now: float, tz_name: str | None, count: int = KEEP_PER_KIND):
    """The last ``count`` *complete* months, newest first."""
    local = datetime.fromtimestamp(now, zone(tz_name))
    year, month = local.year, local.month
    out = []
    for _ in range(max(0, count)):
        month -= 1
        if month == 0:
            month = 12
            year -= 1
        out.append((year, month))
    return out


def latest_year_key(now: float, tz_name: str | None) -> int:
    """Most recent year whose Dec 1 01:00 publish time has passed."""
    local = datetime.fromtimestamp(now, zone(tz_name))
    year = local.year
    if now < year_publish_at(year, tz_name):
        year -= 1
    return year


def month_key(year: int, month: int) -> str:
    return f"{year:04d}-{month:02d}"


def period_label(kind: str, key: str) -> str:
    if kind == "year":
        return f"{key} Rewind"
    try:
        year, month = key.split("-", 1)
        return datetime(int(year), int(month), 1).strftime("%B %Y")
    except (TypeError, ValueError):
        return key


def period_bounds(kind: str, key: str, tz_name: str | None) -> tuple[float, float]:
    if kind == "year":
        return year_window(int(key), tz_name)
    year, month = (int(p) for p in key.split("-", 1))
    return month_window(year, month, tz_name)


# --------------------------------------------------------------------------- prefs
def prefs_from_row(row) -> dict:
    try:
        data = json.loads(row["data"] or "{}") if row and row["data"] else {}
    except (TypeError, ValueError):
        data = {}
    data = data if isinstance(data, dict) else {}
    # Accounts that opted in before the Rewind rename keep their choice: the
    # old key is read once and written back under the new name.
    if "wrapped_enabled" in data:
        data.setdefault("rewind_enabled", bool(data["wrapped_enabled"]))
        data.pop("wrapped_enabled", None)
    return data


def user_prefs(c, uid: int) -> dict:
    return prefs_from_row(c.execute(
        "select data from settings where user_id=?", (uid,)
    ).fetchone())


def save_user_prefs(c, uid: int, patch: dict) -> dict:
    """Read-modify-write the settings blob so unrelated keys survive."""
    row = c.execute("select data from settings where user_id=?", (uid,)).fetchone()
    data = prefs_from_row(row)
    data.update(patch)
    c.execute(
        """insert into settings(user_id,data) values(?,?)
           on conflict(user_id) do update set data=excluded.data""",
        (uid, json.dumps(data)),
    )
    c.commit()
    return data


def snapshot_accent(prefs: dict) -> str:
    accent = str(prefs.get("accent") or "").strip()
    if re.fullmatch(r"#[0-9a-fA-F]{6}", accent):
        return accent.lower()
    theme = str(prefs.get("theme") or "sand").split("-", 1)[0]
    return FAMILY_ACCENTS.get(theme, FAMILY_ACCENTS["sand"])


# --------------------------------------------------------------------------- stats
def _local(ts: float, tz_name: str) -> datetime:
    return datetime.fromtimestamp(float(ts), zone(tz_name))


def _terms(value) -> list[str]:
    if not value:
        return []
    if isinstance(value, (list, tuple)):
        return [str(v).strip() for v in value if str(v).strip()]
    text = str(value).strip()
    if not text:
        return []
    try:
        parsed = json.loads(text)
        if isinstance(parsed, list):
            return [str(v).strip() for v in parsed if str(v).strip()]
    except (TypeError, ValueError):
        pass
    return [p.strip() for p in re.split(r"[,;/|]", text) if p.strip()]


def _event_rows(c, uid: int, start: float, end: float):
    rows = c.execute(
        """select e.ts, e.event, e.position, e.duration, e.track_id,
                  t.title, t.artist, t.album, t.genre,
                  t.duration as track_duration, t.themes
             from listening_events e left join tracks t on t.id=e.track_id
            where e.user_id=? and e.ts>=? and e.ts<?
            order by e.ts""",
        (uid, start, end),
    ).fetchall()
    if rows:
        return rows
    # Compatibility for databases that only ever used the simple plays table.
    return c.execute(
        """select p.ts, 'play' as event, 0 as position, t.duration as duration,
                  p.track_id, t.title, t.artist, t.album, t.genre,
                  t.duration as track_duration, t.themes
             from plays p join tracks t on t.id=p.track_id
            where p.user_id=? and p.ts>=? and p.ts<?
           union all
           select p.ts, 'complete' as event, 0 as position, t.duration as duration,
                  p.track_id, t.title, t.artist, t.album, t.genre,
                  t.duration as track_duration, t.themes
             from plays p join tracks t on t.id=p.track_id
            where p.user_id=? and p.ts>=? and p.ts<? and p.completed=1
            order by ts""",
        (uid, start, end, uid, start, end),
    ).fetchall()


def _quick_totals(c, uid: int, start: float, end: float) -> dict:
    row = c.execute(
        """select count(case when event='play' then 1 end) plays,
                  coalesce(sum(case when event='play' then
                    case when duration>0 then duration else 0 end else 0 end),0) secs
             from listening_events where user_id=? and ts>=? and ts<?""",
        (uid, start, end),
    ).fetchone()
    plays = int(row["plays"] or 0) if row else 0
    secs = float(row["secs"] or 0) if row else 0.0
    if not plays:
        row = c.execute(
            """select count(*) plays, coalesce(sum(t.duration),0) secs
                 from plays p join tracks t on t.id=p.track_id
                where p.user_id=? and p.ts>=? and p.ts<?""",
            (uid, start, end),
        ).fetchone()
        plays = int(row["plays"] or 0) if row else 0
        secs = float(row["secs"] or 0) if row else 0.0
    return {"plays": plays, "minutes": round(secs / 60.0)}


def _longest_streak(days: list[str]) -> dict:
    if not days:
        return {"days": 0, "start": "", "end": ""}
    unique = sorted(set(days))
    best = (1, unique[0], unique[0])
    run, first = 1, unique[0]
    previous = datetime.strptime(unique[0], "%Y-%m-%d").date()
    for value in unique[1:]:
        current = datetime.strptime(value, "%Y-%m-%d").date()
        if current - previous == timedelta(days=1):
            run += 1
        else:
            run, first = 1, value
        if run > best[0]:
            best = (run, first, value)
        previous = current
    return {"days": best[0], "start": best[1], "end": best[2]}


def _persona(plays: int, hours: list[int], unique_artists: int,
             completion_rate: float, top_track_share: float) -> dict:
    if plays <= 0:
        return {"key": "quiet", "title": "Quiet Listener",
                "blurb": "A quiet stretch. Put something on and the next recap will fill up."}
    night = sum(1 for h in hours if h < 6 or h >= 22) / len(hours)
    morning = sum(1 for h in hours if 6 <= h < 12) / len(hours)
    discovery = unique_artists / max(1, plays)
    if night >= 0.35:
        return {"key": "night", "title": "Night Owl",
                "blurb": "Most of this stretch happened after dark, one late track at a time."}
    if morning >= 0.35:
        return {"key": "morning", "title": "Early Bird",
                "blurb": "Your listening leans into the morning: coffee, daylight and a first favourite."}
    if discovery >= 0.45 and unique_artists >= 8:
        return {"key": "explorer", "title": "Explorer",
                "blurb": "You kept moving through artists and sounds instead of settling on one lane."}
    if top_track_share >= 0.22:
        return {"key": "repeat", "title": "Comfort Listener",
                "blurb": "One track kept calling you back. When it works, it really works."}
    if completion_rate >= 0.8:
        return {"key": "album", "title": "Album Devotee",
                "blurb": "You finish what you start. Full songs, front to back, no skipping."}
    return {"key": "hopper", "title": "Genre Hopper",
            "blurb": "A little of everything, picked by mood. The next recap will show where it lands."}


def collect_stats(c, uid: int, start: float, end: float, tz_name: str,
                  previous: tuple[float, float] | None = None) -> dict:
    rows = _event_rows(c, uid, start, end)
    plays = completes = skips = seeks = 0
    total_seconds = 0.0
    tracks: dict[int, dict] = {}
    days: list[str] = []
    hours: list[int] = []
    month_buckets: dict[str, dict] = {}
    first_play = None

    for row in rows:
        event = str(row["event"] or "")
        weight = EVENT_WEIGHTS.get(event, 0.0)
        if event == "play":
            plays += 1
            seconds = float(row["duration"] or row["track_duration"] or 0)
            total_seconds += max(0.0, seconds)
            local = _local(row["ts"], tz_name)
            days.append(local.strftime("%Y-%m-%d"))
            hours.append(local.hour)
            if first_play is None:
                first_play = row
            bucket = month_buckets.setdefault(local.strftime("%Y-%m"), {"plays": 0, "seconds": 0.0})
            bucket["plays"] += 1
            bucket["seconds"] += max(0.0, seconds)
        elif event == "complete":
            completes += 1
        elif event == "skip":
            skips += 1
        elif event == "seek":
            seeks += 1

        tid = int(row["track_id"] or 0)
        if not tid:
            continue
        item = tracks.setdefault(tid, {
            "id": tid,
            "title": row["title"] or "Unknown track",
            "artist": row["artist"] or "Unknown artist",
            "album": row["album"] or "",
            "genre": row["genre"] or "",
            "plays": 0,
            "completes": 0,
            "skips": 0,
            "seconds": 0.0,
            "score": 0.0,
            "terms": _terms(row["themes"]),
        })
        item["score"] += weight
        if event == "play":
            item["plays"] += 1
            item["seconds"] += max(0.0, float(row["duration"] or row["track_duration"] or 0))
        elif event == "complete":
            item["completes"] += 1
        elif event == "skip":
            item["skips"] += 1

    track_list = [t for t in tracks.values() if t["plays"] > 0]
    track_list.sort(key=lambda t: (t["score"], t["plays"], t["seconds"]), reverse=True)
    for item in track_list:
        item["minutes"] = round(item["seconds"] / 60.0, 1)
        item.pop("seconds", None)

    artists: dict[str, dict] = {}
    albums: dict[str, dict] = {}
    genres: dict[str, int] = {}
    for item in track_list:
        artist = item["artist"]
        a = artists.setdefault(artist, {"name": artist, "plays": 0, "minutes": 0.0, "tracks": set()})
        a["plays"] += item["plays"]
        a["minutes"] += item["minutes"]
        a["tracks"].add(item["id"])
        album = item["album"]
        if album:
            key = f"{album}\u0000{artist}"
            al = albums.setdefault(key, {
                "name": album, "artist": artist, "plays": 0, "minutes": 0.0, "tracks": set(),
            })
            al["plays"] += item["plays"]
            al["minutes"] += item["minutes"]
            al["tracks"].add(item["id"])
        for term in _terms(item.get("genre")) + _terms(tracks[item["id"]].get("terms")):
            key = term[:80]
            genres[key] = genres.get(key, 0) + item["plays"]

    artist_list = sorted(artists.values(), key=lambda a: (a["plays"], a["minutes"]), reverse=True)
    for a in artist_list:
        a["tracks"] = len(a["tracks"])
        a["minutes"] = round(a["minutes"], 1)
    album_list = sorted(albums.values(), key=lambda a: (a["plays"], a["minutes"]), reverse=True)
    for a in album_list:
        a["tracks"] = len(a["tracks"])
        a["minutes"] = round(a["minutes"], 1)
    genre_list = [{"name": k, "plays": v} for k, v in genres.items()]
    genre_list.sort(key=lambda g: g["plays"], reverse=True)
    for item in track_list:
        item.pop("terms", None)

    total_plays = max(1, plays)
    busiest_day = None
    if days:
        counts: dict[str, int] = {}
        for d in days:
            counts[d] = counts.get(d, 0) + 1
        day, n = max(counts.items(), key=lambda kv: kv[1])
        busiest_day = {"date": day, "plays": n,
                       "label": datetime.strptime(day, "%Y-%m-%d").strftime("%a %d %b")}
    busiest_hour = None
    if hours:
        counts_h: dict[int, int] = {}
        for h in hours:
            counts_h[h] = counts_h.get(h, 0) + 1
        hour, n = max(counts_h.items(), key=lambda kv: kv[1])
        busiest_hour = {"hour": hour, "plays": n, "label": f"{hour:02d}:00"}

    first_track = None
    if first_play is not None:
        first_track = {
            "id": int(first_play["track_id"] or 0),
            "title": first_play["title"] or "Unknown track",
            "artist": first_play["artist"] or "Unknown artist",
            "date": _local(first_play["ts"], tz_name).strftime("%d %b"),
        }

    monthly = []
    for m in range(1, 13):
        key = f"{int(datetime.fromtimestamp(start, zone(tz_name)).year)}-{m:02d}"
        bucket = month_buckets.get(key, {"plays": 0, "seconds": 0.0})
        monthly.append({
            "key": key,
            "label": datetime(2000, m, 1).strftime("%b"),
            "plays": bucket["plays"],
            "minutes": round(bucket["seconds"] / 60.0),
        })

    likes = 0
    try:
        row = c.execute(
            "select count(*) n from likes where user_id=? and ts>=? and ts<?",
            (uid, start, end),
        ).fetchone()
        likes = int(row["n"] or 0)
    except Exception:
        likes = 0

    prior_artists = set()
    try:
        for row in c.execute(
            """select distinct t.artist from listening_events e
                 join tracks t on t.id=e.track_id
                where e.user_id=? and e.ts<? and t.artist is not null
                  and e.event in ('play','complete')""",
            (uid, start),
        ):
            if row["artist"]:
                prior_artists.add(row["artist"])
    except Exception:
        pass
    new_artists = [a["name"] for a in artist_list if a["name"] not in prior_artists][:6]

    top_track_share = (track_list[0]["plays"] / total_plays) if track_list else 0.0
    completion_rate = (completes / total_plays) if plays else 0.0
    totals = {
        "plays": plays,
        "minutes": round(total_seconds / 60.0),
        "tracks": len(track_list),
        "artists": len(artist_list),
        "albums": len(album_list),
        "completions": completes,
        "skips": skips,
        "seeks": seeks,
        "likes": likes,
        "completion_rate": round(completion_rate, 2),
    }
    comparison = None
    if previous:
        prev = _quick_totals(c, uid, previous[0], previous[1])
        comparison = {
            **prev,
            "plays_delta": plays - prev["plays"],
            "minutes_delta": totals["minutes"] - prev["minutes"],
        }

    return {
        "totals": totals,
        "top_tracks": track_list[:10],
        "top_artists": artist_list[:8],
        "top_albums": album_list[:6],
        "top_genres": genre_list[:6],
        "new_artists": new_artists,
        "first_track": first_track,
        "busiest_day": busiest_day,
        "busiest_hour": busiest_hour,
        "longest_streak": _longest_streak(days),
        "monthly": monthly if _kind_span(start, end) > 40 * 86400 else [],
        "persona": _persona(plays, hours, len(artist_list), completion_rate, top_track_share),
        "comparison": comparison,
    }


def _kind_span(start: float, end: float) -> float:
    return end - start


# --------------------------------------------------------------------------- snapshots
def _has_data(c, uid: int, start: float, end: float) -> bool:
    if c.execute(
        "select 1 from listening_events where user_id=? and ts>=? and ts<? limit 1",
        (uid, start, end),
    ).fetchone():
        return True
    return bool(c.execute(
        "select 1 from plays where user_id=? and ts>=? and ts<? limit 1",
        (uid, start, end),
    ).fetchone())


def _previous_window(kind: str, key: str, tz_name: str) -> tuple[float, float] | None:
    try:
        if kind == "year":
            year = int(key) - 1
            return year_window(year, tz_name)
        year, month = (int(p) for p in key.split("-", 1))
        if month == 1:
            return month_window(year - 1, 12, tz_name)
        return month_window(year, month - 1, tz_name)
    except (TypeError, ValueError):
        return None


def build_snapshot(c, uid: int, kind: str, key: str, tz_name: str,
                   now: float | None = None) -> dict | None:
    """Compute (but do not store) one snapshot. Returns None when empty."""
    now = time.time() if now is None else now
    if kind not in ("month", "year"):
        raise ValueError("kind must be month or year")
    start, end = period_bounds(kind, key, tz_name)
    if not _has_data(c, uid, start, end):
        return None
    prefs = user_prefs(c, uid)
    user = c.execute("select username from users where id=?", (uid,)).fetchone()
    stats = collect_stats(c, uid, start, end, tz_name, _previous_window(kind, key, tz_name))
    data = {
        "kind": kind,
        "period_key": key,
        "label": period_label(kind, key),
        "starts_at": start,
        "ends_at": end,
        "timezone": valid_timezone(tz_name) or DEFAULT_TIMEZONE,
        "generated_at": now,
        "accent": snapshot_accent(prefs),
        "user": (user["username"] if user else ""),
        **stats,
    }
    return data


def store_snapshot(c, uid: int, kind: str, key: str, data: dict) -> int:
    cur = c.execute(
        """insert or ignore into rewind_snapshots(
               user_id,kind,period_key,starts_at,ends_at,timezone,generated_at,data)
           values(?,?,?,?,?,?,?,?)""",
        (uid, kind, key, data["starts_at"], data["ends_at"], data["timezone"],
         data["generated_at"], json.dumps(data, ensure_ascii=False)),
    )
    c.commit()
    if cur.lastrowid:
        return int(cur.lastrowid)
    row = c.execute(
        "select id from rewind_snapshots where user_id=? and kind=? and period_key=?",
        (uid, kind, key),
    ).fetchone()
    return int(row["id"]) if row else 0


def trim_snapshots(c, uid: int, kind: str, keep: int = KEEP_PER_KIND) -> list[int]:
    """Delete snapshots older than the newest ``keep`` of this kind."""
    rows = c.execute(
        """select id from rewind_snapshots where user_id=? and kind=?
            order by starts_at desc, id desc""",
        (uid, kind),
    ).fetchall()
    removed = []
    for row in rows[max(0, keep):]:
        removed.append(int(row["id"]))
        c.execute("delete from rewind_snapshots where id=?", (row["id"],))
    if removed:
        c.commit()
    return removed


def ensure_due(c, uid: int, tz_name: str, now: float | None = None) -> list[int]:
    """Create any missing due snapshots for an opted-in account."""
    now = time.time() if now is None else now
    tz_name = valid_timezone(tz_name) or DEFAULT_TIMEZONE
    created = []
    for year, month in recent_months(now, tz_name, KEEP_PER_KIND):
        key = month_key(year, month)
        if c.execute(
            "select 1 from rewind_snapshots where user_id=? and kind='month' and period_key=?",
            (uid, key),
        ).fetchone():
            continue
        data = build_snapshot(c, uid, "month", key, tz_name, now)
        if data:
            created.append(store_snapshot(c, uid, "month", key, data))
    year_key = latest_year_key(now, tz_name)
    if year_key >= 2000 and not c.execute(
        "select 1 from rewind_snapshots where user_id=? and kind='year' and period_key=?",
        (uid, str(year_key)),
    ).fetchone():
        data = build_snapshot(c, uid, "year", str(year_key), tz_name, now)
        if data:
            created.append(store_snapshot(c, uid, "year", str(year_key), data))
    for kind in ("month", "year"):
        trim_snapshots(c, uid, kind)
    return created


def snapshot_summary(row, base_url: str = "") -> dict:
    data = parse_data(row)
    totals = data.get("totals") or {}
    persona = data.get("persona") or {}
    token = row["share_token"] if "share_token" in row.keys() else None
    return {
        "id": int(row["id"]),
        "kind": row["kind"],
        "period_key": row["period_key"],
        "label": data.get("label") or period_label(row["kind"], row["period_key"]),
        "starts_at": row["starts_at"],
        "ends_at": row["ends_at"],
        "generated_at": row["generated_at"],
        "timezone": row["timezone"],
        "totals": totals,
        "persona": persona,
        "shared": bool(token and row["published"]),
        "share_url": f"{base_url}/rewind/{token}" if token and base_url else "",
    }


def parse_data(row) -> dict:
    try:
        data = json.loads(row["data"] or "{}")
    except (TypeError, ValueError):
        data = {}
    return data if isinstance(data, dict) else {}


# --------------------------------------------------------------------------- rendering
def _e(value) -> str:
    from html import escape
    return escape(str(value if value is not None else ""), quote=True)


def _fmt(value) -> str:
    try:
        return f"{int(round(float(value))):,}"
    except (TypeError, ValueError):
        return "0"


def _track_cover_url(base_url: str, data: dict, track: dict) -> str:
    from urllib.parse import quote
    name = data.get("user") or ""
    title = track.get("title") or ""
    tid = track.get("id") or 0
    if not name or not title:
        return ""
    return f"{base_url}/u/{quote(str(name))}/{quote(str(title), safe='')}.png?track={tid}"


def _track_rows(data: dict, *, base_url: str = "", limit: int = 5) -> str:
    rows = []
    for i, track in enumerate((data.get("top_tracks") or [])[:limit], 1):
        cover = _track_cover_url(base_url, data, track)
        art = (
            f'<img class="wrap-thumb" src="{_e(cover)}" alt="" loading="lazy">'
            if cover else
            f'<span class="wrap-thumb wrap-thumb--empty" aria-hidden="true">{_e((track.get("title") or "?")[:1])}</span>'
        )
        rows.append(
            '<li class="wrap-row">'
            f'<span class="wrap-rank">{i:02d}</span>{art}'
            '<span class="wrap-row-copy">'
            f'<strong>{_e(track.get("title"))}</strong>'
            f'<span>{_e(track.get("artist"))}</span>'
            '</span>'
            f'<span class="wrap-row-stat">{_fmt(track.get("plays"))}<small>plays</small></span>'
            '</li>'
        )
    return "".join(rows) or '<li class="wrap-empty">No tracks in this period.</li>'


def _artist_rows(data: dict, limit: int = 5) -> str:
    rows = []
    for i, artist in enumerate((data.get("top_artists") or [])[:limit], 1):
        rows.append(
            '<li class="wrap-row wrap-row--compact">'
            f'<span class="wrap-rank">{i:02d}</span>'
            f'<span class="wrap-row-copy"><strong>{_e(artist.get("name"))}</strong>'
            f'<span>{_fmt(artist.get("tracks"))} tracks · {_fmt(artist.get("minutes"))} min</span></span>'
            f'<span class="wrap-row-stat">{_fmt(artist.get("plays"))}<small>plays</small></span>'
            '</li>'
        )
    return "".join(rows) or '<li class="wrap-empty">No artists in this period.</li>'


def _album_rows(data: dict, limit: int = 4) -> str:
    rows = []
    for i, album in enumerate((data.get("top_albums") or [])[:limit], 1):
        rows.append(
            '<li class="wrap-row wrap-row--compact">'
            f'<span class="wrap-rank">{i:02d}</span>'
            f'<span class="wrap-row-copy"><strong>{_e(album.get("name"))}</strong>'
            f'<span>{_e(album.get("artist"))}</span></span>'
            f'<span class="wrap-row-stat">{_fmt(album.get("plays"))}<small>plays</small></span>'
            '</li>'
        )
    return "".join(rows) or '<li class="wrap-empty">No albums in this period.</li>'


def _genre_pills(data: dict) -> str:
    items = (data.get("top_genres") or [])[:6]
    if not items:
        return '<span class="wrap-muted">No genre tags yet.</span>'
    return "".join(
        f'<span class="wrap-pill">{_e(item.get("name"))} <b>{_fmt(item.get("plays"))}</b></span>'
        for item in items
    )


def _monthly_bars(data: dict) -> str:
    months = data.get("monthly") or []
    if not months:
        return ""
    top = max([m.get("plays") or 0 for m in months] + [1])
    bars = []
    for m in months:
        pct = max(2, round((m.get("plays") or 0) * 100 / top))
        bars.append(
            '<span class="wrap-bar">'
            f'<i style="height:{pct}%" title="{_e(m.get("label"))}: {_fmt(m.get("plays"))} plays"></i>'
            f'<b>{_e(m.get("label"))}</b></span>'
        )
    return f'<div class="wrap-chart" aria-hidden="true">{"".join(bars)}</div>'


def render_rewind_page(data: dict, *, share_url: str = "", base_url: str = "",
                        slideshow: bool = False) -> str:
    """Server-rendered interactive recap / slideshow page."""
    from flufi_pages import flufi_page

    label = data.get("label") or "Rewind"
    totals = data.get("totals") or {}
    persona = data.get("persona") or {}
    kind = data.get("kind") or "month"
    accent = data.get("accent") or "#efbcd5"
    user = data.get("user") or ""
    period = data.get("timezone") or DEFAULT_TIMEZONE
    share_line = (
        f'<p class="wrap-share-url"><span>Share link</span><code>{_e(share_url)}</code></p>'
        if share_url else
        '<p class="wrap-share-url"><span>Private recap</span><code>Only you can see this page.</code></p>'
    )

    slides = []
    slides.append(f"""
<article class="wrap-slide is-active" data-slide="0">
  <span class="wrap-eyebrow">glassmusic rewind · {_e(kind)}</span>
  <h1>{_e(label)}</h1>
  <p class="wrap-lead">{_e(user)} listened for <strong>{_fmt(totals.get('minutes'))} minutes</strong>
     across <strong>{_fmt(totals.get('plays'))} plays</strong>.</p>
  <div class="wrap-big">{_fmt(totals.get('minutes'))}<small>minutes</small></div>
  <div class="wrap-facts">
    <span><b>{_fmt(totals.get('tracks'))}</b> tracks</span>
    <span><b>{_fmt(totals.get('artists'))}</b> artists</span>
    <span><b>{_fmt(totals.get('albums'))}</b> albums</span>
  </div>
</article>""")

    slides.append(f"""
<article class="wrap-slide" data-slide="1">
  <span class="wrap-eyebrow">The numbers</span>
  <h2>Your listening shape</h2>
  <div class="wrap-grid">
    <div><b>{_fmt(totals.get('plays'))}</b><span>plays</span></div>
    <div><b>{_fmt(totals.get('minutes'))}</b><span>minutes</span></div>
    <div><b>{_fmt(totals.get('completions'))}</b><span>finished</span></div>
    <div><b>{_fmt(totals.get('skips'))}</b><span>skips</span></div>
    <div><b>{_fmt(totals.get('likes'))}</b><span>new likes</span></div>
    <div><b>{_fmt(round((totals.get('completion_rate') or 0) * 100))}%</b><span>completion</span></div>
  </div>
  <p class="wrap-muted">Timezone: {_e(period)}. Window:
     {_e(datetime.fromtimestamp(data.get('starts_at') or 0, zone(period)).strftime('%d %b %Y %H:%M'))}
     → {_e(datetime.fromtimestamp(data.get('ends_at') or 0, zone(period)).strftime('%d %b %Y %H:%M'))}.</p>
</article>""")

    slides.append(f"""
<article class="wrap-slide" data-slide="2">
  <span class="wrap-eyebrow">On repeat</span>
  <h2>Top tracks</h2>
  <ol class="wrap-list">{_track_rows(data, base_url=base_url)}</ol>
</article>""")

    slides.append(f"""
<article class="wrap-slide" data-slide="3">
  <span class="wrap-eyebrow">The voices</span>
  <h2>Top artists</h2>
  <ol class="wrap-list">{_artist_rows(data)}</ol>
  <h3 class="wrap-subhead">Albums</h3>
  <ol class="wrap-list">{_album_rows(data)}</ol>
</article>""")

    slides.append(f"""
<article class="wrap-slide" data-slide="4">
  <span class="wrap-eyebrow">Your persona</span>
  <h2>{_e(persona.get('title') or 'Listener')}</h2>
  <p class="wrap-lead">{_e(persona.get('blurb'))}</p>
  <div class="wrap-pills">{_genre_pills(data)}</div>
  <div class="wrap-grid wrap-grid--two">
    <div><b>{_e((data.get('busiest_day') or {}).get('label') or '—')}</b><span>busiest day</span></div>
    <div><b>{_e((data.get('busiest_hour') or {}).get('label') or '—')}</b><span>busiest hour</span></div>
    <div><b>{_fmt((data.get('longest_streak') or {}).get('days'))}</b><span>day streak</span></div>
    <div><b>{_e((data.get('first_track') or {}).get('title') or '—')}</b><span>first track</span></div>
  </div>
</article>""")

    if kind == "year" or data.get("monthly"):
        slides.append(f"""
<article class="wrap-slide" data-slide="5">
  <span class="wrap-eyebrow">Across the year</span>
  <h2>Month by month</h2>
  {_monthly_bars(data)}
  <p class="wrap-muted">New artists this year: {_e(', '.join(data.get('new_artists') or []) or 'none yet')}.</p>
</article>""")

    slides.append(f"""
<article class="wrap-slide" data-slide="{len(slides)}">
  <span class="wrap-eyebrow">glassmusic rewind</span>
  <h2>Keep the moment</h2>
  <p class="wrap-lead">Download this recap as a poster, an animated GIF or a short video.
     The slideshow plays in any browser.</p>
  <div class="wrap-facts">
    <a class="button variant-accent" href="#downloads">Downloads</a>
    <a class="button" href="#top">Back to start</a>
  </div>
  {share_line}
</article>""")

    dots = "".join(
        f'<button type="button" class="wrap-dot{" is-active" if i == 0 else ""}" '
        f'data-goto="{i}" aria-label="Go to slide {i + 1}"></button>'
        for i in range(len(slides))
    )

    links = [
        ("PNG poster", f"{base_url}/rewind/{share_url.rsplit('/', 1)[-1]}/export/png" if share_url else ""),
    ]
    # Public links are only useful when the recap is actually shared.
    token = share_url.rsplit("/", 1)[-1] if share_url else ""
    if token:
        links = [
            ("JSON", f"{base_url}/rewind/{token}/export/json"),
            ("PNG poster", f"{base_url}/rewind/{token}/export/png"),
            ("GIF", f"{base_url}/rewind/{token}/export/gif"),
            ("Video", f"{base_url}/rewind/{token}/export/mp4"),
            ("Slideshow", f"{base_url}/rewind/{token}/slideshow"),
        ]
    else:
        links = []
    downloads = "".join(
        f'<a class="button" href="{_e(href)}">{_e(name)}</a>'
        for name, href in links if href
    ) or '<span class="wrap-muted">Share the recap to enable public downloads.</span>'

    css = r"""
.rewind-page .wrap-slide{display:none;padding:22px 0 8px}
.rewind-page .wrap-slide.is-active{display:block}
.wrap-eyebrow{display:inline-block;font:11px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;
  letter-spacing:.18em;text-transform:uppercase;color:var(--accent)}
.wrap-slide h1{margin:8px 0 10px;font-size:clamp(30px,7vw,54px);line-height:1.02;letter-spacing:-.035em}
.wrap-slide h2{margin:8px 0 12px;font-size:clamp(24px,5vw,38px);line-height:1.08;letter-spacing:-.025em}
.wrap-slide h3.wrap-subhead{margin:18px 0 6px;font-size:14px;text-transform:uppercase;
  letter-spacing:.12em;color:var(--text-dim)}
.wrap-lead{max-width:58ch;color:var(--text-dim);line-height:1.6;font-size:15px}
.wrap-lead strong{color:var(--text-bright)}
.wrap-big{margin:14px 0 8px;font-size:clamp(64px,15vw,120px);font-weight:700;line-height:.9;
  letter-spacing:-.06em;color:var(--text-bright)}
.wrap-big small{display:block;font-size:13px;font-weight:500;letter-spacing:.14em;
  text-transform:uppercase;color:var(--accent);margin-top:10px}
.wrap-facts{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px;color:var(--text-dim);font-size:13px}
.wrap-facts span,.wrap-facts b{border:1px solid var(--back-border);border-radius:999px;padding:6px 11px}
.wrap-facts b{color:var(--text-bright)}
.wrap-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(140px,100%),1fr));gap:9px;margin:16px 0}
.wrap-grid > div{border:1px solid var(--back-border);border-radius:12px;padding:12px 13px;background:var(--prim)}
.wrap-grid b{display:block;font-size:22px;line-height:1.1;color:var(--text-bright);overflow:hidden;
  text-overflow:ellipsis;white-space:nowrap}
.wrap-grid span{display:block;margin-top:4px;font-size:12px;color:var(--text-dim)}
.wrap-grid--two{grid-template-columns:repeat(auto-fit,minmax(min(160px,100%),1fr))}
.wrap-list{list-style:none;margin:10px 0 0;padding:0;display:flex;flex-direction:column;gap:4px}
.wrap-row{display:flex;align-items:center;gap:10px;padding:8px 2px;border-bottom:1px solid var(--back-border);min-width:0}
.wrap-row:last-child{border-bottom:0}
.wrap-rank{width:22px;flex:0 0 22px;color:var(--accent);font:12px/1 ui-monospace,monospace}
.wrap-thumb{width:42px;height:42px;flex:0 0 42px;border-radius:8px;object-fit:cover;
  background:var(--back-border);border:1px solid var(--back-border)}
.wrap-thumb--empty{display:inline-flex;align-items:center;justify-content:center;
  color:var(--accent);font-weight:700}
.wrap-row-copy{display:flex;flex-direction:column;min-width:0;flex:1}
.wrap-row-copy strong,.wrap-row-copy span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wrap-row-copy strong{font-size:14px;color:var(--text-bright)}
.wrap-row-copy span{font-size:12px;color:var(--text-dim)}
.wrap-row-stat{text-align:right;font-size:14px;color:var(--text-bright);font-variant-numeric:tabular-nums}
.wrap-row-stat small{display:block;font-size:10px;color:var(--text-dim);text-transform:uppercase;letter-spacing:.08em}
.wrap-pills{display:flex;gap:7px;flex-wrap:wrap;margin:12px 0}
.wrap-pill{border:1px solid var(--back-border);border-radius:999px;padding:6px 10px;font-size:12px;color:var(--text-dim)}
.wrap-pill b{color:var(--text-bright);margin-left:4px}
.wrap-chart{display:flex;align-items:flex-end;gap:6px;height:150px;margin:16px 0;
  padding:10px;border:1px solid var(--back-border);border-radius:12px;background:var(--prim)}
.wrap-bar{display:flex;flex-direction:column;justify-content:flex-end;align-items:center;
  flex:1;height:100%;gap:6px;min-width:0}
.wrap-bar i{display:block;width:100%;max-width:22px;min-height:2px;border-radius:5px 5px 2px 2px;
  background:var(--accent)}
.wrap-bar b{font:10px/1 ui-monospace,monospace;color:var(--text-dim)}
.wrap-controls{display:flex;align-items:center;justify-content:space-between;gap:10px;
  border-top:1px solid var(--back-border);padding-top:12px;margin-top:10px}
.wrap-dots{display:flex;gap:6px;flex-wrap:wrap}
.wrap-dot{width:9px;height:9px;border-radius:50%;border:1px solid var(--back-border);
  background:transparent;padding:0;cursor:pointer}
.wrap-dot.is-active{background:var(--accent);border-color:var(--accent)}
.wrap-count{font:12px/1 ui-monospace,monospace;color:var(--text-dim)}
.wrap-downloads{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.wrap-share-url{margin-top:14px;display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--text-dim)}
.wrap-share-url code{overflow-wrap:anywhere;color:var(--text-bright)}
.wrap-muted{color:var(--text-dim);font-size:12px;line-height:1.5}
.wrap-empty{color:var(--text-dim);font-size:13px;padding:10px 0}
.rewind-page .wrap-slide{animation:wrap-in .28s ease both}
@keyframes wrap-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.rewind-page .wrap-slide{animation:none}}
.rewind-show .wrap-slide{display:none}
.rewind-show .wrap-slide.is-active{display:block}
.rewind-show .flufi-page{max-width:none}
"""

    body = f"""
<section class="rewind-page{' rewind-show' if slideshow else ''}" id="top">
  <div class="wrap-slides" id="wrap-slides">{''.join(slides)}</div>
  <div class="wrap-controls">
    <button type="button" class="button" data-prev aria-label="Previous slide">←</button>
    <div class="wrap-dots">{dots}</div>
    <span class="wrap-count" id="wrap-count">1 / {len(slides)}</span>
    <button type="button" class="button" data-next aria-label="Next slide">→</button>
    <button type="button" class="button" data-auto aria-pressed="false">Play</button>
  </div>
  <div class="wrap-downloads" id="downloads">{downloads}</div>
</section>
<script>
(function(){{
  var slides=[].slice.call(document.querySelectorAll('.wrap-slide'));
  if(!slides.length) return;
  var dots=[].slice.call(document.querySelectorAll('.wrap-dot'));
  var count=document.getElementById('wrap-count');
  var auto=document.querySelector('[data-auto]');
  var i=0, timer=null, playing={str(slideshow).lower()};
  function show(n){{
    i=(n+slides.length)%slides.length;
    slides.forEach(function(s,k){{s.classList.toggle('is-active',k===i);}});
    dots.forEach(function(d,k){{d.classList.toggle('is-active',k===i);}});
    if(count) count.textContent=(i+1)+' / '+slides.length;
  }}
  function next(){{show(i+1);}}
  function prev(){{show(i-1);}}
  function start(){{
    if(playing) return;
    playing=true;
    if(auto) auto.setAttribute('aria-pressed','true');
    if(auto) auto.textContent='Pause';
    timer=setInterval(next,7000);
  }}
  function stop(manual){{
    playing=false;
    if(auto) auto.setAttribute('aria-pressed','false');
    if(auto && manual) auto.textContent='Play';
    if(timer) clearInterval(timer); timer=null;
  }}
  document.querySelectorAll('[data-next]').forEach(function(b){{b.addEventListener('click',function(){{next();}});}});
  document.querySelectorAll('[data-prev]').forEach(function(b){{b.addEventListener('click',function(){{prev();}});}});
  dots.forEach(function(d){{d.addEventListener('click',function(){{show(Number(d.dataset.goto)||0);}});}});
  if(auto) auto.addEventListener('click',function(){{playing?stop(true):start();}});
  document.addEventListener('keydown',function(e){{
    if(e.key==='ArrowRight'){{e.preventDefault();next();}}
    else if(e.key==='ArrowLeft'){{e.preventDefault();prev();}}
    else if(e.key==='Home'){{e.preventDefault();show(0);}}
    else if(e.key==='End'){{e.preventDefault();show(slides.length-1);}}
  }});
  if(playing) start();
  document.querySelector('.rewind-page').addEventListener('mouseenter',function(){{stop(false);}});
  document.querySelector('.rewind-page').addEventListener('focusin',function(){{stop(false);}});
}})();
</script>"""

    # The accent is user-specific; scope it to this page only.
    css += f"\n.rewind-page{{--accent:{accent};}}\n"
    return flufi_page(
        label,
        body,
        description=f"{label}: {totals.get('plays', 0)} plays, "
                    f"{totals.get('minutes', 0)} minutes of listening on glassmusic.",
        css=css,
        headers={"Cache-Control": "no-store"},
    )


# --------------------------------------------------------------------------- exports
@lru_cache(maxsize=64)
def _font(size: int, bold: bool = False):
    from PIL import ImageFont
    names = (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf" if bold else
        "/usr/share/fonts/dejavu/DejaVuSans.ttf",
    )
    for path in names:
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            continue
    try:
        return ImageFont.load_default(size=size)
    except TypeError:  # Pillow < 10
        return ImageFont.load_default()


def _rgb(value: str, fallback=(239, 188, 213)):
    value = str(value or "").strip().lstrip("#")
    if len(value) == 3:
        value = "".join(c * 2 for c in value)
    if len(value) != 6:
        return fallback
    try:
        return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))
    except ValueError:
        return fallback


def _text(draw, xy, value, font, fill, width=None):
    text = str(value or "")
    if width is None:
        draw.text(xy, text, font=font, fill=fill)
        return
    words = text.split()
    lines, line = [], ""
    for word in words:
        candidate = f"{line} {word}".strip()
        if draw.textlength(candidate, font=font) <= width:
            line = candidate
        else:
            if line:
                lines.append(line)
            line = word
    if line:
        lines.append(line)
    x, y = xy
    for row in lines[:6]:
        draw.text((x, y), row, font=font, fill=fill)
        y += int(getattr(font, "size", 16) * 1.28)
    return y


def _poster(data: dict):
    from PIL import Image, ImageDraw
    W, H = 1080, 1920
    accent = _rgb(data.get("accent"))
    bg, surface, line = (0, 0, 0), (20, 20, 24), (36, 36, 42)
    white, dim = (255, 255, 255), (154, 154, 163)
    img = Image.new("RGB", (W, H), bg)
    d = ImageDraw.Draw(img)
    d.rectangle((0, 0, W, 14), fill=accent)
    d.text((72, 92), "glassmusic rewind", font=_font(24, True), fill=accent)
    d.text((72, 140), data.get("label") or "Rewind", font=_font(82, True), fill=white)
    totals = data.get("totals") or {}
    d.text((72, 300), f"{_fmt(totals.get('minutes'))} minutes", font=_font(120, True), fill=white)
    d.text((78, 440), f"{_fmt(totals.get('plays'))} plays · "
                       f"{_fmt(totals.get('tracks'))} tracks · "
                       f"{_fmt(totals.get('artists'))} artists",
           font=_font(30), fill=dim)
    y = 560
    d.rounded_rectangle((72, y, W - 72, y + 250), radius=24, fill=surface, outline=line, width=2)
    d.text((104, y + 34), "TOP TRACKS", font=_font(20, True), fill=accent)
    ty = y + 78
    for i, track in enumerate((data.get("top_tracks") or [])[:3], 1):
        d.text((104, ty), f"{i:02d}", font=_font(24, True), fill=accent)
        d.text((156, ty), _clip(d, track.get("title"), _font(30, True), 640), font=_font(30, True), fill=white)
        d.text((156, ty + 38), _clip(d, track.get("artist"), _font(22), 640), font=_font(22), fill=dim)
        d.text((W - 180, ty + 10), _fmt(track.get("plays")), font=_font(30, True), fill=white)
        ty += 78
    y = 860
    d.rounded_rectangle((72, y, W - 72, y + 290), radius=24, fill=surface, outline=line, width=2)
    d.text((104, y + 34), "TOP ARTISTS", font=_font(20, True), fill=accent)
    ty = y + 80
    for i, artist in enumerate((data.get("top_artists") or [])[:4], 1):
        d.text((104, ty), f"{i:02d}", font=_font(24, True), fill=accent)
        d.text((156, ty), _clip(d, artist.get("name"), _font(28, True), 620), font=_font(28, True), fill=white)
        d.text((W - 180, ty + 4), _fmt(artist.get("plays")), font=_font(28, True), fill=white)
        ty += 54
    y = 1210
    persona = data.get("persona") or {}
    d.text((72, y), persona.get("title") or "Listener", font=_font(46, True), fill=accent)
    _text(d, (72, y + 62), persona.get("blurb") or "", _font(26), dim, W - 144)
    d.text((72, 1480), "BUSIEST", font=_font(18, True), fill=accent)
    d.text((72, 1516), (data.get("busiest_day") or {}).get("label") or "—",
           font=_font(34, True), fill=white)
    d.text((560, 1480), "STREAK", font=_font(18, True), fill=accent)
    d.text((560, 1516), f"{_fmt((data.get('longest_streak') or {}).get('days'))} days",
           font=_font(34, True), fill=white)
    d.rectangle((0, H - 120, W, H), fill=surface)
    d.text((72, H - 86), "made with glassmusic", font=_font(22, True), fill=accent)
    d.text((W - 300, H - 86), (data.get("timezone") or "UTC"), font=_font(20), fill=dim)
    return img


def _clip(draw, value, font, width):
    text = str(value or "")
    if draw.textlength(text, font=font) <= width:
        return text
    while text and draw.textlength(text + "…", font=font) > width:
        text = text[:-1]
    return text + "…"


def _thumb(data: dict, track: dict, size: int):
    from PIL import Image
    try:
        from routes.library_routes import _track_path, read_cover
        path = _track_path(int(track.get("id") or 0))
        art = read_cover(path) if path else None
        if not art:
            return None
        image = Image.open(io.BytesIO(art[0])).convert("RGB")
        image.thumbnail((size, size))
        return image
    except Exception:
        return None


def _slide_images(data: dict):
    from PIL import Image, ImageDraw
    W, H = 1080, 1920
    accent = _rgb(data.get("accent"))
    bg, surface, line = (0, 0, 0), (20, 20, 24), (36, 36, 42)
    white, dim = (255, 255, 255), (154, 154, 163)
    totals = data.get("totals") or {}
    persona = data.get("persona") or {}
    frames = []

    def fresh(eyebrow, heading):
        img = Image.new("RGB", (W, H), bg)
        d = ImageDraw.Draw(img)
        d.rectangle((0, 0, W, 14), fill=accent)
        d.text((72, 92), eyebrow.upper(), font=_font(22, True), fill=accent)
        d.text((72, 138), heading, font=_font(72, True), fill=white)
        return img, d

    img, d = fresh("glassmusic rewind", data.get("label") or "Rewind")
    d.text((72, 360), _fmt(totals.get("minutes")), font=_font(180, True), fill=white)
    d.text((78, 560), "minutes listened", font=_font(34), fill=dim)
    d.text((72, 700), f"{_fmt(totals.get('plays'))} plays · "
                       f"{_fmt(totals.get('tracks'))} tracks · "
                       f"{_fmt(totals.get('artists'))} artists", font=_font(30), fill=dim)
    d.text((72, 830), persona.get("title") or "Listener", font=_font(54, True), fill=accent)
    _text(d, (72, 900), persona.get("blurb") or "", _font(28), dim, W - 144)
    d.text((72, H - 120), "1", font=_font(24, True), fill=dim)
    frames.append(img)

    img, d = fresh("the numbers", "Your listening shape")
    cells = [
        ("Plays", totals.get("plays")),
        ("Minutes", totals.get("minutes")),
        ("Finished", totals.get("completions")),
        ("Skips", totals.get("skips")),
        ("New likes", totals.get("likes")),
        ("Completion", f"{_fmt(round((totals.get('completion_rate') or 0) * 100))}%"),
    ]
    for i, (name, value) in enumerate(cells):
        x = 72 + (i % 2) * 480
        y = 330 + (i // 2) * 260
        d.rounded_rectangle((x, y, x + 430, y + 210), radius=24, fill=surface, outline=line, width=2)
        d.text((x + 28, y + 28), name.upper(), font=_font(18, True), fill=accent)
        d.text((x + 28, y + 70), str(value if isinstance(value, str) else _fmt(value)),
               font=_font(62, True), fill=white)
    d.text((72, H - 120), "2", font=_font(24, True), fill=dim)
    frames.append(img)

    img, d = fresh("on repeat", "Top tracks")
    y = 330
    for i, track in enumerate((data.get("top_tracks") or [])[:5], 1):
        thumb = _thumb(data, track, 96)
        if thumb is not None:
            img.paste(thumb, (72, y))
        else:
            d.rounded_rectangle((72, y, 168, y + 96), radius=12, fill=surface, outline=line, width=2)
            d.text((104, y + 24), (track.get("title") or "?")[:1].upper(),
                   font=_font(40, True), fill=accent)
        d.text((196, y + 4), f"{i:02d}", font=_font(22, True), fill=accent)
        d.text((250, y + 4), _clip(d, track.get("title"), _font(34, True), 640),
               font=_font(34, True), fill=white)
        d.text((250, y + 48), _clip(d, track.get("artist"), _font(24), 640),
               font=_font(24), fill=dim)
        d.text((W - 180, y + 20), _fmt(track.get("plays")), font=_font(36, True), fill=white)
        y += 134
    d.text((72, H - 120), "3", font=_font(24, True), fill=dim)
    frames.append(img)

    img, d = fresh("the voices", "Top artists")
    y = 330
    for i, artist in enumerate((data.get("top_artists") or [])[:6], 1):
        d.text((72, y), f"{i:02d}", font=_font(26, True), fill=accent)
        d.text((150, y), _clip(d, artist.get("name"), _font(40, True), 690),
               font=_font(40, True), fill=white)
        d.text((150, y + 52), f"{_fmt(artist.get('tracks'))} tracks · "
                              f"{_fmt(artist.get('minutes'))} min", font=_font(24), fill=dim)
        d.text((W - 180, y + 10), _fmt(artist.get("plays")), font=_font(36, True), fill=white)
        y += 132
    d.text((72, H - 120), "4", font=_font(24, True), fill=dim)
    frames.append(img)

    img, d = fresh("your persona", persona.get("title") or "Listener")
    _text(d, (72, 330), persona.get("blurb") or "", _font(32), dim, W - 144)
    y = 560
    for item in (data.get("top_genres") or [])[:6]:
        label = f"{item.get('name')}  {_fmt(item.get('plays'))}"
        width = int(d.textlength(label, font=_font(26)))
        d.rounded_rectangle((72, y, 72 + width + 50, y + 58), radius=29,
                            fill=surface, outline=line, width=2)
        d.text((97, y + 14), label, font=_font(26), fill=white)
        y += 74
    d.text((72, 1120), "BUSIEST DAY", font=_font(18, True), fill=accent)
    d.text((72, 1156), (data.get("busiest_day") or {}).get("label") or "—",
           font=_font(40, True), fill=white)
    d.text((72, 1260), "LONGEST STREAK", font=_font(18, True), fill=accent)
    d.text((72, 1296), f"{_fmt((data.get('longest_streak') or {}).get('days'))} days",
           font=_font(40, True), fill=white)
    d.text((72, H - 120), "5", font=_font(24, True), fill=dim)
    frames.append(img)

    if data.get("monthly"):
        img, d = fresh("across the year", "Month by month")
        months = data["monthly"]
        top = max([m.get("plays") or 0 for m in months] + [1])
        base_y = 1300
        for i, m in enumerate(months):
            height = max(8, round((m.get("plays") or 0) * 800 / top))
            x = 72 + i * 79
            d.rounded_rectangle((x, base_y - height, x + 48, base_y), radius=8, fill=accent)
            d.text((x + 2, base_y + 14), m.get("label") or "", font=_font(20), fill=dim)
            d.text((x + 2, base_y + 44), _fmt(m.get("plays")), font=_font(16, True), fill=white)
        d.text((72, H - 120), "6", font=_font(24, True), fill=dim)
        frames.append(img)

    img, d = fresh("glassmusic rewind", "Keep the moment")
    _text(d, (72, 330), "A poster, a GIF and a short video are ready. "
                        "Share the link and the recap stays yours to revoke.",
           _font(32), dim, W - 144)
    d.text((72, 620), "made with glassmusic", font=_font(34, True), fill=accent)
    d.text((72, H - 120), "7", font=_font(24, True), fill=dim)
    frames.append(img)
    return frames


def _png_bytes(data: dict) -> bytes:
    try:
        image = _poster(data)
    except ImportError as exc:
        raise ExportError("PNG export needs Pillow on the server") from exc
    buf = io.BytesIO()
    image.save(buf, "PNG", optimize=True)
    return buf.getvalue()


def _gif_bytes(data: dict) -> bytes:
    try:
        frames = _slide_images(data)
    except ImportError as exc:
        raise ExportError("GIF export needs Pillow on the server") from exc
    paletted = [
        frame.convert("RGB").quantize(colors=128, method=2)
        for frame in frames
    ]
    buf = io.BytesIO()
    paletted[0].save(
        buf, "GIF", save_all=True, append_images=paletted[1:],
        duration=2400, loop=0, optimize=True, disposal=2,
    )
    return buf.getvalue()


def _mp4_bytes(data: dict) -> bytes:
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise ExportError("Video export needs ffmpeg on the server's PATH")
    try:
        frames = _slide_images(data)
    except ImportError as exc:
        raise ExportError("Video export needs Pillow on the server") from exc
    with tempfile.TemporaryDirectory(prefix="glassmusic-rewind-") as tmp:
        for i, frame in enumerate(frames):
            frame.save(os.path.join(tmp, f"frame_{i:03d}.png"), "PNG")
        out = os.path.join(tmp, "rewind.mp4")
        cmd = [
            ffmpeg, "-y", "-loglevel", "error",
            "-framerate", "1/2.4", "-i", os.path.join(tmp, "frame_%03d.png"),
            "-vf", "scale=1080:1920,format=yuv420p",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
            "-movflags", "+faststart", out,
        ]
        proc = subprocess.run(  # nosec B603 - fixed argv, no shell
            cmd, cwd=tmp, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
            timeout=180, check=False,
        )
        if proc.returncode != 0 or not os.path.isfile(out):
            raise ExportError("ffmpeg could not build the video")
        with open(out, "rb") as fh:
            return fh.read()


def export_path(snapshot, fmt: str) -> tuple[str, str, str]:
    """Return ``(path, mimetype, download_name)`` for one cached export."""
    fmt = fmt.lower()
    if fmt not in ("json", "png", "gif", "mp4"):
        raise ExportError("unsupported export format")
    data = parse_data(snapshot)
    sid = int(snapshot["id"])
    stamp = int(float(snapshot["generated_at"] or 0))
    ext = fmt
    mime = {
        "json": "application/json", "png": "image/png",
        "gif": "image/gif", "mp4": "video/mp4",
    }[fmt]
    name = f"glassmusic-rewind-{snapshot['kind']}-{snapshot['period_key']}.{ext}"
    path = os.path.join(EXPORT_DIR, f"{sid}-{stamp}.{ext}")
    if os.path.isfile(path):
        return path, mime, name
    os.makedirs(EXPORT_DIR, exist_ok=True)
    if fmt == "json":
        payload = json.dumps(data, indent=2, ensure_ascii=False).encode("utf-8")
    elif fmt == "png":
        payload = _png_bytes(data)
    elif fmt == "gif":
        payload = _gif_bytes(data)
    else:
        payload = _mp4_bytes(data)
    tmp = f"{path}.{os.getpid()}.tmp"
    with open(tmp, "wb") as fh:
        fh.write(payload)
    os.replace(tmp, path)
    return path, mime, name


def export_summary(data: dict) -> dict:
    totals = data.get("totals") or {}
    return {
        "kind": data.get("kind"),
        "label": data.get("label"),
        "minutes": totals.get("minutes", 0),
        "plays": totals.get("plays", 0),
        "persona": (data.get("persona") or {}).get("title", ""),
    }


def start_watch(app, interval: float = 900.0) -> None:
    """Daemon loop: catch up opted-in accounts every 15 minutes."""
    log = logging.getLogger(__name__)

    def loop() -> None:
        from database import _db
        while True:
            try:
                with app.app_context():
                    c = _db()
                    rows = c.execute("select user_id,data from settings").fetchall()
                    for row in rows:
                        prefs = prefs_from_row(row)
                        if not prefs.get("rewind_enabled"):
                            continue
                        tz_name = valid_timezone(prefs.get("timezone")) or DEFAULT_TIMEZONE
                        try:
                            ensure_due(c, int(row["user_id"]), tz_name)
                        except Exception:
                            log.exception("rewind: could not update user %s", row["user_id"])
                    c.close()
            except Exception:
                log.exception("rewind: watcher pass failed")
            time.sleep(max(60.0, float(interval)))

    import threading
    threading.Thread(target=loop, name="rewind-watch", daemon=True).start()
