"""Sign in with Discord (OAuth 2.0 authorization code).

The server exchanges the authorization code for a short-lived Discord access
token, reads the Discord profile once, and stores only the linked identity
(``discord_links``). Discord API tokens are never stored or sent to clients.

Supports the same hand-offs as RoturLink: browser sign-in/linking, one-use
native app link tickets, and the ``?app=1&device_hash=`` native token redirect.
"""
from __future__ import annotations

import secrets
import time
from html import escape
from urllib.parse import urlencode, urlparse

import requests
from flask import jsonify, redirect, request, session

import app_links
from auth import (
    _auth_uid, claim_device_code, consume_ticket, create_device_code,
    create_user, email_taken, get_ticket, link_channel_user, set_email,
    unique_username, validate_email,
)
from config import (
    DISCORD_CALLBACK_PATH, DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET,
    DISCORD_REDIRECT_URI, DISCORD_SCOPE, DISCORD_STATE_TTL, INVITE_CODE,
    PUBLIC_URL,
)
from database import _db
from flufi_pages import flufi_page

_DISCORD_AUTH = "https://discord.com/oauth2/authorize"
_DISCORD_TOKEN = "https://discord.com/api/oauth2/token"
_DISCORD_ME = "https://discord.com/api/v10/users/@me"
STATE_KEY = "discord_oauth"
PENDING_KEY = "discord_pending"
_PENDING_TTL = 900


class DiscordError(Exception):
    def __init__(self, message, detail=""):
        super().__init__(message)
        self.detail = detail


def missing_config():
    missing = []
    if not DISCORD_CLIENT_ID:
        missing.append("DISCORD_CLIENT_ID")
    if not DISCORD_CLIENT_SECRET:
        missing.append("DISCORD_CLIENT_SECRET")
    return missing


def configured():
    return not missing_config()


def _redirect_uri():
    """Callback URL registered with the Discord application.

    An explicit DISCORD_REDIRECT_URI is honoured when it points at the same
    host as this deployment. A stale host from before a domain move falls back
    to the current public origin instead of sending users to a dead host.
    """
    base = (PUBLIC_URL or request.url_root.rstrip("/")).rstrip("/")
    derived = base + DISCORD_CALLBACK_PATH
    override = (DISCORD_REDIRECT_URI or "").rstrip("/")
    if override:
        if urlparse(override).netloc == urlparse(base).netloc:
            return override
        if not PUBLIC_URL:
            return override
    return derived


def _html(title, body, status=200):
    page = (
        '<section class="container box">'
        f'<h1 class="header">{escape(title)}</h1>'
        f'<div class="text">{body}</div>'
        '<a class="button variant-accent" href="/">Open glassmusic</a>'
        '</section>'
    )
    return flufi_page(title, page, status=status)


def _invite_form(message):
    return (
        f'<span class="text">{escape(message)}</span>'
        '<form class="link-form" method="post" action="/api/auth/discord/claim">'
        '<input class="input" type="text" name="invite" placeholder="Friend code" '
        'autocomplete="one-time-code" required>'
        '<button class="button variant-accent" type="submit">Continue</button>'
        "</form>"
    )


def _invite_problem(c, code, username):
    """Validate a friend code for a brand-new account (same rules as register)."""
    if c.execute("select count(*) n from users").fetchone()["n"] == 0:
        return None, None
    if INVITE_CODE:
        return (None, None) if code == INVITE_CODE else ("That friend code isn't valid.", None)
    if not code:
        return "A friend code is required to create a new account.", None
    inv = c.execute(
        "select id, code, max_uses, uses, expires, active, for_user, created_by "
        "from invite_codes where code=? and active=1", (code,)
    ).fetchone()
    if not inv:
        return "That friend code isn't valid.", None
    if inv["uses"] >= inv["max_uses"]:
        return "That friend code has already been used up.", None
    if inv["expires"] and time.time() > inv["expires"]:
        return "That friend code has expired.", None
    if inv["for_user"] and inv["for_user"] != username:
        return "That friend code belongs to a different username.", None
    return None, inv


