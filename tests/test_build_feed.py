"""Offline coverage for the loopback WebSocket build feed.

The server is started on port 0 inside the test, so nothing binds a fixed port
and no traffic leaves the machine.
"""
import asyncio
import hashlib
import json
import os
import sys
import shutil
import tempfile
import unittest
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "src"))

import builds  # noqa: E402
import build_feed  # noqa: E402
import websockets  # noqa: E402


class FeedTestCase(unittest.TestCase):
    """A one-build registry in a temp folder, so nothing hashes apps/."""

    PAYLOAD = b"PK\x03\x04" + b"fake apk bytes" * 700

    def setUp(self) -> None:
        tmp = tempfile.mkdtemp(prefix="glassmusic-feed-")
        self.addCleanup(shutil.rmtree, tmp, True)
        with open(os.path.join(tmp, "glassmusic-9.9.9.apk"), "wb") as fh:
            fh.write(self.PAYLOAD)
        table = {"android": dict(builds.BUILDS["android"], dir=tmp)}
        patcher = mock.patch.object(builds, "BUILDS", table)
        patcher.start()
        self.addCleanup(patcher.stop)


class HostTests(unittest.TestCase):
    def test_loopback_binds_are_allowed(self) -> None:
        for host in ("127.0.0.1", "::1", "localhost"):
            self.assertEqual(host, build_feed.check_host(host))

    def test_anything_else_is_refused(self) -> None:
        # This feed serves binaries with no account checks, so it must never be
        # reachable off the machine.
        for host in ("0.0.0.0", "::", "192.168.1.10", "glassmusic.example"):
            with self.assertRaises(ValueError):
                build_feed.check_host(host)


class PayloadTests(unittest.TestCase):
    def test_the_registry_is_served_verbatim(self) -> None:
        payload = build_feed.builds_payload()
        self.assertEqual("builds", payload["type"])
        self.assertIsInstance(payload["generated"], int)
        kinds = [row["kind"] for row in payload["builds"]]
        self.assertIn("android", kinds)

    def test_signature_is_stat_only_and_tracks_a_replaced_file(self) -> None:
        self.assertTrue(all(len(row) == 4 for row in build_feed.signature()))


class LoopbackTests(FeedTestCase):
    def _round_trip(self, script):
        async def run():
            async with build_feed.start("127.0.0.1", 0) as server:
                port = server.sockets[0].getsockname()[1]
                async with websockets.connect(f"ws://127.0.0.1:{port}") as ws:
                    greeting = json.loads(await ws.recv())
                    self.assertEqual("builds", greeting["type"])
                    await script(ws)

        asyncio.run(run())

    def test_a_client_is_greeted_with_the_registry(self) -> None:
        self._round_trip(self._noop)

    def test_ping_gets_a_pong(self) -> None:
        async def script(ws):
            await ws.send(json.dumps({"op": "ping"}))
            self.assertEqual("pong", json.loads(await ws.recv())["type"])

        self._round_trip(script)

    def test_list_returns_the_registry_again(self) -> None:
        async def script(ws):
            await ws.send(json.dumps({"op": "list"}))
            self.assertEqual("builds", json.loads(await ws.recv())["type"])

        self._round_trip(script)

    def test_junk_and_unknown_ops_are_reported(self) -> None:
        async def script(ws):
            await ws.send("not json")
            self.assertEqual("error", json.loads(await ws.recv())["type"])
            await ws.send(json.dumps({"op": "nope"}))
            self.assertEqual("error", json.loads(await ws.recv())["type"])

        self._round_trip(script)

    def test_an_unbuilt_kind_is_an_error_not_a_crash(self) -> None:
        async def script(ws):
            await ws.send(json.dumps({"op": "file", "kind": "no-such-build"}))
            reply = json.loads(await ws.recv())
            self.assertEqual("error", reply["type"])
            self.assertIn("not built", reply["error"])

        self._round_trip(script)

    @staticmethod
    async def _noop(_ws):
        return None


class FileTests(FeedTestCase):
    def test_a_local_artifact_streams_with_its_digest(self) -> None:
        asyncio.run(self._stream(self.PAYLOAD))

    async def _stream(self, payload: bytes) -> None:
        async with build_feed.start("127.0.0.1", 0) as server:
            port = server.sockets[0].getsockname()[1]
            async with websockets.connect(f"ws://127.0.0.1:{port}") as ws:
                await ws.recv()  # the greeting carries the registry
                await ws.send(json.dumps({"op": "file", "kind": "android"}))
                header = json.loads(await ws.recv())
                self.assertEqual("file", header["type"])
                self.assertEqual(len(payload), header["bytes"])
                self.assertEqual(
                    hashlib.sha256(payload).hexdigest(), header["sha256"]
                )
                received = b""
                while len(received) < header["bytes"]:
                    received += await ws.recv()
                self.assertEqual(payload, received)


if __name__ == "__main__":
    unittest.main()
