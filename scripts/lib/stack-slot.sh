# shellcheck shell=bash
#
# stack-slot.sh -- The local Supabase stack of one checkout, chosen by its stack slot. Sourced, never run.
#
# Without a slot every checkout of this repository drives one and the same stack: the project id and ports in
# apps/supabase/supabase/config.toml. A checkout that writes a number from 1 to 9 into the gitignored file `.stack-slot` at its
# root gets a stack of its own instead. The Supabase CLI takes a `SUPABASE_<SECTION>_<KEY>` variable over the value in
# config.toml, so the slot needs no second configuration file: `stack_slot_export` exports the project id, every host port and
# the addresses the application and the tooling read, and every command run after it addresses the slot's stack.
#
# Slot N moves each Supabase port up by 100 * N (slot 1: 54420 to 54429) and the project id to openvaa-local-s<N>. The ports the
# E2E wrapper binds move by 10 * N through `stack_slot_port`; the dev server's default port moves by the same amount in
# apps/frontend/vite.config.ts, from OPENVAA_STACK_SLOT. Without a slot nothing is exported, so a checkout without the file, and
# CI, use the project id and ports in config.toml.
#
# The sourcing script sets nothing first; the repository root is found from this file's location.

STACK_SLOT_REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd -P)"
STACK_SLOT_FILE="$STACK_SLOT_REPO_ROOT/.stack-slot"
STACK_SLOT_DEFAULT_PROJECT_ID="openvaa-local"
STACK_SLOT_BASE_PORT=54320

# Prints the checkout's slot, or nothing when it has none. Returns 1, with a message on stderr, when the file holds anything but
# one number from 1 to 9.
stack_slot_read() {
  local slot
  [ -f "$STACK_SLOT_FILE" ] || return 0
  slot="$(tr -d '[:space:]' < "$STACK_SLOT_FILE")"
  case "$slot" in
    [1-9]) printf '%s\n' "$slot" ;;
    *)
      echo "stack-slot: $STACK_SLOT_FILE must hold one number from 1 to 9, not '$slot'" >&2
      return 1
      ;;
  esac
}

# Prints $1 moved by 10 per slot: the port a slotted checkout binds in place of the default port $1.
stack_slot_port() {
  local slot
  slot="$(stack_slot_read)" || return 1
  printf '%s\n' "$(($1 + 10 * ${slot:-0}))"
}

# Prints the KEY=value lines of the checkout's slot, one per line, or nothing when it has none.
stack_slot_env() {
  local slot base
  slot="$(stack_slot_read)" || return 1
  [ -n "$slot" ] || return 0
  base=$((STACK_SLOT_BASE_PORT + 100 * slot))
  cat << EOF
OPENVAA_STACK_SLOT=$slot
SUPABASE_PROJECT_ID=$STACK_SLOT_DEFAULT_PROJECT_ID-s$slot
SUPABASE_DB_SHADOW_PORT=$base
SUPABASE_API_PORT=$((base + 1))
SUPABASE_DB_PORT=$((base + 2))
SUPABASE_STUDIO_PORT=$((base + 3))
SUPABASE_LOCAL_SMTP_PORT=$((base + 4))
SUPABASE_LOCAL_SMTP_SMTP_PORT=$((base + 5))
SUPABASE_LOCAL_SMTP_POP3_PORT=$((base + 6))
SUPABASE_ANALYTICS_PORT=$((base + 7))
SUPABASE_EDGE_RUNTIME_INSPECTOR_PORT=$((base + 8))
SUPABASE_DB_POOLER_PORT=$((base + 9))
SUPABASE_URL=http://127.0.0.1:$((base + 1))
PUBLIC_SUPABASE_URL=http://127.0.0.1:$((base + 1))
MAILPIT_URL=http://127.0.0.1:$((base + 4))
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:$((base + 2))/postgres
EOF
}

# Unsets every Supabase CLI override `stack_slot_env` can print, so the CLI reads the project id and ports of its config.toml.
stack_slot_unset() {
  unset SUPABASE_PROJECT_ID SUPABASE_DB_SHADOW_PORT SUPABASE_API_PORT SUPABASE_DB_PORT SUPABASE_STUDIO_PORT \
    SUPABASE_LOCAL_SMTP_PORT SUPABASE_LOCAL_SMTP_SMTP_PORT SUPABASE_LOCAL_SMTP_POP3_PORT SUPABASE_ANALYTICS_PORT \
    SUPABASE_EDGE_RUNTIME_INSPECTOR_PORT SUPABASE_DB_POOLER_PORT
}

# Exports the lines of `stack_slot_env` into the calling shell. Returns 1 when the slot file is malformed.
stack_slot_export() {
  local lines line
  lines="$(stack_slot_env)" || return 1
  while IFS= read -r line; do
    [ -n "$line" ] && export "${line?}"
  done <<< "$lines"
  return 0
}
