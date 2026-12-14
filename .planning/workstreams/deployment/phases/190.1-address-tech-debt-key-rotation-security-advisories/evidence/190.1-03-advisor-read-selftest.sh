#!/usr/bin/env bash
# Self-test of 190.1-03-advisor-read.sh. Run it as
#   /bin/bash <path to this file>
# It runs the read under the system's bash 3.2 against a fixture repository
# root holding the staging Supabase root's variables, with stubs for curl (the
# advisor's answer from a fixture file; every call records whether the header
# file it was given is mode 600 and carries the fixture bearer) and pbcopy.
# jq, git and the text tools run for real. No request leaves this script, and
# the fixture token is built here at run time.

HERE=$(cd "$(dirname "$0")" && pwd)
READ=$HERE/190.1-03-advisor-read.sh
LIB=$HERE/../../189.1.2-move-the-deployment-to-supabase-publishable-and-secret-keys/evidence/189.1.2-sitting-selftest-lib.sh
. "$LIB"

st_init

# ---- fixture token, built at run time ----------------------------------------

SBP=sbp
FX_TOKEN="${SBP}_fixtureAccess0Token1Value2ForAdvisorTests"
printf 'Authorization: Bearer %s\n' "$FX_TOKEN" > "$ST_STATE/expected-header"
REF=cofbsatfrdysyphajsky
URL="https://api.supabase.com/v1/projects/$REF/advisors/security"
BODY_MARK=fixtureBodyMarkerNeverPrinted

# ---- stubs -------------------------------------------------------------------

st_stub curl '
out=
url=
hdr=
while [ $# -gt 0 ]; do
  case $1 in
    -o) out=$2; shift ;;
    -H) case $2 in @*) hdr=${2#@} ;; esac; shift ;;
    -w | --max-time) shift ;;
    -X | -d | --data | --data-binary | -T | --upload-file) echo "write" >> "$ST_STATE/writes"; shift ;;
    https://*) url=$1 ;;
  esac
  shift
done
mode=$(stat -f %Lp "$hdr" 2> /dev/null || stat -c %a "$hdr" 2> /dev/null)
if [ "$mode" = 600 ] && cmp -s "$hdr" "$ST_STATE/expected-header"; then
  echo yes >> "$ST_STATE/header-ok"
else
  echo no >> "$ST_STATE/header-ok"
fi
[ -n "$out" ] && cat "$ST_STATE/body" > "$out"
printf "%s" "${SC_STATUS:-200}"
exit 0'
st_stub pbcopy 'cat > "$ST_STATE/clipboard"'
st_require curl pbcopy

# ---- the fixture root --------------------------------------------------------

FIX=$ST_SCRATCH/root
export SITTING_ROOT=$FIX
mkdir -p "$FIX/infra/envs/staging/supabase"
{
  echo '# the fixture'
  echo 'public_origin = "https://staging.openvaa.org"'
  echo "project_ref     = \"$REF\""
} > "$FIX/infra/envs/staging/supabase/terraform.tfvars"

SF=$ST_SCRATCH/secrets.env
secrets_file() {
  {
    printf 'SUPABASE_DB_PASSWORD=%s\n' fixtureOtherValue
    printf 'SUPABASE_ACCESS_TOKEN=%s\n' "${1:-$FX_TOKEN}"
  } > "$SF"
  chmod 600 "$SF"
}

fresh() {
  rm -f "$ST_STATE/header-ok" "$ST_STATE/writes" "$ST_STATE/clipboard"
  rm -rf "$FIX/tmp"
  printf '%s\n' "$1" > "$ST_STATE/body"
}

curl_calls() { grep -c '^curl ' "$ST_CALLS"; }
header_ok() { test "$(cat "$ST_STATE/header-ok" 2> /dev/null)" = yes; }
no_writes() { test ! -s "$ST_STATE/writes"; }
token_not_on_argv() { ! grep -qF -- "$FX_TOKEN" "$ST_CALLS"; }

st_attempt 190.1-03-1
run() { st_run "$1" "$READ" --attempt "$ST_ATTEMPT_ID" "${@:2}"; }
general() { st_general "$FX_TOKEN"; }

# ---- 1: a 200 with one lint of each level, unattended ---------------------------

st_scenario one-lint-of-each-level
fresh '{"lints": [
  {"name": "rls_enabled_no_policy", "title": "RLS Enabled No Policy: x=y",
   "level": "INFO", "categories": ["SECURITY"], "detail": "'"$BODY_MARK"'",
   "remediation": "https://example.invalid/0008",
   "metadata": {"schema": "public", "name": "notes", "type": "table"},
   "cache_key": "rls_enabled_no_policy_public_notes"},
  {"name": "rls_disabled_in_public", "title": "RLS Disabled in Public",
   "level": "ERROR", "categories": ["SECURITY"], "detail": "d",
   "remediation": "r", "metadata": {"schema": "public", "name": "things",
   "type": "table"}, "cache_key": "k1"},
  {"name": "auth_leaked_password_protection",
   "title": "Leaked Password Protection Disabled", "level": "WARN",
   "categories": ["SECURITY"], "detail": "d", "remediation": "r",
   "metadata": {"type": "auth", "entity": "Auth"}, "cache_key": "k2"}]}'
