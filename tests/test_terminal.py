"""Offline tests for the admin terminal blueprint.

Everything runs against a throwaway Flask app and SQLite file; no network, no
real shell and no operator data are touched. ``tests/conftest.py`` keeps the
server's DB away from live data, and each fixture repoints the module at its own
tmp_path for full isolation.

    python -m pytest tests/test_terminal.py -q
"""
import json
import re
import sqlite3
import subprocess
from pathlib import Path

import pytest
from flask import Flask

ROOT = Path(__file__).resolve().parents[1]
import sys  # noqa: E402

sys.path.insert(0, str(ROOT / "src"))

import database  # noqa: E402
from database import close_db  # noqa: E402
from routes import terminal_routes  # noqa: E402

STATUS_URL = "/api/admin/terminal/status"
RUN_URL = "/api/admin/terminal/run"
SHELL_URL = "/api/admin/terminal/shell"
CREDENTIAL_NAME = re.compile(
    r"(TOKEN|PASSWORD|PASSWD|SECRET|KEY|CREDENTIAL|COOKIE|AUTH|SESSION|PRIVATE)",
    re.IGNORECASE,
)


@pytest.fixture
def app_and_dirs(tmp_path, monkeypatch):
    data = tmp_path / "data"
    music = tmp_path / "music"
    data.mkdir()
    music.mkdir()
    db = tmp_path / "test.db"

    conn = sqlite3.connect(db)
    conn.executescript("""
        create table users(id integer primary key, username text, pw text,
            is_admin integer default 0, created real, rotur_id text,
            email text, notes text default '');
        create table tracks(id integer primary key, album text);
        create table playlists(id integer primary key);
        create table requests(id integer primary key, status text);
        create table track_sources(id integer primary key);
    """)
    conn.executemany(
        "insert into users(id,username,pw,is_admin,created,rotur_id) values(?,?,?,?,?,?)",
        [(1, "root", "hash", 1, 0, None), (2, "guest", "hash", 0, 0, None)],
    )
    conn.commit()
    conn.close()

    monkeypatch.setattr(database, "DB_PATH", str(db))
    monkeypatch.setattr(terminal_routes, "DATA_DIR", str(data))
    monkeypatch.setattr(terminal_routes, "MUSIC_DIR", str(music))
    monkeypatch.setattr(terminal_routes, "AUDIT_PATH", str(data / "admin-terminal.log"))
    monkeypatch.setenv("GLASSMUSIC_ADMIN_SHELL", "0")

    app = Flask(__name__)
    app.config["TESTING"] = True
    app.secret_key = "terminal-test-key"
    app.register_blueprint(terminal_routes.bp)
    app.teardown_appcontext(close_db)
    return app, data, music


@pytest.fixture
def clients(app_and_dirs):
    app, _data, _music = app_and_dirs

    def make(uid=None):
        client = app.test_client()
        if uid is not None:
            with client.session_transaction() as session:
                session["uid"] = uid
        return client

    return make


def test_status_is_admin_only_and_has_the_documented_shape(clients, app_and_dirs, monkeypatch):
    _app, data, _music = app_and_dirs
    admin, guest, anon = clients(1), clients(2), clients()
    monkeypatch.setenv("GLASSMUSIC_ADMIN_SHELL", "1")

    assert anon.get(STATUS_URL).status_code == 401
    assert guest.get(STATUS_URL).status_code == 403
    for url in (RUN_URL, SHELL_URL):
        assert anon.post(url, json={"command": "stats"}).status_code == 401
        assert guest.post(url, json={"command": "stats"}).status_code == 403

    resp = admin.get(STATUS_URL)
    assert resp.status_code == 200
    body = resp.get_json()
    assert set(body) == {"enabled", "allowlist", "cwd"}
    assert body["enabled"] is True
    assert set(body["allowlist"]) == {
        "scan", "import-status", "requests-status", "stats",
    }
    assert body["cwd"] == str(data)


def test_raw_shell_is_disabled_by_default(clients, monkeypatch):
    admin = clients(1)
    monkeypatch.setenv("GLASSMUSIC_ADMIN_SHELL", "0")

    def no_run(*_args, **_kwargs):
        raise AssertionError("subprocess must not start while shell is disabled")

    monkeypatch.setattr(terminal_routes.subprocess, "run", no_run)
    resp = admin.post(SHELL_URL, json={"command": "echo", "args": ["hi"]})
    assert resp.status_code == 403
    assert "disabled" in resp.get_json()["error"]


