"""Admin terminal endpoints: safe command palette and opt-in raw execution.

Security model (task 6): the allowlisted ``/run`` commands are fixed server-side
and never build a shell string. Raw ``/shell`` is OFF unless the server operator
sets ``GLASSMUSIC_ADMIN_SHELL=1`` in the server environment; it runs an argv list
with no shell, a hard 5s timeout, a minimal environment stripped of credentials,
a cwd limited to the configured data/music folders, and an audit line in
``data/admin-terminal.log``. Admin session/bearer auth is required for all three
endpoints; the browser UI is never trusted to enforce that.
"""
import json
import os
import re
import subprocess
import time

from flask import Blueprint, jsonify, request

from auth import _auth_uid, admin_required
from config import DATA_DIR, MUSIC_DIR
from database import _db

bp = Blueprint("terminal", __name__)

SHELL_FLAG = "GLASSMUSIC_ADMIN_SHELL"
SHELL_TIMEOUT = 5  # hard cap: never read from the request
MAX_ARGUMENTS = 16
MAX_TOKEN_LENGTH = 128
# Deliberately excludes quotes, whitespace, $, ;, |, &, <, >, backticks and
# backslashes: the raw endpoint builds an argv list, not a shell command line.
SAFE_TOKEN = re.compile(r"^[A-Za-z0-9_@%+=:./,\-]+$")
CREDENTIAL_NAME = re.compile(
    r"(TOKEN|PASSWORD|PASSWD|SECRET|KEY|CREDENTIAL|COOKIE|AUTH|SESSION|PRIVATE)",
    re.IGNORECASE,
)
# Only locale/path basics reach a child process. In particular no GLASSMUSIC_*,
# ROTUR_* or other credential-bearing environment variables.
SAFE_ENV_KEYS = ("PATH", "LANG", "LC_ALL", "HOME", "TMPDIR", "PYTHONIOENCODING")
AUDIT_PATH = os.path.join(DATA_DIR, "admin-terminal.log")
ALLOWED_COMMANDS = ("scan", "import-status", "requests-status", "stats")
_DESCRIPTIONS = {
    "scan": "Rescan the music folder into the library.",
    "import-status": "Show ZIP import cache and link counts.",
    "requests-status": "Count download requests by status.",
    "stats": "Counts from the library database.",
}


def shell_enabled():
    """True only when the server operator explicitly opted in."""
    return os.environ.get(SHELL_FLAG, "") == "1"


def _valid_token(token):
    return (isinstance(token, str) and 0 < len(token) <= MAX_TOKEN_LENGTH
            and bool(SAFE_TOKEN.fullmatch(token)))


def _parse_args(data):
    """Return (args, error); arguments are data, never shell syntax."""
    raw = data.get("args", [])
    if raw is None:
        raw = []
    if not isinstance(raw, list):
        return None, "args must be a list of strings"
    if len(raw) > MAX_ARGUMENTS:
        return None, f"too many arguments (max {MAX_ARGUMENTS})"
    for token in raw:
        if not _valid_token(token):
            return None, ("arguments may only contain letters, digits and "
                          "simple path characters; shell metacharacters are refused")
    return list(raw), None


def _redact(text):
    """Keep credentials out of both HTTP output and the audit file."""
    value = str(text or "")
    # Long values from credential-named env vars must never echo back, even if
    # a command prints its whole environment. Short values (PATH bits, flags)
    # are skipped so this does not blank out ordinary output.
    for name, secret in os.environ.items():
        if secret and len(secret) >= 8 and CREDENTIAL_NAME.search(name):
            value = value.replace(secret, "[redacted]")
    secretish = r"(?:token|password|passwd|secret|api[_-]?key|credential|authorization|pw)"
    value = re.sub(
        r"(?i)(\"[^\"]*" + secretish + r"[^\"]*\"\s*:\s*\")[^\"]*(\")",
        r"\1[redacted]\2", value,
    )
    value = re.sub(
        r"(?i)([-A-Za-z_]*" + secretish + r"[-A-Za-z_]*\s*[=:]\s*)[^\s,;]+",
        r"\1[redacted]", value,
    )
    value = re.sub(r"(?i)(Bearer\s+)[A-Za-z0-9._\-]+", r"\1[redacted]", value)
    value = re.sub(r"\b(?:mcd_|rsec_|ghp_|sk-)[A-Za-z0-9_\-]{8,}", "[redacted]", value)
    value = re.sub(r"(?i)\b(?:scrypt|pbkdf2_sha256|md5):[^\s,}]+", "[redacted]", value)
    return value


