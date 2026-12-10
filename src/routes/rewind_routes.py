"""Rewind recap API, public share pages and media exports."""
from __future__ import annotations

import secrets
import time

from flask import (
    Blueprint, Response, jsonify, request, send_file, session,
)

import rewind
from auth import _auth_uid, login_required
from config import PUBLIC_URL
from database import _db

bp = Blueprint("rewind_api", __name__)


def _uid() -> int:
    return int(session.get("uid") or _auth_uid() or 0)


def _base() -> str:
    return (PUBLIC_URL or request.url_root.rstrip("/")).rstrip("/")


def _enabled(prefs: dict) -> bool:
    return bool(prefs.get("rewind_enabled"))


def _timezone(prefs: dict) -> str:
    return rewind.valid_timezone(prefs.get("timezone")) or rewind.DEFAULT_TIMEZONE


def _rows(c, uid: int):
    return c.execute(
        """select * from rewind_snapshots where user_id=?
            order by starts_at desc, id desc""",
        (uid,),
    ).fetchall()


def _payload(c, uid: int, prefs: dict) -> dict:
    base = _base()
    return {
        "enabled": _enabled(prefs),
        "timezone": _timezone(prefs),
        "server_time": time.time(),
        "snapshots": [rewind.snapshot_summary(row, base) for row in _rows(c, uid)],
        "windows": {
            "monthly": "Generated on the 1st for the previous complete month, in your timezone.",
            "yearly": "Jan 1 00:00 → Dec 1 00:59, published Dec 1 at 01:00 in your timezone.",
        },
        "retention": "The current recap and the two previous ones are kept.",
    }


def _snapshot(c, uid: int, sid: int):
    return c.execute(
        "select * from rewind_snapshots where id=? and user_id=?", (sid, uid)
    ).fetchone()


def _public_snapshot(c, token: str):
    return c.execute(
        """select * from rewind_snapshots
            where share_token=? and published=1""",
        (token,),
    ).fetchone()


def _share_url(snapshot, base: str | None = None) -> str:
    token = snapshot["share_token"]
    return f"{base or _base()}/rewind/{token}" if token else ""


def _detail(snapshot, base: str | None = None) -> dict:
    data = rewind.parse_data(snapshot)
    share_url = _share_url(snapshot, base) if snapshot["published"] else ""
    token = snapshot["share_token"] if snapshot["published"] else ""
    base = base or _base()
    return {
        "snapshot": rewind.snapshot_summary(snapshot, base),
        "data": data,
        "share_url": share_url,
        "share_token": token,
        "links": {
            "page": share_url,
            "slideshow": f"{base}/rewind/{token}/slideshow" if token else "",
            "json": f"{base}/rewind/{token}/export/json" if token else "",
            "png": f"{base}/rewind/{token}/export/png" if token else "",
            "gif": f"{base}/rewind/{token}/export/gif" if token else "",
            "mp4": f"{base}/rewind/{token}/export/mp4" if token else "",
            "private_slideshow": f"/api/rewind/{snapshot['id']}/slideshow",
        },
    }


# --------------------------------------------------------------------------- API
@bp.get("/api/rewind")
@login_required
def api_list():
    c, uid = _db(), _uid()
    prefs = rewind.user_prefs(c, uid)
    if _enabled(prefs):
        rewind.ensure_due(c, uid, _timezone(prefs))
    return jsonify(_payload(c, uid, prefs))


@bp.put("/api/rewind")
@login_required
def api_update():
    c, uid = _db(), _uid()
    body = request.get_json(silent=True) or {}
    if not isinstance(body, dict):
        return jsonify(error="object required"), 400
    patch = {}
    if "enabled" in body:
        patch["rewind_enabled"] = bool(body.get("enabled"))
    if "timezone" in body:
        tz = rewind.valid_timezone(body.get("timezone"))
        if not tz and str(body.get("timezone") or "").strip():
            return jsonify(error="unknown timezone"), 400
        patch["timezone"] = tz
    if not patch:
        return jsonify(error="enabled or timezone required"), 400
    prefs = rewind.save_user_prefs(c, uid, patch)
    if _enabled(prefs):
        rewind.ensure_due(c, uid, _timezone(prefs))
    return jsonify(_payload(c, uid, prefs))


@bp.post("/api/rewind/timezone")
@login_required
def api_timezone():
    """Client-reported IANA zone. No IP geolocation is used."""
    c, uid = _db(), _uid()
    body = request.get_json(silent=True) or {}
    raw = str(body.get("timezone") or "").strip()
    tz = rewind.valid_timezone(raw)
    if raw and not tz:
        return jsonify(error="unknown timezone"), 400
    prefs = rewind.save_user_prefs(c, uid, {"timezone": tz})
    if _enabled(prefs):
        rewind.ensure_due(c, uid, _timezone(prefs))
    return jsonify(ok=True, timezone=_timezone(prefs))


