"""A loopback WebSocket that hands out the builds this server ships.

The HTTP registry (`/api/builds`) is built for browsers: one request, one JSON
body, then a separate authenticated download. Clients that stay open and want
to be told when a build changes — the desktop updater, a script pulling a fresh
APK onto a test phone, a dev loop — can instead connect to this feed.

It answers with exactly the same registry entries, and streams an artifact's
bytes itself, so a client never has to guess at a URL or a size.

Protocol (JSON text frames; files arrive as binary frames):

    client -> {"op": "list"}
    server -> {"type": "builds", "generated": <unix>, "builds": [...]}

    client -> {"op": "file", "kind": "android"}
    server -> {"type": "file", "kind": ..., "file": ..., "bytes": ...,
               "sha256": ...}
    server -> <binary chunks until "bytes" have been sent>

    client -> {"op": "ping"}      server -> {"type": "pong"}
    anything else                 server -> {"type": "error", "error": ...}

A connected client also gets an unsolicited `builds` message whenever the
registry changes (a new build landed, or an artifact was replaced).

The feed only ever binds loopback: it serves the same signed binaries the
public download page does, with none of the rate limiting or account checks in
front of them, so it must not be reachable from another machine.
"""
from __future__ import annotations

import asyncio
import hashlib
import json
import os
import time

import websockets
from websockets.exceptions import ConnectionClosed

LOOPBACK_HOSTS = {"127.0.0.1", "::1", "localhost"}
DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 8765
CHUNK = 256 * 1024
WATCH_SECONDS = 5.0


def check_host(host):
    """Refuse to bind anything but loopback."""
    if host not in LOOPBACK_HOSTS:
        raise ValueError(
            f"the build feed only binds loopback, refusing {host!r}"
        )
    return host


def builds_payload():
    """The registry entries this machine built, plus a timestamp.

    ``remote=False`` keeps the feed honest and fast: it never advertises — or
    silently downloads — a build from somebody else's release, so what a client
    sees here is exactly the bytes it can pull from this server.
    """
    import builds as registry

    return {
        "type": "builds",
        "generated": int(time.time()),
        "builds": registry.all_builds(remote=False),
    }


def signature():
    """What a client-visible change would alter; compared to detect updates.

    Stats only (see `builds.local_signature`), because the alternative —
    hashing every published artifact — costs seconds on a real apps/ folder and
    would run again every watch tick.
    """
    import builds as registry

    return registry.local_signature()


def _error(message):
    return json.dumps({"type": "error", "error": message})


def _describe_file(kind):
    """(path, name, header) for [kind], or None when it is not built.

    The digest is computed here rather than trusted from the registry so the
    bytes a client receives can be checked against what it was told to expect.
    """
    import builds as registry

    got = registry.attachment(kind, remote=False)
    if got is None:
        return None
    path, name, _mimetype = got
    digest = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            digest.update(chunk)
    header = {
        "type": "file",
        "kind": kind,
        "file": name,
        "bytes": os.path.getsize(path),
        "sha256": digest.hexdigest(),
    }
    return path, header


async def _send_file(ws, kind):
    found = _describe_file(kind)
    if found is None:
        await ws.send(_error(f"{kind!r} is not built on this server"))
        return
    path, header = found
    await ws.send(json.dumps(header))
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(CHUNK), b""):
            await ws.send(chunk)


async def _answer(ws, raw):
    try:
        message = json.loads(raw)
    except (TypeError, ValueError):
        await ws.send(_error("expected a JSON object"))
        return
    if not isinstance(message, dict):
        await ws.send(_error("expected a JSON object"))
        return
    op = message.get("op")
    if op == "list":
        await ws.send(json.dumps(builds_payload()))
    elif op == "ping":
        await ws.send(json.dumps({"type": "pong"}))
    elif op == "file":
        kind = message.get("kind")
        await _send_file(ws, kind if isinstance(kind, str) else "")
    else:
        await ws.send(_error(f"unknown op {op!r}"))


async def _handler(ws, _path=None):
    last = signature()
    await ws.send(json.dumps(builds_payload()))
    while True:
        try:
            raw = await asyncio.wait_for(ws.recv(), timeout=WATCH_SECONDS)
        except asyncio.TimeoutError:
            current = signature()
            if current != last:
                last = current
                await ws.send(json.dumps(builds_payload()))
            continue
        except ConnectionClosed:
            return
        last = signature()
        await _answer(ws, raw)


def start(host=DEFAULT_HOST, port=DEFAULT_PORT):
    """An awaitable server; tests bind port 0 and read the real port back."""
    check_host(host)
    return websockets.serve(_handler, host, port)


async def _serve_forever(host, port):
    async with start(host, port) as server:
        bound = server.sockets[0].getsockname()[1]
        print(f"build feed: ws://{host}:{bound}", flush=True)
        await asyncio.Future()


def main():
    port = int(os.environ.get("GLASSMUSIC_BUILD_FEED_PORT", DEFAULT_PORT))
    asyncio.run(_serve_forever(DEFAULT_HOST, port))


if __name__ == "__main__":
    main()
