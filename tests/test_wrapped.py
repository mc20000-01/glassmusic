"""Offline coverage for Wrapped period math, aggregation, retention and exports.

The recap engine is pure Python over an isolated SQLite connection, so these
tests never touch a real database or the network. A small integration class at
the end exercises the opt-in API against the throwaway server fixture.
"""
import json
import os
import sqlite3
import sys
import unittest
from datetime import datetime
from zoneinfo import ZoneInfo

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "src"))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import wrapped  # noqa: E402

SCHEMA = """
create table users(id integer primary key, username text);
create table settings(user_id integer primary key, data text);
create table tracks(
  id integer primary key, title text, artist text, album text, genre text,
  duration real, themes text
);
create table listening_events(
  id integer primary key, user_id integer, track_id integer, ts real,
  event text, position real, duration real, client text
);
create table plays(
  id integer primary key, user_id integer, track_id integer, ts real,
  completed integer default 0
);
create table likes(user_id integer, track_id integer, ts real);
create table wrapped_snapshots(
  id integer primary key, user_id integer, kind text, period_key text,
  starts_at real, ends_at real, timezone text, generated_at real, data text,
  share_token text unique, published integer default 0
);
"""


def make_db(uid=1):
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    conn.executescript(SCHEMA)
    conn.execute("insert into users(id, username) values(?, ?)", (uid, "listener"))
    conn.execute("insert into settings(user_id, data) values(?, ?)",
                 (uid, json.dumps({"theme": "sand", "wrapped_enabled": True,
                                   "timezone": "UTC"})))
    conn.execute(
        "insert into tracks values(?,?,?,?,?,?,?)",
        (1, "Night Drive", "Aster", "Night Album", "synthwave", 180,
         json.dumps(["Night"])),
    )
    conn.execute(
        "insert into tracks values(?,?,?,?,?,?,?)",
        (2, "Morning Light", "Birch", "Day Album", "folk", 120,
         json.dumps(["Morning"])),
    )
    conn.execute(
        "insert into tracks values(?,?,?,?,?,?,?)",
        (3, "Repeat", "Aster", "Night Album", "synthwave", 240,
         json.dumps(["Night"])),
    )
    conn.commit()
    return conn


def ts(year, month, day, hour=0, minute=0, tz="UTC"):
    return datetime(year, month, day, hour, minute, tzinfo=ZoneInfo(tz)).timestamp()


def add_event(conn, track_id, when, event="play", duration=None, uid=1):
    conn.execute(
        """insert into listening_events(user_id, track_id, ts, event, position, duration, client)
           values(?,?,?,?,0,?, 'web')""",
        (uid, track_id, when, event, duration),
    )


class PeriodMathTests(unittest.TestCase):
    def test_month_window_is_local_midnight_to_midnight(self):
        start, end = wrapped.month_window(2026, 3, "Europe/London")
        self.assertEqual(datetime.fromtimestamp(start, ZoneInfo("Europe/London")),
                         datetime(2026, 3, 1, tzinfo=ZoneInfo("Europe/London")))
        self.assertEqual(datetime.fromtimestamp(end, ZoneInfo("Europe/London")),
                         datetime(2026, 4, 1, tzinfo=ZoneInfo("Europe/London")))
        # March in London starts before the DST switch, April after it.
        self.assertEqual(int(end - start), 31 * 86400 - 3600)

    def test_december_month_wraps_to_next_year(self):
        start, end = wrapped.month_window(2026, 12, "UTC")
        self.assertEqual(datetime.fromtimestamp(start, ZoneInfo("UTC")),
                         datetime(2026, 12, 1, tzinfo=ZoneInfo("UTC")))
        self.assertEqual(datetime.fromtimestamp(end, ZoneInfo("UTC")),
                         datetime(2027, 1, 1, tzinfo=ZoneInfo("UTC")))

    def test_year_window_runs_jan_first_to_dec_first_0100(self):
        start, end = wrapped.year_window(2026, "Europe/London")
        tz = ZoneInfo("Europe/London")
        self.assertEqual(datetime.fromtimestamp(start, tz),
                         datetime(2026, 1, 1, tzinfo=tz))
        self.assertEqual(datetime.fromtimestamp(end, tz),
                         datetime(2026, 12, 1, 1, 0, tzinfo=tz))
        self.assertEqual(wrapped.year_publish_at(2026, "Europe/London"), end)

    def test_latest_year_waits_for_the_dec_1_publish_time(self):
        self.assertEqual(
            wrapped.latest_year_key(ts(2026, 11, 30, 23, 59), "UTC"), 2025)
        self.assertEqual(
            wrapped.latest_year_key(ts(2026, 12, 1, 0, 59), "UTC"), 2025)
        self.assertEqual(
            wrapped.latest_year_key(ts(2026, 12, 1, 1, 0), "UTC"), 2026)

    def test_recent_months_crosses_the_year_boundary(self):
        months = wrapped.recent_months(ts(2026, 1, 15), "UTC", count=3)
        self.assertEqual(months, [(2025, 12), (2025, 11), (2025, 10)])

    def test_invalid_timezone_falls_back_to_utc(self):
        self.assertEqual(wrapped.valid_timezone("Europe/London"), "Europe/London")
        for bad in ("", None, "Mars/Olympus", "localtime", "Factory"):
            self.assertEqual(wrapped.valid_timezone(bad), "")
        self.assertEqual(str(wrapped.zone("Mars/Olympus")), "UTC")


