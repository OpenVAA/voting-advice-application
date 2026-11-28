#!/usr/bin/env bash
# Self-test of 189.1.2-12-local-env-sitting.sh. Run it as
#   /bin/bash <path to this file>
# It runs the sitting under the system's bash 3.2 on a fixture repository
# root in a scratch directory: a fixture .env holding the three retired
# lines among unrelated ones, the repository's own .gitignore, and stubs
# for the Supabase CLI (whose status holds fixture keys built here at run
# time), yarn and pbcopy. git, node and the text tools run for real on the
# fixture. The retired-name guard runs for real when
# scripts/assert-env-names-current.mjs exists in the tree, and otherwise
# through a stub of its contract; the first line of the output says which.
# Neither the workstation's .env nor its stack is read or touched.

HERE=$(cd "$(dirname "$0")" && pwd)
SITTING=$HERE/189.1.2-12-local-env-sitting.sh
NODE_BIN=$HOME/.nvm/versions/node/v24.21.0/bin
[ -d "$NODE_BIN" ] && PATH="$NODE_BIN:$PATH"
. "$HERE/189.1.2-sitting-selftest-lib.sh"
REAL_GUARD=$ST_REPO/scripts/assert-env-names-current.mjs
if [ -f "$REAL_GUARD" ]; then GUARD_KIND=real; else GUARD_KIND=stub; fi
echo "guard=$GUARD_KIND"

st_init

# ---- fixture keys, built at run time ----------------------------------------

b64url() { printf '%s' "$1" | base64 | tr -d '=\n' | tr '+/' '-_'; }
jwt_of() {
  printf '%s.%s.%s' "$(b64url '{"alg":"HS256","typ":"JWT"}')" \
    "$(b64url "{\"role\":\"$1\",\"n\":\"$2\"}")" "$(b64url "signature-$1-$2")"
}
SB=sb
FX_PUB="${SB}_publishable_fixturePublic0Value1For2Tests"
FX_SEC="${SB}_secret_fixturePrivileged3Value4For5Tests"
FX_ANON=$(jwt_of anon status)
FX_SERVICE=$(jwt_of service_role status)
OLD_ANON=$(jwt_of anon former)
OLD_SERVICE=$(jwt_of service_role former)
SECRETS="$FX_PUB $FX_SEC $FX_ANON $FX_SERVICE $OLD_ANON $OLD_SERVICE"
printf '%s' "$FX_ANON" > "$ST_STATE/status-ANON_KEY"
printf '%s' "$FX_SERVICE" > "$ST_STATE/status-SERVICE_ROLE_KEY"
printf '%s' "$FX_PUB" > "$ST_STATE/status-PUBLISHABLE_KEY"
printf '%s' "$FX_SEC" > "$ST_STATE/status-SECRET_KEY"

# ---- stubs ------------------------------------------------------------------

st_stub supabase '
if [ "${SC_STATUS_RC:-0}" -ne 0 ]; then
  echo "failed to inspect container health: Error response from daemon:" \
    "No such container: supabase_db_fixture" >&2
  exit "$SC_STATUS_RC"
fi
echo "API_URL=\"http://127.0.0.1:54321\""
for n in ANON_KEY SERVICE_ROLE_KEY PUBLISHABLE_KEY SECRET_KEY; do
  [ "$n" = "${SC_DROP:-}" ] && continue
  printf "%s=\"%s\"\n" "$n" "$(cat "$ST_STATE/status-$n")"
done
echo "STUDIO_URL=\"http://127.0.0.1:54323\""'
st_stub yarn
st_stub pbcopy 'cat > "$ST_STATE/clipboard"'
st_require supabase yarn pbcopy
export SITTING_SUPABASE_BIN=$ST_STUBS/supabase

FIX=$ST_SCRATCH/root
export SITTING_ROOT=$FIX
ENV=$FIX/.env

