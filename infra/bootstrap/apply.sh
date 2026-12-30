#!/usr/bin/env bash
#
# apply.sh -- Applies the bootstrap root on the operator's machine, behind every check a hand apply makes, and writes what it found to a results file.
#
# Steps, each checked before the next:
#   1. The tools, the AWS account of terraform.tfvars and a checkout with no uncommitted change under infra/.
#   2. Every deployment the state holds is in deployments.auto.tfvars.json, so a checkout whose map lacks one stops here.
#   3. The plan, checked by ../scripts/check-bootstrap-plan.sh: it deletes nothing and replaces nothing, and creates only in the account_logs module and under the deployment keys whose entries set hardening or llm_model. A plan that changes the budget stops unless --allow-budget-change is given.
#   4. The apply of that plan, then a second plan that must be empty.
#   5. The outputs, and, with account_logs set, the trail's logging state and the bucket's expiry rule read back from AWS.
#
# The budget alert address is read from the live budget, held in the process only and never printed.
#
# Environment: AWS_PROFILE (default openvaa-admin) names the profile the AWS CLI and Terraform sign in with. TF_VAR_alert_email, when set, replaces the address read from the live budget. A terraform in $HOME/terraform-arm64, when present, is used before the one on PATH.
#
# Usage:
#   infra/bootstrap/apply.sh [--plan-only] [--allow-budget-change]
#
#   --plan-only            Stop after the plan's checks; change nothing.
#   --allow-budget-change  Let the plan change the budget or its alert.
#   -h, --help             Print this header and exit 0.
#
# Runs on macOS's bash 3.2. The results file, tmp/bootstrap-apply/<time>.log, holds one `key=value` line per result, no secret and no address.
#
# Exit codes:
#   0:  applied and read back, or, with --plan-only, the plan passes
#   1:  a check stopped the run; the line `failed=<step>` names it, and the line after it says why
#   2:  usage error

set -uo pipefail

SCRIPT_NAME="apply.sh"
USAGE_LINE="[--plan-only] [--allow-budget-change] | -h | --help"
ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
# shellcheck source=../../scripts/lib/cli.sh
. "$ROOT/scripts/lib/cli.sh"
# shellcheck source=../../scripts/lib/steps.sh
. "$ROOT/scripts/lib/steps.sh"
# shellcheck source=../../scripts/lib/aws.sh
. "$ROOT/scripts/lib/aws.sh"

BOOTSTRAP="$ROOT/infra/bootstrap"
MAP="$BOOTSTRAP/deployments.auto.tfvars.json"
TFVARS="$BOOTSTRAP/terraform.tfvars"
export LC_ALL=C AWS_PAGER="" AWS_PROFILE="${AWS_PROFILE:-openvaa-admin}" CHECKPOINT_DISABLE=1 TF_IN_AUTOMATION=1
[ -x "$HOME/terraform-arm64/terraform" ] && export PATH="$HOME/terraform-arm64:$PATH"

PLAN_ONLY=0
ALLOW_BUDGET=0
while [ "$#" -gt 0 ]; do
  case "$1" in
    --plan-only) PLAN_ONLY=1 ;;
    --allow-budget-change) ALLOW_BUDGET=1 ;;
    -h | --help)
      print_header
      exit 0
      ;;
    *) usage_error "unknown argument: $1" ;;
  esac
  shift
done

# The tools' raw output. It may hold the alert address, is readable by its owner only, and is removed when the run succeeds.
RAW=$(
  umask 077
  mktemp -d "${TMPDIR:-/tmp}/openvaa-bootstrap.XXXXXX"
)
LOG="$ROOT/tmp/bootstrap-apply/$(date -u +%Y%m%dT%H%M%SZ).log"
mkdir -p "$(dirname "$LOG")"
result "raw_logs=$RAW (may hold the alert address: do not share; removed when the run succeeds)"