def _native_redirect(c, uid, device_hash=""):
    """Hand a verified session back to a native app as a device token."""
    minted = create_device_code(c, uid)
    claim = claim_device_code(
        c, minted["code"],
        name="glassmusic app",
        ip=request.remote_addr or "",
        ua=(request.headers.get("User-Agent") or "")[:200],
        device_hash=str(device_hash or "")[:64],
    )
    if not claim:
        return _html("Sign-in failed", "Could not create an app session.", 500)
    who = c.execute("select username from users where id=?", (uid,)).fetchone()
    query = urlencode({
        "token": claim["token"],
        "username": who["username"] if who else "",
    })
    return redirect(f"glassmusic://oauth?{query}")


def _link_row(c, did):
    return c.execute(
        "select user_id, discord_id, discord_username from discord_links where discord_id=?",
        (did,),
    ).fetchone()


def _save_link(c, uid, did, username):
    now = time.time()
    c.execute(
        """insert into discord_links
           (user_id, discord_id, discord_username, created, updated)
           values(?,?,?,?,?)
           on conflict(user_id) do update set
             discord_id=excluded.discord_id,
             discord_username=excluded.discord_username,
             updated=excluded.updated""",
        (uid, did, (username or did)[:100], now, now),
    )
    c.commit()


def _store_email(c, uid, email):
    cleaned = validate_email(email)
    if cleaned and not email_taken(c, cleaned, uid=uid):
        set_email(c, uid, cleaned)


def _stash_pending(c, pending):
    token = secrets.token_urlsafe(24)
    now = time.time()
    c.execute("delete from discord_pending where created < ?", (now - _PENDING_TTL,))
    c.execute(
        "insert into discord_pending(token, discord_id, username, email, ticket,"
        " next_path, app, device_hash, created) values(?,?,?,?,?,?,?,?,?)",
        (token, pending["did"], pending["name"], pending.get("email") or "",
         pending.get("ticket") or "", pending.get("next") or "",
         "1" if pending.get("app") else "", pending.get("device_hash") or "", now),
    )
    c.commit()
    session[PENDING_KEY] = token
    return token


def _pending_now(c):
    token = session.get(PENDING_KEY)
    if not token:
        return None
    row = c.execute("select * from discord_pending where token=?", (token,)).fetchone()
    if not row:
        session.pop(PENDING_KEY, None)
        return None
    if time.time() - (row["created"] or 0) > _PENDING_TTL:
        c.execute("delete from discord_pending where token=?", (token,))
        c.commit()
        session.pop(PENDING_KEY, None)
        return None
    return {
        "did": row["discord_id"],
        "name": row["username"],
        "email": row["email"] if "email" in row.keys() else "",
        "ticket": row["ticket"] or "",
        "next": row["next_path"] or "",
        "app": bool(row["app"]) if "app" in row.keys() else False,
        "device_hash": row["device_hash"] if "device_hash" in row.keys() else "",
    }


def _activate_pending(c, pending, invite_row):
    existing = _link_row(c, pending["did"])
    created = not existing
    if existing:
        uid = existing["user_id"]
        _save_link(c, uid, pending["did"], pending["name"])
    else:
        uid = create_user(c, pending["name"], secrets.token_urlsafe(48))
        _save_link(c, uid, pending["did"], pending["name"])
    _store_email(c, uid, pending.get("email"))
    if created and invite_row:
        c.execute("update invite_codes set uses=uses+1 where id=?", (invite_row["id"],))
        c.execute(
            "update users set invite_code=?, invited_by=? where id=?",
            (invite_row["code"], invite_row["created_by"], uid),
        )
        c.commit()
    return uid


def _finish(c, uid, ctx, ticket_code=""):
    """Finish either a browser or channel/native hand-off after sign-in."""
    if ticket_code:
        ticket = get_ticket(c, ticket_code)
        if ticket and not ticket["user_id"]:
            consume_ticket(c, ticket_code)
            link_channel_user(c, ticket["platform"], ticket["platform_user"], uid)
            who = c.execute("select username from users where id=?", (uid,)).fetchone()
            return _html(
                "Linked to glassmusic",
                f"Signed in as <b>{escape(str(who['username'] if who else ''))}</b>. "
                f"Your {escape(str(ticket['platform'] or 'chat'))} account can now control "
                "playback — you can close this tab and go back to the channel.",
                200,
            )
    if ctx.get("app_link"):
        return redirect("glassmusic://oauth?linked=discord")
    if ctx.get("app"):
        return _native_redirect(c, uid, ctx.get("device_hash"))
    nxt = ctx.get("next") or ""
    if nxt.startswith("/") and not nxt.startswith("//"):
        return redirect(nxt)
    return redirect("/")


