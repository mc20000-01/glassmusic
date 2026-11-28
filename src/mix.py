"""Deterministic track mixing — no model, no network, no randomness.

A track is any mapping (or object) with ``id`` plus some of ``artist``,
``artists``, ``album``, ``genre``, ``yt_tags``/``tags`` and ``themes``. Tags and
themes may be lists of strings (the API form) or JSON/comma-separated strings
(the database form). Missing fields simply score zero.

The weights are tiered: each tier is worth more than every lower tier combined,
so a shared artist always outranks album/genre/tag/theme/playlist evidence, and
so on down the list. Equal scores fall back to the lowest numeric track id,
which makes the ordering stable across machines and input permutations.
"""
from __future__ import annotations

import json
from collections.abc import Iterable, Mapping
from typing import Any

# Same artist > album > genre > shared tags > shared themes > co-listens.
# The gaps are wide enough that even the capped lower tiers cannot overtake
# a single higher-tier match.
WEIGHTS: dict[str, int] = {
    "artist": 1_000_000,
    "album": 100_000,
    "genre": 10_000,
    "tag": 100,
    "theme": 10,
    "playlist": 1,
}

# Cap unbounded counts so the tier ordering above always holds.
MAX_SHARED = 8


def _get(track: Any, key: str, default: Any = None) -> Any:
    """Read a field from a mapping, a sqlite Row or a plain object."""
    try:
        return track[key]
    except (KeyError, IndexError, TypeError):
        return getattr(track, key, default)


def track_id(track: Any) -> int:
    """Stable numeric id used for the final tiebreak."""
    try:
        return int(_get(track, "id", 0) or 0)
    except (TypeError, ValueError):
        return 0


def _norm(value: Any) -> str:
    if value is None:
        return ""
    return " ".join(str(value).strip().casefold().split())


def _terms(value: Any) -> frozenset[str]:
    """Normalise a string, JSON list or iterable into comparable terms."""
    if value is None:
        return frozenset()
    if isinstance(value, str):
        raw = value.strip()
        if not raw:
            return frozenset()
        if raw.startswith(("[", "{")):
            try:
                parsed = json.loads(raw)
            except (TypeError, ValueError):
                parsed = [raw]
        else:
            parsed = raw.split(",")
    elif isinstance(value, Iterable) and not isinstance(value, (bytes, bytearray)):
        parsed = value
    else:
        parsed = [value]
    return frozenset(term for term in (_norm(item) for item in parsed) if term)


def _artists(track: Any) -> frozenset[str]:
    """Artist credit, including the ``artists`` aliases from the track API."""
    return _terms(_get(track, "artist")) | _terms(_get(track, "artists"))


def _tags(track: Any) -> frozenset[str]:
    return _terms(_get(track, "yt_tags")) | _terms(_get(track, "tags"))


def _co_count(co_occurrences: Mapping[int, Any] | None, tid: int) -> int:
    if not co_occurrences:
        return 0
    try:
        value = co_occurrences.get(tid, 0)
    except AttributeError:
        return 0
    try:
        return max(0, int(value or 0))
    except (TypeError, ValueError):
        return 0


def score(
    seed: Any,
    candidate: Any,
    co_occurrences: Mapping[int, Any] | None = None,
    weights: Mapping[str, int] | None = None,
) -> int:
    """Score one candidate against the seed. Higher is better; no side effects."""
    w = dict(WEIGHTS)
    if weights:
        w.update(weights)
    total = 0

    if _artists(seed) & _artists(candidate):
        total += w["artist"]
    if _terms(_get(seed, "album")) & _terms(_get(candidate, "album")):
        total += w["album"]
    if _terms(_get(seed, "genre")) & _terms(_get(candidate, "genre")):
        total += w["genre"]

    total += min(len(_tags(seed) & _tags(candidate)), MAX_SHARED) * w["tag"]
    total += min(len(_terms(_get(seed, "themes")) & _terms(_get(candidate, "themes"))),
                 MAX_SHARED) * w["theme"]
    total += min(_co_count(co_occurrences, track_id(candidate)), MAX_SHARED) * w["playlist"]
    return total


def mix(
    seed: Any,
    candidates: Iterable[Any],
    co_occurrences: Mapping[int, Any] | None = None,
    *,
    limit: int | None = None,
    weights: Mapping[str, int] | None = None,
) -> list[Any]:
    """Order candidates by mix score, then by ascending track id.

    ``co_occurrences`` maps a candidate id to the number of playlists it shares
    with the seed (for example ``{42: 2}``). It is optional; clients without
    playlist history can omit it. Candidates are never modified or filtered —
    callers decide whether to exclude the seed itself.
    """
    ordered = sorted(
        candidates,
        key=lambda track: (-score(seed, track, co_occurrences, weights), track_id(track)),
    )
    if limit is None:
        return ordered
    return ordered[:max(0, int(limit))]


__all__ = ["WEIGHTS", "MAX_SHARED", "score", "mix"]
