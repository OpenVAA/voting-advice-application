#!/usr/bin/env bash
#
# rotate-secret.sh -- Rotate one secret of a deployment, step by step, checking each step's result before the next.
#
# Each procedure is the one the operations guide describes under "Secret rotation". The script runs its steps in order, compares what each step answers with what is expected, stops at the first step that differs, and writes one `key=value` line per result to standard output and to a log file. No secret is printed, logged or passed on a command line: a value is typed at a hidden prompt, made with `openssl rand`, or read from a store, and is kept in files of a directory only the caller can read, which is removed when the script ends.
#
# Procedures:
#   status             Reads when each parameter of the frontend was last changed, and names the ones older than --max-age-days. Changes nothing.
#   parameter          Overwrites one hand-made parameter of the frontend (--name) with a value typed at the prompt, starts new tasks and reads the health check.
#   origin-header      Replaces the header secret CloudFront sends to the load balancer, in one apply of the AWS root, and measures the window of 403 answers through --health-url.
#   identity-callback  Makes a new IDENTITY_CALLBACK_SERVER_SECRET, sets it on the frontend's parameter and on the function, starts new tasks, and checks that the function takes the new value and refuses the old.
#   database-password  Makes a new database password, sets it through the Management API, checks that it connects and that the old one is refused, sets the deploy job's secret and writes the password to --out for the caller's own store.
#   smtp-key           Replaces the SES SMTP key in the zone-and-mail root and applies the Supabase root with the new credential at once.
#   access-token       Takes a new Supabase access token at the prompt, checks that it reads the project, sets the deploy job's secret, waits for the old token to be revoked and checks that it is refused.
#
# Not here, because a step of theirs cannot be undone or is made at a third party: the publishable and the secret key (the old key's deletion), and the bank sign-in's keys (registered with the identity provider). The operations guide gives their steps.
#
# A plan is applied only when it changes exactly what the procedure names. A plan that changes anything else is printed by resource address and action, and the script stops before the apply.
#
# Usage (from the repository's root, in a shell signed in to the AWS account, with the Supabase root's TF_VAR_ variables set as for any plan of it):
#
#   ```sh
#   infra/scripts/rotate-secret.sh <procedure> [options]
#   ```
#
#   --parameter-path <path>  The frontend's parameter path, such as /openvaa/staging/frontend. status, parameter, identity-callback.
#   --name <name>            parameter: PUBLIC_SUPABASE_PUBLISHABLE_KEY or ANALYTICS_POSTHOG_KEY.
#   --cluster <name>         The ECS cluster. parameter, origin-header, identity-callback.
#   --service <name>         The ECS service. parameter, origin-header, identity-callback.
#   --health-url <url>       The deployment's /api/health through its public name. parameter, origin-header, identity-callback.
#   --aws-root <dir>         The deployment's AWS root. origin-header.
#   --module <address>       The address of the frontend-service module in the AWS root. Default module.frontend. origin-header.
#   --supabase-root <dir>    The deployment's Supabase root. identity-callback, database-password, smtp-key.
#   --mail-root <dir>        The deployment's zone-and-mail root. smtp-key.
#   --mail-module <address>  The address of the mail module in that root. Default module.mail_ses. smtp-key.
#   --project-ref <ref>      The Supabase project's ref. identity-callback, database-password, access-token.
#   --pooler-host <host>     The session pooler's host. database-password.
#   --github-env <name>      The GitHub environment that holds the deploy job's secrets. database-password, access-token.
#   --out <file>             database-password: where the new password is written, a new file outside the repository, readable by the caller alone.
#   --max-age-days <days>    status: the age from which a parameter is named overdue. Default 365.
#   --log <file>             The log of results. Default: rotate-secret-<procedure>-<UTC time>.log in $TMPDIR.
#   -h, --help               Print this header and exit 0.
#
# Environment: AWS_REGION (default eu-north-1). SUPABASE_ACCESS_TOKEN, the token in use, is read by database-password and access-token. SUPABASE_API_URL (default https://api.supabase.com) and SUPABASE_FUNCTIONS_URL (default https://<ref>.supabase.co/functions/v1) name the services. ROTATE_SETTLE_SECONDS (default 60) is how long origin-header keeps measuring after its apply, and ROTATE_RETRY_SECONDS (default 5) the pause between database-password's connection tries.
#
# Exit codes:
#   0:  every step answered as expected
#   1:  a step failed or answered something else; the line `failed=<step>` names it, and nothing after it was run
#   2:  usage error
#   130:  interrupted (SIGINT/SIGTERM/SIGHUP)
#
# `set -x` must not be added: it would print the values this script keeps out of sight.

