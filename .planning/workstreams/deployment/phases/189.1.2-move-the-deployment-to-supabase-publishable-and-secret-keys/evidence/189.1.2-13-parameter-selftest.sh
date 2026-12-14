#!/usr/bin/env bash
# Self-test of 189.1.2-13-parameter-sitting.sh (script A0). Run it as
#   /bin/bash <path to this file>
# It runs the sitting under the system's bash 3.2 against a fixture
# repository root holding the task environment list and the two staging
# roots' variables as they are after plans 17 and 03, with stubs for aws
# (an in-memory parameter store in the scratch directory), curl (which
# also checks the headers each request carries), gh, git and pbcopy. jq
# and the text tools run for real. No AWS, GitHub or Supabase call leaves
# this script, and the fixture keys are built here at run time.

HERE=$(cd "$(dirname "$0")" && pwd)
SITTING=$HERE/189.1.2-13-parameter-sitting.sh
. "$HERE/189.1.2-sitting-selftest-lib.sh"

st_init

# ---- fixture keys and values, built at run time -----------------------------

b64url() { printf '%s' "$1" | base64 | tr -d '=\n' | tr '+/' '-_'; }
jwt_of() {
  printf '%s.%s.%s' "$(b64url '{"alg":"HS256","typ":"JWT"}')" \
    "$(b64url "{\"role\":\"$1\"}")" "$(b64url "signature-$1")"
}
SB=sb
FX_PUB="${SB}_publishable_fixturePublic0Value1For2Tests"
FX_OTHER_PUB="${SB}_publishable_fixtureOther3Value4For5Tests"
FX_SEC="${SB}_secret_fixturePrivileged6Value7For8Tests"
FX_JWT=$(jwt_of anon)
FX_FORMER=$(jwt_of anon-former)
SECRETS="$FX_PUB $FX_OTHER_PUB $FX_SEC $FX_JWT $FX_FORMER"
DEPLOY=$(printf 'a%.0s' 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 \
  21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 37 38 39 40)
OTHER_COMMIT=$(printf '%s' "$DEPLOY" | tr a b)
printf '%s' "$FX_PUB" > "$ST_STATE/fx-pub"
printf '%s' "$FX_SEC" > "$ST_STATE/fx-sec"
PN=/openvaa/staging/frontend/PUBLIC_SUPABASE_PUBLISHABLE_KEY
FORMER=/openvaa/staging/frontend/PUBLIC_SUPABASE_ANON_KEY
STORE=$ST_STATE/ssm

# ---- stubs ------------------------------------------------------------------

st_stub aws '
sub="$1 $2"
shift 2
name=
filters=
while [ $# -gt 0 ]; do
  case $1 in
    --name) name=$2; shift ;;
    --parameter-filters) filters=$2; shift ;;
  esac
  shift
done
mkdir -p "$ST_STATE/ssm"
slot() { printf "%s/ssm/%s" "$ST_STATE" "$(printf "%s" "$1" | tr / _)"; }
case $sub in
  "sts get-caller-identity")
    if [ "${SC_STS_RC:-0}" -ne 0 ]; then
      echo "Error when retrieving token from sso: Token has expired and" \
        "refresh failed" >&2
      exit "$SC_STS_RC"
    fi
    echo "${SC_ACCOUNT:-123456789012}" ;;
  "ssm get-parameter")
    f=$(slot "$name")
    if [ -f "$f" ]; then cat "$f"; echo; exit 0; fi
    echo "An error occurred (ParameterNotFound) when calling the" \
      "GetParameter operation: " >&2
    exit 254 ;;
  "ssm put-parameter")
    v=$(cat)
    if [ "${SC_PUT_RC:-0}" -ne 0 ]; then
      echo "An error occurred (AccessDeniedException) when calling the" \
        "PutParameter operation: User: arn:aws:sts::123456789012:assumed-role/" \
        | tr -d "\n" >&2
      echo "openvaa-admin/fixture-person is not authorized to perform:" \
        "ssm:PutParameter" >&2
      exit "$SC_PUT_RC"
    fi
    f=$(slot "$name")
    if [ -f "$f" ]; then
      echo "An error occurred (ParameterAlreadyExists) when calling the" \
        "PutParameter operation: The parameter already exists." >&2
      exit 254
    fi
    printf "%s" "$v" > "$f"
    echo "{\"Version\": 1, \"Tier\": \"Standard\"}" ;;
  "ssm describe-parameters")
    n=${filters#Key=Name,Values=}
    if [ -f "$(slot "$n")" ]; then
      printf "{\"Parameters\":[{\"Name\":\"%s\",\"Type\":\"SecureString\"," "$n"
      printf "\"KeyId\":\"alias/aws/ssm\"}]}\n"
    else
      echo "{\"Parameters\":[]}"
    fi ;;
  *) echo "aws stub: unexpected call" >&2; exit 97 ;;
