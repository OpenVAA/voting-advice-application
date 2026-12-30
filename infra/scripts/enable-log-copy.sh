#!/usr/bin/env bash
#
# enable-log-copy.sh -- Switches on the daily copy of one Supabase project's logs into the account's log bucket for one repository, and starts its dry run.
#
# The copy is .github/workflows/copy-logs.yml, which runs only in a repository that holds the variable LOG_COPY_ROLE_ARN. This script:
#   1. checks the tools, the AWS account, that the bucket and the copy role exist, and that the role trusts the repository's default branch;
#   2. checks that the workflow is on the repository's default branch;
#   3. sets the repository variables LOG_COPY_ROLE_ARN, LOG_COPY_BUCKET, LOG_COPY_REGION and LOG_COPY_PROJECT_REF and reads them back;
#   4. stores the secret SUPABASE_ACCESS_TOKEN, sent to gh on standard input and never printed;
#   5. starts the workflow by hand, which is a dry run: it prints, per log table, the rows of the last hour and their field names, and stores nothing.
#
# The token is a Supabase access token that can read the project's logs. It is taken from the environment, or from the file --secrets names, which must be readable by its owner only and lie outside the repository.
#
# Environment: AWS_PROFILE (default openvaa-admin) names the profile the AWS CLI signs in with. SUPABASE_ACCESS_TOKEN, when set, is the token, and --secrets is not read.
#
# Usage:
#   infra/scripts/enable-log-copy.sh --repo <owner>/<name> --project-ref <ref> [--secrets <file>] [--off]
#
#   --repo <owner>/<name>  REQUIRED. The repository whose scheduled job copies the logs.
#   --project-ref <ref>    REQUIRED unless --off. The Supabase project's ref, 20 lower-case letters.
#   --secrets <file>       A file of NAME=value lines that defines SUPABASE_ACCESS_TOKEN.
#   --off                  Remove the variable LOG_COPY_ROLE_ARN, which stops the copy. Nothing else is changed.
#   -h, --help             Print this header and exit 0.
#
# Runs on macOS's bash 3.2. Results: tmp/log-copy/<time>.log, one `key=value` line per result, with no secret.
#
# Exit codes:
#   0:  switched on and the dry run started, or switched off
#   1:  a check stopped the run; the line `failed=<step>` names it, and the line after it says why
#   2:  usage error

set -uo pipefail

SCRIPT_NAME="enable-log-copy.sh"
USAGE_LINE="--repo <owner>/<name> --project-ref <ref> [--secrets <file>] [--off] | -h | --help"
ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
# shellcheck source=../../scripts/lib/cli.sh
. "$ROOT/scripts/lib/cli.sh"
# shellcheck source=../../scripts/lib/steps.sh
. "$ROOT/scripts/lib/steps.sh"
# shellcheck source=../../scripts/lib/aws.sh
. "$ROOT/scripts/lib/aws.sh"

TFVARS="$ROOT/infra/bootstrap/terraform.tfvars"
export LC_ALL=C AWS_PAGER="" AWS_PROFILE="${AWS_PROFILE:-openvaa-admin}" GH_PAGER=""

REPO=""
REF=""
SECRETS=""
OFF=0
while [ "$#" -gt 0 ]; do
  case "$1" in
    --repo | --project-ref | --secrets)
      require_value "$1" "$#"
      case "$1" in
        --repo) REPO="$2" ;;
        --project-ref) REF="$2" ;;
        --secrets) SECRETS="$2" ;;
      esac
      shift
      ;;
    --off) OFF=1 ;;
    -h | --help)
      print_header
      exit 0
      ;;
    *) usage_error "unknown argument: $1" ;;
  esac
  shift
