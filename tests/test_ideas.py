"""Offline tests for the user ideas endpoint.

Submissions are stored as plain text in a local file. These tests use a
throwaway Flask app, database and ideas file; no real userideas.md is touched.

    python -m pytest tests/test_ideas.py -q
"""
import sqlite3
from pathlib import Path

import pytest
from flask import Flask

ROOT = Path(__file__).resolve().parents[1]
import sys  # noqa: E402

sys.path.insert(0, str(ROOT / "src"))

import database  # noqa: E402
from database import close_db  # noqa: E402
from routes import ideas_routes  # noqa: E402


@pytest.fixture
def app_and_file(tmp_path, monkeypatch):
    db = tmp_path / "test.db"
    conn = sqlite3.connect(db)
    conn.executescript("""
        create table users(id integer primary key, username text, pw text,
            is_admin integer default 0, created real, rotur_id text,
            email text, notes text default '');
        create table tracks(id integer primary key);
    """)
    conn.executemany(
        "insert into users(id,username,pw,is_admin,created,rotur_id) values(?,?,?,?,?,?)",
        [(1, "alice", "hash", 0, 0, None), (2, "root", "hash", 1, 0, None)],
    )
    conn.commit()
    conn.close()

    ideas = tmp_path / "userideas.md"
    monkeypatch.setattr(database, "DB_PATH", str(db))
    monkeypatch.setattr(ideas_routes, "IDEAS_PATH", str(ideas))
    monkeypatch.setattr(ideas_routes, "_last_submission", {})
    monkeypatch.setattr(ideas_routes, "COOLDOWN_SECONDS", 30)

    app = Flask(__name__)
    app.config["TESTING"] = True
    app.secret_key = "ideas-test-key"
    app.register_blueprint(ideas_routes.bp)
    app.teardown_appcontext(close_db)
    return app, ideas


@pytest.fixture
def clients(app_and_file):
    app, _ = app_and_file

    def make(uid=None):
        client = app.test_client()
        if uid is not None:
            with client.session_transaction() as session:
                session["uid"] = uid
        return client

    return make


def test_anonymous_cannot_submit(clients, app_and_file):
    _, ideas = app_and_file
    assert clients().post("/api/ideas", json={"text": "hello"}).status_code == 401
    assert not ideas.exists()


def test_submission_is_sanitised_and_counted(clients, app_and_file):
    _, ideas = app_and_file
    response = clients(1).post("/api/ideas", json={"text": "add\r\nmore  ideas"})
    assert response.status_code == 200
    body = response.get_json()
    assert body["ok"] is True
    assert body["count"] == 1
    line = ideas.read_text(encoding="utf-8").strip()
    assert line.endswith("alice: add more ideas")
    assert "\n" not in line


def test_invalid_text_and_cooldown(clients):
    client = clients(1)
    assert client.post("/api/ideas", json={"text": ""}).status_code == 400
    assert client.post("/api/ideas", json={"text": "x" * 2001}).status_code == 400
    assert client.post("/api/ideas", json={"text": "first"}).status_code == 200
    limited = client.post("/api/ideas", json={"text": "second"})
    assert limited.status_code == 429
    assert limited.get_json()["retry_after"] > 0


def test_only_admins_can_read_submitted_text(clients, app_and_file):
    _, ideas = app_and_file
    clients(1).post("/api/ideas", json={"text": "secret suggestion"})
    listener = clients(1).get("/api/ideas").get_json()
    assert listener["count"] == 1
    assert "ideas" not in listener
    admin = clients(2).get("/api/ideas").get_json()
    assert admin["count"] == 1
    assert any("secret suggestion" in line for line in admin["ideas"])