# $1 = a tool's raw output. Shows its error lines, cut to 300 characters and without mail addresses, before the step that read it fails.
show_errors() {
  [ -f "$1" ] || return 0
  grep -iE 'error|denied|refused|not found|no such|invalid' "$1" | head -12 \
    | sed -E 's/[^[:space:]"<(=]+@[^[:space:]">),]+/<address>/g' | cut -c1-300 | sed 's/^/  /' | tee -a "$LOG"
}

# Step 1.
for tool in terraform aws jq git; do
  command -v "$tool" > /dev/null || fail tools "$tool is not installed"
done
ACCOUNT=$(tfvar_value "$TFVARS" aws_account_id) || fail tfvars "terraform.tfvars does not name the account once, as a quoted string"
NAME_PREFIX=$(tfvar_value "$TFVARS" name_prefix) || fail tfvars "terraform.tfvars does not name the name prefix once, as a quoted string"
signed_in_account "$ACCOUNT"
[ -z "$(git -C "$ROOT" status --porcelain -- infra)" ] || fail clean_checkout "the checkout holds uncommitted changes under infra/"
result "commit=$(git -C "$ROOT" rev-parse --abbrev-ref HEAD) $(git -C "$ROOT" rev-parse --short HEAD)"

cd "$BOOTSTRAP" || fail bootstrap_root "the bootstrap root is missing"
if ! terraform init -input=false -no-color > "$RAW/init.log" 2>&1; then
  show_errors "$RAW/init.log"
  fail init "terraform init failed"
fi
result "init=ok"

# Step 2.
if ! terraform state list > "$RAW/state.log" 2>&1; then
  show_errors "$RAW/state.log"
  fail state "the state could not be read"
fi
STATE_KEYS=$(sed -n 's/^module\.registry\["\([^"]*\)"\].*/\1/p' "$RAW/state.log" | sort -u)
MAP_KEYS=$(jq -r '.deployments | keys[]' "$MAP") || fail deployment_map "the deployment map could not be read"
for key in $STATE_KEYS; do
  echo "$MAP_KEYS" | grep -qx "$key" || fail deployments_in_map "the account holds the deployment '$key', which this checkout's map lacks: run from the branch that holds every deployment"
done
result "deployments_in_state=$(echo "$STATE_KEYS" | tr '\n' ' ')"

# The alert address, from the live budget unless the caller gave it.
if [ -z "${TF_VAR_alert_email:-}" ]; then
  BUDGET="$NAME_PREFIX-monthly"
  if ! NOTIFICATION=$(aws budgets describe-notifications-for-budget --account-id "$ACCOUNT" --budget-name "$BUDGET" \
    --query 'Notifications[0].{NotificationType:NotificationType,ComparisonOperator:ComparisonOperator,Threshold:Threshold,ThresholdType:ThresholdType}' \
    --output json 2> "$RAW/budget.log"); then
    show_errors "$RAW/budget.log"
    fail alert_address "the budget's alert could not be read"
  fi
  if ! TF_VAR_alert_email=$(aws budgets describe-subscribers-for-notification --account-id "$ACCOUNT" --budget-name "$BUDGET" \
    --notification "$NOTIFICATION" --query 'Subscribers[?SubscriptionType==`EMAIL`]|[0].Address' --output text 2>> "$RAW/budget.log"); then
    show_errors "$RAW/budget.log"
    fail alert_address "the budget alert's address could not be read"
  fi
  case "$TF_VAR_alert_email" in
    *@*) ;;
    *) fail alert_address "the budget alert has no mail address: give it as TF_VAR_alert_email" ;;
  esac
  result "alert_address=read from the live budget"
else
  result "alert_address=given by the caller"
fi
export TF_VAR_alert_email

# Step 3.
if ! terraform plan -input=false -no-color -out="$RAW/tfplan" > "$RAW/plan.log" 2>&1; then
  show_errors "$RAW/plan.log"
  fail plan "terraform plan failed"
fi
if ! terraform show -json "$RAW/tfplan" > "$RAW/plan.json" 2> "$RAW/show.log"; then
  show_errors "$RAW/show.log"
  fail plan "the plan could not be read"
fi

