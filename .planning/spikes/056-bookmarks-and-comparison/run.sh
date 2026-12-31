#!/usr/bin/env bash
# Starts the test bed on http://localhost:5205 and opens it. Needs Node and Yarn, but no Docker or Supabase.
# Each step stops the script if it fails. Everything is logged to run.log beside this file.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../../.." && pwd)"
log="$here/run.log"
port="${PORT:-5205}"
open=--open
[ -n "${NO_OPEN:-}" ] && open=
: > "$log"

step() {
  local name="$1"
  shift
  echo "== $name"
  if ! "$@" >> "$log" 2>&1; then
    echo "FAILED: $name. The last lines of $log:"
    tail -20 "$log"
    exit 1
  fi
  echo "   ok"
}

cd "$root"
step 'Install the dependencies' yarn install --immutable
step 'Build the shared packages' yarn turbo run build --filter='./packages/*'
step 'Prepare the frontend' yarn workspace @openvaa/frontend exec svelte-kit sync
step 'Compile the translations' yarn workspace @openvaa/frontend paraglide:compile
echo "== Start the test bed on http://localhost:$port (stop it with Ctrl+C)"
node node_modules/vite/bin/vite.js "$here" -c "$here/vite.config.mjs" --port "$port" --strictPort $open 2>&1 | tee -a "$log"
