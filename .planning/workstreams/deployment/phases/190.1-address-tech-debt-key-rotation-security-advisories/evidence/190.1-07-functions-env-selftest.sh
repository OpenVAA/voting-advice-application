#!/usr/bin/env bash
# Self-test of 190.1-07-functions-env-sitting.sh. Run it as
#   /bin/bash <path to this file>
# It runs the sitting under the system's bash 3.2 on a fixture repository
# root in a scratch directory, through its --file seam: the repository's
# own .gitignore and functions/.env.example, the real retired-name guard
# (copied), fixture functions .env files built here at run time, and
# stubs for yarn and pbcopy. git, node and the text tools run for real on
# the fixture. Neither the workstation's .env files nor its stack is read
# or touched.

HERE=$(cd "$(dirname "$0")" && pwd)
SITTING=$HERE/190.1-07-functions-env-sitting.sh
LIB=$HERE/../../189.1.2-move-the-deployment-to-supabase-publishable-and-secret-keys/evidence/189.1.2-sitting-selftest-lib.sh
NODE_BIN=$HOME/.nvm/versions/node/v24.21.0/bin
[ -d "$NODE_BIN" ] && PATH="$NODE_BIN:$PATH"
. "$LIB"

st_init

# ---- fixture values, built at run time --------------------------------------

b64url() { printf '%s' "$1" | base64 | tr -d '=\n' | tr '+/' '-_'; }
# The payload is built in a variable first: inside "$(...)", bash would
# brace-expand a literal {..,..} and hand printf a fourth argument.
jwt_of() {
  local payload='{"role":"'"$1"'","n":"'"$2"'"}'
  printf '%s.%s.%s' "$(b64url '{"alg":"HS256","typ":"JWT"}')" \
    "$(b64url "$payload")" "$(b64url "signature-$1-$2")"
}
SB=sb
OLD_ANON=$(jwt_of anon former)
OLD_SERVICE=$(jwt_of service_role former)
FX_SEC="${SB}_secret_fixturePrivileged3Value4For5Tests"
FX_PUB="${SB}_publishable_fixturePublic0Value1For2Tests"
FX_JWKS='[{"kty":"RSA","d":"fixturePrivateExponent6Value7For8Tests"}]'
FX_SERVER=fixtureServerSecret9Value0For1TestsAbcdef
SECRETS="$OLD_ANON $OLD_SERVICE $FX_SEC $FX_PUB fixturePrivateExponent6Value7For8Tests $FX_SERVER"

st_stub yarn
st_stub pbcopy 'cat > "$ST_STATE/clipboard"'
st_require yarn pbcopy

FIX=$ST_SCRATCH/root
export SITTING_ROOT=$FIX
FDIR=$FIX/apps/supabase/supabase/functions
ENV=$FDIR/.env
REL=apps/supabase/supabase/functions/.env

make_root() {
  rm -rf "$FIX"
  mkdir -p "$FDIR" "$FIX/scripts/lib"
  cp "$ST_REPO/.gitignore" "$FIX/.gitignore"
  cp "$ST_REPO/apps/supabase/supabase/functions/.env.example" "$FDIR/.env.example"
  git -C "$FIX" init -q
  # Copied, not linked: the guard runs its check only when invoked by its own
  # path, so through a link it would exit 0 having checked nothing.
  for f in assert-env-names-current.mjs assert-env-pair-registry.mjs \
    lib/comment-spans.mjs; do
    cp "$ST_REPO/scripts/$f" "$FIX/scripts/$f"
  done
}

# The unrelated lines every fixture holds, values included.
common_lines() {
  echo '# the fixture'
  echo 'IDENTITY_PROVIDER_TYPE=signicat-ftn'
  echo "IDENTITY_PROVIDER_DECRYPTION_JWKS='$FX_JWKS'"
  echo ''
  echo '  # an indented comment, kept as it is'
  echo "IDENTITY_CALLBACK_SERVER_SECRET=$FX_SERVER"
}

