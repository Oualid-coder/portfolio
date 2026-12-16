#!/bin/sh
# Régénère les fichiers dérivés de public/ avec Chrome sans interface :
# CV PDF, image Open Graph, icônes PNG.
# Usage : sh scripts/make-assets.sh
set -eu
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PROFILE="$(mktemp -d)"
trap 'rm -rf "$PROFILE"' EXIT
run() { "$CHROME" --headless=new --disable-gpu --hide-scrollbars --no-first-run --user-data-dir="$PROFILE" "$@" >/dev/null 2>&1; }

run --no-pdf-header-footer --print-to-pdf="$ROOT/public/cv-oualid-najah.pdf" "file://$ROOT/scripts/assets/cv.html"
run --window-size=1200,630 --screenshot="$ROOT/public/og.png" "file://$ROOT/scripts/assets/og.html"
run --window-size=180,180 --screenshot="$ROOT/public/apple-touch-icon.png" "file://$ROOT/scripts/assets/icon.html"
run --window-size=32,32 --screenshot="$ROOT/public/favicon-32.png" "file://$ROOT/scripts/assets/icon.html"
ls -la "$ROOT/public"