esac'
st_stub curl '
url=
hdr=
while [ $# -gt 0 ]; do
  case $1 in
    -H) case $2 in @*) hdr=${2#@} ;; esac; shift ;;
    https://*) url=$1 ;;
  esac
  shift
done
mode=$(stat -f %Lp "$hdr" 2> /dev/null || stat -c %a "$hdr" 2> /dev/null)
case $url in
  https://cofbsatfrdysyphajsky.supabase.co/auth/v1/settings)
    if grep -qxF "apikey: $(cat "$ST_STATE/fx-pub")" "$hdr" \
      && ! grep -qi "^authorization" "$hdr"; then
      echo "ok $mode" > "$ST_STATE/served-headers"
    fi
    printf "%s" "${SC_SERVED_STATUS:-200}" ;;
  "https://cofbsatfrdysyphajsky.supabase.co/auth/v1/admin/users?page=1&per_page=1")
    k=$(cat "$ST_STATE/fx-sec")
    if grep -qxF "apikey: $k" "$hdr" \
      && grep -qxF "Authorization: Bearer $k" "$hdr"; then
      echo "ok $mode" > "$ST_STATE/probe-headers"
    fi
    printf "%s" "${SC_ADMIN_STATUS:-200}" ;;
  *) echo "curl stub: unexpected URL" >&2; printf "000"; exit 6 ;;
esac'
st_stub gh
st_stub git '
case "$*" in
  "rev-parse --verify --quiet refs/evidence/189.1.2/deploy^{commit}")
    [ -n "${SC_DEPLOY_REF:-}" ] || exit 1
    echo "$SC_DEPLOY_REF" ;;
  *) echo "git stub: unexpected call" >&2; exit 97 ;;
esac'
st_stub pbcopy 'cat > "$ST_STATE/clipboard"'
st_require aws curl gh git pbcopy
export SC_DEPLOY_REF=$DEPLOY

# ---- the fixture root -------------------------------------------------------

FIX=$ST_SCRATCH/root
export SITTING_ROOT=$FIX
mkdir -p "$FIX/infra/envs/staging/aws" "$FIX/infra/envs/staging/supabase" \
  "$FIX/infra/modules/frontend-service"
{
  echo '# the fixture'
  echo 'aws_account_id = "123456789012"'
  echo 'aws_region     = "eu-north-1"'
  echo 'environment    = "staging"'
  echo 'parameter_path     = "/openvaa/staging/frontend"'
} > "$FIX/infra/envs/staging/aws/terraform.tfvars"
{
  echo '# the fixture'
  echo 'project_ref     = "cofbsatfrdysyphajsky"'
  echo 'region          = "eu-north-1"'
} > "$FIX/infra/envs/staging/supabase/terraform.tfvars"
cat > "$FIX/infra/modules/frontend-service/task-environment.json" <<'JSON'
{
  "variables": [
    { "name": "PUBLIC_SUPABASE_URL", "source": "value", "required": true },
    { "name": "PUBLIC_SUPABASE_PUBLISHABLE_KEY", "source": "parameter", "required": true },
    { "name": "PUBLIC_PROJECT_ID", "source": "value", "required": true },
    { "name": "ANALYTICS_POSTHOG_KEY", "source": "parameter", "required": false }
  ]
}
JSON