# write_stale: the three retired names, the service-role one holding the
# legacy JWT, and neither key-name variable; no newline at the end.
write_stale() {
  {
    common_lines
    echo "PUBLIC_SUPABASE_ANON_KEY=$FX_PUB"
    echo "SUPABASE_ANON_KEY=$OLD_ANON"
    echo 'PUBLIC_PROJECT_ID=00000000-0000-0000-0000-000000000001'
    echo "export SUPABASE_SERVICE_ROLE_KEY=$OLD_SERVICE"
    printf 'SMTP_FROM="kept as it is"'
  } > "$ENV"
  chmod 640 "$ENV"
  cp "$ENV" "$ST_SCRATCH/original.env"
  {
    common_lines
    echo "PUBLIC_SUPABASE_PUBLISHABLE_KEY=$FX_PUB"
    echo 'PUBLIC_PROJECT_ID=00000000-0000-0000-0000-000000000001'
    echo 'SMTP_FROM="kept as it is"'
    echo 'FUNCTIONS_SECRET_KEY_NAME=default'
    echo 'FUNCTIONS_PUBLISHABLE_KEY_NAME=default'
  } > "$ST_SCRATCH/expected.env"
}

# write_current: nothing retired, both key-name variables present.
write_current() {
  {
    common_lines
    echo 'FUNCTIONS_SECRET_KEY_NAME=default'
    echo 'FUNCTIONS_PUBLISHABLE_KEY_NAME=default'
    echo 'PUBLIC_PROJECT_ID=00000000-0000-0000-0000-000000000001'
  } > "$ENV"
  chmod 600 "$ENV"
  cp "$ENV" "$ST_SCRATCH/original.env"
}

count_backups() {
  local n=0 b
  for b in "$ENV".backup-*; do [ -e "$b" ] && n=$((n + 1)); done
  echo "$n"
}
no_rewrite_left() {
  local b
  for b in "$FDIR"/.env.functions-rewrite.*; do [ -e "$b" ] && return 1; done
  return 0
}
file_mode() { stat -f %Lp "$1" 2> /dev/null || stat -c %a "$1" 2> /dev/null; }

st_attempt 190.1-07-functions-env-selftest
A=$ST_ATTEMPT_ID

# ---- 1: retired names and neither key-name variable -------------------------

st_scenario stale-file
make_root
write_stale
st_tty y
st_run stale "$SITTING" --attempt "$A" --file "$REL"
st_assert_status 0
for l in s0_node=v24 s0_git=yes s0_yarn=yes s0_guard_script=yes \
  s0_attempt_shape=ok "s1_file=$REL" s1_file_under_repo=yes \
  s1_file_present=yes s1_file_ignored=yes s1_template_present=yes \
  s2_program_exit=0 \
  "s2_retired=PUBLIC_SUPABASE_ANON_KEY line 7,SUPABASE_ANON_KEY line 8,SUPABASE_SERVICE_ROLE_KEY line 10" \
  s2_retired_count=3 s2_jwt_secret_key_lines=0 \
  s2_secret_key_name=absent s2_publishable_key_name=absent \
  s2_renamed=PUBLIC_SUPABASE_ANON_KEY-\>PUBLIC_SUPABASE_PUBLISHABLE_KEY \
  s2_deleted=SUPABASE_ANON_KEY,SUPABASE_SERVICE_ROLE_KEY \
  s2_appended=FUNCTIONS_SECRET_KEY_NAME,FUNCTIONS_PUBLISHABLE_KEY_NAME \
  s2_work=5 s3_confirmed=yes s3_backup_exit=0 s3_backup_mode=600 \
  s3_program_exit=0 s3_written=yes s4_guard_exit=0 s4_program_exit=0 \
  s4_retired=none s4_work=0 s4_secret_key_name=present \
  s4_publishable_key_name=present s4_other_lines_same=yes \
  s4_backup_ignored=yes s4_backup_mode=600 s4_check_env_local_exit=0 \
  temp_removed=yes; do
  st_assert_line "$l"
