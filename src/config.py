"""glassmusic configuration — all environment-driven, with sensible defaults."""
import os

# Read deployments that still use the legacy variable prefix without keeping
# the old brand in source or breaking their existing environment files.
_legacy_env_prefix = "MC" + "MUSIC_"
_new_env_prefix = "GLASS" + "MUSIC_"
for _name in list(os.environ):
    if _name.startswith(_legacy_env_prefix):
        _new_name = _new_env_prefix + _name[len(_legacy_env_prefix):]
        if _new_name not in os.environ:
            os.environ[_new_name] = os.environ[_name]

HERE = os.path.dirname(os.path.abspath(__file__))

# Defaults point at the project root, not src/, so CLI tools (dedupe, scan)
# read the same database the service does even without the service env file.
PROJECT_DIR = os.path.dirname(HERE)
MUSIC_DIR = os.path.abspath(os.environ.get("MUSIC_DIR", os.path.join(PROJECT_DIR, "music")))
DATA_DIR = os.path.abspath(os.environ.get("DATA_DIR", os.path.join(PROJECT_DIR, "data")))
DL_SCRIPT = os.environ.get("DL_SCRIPT", os.path.join(HERE, "yt_playlist_to_mp3.py"))
DL_ARGS = os.environ.get("DL_ARGS", "--turbo")
STAGING_DIR = os.environ.get("STAGING_DIR", os.path.join(MUSIC_DIR, ".staging"))

INVITE_CODE = os.environ.get("INVITE_CODE", "")
AUTO_APPROVE = os.environ.get("AUTO_APPROVE", "1") == "1"
YT_ENRICH = os.environ.get("YT_ENRICH", "1") == "1"
# Fold duplicates after every library scan, not only at the end of a download.
DEDUPE_AFTER_SCAN = os.environ.get("DEDUPE_AFTER_SCAN", "1") == "1"
# 0 keeps a deliberately emptied library empty: start-up will not re-import
# files that are still on disk (downloads still trigger their own scan).
SCAN_ON_START = os.environ.get("SCAN_ON_START", "1").lower() not in ("0", "false", "no")
COOKIE_SECURE = os.environ.get("COOKIE_SECURE", "0") == "1"

# --------------------------------------------------------------------- RoturLink
# Sign in with Rotur is OAuth 2.0 + PKCE (S256) at api.rotur.dev.
# Scopes are "profile" (and optionally "email"); there is no openid scope.
# Status/activity writes need the account:profile permission, so ask for it up
# front; accounts linked before this change must re-run the sign-in.
ROTUR_APP = os.environ.get("ROTUR_APP", "")
ROTUR_SECRET = os.environ.get("ROTUR_SECRET", "")  # server-side only
ROTUR_BASE_URL = os.environ.get("ROTUR_BASE_URL", "https://api.rotur.dev").rstrip("/")
ROTUR_SCOPE = os.environ.get("ROTUR_SCOPE", "profile account:profile email")
ROTUR_AUTHORIZE_PATH = "/oauth/authorize"
ROTUR_TOKEN_PATH = "/oauth/token"
ROTUR_USERINFO_PATH = "/oauth/userinfo"
ROTUR_CALLBACK_PATH = "/api/auth/rotur/callback"
ROTUR_STATE_TTL = 600

# ------------------------------------------------------------------- Discord
# Discord OAuth 2.0 sign-in (authorization code) and the public client id the
# browser/device presence clients use for local Rich Presence. The secret stays
# on the server. Register <PUBLIC_URL>/api/auth/discord/callback in the Discord
# developer portal; older deployments may still set DISCORD_APPLICATION_ID.
DISCORD_CLIENT_ID = (
    os.environ.get("DISCORD_CLIENT_ID", "")
    or os.environ.get("DISCORD_APPLICATION_ID", "")
    or os.environ.get("DISCORD_APP_ID", "")
).strip()
DISCORD_CLIENT_SECRET = os.environ.get("DISCORD_CLIENT_SECRET", "").strip()
DISCORD_REDIRECT_URI = os.environ.get("DISCORD_REDIRECT_URI", "").strip()
DISCORD_SCOPE = os.environ.get("DISCORD_SCOPE", "identify").strip() or "identify"
DISCORD_CALLBACK_PATH = "/api/auth/discord/callback"
DISCORD_STATE_TTL = 600
# Optional uploaded Rich Presence asset key; clients can also set their own.
GLASSMUSIC_DISCORD_ASSET = os.environ.get("GLASSMUSIC_DISCORD_ASSET", "").strip()

# ------------------------------------------------------------- control channels
# Shared bot credential. Bots never hold user credentials.
BOT_TOKEN = os.environ.get("GLASSMUSIC_BOT_TOKEN", "")
BOT_USER = os.environ.get("GLASSMUSIC_BOT_USER", "")

# OriginChats: any REST chat bridge exposing the documented message contract.
ORIGINCHATS_BASE = os.environ.get("ORIGINCHATS_BASE", "").rstrip("/")
ORIGINCHATS_TOKEN = os.environ.get("ORIGINCHATS_TOKEN", "")
ORIGINCHATS_CHANNEL = os.environ.get("ORIGINCHATS_CHANNEL", "")