@bp.get("/api/rewind/<int:sid>")
@login_required
def api_detail(sid: int):
    c, uid = _db(), _uid()
    row = _snapshot(c, uid, sid)
    if not row:
        return jsonify(error="not found"), 404
    return jsonify(_detail(row))


@bp.post("/api/rewind/<int:sid>/share")
@login_required
def api_share(sid: int):
    c, uid = _db(), _uid()
    row = _snapshot(c, uid, sid)
    if not row:
        return jsonify(error="not found"), 404
    token = row["share_token"] or secrets.token_urlsafe(24)
    c.execute(
        "update rewind_snapshots set share_token=?, published=1 where id=? and user_id=?",
        (token, sid, uid),
    )
    c.commit()
    row = _snapshot(c, uid, sid)
    return jsonify(ok=True, share_url=_share_url(row), token=token)


@bp.delete("/api/rewind/<int:sid>/share")
@login_required
def api_unshare(sid: int):
    c, uid = _db(), _uid()
    if not _snapshot(c, uid, sid):
        return jsonify(error="not found"), 404
    c.execute(
        "update rewind_snapshots set share_token=null, published=0 where id=? and user_id=?",
        (sid, uid),
    )
    c.commit()
    return jsonify(ok=True, share_url="")


@bp.get("/api/rewind/<int:sid>/slideshow")
@login_required
def api_slideshow(sid: int):
    c, uid = _db(), _uid()
    row = _snapshot(c, uid, sid)
    if not row:
        return Response("Not found", status=404, mimetype="text/plain")
    data = rewind.parse_data(row)
    resp = rewind.render_rewind_page(
        data, share_url=_share_url(row) if row["published"] else "",
        base_url=_base(), slideshow=True,
    )
    resp.headers["Cache-Control"] = "no-store"
    return resp


@bp.get("/api/rewind/<int:sid>/export/<fmt>")
@login_required
def api_export(sid: int, fmt: str):
    c, uid = _db(), _uid()
    row = _snapshot(c, uid, sid)
    if not row:
        return jsonify(error="not found"), 404
    return _send_export(row, fmt)


# --------------------------------------------------------------------------- public
@bp.get("/api/public/rewind/<token>")
def public_api(token: str):
    row = _public_snapshot(_db(), token)
    if not row:
        return jsonify(error="not found"), 404, {"Cache-Control": "no-store"}
    data = rewind.parse_data(row)
    resp = jsonify({
        "ok": True,
        "snapshot": rewind.snapshot_summary(row, _base()),
        "data": data,
        "links": {
            "page": _share_url(row),
            "slideshow": _share_url(row) + "/slideshow",
            "json": _share_url(row) + "/export/json",
            "png": _share_url(row) + "/export/png",
            "gif": _share_url(row) + "/export/gif",
            "mp4": _share_url(row) + "/export/mp4",
        },
    })
    resp.headers["Cache-Control"] = "no-store"
    resp.headers["X-Robots-Tag"] = "noindex"
    return resp


@bp.get("/rewind/<token>")
def public_page(token: str):
    row = _public_snapshot(_db(), token)
    if not row:
        return Response("This Rewind link is not available.", status=404, mimetype="text/plain")
    data = rewind.parse_data(row)
    resp = rewind.render_rewind_page(
        data, share_url=_share_url(row), base_url=_base(),
    )
    resp.headers["Cache-Control"] = "no-store"
    resp.headers["X-Robots-Tag"] = "noindex"
    return resp


@bp.get("/rewind/<token>/slideshow")
def public_slideshow(token: str):
    row = _public_snapshot(_db(), token)
    if not row:
        return Response("This Rewind link is not available.", status=404, mimetype="text/plain")
    data = rewind.parse_data(row)
    resp = rewind.render_rewind_page(
        data, share_url=_share_url(row), base_url=_base(), slideshow=True,
    )
    resp.headers["Cache-Control"] = "no-store"
    resp.headers["X-Robots-Tag"] = "noindex"
    return resp


@bp.get("/rewind/<token>/export/<fmt>")
def public_export(token: str, fmt: str):
    row = _public_snapshot(_db(), token)
    if not row:
        return jsonify(error="not found"), 404, {"Cache-Control": "no-store"}
    return _send_export(row, fmt)


def _send_export(row, fmt: str):
    try:
        path, mime, name = rewind.export_path(row, fmt)
    except rewind.ExportError as exc:
        return jsonify(error=str(exc)), 503, {"Cache-Control": "no-store"}
    resp = send_file(
        path, mimetype=mime, as_attachment=request.args.get("download") == "1",
        download_name=name, conditional=True,
    )
    resp.headers["Cache-Control"] = "no-store"
    resp.headers["X-Robots-Tag"] = "noindex"
    return resp