# fresh_store [VALUE]: the parameter store with the former parameter, and
# with the new one holding VALUE when given.
fresh_store() {
  rm -rf "$STORE"
  mkdir -p "$STORE"
  printf '%s' "$FX_FORMER" > "$STORE/$(printf '%s' "$FORMER" | tr / _)"
  [ -n "${1:-}" ] && printf '%s' "$1" > "$STORE/$(printf '%s' "$PN" | tr / _)"
  rm -f "$ST_STATE/served-headers" "$ST_STATE/probe-headers"
}
stored_is_pub() { cmp -s "$STORE/$(printf '%s' "$PN" | tr / _)" "$ST_STATE/fx-pub"; }
former_kept() {
  test "$(cat "$STORE/$(printf '%s' "$FORMER" | tr / _)")" = "$FX_FORMER"
}
puts() { grep -c '^aws ssm put-parameter' "$ST_CALLS"; }
no_secret_in_aws_calls() { ! grep '^aws ' "$ST_CALLS" | grep -qF "$FX_SEC"; }
reply_matches() { grep -qE "$1" "$ST_REPLY"; }
reply_lacks() { ! grep -qF "$1" "$ST_REPLY"; }

st_attempt 189.1.2-08-a0-selftest
A=$ST_ATTEMPT_ID
run() { st_run "$1" "$SITTING" --attempt "$A" --deploy-commit "$DEPLOY" "${@:2}"; }

# ---- 1: the happy path, approved --------------------------------------------

st_scenario happy-path-approve
fresh_store
st_tty "$FX_PUB" y "$FX_SEC" approve
run approve
st_assert_status 0
for l in s0_aws=yes s0_jq=yes s0_curl=yes s0_git=yes s0_gh_signed_in=yes \
  s0_attempt_shape=ok s0_deploy_commit_shape=ok s1_task_list_exit=0 \
  s1_task_key_entries=1 \
  s1_task_key_name=PUBLIC_SUPABASE_PUBLISHABLE_KEY s1_task_key_source=parameter \
  "s1_param_name=$PN" "s1_former_param_name=$FORMER" s1_region=eu-north-1 \
  s1_project_ref=cofbsatfrdysyphajsky s1_deploy_commit_ok=yes \
  s2_account_read_exit=0 s2_account_ok=yes s3_publishable_shape=ok \
  s4_curl_exit=0 s4_served_status=200 s5_param_before=absent \
  s6_confirmed=yes s6_put_exit=0 s7_param_present=yes \
  s7_param_type=SecureString s7_param_key_alias=alias/aws/ssm \
  s7_param_shape=ok s7_param_equals_typed=yes s7_former_param_present=yes \
  s8_privileged_shape=ok s8_curl_exit=0 s8_admin_status=200 push=approve \
  temp_removed=yes; do
  st_assert_line "$l"
done
st_assert_no_line stopped_at=
st_check "one put-parameter" test "$(puts)" = 1
PUT="^aws ssm put-parameter --name $PN --type SecureString"
st_assert_called "$PUT --key-id alias/aws/ssm --value file:///dev/stdin "
st_assert_not_called 'overwrite'
st_assert_called '^aws sts get-caller-identity'
st_check "the stored value is the typed publishable key" stored_is_pub
st_check "the former parameter is kept" former_kept
st_check "step 4 sent the publishable key as apikey alone, from a mode-600 file" \
  test "$(cat "$ST_STATE/served-headers" 2> /dev/null)" = "ok 600"
st_check "step 8 sent the secret key as apikey and Bearer, from a mode-600 file" \
  test "$(cat "$ST_STATE/probe-headers" 2> /dev/null)" = "ok 600"
st_check "the secret fixture is in no aws call" no_secret_in_aws_calls
st_general $SECRETS

# ---- 2: declined ------------------------------------------------------------

st_scenario decline
fresh_store
st_tty "$FX_PUB" y "$FX_SEC" decline
run decline
st_assert_status 0
st_assert_line s6_put_exit=0
st_assert_line push=decline
st_general $SECRETS

# ---- 3: a secret key typed at step 3 ----------------------------------------

st_scenario secret-key-at-step-3
fresh_store
st_tty "$FX_SEC" y "$FX_SEC" approve
run secret3
st_assert_status 1
st_assert_line s3_publishable_shape=secret
st_assert_line stopped_at=3
st_assert_not_called '^curl'
st_assert_not_called '^aws ssm'
st_check "no parameter was created" test ! -f "$STORE/$(printf '%s' "$PN" | tr / _)"
st_general $SECRETS

# ---- 4: a JWT typed at step 3 -----------------------------------------------