def _audit(event, command, args, cwd, exit_code=None, detail=""):
    """Append one JSON line; create the data dir if the server has not yet."""
    uid = _auth_uid()
    username = "unknown"
    if uid is not None:
        row = _db().execute("select username from users where id=?", (uid,)).fetchone()
        if row:
            username = row["username"]
    line = {
        "ts": time.time(),
        "user": username,
        "event": event,
        "command": _redact(" ".join([str(command), *[str(a) for a in args]])),
        "cwd": cwd,
        "exit_code": exit_code,
        "detail": _redact(detail),
    }
    os.makedirs(DATA_DIR, exist_ok=True)
    with open(AUDIT_PATH, "a", encoding="utf-8") as fh:
        fh.write(json.dumps(line, sort_keys=True) + "\n")


def _count(c, sql, params=()):
    return c.execute(sql, params).fetchone()["n"]


def _allowed_output(name, args):
    """Run a fixed, server-owned operation; return (output, error)."""
    if args == ["--help"]:
        return f"{name}: {_DESCRIPTIONS[name]}\nusage: {name} [--help]", None
    if args:
        return None, f"{name} takes no arguments"

    c = _db()
    if name == "stats":
        return "\n".join([
            f"users: {_count(c, 'select count(*) n from users')}",
            f"admins: {_count(c, 'select count(*) n from users where is_admin=1')}",
            f"tracks: {_count(c, 'select count(*) n from tracks')}",
            f"albums: {_count(c, 'select count(distinct album) n from tracks')}",
            f"playlists: {_count(c, 'select count(*) n from playlists')}",
            f"requests: {_count(c, 'select count(*) n from requests')}",
        ]), None
    if name == "requests-status":
        rows = c.execute(
            "select status, count(*) n from requests group by status order by status"
        ).fetchall()
        lines = [f"{r['status'] or 'unknown'}: {r['n']}" for r in rows]
        return "\n".join(lines) if lines else "no requests", None
    if name == "import-status":
        cache = os.path.join(DATA_DIR, ".zip_import_done.json")
        done = 0
        try:
            with open(cache, encoding="utf-8") as fh:
                loaded = json.load(fh)
            done = len(loaded) if isinstance(loaded, (list, dict)) else 0
        except (OSError, ValueError):
            pass
        return "\n".join([
            f"cached imports: {done}",
            f"linked sources: {_count(c, 'select count(*) n from track_sources')}",
            f"music dir: {MUSIC_DIR}",
        ]), None
    if name == "scan":
        from library_scan import scan_library

        scan_library(c)
        return "\n".join([
            f"tracks: {_count(c, 'select count(*) n from tracks')}",
            f"albums: {_count(c, 'select count(distinct album) n from tracks')}",
        ]), None
    return None, "command not allowlisted"


@bp.get("/api/admin/terminal/status")
@admin_required
def terminal_status():
    """Shape: {enabled, allowlist, cwd}. Raw shell is opt-in."""
    return jsonify(enabled=shell_enabled(), allowlist=list(ALLOWED_COMMANDS),
                   cwd=DATA_DIR)


@bp.post("/api/admin/terminal/run")
@admin_required
def terminal_run():
    """Run one of the fixed safe commands; never accepts a shell string."""
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify(error="expected a JSON object"), 400
    name = str(data.get("command") or "").strip().lower()
    if name not in ALLOWED_COMMANDS:
        _audit("rejected", name or "(empty)", [], "n/a",
               detail="command not allowlisted")
        return jsonify(error="command not allowlisted"), 403
    args, error = _parse_args(data)
    if error:
        _audit("rejected", name, [], "n/a", detail=error)
        return jsonify(error=error), 400
    output, error = _allowed_output(name, args)
    if error:
        _audit("rejected", name, args, "n/a", detail=error)
        return jsonify(error=error), 400
    _audit("allowlisted", name, args, DATA_DIR)
    return jsonify(command=name, output=_redact(output), exit_code=0)


