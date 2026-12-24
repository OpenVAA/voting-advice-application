#!/usr/bin/env bash
#
# stack-slot.sh -- Give this checkout a local Supabase stack of its own, and run commands against it.
#
# Every checkout of this repository drives one shared local stack unless it has a stack slot. A slot is a number from 1 to 9 in
# the gitignored file `.stack-slot` at the checkout's root; scripts/lib/stack-slot.sh says what it moves. The `db:*`, `dev`,
# `test:unit` and `test:e2e` scripts and tests/scripts/e2e-run.sh run under the slot by themselves.
#
# Usage:
#   scripts/stack-slot.sh set <1-9>     Write the slot and print what `show` prints. Stop the checkout's current stack first (`yarn db:stop`): a running stack keeps the ports it started on.
#   scripts/stack-slot.sh clear         Remove the slot: the checkout drives the shared stack again.
#   scripts/stack-slot.sh show          Print the slot's KEY=value lines (and, on stderr, the lines to set in the functions' env file), or a line saying the checkout has none.
#   scripts/stack-slot.sh exec <cmd>…   Run <cmd> with the slot's variables exported. Without a slot, run it unchanged.
#   -h, --help                          Print this header and exit 0.
#
# A slot is per checkout, so two worktrees with different slots run two stacks side by side. Two checkouts with the SAME slot
# share a stack again, and the script does not detect it.
#
# Exit codes: 0 done (for `exec`, the command's own status), 2 usage error, 4 the slot file is malformed.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/stack-slot.sh
. "$SCRIPT_DIR/lib/stack-slot.sh"

usage() {
  sed -n '3,/^$/s/^# \{0,1\}//p' "${BASH_SOURCE[0]}"
}

# The edge runtime reads SITE_URL, the origin of every mailed link, and ASSETS_URL, the origin of a mailed logo, from the
# functions' env file and not from the slot, so a slotted checkout sets both there itself. The hint goes to stderr, so stdout
# holds only KEY=value lines.
functions_env_hint() {
  cat >&2 << EOF
stack-slot.sh: mailed links and logos reach this slot once apps/supabase/supabase/functions/.env has these two lines; then run yarn db:stop and yarn db:start
SITE_URL=http://localhost:$(stack_slot_port 5173)
ASSETS_URL=$(stack_slot_env | sed -n 's/^PUBLIC_SUPABASE_URL=//p')
EOF
}

usage_error() {
  usage >&2
  echo "stack-slot.sh: $1" >&2
  exit 2
}

[ $# -gt 0 ] || usage_error "a subcommand is required: set, clear, show or exec"

case "$1" in
  -h | --help) usage ;;
  set)
    [ $# -eq 2 ] || usage_error "set takes one slot number"
    case "$2" in [1-9]) ;; *) usage_error "the slot must be one number from 1 to 9, not '$2'" ;; esac
    printf '%s\n' "$2" > "$STACK_SLOT_FILE"
    echo "stack-slot.sh: this checkout now uses slot $2"
    stack_slot_env
    functions_env_hint
    ;;
  clear)
    [ $# -eq 1 ] || usage_error "clear takes no arguments"
    rm -f "$STACK_SLOT_FILE"
    echo "stack-slot.sh: no slot; this checkout drives the shared stack"
    ;;
  show)
    [ $# -eq 1 ] || usage_error "show takes no arguments"
    lines="$(stack_slot_env)" || exit 4
    if [ -n "$lines" ]; then
      printf '%s\n' "$lines"
      functions_env_hint
    else
      echo "stack-slot.sh: no slot; this checkout drives the shared stack"
    fi
    ;;
  exec)
    shift
    [ $# -gt 0 ] || usage_error "exec needs a command"
    stack_slot_export || exit 4
    exec "$@"
    ;;
  *) usage_error "unknown subcommand '$1'" ;;
esac
