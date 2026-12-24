#!/usr/bin/env bash
#
# ci-write-local-keys.sh -- Write the running local Supabase stack's publishable and secret keys
#                           into the repo-root .env and export them to later CI steps.
#
# Usage (GitHub Actions only, after `supabase start`):
#   tests/scripts/ci-write-local-keys.sh
#
# `.env` is a copy of `.env.example`, whose PUBLIC_SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY lines hold placeholders. The frontend and the E2E setup need the keys this runner's local stack generated, so the script reads the `PUBLISHABLE_KEY` and `SECRET_KEY` lines of `supabase status -o env`, writes them over the two placeholder lines and appends both variables to $GITHUB_ENV. A status line that is missing fails the step by name. Each value is masked before use and never echoed; `set -x` must not be added.
#
# No key reaches a command line, where `ps` would show it: `node` rewrites the two lines reading the keys from its environment, and `echo` is a shell builtin.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
ENV_FILE="$REPO_ROOT/.env"

: "${GITHUB_ENV:?ci-write-local-keys.sh runs only on GitHub Actions, which sets GITHUB_ENV}"

STATUS="$(cd "$REPO_ROOT/apps/supabase" && supabase status -o env)"
PUBLISHABLE_KEY="$(printf '%s\n' "$STATUS" | grep '^PUBLISHABLE_KEY=' | cut -d= -f2- | tr -d '"' || true)"
SECRET_KEY="$(printf '%s\n' "$STATUS" | grep '^SECRET_KEY=' | cut -d= -f2- | tr -d '"' || true)"
test -n "$PUBLISHABLE_KEY" || { echo "::error::PUBLISHABLE_KEY missing from supabase status"; exit 1; }
test -n "$SECRET_KEY" || { echo "::error::SECRET_KEY missing from supabase status"; exit 1; }
echo "::add-mask::$PUBLISHABLE_KEY"
echo "::add-mask::$SECRET_KEY"
PK="$PUBLISHABLE_KEY" SK="$SECRET_KEY" node -e '
const fs = require("fs");
const file = process.argv[1];
const text = fs
  .readFileSync(file, "utf8")
  .replace(/^PUBLIC_SUPABASE_PUBLISHABLE_KEY=.*$/m, () => "PUBLIC_SUPABASE_PUBLISHABLE_KEY=" + process.env.PK)
  .replace(/^SUPABASE_SECRET_KEY=.*$/m, () => "SUPABASE_SECRET_KEY=" + process.env.SK);
fs.writeFileSync(file, text);
' "$ENV_FILE"
test "$(grep -c -E '^(PUBLIC_SUPABASE_PUBLISHABLE_KEY|SUPABASE_SECRET_KEY)=[^<]' "$ENV_FILE")" = "2" || { echo "::error::.env still lacks a local key line for PUBLIC_SUPABASE_PUBLISHABLE_KEY or SUPABASE_SECRET_KEY"; exit 1; }
{
  echo "PUBLIC_SUPABASE_PUBLISHABLE_KEY=$PUBLISHABLE_KEY"
  echo "SUPABASE_SECRET_KEY=$SECRET_KEY"
} >> "$GITHUB_ENV"