done
case "$REPO" in
  */*) ;;
  *) usage_error "--repo <owner>/<name> is required" ;;
esac
if [ "$OFF" = 0 ] && ! printf '%s' "$REF" | grep -Eq '^[a-z]{20}$'; then
  usage_error "--project-ref is required and must be 20 lower-case letters"
fi

LOG="$ROOT/tmp/log-copy/$(date -u +%Y%m%dT%H%M%SZ).log"
mkdir -p "$(dirname "$LOG")"
ERRORS=$(
  umask 077
  mktemp "${TMPDIR:-/tmp}/openvaa-log-copy.XXXXXX"
)
trap 'rm -f "$ERRORS"' EXIT

# Shows the first lines of the last command's standard error, cut to 300 characters, before the step that ran it fails.
show_errors() {
  [ -s "$ERRORS" ] || return 0
  head -5 "$ERRORS" | cut -c1-300 | sed 's/^/  /' | tee -a "$LOG"
}

# $1 = step, $2 = note. Fails the step after showing what the last command wrote to standard error.
fail_with_errors() {
  show_errors
  fail "$1" "$2"
}

for tool in aws gh; do
  command -v "$tool" > /dev/null || fail tools "$tool is not installed"
done
gh auth status > /dev/null 2> "$ERRORS" || fail_with_errors gh_sign_in "gh is not signed in: run gh auth login"
result "repository=$REPO"

if [ "$OFF" = 1 ]; then
  gh variable delete LOG_COPY_ROLE_ARN --repo "$REPO" 2> "$ERRORS" || fail_with_errors log_copy_off "the variable could not be removed"
  result "log_copy=off"
  note "the log is $LOG"
  exit 0
fi

# Step 1.
ACCOUNT=$(tfvar_value "$TFVARS" aws_account_id) || fail tfvars "infra/bootstrap/terraform.tfvars does not name the account once, as a quoted string"
REGION=$(tfvar_value "$TFVARS" aws_region) || fail tfvars "infra/bootstrap/terraform.tfvars does not name the region once, as a quoted string"
BUCKET=$(tfvar_value "$TFVARS" bucket_name) || fail tfvars "infra/bootstrap/terraform.tfvars does not name the log bucket once, as a quoted string"
NAME_PREFIX=$(tfvar_value "$TFVARS" name_prefix) || fail tfvars "infra/bootstrap/terraform.tfvars does not name the name prefix once, as a quoted string"
ROLE="$NAME_PREFIX-audit-log-copy"
signed_in_account "$ACCOUNT"
aws s3api head-bucket --bucket "$BUCKET" > /dev/null 2> "$ERRORS" || fail_with_errors log_bucket "the log bucket $BUCKET does not exist: apply the bootstrap root first"
result "log_bucket=$BUCKET"
ROLE_ARN=$(aws iam get-role --role-name "$ROLE" --query Role.Arn --output text 2> "$ERRORS") \
  || fail_with_errors log_copy_role "the role $ROLE does not exist: set account_logs.log_copy_subjects and apply the bootstrap root first"
result "log_copy_role=$ROLE_ARN"
BRANCH=$(gh api "repos/$REPO" --jq .default_branch 2> "$ERRORS") || fail_with_errors repository "the repository could not be read"
TRUSTED=$(aws iam get-role --role-name "$ROLE" --query 'Role.AssumeRolePolicyDocument' --output json 2> "$ERRORS" \
  | grep -c "/${REPO#*/}[@:][^\"]*:ref:refs/heads/$BRANCH\"\|/${REPO#*/}:ref:refs/heads/$BRANCH\"")
[ "$TRUSTED" -ge 1 ] || fail_with_errors role_trusts_branch "the role does not trust $REPO's branch $BRANCH: add its subject to account_logs.log_copy_subjects"
result "role_trusts_branch=$BRANCH"

# Step 2.
gh api "repos/$REPO/contents/.github/workflows/copy-logs.yml?ref=$BRANCH" --jq .name > /dev/null 2> "$ERRORS" \
  || fail_with_errors workflow_on_default_branch "copy-logs.yml is not on $REPO's branch $BRANCH yet: merge it there first"
result "workflow_on_default_branch=ok"

# The token, from the environment or the secrets file.
: > "$ERRORS"
if [ -z "${SUPABASE_ACCESS_TOKEN:-}" ] && [ -n "$SECRETS" ]; then
  [ -f "$SECRETS" ] || fail secrets_file "the secrets file does not exist"
  case "$(cd "$(dirname "$SECRETS")" && pwd -P)/" in
    "$ROOT"/*) fail secrets_file "the secrets file lies inside the repository" ;;
  esac
  [ -z "$(find "$SECRETS" -perm +077 2> /dev/null || find "$SECRETS" -perm /077)" ] || fail secrets_file "the secrets file is readable by others"
  # shellcheck disable=SC1090
  . "$SECRETS"
fi
[ -n "${SUPABASE_ACCESS_TOKEN:-}" ] || fail access_token "SUPABASE_ACCESS_TOKEN is not set: give it in the environment or with --secrets"

# Step 3.
set_variable() {
  gh variable set "$1" --repo "$REPO" --body "$2" 2> "$ERRORS" || fail_with_errors "variable_$1" "the variable $1 could not be set"
  expect "variable_$1" "$(gh variable get "$1" --repo "$REPO" 2> "$ERRORS")" "$2"
}
set_variable LOG_COPY_BUCKET "$BUCKET"
set_variable LOG_COPY_REGION "$REGION"
set_variable LOG_COPY_PROJECT_REF "$REF"

# Step 4.
printf '%s' "$SUPABASE_ACCESS_TOKEN" | gh secret set SUPABASE_ACCESS_TOKEN --repo "$REPO" 2> "$ERRORS" \
  || fail_with_errors secret_SUPABASE_ACCESS_TOKEN "the secret could not be stored"
result "secret_SUPABASE_ACCESS_TOKEN=stored"

# The switch goes last, so that a scheduled run never starts half configured.
set_variable LOG_COPY_ROLE_ARN "$ROLE_ARN"

# Step 5.
gh workflow run copy-logs.yml --repo "$REPO" --ref "$BRANCH" 2> "$ERRORS" || fail_with_errors dry_run "the dry run could not be started"
result "dry_run=started"
result "next=see it with: gh run list --repo $REPO --workflow copy-logs.yml --limit 1"
note "the log is $LOG"
