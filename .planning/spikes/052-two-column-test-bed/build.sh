#!/usr/bin/env bash
# Makes the one-file page, dist/index.html. Run ./run.sh once first, which installs and builds what it needs.
cd "$(dirname "$0")" && node ../../../node_modules/vite/bin/vite.js build -c "$PWD/vite.config.mjs"