@bp.post("/api/admin/terminal/shell")
@admin_required
def terminal_shell():
    """Opt-in raw argv execution: no shell, short timeout, clean env, audited."""
    data = request.get_json(silent=True) if request.is_json else {}
    if not isinstance(data, dict):
        data = {}
    command = str(data.get("command") or "").strip()
    cwd_key = str(data.get("cwd") or "data").lower()
    argv = command.split()
    args, error = _parse_args(data)
    if error or not argv:
        _audit("rejected", command, [], cwd_key, detail=error or "empty command")
        return jsonify(error=error or "command is required"), 400
    argv.extend(args)

    if len(argv) > MAX_ARGUMENTS + 8 or not all(_valid_token(part) for part in argv):
        _audit("rejected", command, args, cwd_key, detail="unsafe token")
        return jsonify(error=("commands and arguments may only contain letters, "
                              "digits and simple path characters; shell "
                              "metacharacters are refused")), 400
    if cwd_key not in ("data", "music"):
        _audit("rejected", command, args, cwd_key, detail="cwd outside data/music")
        return jsonify(error="cwd must be 'data' or 'music'"), 400
    if not shell_enabled():
        _audit("disabled", command, args, cwd_key)
        return jsonify(error=("raw shell is disabled; set GLASSMUSIC_ADMIN_SHELL=1 "
                              "in the server environment to enable it")), 403

    cwd = {"data": DATA_DIR, "music": MUSIC_DIR}[cwd_key]
    env = {key: os.environ[key] for key in SAFE_ENV_KEYS if key in os.environ}
    started = time.time()
    try:
        done = subprocess.run(  # nosec B603
            # argv list only: shell=False is the default, and every token was
            # validated above. No credential env vars reach the child.
            argv, cwd=cwd, env=env, stdin=subprocess.DEVNULL,
            capture_output=True, text=True, timeout=SHELL_TIMEOUT, check=False,
            shell=False,
        )
        output = (done.stdout or "") + (done.stderr or "")
        exit_code = done.returncode
        timed_out = False
        status = 200
    except subprocess.TimeoutExpired:
        output = f"command timed out after {SHELL_TIMEOUT}s"
        exit_code = None
        timed_out = True
        status = 504
    except OSError as exc:
        output = f"could not start command: {exc.strerror or exc.__class__.__name__}"
        exit_code = None
        timed_out = False
        status = 400

    _audit("executed", command, args, cwd, exit_code=exit_code, detail=output)
    return jsonify(command=_redact(" ".join(argv)), output=_redact(output),
                   exit_code=exit_code, timed_out=timed_out, cwd=cwd,
                   elapsed=round(time.time() - started, 3)), status


def _cookies_path():
    return os.path.join(DATA_DIR, "cookies.txt")


@bp.get("/api/admin/youtube/cookies")
@admin_required
def youtube_cookies_status():
    """Status of the server-side YouTube cookie jar (used by the downloader)."""
    path = _cookies_path()
    exists = os.path.isfile(path)
    size = os.path.getsize(path) if exists else 0
    mtime = os.path.getmtime(path) if exists else 0
    # Don't return cookie contents.
    return jsonify(configured=bool(exists and size > 0), bytes=size, updated=mtime)


@bp.post("/api/admin/youtube/cookies")
@admin_required
def youtube_cookies_save():
    """Store YouTube cookies (Netscape cookies.txt format) for the downloader.

    Admin/dev only. Contents are written to data/cookies.txt and never logged.
    """
    data = request.get_json(silent=True) or {}
    cookies = data.get("cookies")
    if not isinstance(cookies, str) or not cookies.strip():
        return jsonify(error="cookies (Netscape cookies.txt text) required"), 400
    # Basic sanity: must look like a netscape cookie file / have youtube domains.
    lowered = cookies.lower()
    if "youtube" not in lowered and "google" not in lowered and "# netscape" not in lowered:
        return jsonify(error="that doesn't look like YouTube cookies"), 400
    path = _cookies_path()
    os.makedirs(DATA_DIR, exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        fh.write(cookies.strip() + "\n")
    os.chmod(tmp, 0o600)
    os.replace(tmp, path)
    _audit("youtube_cookies", "youtube-cookies", [], DATA_DIR, detail=f"updated ({len(cookies)} bytes)")
    return jsonify(ok=True, bytes=os.path.getsize(path))


@bp.delete("/api/admin/youtube/cookies")
@admin_required
def youtube_cookies_delete():
    path = _cookies_path()
    try:
        os.remove(path)
    except FileNotFoundError:
        pass
    _audit("youtube_cookies", "youtube-cookies", ["delete"], DATA_DIR, detail="deleted")
    return jsonify(ok=True)