class AggregationTests(unittest.TestCase):
    def setUp(self):
        self.conn = make_db()
        add_event(self.conn, 1, ts(2026, 3, 2, 22, 30), "play", 180)
        add_event(self.conn, 1, ts(2026, 3, 2, 22, 33), "complete", 180)
        add_event(self.conn, 2, ts(2026, 3, 2, 22, 45), "play", 120)
        add_event(self.conn, 2, ts(2026, 3, 2, 22, 47), "skip", 120)
        add_event(self.conn, 3, ts(2026, 3, 3, 23, 0), "play", 240)
        add_event(self.conn, 3, ts(2026, 3, 3, 23, 4), "complete", 240)
        add_event(self.conn, 1, ts(2026, 3, 4, 7, 0), "play", 180)
        self.conn.execute("insert into likes values(1, 1, ?)", (ts(2026, 3, 2),))
        self.conn.commit()
        start, end = wrapped.month_window(2026, 3, "UTC")
        self.stats = wrapped.collect_stats(self.conn, 1, start, end, "UTC")

    def tearDown(self):
        self.conn.close()

    def test_totals_follow_events(self):
        totals = self.stats["totals"]
        self.assertEqual(totals["plays"], 4)
        self.assertEqual(totals["minutes"], 12)
        self.assertEqual(totals["completions"], 2)
        self.assertEqual(totals["skips"], 1)
        self.assertEqual(totals["likes"], 1)
        self.assertEqual(totals["tracks"], 3)
        self.assertEqual(totals["artists"], 2)

    def test_top_track_ranks_by_plays_and_finishes(self):
        top = self.stats["top_tracks"]
        self.assertEqual(top[0]["id"], 1)
        self.assertEqual(top[0]["plays"], 2)
        self.assertEqual(top[0]["minutes"], 6.0)
        self.assertEqual(self.stats["top_artists"][0]["name"], "Aster")

    def test_days_hours_and_persona(self):
        self.assertEqual(self.stats["busiest_day"]["plays"], 2)
        self.assertEqual(self.stats["busiest_day"]["date"], "2026-03-02")
        self.assertEqual(self.stats["busiest_hour"]["hour"], 22)
        self.assertEqual(self.stats["longest_streak"]["days"], 3)
        self.assertEqual(self.stats["persona"]["key"], "night")
        self.assertEqual(self.stats["first_track"]["title"], "Night Drive")

    def test_monthly_series_is_present_for_a_year_only(self):
        self.assertEqual(self.stats["monthly"], [])
        start, end = wrapped.year_window(2026, "UTC")
        year = wrapped.collect_stats(self.conn, 1, start, end, "UTC")
        self.assertEqual(len(year["monthly"]), 12)
        self.assertEqual(year["monthly"][2]["plays"], 4)

    def test_empty_period_reports_a_quiet_persona(self):
        start, end = wrapped.month_window(2025, 1, "UTC")
        stats = wrapped.collect_stats(self.conn, 1, start, end, "UTC")
        self.assertEqual(stats["totals"]["plays"], 0)
        self.assertEqual(stats["persona"]["key"], "quiet")


