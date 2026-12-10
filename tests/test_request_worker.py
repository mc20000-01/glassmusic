"""Offline checks for the request worker's download process handling."""
import os
import sys
import tempfile
import time
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "src"))

from routes import system_routes  # noqa: E402


class _Conn:
    def execute(self, *args, **kwargs):
        return None

    def commit(self):
        pass


class RunDownloadCommandTests(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.old_read = system_routes.read_req_log
        self.old_scan = system_routes.scan_library
        system_routes.read_req_log = lambda rid, tail=4000: ""
        system_routes.scan_library = lambda *a, **k: True

    def tearDown(self):
        system_routes.read_req_log = self.old_read
        system_routes.scan_library = self.old_scan
        self._tmp.cleanup()
        with system_routes.running_lock:
            system_routes.running.pop(1, None)

    def test_completes_when_a_grandchild_keeps_stdout_open(self):
        """A lingering child must not block the worker on the stdout pipe."""
        logp = os.path.join(self._tmp.name, "1.log")
        # The child prints a line, starts a short-lived grandchild that
        # inherits stdout, then exits 0 without waiting for it.
        code = (
            "import subprocess, sys\n"
            "subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(5)'])\n"
            "print('downloader finished')\n"
        )
        started = time.monotonic()
        ok, cancelled = system_routes._run_download_command(
            1, {}, [sys.executable, "-c", code], logp, _Conn())
        elapsed = time.monotonic() - started
        self.assertTrue(ok)
        self.assertFalse(cancelled)
        self.assertLess(elapsed, 4.0)
        with open(logp) as fh:
            text = fh.read()
        self.assertIn("downloader finished", text)
        self.assertIn("exited with code 0", text)


if __name__ == "__main__":
    unittest.main()