set -euo pipefail

export AWS_PAGER=""
export LC_ALL=C

REGION="${AWS_REGION:-eu-north-1}"
export AWS_REGION="$REGION"

SCRIPT_PATH="${BASH_SOURCE[0]}"
SCRIPT_NAME="rotate-secret.sh"
USAGE_LINE="<procedure> [options] | -h | --help"
SCRIPT_DIR="$(cd "$(dirname "$SCRIPT_PATH")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
# shellcheck source=../../scripts/lib/cli.sh
. "$SCRIPT_DIR/../../scripts/lib/cli.sh"

PROCEDURE=""
PARAMETER_PATH=""
NAME=""
CLUSTER=""
SERVICE=""
HEALTH_URL=""
AWS_ROOT=""
MODULE="module.frontend"
SUPABASE_ROOT=""
MAIL_ROOT=""
MAIL_MODULE="module.mail_ses"
PROJECT_REF=""
POOLER_HOST=""
GITHUB_ENV=""
OUT=""
MAX_AGE_DAYS=365
LOG=""
WORK=""
POLL_PID=""

on_exit() {
  [ -z "$POLL_PID" ] || kill "$POLL_PID" 2> /dev/null || true
  [ -z "$WORK" ] || rm -rf "$WORK"
}
trap on_exit EXIT
trap 'exit 130' INT TERM HUP

# $1 = a `key=value` result. Printed and appended to the log.
result() {
  echo "$1"
  echo "$1" >> "$LOG"
}

# $1 = the failed step, $2 = a note. Records `failed=<step>` and exits 1.
fail() {
  result "failed=$1"
  note "$2"
  note "the log is $LOG"
  exit 1
}

# $1 = step, $2 = what was read, $3 = what is expected.
expect() {
  [ "$2" = "$3" ] || fail "$1" "expected $3, read $2"
  result "$1=$2"
}

# $1 = the option's name, $2 = its value. A usage error when the procedure's option is missing.
need() {
  [ -n "$2" ] || usage_error "$PROCEDURE needs $1"
}

# $1 = a command the procedure calls.
need_command() {
  command -v "$1" > /dev/null 2>&1 || fatal "$1 is not on the PATH" 2
}

# $1 = label, $2 = the file the value is written to. Reads one line without echo.
prompt_secret() {
  local value=""
  printf '%s: ' "$1" >&2
  IFS= read -rs value || true
  echo >&2
  [ -n "$value" ] || fail prompt "no value was given for: $1"
  printf '%s' "$value" > "$2"
  value=""
}

# $1 = the file a new random value of 64 hexadecimal characters is written to.
make_hex_secret() {
  openssl rand -hex 32 | tr -d '\n' > "$1"
  [ "$(wc -c < "$1" | tr -d ' ')" = "64" ] || fail make-secret "openssl made no value"
}

# $1 = parameter name under PARAMETER_PATH, $2 = the file that holds the value.
put_parameter() {
  aws ssm put-parameter --region "$REGION" --name "$PARAMETER_PATH/$1" --type SecureString \
    --value file:///dev/stdin --overwrite < "$2" > /dev/null 2> "$WORK/put.err" ||
    fail put-parameter "the parameter $1 could not be written: $(tail -n 1 "$WORK/put.err")"
  result "put_parameter=$1"
}

# Starts new tasks from the service's task definition and waits until the service is steady.
rollout() {
  aws ecs update-service --region "$REGION" --cluster "$CLUSTER" --service "$SERVICE" --force-new-deployment \
    --query 'service.serviceName' --output text > /dev/null 2> "$WORK/rollout.err" ||
    fail rollout "the new deployment could not be started: $(tail -n 1 "$WORK/rollout.err")"
  aws ecs wait services-stable --region "$REGION" --cluster "$CLUSTER" --services "$SERVICE" 2> "$WORK/wait.err" ||
    fail rollout "the service did not become steady: $(tail -n 1 "$WORK/wait.err")"
  result "rollout=stable"
}

