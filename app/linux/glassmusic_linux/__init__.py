"""Native Linux desktop client for glassmusic (Qt 6 / PySide6).

The package mirrors the server API used by the web and Android clients and
shares their palette tokens and Lucide icon geometry. No web view is used.
"""

from . import version as _version

__version__ = _version.VERSION
