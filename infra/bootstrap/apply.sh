#!/usr/bin/env bash
#
# apply.sh -- Applies the bootstrap root on the operator's machine, behind every check a hand apply makes, and writes what it found to a results file.
#
# Steps, each checked before the next:
#   1. The tools, the AWS account of terraform.tfvars and a checkout with no uncommitted change under infra/.
#   2. Every deployment the state holds is in deployments.auto.tfvars.json, so a checkout whose map lacks one stops here.
#   3. The plan, checked by ../scripts/check-bootstrap-plan.sh: it deletes nothing and replaces nothing, and creates only in the audit_logging module and under the deployment keys whose entries set hardening or llm_model. A plan that changes the budget stops unless --allow-budget-change is given.
#   4. The apply of that plan, then a second plan that must be empty.
#   5. The outputs, and, with audit_logging set, the trail's logging state and the bucket's expiry rule read back from AWS.
#
# The budget alert address is read from the live budget, held in the process only and never printed. TF_VAR_alert_email, when set, is used instead.
#
# Usage:
#   infra/bootstrap/apply.sh [--plan-only] [--allow-budget-change]
#
#   --plan-only            Stop after the plan's checks; change nothing.
#   --allow-budget-change  Let the plan change the budget or its alert.
#   -h, --help             Print this header and exit 0.
#
# Runs on macOS's bash 3.2. The results file, tmp/bootstrap-apply/<time>.log, holds no secret and no address.
#
# Exit codes:
#   0:  applied and read back, or, with --plan-only, the plan passes
#   1:  a check stopped the run; the last line says which
#   2:  usage error

set -uo pipefail

ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
BOOTSTRAP="$ROOT/infra/bootstrap"
MAP="$BOOTSTRAP/deployments.auto.tfvars.json"
export LC_ALL=C AWS_PAGER="" AWS_PROFILE="${AWS_PROFILE:-openvaa-admin}" CHECKPOINT_DISABLE=1 TF_IN_AUTOMATION=1
[ -x "$HOME/terraform-arm64/terraform" ] && export PATH="$HOME/terraform-arm64:$PATH"

PLAN_ONLY=0
ALLOW_BUDGET=0
while [ "$#" -gt 0 ]; do
  case "$1" in
    --plan-only) PLAN_ONLY=1 ;;
    --allow-budget-change) ALLOW_BUDGET=1 ;;
    -h | --help)
      awk 'NR == 1 { next } /^#/ { sub(/^# ?/, ""); print; next } { exit }' "${BASH_SOURCE[0]}"
      exit 0
      ;;
    *)
      echo "apply.sh: unknown argument: $1" >&2
      exit 2
      ;;
  esac
  shift
done

# The tools' raw output. It may hold the alert address, is readable by its owner only, and is removed when the run succeeds.
RAW=$(
  umask 077
  mktemp -d "${TMPDIR:-/tmp}/openvaa-bootstrap.XXXXXX"
)
RESULTS="$ROOT/tmp/bootstrap-apply/$(date -u +%Y%m%dT%H%M%SZ).log"
mkdir -p "$(dirname "$RESULTS")"

say() { echo "$1" | tee -a "$RESULTS"; }

# Stops the run. A second argument names a raw output whose error lines are shown, cut to 300 characters and without mail addresses.
fail() {
  if [ -n "${2:-}" ] && [ -f "$2" ]; then
    grep -iE 'error|denied|refused|not found|no such|invalid' "$2" | head -12 \
      | sed -E 's/[^[:space:]"<(=]+@[^[:space:]">),]+/<address>/g' | cut -c1-300 | sed 's/^/  /' | tee -a "$RESULTS"
  fi
  say "STOPPED: $1"
  say "raw_logs=$RAW (may hold the alert address: do not share)"
  say "results=$RESULTS"
  exit 1
}

expect() {
  [ "$2" = "$3" ] || fail "$1 is '$2', expected '$3'"
  say "$1=$2 ok"
}

