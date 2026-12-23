#!/usr/bin/env python3
"""Small, offline song tagger for the glassmusic library.

Reads track rows from the existing SQLite database (title/artist/album/lyrics,
genre, year, yt_tags/themes), plus an optional cover image beside the audio
file, and produces short lowercase tags with a confidence. Tags are merged back
into the ``yt_tags`` and ``themes`` JSON columns using the same conventions as
``src/database.py`` (a JSON array of strings, tolerant of malformed old data).

No network access, no uploads, no required third-party packages. Inference is
either a deterministic local heuristic or a locally running llama.cpp model
(``llama-cpp-python`` or a local ``llama-cli``/``main`` executable).

    python tools/tag_songs.py --dry-run --limit 20
    python tools/tag_songs.py --only-untagged
    python tools/tag_songs.py --backend heuristic --db data/glassmusic.db
    python tools/tag_songs.py --backend llama-cpp --model models/tagger.gguf
"""
import argparse
import colorsys
import json
import math
import os
import re
import shutil
import sqlite3
import struct
import subprocess
import sys
import unicodedata
import zlib
from collections import Counter

PROJECT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.environ.get("DATA_DIR", os.path.join(PROJECT_DIR, "data"))
MUSIC_DIR = os.environ.get("MUSIC_DIR", os.path.join(PROJECT_DIR, "music"))
DEFAULT_DB = os.path.join(DATA_DIR, "glassmusic.db")

MAX_TAGS = 12
MAX_STORED_TAGS = 60
MAX_TOKEN_LEN = 24
MAX_LYRICS_CHARS = 3000
MAX_COVER_BYTES = 2 * 1024 * 1024
COVER_NAMES = ("cover", "folder", "album", "art", "front")
COVER_EXTS = (".png", ".jpg", ".jpeg", ".webp")


class TaggerError(Exception):
    """Operator-facing error (bad configuration, missing backend, bad DB)."""


class BackendUnavailable(TaggerError):
    """A requested inference backend cannot be used on this machine."""


# --------------------------------------------------------------- tag hygiene
TOKEN_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


def sanitise_tag(raw):
    """Turn arbitrary model text into one short lowercase token, or ''."""
    text = unicodedata.normalize("NFKD", str(raw or ""))
    text = text.encode("ascii", "ignore").decode("ascii").lower()
    text = re.sub(r"[^a-z0-9]+", "-", text).strip("-")
    if len(text) < 2 or len(text) > MAX_TOKEN_LEN:
        return ""
    return text if TOKEN_RE.match(text) else ""


def clean_confidence(value, default=0.5):
    try:
        number = float(value)
    except (TypeError, ValueError):
        return default
    if not math.isfinite(number):
        return default
    return round(min(1.0, max(0.0, number)), 3)


def normalise_tags(raw_tags, max_tags=MAX_TAGS):
    """Sanitise, dedupe, sort and cap backend output.

    Accepts strings, ``{"tag": ..., "confidence": ...}`` objects and the usual
    looser variants (``name``/``label``/``score``) so models with slightly
    different output conventions still produce useful tags.
    """
    best = {}
    for item in raw_tags or ():
        if isinstance(item, dict):
            raw = item.get("tag", item.get("name", item.get("label", "")))
            score = item.get("confidence", item.get("score", 0.5))
        elif isinstance(item, (list, tuple)) and item:
            raw, score = item[0], item[1]
        else:
            raw, score = item, 0.5
        token = sanitise_tag(raw)
        if not token:
            continue
        confidence = clean_confidence(score)
        if token not in best or confidence > best[token]:
            best[token] = confidence
    ordered = sorted(best.items(), key=lambda kv: (-kv[1], kv[0]))
    return [{"tag": tag, "confidence": confidence}
            for tag, confidence in ordered[:max_tags]]


def parse_json_list(raw):
    """Mirror ``database._json_list``: malformed legacy values mean 'no tags'."""
    try:
        value = json.loads(raw or "[]")
    except (TypeError, ValueError):
        return []
    return [str(v) for v in value if isinstance(v, (str, int, float))] if isinstance(value, list) else []


