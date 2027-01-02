#!/usr/bin/env bash
# Builds the test bed into one file, dist/index.html.
set -euo pipefail
cd "$(dirname "$0")"
node ../../../node_modules/vite/bin/vite.js build -c "$PWD/vite.config.mjs"
