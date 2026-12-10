"""API routes for followed artists and playlists."""
import time

from flask import Blueprint, request, jsonify

from auth import login_required, _auth_uid
from database import _db
import follows

bp = Blueprint("follows_api", __name__)


def _follow_json(row) -> dict:
    return {
        "id": int(row["id"]),
        "kind": row["kind"],
        "target": row["target"],
        "source_url": row["source_url"] or "",
        "created": row["created"],
        "last_checked": row["last_checked"],
        "last_error": row["last_error"] or "",
        "unseen": int(row["unseen"] if "unseen" in row.keys() else 0),
    }


def _unseen(c, uid: int, follow_id: int) -> int:
    row = c.execute(
        "select count(*) n from follow_updates where user_id=? and follow_id=? and seen=0",
        (uid, follow_id),
    ).fetchone()
    return int(row["n"] or 0)


def _owned(c, uid: int, follow_id: int):
    return c.execute(
        "select * from follows where id=? and user_id=?", (follow_id, uid)
    ).fetchone()


@bp.get("/api/follows")
@login_required
def follows_list():
    uid = _auth_uid()
    c = _db()
    rows = c.execute(
        """select f.*, (select count(*) from follow_updates u
                        where u.follow_id=f.id and u.seen=0) unseen
             from follows f where f.user_id=?
            order by f.kind, f.target collate nocase""",
        (uid,),
    ).fetchall()
    interval = follows.check_interval()
    next_check = min(
        (float(r["last_checked"] or 0) + interval for r in rows), default=0
    )
    return jsonify(
        follows=[_follow_json(r) for r in rows],
        check_seconds=interval,
        next_check=next_check,
        unseen=follows.unseen_count(c, uid),
    )


@bp.post("/api/follows")
@login_required
def follows_create():
    uid = _auth_uid()
    c = _db()
    d = request.get_json(silent=True) or {}
    kind = str(d.get("kind") or "").strip().lower()
    if kind == "artist":
        resolved = follows.artist_follow(c, d.get("name") or d.get("artist") or "")
        if not resolved:
            return jsonify(error="no tracks credit that artist"), 404
        name, key = resolved
        row, created = follows.create_follow(c, uid, "artist", name, key)
    elif kind == "playlist":
        try:
            playlist_id = int(d.get("playlist_id") or 0)
        except (TypeError, ValueError):
            playlist_id = 0
        if playlist_id:
            pl = c.execute(
                "select name from playlists where id=? and user_id=?",
                (playlist_id, uid),
            ).fetchone()
            if not pl:
                return jsonify(error="playlist not found"), 404
            key = follows.local_playlist_key(playlist_id)
            row, created = follows.create_follow(
                c, uid, "playlist", pl["name"], key,
                source_url=f"playlist:{playlist_id}",
            )
        else:
            url = str(d.get("url") or "").strip()
            try:
                target_kind, value = follows.parse_youtube_target(url)
            except ValueError as exc:
                return jsonify(error=str(exc)), 400
            if target_kind == "list":
                row, created = follows.create_follow(
                    c, uid, "playlist", follows.playlist_url(value),
                    "yt:" + value, source_url=follows.playlist_url(value),
                )
            else:
                # A channel/account follows the same way a playlist does: its
                # uploads are the target, checked every four hours.
                row, created = follows.create_follow(
                    c, uid, "playlist", value, follows.channel_key(value),
                    source_url=value,
                )
    else:
        return jsonify(error="kind must be artist or playlist"), 400
    out = _follow_json(row)
    out["unseen"] = _unseen(c, uid, int(row["id"]))
    return jsonify(follow=out, created=created)


@bp.delete("/api/follows/<int:follow_id>")
@login_required
def follows_delete(follow_id):
    uid = _auth_uid()
    c = _db()
    cur = c.execute(
        "delete from follows where id=? and user_id=?", (follow_id, uid)
    )
    c.commit()
    if not cur.rowcount:
        return jsonify(error="follow not found"), 404
    return jsonify(ok=True)


