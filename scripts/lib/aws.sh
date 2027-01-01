# shellcheck shell=bash
#
# aws.sh -- The helpers that shell scripts of this repository which call the AWS CLI share. Sourced after cli.sh, never run. signed_in_account also needs steps.sh.

# $1 = the failed step, $2 = an optional note. Prints `failed=<step>` on standard output and exits 1.
fail_step() {
  echo "failed=$1"
  [ -z "${2:-}" ] || note "$2"
  exit 1
}

# Whether $1 is an image digest: sha256: and 64 lower-case hex digits.
is_digest() {
  local re='^sha256:[0-9a-f]{64}$'
  [[ "$1" =~ $re ]]
}

# The error code of a failed AWS call, read from its standard error in the file $1, or "unknown".
error_code() {
  local code
  code="$(awk 'match($0, /An error occurred \([A-Za-z][A-Za-z0-9.]*\)/) { print substr($0, RSTART + 19, RLENGTH - 20); exit }' "$1")"
  printf '%s' "${code:-unknown}"
}

# $1 = the id of the account the shell must be signed in to. Starts `aws sso login` on the terminal when the shell is not signed in, then expects the caller's account to be $1. Needs steps.sh.
signed_in_account() {
  if ! aws sts get-caller-identity > /dev/null 2>&1; then
    aws sso login < /dev/tty > /dev/tty 2>&1 || fail aws_sign_in "the AWS sign-in failed"
  fi
  expect aws_account "$(aws sts get-caller-identity --query Account --output text 2> /dev/null)" "$1"
}