write_guard_stub() {
  cat > "$1" <<'JS'
import { existsSync, readFileSync } from 'node:fs';
const retired = {
  PUBLIC_SUPABASE_ANON_KEY: 'rename it to PUBLIC_SUPABASE_PUBLISHABLE_KEY (the value may stay)',
  SUPABASE_SERVICE_ROLE_KEY: 'rename it to SUPABASE_SECRET_KEY',
  SUPABASE_ANON_KEY: 'delete it (the frontend and the tests read PUBLIC_SUPABASE_PUBLISHABLE_KEY)'
};
let found = 0;
for (const file of process.argv.slice(2)) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/);
    if (m && retired[m[1]]) {
      console.log(`${m[1]} is no longer read: ${retired[m[1]]}`);
      found++;
    }
  }
}
process.exit(found ? 1 : 0);
JS
}

# make_root: a fresh fixture repository root.
make_root() {
  rm -rf "$FIX"
  mkdir -p "$FIX/apps/supabase/supabase/functions" "$FIX/scripts"
  cp "$ST_REPO/.gitignore" "$FIX/.gitignore"
  git -C "$FIX" init -q
  if [ "$GUARD_KIND" = real ]; then
    ln -s "$REAL_GUARD" "$FIX/scripts/assert-env-names-current.mjs"
  else
    write_guard_stub "$FIX/scripts/assert-env-names-current.mjs"
  fi
  printf 'IDENTITY_PROVIDER_CLIENT_ID=fixture-client\n' \
    > "$FIX/apps/supabase/supabase/functions/.env"
}

write_stale_env() {
  {
    echo '# the fixture'
    echo 'PUBLIC_SUPABASE_URL=http://127.0.0.1:54321'
    echo "PUBLIC_SUPABASE_ANON_KEY=$OLD_ANON"
    echo "SUPABASE_ANON_KEY=$OLD_ANON"
    echo 'PUBLIC_PROJECT_ID=00000000-0000-0000-0000-000000000001'
    echo ''
    echo '  # an indented comment, kept as it is'
    echo "SUPABASE_SERVICE_ROLE_KEY=$OLD_SERVICE"
    echo 'LAST_LINE="kept as it is"'
  } > "$ENV"
  chmod 644 "$ENV"
  cp "$ENV" "$ST_SCRATCH/original.env"
}

# expected_env PUBLIC PRIVILEGED: the stale fixture after the rewrite.
expected_env() {
  {
    echo '# the fixture'
    echo 'PUBLIC_SUPABASE_URL=http://127.0.0.1:54321'
    echo "PUBLIC_SUPABASE_PUBLISHABLE_KEY=$1"
    echo 'PUBLIC_PROJECT_ID=00000000-0000-0000-0000-000000000001'
    echo ''
    echo '  # an indented comment, kept as it is'
    echo "SUPABASE_SECRET_KEY=$2"
    echo 'LAST_LINE="kept as it is"'
  } > "$ST_SCRATCH/expected.env"
}

count_backups() {
  local n=0 b
  for b in "$ENV".backup-*; do [ -e "$b" ] && n=$((n + 1)); done
  echo "$n"
}
no_rewrite_left() {
  local b
  for b in "$FIX"/.env.rewrite.*; do [ -e "$b" ] && return 1; done
  return 0
}
file_mode() { stat -f %Lp "$1" 2> /dev/null || stat -c %a "$1" 2> /dev/null; }
reply_matches() { grep -qE "$1" "$ST_REPLY"; }

st_attempt 189.1.2-08-local-selftest
A=$ST_ATTEMPT_ID

# ---- 1: the happy path ------------------------------------------------------

st_scenario happy-path
make_root
write_stale_env
expected_env "$FX_PUB" "$FX_SEC"
st_tty y
st_run happy "$SITTING" --attempt "$A"
st_assert_status 0
for l in s0_keys_mode=sb s0_node=v24 s0_supabase_cli=yes s0_git=yes \
  s0_yarn=yes s0_guard_script=yes s0_attempt_shape=ok \
  s1_status_exit=0 s1_public_present=yes s1_privileged_present=yes \
  s1_public_shape=sb_publishable s1_privileged_shape=sb_secret \
  s2_env_present=yes s2_retired_names=3 s2_new_names=0 \
  s3_confirmed=yes s3_backup_exit=0 s3_backup_mode=600 s3_rewrite_exit=0 \
  s4_guard_exit=0 s4_functions_guard_exit=0 s4_retired_names=0 \
  s4_new_names=2 s4_values_current=yes s4_other_lines_same=yes \
  s4_backup_ignored=yes s4_backup_mode=600 s4_check_env_local_exit=0 \
  temp_removed=yes; do
  st_assert_line "$l"
