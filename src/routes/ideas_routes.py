"""User ideas and suggestions, stored in a local markdown file at the repo root.

Submissions are plain text: they are collapsed to one line, appended with a
single write, and never executed or interpreted.
"""
import os
import threading
import time
from datetime import datetime, timezone

from flask import Blueprint, current_app, jsonify, request

import sys as _sys
import os as _os
_sys.path.insert(0, _os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))))

from auth import _auth_uid, login_required
from database import _db

bp = Blueprint("ideas_api", __name__)

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
IDEAS_PATH = os.path.join(REPO_ROOT, "userideas.md")
MAX_IDEA_CHARS = 2000
COOLDOWN_SECONDS = 30
_CONTROL_TO_SPACE = {code: " " for code in list(range(32)) + [127]}

_ideas_lock = threading.Lock()
_last_submission = {}


def _one_line(value):
    """Turn line breaks and other control characters into safe single-line text."""
    return " ".join(str(value or "").translate(_CONTROL_TO_SPACE).split())


def _account(uid):
    row = _db().execute(
        "select username, is_admin from users where id=?", (uid,)
    ).fetchone()
    return (row["username"] if row else None), bool(row and row["is_admin"])


def _entries():
    """All stored lines; callers hold ``_ideas_lock`` across read and write."""
    try:
        with open(IDEAS_PATH, "r", encoding="utf-8", errors="replace") as fh:
            return [line.rstrip("\r\n") for line in fh if line.strip()]
    except FileNotFoundError:
        return []


def _claim_slot(uid):
    """Reserve a submission slot, or return the remaining cooldown in seconds."""
    now = time.monotonic()
    with _ideas_lock:
        last = _last_submission.get(uid, 0.0)
        wait = COOLDOWN_SECONDS - (now - last)
        if wait > 0:
            return wait
        _last_submission[uid] = now
        if len(_last_submission) > 512:
            for key, ts in list(_last_submission.items()):
                if now - ts > COOLDOWN_SECONDS:
                    del _last_submission[key]
    return 0.0


def _release_slot(uid):
    with _ideas_lock:
        _last_submission.pop(uid, None)


@bp.post("/api/ideas")
@login_required
def submit_idea():
    """Append one idea to userideas.md. Plain text only; never interpreted."""
    uid = _auth_uid()
    d = request.get_json(silent=True) or {}
    raw = d.get("text")
    if not isinstance(raw, str):
        return jsonify(error="text must be a string"), 400
    if len(raw) > MAX_IDEA_CHARS:
        return jsonify(error=f"ideas must be {MAX_IDEA_CHARS} characters or fewer"), 400
    text = _one_line(raw)
    if not text:
        return jsonify(error="idea cannot be empty"), 400

    wait = _claim_slot(uid)
    if wait > 0:
        return jsonify(
            error="please wait before sending another idea",
            retry_after=round(wait, 1),
        ), 429

    username, _ = _account(uid)
    who = f"{_one_line(username)}: " if username else ""
    stamp = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    line = f"[{stamp}] {who}{text}\n"
    try:
        with _ideas_lock:
            with open(IDEAS_PATH, "a", encoding="utf-8") as fh:
                fh.write(line)  # one append-mode write: no interleaved lines
            count = len(_entries())
    except OSError:
        _release_slot(uid)
        current_app.logger.exception("could not append user idea")
        return jsonify(error="could not save idea"), 500
    return jsonify(ok=True, count=count)


@bp.get("/api/ideas")
@login_required
def ideas_summary():
    """Count only for listeners; admins also get the stored lines."""
    uid = _auth_uid()
    _, is_admin = _account(uid)
    with _ideas_lock:
        entries = _entries()
    payload = {"ok": True, "count": len(entries)}
    if is_admin:
        payload["ideas"] = entries
    return jsonify(payload)