class SnapshotTests(unittest.TestCase):
    def setUp(self):
        self.conn = make_db()

    def tearDown(self):
        self.conn.close()

    def test_build_snapshot_needs_listening_data(self):
        self.assertIsNone(wrapped.build_snapshot(self.conn, 1, "month", "2026-02", "UTC"))
        add_event(self.conn, 1, ts(2026, 3, 5, 12), "play", 180)
        self.conn.commit()
        data = wrapped.build_snapshot(self.conn, 1, "month", "2026-03", "UTC")
        self.assertEqual(data["label"], "March 2026")
        self.assertEqual(data["timezone"], "UTC")
        self.assertEqual(data["user"], "listener")

    def test_retention_keeps_newest_three_per_kind(self):
        for i in range(5):
            self.conn.execute(
                """insert into wrapped_snapshots(
                       user_id,kind,period_key,starts_at,ends_at,timezone,
                       generated_at,data)
                   values(1,'month',?,?,?,?,?,'{}')""",
                (f"2026-{i + 1:02d}", i, i + 1, "UTC", i),
            )
        self.conn.execute(
            """insert into wrapped_snapshots(
                   user_id,kind,period_key,starts_at,ends_at,timezone,generated_at,data)
               values(1,'year','2025',0,1,'UTC',0,'{}')""",
        )
        self.conn.commit()
        removed = wrapped.trim_snapshots(self.conn, 1, "month")
        self.assertEqual(len(removed), 2)
        keys = [row["period_key"] for row in self.conn.execute(
            "select period_key from wrapped_snapshots where kind='month' order by starts_at")]
        self.assertEqual(keys, ["2026-03", "2026-04", "2026-05"])
        self.assertEqual(self.conn.execute(
            "select count(*) n from wrapped_snapshots where kind='year'"
        ).fetchone()["n"], 1)

    def test_ensure_due_only_fills_completed_months_with_data(self):
        add_event(self.conn, 1, ts(2026, 4, 10, 12), "play", 180)
        add_event(self.conn, 1, ts(2026, 5, 10, 12), "play", 180)
        self.conn.commit()
        now = ts(2026, 6, 15, 12)
        wrapped.ensure_due(self.conn, 1, "UTC", now=now)
        keys = [row["period_key"] for row in self.conn.execute(
            "select period_key from wrapped_snapshots where kind='month' order by period_key")]
        self.assertEqual(keys, ["2026-04", "2026-05"])
        # Running again is idempotent.
        wrapped.ensure_due(self.conn, 1, "UTC", now=now)
        self.assertEqual(self.conn.execute(
            "select count(*) n from wrapped_snapshots where kind='month'"
        ).fetchone()["n"], 2)

    def test_snapshot_summary_and_private_share(self):
        add_event(self.conn, 1, ts(2026, 3, 5, 12), "play", 180)
        self.conn.commit()
        data = wrapped.build_snapshot(self.conn, 1, "month", "2026-03", "UTC")
        sid = wrapped.store_snapshot(self.conn, 1, "month", "2026-03", data)
        row = self.conn.execute("select * from wrapped_snapshots where id=?", (sid,)).fetchone()
        summary = wrapped.snapshot_summary(row, "https://example.test")
        self.assertFalse(summary["shared"])
        self.assertEqual(summary["share_url"], "")
        self.conn.execute("update wrapped_snapshots set share_token='tok', published=1 where id=?", (sid,))
        self.conn.commit()
        row = self.conn.execute("select * from wrapped_snapshots where id=?", (sid,)).fetchone()
        summary = wrapped.snapshot_summary(row, "https://example.test")
        self.assertTrue(summary["shared"])
        self.assertEqual(summary["share_url"], "https://example.test/wrapped/tok")

    def test_rendered_page_contains_the_recap_and_is_private(self):
        add_event(self.conn, 1, ts(2026, 3, 5, 12), "play", 180)
        self.conn.commit()
        data = wrapped.build_snapshot(self.conn, 1, "month", "2026-03", "UTC")
        html = wrapped.render_wrapped_page(data).get_data(as_text=True)
        self.assertIn("March 2026", html)
        self.assertIn("Private recap", html)
        self.assertIn('aria-label="Next slide"', html)


