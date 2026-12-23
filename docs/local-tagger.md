# Local song tagger (`tools/tag_songs.py`)

A small offline CLI that turns existing library metadata into short lowercase
tags with a confidence. It is meant to feed the deterministic mix algorithm —
not to rank songs with a model, and not to talk to a network service.

## Privacy

- **Everything runs on the server.** Lyrics, metadata and cover art stay in the
  local process; nothing is uploaded and no HTTP request is made.
- The default backend is a deterministic heuristic over the same local data.
- The optional llama.cpp backend is a local `llama-cpp-python` module or a local
  executable you point at. It is launched with an argument list (never a shell)
  and a timeout (`--timeout`).
- No tokens, passwords or credentials are logged. Output contains only track
  ids/titles and generated tags.

## Setup

No new hard dependencies: the tool uses the Python standard library only.

Optional extras:

- `pip install llama-cpp-python` — in-process GGUF inference.
- A local llama.cpp binary (`llama-cli`, older `main`), given as `--llama-bin`
  or `GLASSMUSIC_LLAMA_BIN`.
- `pip install Pillow` — only for reading JPEG/WebP cover art. PNG covers are
  decoded with `zlib`/`struct` without Pillow. If neither can read a cover, the
  colour signal is simply skipped; the tool still works.

## Inputs

For each `tracks` row the tool reads `id`, `path`, `title`, `artist`, `album`,
`lyrics`, `yt_tags`, `themes`, `genre` and `year` (missing optional columns are
tolerated). It also reads a `<track>.lrc` sidecar when the DB has no lyrics.

Cover search, in order: `<track>.png/.jpg/.jpeg/.webp`, then `cover.*`,
`folder.*`, `album.*`, `art.*`, `front.*` in the same folder. `--cover PATH`
overrides this for every selected track. Paths from the database are resolved
inside `$MUSIC_DIR` only, so a stray row cannot make the tool read outside the
library. The image is capped at 2 MiB and sampled sparsely. The dominant
quantised colour becomes tags such as `shade-blue`, `shade-dark`,
`shade-vivid`, `shade-muted`.

## CLI

```sh
# See what would be tagged; prints JSON, writes nothing
python tools/tag_songs.py --dry-run --limit 20

# Tag every track that has neither yt_tags nor themes yet
python tools/tag_songs.py --only-untagged

# Force the always-available deterministic backend
python tools/tag_songs.py --backend heuristic --db data/glassmusic.db

# Local llama.cpp via Python package, then fall back if it is missing/broken
python tools/tag_songs.py --backend llama-cpp --model models/tagger.gguf

# Local llama.cpp executable via environment variables
GLASSMUSIC_TAGGER_MODEL=models/tagger.gguf \
GLASSMUSIC_LLAMA_BIN=/opt/llama.cpp/llama-cli \
python tools/tag_songs.py --backend llama-cpp

# Fail loudly instead of using the heuristic
python tools/tag_songs.py --backend llama-cpp --model models/tagger.gguf --no-fallback

# Use one supplied sleeve image for the selected tracks
python tools/tag_songs.py --limit 5 --cover /mnt/art/mixtape.jpg
```

Useful flags: `--db` (default `$GLASSMUSIC_DB` or `data/glassmusic.db`), `--music-dir`,
`--limit N`, `--only-untagged`, `--max-tags N` (default 12), `--dry-run`,
`--backend {auto,heuristic,llama-cpp}`, `--model`, `--llama-bin`, `--timeout`,
`--cover`, `--no-fallback`.

Backend selection:

| `--backend` | Behaviour |
| --- | --- |
| `auto` (default) | use a configured local llama model if it works, otherwise the heuristic |
| `heuristic` | deterministic metadata/lyrics/colour rules, always available |
| `llama-cpp` | prefer the `llama_cpp` Python package, else `--llama-bin` |

If a requested llama backend is missing or fails, the tool prints a warning to
stderr and uses the heuristic. With `--no-fallback` it exits with code 2 and a
message naming the missing model/executable instead. With no model configured,
`auto` is silent (offline by default); `--no-fallback` then errors.

## Output and tag hygiene

A JSON list is printed to stdout, one object per selected track:

```json
[
  {
    "id": 12,
    "title": "Midnight Rain",
    "backend": "heuristic",
    "tags": [
      {"tag": "rain", "confidence": 0.6},
      {"tag": "indie-pop", "confidence": 0.8},
      {"tag": "shade-blue", "confidence": 0.55}
    ],
    "written": true
  }
]
```

Tokens are lowercased ASCII `[a-z0-9]` groups joined by `-`, at most 24
characters; duplicates are collapsed (highest confidence wins), confidences are
clamped to `0..1`, and the list is sorted by confidence then truncated to
`--max-tags`. Model output is parsed as a JSON array of `{"tag", "confidence"}`
objects; prose and malformed tokens are discarded.

## Database writes

Without `--dry-run`, generated tokens are **merged** (case-insensitively, never
replaced) into the existing JSON arrays in `tracks.yt_tags` and
`tracks.themes`, following `src/database.py`'s tolerant "JSON list of strings"
convention. Existing YouTube/metadata tags are kept; malformed legacy values
are treated as empty. Nothing else in the database or on disk is changed.

A library rescan rewrites `themes` from file metadata (`library_scan.py`), so
re-run the tagger after a scan. `yt_tags` survives a rescan because the scanner
uses `coalesce` for that column.

## How tags reach the mix algorithm

`src/mix.py` scores raw `tracks` rows directly: `_tags()` reads `yt_tags`
(JSON string in the DB, list in API rows) and the theme tier reads `themes`.
`/api/mix/<id>` and `/api/radio/<id>` in `src/routes/personal_routes.py` call
`_mix_tracks()`, which passes the seed and candidate rows to `mix()` together
with playlist co-occurrence counts. Shared tags are worth 100 points each,
shared themes 10, below artist/album/genre and above co-listens; ordering is
deterministic with track id as the final tiebreak. `src/database.py::track_dict`
then exposes both columns as parsed lists in the returned track JSON, so the
same tags are visible to `/api/tracks` and the native clients.

There is no model-ranking endpoint and no network call in that path. Writing
generated tokens into both columns means a token contributes to the tag tier
and, if it also appears as a theme, to the theme tier; the tiers are independent
by design.

## Tests

```sh
python -m pytest tests/test_tag_songs.py -q
# or, without pytest installed:
python -m unittest tests.test_tag_songs -v
```

The tests use a fake backend, a temp SQLite DB and a hand-built 8x8 PNG. They
are offline and deterministic and never touch `data/glassmusic.db`.
