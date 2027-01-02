#!/usr/bin/env bash
# Local probe of Supabase Auth's rate limit keys. Starts a second Auth container beside the local
# stack's, with the caller-address header and address forwarding switched on, and counts which
# password sign-ins are throttled. Needs the local stack up. Prints no key.
set -euo pipefail
NET=supabase_network_openvaa-local
SRC=supabase_auth_openvaa-local
NAME=probe_auth_sbff
FWD=${1:-true}
docker rm -f $NAME >/dev/null 2>&1 || true
# The container's environment holds secrets: a private file of its own, removed however the run ends.
ENV_FILE=$(umask 077; mktemp)
trap 'rm -f "$ENV_FILE"' EXIT
docker exec $SRC env | grep -v '^\(PATH\|HOSTNAME\|HOME\)=' > "$ENV_FILE"
docker run -d --name $NAME --network $NET --env-file "$ENV_FILE" \
  -e GOTRUE_RATE_LIMIT_HEADER=X-Forwarded-For \
  -e GOTRUE_SECURITY_SB_FORWARDED_FOR_ENABLED="$FWD" \
  -p 127.0.0.1:59999:9999 "$(docker inspect $SRC --format '{{.Config.Image}}')" >/dev/null
rm -f "$ENV_FILE"
for _ in $(seq 30); do curl -s -o /dev/null http://127.0.0.1:59999/health && break; sleep 1; done

# 40 wrong-password sign-ins; prints how many were answered 429.
burst() { # <label> [curl header args...]
  local label=$1 n=0 i; shift
  for i in $(seq 40); do
    c=$(curl -s -o /dev/null -w '%{http_code}' -X POST 'http://127.0.0.1:59999/token?grant_type=password' \
      -H 'content-type: application/json' "$@" -d '{"email":"nobody@example.org","password":"wrong-password-1"}')
    [ "$c" = 429 ] && n=$((n+1))
  done
  echo "forwarding=$FWD $label: throttled $n of 40"
}
burst 'server 10.0.0.1, no forwarded address' -H 'X-Forwarded-For: 10.0.0.1'
burst 'server 10.0.0.1 again' -H 'X-Forwarded-For: 10.0.0.1'
burst 'server 10.0.0.1, visitor 198.51.100.7' -H 'X-Forwarded-For: 10.0.0.1' -H 'Sb-Forwarded-For: 198.51.100.7'
burst 'server 10.0.0.1, visitor 198.51.100.8' -H 'X-Forwarded-For: 10.0.0.1' -H 'Sb-Forwarded-For: 198.51.100.8'
burst 'server 10.0.0.1, visitor 198.51.100.8 again' -H 'X-Forwarded-For: 10.0.0.1' -H 'Sb-Forwarded-For: 198.51.100.8'
burst 'server 10.0.0.2, visitor 198.51.100.8' -H 'X-Forwarded-For: 10.0.0.2' -H 'Sb-Forwarded-For: 198.51.100.8'
burst 'server 10.0.0.3, a visitor value that is no address' -H 'X-Forwarded-For: 10.0.0.3' -H 'Sb-Forwarded-For: not-an-address'
docker rm -f $NAME >/dev/null
