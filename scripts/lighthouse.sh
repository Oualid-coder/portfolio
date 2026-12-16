#!/bin/sh
# Lighthouse CI sur le site construit, servi sous /portfolio/ comme sur GitHub Pages.
# Usage : npm run build && sh scripts/lighthouse.sh
set -eu
cd "$(dirname "$0")/.."
rm -rf .lighthouseci
mkdir -p .lighthouseci/site
cp -R dist .lighthouseci/site/portfolio
npx --yes @lhci/cli@0.17.0 autorun --config=lighthouserc.json