# --------------------------------------------------------------------------- routes
def authorize_route():
    """Start the Discord OAuth flow. Supports next/link ticket/app/invite/t."""
    if not configured():
        return _html(
            "Discord is not configured",
            "Add " + " and ".join(missing_config()) + " to the server environment, then restart.",
            503,
        )

    c = _db()
    ticket = None
    code = request.args.get("t", "")
    if code:
        ticket = get_ticket(c, code)
        if not ticket:
            return _html("Link expired",
                         "This login link is no longer valid. Ask the bot for a new one.", 410)

    link_uid = None
    link_ticket = request.args.get("link", "")
    if link_ticket:
        link_uid = app_links.consume(link_ticket)
        if link_uid is None:
            return _html("Link expired",
                         "That link request expired. Open Settings and try again.", 410)

    state = secrets.token_urlsafe(24)
    session[STATE_KEY] = {
        "state": state,
        "next": request.args.get("next", "")[:300],
        "invite": request.args.get("invite", "")[:80],
        "ticket": code or "",
        "app": str(request.args.get("app", "")) == "1",
        "app_link": link_uid is not None,
        "link_uid": link_uid,
        "device_hash": request.args.get("device_hash", "")[:64],
        "created": time.time(),
    }
    session.permanent = True
    params = {
        "client_id": DISCORD_CLIENT_ID,
        "redirect_uri": _redirect_uri(),
        "response_type": "code",
        "scope": DISCORD_SCOPE,
        "state": state,
        "prompt": "consent",
    }
    url = f"{_DISCORD_AUTH}?{urlencode(params)}"
    if request.accept_mimetypes.best == "application/json":
        return jsonify(url=url)
    return redirect(url)