@bp.get("/api/follows/updates")
@login_required
def follows_updates():
    uid = _auth_uid()
    c = _db()
    try:
        limit = int(request.args.get("limit", 50))
    except (TypeError, ValueError):
        limit = 50
    limit = max(1, min(200, limit))
    unseen_only = (request.args.get("unseen") or "").strip().lower() in (
        "1", "true", "yes", "on",
    )
    where = "u.user_id=?" + (" and u.seen=0" if unseen_only else "")
    rows = c.execute(
        f"""select u.*, f.target follow_target, f.source_url follow_source
              from follow_updates u join follows f on f.id=u.follow_id
             where {where}
             order by u.found desc, u.id desc limit ?""",  # nosec B608
        (uid, limit),
    ).fetchall()
    return jsonify(
        updates=[{
            "id": int(r["id"]),
            "follow_id": int(r["follow_id"]),
            "kind": r["kind"],
            "follow": r["follow_target"],
            "item_key": r["item_key"],
            "title": r["title"] or "",
            "artist": r["artist"] or "",
            "url": r["url"] or "",
            "track_id": r["track_id"],
            "found": r["found"],
            "seen": bool(r["seen"]),
        } for r in rows],
        unseen=follows.unseen_count(c, uid),
    )


@bp.post("/api/follows/updates/<int:update_id>/request")
@login_required
def follows_update_request(update_id):
    """Queue the download of a new YouTube item reported by a follow.

    Reuses the normal request pipeline (same URL validation, duplicate check and
    auto-approve rules), so a followed channel can bring new songs into the
    library without a second download path.
    """
    from config import AUTO_APPROVE
    from database import find_repeat_request, video_in_library
    from routes.system_routes import dl_q, request_url_problem

    uid = _auth_uid()
    c = _db()
    row = c.execute(
        "select * from follow_updates where id=? and user_id=?", (update_id, uid)
    ).fetchone()
    if not row:
        return jsonify(error="update not found"), 404
    if row["track_id"]:
        return jsonify(error="that song is already in the library"), 409
    url = str(row["url"] or "").strip()
    problem = request_url_problem(url)
    if problem:
        return jsonify(error=problem), 400
    repeat = find_repeat_request(c, url)
    if repeat:
        return jsonify(error="that link is already queued",
                       request_id=repeat["id"], status=repeat["status"]), 409
    if video_in_library(c, url):
        return jsonify(error="that song is already in the library"), 409
    user = c.execute("select is_admin from users where id=?", (uid,)).fetchone()
    admin = bool(user and user["is_admin"])
    status = "approved" if (AUTO_APPROVE or admin) else "pending"
    cur = c.execute(
        "insert into requests(user_id,url,status,created) values(?,?,?,?)",
        (uid, url, status, time.time()),
    )
    c.execute("update follow_updates set seen=1 where id=?", (update_id,))
    c.commit()
    if status == "approved":
        dl_q.put(cur.lastrowid)
    return jsonify(id=cur.lastrowid, status=status,
                   unseen=follows.unseen_count(c, uid))


@bp.post("/api/follows/updates/read")
@login_required
def follows_updates_read():
    uid = _auth_uid()
    c = _db()
    d = request.get_json(silent=True) or {}
    ids = d.get("ids")
    if isinstance(ids, list) and ids:
        clean = []
        for value in ids[:200]:
            try:
                clean.append(int(value))
            except (TypeError, ValueError):
                continue
        if not clean:
            return jsonify(error="ids must be integers"), 400
        marks = ",".join("?" * len(clean))
        cur = c.execute(
            f"update follow_updates set seen=1 where user_id=? and id in ({marks})",  # nosec B608
            (uid, *clean),
        )
    else:
        cur = c.execute(
            "update follow_updates set seen=1 where user_id=? and seen=0", (uid,)
        )
    c.commit()
    return jsonify(ok=True, marked=max(0, cur.rowcount),
                   unseen=follows.unseen_count(c, uid))