DASHBOARD_INTERVAL = float(os.environ.get("DASHBOARD_INTERVAL", "4"))

# ------------------------------------------------------------------ rate limiting
API_RATE_LIMIT = int(os.environ.get("API_RATE_LIMIT", "1200"))
API_RATE_WINDOW = float(os.environ.get("API_RATE_WINDOW", "60"))
API_BAN_BASE = float(os.environ.get("API_BAN_BASE", "10"))
API_BAN_MAX = float(os.environ.get("API_BAN_MAX", "600"))
API_BAN_WINDOW = float(os.environ.get("API_BAN_WINDOW", "1800"))
API_AUTH_LIMIT = int(os.environ.get("API_AUTH_LIMIT", "40"))
API_AUTH_WINDOW = float(os.environ.get("API_AUTH_WINDOW", "300"))
# Login/register/pairing/token failures: a sliding window per account/code and
# per client IP. Success clears the account/code counter, not the IP counter.
AUTH_THROTTLE_LIMIT = int(os.environ.get("AUTH_THROTTLE_LIMIT", "10"))
AUTH_THROTTLE_WINDOW = float(os.environ.get("AUTH_THROTTLE_WINDOW", "900"))
# X-Forwarded-* headers are only meaningful behind a proxy we control. Without
# this opt-in a client can spoof them and evade the per-IP throttle.
TRUST_PROXY = os.environ.get("TRUST_PROXY", "").strip().lower() in (
    "1", "true", "yes", "on",
)
# No cross-origin access unless an operator opts in. Leave empty for the
# same-origin web app and native clients (OkHttp/URLSession/Qt do not enforce
# CORS); set to one trusted origin, e.g. https://music.example.com, when a
# separate browser origin really needs the API. An empty value generates no
# usable Allow-Origin grant, so browsers reject cross-origin reads.
CORS_ORIGIN = os.environ.get("CORS_ORIGIN", "").strip()

# ----------------------------------------------------------------------- paths
DB_PATH = os.path.join(DATA_DIR, "glassmusic.db")
# One-time upgrade for self-hosted installs created before the brand rename.
# Move the old database and its SQLite sidecars before the first connection.
_legacy_db = os.path.join(DATA_DIR, "mc" + "music.db")
if not os.path.exists(DB_PATH) and os.path.exists(_legacy_db):
    for _suffix in ("", "-wal", "-shm"):
        _src = _legacy_db + _suffix
        if os.path.exists(_src):
            try:
                os.replace(_src, DB_PATH + _suffix)
            except OSError:
                pass
LOG_DIR = os.path.join(DATA_DIR, "logs")

# ----------------------------------------------------------------------- audio
AUDIO_EXTS = {".mp3", ".m4a", ".aac", ".opus", ".flac", ".wav", ".webm", ".ogg"}
YT_HOSTS = {
    "youtube.com", "www.youtube.com", "m.youtube.com",
    "music.youtube.com", "youtu.be",
}

os.makedirs(MUSIC_DIR, exist_ok=True)
os.makedirs(DATA_DIR, exist_ok=True)
os.makedirs(LOG_DIR, exist_ok=True)

# --------------------------------------------------------------------- session
SESSION_COOKIE_NAME = "glassmusic_session"
SESSION_COOKIE_SAMESITE = "Lax"
SESSION_COOKIE_HTTPONLY = True
PERMANENT_SESSION_LIFETIME = 60 * 60 * 24 * 90  # 90 days

# ------------------------------------------------------------------- mail / resets
# Password reset links and password-change notices go out over plain SMTP, so a
# self-hosted server needs no vendor account. With SMTP_HOST empty the reset
# endpoint still answers normally (no account enumeration) and simply does not
# send anything.
SMTP_HOST = os.environ.get("SMTP_HOST", "")
SMTP_PORT = int(os.environ.get("SMTP_PORT", "587"))
SMTP_USER = os.environ.get("SMTP_USER", "")
SMTP_PASSWORD = os.environ.get("SMTP_PASSWORD", "")
SMTP_FROM = os.environ.get("SMTP_FROM", "") or SMTP_USER
SMTP_STARTTLS = os.environ.get("SMTP_STARTTLS", "1") == "1"
# Reset links are single use and short lived.
RESET_TTL = int(os.environ.get("RESET_TTL", "3600"))
# Canonical hosted address. Used only where no request origin exists (bot
# processes, queued mail, activity sinks) so those never fall back to loopback.
DEFAULT_PUBLIC_URL = "https://glassmusic.sdisk.us"
# Absolute base for links in mail; falls back to the request's own origin.
PUBLIC_URL = os.environ.get("PUBLIC_URL", "").rstrip("/")

# ---------------------------------------------------------------------- assets
# Bump when the offline cache contract changes (audio/art caches are separate
# from the shell cache so an update never discards downloaded media). Shell 16
# ships the 4.3.4 theme/URL changes; older cached shells are invalidated.
SHELL_VERSION = os.environ.get("SHELL_VERSION", "18")
MEDIA_CACHE = "glassmusic-media-v1"