def test_run_enforces_the_allowlist(clients):
    admin = clients(1)

    denied = admin.post(RUN_URL, json={"command": "rm", "args": ["-rf", "/"]})
    assert denied.status_code == 403
    assert "not allowlisted" in denied.get_json()["error"]

    bad_args = admin.post(RUN_URL, json={"command": "stats", "args": ["; id"]})
    assert bad_args.status_code == 400

    ok = admin.post(RUN_URL, json={"command": "stats", "args": []})
    assert ok.status_code == 200
    body = ok.get_json()
    assert body["command"] == "stats"
    assert body["exit_code"] == 0
    assert "users: 2" in body["output"]


@pytest.mark.parametrize("command", [
    "echo; id", "echo | id", "echo && id", "echo $(id)",
    "echo `id`", "echo > /tmp/pwned", "echo 'quoted'",
])
def test_shell_refuses_metacharacters_and_foreign_cwd(clients, monkeypatch, command):
    admin = clients(1)
    monkeypatch.setenv("GLASSMUSIC_ADMIN_SHELL", "1")
    calls = []

    def fake_run(argv, **_kwargs):
        calls.append(argv)
        return subprocess.CompletedProcess(argv, 0, "ok\n", "")

    monkeypatch.setattr(terminal_routes.subprocess, "run", fake_run)

    resp = admin.post(SHELL_URL, json={"command": command})
    assert resp.status_code == 400
    assert not calls

    resp = admin.post(SHELL_URL, json={"command": "echo", "args": ["ok"], "cwd": "/etc"})
    assert resp.status_code == 400
    assert not calls


def test_shell_audits_runs_with_clean_env_and_redacted_output(clients, app_and_dirs, monkeypatch):
    admin = clients(1)
    _app, data, _music = app_and_dirs
    monkeypatch.setenv("GLASSMUSIC_ADMIN_SHELL", "1")
    monkeypatch.setenv("GLASSMUSIC_BOT_TOKEN", "bot-secret-123456")
    monkeypatch.setenv("ROTUR_SECRET", "rotur-secret-123456")

    captured = {}

    def fake_run(argv, **kwargs):
        captured["argv"] = argv
        captured["kwargs"] = kwargs
        return subprocess.CompletedProcess(
            argv, 0, "hello\n", "ROTUR_SECRET=rotur-secret-123456\nBearer mcd_abcdefgh1234\n"
        )

    monkeypatch.setattr(terminal_routes.subprocess, "run", fake_run)

    resp = admin.post(SHELL_URL, json={"command": "echo", "args": ["ok"], "cwd": "data"})
    assert resp.status_code == 200
    body = resp.get_json()
    assert body["exit_code"] == 0
    assert body["cwd"] == str(data)
    assert "hello" in body["output"]
    assert "rotur-secret-123456" not in body["output"]
    assert "mcd_abcdefgh1234" not in body["output"]

    kwargs = captured["kwargs"]
    assert captured["argv"] == ["echo", "ok"]
    assert kwargs["cwd"] == str(data)
    assert kwargs["timeout"] <= 10
    assert kwargs.get("shell", False) is False
    assert not any(CREDENTIAL_NAME.search(name) for name in kwargs["env"])
    assert "GLASSMUSIC_BOT_TOKEN" not in kwargs["env"]
    assert "ROTUR_SECRET" not in kwargs["env"]

    audit = data / "admin-terminal.log"
    assert audit.is_file(), "audit log must be created on demand"
    line = json.loads(audit.read_text(encoding="utf-8").splitlines()[-1])
    assert line["event"] == "executed"
    assert line["user"] == "root"
    assert line["cwd"] == str(data)
    assert line["exit_code"] == 0
    assert "rotur-secret-123456" not in json.dumps(line)
    assert "bot-secret-123456" not in json.dumps(line)
    assert line["command"] == "echo ok"


def test_shell_timeout_is_bounded_and_audited(clients, app_and_dirs, monkeypatch):
    admin = clients(1)
    _app, data, _music = app_and_dirs
    monkeypatch.setenv("GLASSMUSIC_ADMIN_SHELL", "1")

    def timeout(argv, **kwargs):
        raise subprocess.TimeoutExpired(argv, kwargs["timeout"])

    monkeypatch.setattr(terminal_routes.subprocess, "run", timeout)
    resp = admin.post(SHELL_URL, json={"command": "sleep"})
    assert resp.status_code == 504
    assert resp.get_json()["timed_out"] is True
    line = json.loads((data / "admin-terminal.log").read_text().splitlines()[-1])
    assert line["exit_code"] is None
    assert line["event"] == "executed"


if __name__ == "__main__":
    raise SystemExit(pytest.main([__file__]))