tfvar() { sed -n "s/^ *$1 *= *\"\([^\"]*\)\".*/\1/p" "$BOOTSTRAP/terraform.tfvars"; }

# Step 1.
for tool in terraform aws jq git; do
  command -v "$tool" > /dev/null || fail "$tool is not installed"
done
ACCOUNT=$(tfvar aws_account_id)
NAME_PREFIX=$(tfvar name_prefix)
[ -n "$ACCOUNT" ] && [ -n "$NAME_PREFIX" ] || fail "terraform.tfvars names no account or no name prefix"
if ! aws sts get-caller-identity > "$RAW/account.log" 2>&1; then
  aws sso login < /dev/tty > /dev/tty 2>&1 || fail "the AWS sign-in failed"
fi
expect aws_account "$(aws sts get-caller-identity --query Account --output text 2> "$RAW/account.log")" "$ACCOUNT"
[ -z "$(git -C "$ROOT" status --porcelain -- infra)" ] || fail "the checkout holds uncommitted changes under infra/"
say "commit=$(git -C "$ROOT" rev-parse --abbrev-ref HEAD) $(git -C "$ROOT" rev-parse --short HEAD)"

cd "$BOOTSTRAP" || fail "the bootstrap root is missing"
terraform init -input=false -no-color > "$RAW/init.log" 2>&1 || fail "terraform init failed" "$RAW/init.log"
say "init=ok"

# Step 2.
terraform state list > "$RAW/state.log" 2>&1 || fail "the state could not be read" "$RAW/state.log"
STATE_KEYS=$(sed -n 's/^module\.registry\["\([^"]*\)"\].*/\1/p' "$RAW/state.log" | sort -u)
MAP_KEYS=$(jq -r '.deployments | keys[]' "$MAP") || fail "the deployment map could not be read"
for key in $STATE_KEYS; do
  echo "$MAP_KEYS" | grep -qx "$key" || fail "the account holds the deployment '$key', which this checkout's map lacks: run from the branch that holds every deployment"
done
say "deployments_in_state=$(echo "$STATE_KEYS" | tr '\n' ' ')"

# The alert address, from the live budget unless the caller gave it.
if [ -z "${TF_VAR_alert_email:-}" ]; then
  BUDGET="$NAME_PREFIX-monthly"
  NOTIFICATION=$(aws budgets describe-notifications-for-budget --account-id "$ACCOUNT" --budget-name "$BUDGET" \
    --query 'Notifications[0].{NotificationType:NotificationType,ComparisonOperator:ComparisonOperator,Threshold:Threshold,ThresholdType:ThresholdType}' \
    --output json 2> "$RAW/budget.log") || fail "the budget's alert could not be read" "$RAW/budget.log"
  TF_VAR_alert_email=$(aws budgets describe-subscribers-for-notification --account-id "$ACCOUNT" --budget-name "$BUDGET" \
    --notification "$NOTIFICATION" --query 'Subscribers[?SubscriptionType==`EMAIL`]|[0].Address' --output text 2>> "$RAW/budget.log") \
    || fail "the budget alert's address could not be read" "$RAW/budget.log"
  case "$TF_VAR_alert_email" in
    *@*) ;;
    *) fail "the budget alert has no mail address: give it as TF_VAR_alert_email" ;;
  esac
  say "alert_address=read from the live budget"
else
  say "alert_address=given by the caller"
fi
export TF_VAR_alert_email

# Step 3.
terraform plan -input=false -no-color -out="$RAW/tfplan" > "$RAW/plan.log" 2>&1 || fail "terraform plan failed" "$RAW/plan.log"
terraform show -json "$RAW/tfplan" > "$RAW/plan.json" 2> "$RAW/show.log" || fail "the plan could not be read" "$RAW/show.log"

GUARD_ARGS="--plan-json $RAW/plan.json --new-module audit_logging"
for key in $(jq -r '.deployments | to_entries[] | select(.value.hardening == true or .value.llm_model != null) | .key' "$MAP"); do
  GUARD_ARGS="$GUARD_ARGS --new-key $key"