# Prints the status of one request of the health check, 000 when no answer came.
health_status() {
  curl -sS -o /dev/null -m 10 -w '%{http_code}' "$HEALTH_URL" 2> /dev/null || printf '000'
}

check_health() {
  expect health "$(health_status)" 200
}

# $1 = root, $2.. = further plan arguments. Saves the plan in the work directory, whose files only the caller can read.
plan_root() {
  local root="$1"
  shift
  rm -f "$WORK/tfplan"
  terraform -chdir="$root" plan -input=false -lock-timeout=60s "$@" -out="$WORK/tfplan" > "$WORK/plan.out" 2>&1 ||
    fail plan "terraform plan failed in $root: $(grep -m 1 -E '^(│ )?Error' "$WORK/plan.out" || echo 'see its own output by running the plan by hand')"
  terraform -chdir="$root" show -json "$WORK/tfplan" > "$WORK/plan.json" 2> /dev/null ||
    fail plan "the saved plan of $root could not be read"
  jq -r '.resource_changes[]? | select(.change.actions != ["no-op"] and .change.actions != ["read"]) | "\(.address) \(.change.actions | join("+"))"' \
    "$WORK/plan.json" | sort > "$WORK/changes.txt"
}

# $1 = step. Fails unless the saved plan changes nothing.
expect_no_changes() {
  if [ -s "$WORK/changes.txt" ]; then
    sed 's/^/  /' "$WORK/changes.txt" >&2
    fail "$1" "the plan changes something, listed above"
  fi
  result "$1=no-changes"
}

# $1 = step, $2 = a file of extended regular expressions, one per line, a leading `?` marking a change that may be absent. Fails unless every change of the saved plan matches one expression and every required expression is matched.
expect_changes() {
  local step="$1" rules="$2" line rule optional matched ok=1
  while IFS= read -r line; do
    matched=0
    while IFS= read -r rule; do
      rule="${rule#\?}"
      if printf '%s\n' "$line" | grep -Eq -- "$rule"; then matched=1; fi
    done < "$rules"
    if [ "$matched" -eq 0 ]; then
      note "the plan changes what the procedure does not name: $line"
      ok=0
    fi
  done < "$WORK/changes.txt"
  while IFS= read -r rule; do
    optional=0
    case "$rule" in
      \?*) optional=1 rule="${rule#\?}" ;;
    esac
    if [ "$optional" -eq 0 ] && ! grep -Eq -- "$rule" "$WORK/changes.txt"; then
      note "the plan lacks a change the procedure names: $rule"
      ok=0
    fi
  done < "$rules"
  [ "$ok" -eq 1 ] || fail "$step" "the plan was not applied"
  result "$step=$(wc -l < "$WORK/changes.txt" | tr -d ' ')-changes-as-named"
}

# $1 = root. Applies the saved plan and removes it.
apply_plan() {
  terraform -chdir="$1" apply -input=false -lock-timeout=60s "$WORK/tfplan" > "$WORK/apply.out" 2>&1 ||
    fail apply "terraform apply failed in $1; read the root's state before anything else"
  rm -f "$WORK/tfplan" "$WORK/plan.json"
  result "apply=done"
}

# Prints the digest the service runs, which a plan of the AWS root needs.
running_digest() {
  "$SCRIPT_DIR/running-image-digest.sh" --cluster "$CLUSTER" --service "$SERVICE" > "$WORK/digest.out" 2> /dev/null ||
    fail running-digest "the running image's digest could not be read"
  sed -n 's/^running_image_digest=//p' "$WORK/digest.out"
}

# $1 = the file that holds a Supabase access token, $2 = method, $3 = path, $4 = optional body file. Prints the status.
management_api() {
  local body_args=""
  [ -z "${4:-}" ] || body_args="yes"
  if [ -n "$body_args" ]; then
    printf 'header = "Authorization: Bearer %s"\n' "$(cat "$1")" |
      curl -sS -K - -o "$WORK/api.out" -m 30 -w '%{http_code}' -X "$2" -H 'Content-Type: application/json' \
        --data-binary @"$4" "${SUPABASE_API_URL:-https://api.supabase.com}$3" 2> /dev/null || printf '000'
  else
    printf 'header = "Authorization: Bearer %s"\n' "$(cat "$1")" |
      curl -sS -K - -o "$WORK/api.out" -m 30 -w '%{http_code}' -X "$2" \
        "${SUPABASE_API_URL:-https://api.supabase.com}$3" 2> /dev/null || printf '000'
  fi
}