done
st_assert_no_line stopped_at=
st_check "the file is exactly the expected result" \
  cmp -s "$ENV" "$ST_SCRATCH/expected.env"
st_check "the file keeps its mode" test "$(file_mode "$ENV")" = 640
st_check "one backup was made" test "$(count_backups)" = 1
st_check "the backup is the file as it was" \
  cmp -s "$ENV".backup-* "$ST_SCRATCH/original.env"
st_check "no temporary rewrite file is left" no_rewrite_left
st_assert_called '^yarn check:env-local$'
st_assert_out 'cp -p'
st_general $SECRETS

# ---- 2: the same file again: nothing to change ------------------------------

st_scenario second-run-already
st_tty n
st_run again "$SITTING" --attempt "$A" --file "$REL"
st_assert_status 0
for l in s2_retired=none s2_work=0 s3_already=yes s4_guard_exit=0 s4_work=0 \
  s4_other_lines_same=yes s4_backup_ignored=yes s4_check_env_local_exit=0; do
  st_assert_line "$l"
done
st_assert_no_line s3_confirmed=
st_check "no second backup" test "$(count_backups)" = 1
st_check "the file is unchanged" cmp -s "$ENV" "$ST_SCRATCH/expected.env"
st_general $SECRETS

# ---- 3: an up-to-date file is not written -----------------------------------

st_scenario up-to-date
make_root
write_current
st_tty n
st_run current "$SITTING" --attempt "$A" --file "$REL"
st_assert_status 0
for l in s2_retired=none s2_retired_count=0 \
  s2_secret_key_name=present s2_publishable_key_name=present \
  s2_renamed=none s2_deleted=none s2_appended=none s2_work=0 s3_already=yes \
  s4_guard_exit=0 s4_work=0 s4_other_lines_same=yes s4_backup_ignored=none \
  s4_check_env_local_exit=0; do
  st_assert_line "$l"
done
st_assert_no_line s3_confirmed=
st_check "the file is untouched" cmp -s "$ENV" "$ST_SCRATCH/original.env"
st_check "no backup" test "$(count_backups)" = 0
st_general $SECRETS

# ---- 4: n at the confirmation leaves the file untouched ---------------------

st_scenario confirmation-declined
make_root
write_stale
st_tty n
st_run declined "$SITTING" --attempt "$A" --file "$REL"
st_assert_status 1
for l in s2_retired_count=3 s2_work=5 s3_confirmed=no stopped_at=3; do
  st_assert_line "$l"
done
st_assert_no_line s3_backup
st_assert_no_line s4_
st_check "the file is untouched" cmp -s "$ENV" "$ST_SCRATCH/original.env"
st_check "no backup" test "$(count_backups)" = 0
st_assert_not_called '^yarn'
st_general $SECRETS

# ---- 5: a rename whose name is taken, and a secret key that is a JWT --------
# A non-JWT service-role value is renamed; a publishable name already in the
# file turns the anon rename into a deletion; a SUPABASE_SECRET_KEY already
# holding a JWT is deleted.

st_scenario rename-target-taken
make_root
{
  echo "PUBLIC_SUPABASE_PUBLISHABLE_KEY=$FX_PUB"
  echo "PUBLIC_SUPABASE_ANON_KEY=$OLD_ANON"
  echo "SUPABASE_SERVICE_ROLE_KEY=$FX_SEC"
  echo 'FUNCTIONS_SECRET_KEY_NAME=default'
} > "$ENV"
{
  echo "PUBLIC_SUPABASE_PUBLISHABLE_KEY=$FX_PUB"
  echo "SUPABASE_SECRET_KEY=$FX_SEC"
  echo 'FUNCTIONS_SECRET_KEY_NAME=default'
  echo 'FUNCTIONS_PUBLISHABLE_KEY_NAME=default'
} > "$ST_SCRATCH/expected.env"
st_tty y
st_run taken "$SITTING" --attempt "$A" --file "$REL"
st_assert_status 0
for l in s2_retired_count=2 \
  s2_renamed=SUPABASE_SERVICE_ROLE_KEY-\>SUPABASE_SECRET_KEY \
  s2_deleted=PUBLIC_SUPABASE_ANON_KEY s2_appended=FUNCTIONS_PUBLISHABLE_KEY_NAME \
  s2_secret_key_name=present s3_written=yes s4_guard_exit=0 \
  s4_work=0 s4_check_env_local_exit=0; do
  st_assert_line "$l"