class ExportTests(unittest.TestCase):
    def setUp(self):
        self.conn = make_db()
        add_event(self.conn, 1, ts(2026, 3, 5, 12), "play", 180)
        add_event(self.conn, 2, ts(2026, 3, 6, 8), "play", 120)
        self.conn.commit()
        self.data = wrapped.build_snapshot(self.conn, 1, "month", "2026-03", "UTC")

    def tearDown(self):
        self.conn.close()

    def test_json_export_is_the_frozen_snapshot(self):
        payload = json.loads(json.dumps(self.data))
        self.assertEqual(payload["period_key"], "2026-03")
        self.assertEqual(payload["totals"]["plays"], 2)

    def test_png_and_gif_have_real_headers(self):
        try:
            png = wrapped._png_bytes(self.data)
            gif = wrapped._gif_bytes(self.data)
        except wrapped.ExportError as exc:
            self.skipTest(str(exc))
        self.assertTrue(png.startswith(b"\x89PNG\r\n\x1a\n"))
        self.assertTrue(gif.startswith((b"GIF87a", b"GIF89a")))

    def test_unknown_export_format_is_rejected(self):
        row = self.conn.execute(
            """insert into wrapped_snapshots(
                   user_id,kind,period_key,starts_at,ends_at,timezone,generated_at,data)
               values(1,'month','2026-03',0,1,'UTC',0,'{}') returning *"""
        ).fetchone()
        with self.assertRaises(wrapped.ExportError):
            wrapped.export_path(row, "exe")


class WrappedApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from fixture_server import ThrowawayServer
        cls.server = ThrowawayServer().start()

    @classmethod
    def tearDownClass(cls):
        cls.server.stop()

    def setUp(self):
        import http.cookiejar
        import urllib.request
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(
            urllib.request.HTTPCookieProcessor(self.jar))

    def call(self, path, payload=None, method=None):
        import urllib.error
        import urllib.request
        data = json.dumps(payload).encode() if payload is not None else None
        req = urllib.request.Request(
            self.server.base + path, data=data,
            headers={"Content-Type": "application/json"} if data else {},
            method=method or ("POST" if data is not None else "GET"),
        )
        try:
            with self.opener.open(req, timeout=15) as res:
                raw = res.read()
                try:
                    return res.status, json.loads(raw or b"{}")
                except ValueError:
                    return res.status, raw
        except urllib.error.HTTPError as exc:
            body = exc.read()
            try:
                body = json.loads(body or b"{}")
            except ValueError:
                pass
            exc.close()
            return exc.code, body

    def test_opt_in_is_off_by_default_and_timezone_is_validated(self):
        status, me = self.call("/api/register", {"username": "wrappedapi", "password": "secret1"})
        self.assertEqual(status, 200, me)
        status, data = self.call("/api/wrapped")
        self.assertEqual(status, 200, data)
        self.assertFalse(data["enabled"])
        self.assertEqual(data["snapshots"], [])

        status, data = self.call("/api/wrapped/timezone", {"timezone": "Mars/Olympus"})
        self.assertEqual(status, 400, data)
        status, data = self.call("/api/wrapped/timezone", {"timezone": "Europe/London"})
        self.assertEqual(status, 200, data)
        self.assertEqual(data["timezone"], "Europe/London")

        status, data = self.call("/api/wrapped", {"enabled": True}, method="PUT")
        self.assertEqual(status, 200, data)
        self.assertTrue(data["enabled"])
        self.assertEqual(data["timezone"], "Europe/London")

    def test_private_share_routes_reject_unknown_tokens(self):
        status, _ = self.call("/api/register", {
            "username": "wrappedshare", "password": "secret1", "invite": "test-invite",
        })
        self.assertEqual(status, 200)
        status, data = self.call("/api/wrapped/999999")
        self.assertEqual(status, 404, data)
        status, data = self.call("/api/public/wrapped/nope")
        self.assertEqual(status, 404, data)
        status, data = self.call("/wrapped/nope")
        self.assertEqual(status, 404, data)


if __name__ == "__main__":
    unittest.main()