# $1 = name, $2 = the file that holds the value. Sets a secret of the GitHub environment.
set_github_secret() {
  gh secret set "$1" --env "$GITHUB_ENV" < "$2" > /dev/null 2> "$WORK/gh.err" ||
    fail github-secret "the secret $1 could not be set: $(tail -n 1 "$WORK/gh.err")"
  result "github_secret=$1"
}

########################################################################
# Procedures
########################################################################

run_status() {
  need --parameter-path "$PARAMETER_PATH"
  need_command aws
  local now overdue=0 name changed age
  now="$(date -u +%s)"
  aws ssm describe-parameters --region "$REGION" \
    --parameter-filters "Key=Path,Option=Recursive,Values=$PARAMETER_PATH" \
    --query 'Parameters[].[Name,LastModifiedDate]' --output text > "$WORK/parameters.txt" 2> "$WORK/status.err" ||
    fail describe-parameters "the parameters could not be listed: $(tail -n 1 "$WORK/status.err")"
  [ -s "$WORK/parameters.txt" ] || fail describe-parameters "no parameter is under $PARAMETER_PATH"
  while read -r name changed; do
    [ -n "$name" ] || continue
    # The CLI prints the time as seconds since 1970 or as an ISO 8601 time, by its version and settings.
    age="$(awk -v now="$now" -v t="$changed" 'BEGIN {
      if (t ~ /^[0-9.]+$/) { print int((now - t) / 86400); exit }
      y = substr(t, 1, 4) + 0; m = substr(t, 6, 2) + 0; d = substr(t, 9, 2) + 0
      if (m <= 2) { y--; m += 12 }
      days = 365 * y + int(y / 4) - int(y / 100) + int(y / 400) + int((153 * (m - 3) + 2) / 5) + d - 719469
      print int(now / 86400) - days
    }')"
    if [ "$age" -ge "$MAX_AGE_DAYS" ]; then
      overdue=$((overdue + 1))
      result "overdue=${name##*/} age_days=$age"
    else
      result "current=${name##*/} age_days=$age"
    fi
  done < "$WORK/parameters.txt"
  result "overdue_count=$overdue"
}

run_parameter() {
  need --parameter-path "$PARAMETER_PATH"
  need --name "$NAME"
  need --cluster "$CLUSTER"
  need --service "$SERVICE"
  need --health-url "$HEALTH_URL"
  case "$NAME" in
    PUBLIC_SUPABASE_PUBLISHABLE_KEY | ANALYTICS_POSTHOG_KEY) ;;
    *) usage_error "parameter rotates PUBLIC_SUPABASE_PUBLISHABLE_KEY or ANALYTICS_POSTHOG_KEY, not $NAME" ;;
  esac
  need_command aws
  need_command curl
  check_health
  prompt_secret "the new value of $NAME" "$WORK/value"
  put_parameter "$NAME" "$WORK/value"
  rollout
  check_health
}

run_origin_header() {
  need --aws-root "$AWS_ROOT"
  need --cluster "$CLUSTER"
  need --service "$SERVICE"
  need --health-url "$HEALTH_URL"
  need_command aws
  need_command terraform
  need_command jq
  need_command curl
  local digest window errors
  check_health
  digest="$(running_digest)"
  result "running_image_digest=$digest"
  plan_root "$AWS_ROOT" -var "image_digest=$digest" "-replace=$MODULE.random_password.origin_verify"
  cat > "$WORK/rules" << 'RULES'
\.random_password\.origin_verify (delete\+create|create\+delete)$
\.aws_lb_listener_rule\.from_cloudfront (update|delete\+create|create\+delete)$
\.aws_cloudfront_distribution\.[a-z_]+ update$
RULES
  expect_changes plan "$WORK/rules"
  # One request a second, from before the apply until a minute after it, so that the window of 403 answers is measured.
  (while :; do
    printf '%s %s\n' "$(date -u +%s)" "$(health_status)" >> "$WORK/poll.txt"
    sleep 1
  done) &
  POLL_PID=$!
  apply_plan "$AWS_ROOT"
  sleep "${ROTATE_SETTLE_SECONDS:-60}"
  kill "$POLL_PID" 2> /dev/null || true
  POLL_PID=""
  window="$(awk '$2 == 403 { if (!first) first = $1; last = $1 } END { print first ? last - first + 1 : 0 }' "$WORK/poll.txt")"
  errors="$(awk '$2 >= 500 || $2 == "000" { n++ } END { print n + 0 }' "$WORK/poll.txt")"
  result "window_403_seconds=$window"
  result "answers_5xx_or_none=$errors"
  check_health
  plan_root "$AWS_ROOT" -var "image_digest=$digest"
  expect_no_changes second-plan
}

