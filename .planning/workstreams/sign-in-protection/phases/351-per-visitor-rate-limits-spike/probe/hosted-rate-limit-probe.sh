#!/usr/bin/env bash
#
# hosted-rate-limit-probe.sh -- Measures how a hosted Supabase project counts sign-in attempts:
# by the caller's address, or by the visitor's address a server forwards.
#
#   bash hosted-rate-limit-probe.sh <project-ref> [env-file]
#
# It needs curl and jq, and one secret: SUPABASE_ACCESS_TOKEN=sbp_... in the env file
# (default ~/.config/openvaa/supabase-probe.env), which must be readable by its owner only.
# It asks for the token and writes the file when the file does not exist.
#
# What it does, in order, stopping at the first step that is not as expected:
#   1. Reads the project's keys and its "IP address forwarding" setting.
#   2. Turns the setting on. It is put back as it was when the script ends, however it ends.
#   3. Sends bursts of sign-ins with a wrong password for an address that has no account,
#      and counts how many are refused as too many (HTTP 429).
#   4. Puts the setting back and checks that it is back.
#
# It creates no account and changes nothing else. The sign-ins are counted against this computer's
# address and against four documentation addresses (198.51.100.x), never against the service's own.
# Everything it prints is also in a results file under ./tmp/sign-in-protection/, which holds no secret.
set -u
REF=${1:-}
ENV_FILE=${2:-$HOME/.config/openvaa/supabase-probe.env}
API=https://api.supabase.com/v1
OUT_DIR=tmp/sign-in-protection
mkdir -p "$OUT_DIR"
OUT="$OUT_DIR/hosted-rate-limit-probe-$(date +%Y%m%d-%H%M%S).log"
WORK=$(mktemp -d)
RESTORE=
say() { echo "$*" | tee -a "$OUT"; }
fail() { say "FAILED: $*"; exit 1; }
cleanup() {
  if [ -n "$RESTORE" ]; then
    back=$(mgmt PATCH "/projects/$REF/config/auth" "{\"security_sb_forwarded_for_enabled\": $RESTORE}" | jq -r '.security_sb_forwarded_for_enabled')
    if [ "$back" = "$RESTORE" ]; then say "restored_forwarding=$back ok"; else say "restored_forwarding=$back WARNING: expected $RESTORE; set it by hand in Authentication > Rate Limits"; fi
  fi
  rm -rf "$WORK"
}
trap cleanup EXIT
mgmt() { # <method> <path> [json body]
  if [ -n "${3:-}" ]; then
    curl -sS -X "$1" "$API$2" -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H 'Content-Type: application/json' -d "$3"
  else
    curl -sS -X "$1" "$API$2" -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN"
  fi
}
# Sends 60 sign-ins at once and prints how many were answered 429.
burst() { # <key> [visitor address]
  key=$1; visitor=${2:-}
  : > "$WORK/codes"
  i=0
  while [ "$i" -lt 60 ]; do
    if [ -n "$visitor" ]; then
      curl -s -o /dev/null -w '%{http_code}\n' -X POST "https://$REF.supabase.co/auth/v1/token?grant_type=password" \
        -H "apikey: $key" -H 'Content-Type: application/json' -H "Sb-Forwarded-For: $visitor" \
        -d '{"email":"rate-limit-probe@example.org","password":"wrong-password-1"}' >> "$WORK/codes" &
    else
      curl -s -o /dev/null -w '%{http_code}\n' -X POST "https://$REF.supabase.co/auth/v1/token?grant_type=password" \
        -H "apikey: $key" -H 'Content-Type: application/json' \
        -d '{"email":"rate-limit-probe@example.org","password":"wrong-password-1"}' >> "$WORK/codes" &
    fi
    i=$((i + 1))
  done
  wait
  grep -c '^429$' "$WORK/codes"
}
# A bucket holds 30 sign-ins: a fresh one refuses about 30 of 60, a used-up one nearly all.
verdict() { if [ "$1" -ge 48 ]; then echo used-up; elif [ "$1" -le 40 ]; then echo fresh; else echo unclear; fi; }
# Every case is measured even after one differs; the run then ends as failed.
differs=0
measure() { # <label> <expected verdict or "any"> <key> [visitor]
  n=$(burst "$3" "${4:-}")
  v=$(verdict "$n")
  if [ "$2" = any ] || [ "$2" = "$v" ]; then mark=ok; else mark="DIFFERS: expected $2"; differs=$((differs + 1)); fi
  say "case=\"$1\" refused=$n/60 bucket=$v $mark"
}