done
# shellcheck disable=SC2086
bash "$ROOT/infra/scripts/check-bootstrap-plan.sh" $GUARD_ARGS > "$RAW/guard.log" 2>&1
GUARD_EXIT=$?
tee -a "$RESULTS" < "$RAW/guard.log"
[ "$GUARD_EXIT" = 0 ] || fail "the plan fails the guard"

CHANGES=$(jq -r '[.resource_changes[]? | select(.mode == "managed") | select(.change.actions != ["no-op"])] | length' "$RAW/plan.json")
say "plan_changes=$CHANGES"
jq -r '.resource_changes[]? | select(.mode == "managed") | select(.change.actions != ["no-op"]) | "  \(.change.actions | join("+")) \(.address)"' "$RAW/plan.json" | tee -a "$RESULTS"
BUDGET_CHANGES=$(jq -r '[.resource_changes[]? | select(.mode == "managed") | select(.change.actions != ["no-op"]) | select(.address | startswith("module.budget."))] | length' "$RAW/plan.json")
if [ "$BUDGET_CHANGES" != 0 ] && [ "$ALLOW_BUDGET" = 0 ]; then
  fail "the plan changes the budget or its alert; rerun with --allow-budget-change if that is meant"
fi

if [ "$CHANGES" = 0 ]; then
  say "nothing to apply"
elif [ "$PLAN_ONLY" = 1 ]; then
  say "plan_only=1, nothing was changed"
  rm -rf "$RAW"
  say "results=$RESULTS"
  exit 0
else
  # Step 4.
  terraform apply -input=false -no-color "$RAW/tfplan" > "$RAW/apply.log" 2>&1 || fail "terraform apply failed; run again to see what is left" "$RAW/apply.log"
  say "apply=ok"
  terraform plan -input=false -no-color -detailed-exitcode > "$RAW/second.log" 2>&1
  expect second_plan_exit "$?" 0
fi

# Step 5.
terraform output -json > "$RAW/outputs.json" 2> "$RAW/output.log" || fail "the outputs could not be read" "$RAW/output.log"
jq -r '.deployments.value | to_entries[] | "deployment \(.key): deploy_role=\(.value.deploy_role_name) task_role=\(.value.frontend_task_role_arn // "none")"' "$RAW/outputs.json" | tee -a "$RESULTS"
LOG_BUCKET=$(jq -r '.audit_logging.value.bucket_name // empty' "$RAW/outputs.json")
if [ -n "$LOG_BUCKET" ]; then
  say "log_bucket=$LOG_BUCKET"
  say "log_copy_role=$(jq -r '.audit_logging.value.log_copy_role_arn // "none"' "$RAW/outputs.json")"
  TRAIL=$(jq -r '.audit_logging.value.trail_arn' "$RAW/outputs.json")
  expect trail_is_logging "$(aws cloudtrail get-trail-status --name "$TRAIL" --query IsLogging --output text 2> "$RAW/trail.log")" True
  DAYS=$(aws s3api get-bucket-lifecycle-configuration --bucket "$LOG_BUCKET" --query 'Rules[0].Expiration.Days' --output text 2> "$RAW/lifecycle.log") \
    || fail "the log bucket's expiry rule could not be read" "$RAW/lifecycle.log"
  say "log_bucket_expiry_days=$DAYS"
  expect log_bucket_public_access_blocked "$(aws s3api get-public-access-block --bucket "$LOG_BUCKET" --query 'PublicAccessBlockConfiguration.[BlockPublicAcls,IgnorePublicAcls,BlockPublicPolicy,RestrictPublicBuckets]' --output text 2> "$RAW/public.log" | tr '\t' ' ')" "True True True True"
else
  say "log_bucket=none (audit_logging is not set)"
fi

rm -rf "$RAW"
say "DONE"
say "results=$RESULTS"
