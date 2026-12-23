"""Offline tests for Discord sign-in (OAuth callback, linking, invite claim)."""
import os
import sys
import time
import unittest
import uuid
from unittest import mock
from urllib.parse import parse_qs, urlparse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "src"))

from flask import Flask  # noqa: E402

import app_links  # noqa: E402
import database  # noqa: E402
import discord_link  # noqa: E402
from auth import create_user  # noqa: E402
from routes import auth_routes  # noqa: E402


class DiscordLinkTest(unittest.TestCase):
    def setUp(self):
        self.app = Flask(__name__)
        self.app.secret_key = "discord-link-test"
        self.app.register_blueprint(auth_routes.bp)
        database.init_db(self.app)
        self.client = self.app.test_client()
        with self.app.app_context():
            c = database._db()
            c.execute("delete from discord_links")
            c.execute("delete from discord_pending")
            c.commit()
        self._patches = [
            mock.patch.object(discord_link, "DISCORD_CLIENT_ID", "cid-123"),
            mock.patch.object(discord_link, "DISCORD_CLIENT_SECRET", "csecret"),
            mock.patch.object(discord_link, "DISCORD_REDIRECT_URI", ""),
            mock.patch.object(discord_link, "PUBLIC_URL", "https://glassmusic.example"),
            mock.patch.object(discord_link, "DISCORD_SCOPE", "identify"),
            mock.patch.object(discord_link, "INVITE_CODE", ""),
        ]
        for patcher in self._patches:
            patcher.start()

    def tearDown(self):
        for patcher in reversed(self._patches):
            patcher.stop()

    # ------------------------------------------------------------------ helpers
    def _user(self):
        name = f"discord{uuid.uuid4().hex[:8]}"
        with self.app.app_context():
            c = database._db()
            uid = create_user(c, name, "secret1")
        return uid, name

    def _invite(self, code):
        with self.app.app_context():
            c = database._db()
            c.execute(
                "insert into invite_codes(code, max_uses, uses, expires, active, created)"
                " values(?,?,?,?,?,?)",
                (code, 5, 0, 0, 1, time.time()),
            )
            c.commit()

    def _mock_discord(self, did="900001", username="DiscordUser"):
        token_response = mock.Mock(status_code=200)
        token_response.json.return_value = {"access_token": "discord-secret-token"}
        me_response = mock.Mock(status_code=200)
        me_response.json.return_value = {"id": did, "username": username, "global_name": username}
        post = mock.patch.object(discord_link.requests, "post", return_value=token_response)
        get = mock.patch.object(discord_link.requests, "get", return_value=me_response)
        return post, get

    def _authorize(self, query=""):
        resp = self.client.get("/api/auth/discord/authorize" + query)
        self.assertEqual(resp.status_code, 302)
        location = resp.headers["Location"]
        self.assertTrue(location.startswith("https://discord.com/oauth2/authorize?"))
        params = parse_qs(urlparse(location).query)
        self.assertEqual(params["client_id"], ["cid-123"])
        self.assertEqual(
            params["redirect_uri"],
            ["https://glassmusic.example/api/auth/discord/callback"],
        )
        self.assertEqual(params["scope"], ["identify"])
        state = params["state"][0]
        return state, params

    # ------------------------------------------------------------------ tests
    def test_unconfigured_server_returns_503_page(self):
        with mock.patch.object(discord_link, "DISCORD_CLIENT_ID", ""):
            resp = self.client.get("/api/auth/discord/authorize")
        self.assertEqual(resp.status_code, 503)
        self.assertIn(b"Discord is not configured", resp.data)

    def test_authorize_redirects_and_returns_json_for_native_clients(self):
        state, _ = self._authorize("?next=/settings&invite=abc")
        with self.client.session_transaction() as sess:
            self.assertEqual(sess["discord_oauth"]["state"], state)
            self.assertEqual(sess["discord_oauth"]["next"], "/settings")
        resp = self.client.get(
            "/api/auth/discord/authorize",
            headers={"Accept": "application/json"},
        )
        self.assertEqual(resp.status_code, 200)
        body = resp.get_json()
        self.assertIn("https://discord.com/oauth2/authorize?", body["url"])

    def test_stale_redirect_uri_falls_back_to_public_url(self):
        with mock.patch.object(discord_link, "DISCORD_REDIRECT_URI",
                               "https://old.invalid/api/auth/discord/callback"):
            _, params = self._authorize()
        self.assertEqual(
            params["redirect_uri"],
            ["https://glassmusic.example/api/auth/discord/callback"],
        )

    def test_callback_links_signed_in_account_without_storing_tokens(self):
        uid, _ = self._user()
        with self.client.session_transaction() as sess:
            sess["uid"] = uid
        state, _ = self._authorize()
        post, get = self._mock_discord()
        with post as post_mock, get as get_mock:
            resp = self.client.get(
                f"/api/auth/discord/callback?code=the-code&state={state}"
            )
        self.assertEqual(resp.status_code, 302)
        self.assertEqual(resp.headers["Location"], "/")
        self.assertEqual(post_mock.call_args.kwargs["data"]["code"], "the-code")
        self.assertEqual(get_mock.call_args.kwargs["headers"]["Authorization"],
                         "Bearer discord-secret-token")
        with self.app.app_context():
            c = database._db()
            row = c.execute("select * from discord_links where discord_id='900001'").fetchone()
            self.assertEqual(row["user_id"], uid)
            self.assertEqual(row["discord_username"], "DiscordUser")
            cols = {r["name"] for r in c.execute("pragma table_info(discord_links)")}
            self.assertEqual(cols, {"user_id", "discord_id", "discord_username", "created", "updated"})
            self.assertNotIn("discord-secret-token", repr(dict(row)))
        status = self.client.get("/api/auth/discord/status").get_json()
        self.assertTrue(status["linked"])
        self.assertEqual(status["discord_username"], "DiscordUser")
        self.assertTrue(status["configured"])
        resp = self.client.post("/api/auth/discord/unlink")
        self.assertEqual(resp.status_code, 200)
        self.assertFalse(self.client.get("/api/auth/discord/status").get_json()["linked"])

    def test_callback_rejects_tampered_state(self):
        resp = self.client.get("/api/auth/discord/callback?code=x&state=nope")
        self.assertEqual(resp.status_code, 403)
        self.assertIn(b"expired or was tampered", resp.data)

    def test_new_account_requires_friend_code_and_claim_finishes_it(self):
        state, _ = self._authorize("?app=1&device_hash=devhash")
        post, get = self._mock_discord(did="900002", username="newperson")
        with post, get:
            resp = self.client.get(f"/api/auth/discord/callback?code=c&state={state}")
        self.assertEqual(resp.status_code, 403)
        self.assertIn(b"Friend code required", resp.data)
        with self.app.app_context():
            c = database._db()
            pending = c.execute("select * from discord_pending where discord_id='900002'").fetchone()
            self.assertIsNotNone(pending)
            self.assertIsNone(c.execute(
                "select 1 from discord_links where discord_id='900002'"
            ).fetchone())
        code = "INV-" + uuid.uuid4().hex[:8].upper()
        self._invite(code)
        resp = self.client.post("/api/auth/discord/claim", json={"invite": code})
        self.assertEqual(resp.status_code, 302)
        self.assertTrue(resp.headers["Location"].startswith("glassmusic://oauth?token="))
        with self.app.app_context():
            c = database._db()
            row = c.execute("select * from discord_links where discord_id='900002'").fetchone()
            self.assertIsNotNone(row)
            self.assertEqual(c.execute(
                "select 1 from discord_pending where discord_id='900002'"
            ).fetchone(), None)

    def test_native_app_query_returns_device_token_redirect(self):
        uid, username = self._user()
        with self.app.app_context():
            c = database._db()
            c.execute(
                "insert into discord_links(user_id, discord_id, discord_username, created, updated)"
                " values(?,?,?,?,?)",
                (uid, "900003", "nativeuser", time.time(), time.time()),
            )
            c.commit()
        state, _ = self._authorize("?app=1&device_hash=abc123")
        post, get = self._mock_discord(did="900003", username="nativeuser")
        with post, get:
            resp = self.client.get(f"/api/auth/discord/callback?code=c&state={state}")
        self.assertEqual(resp.status_code, 302)
        location = resp.headers["Location"]
        self.assertTrue(location.startswith("glassmusic://oauth?"))
        params = parse_qs(urlparse(location).query)
        self.assertTrue(params["token"][0])
        self.assertEqual(params["username"], [username])
        with self.client.session_transaction() as sess:
            self.assertEqual(sess["uid"], uid)

    def test_link_ticket_links_and_redirects_back_to_native_app(self):
        uid, _ = self._user()
        with self.client.session_transaction() as sess:
            sess["uid"] = uid
        ticket_resp = self.client.post("/api/auth/discord/link-ticket")
        self.assertEqual(ticket_resp.status_code, 200)
        ticket = ticket_resp.get_json()["code"]
        state, _ = self._authorize(f"?link={ticket}")
        post, get = self._mock_discord(did="900004", username="ticketed")
        with post, get:
            resp = self.client.get(f"/api/auth/discord/callback?code=c&state={state}")
        self.assertEqual(resp.status_code, 302)
        self.assertEqual(resp.headers["Location"], "glassmusic://oauth?linked=discord")
        with self.app.app_context():
            c = database._db()
            row = c.execute("select * from discord_links where discord_id='900004'").fetchone()
            self.assertEqual(row["user_id"], uid)

    def test_link_ticket_route_requires_login(self):
        resp = self.client.post("/api/auth/discord/link-ticket")
        self.assertEqual(resp.status_code, 401)

    def test_discord_account_linked_to_another_user_is_rejected(self):
        uid, _ = self._user()
        with self.app.app_context():
            c = database._db()
            c.execute(
                "insert into discord_links(user_id, discord_id, discord_username, created, updated)"
                " values(?,?,?,?,?)",
                (uid, "900005", "owner", time.time(), time.time()),
            )
            c.commit()
        ticket = app_links.mint(uid + 999999)
        state, _ = self._authorize(f"?link={ticket}")
        post, get = self._mock_discord(did="900005", username="owner")
        with post, get:
            resp = self.client.get(f"/api/auth/discord/callback?code=c&state={state}")
        self.assertEqual(resp.status_code, 409)
        self.assertIn(b"already linked", resp.data)


if __name__ == "__main__":
    unittest.main()