for tool in curl jq; do command -v "$tool" > /dev/null || fail "$tool is not installed"; done
case $REF in '' | *[!a-z0-9]*) fail "give the project ref as the first argument, for example: bash $0 abcdefghijklmnopqrst" ;; esac
if [ ! -f "$ENV_FILE" ]; then
  mkdir -p "$(dirname "$ENV_FILE")"
  printf 'Supabase access token (sbp_..., not shown): '
  read -rs token; echo
  case $token in sbp_?*) ;; *) fail "that is not an access token" ;; esac
  (umask 077; printf 'SUPABASE_ACCESS_TOKEN=%s\n' "$token" > "$ENV_FILE")
  unset token
fi
case $ENV_FILE in "$PWD"/*) fail "the env file must be outside the repository" ;; esac
perms=$(stat -f '%Lp' "$ENV_FILE" 2> /dev/null || stat -c '%a' "$ENV_FILE")
case $perms in 600 | 400) ;; *) fail "$ENV_FILE is readable by others (mode $perms); run: chmod 600 \"$ENV_FILE\"" ;; esac
set -a
# shellcheck disable=SC1090
. "$ENV_FILE"
set +a
[ -n "${SUPABASE_ACCESS_TOKEN:-}" ] || fail "$ENV_FILE holds no SUPABASE_ACCESS_TOKEN"

say "project=$REF started=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
name=$(mgmt GET "/projects/$REF" | jq -r '.name // empty')
[ -n "$name" ] || fail "the project cannot be read with this token"
say "project_name=$name"
printf 'Type the project name to go on: '
read -r typed
[ "$typed" = "$name" ] || fail "the name typed is not the project's"

mgmt GET "/projects/$REF/api-keys?reveal=true" > "$WORK/keys.json"
PK=$(jq -r '[.[] | select(.type == "publishable")][0].api_key // empty' "$WORK/keys.json")
SK=$(jq -r '[.[] | select(.type == "secret")][0].api_key // empty' "$WORK/keys.json")
rm -f "$WORK/keys.json"
case $PK in sb_publishable_?*) say "publishable_key=read ok" ;; *) fail "no publishable key was read" ;; esac
case $SK in sb_secret_?*) say "secret_key=read ok" ;; *) fail "no secret key was read" ;; esac

mgmt GET "/projects/$REF/config/auth" > "$WORK/auth.json"
before=$(jq -r '.security_sb_forwarded_for_enabled' "$WORK/auth.json")
say "forwarding_before=$before token_limit=$(jq -r '.rate_limit_token_refresh' "$WORK/auth.json") sign_in_limit=$(jq -r '.rate_limit_otp' "$WORK/auth.json")"
rm -f "$WORK/auth.json"
case $before in true | false) ;; *) fail "the project does not report the forwarding setting" ;; esac

if [ "$before" = true ]; then
  say "forwarding=already on; the cases with it off are skipped"
else
  say "-- forwarding off --"
  measure 'off: secret key, visitor 198.51.100.1' any "$SK" 198.51.100.1
  measure 'off: secret key, visitor 198.51.100.2 (expected to share the first bucket)' used-up "$SK" 198.51.100.2
  say "waiting 75 s for the bucket of this computer's address to refill"
  sleep 75
  RESTORE=$before
  now=$(mgmt PATCH "/projects/$REF/config/auth" '{"security_sb_forwarded_for_enabled": true}' | jq -r '.security_sb_forwarded_for_enabled')
  [ "$now" = true ] || fail "the setting could not be turned on (answer: $now)"
  say "forwarding=on ok; waiting 20 s for the setting to reach the service"
  sleep 20
fi

say "-- forwarding on --"
measure 'on: secret key, visitor 198.51.100.3' fresh "$SK" 198.51.100.3
measure 'on: secret key, visitor 198.51.100.3 again' used-up "$SK" 198.51.100.3
measure 'on: secret key, visitor 198.51.100.4' fresh "$SK" 198.51.100.4
measure 'on: secret key, no visitor (this computer)' any "$SK"
measure 'on: publishable key, visitor 198.51.100.5 (expected to be ignored)' used-up "$PK" 198.51.100.5
measure 'on: publishable key, visitor 198.51.100.6 (expected to be ignored)' used-up "$PK" 198.51.100.6
say "finished=$(date -u +%Y-%m-%dT%H:%M:%SZ) results=$OUT"
[ "$differs" -eq 0 ] || fail "$differs case(s) differed from what was expected"