done
st_assert_no_line stopped_at=
st_check "the file is exactly the expected result" \
  cmp -s "$ENV" "$ST_SCRATCH/expected.env"
st_check "the file keeps its mode" test "$(file_mode "$ENV")" = 644
st_check "one backup was made" test "$(count_backups)" = 1
st_check "the backup is the file as it was" \
  cmp -s "$ENV".backup-* "$ST_SCRATCH/original.env"
st_check "no temporary rewrite file is left" no_rewrite_left
st_assert_called '^supabase status -o env$'
st_assert_called '^yarn check:env-local$'
st_assert_out 'cp -p'
st_general $SECRETS

# ---- 2: a second run finds the rename in place ------------------------------

st_scenario second-run-already
st_tty n
st_run already "$SITTING" --attempt "$A"
st_assert_status 0
for l in s2_retired_names=0 s2_new_names=2 s3_already=yes s4_guard_exit=0 \
  s4_retired_names=0 s4_new_names=2 s4_values_current=yes \
  s4_other_lines_same=yes s4_backup_ignored=yes s4_check_env_local_exit=0; do
  st_assert_line "$l"
done
st_assert_no_line s3_confirmed=
st_assert_no_line stopped_at=
st_check "no second backup" test "$(count_backups)" = 1
st_check "the file is unchanged" cmp -s "$ENV" "$ST_SCRATCH/expected.env"
st_general $SECRETS

# ---- 3: a resume at step 4 does not write -----------------------------------

st_scenario resume-from-4
st_tty n
st_run resume "$SITTING" --attempt "$A" --from 4
st_assert_status 0
for l in s0_resumed_from=4 s4_guard_exit=0 s4_retired_names=0 \
  s4_new_names=2 s4_other_lines_same=yes s4_backup_ignored=yes \
  s4_check_env_local_exit=0; do
  st_assert_line "$l"
done
st_assert_no_line s3_
st_check "no second backup" test "$(count_backups)" = 1
st_check "the file is unchanged" cmp -s "$ENV" "$ST_SCRATCH/expected.env"
st_general $SECRETS

# ---- 4: a new name already in the file is replaced, not doubled -------------

st_scenario new-name-present
make_root
{
  echo "PUBLIC_SUPABASE_PUBLISHABLE_KEY=stale-value"
  echo 'PUBLIC_SUPABASE_URL=http://127.0.0.1:54321'
  echo "PUBLIC_SUPABASE_ANON_KEY=$OLD_ANON"
  echo "export SUPABASE_SERVICE_ROLE_KEY=$OLD_SERVICE"
  echo "SUPABASE_ANON_KEY=$OLD_ANON"
  echo 'FRONTEND_PORT=5173'
} > "$ENV"
{
  echo "PUBLIC_SUPABASE_PUBLISHABLE_KEY=$FX_PUB"
  echo 'PUBLIC_SUPABASE_URL=http://127.0.0.1:54321'
  echo "export SUPABASE_SECRET_KEY=$FX_SEC"
  echo 'FRONTEND_PORT=5173'
} > "$ST_SCRATCH/expected.env"
st_tty y
st_run present "$SITTING" --attempt "$A"
st_assert_status 0
for l in s2_retired_names=3 s2_new_names=1 s3_rewrite_exit=0 \
  s4_retired_names=0 s4_new_names=2 s4_other_lines_same=yes; do
  st_assert_line "$l"
done
st_check "the file is exactly the expected result" \
  cmp -s "$ENV" "$ST_SCRATCH/expected.env"
st_general $SECRETS

# ---- 5: --keys legacy writes the legacy values under the new names ----------

st_scenario keys-legacy
make_root
write_stale_env
expected_env "$FX_ANON" "$FX_SERVICE"
st_tty y
st_run legacy "$SITTING" --attempt "$A" --keys legacy
st_assert_status 0
for l in s0_keys_mode=legacy s1_public_shape=jwt s1_privileged_shape=jwt \
  s3_rewrite_exit=0 s4_guard_exit=0 s4_new_names=2 s4_values_current=yes \
  s4_other_lines_same=yes; do
  st_assert_line "$l"
