#!/usr/bin/env python3
"""Screenshot a page with Playwright and print an ASCII preview.

This is a dev/debug helper for spotting layout failures from a terminal.
It does not make network calls at import time.
"""

from __future__ import annotations

import argparse
import shutil
import sys
import tempfile
from pathlib import Path


DEFAULT_URL = "http://localhost:5173/downloads"
DEFAULT_WIDTH = 100
DEFAULT_WAIT_MS = 1000
# Dark-to-light ramp; space at the end keeps bright areas airy.
ASCII_RAMP = " .:-=+*#%@"


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Capture a web page screenshot and print an ASCII preview."
    )
    parser.add_argument(
        "url",
        nargs="?",
        default=DEFAULT_URL,
        help=f"Page URL to capture (default: {DEFAULT_URL})",
    )
    parser.add_argument(
        "--width",
        type=int,
        default=DEFAULT_WIDTH,
        help=f"ASCII output width in characters (default: {DEFAULT_WIDTH})",
    )
    parser.add_argument(
        "--wait-ms",
        type=int,
        default=DEFAULT_WAIT_MS,
        help=f"Extra wait after page load, in milliseconds (default: {DEFAULT_WAIT_MS})",
    )
    parser.add_argument(
        "--screenshot",
        type=Path,
        default=None,
        help="Optional path to save the PNG screenshot.",
    )
    parser.add_argument(
        "--full-page",
        action="store_true",
        help="Capture the full scrollable page instead of the viewport.",
    )
    parser.add_argument(
        "--viewport-width",
        type=int,
        default=1280,
        help="Browser viewport width in pixels (default: 1280).",
    )
    parser.add_argument(
        "--viewport-height",
        type=int,
        default=720,
        help="Browser viewport height in pixels (default: 720).",
    )
    parser.add_argument(
        "--storage-state",
        type=Path,
        default=None,
        help="Playwright storage state (cookies + localStorage) for signed-in pages.",
    )
    return parser


def _load_playwright():
    try:
        from playwright.sync_api import sync_playwright  # type: ignore
    except Exception as exc:  # ImportError and runtime issues
        msg = (
            "Playwright Python package is not available.\n"
            "Install dev dependencies:\n"
            "  python3 -m pip install -r requirements-dev.txt\n"
            "  python3 -m playwright install chromium\n"
            f"Original error: {exc}"
        )
        raise SystemExit(msg) from exc
    return sync_playwright


def _load_image():
    try:
        from PIL import Image  # type: ignore
    except Exception as exc:
        msg = (
            "Pillow is required to decode screenshots for ASCII rendering.\n"
            "Install dev dependencies:\n"
            "  python3 -m pip install -r requirements-dev.txt\n"
            f"Original error: {exc}"
        )
        raise SystemExit(msg) from exc
    return Image


def capture_screenshot(
    url: str,
    screenshot_path: Path,
    *,
    wait_ms: int,
    full_page: bool,
    viewport_width: int,
    viewport_height: int,
    storage_state: Path | None = None,
) -> None:
    sync_playwright = _load_playwright()
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        try:
            context = browser.new_context(
                viewport={"width": viewport_width, "height": viewport_height},
                storage_state=str(storage_state) if storage_state else None,
            )
            page = context.new_page()
            page.goto(url, wait_until="networkidle", timeout=30000)
            if wait_ms > 0:
                page.wait_for_timeout(wait_ms)
            page.screenshot(path=str(screenshot_path), full_page=full_page)
            context.close()
        finally:
            browser.close()


def render_ascii(image_path: Path, *, width: int) -> str:
    if width < 20:
        raise SystemExit("--width must be at least 20")

    Image = _load_image()
    with Image.open(image_path) as img:
        # Convert to luminance; alpha gets composited on white.
        if img.mode in ("RGBA", "LA") or ("transparency" in img.info):
            rgba = img.convert("RGBA")
            bg = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
            img = Image.alpha_composite(bg, rgba).convert("L")
        else:
            img = img.convert("L")

        src_w, src_h = img.size
        if src_w <= 0 or src_h <= 0:
            raise SystemExit("Screenshot has invalid dimensions")

        # Terminal characters are taller than wide; 0.45 compensates.
        aspect = src_h / src_w
        height = max(10, int(width * aspect * 0.45))
        resized = img.resize((width, height))

        pixels = resized.load()
        ramp_len = len(ASCII_RAMP) - 1
        lines = []
        for y in range(resized.height):
            row = []
            for x in range(width):
                row.append(ASCII_RAMP[int(pixels[x, y] / 255 * ramp_len)])
            lines.append("".join(row))
        return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    if args.wait_ms < 0:
        parser.error("--wait-ms must be >= 0")
    if args.viewport_width < 200 or args.viewport_height < 200:
        parser.error("viewport dimensions must be >= 200")

    screenshot_path: Path | None = args.screenshot
    temp_dir: str | None = None
    try:
        if screenshot_path is None:
            temp_dir = tempfile.mkdtemp(prefix="glassmusic-ascii-")
            screenshot_path = Path(temp_dir) / "page.png"
        else:
            screenshot_path = screenshot_path.expanduser().resolve()
            screenshot_path.parent.mkdir(parents=True, exist_ok=True)

        capture_screenshot(
            args.url,
            screenshot_path,
            wait_ms=args.wait_ms,
            full_page=args.full_page,
            viewport_width=args.viewport_width,
            viewport_height=args.viewport_height,
            storage_state=args.storage_state,
        )

        ascii_art = render_ascii(screenshot_path, width=args.width)
        # Keep stdout clean for piping/capture; metadata goes to stderr.
        print(f"# {args.url}", file=sys.stderr)
        if args.screenshot is not None:
            print(f"# screenshot: {screenshot_path}", file=sys.stderr)
        sys.stdout.write(ascii_art)
        if not ascii_art.endswith("\n"):
            sys.stdout.write("\n")
        return 0
    except KeyboardInterrupt:
        print("Interrupted.", file=sys.stderr)
        return 130
    except SystemExit:
        raise
    except Exception as exc:
        print(f"screenshot_ascii failed: {exc}", file=sys.stderr)
        return 1
    finally:
        if temp_dir is not None:
            shutil.rmtree(temp_dir, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
