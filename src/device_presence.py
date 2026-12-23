"""Per-device local presence reports from companion clients.

The device-side presence agent publishes Rotur status and Discord Rich Presence
from the user's own machine. It reports which local sinks are connected here so
the server can show presence per device without holding any Rotur or Discord
credentials for it. Reports expire after ``TTL`` seconds and are isolated per
account.
"""
from __future__ import annotations

import copy
import threading
import time

TTL = 180.0
MAX_DEVICES = 16
_SINKS = ("rotur", "discord")
_reports: dict[int, dict[str, dict]] = {}
_lock = threading.Lock()


def _clean_sink(raw) -> dict:
    if not isinstance(raw, dict):
        return {}
    out: dict = {}
    for key in ("enabled", "connected"):
        if key in raw:
            out[key] = bool(raw[key])
    for key in ("reason", "error", "activity"):
        value = raw.get(key)
        if value:
            out[key] = str(value)[:240]
    return out


def report(uid: int, device, payload: dict, *, now: float | None = None) -> dict:
    """Store or refresh one device's local sink status for an account."""
    stamp = time.time() if now is None else float(now)
    name = str(device or payload.get("device") or "").strip()[:64]
    if not name:
        raise ValueError("device required")
    uid = int(uid)
    raw_sinks = payload.get("sinks")
    sinks: dict[str, dict] = {}
    if isinstance(raw_sinks, dict):
        for key in _SINKS:
            if key in raw_sinks:
                sinks[key] = _clean_sink(raw_sinks[key])
    track_id = payload.get("track_id")
    try:
        track_id = int(track_id) if track_id is not None else None
    except (TypeError, ValueError):
        track_id = None
    entry = {
        "device": name,
        "name": str(payload.get("name") or "")[:64],
        "playing": bool(payload.get("playing")),
        "track_id": track_id,
        "sinks": sinks,
        "updated_at": stamp,
    }
    with _lock:
        devices = _reports.setdefault(uid, {})
        devices[name] = entry
        if len(devices) > MAX_DEVICES:
            oldest = sorted(devices.items(), key=lambda item: item[1]["updated_at"])
            for key, _ in oldest[: len(devices) - MAX_DEVICES]:
                devices.pop(key, None)
        _prune_locked(uid, stamp)
    return copy.deepcopy(entry)


def _prune_locked(uid: int, now: float | None = None) -> None:
    stamp = time.time() if now is None else float(now)
    devices = _reports.get(uid)
    if not devices:
        return
    for key, entry in list(devices.items()):
        if stamp - float(entry.get("updated_at", 0)) > TTL:
            devices.pop(key, None)
    if not devices:
        _reports.pop(uid, None)


def get(uid: int, *, now: float | None = None) -> list[dict]:
    """Return the account's unexpired reports, most recently updated first."""
    stamp = time.time() if now is None else float(now)
    with _lock:
        _prune_locked(int(uid), stamp)
        devices = _reports.get(int(uid), {})
        rows = [copy.deepcopy(entry) for entry in devices.values()]
    rows.sort(key=lambda entry: entry.get("updated_at", 0), reverse=True)
    return rows


def remove(uid: int, device: str | None = None) -> int:
    """Forget one device, or every device for the account when device is None."""
    uid = int(uid)
    with _lock:
        devices = _reports.get(uid)
        if not devices:
            return 0
        if device is None:
            removed = len(devices)
            _reports.pop(uid, None)
            return removed
        return 1 if devices.pop(str(device)[:64], None) is not None else 0


def clear_all() -> None:
    """Test helper: drop all in-memory reports."""
    with _lock:
        _reports.clear()


__all__ = ["TTL", "MAX_DEVICES", "clear_all", "get", "remove", "report"]