done
st_check "the file holds the legacy values under the new names" \
  cmp -s "$ENV" "$ST_SCRATCH/expected.env"
st_general $SECRETS

# ---- 6: a missing status line stops at step 1 -------------------------------

st_scenario missing-status-line
make_root
write_stale_env
st_tty n
SC_DROP=PUBLISHABLE_KEY st_run missing "$SITTING" --attempt "$A"
st_assert_status 1
for l in s1_status_exit=0 s1_public_present=no s1_privileged_present=yes \
  's1_error_line=the status prints no PUBLISHABLE_KEY line' \
  s1_public_shape=none stopped_at=1; do
  st_assert_line "$l"
done
st_assert_no_line s2_
st_check "the file is untouched" cmp -s "$ENV" "$ST_SCRATCH/original.env"
st_check "no backup" test "$(count_backups)" = 0
st_assert_not_called '^yarn'
st_general $SECRETS

# ---- 7: a failed status command leaves its error line -----------------------

st_scenario status-command-fails
st_tty n
SC_STATUS_RC=1 st_run failing "$SITTING" --attempt "$A"
st_assert_status 1
st_assert_line s1_status_exit=1
st_check "the reply holds the scrubbed first error line" reply_matches \
  '^answer_s1_status_line=failed to inspect container health Error response'
st_assert_line stopped_at=1
st_check "the file is untouched" cmp -s "$ENV" "$ST_SCRATCH/original.env"
st_general $SECRETS

# ---- 8: n at the confirmation leaves the file untouched ---------------------

st_scenario confirmation-declined
st_tty n
st_run declined "$SITTING" --attempt "$A"
st_assert_status 1
for l in s2_retired_names=3 s3_confirmed=no stopped_at=3; do
  st_assert_line "$l"
done
st_assert_no_line s3_backup
st_check "the file is untouched" cmp -s "$ENV" "$ST_SCRATCH/original.env"
st_check "no backup" test "$(count_backups)" = 0
st_assert_not_called '^yarn'
st_general $SECRETS

# ---- 9: an interrupt inside a helper whose output goes to a log -------------
# A grep that forwards to the real one sends TERM to the sitting while step 2
# runs other_lines with its output redirected to a log the clean-up removes.
# The reply must still reach the terminal, the clipboard and the reply file.
# This grep is not left in the stub directory after the scenario: every other
# scenario runs the real one.

st_scenario interrupt-in-redirected-helper
make_root
write_stale_env
st_tty n
REAL_GREP=$(PATH=$ST_REAL_PATH command -v grep)
cat > "$ST_STUBS/grep" <<STUB
#!/bin/bash
if [ "\$1" = -Ev ] && [ ! -e "\$ST_STATE/killed" ]; then
  : > "\$ST_STATE/killed"
  kill -TERM "\$PPID"
fi
exec "$REAL_GREP" "\$@"
STUB
chmod 700 "$ST_STUBS/grep"
rm -f "$ST_STATE/killed"
st_run interrupt "$SITTING" --attempt "$A"
rm -f "$ST_STUBS/grep"
st_check "the interrupt arrived inside the redirected helper" \
  test -e "$ST_STATE/killed"
st_assert_status 130
st_assert_out 'Interrupted.'
st_assert_out '---- the reply ----'
st_assert_out 'The sitting stopped at step 2.'
st_check "the reply was saved and named in the output" \
  test -n "$ST_REPLY" -a -f "$ST_REPLY"
st_check "the clipboard holds the reply" \
  cmp -s "$ST_STATE/clipboard" "$ST_REPLY"
for l in s2_env_present=yes s2_retired_names=3 stopped_at=2 \
  temp_removed=yes; do
  st_assert_line "$l"
done
st_assert_no_line s3_
st_check "the file is untouched" cmp -s "$ENV" "$ST_SCRATCH/original.env"
st_check "no backup" test "$(count_backups)" = 0
st_assert_not_called '^yarn'
st_general $SECRETS

st_end
