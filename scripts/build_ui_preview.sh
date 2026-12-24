#!/usr/bin/env bash
# Build the v3 web client preview for /prev/web/.
#
# Same app as ./scripts/build_ui.sh, built with base /prev/web/ into the
# ignored web/prev/.artifacts/web/ folder. CI zips that folder into the rolling
# "preview" GitHub Release; the server also serves the live root shell for
# /prev/web SPA routes so the preview stays in lockstep with the main site.
set -euo pipefail
cd "$(dirname "$0")/.."

out=web/prev/.artifacts/web
rm -rf "$out"

if ! command -v npm >/dev/null 2>&1; then
  echo "npm is required to build the web UI (install Node 20+)" >&2
  exit 1
fi

(
  cd ui
  if [ ! -d node_modules ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
    npm ci --no-audit --no-fund
  fi
  UI_BASE=/prev/web/ UI_OUT="../$out" npm run build
)

# Fonts must stay local in the preview bundle too.
node scripts/strip-font-cdn.mjs . "$out"

test -f "$out/index.html"
echo "built preview web ($(du -sh "$out" | cut -f1)) -> $out"