# $1 = the file that holds a secret. Prints `<status> <result>` of one call of identity-callback with it.
call_identity_callback() {
  local status
  status="$(printf 'header = "x-identity-callback-secret: %s"\n' "$(cat "$1")" |
    curl -sS -K - -o "$WORK/answer.json" -m 30 -w '%{http_code}' -X POST -H 'Content-Type: application/json' \
      --data-binary '{}' "${SUPABASE_FUNCTIONS_URL:-https://$PROJECT_REF.supabase.co/functions/v1}/identity-callback" 2> /dev/null || printf '000')"
  printf '%s %s' "$status" "$(jq -r '.result // "none"' "$WORK/answer.json" 2> /dev/null || printf 'none')"
}

run_identity_callback() {
  local name=IDENTITY_CALLBACK_SERVER_SECRET
  need --parameter-path "$PARAMETER_PATH"
  need --cluster "$CLUSTER"
  need --service "$SERVICE"
  need --health-url "$HEALTH_URL"
  need --supabase-root "$SUPABASE_ROOT"
  need --project-ref "$PROJECT_REF"
  need_command aws
  need_command terraform
  need_command jq
  need_command curl
  need_command openssl
  check_health
  aws ssm get-parameter --region "$REGION" --name "$PARAMETER_PATH/$name" --with-decryption \
    --query Parameter.Value --output text > "$WORK/old" 2> "$WORK/get.err" ||
    fail read-old "the parameter in use could not be read: $(tail -n 1 "$WORK/get.err")"
  expect old-value-in-use "$(call_identity_callback "$WORK/old")" "400 bad_request"
  make_hex_secret "$WORK/new"
  # The plan is made before anything is written, so that a plan that names something else stops the rotation with both sides unchanged.
  TF_VAR_identity_callback_server_secret="$(cat "$WORK/new")" plan_root "$SUPABASE_ROOT"
  printf '%s\n' '\.supabase_edge_function_secrets\.this update$' > "$WORK/rules"
  expect_changes plan "$WORK/rules"
  put_parameter "$name" "$WORK/new"
  apply_plan "$SUPABASE_ROOT"
  rollout
  expect new-value "$(call_identity_callback "$WORK/new")" "400 bad_request"
  expect old-value "$(call_identity_callback "$WORK/old")" "401 refused"
  TF_VAR_identity_callback_server_secret="$(cat "$WORK/new")" plan_root "$SUPABASE_ROOT"
  expect_no_changes second-plan
  check_health
  result "next=read TF_VAR_identity_callback_server_secret from the parameter $name from now on"
}

# $1 = the file that holds a password. Prints psql's answer to `select 1` over the session pooler, or `refused`.
connect_with() {
  PGPASSWORD="$(cat "$1")" PGHOST="$POOLER_HOST" PGPORT=5432 PGUSER="postgres.$PROJECT_REF" PGDATABASE=postgres \
    PGCONNECT_TIMEOUT=10 PGSSLMODE=verify-full PGSSLROOTCERT="$REPO_ROOT/infra/certs/supabase-root-2021-ca.crt" \
    psql -X -w -At -c 'select 1' 2> /dev/null || printf 'refused'
}