GUARD_ARGS="--plan-json $RAW/plan.json --new-module account_logs"
for key in $(jq -r '.deployments | to_entries[] | select(.value.hardening == true or .value.llm_model != null) | .key' "$MAP"); do
  GUARD_ARGS="$GUARD_ARGS --new-key $key"
done
# shellcheck disable=SC2086
bash "$ROOT/infra/scripts/check-bootstrap-plan.sh" $GUARD_ARGS > "$RAW/guard.log" 2>&1
GUARD_EXIT=$?
tee -a "$LOG" < "$RAW/guard.log"
[ "$GUARD_EXIT" = 0 ] || fail plan_guard "the plan fails the guard"

jq -r '.resource_changes[]? | select(.mode == "managed") | select(.change.actions != ["no-op"]) | "  \(.change.actions | join("+")) \(.address)"' "$RAW/plan.json" > "$RAW/changes.txt" \
  || fail plan "the plan's changes could not be listed"
CHANGES=$(grep -c '' "$RAW/changes.txt")
result "plan_changes=$CHANGES"
tee -a "$LOG" < "$RAW/changes.txt"
BUDGET_CHANGES=$(grep -c ' module\.budget\.' "$RAW/changes.txt")
if [ "$BUDGET_CHANGES" != 0 ] && [ "$ALLOW_BUDGET" = 0 ]; then
  fail budget_unchanged "the plan changes the budget or its alert; rerun with --allow-budget-change if that is meant"
fi

if [ "$CHANGES" = 0 ]; then
  result "apply=nothing-to-apply"
elif [ "$PLAN_ONLY" = 1 ]; then
  result "apply=plan-only, nothing was changed"
  rm -rf "$RAW"
  note "the log is $LOG"
  exit 0
else
  # Step 4.
  if ! terraform apply -input=false -no-color "$RAW/tfplan" > "$RAW/apply.log" 2>&1; then
    show_errors "$RAW/apply.log"
    fail apply "terraform apply failed; run again to see what is left"
  fi
  result "apply=ok"
  terraform plan -input=false -no-color -detailed-exitcode > "$RAW/second.log" 2>&1
  expect second_plan_exit "$?" 0
fi

# Step 5.
if ! terraform output -json > "$RAW/outputs.json" 2> "$RAW/output.log"; then
  show_errors "$RAW/output.log"
  fail outputs "the outputs could not be read"
fi
jq -r '.deployments.value | to_entries[] | "deployment \(.key): deploy_role=\(.value.deploy_role_name) task_role=\(.value.frontend_task_role_arn // "none")"' "$RAW/outputs.json" | tee -a "$LOG"
LOG_BUCKET=$(jq -r '.account_logs.value.bucket_name // empty' "$RAW/outputs.json")
if [ -n "$LOG_BUCKET" ]; then
  result "log_bucket=$LOG_BUCKET"
  result "log_copy_role=$(jq -r '.account_logs.value.log_copy_role_arn // "none"' "$RAW/outputs.json")"
  TRAIL=$(jq -r '.account_logs.value.trail_arn' "$RAW/outputs.json")
  expect trail_is_logging "$(aws cloudtrail get-trail-status --name "$TRAIL" --query IsLogging --output text 2> "$RAW/trail.log")" True
  if ! DAYS=$(aws s3api get-bucket-lifecycle-configuration --bucket "$LOG_BUCKET" --query 'Rules[0].Expiration.Days' --output text 2> "$RAW/lifecycle.log"); then
    show_errors "$RAW/lifecycle.log"
    fail log_bucket_expiry "the log bucket's expiry rule could not be read"
  fi
  result "log_bucket_expiry_days=$DAYS"
  expect log_bucket_public_access_blocked "$(aws s3api get-public-access-block --bucket "$LOG_BUCKET" --query 'PublicAccessBlockConfiguration.[BlockPublicAcls,IgnorePublicAcls,BlockPublicPolicy,RestrictPublicBuckets]' --output text 2> "$RAW/public.log" | tr '\t' ' ')" "True True True True"
else
  result "log_bucket=none (account_logs is not set)"
fi

rm -rf "$RAW"
result "bootstrap=applied-and-read-back"
note "the log is $LOG"