done
st_check "the file is exactly the expected result" \
  cmp -s "$ENV" "$ST_SCRATCH/expected.env"
st_general $SECRETS

st_scenario secret-key-jwt
make_root
{
  echo "SUPABASE_SECRET_KEY=$OLD_SERVICE"
  echo 'FUNCTIONS_SECRET_KEY_NAME=default'
  echo 'FUNCTIONS_PUBLISHABLE_KEY_NAME=default'
} > "$ENV"
{
  echo 'FUNCTIONS_SECRET_KEY_NAME=default'
  echo 'FUNCTIONS_PUBLISHABLE_KEY_NAME=default'
} > "$ST_SCRATCH/expected.env"
st_tty y
st_run jwt "$SITTING" --attempt "$A" --file "$REL"
st_assert_status 0
for l in s2_retired_count=0 s2_jwt_secret_key_lines=1 \
  s2_deleted=SUPABASE_SECRET_KEY s2_work=1 s3_written=yes s4_guard_exit=0 \
  s4_jwt_secret_key_lines=0 s4_work=0; do
  st_assert_line "$l"
done
st_check "the file is exactly the expected result" \
  cmp -s "$ENV" "$ST_SCRATCH/expected.env"
st_general $SECRETS

# ---- 6: check:env-local failing stops the sitting at step 4 -----------------

st_scenario check-env-local-fails
make_root
write_current
st_tty n
STUB_OUT_yarn="[ERROR] scripts/assert-edge-function-env.mjs: 'SITE_URL' is not set in the env file" \
  STUB_RC_yarn=1 st_run failing "$SITTING" --attempt "$A" --file "$REL"
st_assert_status 1
st_assert_line s4_check_env_local_exit=1
st_check "the reply holds the scrubbed error line" grep -qE \
  "^answer_s4_check_env_local_line=\[ERROR\] .*'SITE_URL' is not set in the env file$" \
  "$ST_REPLY"
st_assert_line stopped_at=4
st_general $SECRETS

# ---- 7: a file outside the repository stops at step 1 -----------------------

st_scenario outside-repository
make_root
mkdir -p "$ST_SCRATCH/elsewhere"
printf 'FUNCTIONS_SECRET_KEY_NAME=default\n' > "$ST_SCRATCH/elsewhere/.env"
st_tty n
st_run outside "$SITTING" --attempt "$A" --file "$ST_SCRATCH/elsewhere/.env"
st_assert_status 1
st_assert_line s1_file_under_repo=no
st_assert_line 's1_file=outside the repository'
st_assert_line stopped_at=1
st_assert_no_line s2_
st_assert_not_called '^yarn'
st_general $SECRETS

# ---- 8: a resume at step 4 does not write -----------------------------------

st_scenario resume-from-4
make_root
write_stale
st_tty n
st_run resume "$SITTING" --attempt "$A" --file "$REL" --from 4
st_assert_status 1
for l in s0_resumed_from=4 s2_work=5 s4_guard_exit=1 s4_work=5 stopped_at=4; do
  st_assert_line "$l"
done
st_assert_no_line s3_
st_check "the file is untouched" cmp -s "$ENV" "$ST_SCRATCH/original.env"
st_check "no backup" test "$(count_backups)" = 0
st_general $SECRETS

st_end
