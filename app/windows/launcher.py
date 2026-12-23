#!/usr/bin/env python3
"""Frozen-app entry point for the Windows build.

The shared client lives in ``app/linux``; the launcher only exists so both the
macOS and Windows bundles have a stable PyInstaller entry point. Running this
from a checkout also works.

The import is deliberately absolute: PyInstaller follows it and bundles
``glassmusic_linux``. ``build.ps1`` passes ``--paths`` and the hidden/collect
flags needed for an editable install to be resolved at analysis time.
"""
from __future__ import annotations

import os
import sys

_HERE = os.path.dirname(os.path.abspath(__file__))
_SIBLING = os.path.abspath(os.path.join(_HERE, "..", "linux"))

if not getattr(sys, "frozen", False) and os.path.isdir(_SIBLING):
    sys.path.insert(0, _SIBLING)

try:
    from glassmusic_linux.cli import main  # noqa: E402
except ModuleNotFoundError as exc:
    if exc.name == "glassmusic_linux" or exc.name.startswith("glassmusic_linux."):
        raise SystemExit(
            "glassmusic could not find its bundled client module.\n"
            "Rebuild with app\\windows\\build.ps1: it passes --paths, "
            "--hidden-import glassmusic_linux.cli and "
            "--collect-submodules glassmusic_linux to PyInstaller."
        ) from exc
    raise

raise SystemExit(main())
