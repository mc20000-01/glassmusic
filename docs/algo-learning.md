# Deterministic mix (no ranking model)

There is no ranking model in glassmusic. The former next-song MDL experiment,
its work-rate gate, its `data/next_song_mdl.json` snapshot and the
`POST /api/model/rank` endpoint have all been removed. Nothing in the server
calls an AI model when choosing what plays next, and no new model calls are
planned.

Ordering is a small, pure scorer in `src/mix.py`. It reads only metadata the
library already has:

- artist credit (`artist` plus the API's `artists` aliases),
- album,
- genre,
- tags (`yt_tags`, also accepted as `tags`) and themes (`themes`),
- optional playlist co-occurrence: how many of the signed-in user's playlists
  contain both the seed track and the candidate.

No network, no database and no randomness are involved in scoring. Tags and
themes may be lists of strings (API form) or JSON/comma-separated strings
(database form); comparison is case-insensitive and whitespace-normalised.

## Weights and precedence

Each tier is worth more than all lower tiers combined, so the order is stable
and easy to explain:

| Signal | Weight |
| --- | --- |
| Same artist | 1,000,000 |
| Same album | 100,000 |
| Same genre | 10,000 |
| Each shared tag (max 8) | 100 |
| Each shared theme (max 8) | 10 |
| Each shared playlist (max 8) | 1 |

After the score, candidates are ordered by ascending numeric track id. Equal
metadata therefore gives the same order on every machine and for any input
permutation. The seed itself is not filtered by the pure scorer; callers
decide whether to include it.

## API shape

Pure module, safe to bundle in a client:

```python
from mix import mix, score, WEIGHTS

score(seed, candidate, co_occurrences=None, weights=None) -> int
mix(seed, candidates, co_occurrences=None, *, limit=None, weights=None) -> list
```

`co_occurrences` is an optional `{track_id: shared_playlist_count}` mapping;
clients without playlist history can omit it. `candidates` is any iterable of
track mappings and is never mutated. `limit=None` keeps every candidate.

The read-only HTTP endpoint, for clients that prefer server-side ordering:

```
GET /api/mix/<id>?limit=40
```

It returns `{ "tracks": [ <track_dict>, ... ] }`, uses the same scorer, excludes
the seed, scopes playlist counts to the signed-in user, and clamps `limit` to
1–200 (invalid values fall back to 40). Unknown ids return `404`. It makes no
model call and has no side effects.

`GET /api/radio/<id>` now uses the same scorer with a fixed limit of 40, and
`/api/home` recommendations use affinity with a deterministic mix tiebreak.
Neither uses randomness or a model any more.

Tests live in `tests/test_mix.py`: they are offline and need no database for the
scoring assertions, plus one Flask test for the endpoint.
