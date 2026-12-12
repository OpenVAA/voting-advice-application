#!/usr/bin/env bash
# Whole-paste check of the launch runbook's § Incident: rolling back.
#
# Extracts every fenced bash block of that section, joins them in page order
# (the worst case: every block pasted at once into one shell) and runs the
# result under bash and zsh against stubbed terraform, aws, gh, curl and
# running-image-digest.sh, in a temporary directory with a stub-only PATH.
# Nothing is written into the repository, and no real terraform, aws or gh is
# ever reached.
#
# Usage: rollback-blocks-check.sh [page]
#   page defaults to the runbook, resolved from the repository root.
# Prints one `case=<name> result=pass|fail` line per case and a final
# `cases=7 failed=<n>`; exits 0 only when n is 0.

set -u

ROOT=$(git rev-parse --show-toplevel 2>/dev/null) || {
  echo "not inside the repository" >&2
  exit 2
}
DEFAULT_PAGE='apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md'
PAGE=${1:-$DEFAULT_PAGE}
case "$PAGE" in
  /*) ;;
  *) [ -f "$PAGE" ] || PAGE="$ROOT/$PAGE" ;;
esac
[ -f "$PAGE" ] || {
  echo "page not found: $PAGE" >&2
  exit 2
}
ZSH=$(command -v zsh) || {
  echo "zsh not found" >&2
  exit 2
}

TOP=$(mktemp -d "${TMPDIR:-/tmp}/rollback-blocks-check.XXXXXX")
trap 'rm -rf "$TOP"' EXIT

R_DIGEST="sha256:$(printf 'r%.0s' 1 | shasum -a 256 | cut -d' ' -f1)"
P_DIGEST="sha256:$(printf 'p%.0s' 1 | shasum -a 256 | cut -d' ' -f1)"
FAKE_COMMIT=0123456789abcdef0123456789abcdef01234567
FAKE_REPOSITORY=fake-repository

# --- extract the section's bash blocks, one file each -------------------------
awk -v dir="$TOP" '
  /^## Incident: rolling back[[:space:]]*$/ { sec = 1; next }
  sec && /^## / { sec = 0 }
  !sec { next }
  !inb && /^```bash[[:space:]]*$/ { inb = 1; n++; file = sprintf("%s/block%d.sh", dir, n); printf "" > file; next }
  inb && /^```[[:space:]]*$/ { inb = 0; close(file); next }
  inb { print >> file }
  END { print n + 0 > (dir "/count") }
' "$PAGE"
BLOCKS=$(cat "$TOP/count")

: > "$TOP/joined.sh"
i=1
while [ "$i" -le "$BLOCKS" ]; do
  cat "$TOP/block$i.sh" >> "$TOP/joined.sh"
  i=$((i + 1))
done
sed -e "s/<repository>/$FAKE_REPOSITORY/g" -e "s/<last good commit>/$FAKE_COMMIT/g" \
  "$TOP/joined.sh" > "$TOP/paste.sh"
LEFTOVER=$(grep -oE '<[A-Za-z][A-Za-z ]*>' "$TOP/paste.sh" | sort -u | tr '\n' ' ')

FAILED=0
CASES=0
report() { # name result [reason]
  CASES=$((CASES + 1))
  if [ "$2" = pass ]; then
    echo "case=$1 result=pass"
  else
    FAILED=$((FAILED + 1))
    echo "case=$1 result=fail${3:+ reason=$3}"
  fi
}

code_lines() { grep -vE '^[[:space:]]*#' "$1"; }
has_plan() { code_lines "$1" | grep -qE 'terraform[^#]*[[:space:]]plan([[:space:]]|$)'; }
has_apply() { code_lines "$1" | grep -qE 'terraform[^#]*[[:space:]]apply([[:space:]]|$)'; }

# --- structure ----------------------------------------------------------------
structure() {
  [ "$BLOCKS" -eq 3 ] || { echo "blocks=$BLOCKS, want 3"; return; }
  code_lines "$TOP/block1.sh" | grep -q 'running-image-digest\.sh' || { echo "digest read not in block 1"; return; }
  has_plan "$TOP/block2.sh" || { echo "no terraform plan in block 2"; return; }
  has_apply "$TOP/block3.sh" || { echo "no terraform apply in block 3"; return; }
  for b in 1 2 3; do
    if has_plan "$TOP/block$b.sh" && has_apply "$TOP/block$b.sh"; then
      echo "block $b holds both plan and apply"
      return
    fi
    if code_lines "$TOP/block$b.sh" | grep -qE '^[[:space:]]*(set -e|set -o errexit|exit|return)([[:space:]]|$)'; then
      echo "block $b can close the terminal"
      return
    fi
    if code_lines "$TOP/block$b.sh" | grep -qE '(^|[;[:space:]])status='; then
      echo "block $b assigns status"
      return
    fi
  done
}
reason=$(structure)
if [ -z "$reason" ]; then report structure pass; else report structure fail "\"$reason\""; fi

# --- stubs --------------------------------------------------------------------
make_workdir() { # digest-mode(ok|fail) aws-mode(ok|ecr-fail)
  local wd
  wd=$(mktemp -d "$TOP/case.XXXXXX")
  mkdir -p "$wd/infra/envs/nuorten-2027/aws" "$wd/infra/scripts" "$wd/bin"
  echo "$2" > "$wd/.aws-mode"
  : > "$wd/stub.log"

  if [ "$1" = ok ]; then
    cat > "$wd/infra/scripts/running-image-digest.sh" <<EOF
#!/bin/sh
echo "running-image-digest.sh \$*" >> "\$HOME/stub.log"
echo 'running_task_definition=arn:aws:ecs:eu-north-1:000000000000:task-definition/fake-frontend:7'
echo 'running_image_digest=$R_DIGEST'
exit 0
EOF
  else
    cat > "$wd/infra/scripts/running-image-digest.sh" <<'EOF'
#!/bin/sh
echo "running-image-digest.sh $*" >> "$HOME/stub.log"
echo 'failed=describe-services'
exit 1
EOF
  fi

  cat > "$wd/bin/terraform" <<'EOF'
#!/bin/sh
dir=.
case "$1" in -chdir=*) dir=${1#-chdir=}; shift ;; esac
echo "terraform $*" >> "$HOME/stub.log"
case "$1" in
  output)
    case "$3" in
      cluster_name) echo fake-cluster ;;
      service_name) echo fake-service ;;
    esac
    ;;
  plan)
    for a in "$@"; do
      case "$a" in -out=*) echo 'fake saved plan' > "$dir/${a#-out=}" ;; esac
    done
    echo 'Plan: 1 to add, 1 to change, 1 to destroy.'
    ;;
  apply) echo 'Apply complete! Resources: 1 added, 1 changed, 1 destroyed.' ;;
esac
exit 0
EOF

  cat > "$wd/bin/aws" <<EOF
#!/bin/sh
echo "aws \$*" >> "\$HOME/stub.log"
case "\$1 \$2" in
  'ecr describe-images')
    if [ "\$(cat "\$HOME/.aws-mode")" = ecr-fail ]; then
      echo 'An error occurred (ImageNotFoundException) when calling the DescribeImages operation' >&2
      exit 254
    fi
    echo '$P_DIGEST'
    ;;
  'ecs wait') exit 0 ;;
esac
exit 0
EOF

  cat > "$wd/bin/gh" <<'EOF'
#!/bin/sh
echo "gh $*" >> "$HOME/stub.log"
printf 'STATUS\tTITLE\tWORKFLOW\tBRANCH\tEVENT\tID\tELAPSED\tAGE\n'
EOF

  cat > "$wd/bin/curl" <<'EOF'
#!/bin/sh
echo "curl $*" >> "$HOME/stub.log"
echo '{"status":"ok","build":"0123456789abcdef0123456789abcdef01234567"}'
EOF

  chmod +x "$wd/infra/scripts/running-image-digest.sh" "$wd/bin/"*
  echo "$wd"
}

run_case() { # shell digest-mode aws-mode
  local shell=$1 wd out
  wd=$(make_workdir "$2" "$3")
  out="$wd/out.txt"
  if [ "$shell" = bash ]; then
    (cd "$wd" && env -i HOME="$wd" PATH="$wd/bin:/usr/bin:/bin" bash --norc --noprofile "$TOP/paste.sh" > "$out" 2>&1)
  else
    (cd "$wd" && env -i HOME="$wd" PATH="$wd/bin:/usr/bin:/bin" "$ZSH" -f "$TOP/paste.sh" > "$out" 2>&1)
  fi
  echo "$wd"
}

plan_logged() { grep -qE '^terraform (.* )?plan( |$)' "$1/stub.log"; }
apply_logged() { grep -qE '^terraform (.* )?apply( |$)' "$1/stub.log"; }

check_ok() { # wd -> reason or empty
  local wd=$1 pl al
  pl=$(grep -nE '^terraform plan ' "$wd/stub.log" | grep -F "image_digest=$P_DIGEST" | head -1 | cut -d: -f1)
  al=$(grep -nE '^terraform apply ' "$wd/stub.log" | head -1 | cut -d: -f1)
  [ -n "$pl" ] || { echo "no plan with image_digest=P"; return; }
  [ -n "$al" ] || { echo "no apply"; return; }
  [ "$al" -gt "$pl" ] || { echo "apply before plan"; return; }
  grep -q 'status=0' "$wd/out.txt" || { echo "no status=0"; return; }
  if grep -q '^STOP:' "$wd/out.txt"; then echo "STOP printed"; return; fi
}

check_stopped() { # wd digest-mode -> reason or empty
  local wd=$1
  if plan_logged "$wd"; then echo "plan ran"; return; fi
  if apply_logged "$wd"; then echo "apply ran"; return; fi
  grep -q '^STOP:' "$wd/out.txt" || { echo "no STOP: line"; return; }
  if [ "$2" = fail ]; then
    grep -q '^failed=' "$wd/running-image.txt" 2>/dev/null || { echo "running-image.txt lacks failed= line"; return; }
  fi
}

for shell in bash zsh; do
  for mode in ok digest-fail ecr-fail; do
    name="$shell/$mode"
    if [ -n "$LEFTOVER" ]; then
      report "$name" fail "\"placeholder left: $LEFTOVER\""
      continue
    fi
    case "$mode" in
      ok) wd=$(run_case "$shell" ok ok); reason=$(check_ok "$wd") ;;
      digest-fail) wd=$(run_case "$shell" fail ok); reason=$(check_stopped "$wd" fail) ;;
      ecr-fail) wd=$(run_case "$shell" ok ecr-fail); reason=$(check_stopped "$wd" ok) ;;
    esac
    if [ -z "$reason" ]; then report "$name" pass; else report "$name" fail "\"$reason\""; fi
  done
done

echo "cases=$CASES failed=$FAILED"
[ "$FAILED" -eq 0 ]