def callback_route():
    """Discord redirects here with ?code&state."""
    ctx = session.pop(STATE_KEY, None) or {}
    state = request.args.get("state", "")
    err = request.args.get("error", "")
    if err:
        return _html("Sign-in cancelled", f"Discord returned: {escape(err)}", 400)
    if not ctx or not state or state != ctx.get("state"):
        return _html("Sign-in failed", "The login request expired or was tampered with.", 403)
    if time.time() - ctx.get("created", 0) > DISCORD_STATE_TTL:
        return _html("Sign-in expired", "Please start again.", 403)

    code = request.args.get("code", "")
    if not code:
        return _html("Sign-in failed", "Discord did not return an authorization code.", 400)

    redirect_uri = _redirect_uri()
    try:
        tok = requests.post(
            _DISCORD_TOKEN,
            data={
                "client_id": DISCORD_CLIENT_ID,
                "client_secret": DISCORD_CLIENT_SECRET,
                "grant_type": "authorization_code",
                "code": code,
                "redirect_uri": redirect_uri,
            },
            headers={"Accept": "application/json"},
            timeout=20,
        )
        if tok.status_code >= 400:
            return _html("Discord sign-in failed",
                         f"Token exchange returned {tok.status_code}.", 502)
        tokens = tok.json()
        access = tokens.get("access_token")
        if not access:
            return _html("Discord sign-in failed", "Discord did not return an access token.", 502)
        me = requests.get(
            _DISCORD_ME,
            headers={"Authorization": f"Bearer {access}", "Accept": "application/json"},
            timeout=20,
        )
        if me.status_code >= 400:
            return _html("Discord sign-in failed",
                         f"Profile lookup returned {me.status_code}.", 502)
        profile = me.json()
    except requests.RequestException as exc:
        return _html("Discord sign-in failed", f"Could not reach Discord: {escape(str(exc))}", 502)
    except ValueError:
        return _html("Discord sign-in failed", "Discord returned an invalid response.", 502)
    finally:
        # The access token is only needed for the profile read above.
        pass

    did = str(profile.get("id") or "") if isinstance(profile, dict) else ""
    if not did:
        return _html("Discord sign-in failed", "Discord did not return a user id.", 502)
    dname = str(profile.get("global_name") or profile.get("username") or did)[:100]
    email = validate_email(profile.get("email"))

    c = _db()
    link_uid = ctx.get("link_uid")
    uid = link_uid or _auth_uid()
    linked = _link_row(c, did)
    if link_uid and linked and linked["user_id"] != link_uid:
        return _html("Discord already linked",
                     "That Discord account is linked to another glassmusic account.", 409)

    if linked:
        uid = linked["user_id"]
        _save_link(c, uid, did, dname)
        _store_email(c, uid, email)
    elif uid:
        row = c.execute("select discord_id from discord_links where user_id=?", (uid,)).fetchone()
        if row and row["discord_id"] and row["discord_id"] != did:
            c.execute("delete from channel_links where platform='discord' and platform_user=?",
                      (row["discord_id"],))
        _save_link(c, uid, did, dname)
        _store_email(c, uid, email)
    else:
        name = unique_username(c, dname or f"discord_{did}")
        pending = {
            "did": did,
            "name": name,
            "email": email,
            "ticket": ctx.get("ticket") or "",
            "next": ctx.get("next") or "",
            "app": ctx.get("app"),
            "device_hash": ctx.get("device_hash"),
        }
        invite = str(request.args.get("invite") or ctx.get("invite") or "").strip()
        problem, invite_row = _invite_problem(c, invite, name)
        if problem:
            _stash_pending(c, pending)
            return _html("Friend code required", _invite_form(problem), 403)
        uid = _activate_pending(c, pending, invite_row)

    session.permanent = True
    session["uid"] = uid
    return _finish(c, uid, ctx, ctx.get("ticket") or "")


def claim_route():
    """Finish a pending Discord sign-in once a valid friend code is supplied."""
    if _auth_uid() is not None:
        return redirect("/")
    c = _db()
    pending = _pending_now(c)
    if not pending:
        return _html("Sign-in expired", "Please start the Discord sign-in again.", 403)

    payload = request.get_json(silent=True) or {}
    form = request.form.get("invite", "") if request.form else ""
    code = str(form or payload.get("invite", "") or payload.get("code", "")).strip()
    problem, invite_row = _invite_problem(c, code, pending["name"])
    if problem:
        return _html("Friend code required", _invite_form(problem), 403)

    uid = _activate_pending(c, pending, invite_row)
    session.permanent = True
    session["uid"] = uid
    token = session.get(PENDING_KEY)
    session.pop(PENDING_KEY, None)
    if token:
        c.execute("delete from discord_pending where token=?", (token,))
        c.commit()
    return _finish(c, uid, pending, pending.get("ticket") or "")


def status_route():
    uid = _auth_uid()
    if uid is None:
        return jsonify(linked=False, configured=configured(),
                       missing=missing_config(), discord_id=None,
                       discord_username=None, session_valid=False)
    row = _db().execute(
        "select discord_id, discord_username from discord_links where user_id=?", (uid,)
    ).fetchone()
    return jsonify(
        linked=bool(row),
        configured=configured(),
        missing=missing_config(),
        discord_id=row["discord_id"] if row else None,
        discord_username=row["discord_username"] if row else None,
        session_valid=bool(row),
    )


def unlink_route():
    uid = _auth_uid()
    if uid is None:
        return jsonify(error="login required"), 401
    c = _db()
    row = c.execute("select discord_id from discord_links where user_id=?", (uid,)).fetchone()
    if row:
        c.execute("delete from discord_links where user_id=?", (uid,))
        c.execute("delete from channel_links where platform='discord' and platform_user=?",
                  (row["discord_id"],))
        c.commit()
    return jsonify(ok=True, linked=False)


__all__ = [
    "DiscordError", "authorize_route", "callback_route", "claim_route",
    "configured", "missing_config", "status_route", "unlink_route",
]