def merge_tokens(existing, generated):
    """Merge without losing operator/YouTube tags; cap the stored array."""
    out, seen = [], set()
    for value in list(existing) + list(generated):
        token = str(value).strip()
        if not token:
            continue
        key = token.casefold()
        if key in seen:
            continue
        seen.add(key)
        out.append(token)
    return out[:MAX_STORED_TAGS]


def _row_get(row, key, default=""):
    try:
        value = row[key]
    except (IndexError, KeyError):
        return default
    return default if value is None else value


# ----------------------------------------------------------- cover colour
def _paeth(a, b, c):
    p = a + b - c
    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    return b if pb <= pc else c


def dominant_colour_from_png(path):
    """Dominant quantised RGB of a small PNG, using only the stdlib.

    Handles 8-bit non-interlaced PNGs (grey, grey+alpha, RGB, RGBA, palette),
    which covers cover art exported by downloaders. Returns ``(r, g, b)`` or
    ``None`` when the PNG is unsupported or unreadable.
    """
    try:
        if os.path.getsize(path) > MAX_COVER_BYTES:
            return None
        with open(path, "rb") as fh:
            data = fh.read(MAX_COVER_BYTES + 1)
    except OSError:
        return None
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        return None

    pos, width, height, depth, kind, interlace = 8, 0, 0, 0, 0, 0
    palette, chunks = None, []
    while pos + 8 <= len(data):
        length = struct.unpack_from(">I", data, pos)[0]
        ctype = data[pos + 4:pos + 8]
        chunk = data[pos + 8:pos + 8 + length]
        pos += 12 + length
        if ctype == b"IHDR" and len(chunk) >= 13:
            width, height, depth, kind, _, _, interlace = struct.unpack(
                ">IIBBBBB", chunk[:13])
        elif ctype == b"PLTE":
            palette = chunk
        elif ctype == b"IDAT":
            chunks.append(chunk)
        elif ctype == b"IEND":
            break
    channels = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}.get(kind)
    if interlace or depth != 8 or not channels or not (width and height) or not chunks:
        return None
    try:
        raw = zlib.decompress(b"".join(chunks))
    except zlib.error:
        return None

    stride = width * channels
    step = max(1, min(width, height) // 8)
    counts = Counter()
    offset, prev = 0, bytearray(stride)
    for _ in range(height):
        if offset + 1 + stride > len(raw):
            return None
        filter_type = raw[offset]
        row = bytearray(raw[offset + 1:offset + 1 + stride])
        offset += 1 + stride
        for i in range(stride):
            a = row[i - channels] if i >= channels else 0
            b = prev[i]
            c = prev[i - channels] if i >= channels else 0
            if filter_type == 1:
                row[i] = (row[i] + a) & 255
            elif filter_type == 2:
                row[i] = (row[i] + b) & 255
            elif filter_type == 3:
                row[i] = (row[i] + (a + b) // 2) & 255
            elif filter_type == 4:
                row[i] = (row[i] + _paeth(a, b, c)) & 255
            elif filter_type != 0:
                return None
        for x in range(0, width, step):
            px = row[x * channels:(x + 1) * channels]
            if len(px) != channels:
                continue
            if kind in (0, 4):
                grey = px[0]
                rgb = (grey, grey, grey)
            elif kind == 3:
                idx = px[0] * 3
                if palette is None or idx + 2 >= len(palette):
                    continue
                rgb = (palette[idx], palette[idx + 1], palette[idx + 2])
            else:
                rgb = (px[0], px[1], px[2])
            if kind in (4, 6) and px[-1] < 128:
                continue  # transparent pixels are not the sleeve colour
            counts[tuple(v >> 4 for v in rgb)] += 1
        prev = row
    if not counts:
        return None
    bucket = counts.most_common(1)[0][0]
    return tuple(v * 16 + 8 for v in bucket)


def dominant_colour(path):
    """PNG works with stdlib only; Pillow, if installed, adds JPEG/WebP."""
    if not path:
        return None
    colour = dominant_colour_from_png(path)
    if colour:
        return colour
    try:
        from PIL import Image  # optional, never required
    except ImportError:
        return None
    try:
        if os.path.getsize(path) > MAX_COVER_BYTES:
            return None
        with Image.open(path) as image:
            image = image.convert("RGB")
            image.thumbnail((32, 32))
            counts = Counter(tuple(v >> 4 for v in pixel)
                             for pixel in image.getdata())
        if not counts:
            return None
        return tuple(v * 16 + 8 for v in counts.most_common(1)[0][0])
    except (OSError, ValueError):
        return None


def shade_tags(rgb):
    """Map a dominant colour to a small set of unambiguous ``shade-*`` tags."""
    if not rgb:
        return []
    r, g, b = (v / 255.0 for v in rgb)
    hue, saturation, value = colorsys.rgb_to_hsv(r, g, b)
    tags = []
    if value < 0.32:
        tags.append("shade-dark")
    elif value > 0.78:
        tags.append("shade-bright")
    if saturation < 0.18:
        tags.append("shade-muted")
    else:
        if saturation > 0.6:
            tags.append("shade-vivid")
        degrees = hue * 360
        if degrees < 15 or degrees >= 345:
            tags.append("shade-red")
        elif degrees < 45:
            tags.append("shade-orange")
        elif degrees < 70:
            tags.append("shade-yellow")
        elif degrees < 160:
            tags.append("shade-green")
        elif degrees < 200:
            tags.append("shade-cyan")
        elif degrees < 255:
            tags.append("shade-blue")
        elif degrees < 290:
            tags.append("shade-purple")
        else:
            tags.append("shade-pink")
    return tags


# ------------------------------------------------------------- track context
def _track_path(music_dir, relative):
    rel = str(relative or "").replace("\\", "/").strip("/")
    if not rel or os.path.isabs(rel):
        return None
    full = os.path.realpath(os.path.join(music_dir, rel))
    root = os.path.realpath(music_dir)
    try:
        if os.path.commonpath([full, root]) != root:
            return None  # never follow a DB path outside the music library
    except ValueError:
        return None
    return full


def find_cover(full):
    if not full:
        return None
    stem, _ = os.path.splitext(full)
    candidates = [stem + ext for ext in COVER_EXTS]
    folder = os.path.dirname(full)
    candidates += [os.path.join(folder, name + ext)
                   for name in COVER_NAMES for ext in COVER_EXTS]
    for candidate in candidates:
        if os.path.isfile(candidate):
            return candidate
    return None


def read_lrc(full):
    if not full:
        return ""
    path = os.path.splitext(full)[0] + ".lrc"
    try:
        with open(path, encoding="utf-8", errors="replace") as fh:
            return fh.read()[:MAX_LYRICS_CHARS]
    except OSError:
        return ""


def build_context(row, music_dir, cover_path=None):
    """Collect everything a backend is allowed to see, strictly locally."""
    full = _track_path(music_dir, _row_get(row, "path"))
    cover = cover_path or find_cover(full)
    if cover_path and not os.path.isfile(cover_path):
        raise TaggerError(f"cover file not found: {cover_path}")
    lyrics = str(_row_get(row, "lyrics") or "") or read_lrc(full)
    return {
        "id": _row_get(row, "id"),
        "title": str(_row_get(row, "title") or ""),
        "artist": str(_row_get(row, "artist") or ""),
        "album": str(_row_get(row, "album") or ""),
        "genre": str(_row_get(row, "genre") or ""),
        "year": str(_row_get(row, "year") or ""),
        "path": str(_row_get(row, "path") or ""),
        "lyrics": lyrics[:MAX_LYRICS_CHARS],
        "yt_tags": parse_json_list(_row_get(row, "yt_tags")),
        "themes": parse_json_list(_row_get(row, "themes")),
        "cover_path": cover,
        "cover_rgb": dominant_colour(cover),
    }


# ------------------------------------------------------------------ backends
class HeuristicBackend:
    """Deterministic offline fallback based on metadata, lyrics and colour."""

    name = "heuristic"

    KEYWORDS = (
        (r"\b(?:lo[-\s]?fi|lofi)\b", "lofi", 0.8),
        (r"\bacoustic\b", "acoustic", 0.8),
        (r"\binstrumental\b", "instrumental", 0.8),
        (r"\blive\b", "live", 0.7),
        (r"\bcover\b", "cover", 0.7),
        (r"\bremix\b", "remix", 0.7),
        (r"\bpiano\b", "piano", 0.7),
        (r"\borchestral\b", "orchestral", 0.7),
        (r"\bmetal\b", "metal", 0.75),
        (r"\brock\b", "rock", 0.75),
        (r"\bjazz\b", "jazz", 0.75),
        (r"\bclassical\b", "classical", 0.75),
        (r"\b(?:electronic|edm|synth)\b", "electronic", 0.7),
        (r"\b(?:anime|vocaloid|game|ost|soundtrack)\b", "anime", 0.55),
        (r"\bchill\b", "chill", 0.7),
        (r"\bsad\b", "sad", 0.65),
        (r"\b(?:energetic|dance|party)\b", "energetic", 0.65),
        (r"\b(?:summer|winter|night|rain|ocean|home)\b", "seasonal", 0.4),
    )
    LYRIC_PATTERNS = (
        (r"\b(?:i (?:love|need|miss) you|falling in love|in love with)\b", "love", 0.65),
        (r"\b(?:heartbreak|broken heart|goodbye|left me|alone)\b", "heartbreak", 0.55),
        (r"\b(?:rain|storm|thunder)\b", "rain", 0.6),
        (r"\b(?:ocean|sea|waves|shore)\b", "ocean", 0.55),
        (r"\b(?:night|midnight|stars|moon)\b", "night", 0.5),
        (r"\b(?:home|homecoming)\b", "home", 0.5),
        (r"\b(?:dance|dancing|party|club)\b", "dance", 0.55),
        (r"\b(?:summer|sunshine)\b", "summer", 0.5),
        (r"\b(?:winter|snow)\b", "winter", 0.5),
        (r"\b(?:hope|dream|dreaming)\b", "hope", 0.5),
    )

    def tag(self, context):
        raw = []
        metadata = " ".join(str(context.get(k) or "") for k in
                            ("title", "album", "genre")).lower()
        for pattern, token, confidence in self.KEYWORDS:
            if re.search(pattern, metadata, re.I):
                raw.append({"tag": token, "confidence": confidence})
        for genre in re.split(r"[,/|]", str(context.get("genre") or "")):
            token = sanitise_tag(genre)
            if token:
                raw.append({"tag": token, "confidence": 0.8})
        lyrics = str(context.get("lyrics") or "")[:MAX_LYRICS_CHARS].lower()
        for pattern, token, confidence in self.LYRIC_PATTERNS:
            if re.search(pattern, lyrics, re.I):
                raw.append({"tag": token, "confidence": confidence})
        year = re.match(r"(19|20)\d{2}", str(context.get("year") or ""))
        if year:
            decade = int(year.group()) // 10 * 10
            raw.append({"tag": f"{decade}s", "confidence": 0.4})
        for token in shade_tags(context.get("cover_rgb")):
            raw.append({"tag": token, "confidence": 0.55})
        return raw


def build_prompt(context):
    """A compact prompt; all content stays inside this local process."""
    meta = {k: context.get(k, "") for k in
            ("title", "artist", "album", "genre", "year")}
    cover = context.get("cover_rgb")
    return (
        "You are an offline music tagger. Reply with ONLY a JSON array of up to "
        '12 objects {"tag": string, "confidence": number from 0 to 1}. '
        "Use short lowercase tokens (letters, digits, hyphen), no prose.\n"
        "Track: " + json.dumps(meta, ensure_ascii=False) + "\n"
        "Existing tags: " + json.dumps(context.get("yt_tags", []), ensure_ascii=False) + "\n"
        "Cover colour: " + (str(cover) if cover else "none") + "\n"
        "Lyrics excerpt:\n" + (context.get("lyrics") or "(none)")
    )


def tags_from_text(text):
    """Parse a JSON array of tags out of llama.cpp output (may echo the prompt)."""
    for chunk in reversed(re.findall(r"\[[^\]]*\]", str(text or ""), re.S)):
        try:
            value = json.loads(chunk)
        except ValueError:
            continue
        if isinstance(value, list):
            return value
    return []


class LlamaPythonBackend:
    """Uses llama-cpp-python when it is installed locally."""

    name = "llama-cpp-python"

    def __init__(self, module, model, max_tokens=96):
        self._module = module
        self._model = model
        self._max_tokens = max_tokens
        self._llm = None

    def _ensure_llm(self):
        if self._llm is None:
            try:
                self._llm = self._module.Llama(
                    model_path=self._model, n_ctx=1024, verbose=False)
            except Exception as exc:
                raise BackendUnavailable(f"could not load model {self._model}: {exc}")
        return self._llm

    def tag(self, context):
        llm = self._ensure_llm()
        try:
            result = llm(build_prompt(context), max_tokens=self._max_tokens,
                         temperature=0.0, stop=["\n\n"])
        except Exception as exc:
            raise BackendUnavailable(f"local inference failed: {exc}")
        if isinstance(result, dict):
            choices = result.get("choices") or []
            text = (choices[0].get("message") or {}).get("content", "") if choices else ""
        else:
            text = str(result)
        return tags_from_text(text)


class LlamaCliBackend:
    """Runs a local llama.cpp executable with fixed argv (never a shell)."""

    name = "llama-cpp-cli"

    def __init__(self, binary, model, timeout=60, max_tokens=96):
        self._binary = binary
        self._model = model
        self._timeout = timeout
        self._max_tokens = max_tokens

    def tag(self, context):
        argv = [self._binary, "-m", self._model, "-p", build_prompt(context),
                "-n", str(self._max_tokens)]
        try:
            done = subprocess.run(argv, capture_output=True, text=True,
                                  timeout=self._timeout, check=False)
        except (OSError, subprocess.TimeoutExpired) as exc:
            raise BackendUnavailable(f"llama.cpp executable failed: {exc}")
        if done.returncode != 0:
            raise BackendUnavailable(
                f"llama.cpp executable exited {done.returncode}: "
                f"{done.stderr.strip()[:200]}")
        return tags_from_text(done.stdout)


def make_llama_backend(model, binary=None, timeout=60, max_tokens=96,
                       prefer_python=True):
    """Build a llama backend from local parts, or raise BackendUnavailable."""
    if not model:
        raise BackendUnavailable(
            "no llama.cpp model configured: pass --model or set GLASSMUSIC_TAGGER_MODEL")
    if not os.path.isfile(model):
        raise BackendUnavailable(f"llama.cpp model not found: {model}")
    if prefer_python:
        try:
            import llama_cpp
        except ImportError:
            pass
        else:
            return LlamaPythonBackend(llama_cpp, model, max_tokens)
    resolved = shutil.which(binary) if binary and os.path.sep not in binary else binary
    if not binary or not resolved or not os.path.isfile(resolved):
        raise BackendUnavailable(
            "llama.cpp executable not found: install llama-cpp-python or set "
            "--llama-bin / GLASSMUSIC_LLAMA_BIN to a local llama-cli binary")
    return LlamaCliBackend(resolved, model, timeout, max_tokens)


def resolve_backend(args):
    """Choose a backend; fall back to the heuristic unless explicitly forbidden."""
    if args.backend == "heuristic":
        return HeuristicBackend()
    if args.backend == "auto" and not (args.model or args.llama_bin):
        if args.no_fallback:
            raise TaggerError(
                "no llama.cpp model configured (--model / GLASSMUSIC_TAGGER_MODEL) "
                "and --no-fallback forbids the heuristic")
        return HeuristicBackend()
    try:
        return make_llama_backend(args.model, args.llama_bin,
                                  timeout=args.timeout)
    except BackendUnavailable as exc:
        if args.no_fallback:
            raise TaggerError(
                f"llama.cpp backend unavailable: {exc}. "
                "Use --backend heuristic, or omit --no-fallback to allow it.")
        print(f"tag_songs: warning: {exc}; using deterministic heuristic",
              file=sys.stderr)
        return HeuristicBackend()


# ----------------------------------------------------------------- database
def load_tracks(conn, only_untagged=False, limit=0):
    cols = {row[1] for row in conn.execute("pragma table_info(tracks)")}
    missing = {"yt_tags", "themes"} - cols
    if missing:
        raise TaggerError(
            "tracks table is missing " + ", ".join(sorted(missing)) +
            "; start the server once so database.ensure_schema runs")
    names = [name for name in
             ("id", "path", "title", "artist", "album", "lyrics",
              "yt_tags", "themes", "genre", "year") if name in cols]
    rows = []
    for row in conn.execute("select " + ", ".join(names) + " from tracks order by id"):
        if only_untagged and (parse_json_list(_row_get(row, "yt_tags")) or
                              parse_json_list(_row_get(row, "themes"))):
            continue
        rows.append(row)
        if limit and len(rows) >= limit:
            break
    return rows


def save_tags(conn, track_id, yt_tags, themes):
    conn.execute("update tracks set yt_tags=?, themes=? where id=?",
                 (json.dumps(yt_tags, ensure_ascii=False),
                  json.dumps(themes, ensure_ascii=False), track_id))


def run(conn, args, backend):
    results = []
    for row in load_tracks(conn, args.only_untagged, args.limit):
        context = build_context(row, args.music_dir, args.cover)
        active = backend
        try:
            raw_tags = active.tag(context)
        except (BackendUnavailable, OSError, ValueError, RuntimeError) as exc:
            if args.no_fallback:
                raise TaggerError(f"backend {active.name} failed: {exc}")
            print(f"tag_songs: warning: backend {active.name} failed ({exc}); "
                  "using deterministic heuristic", file=sys.stderr)
            active = HeuristicBackend()
            raw_tags = active.tag(context)
        tags = normalise_tags(raw_tags, args.max_tags)
        tokens = [tag["tag"] for tag in tags]
        written = False
        if tokens and not args.dry_run:
            yt_tags = merge_tokens(context["yt_tags"], tokens)
            themes = merge_tokens(context["themes"], tokens)
            save_tags(conn, _row_get(row, "id"), yt_tags, themes)
            written = True
        results.append({
            "id": _row_get(row, "id"),
            "title": context["title"],
            "backend": getattr(active, "name", active.__class__.__name__.lower()),
            "tags": tags,
            "written": written,
        })
    return results


def parse_args(argv=None):
    ap = argparse.ArgumentParser(
        description="Tag local songs offline using metadata, lyrics and cover colour.")
    ap.add_argument("--db", default=os.environ.get("GLASSMUSIC_DB", DEFAULT_DB),
                    help="SQLite database (default: $GLASSMUSIC_DB or data/glassmusic.db)")
    ap.add_argument("--music-dir", default=MUSIC_DIR,
                    help="library root used to resolve tracks.path")
    ap.add_argument("--dry-run", action="store_true", help="print tags, write nothing")
    ap.add_argument("--limit", type=int, default=0, help="tag at most N tracks")
    ap.add_argument("--only-untagged", action="store_true",
                    help="skip tracks with any yt_tags or themes")
    ap.add_argument("--max-tags", type=int, default=MAX_TAGS,
                    help="maximum number of tags per track (default: 12)")
    ap.add_argument("--backend", choices=("auto", "heuristic", "llama-cpp"),
                    default="auto", help="inference backend (default: auto)")
    ap.add_argument("--model", default=os.environ.get("GLASSMUSIC_TAGGER_MODEL", ""),
                    help="local GGUF model path or $GLASSMUSIC_TAGGER_MODEL")
    ap.add_argument("--llama-bin", default=os.environ.get("GLASSMUSIC_LLAMA_BIN", ""),
                    help="local llama.cpp executable or $GLASSMUSIC_LLAMA_BIN")
    ap.add_argument("--timeout", type=int, default=60,
                    help="seconds allowed for one external inference (default: 60)")
    ap.add_argument("--cover", default="",
                    help="use this cover image for every selected track")
    ap.add_argument("--no-fallback", action="store_true",
                    help="error instead of falling back to the heuristic")
    return ap.parse_args(argv)


def main(argv=None, backend=None, conn=None):
    """CLI entry point. ``backend``/``conn`` are injectable for tests."""
    args = parse_args(argv)
    if args.limit < 0 or args.max_tags < 1:
        print("tag_songs: --limit must be >= 0 and --max-tags >= 1", file=sys.stderr)
        return 2
    own_conn = False
    try:
        if backend is None:
            backend = resolve_backend(args)
        if conn is None:
            if not os.path.isfile(args.db):
                raise TaggerError(f"database not found: {args.db}")
            conn = sqlite3.connect(args.db, timeout=30)
            conn.row_factory = sqlite3.Row
            own_conn = True
        results = run(conn, args, backend)
        if not args.dry_run:
            conn.commit()
        print(json.dumps(results, ensure_ascii=False, indent=2))
        return 0
    except (TaggerError, sqlite3.Error, OSError) as exc:
        print(f"tag_songs: {exc}", file=sys.stderr)
        return 2
    finally:
        if own_conn and conn is not None:
            conn.close()


if __name__ == "__main__":
    sys.exit(main())
