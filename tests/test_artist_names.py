"""Artist names: one page per artist, even when tags carry profile links.

Tags copied from YouTube/Twitter often look like
``@juniya (https://twitter.com/juniya_vt)``. The link and the leading handle
are not part of the name: stripping them keeps one artist from appearing as
dozens of near-duplicates with different URLs. All tests are offline and use
an in-memory sqlite database.
"""
import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

import artists  # noqa: E402


def test_profile_link_and_handle_are_not_part_of_the_name():
    assert artists.split_artists("@juniya (https://twitter.com/juniya_vt)") == ["juniya"]
    assert artists.split_artists("juniya (https://twitter.com/juniya_vt)") == ["juniya"]
    assert artists.split_artists("@juniya") == ["juniya"]


def test_plain_names_are_left_alone():
    assert artists.split_artists("AC/DC") == ["AC/DC"]
    assert artists.split_artists("Artist (band)") == ["Artist (band)"]
    assert artists.split_artists("A, B") == ["A", "B"]


def test_keys_match_with_and_without_the_link():
    assert artists.norm_key("@juniya (https://twitter.com/juniya_vt)") == "juniya"
    assert artists.norm_key("juniya") == "juniya"
    # Existing folding still works: case, spacing and kana.
    assert artists.norm_key("Uraru") == artists.norm_key("うらる")


def _db():
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    conn.execute(
        "create table track_artists("
        " track_id integer, artist text, artist_key text, position integer,"
        " primary key(track_id, artist))"
    )
    conn.execute("create table tracks(id integer primary key, artists text)")
    return conn


def test_url_suffixed_credits_share_one_artist_row():
    conn = _db()
    conn.execute("insert into tracks(id, artists) values(1, '[]')")
    conn.execute("insert into tracks(id, artists) values(2, '[]')")
    artists.index_track(conn, 1, "@juniya (https://twitter.com/juniya_vt)")
    artists.index_track(conn, 2, "juniya")

    keys = [r["artist_key"] for r in conn.execute(
        "select distinct artist_key from track_artists order by artist_key")]
    names = [r["artist"] for r in conn.execute(
        "select distinct artist from track_artists order by artist")]

    assert keys == ["juniya"]
    assert names == ["juniya"]


def test_stored_artist_json_is_cleaned_too():
    conn = _db()
    conn.execute("insert into tracks(id, artists) values(1, '[]')")
    artists.index_track(conn, 1, "@juniya (https://twitter.com/juniya_vt)")
    stored = conn.execute("select artists from tracks where id=1").fetchone()["artists"]
    assert stored == '["juniya"]'