secrets_file
SC_STATUS=200 run each --secrets-file "$SF"
st_assert_status 0
st_assert_line s0_curl=yes
st_assert_line s1_project_ref=$REF
st_assert_line s2_unattended=yes
st_assert_line s2_token_shape=ok
st_assert_line s3_status=200
st_assert_line 'lint=ERROR rls_disabled_in_public public things RLS Disabled in Public'
st_assert_line 'lint=WARN auth_leaked_password_protection - - Leaked Password Protection Disabled'
st_assert_line 'lint=INFO rls_enabled_no_policy public notes RLS Enabled No Policy x y'
st_assert_line lints_error=1
st_assert_line lints_warn=1
st_assert_line lints_info=1
st_assert_line s3_result=ok
st_check "the lint lines come in level order" test "$(grep '^answer_lint=' "$ST_REPLY" | cut -d' ' -f1 | tr '\n' ' ')" = 'answer_lint=ERROR answer_lint=WARN answer_lint=INFO '
st_check "one curl call" test "$(curl_calls)" = 1
st_assert_called "^curl .*-H @[^ ]*mgmt[.]h .*$URL\$"
st_check "the header file was mode 600 and carried the bearer" header_ok
st_check "no write option reached curl" no_writes
st_check "the token was on no stub's argv" token_not_on_argv
st_assert_not_out "$BODY_MARK"
st_assert_no_line stopped_at=
general

# ---- 2: a 200 whose answer has another shape --------------------------------------

st_scenario unexpected-shape
fresh '{}'
secrets_file
SC_STATUS=200 run shape --secrets-file "$SF"
st_assert_status 1
st_assert_line s3_status=200
st_assert_line s3_result=unexpected_shape
st_assert_no_line lint=
st_assert_no_line lints_
st_assert_line stopped_at=3
st_check "the token was on no stub's argv" token_not_on_argv
general

# ---- 3: a 401 prints the status and nothing of the body -----------------------------

st_scenario http-401
fresh '{"message": "Unauthorized '"$BODY_MARK"'"}'
secrets_file
SC_STATUS=401 run unauthorised --secrets-file "$SF"
st_assert_status 1
st_assert_line s3_status=401
st_assert_line s3_result=http_error
st_assert_no_line lint
st_assert_line stopped_at=3
st_assert_not_out "$BODY_MARK"
st_check "the token was on no stub's argv" token_not_on_argv
general

# ---- 4: the token typed at the terminal, an empty lint list --------------------------

st_scenario typed-token-empty-list
fresh '{"lints": []}'
st_tty "$FX_TOKEN"
SC_STATUS=200 run typed
unset SITTING_TTY
st_assert_status 0
st_assert_line s2_unattended=no
st_assert_line s2_token_shape=ok
st_assert_line lints_error=0
st_assert_line lints_warn=0
st_assert_line lints_info=0
st_assert_no_line lint=
st_check "the header file was mode 600 and carried the bearer" header_ok
st_check "the token was on no stub's argv" token_not_on_argv
general

# ---- 5: a token of the wrong shape stops before any request ---------------------------

st_scenario wrong-token-shape
fresh '{"lints": []}'
secrets_file 'not-an-access-token'
run badshape --secrets-file "$SF"
st_assert_status 1
st_assert_line s2_token_shape=bad
st_assert_line stopped_at=2
st_assert_not_called '^curl '
general

# ---- 6: a secrets file others can read is refused ---------------------------------------

st_scenario secrets-file-mode-644
fresh '{"lints": []}'
secrets_file
chmod 644 "$SF"
run mode --secrets-file "$SF"
st_assert_status 2
st_assert_out 'mode 600'
st_check "nothing ran" test ! -s "$ST_CALLS"
st_check "no reply was saved" test ! -d "$FIX/tmp"

# ---- 7: a secrets file inside the tree that Git does not ignore is refused ---------------

st_scenario secrets-file-in-tree
fresh '{"lints": []}'
secrets_file
mv "$SF" "$FIX/secrets.env"
run intree --secrets-file "$FIX/secrets.env"
st_assert_status 2
st_assert_out 'inside the tree and not ignored'
st_check "nothing ran" test ! -s "$ST_CALLS"
rm -f "$FIX/secrets.env"

st_end