run_database_password() {
  need --project-ref "$PROJECT_REF"
  need --pooler-host "$POOLER_HOST"
  need --github-env "$GITHUB_ENV"
  need --supabase-root "$SUPABASE_ROOT"
  need --out "$OUT"
  need_command terraform
  need_command jq
  need_command curl
  need_command openssl
  need_command psql
  need_command gh
  [ -n "${SUPABASE_ACCESS_TOKEN:-}" ] || fatal "SUPABASE_ACCESS_TOKEN is not set" 2
  OUT="$(cd "$(dirname "$OUT")" 2> /dev/null && pwd)/$(basename "$OUT")" || fatal "the directory of --out does not exist" 2
  case "$OUT" in
    "$REPO_ROOT"/*) fatal "--out is inside the repository" 2 ;;
  esac
  [ ! -e "$OUT" ] || fatal "--out exists already: $OUT" 2
  local try new old status
  printf '%s' "$SUPABASE_ACCESS_TOKEN" > "$WORK/token"
  prompt_secret "the database password in use, to check that it stops working" "$WORK/old"
  expect old-password-in-use "$(connect_with "$WORK/old")" 1
  openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | cut -c 1-40 | tr -d '\n' > "$WORK/new"
  [ "$(wc -c < "$WORK/new" | tr -d ' ')" = "40" ] || fail make-secret "openssl made no password"
  # Written for the caller's store before the change, so that a password in force is never held by this script alone.
  (umask 077 && cp "$WORK/new" "$OUT")
  result "written=$OUT"
  jq -n --rawfile p "$WORK/new" '{password: $p}' > "$WORK/body.json"
  status="$(management_api "$WORK/token" PATCH "/v1/projects/$PROJECT_REF/database/password" "$WORK/body.json")"
  rm -f "$WORK/body.json"
  expect patch "$status" 200
  new=""
  old=""
  for try in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24; do
    new="$(connect_with "$WORK/new")"
    old="$(connect_with "$WORK/old")"
    [ "$new" = "1" ] && [ "$old" = "refused" ] && break
    sleep "${ROTATE_RETRY_SECONDS:-5}"
  done
  result "connect_tries=$try"
  [ "$new" = "1" ] || fail new-password "the new password does not connect; set the old one back by the same call, from your store"
  result "new_password=connects"
  expect old-password "$old" refused
  set_github_secret SUPABASE_DB_PASSWORD "$WORK/new"
  TF_VAR_database_password="$(cat "$WORK/new")" plan_root "$SUPABASE_ROOT"
  expect_no_changes plan
  result "next=move the password from $OUT to your store and remove the file; make no deploy before that"
}

run_smtp_key() {
  need --mail-root "$MAIL_ROOT"
  need --supabase-root "$SUPABASE_ROOT"
  need_command terraform
  need_command jq
  local user
  # The Supabase root is planned first with the credential in use: a root that is not clean would hide what the new key changes.
  plan_root "$SUPABASE_ROOT"
  expect_no_changes supabase-plan-before
  plan_root "$MAIL_ROOT" "-replace=$MAIL_MODULE.aws_iam_access_key.smtp"
  printf '%s\n' '\.aws_iam_access_key\.smtp (delete\+create|create\+delete)$' > "$WORK/rules"
  expect_changes mail-plan "$WORK/rules"
  apply_plan "$MAIL_ROOT"
  result "mail=fails-until-the-next-apply"
  user="$(terraform -chdir="$MAIL_ROOT" output -raw smtp_username 2> /dev/null)" ||
    fail read-outputs "the new key's id could not be read; apply the Supabase root by hand at once"
  terraform -chdir="$MAIL_ROOT" output -raw smtp_password > "$WORK/smtp-password" 2> /dev/null ||
    fail read-outputs "the new SMTP password could not be read; apply the Supabase root by hand at once"
  TF_VAR_smtp_user="$user" TF_VAR_smtp_password="$(cat "$WORK/smtp-password")" plan_root "$SUPABASE_ROOT"
  cat > "$WORK/rules" << 'RULES'
\.supabase_edge_function_secrets\.this update$
?\.supabase_settings\.[a-z_]+ update$
RULES
  expect_changes supabase-plan "$WORK/rules"
  apply_plan "$SUPABASE_ROOT"
  TF_VAR_smtp_user="$user" TF_VAR_smtp_password="$(cat "$WORK/smtp-password")" plan_root "$SUPABASE_ROOT"
  expect_no_changes second-plan
  result "next=send one mail the stack sends, such as a password recovery to your own address, and follow it"
}

run_access_token() {
  need --project-ref "$PROJECT_REF"
  need --github-env "$GITHUB_ENV"
  need_command curl
  need_command gh
  [ -n "${SUPABASE_ACCESS_TOKEN:-}" ] || fatal "SUPABASE_ACCESS_TOKEN, the token in use, is not set" 2
  printf '%s' "$SUPABASE_ACCESS_TOKEN" > "$WORK/old"
  expect old-token-in-use "$(management_api "$WORK/old" GET "/v1/projects/$PROJECT_REF")" 200
  prompt_secret "the new access token, created on the account's tokens page" "$WORK/new"
  cmp -s "$WORK/old" "$WORK/new" && fail new-token "the new token is the one in use"
  expect new-token "$(management_api "$WORK/new" GET "/v1/projects/$PROJECT_REF")" 200
  set_github_secret SUPABASE_ACCESS_TOKEN "$WORK/new"
  note "Revoke the old token on the account's tokens page now, then press Enter."
  IFS= read -r _ || true
  expect old-token "$(management_api "$WORK/old" GET "/v1/projects/$PROJECT_REF")" 401
  result "next=put the new token in your store; this shell still holds the old one"
}

########################################################################
# Arguments
########################################################################

[ $# -gt 0 ] || usage_error "no procedure was named"
case "$1" in
  -h | --help)
    print_header
    exit 0
    ;;
  status | parameter | origin-header | identity-callback | database-password | smtp-key | access-token)
    PROCEDURE="$1"
    shift
    ;;
  *) usage_error "unknown procedure: $1" ;;
esac

while [ $# -gt 0 ]; do
  case "$1" in
    -h | --help)
      print_header
      exit 0
      ;;
    --parameter-path | --name | --cluster | --service | --health-url | --aws-root | --module | --supabase-root | --mail-root | --mail-module | --project-ref | --pooler-host | --github-env | --out | --max-age-days | --log)
      require_value "$1" $#
      case "$1" in
        --parameter-path) PARAMETER_PATH="${2%/}" ;;
        --name) NAME="$2" ;;
        --cluster) CLUSTER="$2" ;;
        --service) SERVICE="$2" ;;
        --health-url) HEALTH_URL="$2" ;;
        --aws-root) AWS_ROOT="$(resolve_path "$2")" ;;
        --module) MODULE="$2" ;;
        --supabase-root) SUPABASE_ROOT="$(resolve_path "$2")" ;;
        --mail-root) MAIL_ROOT="$(resolve_path "$2")" ;;
        --mail-module) MAIL_MODULE="$2" ;;
        --project-ref) PROJECT_REF="$2" ;;
        --pooler-host) POOLER_HOST="$2" ;;
        --github-env) GITHUB_ENV="$2" ;;
        --out) OUT="$2" ;;
        --max-age-days) MAX_AGE_DAYS="$2" ;;
        --log) LOG="$2" ;;
      esac
      shift 2
      ;;
    *) usage_error "unknown option: $1" ;;
  esac
done

case "$MAX_AGE_DAYS" in
  '' | *[!0-9]*) usage_error "--max-age-days takes a whole number" ;;
esac
case "$PROJECT_REF" in
  *[!a-z0-9]*) usage_error "--project-ref takes a project's ref, lower-case letters and digits" ;;
esac
case "$HEALTH_URL" in
  '' | https://*) ;;
  *) usage_error "--health-url takes an https address" ;;
esac

WORK="$(umask 077 && mktemp -d)"
[ -n "$LOG" ] || LOG="${TMPDIR:-/tmp}/rotate-secret-$PROCEDURE-$(date -u +%Y%m%dT%H%M%SZ).log"
: > "$LOG" || fatal "the log $LOG cannot be written" 2

result "procedure=$PROCEDURE"
result "started=$(date -u +%Y-%m-%dT%H:%M:%SZ)"

case "$PROCEDURE" in
  status) run_status ;;
  parameter) run_parameter ;;
  origin-header) run_origin_header ;;
  identity-callback) run_identity_callback ;;
  database-password) run_database_password ;;
  smtp-key) run_smtp_key ;;
  access-token) run_access_token ;;
esac

result "ended=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
result "rotation=${PROCEDURE}-complete"
note "the log is $LOG"
