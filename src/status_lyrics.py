"""Lyrics in Discord/Rotur status activities.

The toggles live in the existing ``settings.data`` JSON (no schema change):

``status_lyrics``   shared fallback for both sinks (bool, default False)
``rotur_lyrics``    Rotur override; falls back to the shared key
``discord_lyrics``  Discord override; falls back to the shared key

Clients send the three keys through ``/api/settings``; adding them to
``DEFAULT_SETTINGS`` in ``mcmusic.py`` makes that endpoint read/write them.
``/api/auth/status/lyrics`` in the auth blueprint offers the same persistence
for clients that keep their own preference store (Android). Nothing in here
fetches lyrics: the excerpt always comes from the row the activity already
loaded, so publishing a status never makes a network request.
"""
from __future__ import annotations

import json
import re
from typing import Any, Mapping

SHARED_KEY = "status_lyrics"
KEYS_BY_SINK = {"rotur": "rotur_lyrics", "discord": "discord_lyrics"}
SETTING_KEYS = (SHARED_KEY, "rotur_lyrics", "discord_lyrics")
EXCERPT_LIMIT = 90

# LRC files may repeat one timestamp per line and carry ID3-style metadata.
_TIME_TAG = re.compile(r"\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\]")
_META_TAG = re.compile(
    r"^\[(?:ar|ti|al|by|offset|re|ue|length|language|tool):", re.IGNORECASE
)


def load(uid: int) -> dict:
    """Read the user's settings JSON; bad or missing data means "no toggle"."""
    from database import _db

    row = _db().execute("select data from settings where user_id=?", (uid,)).fetchone()
    if not row or not row["data"]:
        return {}
    try:
        data = json.loads(row["data"])
    except (TypeError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def merge(uid: int, values: Mapping[str, Any]) -> dict:
    """Merge only our keys into settings.data, preserving every other setting."""
    from database import _db

    current = load(uid)
    for key in SETTING_KEYS:
        if key in values:
            current[key] = bool(values[key])
        elif key not in current:
            current[key] = False
    c = _db()
    c.execute(
        """insert into settings(user_id,data) values(?,?)
           on conflict(user_id) do update set data=excluded.data""",
        (uid, json.dumps(current)),
    )
    c.commit()
    return current


def enabled(settings: Mapping[str, Any] | None, sink: str) -> bool:
    """Per-sink toggle wins; old clients using only the shared key still work."""
    if not settings:
        return False
    key = KEYS_BY_SINK.get(sink)
    if key is not None and key in settings:
        return bool(settings[key])
    return bool(settings.get(SHARED_KEY))


def effective(settings: Mapping[str, Any] | None) -> dict:
    """Payload for clients that need the resolved value of each toggle."""
    return {sink: enabled(settings, sink) for sink in KEYS_BY_SINK}


def excerpt(lyrics: Any, limit: int = EXCERPT_LIMIT) -> str:
    """First real lyric line, with LRC tags removed and capped at ~90 chars."""
    for raw in str(lyrics or "").splitlines():
        line = raw.strip()
        if not line or _META_TAG.match(line):
            continue
        line = _TIME_TAG.sub("", line).strip()
        if not line or _META_TAG.match(line):
            continue
        return line[:max(0, limit)].rstrip()
    return ""


def decorate(state, sink: str, text: str):
    """Put the excerpt in text the sink already shows, leaving it untouched if empty.

    Discord uses ``details`` (built from the track title); Rotur uses the
    status line (``extra``). The original excerpt is kept on the state so the
    API response can expose it without a second lookup.
    """
    text = str(text or "").strip()
    if not text or state is None or state.track is None:
        return state
    if sink == "discord":
        state.track.title = f"{state.track.title} · {text}"[:128]
    else:
        state.extra = " · ".join(x for x in (state.extra, text) if x)
    state.status_lyrics_excerpt = text
    return state


__all__ = [
    "EXCERPT_LIMIT", "KEYS_BY_SINK", "SETTING_KEYS", "SHARED_KEY",
    "decorate", "effective", "enabled", "excerpt", "load", "merge",
]
