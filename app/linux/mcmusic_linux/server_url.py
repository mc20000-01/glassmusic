"""One server-URL contract shared by the Qt and terminal clients.

Windows, macOS and Linux run the same Python package, so a single default and a
single normalizer are the only way the three platforms can agree. The hosted URL
is the shipped default; self-hosters may point at any HTTPS host, or at a local
/private host over plain HTTP.
"""
from __future__ import annotations

import ipaddress
from urllib.parse import urlsplit

DEFAULT_SERVER = "https://glassmusic.sdisk.us"
"""Canonical hosted API address used when nothing was configured."""

LEGACY_LOOPBACK_SERVER = "http://127.0.0.1:8000"
"""Old shipped default; migrated to :data:`DEFAULT_SERVER` on upgrade."""


def _host_of(value: str) -> str:
    """Hostname of a bare host or a full URL, without raising on IPv6."""
    probe = value if "://" in value else "//" + value
    try:
        return (urlsplit(probe).hostname or "").lower().rstrip(".")
    except ValueError:
        return ""


def is_local_host(host: str) -> bool:
    """Loopback, private-network and ``.local`` hosts may stay on HTTP."""
    value = (host or "").lower().rstrip(".")
    if not value:
        return False
    if value in ("localhost", "ip6-localhost") or value.endswith(".local"):
        return True
    try:
        address = ipaddress.ip_address(value)
    except ValueError:
        return False
    return bool(address.is_loopback or address.is_private or address.is_link_local)


def normalize_server_url(raw: str, fallback: str = DEFAULT_SERVER) -> str:
    """Return a canonical base URL with no trailing slash and no ``/api`` tail.

    Bare private hosts get ``http://`` (LAN servers); everything else gets
    ``https://``. An explicitly typed ``http://`` public host is left alone so
    :func:`validate_server_url` can reject it rather than silently rewrite what
    the operator typed.
    """
    value = str(raw or "").strip()
    if not value:
        return fallback.rstrip("/")
    if "://" not in value:
        value = ("http://" if is_local_host(_host_of(value)) else "https://") + value
    value = value.rstrip("/")
    if value.endswith("/api"):
        value = value[:-4].rstrip("/")
    return value


def validate_server_url(url: str) -> str:
    """Reject a base that would leak credentials over an insecure connection."""
    value = str(url or "").strip()
    parts = urlsplit(value)
    scheme = parts.scheme.lower()
    host = (parts.hostname or "").lower()
    if scheme == "https" and parts.netloc:
        return value
    if scheme == "http" and is_local_host(host):
        return value
    raise ValueError(f"refusing to send credentials over an insecure URL: {value!r}")


def api_url(base: str, path: str) -> str:
    return f"{normalize_server_url(base).rstrip('/')}/api/{str(path).lstrip('/')}"


def web_url(base: str, path: str) -> str:
    return f"{normalize_server_url(base).rstrip('/')}/{str(path).lstrip('/')}"
