#!/usr/bin/env bash
# Build the web UI for the Tauri desktop and mobile bundles.
#
# The hosted Flask app serves the same root-base bundle from web/ui/ at `/`
# (scripts/build_ui.sh now builds with TAURI_BUILD=1 too). Fonts stay local:
# the same font-CDN strip and base stylesheet copy run here.
set -euo pipefail
cd "$(dirname "$0")/.."

if ! command -v npm >/dev/null 2>&1; then
  echo "npm is required to build the web UI (install Node 20+)" >&2
  exit 1
fi

(
  cd ui
  if [ ! -d node_modules ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
    npm ci --no-audit --no-fund
  fi
  TAURI_BUILD=1 npm run build
)

cat ui/node_modules/flufi-ui/dist/style.css ui/src/env.css > web/ui/flufi-ui.css
node scripts/strip-font-cdn.mjs .

test -f web/ui/index.html
echo "built Tauri web UI (web/ui)"