st_scenario jwt-at-step-3
fresh_store
st_tty "$FX_JWT" y "$FX_SEC" approve
run jwt3
st_assert_status 1
st_assert_line s3_publishable_shape=jwt
st_assert_line stopped_at=3
st_assert_not_called '^curl'
st_assert_not_called '^aws ssm'
st_general $SECRETS

# ---- 5: a publishable key typed at step 8 -----------------------------------

st_scenario publishable-key-at-step-8
fresh_store
st_tty "$FX_PUB" y "$FX_PUB" approve
run pub8
st_assert_status 1
st_assert_line s8_privileged_shape=publishable
st_assert_line stopped_at=8
st_assert_not_called 'admin/users'
st_assert_no_line push=
st_general $SECRETS

# ---- 6: the probe answers 401 -----------------------------------------------

st_scenario probe-401-withheld
fresh_store
st_tty "$FX_PUB" y "$FX_SEC" approve
SC_ADMIN_STATUS=401 run probe401
st_assert_status 0
st_assert_line s8_admin_status=401
st_assert_line push=withheld
st_assert_no_line stopped_at=
st_assert_not_out 'Type approve or decline'
st_assert_out 'the finding to plan for before any deploy'
st_general $SECRETS

# ---- 7: the parameter already holds the typed key ---------------------------

st_scenario already-equal
fresh_store "$FX_PUB"
st_tty "$FX_PUB" "$FX_SEC" approve
run equal
st_assert_status 0
for l in s5_param_before=equal s6_already=yes s7_param_equals_typed=yes \
  s7_former_param_present=yes push=approve; do
  st_assert_line "$l"
done
st_assert_no_line s6_confirmed=
st_assert_not_called '^aws ssm put-parameter'
st_general $SECRETS

# ---- 8: the parameter holds another value -----------------------------------

st_scenario present-and-different
fresh_store "$FX_OTHER_PUB"
st_tty "$FX_PUB" y y "$FX_SEC" approve
run different
st_assert_status 1
st_assert_line s5_param_before=different
st_assert_line s6_refused=different
st_assert_line stopped_at=6
st_assert_not_called '^aws ssm put-parameter'
st_check "the other value is left as it was" \
  test "$(cat "$STORE/$(printf '%s' "$PN" | tr / _)")" = "$FX_OTHER_PUB"
st_general $SECRETS

# ---- 9: put-parameter fails -------------------------------------------------

st_scenario put-parameter-fails
fresh_store
st_tty "$FX_PUB" y n
SC_PUT_RC=254 run putfail
st_assert_status 1
st_assert_line s6_put_exit=254
st_check "the reply holds the scrubbed first error line" reply_matches \
  '^answer_s6_put_line=An error occurred \(AccessDeniedException\) when calling'
st_check "the reply names no session" reply_lacks 'fixture-person'
st_assert_line stopped_at=6
st_general $SECRETS

# ---- 10: an expired AWS session ---------------------------------------------

st_scenario aws-session-expired
fresh_store
st_tty n
SC_STS_RC=255 run sts
st_assert_status 1
st_assert_line s2_account_read_exit=255
st_check "the reply holds the session's error line" reply_matches \
  '^answer_s2_account_line=Error when retrieving token from sso'
st_assert_line stopped_at=2
st_assert_not_called '^aws ssm'
st_general $SECRETS

# ---- 11: a deploy commit that is not the evidence ref -----------------------

st_scenario deploy-commit-differs
fresh_store
st_tty n
SC_DEPLOY_REF=$OTHER_COMMIT run deploy
st_assert_status 1
st_assert_line s1_deploy_commit_ok=no
st_assert_line stopped_at=1
st_assert_not_called '^aws'
st_general $SECRETS

# ---- 12: a resume at step 7 after the write ---------------------------------

st_scenario resume-from-7
fresh_store "$FX_PUB"
st_tty "$FX_PUB" "$FX_SEC" approve
run resume --from 7
st_assert_status 0
for l in s0_resumed_from=7 s7_param_present=yes s7_param_equals_typed=yes \
  s7_former_param_present=yes s8_admin_status=200 push=approve; do
  st_assert_line "$l"
done
st_assert_no_line 's[456]_'
st_assert_not_called '^aws ssm put-parameter'
st_assert_not_called 'auth/v1/settings'
st_general $SECRETS

st_end
