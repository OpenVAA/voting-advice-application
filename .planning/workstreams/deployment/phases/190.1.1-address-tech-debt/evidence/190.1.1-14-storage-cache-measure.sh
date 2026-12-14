#!/bin/bash
# 190.1.1-14: the portraits of one recorded staging journey, measured read-only.
#
# Every request is an unauthenticated GET of a public URL, or (when a signed-in
# AWS session exists) a read of the CloudFront configuration. Nothing is written
# anywhere but the --out file and a scratch directory the trap removes.
#
#   step 0  tools (curl, jq, shasum; aws optional) and a settled rollout:
#           two /api/health reads, 30 s apart, naming the same build
#   step 1  the portrait URLs: the journey's /storage/v1/object/public/ reads,
#           gated to exactly 50 and to one host
#   step 2  pass 1: one GET per URL, status, bytes, time, type and the cache
#           headers (cache-control, etag, last-modified, age, cf-cache-status)
#   step 3  pass 2: the same, at least --gap seconds after pass 1 ended
#   step 4  the rendition: five objects through the storage render endpoint at
#           the displayed width W and at 2W
#   step 5  the distribution: aws cloudfront, or distribution_read=terraform-only
#
# Usage: 190.1.1-14-storage-cache-measure.sh --out FILE [--journey FILE]
#        [--width PX] [--gap SECONDS] [--site https://staging.openvaa.org]
# macOS bash 3.2. Exit 0 on a complete run; 2 on a usage error; 3 on a gate.

set -u

OUT=""
REPO_ROOT=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
JOURNEY="$REPO_ROOT/infra/scripts/load-check/staging-journey.json"
WIDTH=50
GAP=60
SITE="https://staging.openvaa.org"
SITE_ALIAS="staging.openvaa.org"
EXPECTED_URLS=50
RENDER_SAMPLE="1 11 21 31 41"

while [ $# -gt 0 ]; do
  case "$1" in
    --out) OUT="$2"; shift 2 ;;
    --journey) JOURNEY="$2"; shift 2 ;;
    --width) WIDTH="$2"; shift 2 ;;
    --gap) GAP="$2"; shift 2 ;;
    --site) SITE="$2"; SITE_ALIAS="${2#https://}"; shift 2 ;;
    *) echo "usage: $0 --out FILE [--journey FILE] [--width PX] [--gap SECONDS] [--site URL]" >&2; exit 2 ;;
  esac
done
[ -n "$OUT" ] || { echo "usage: --out FILE is required" >&2; exit 2; }

SCRATCH=$(mktemp -d "${TMPDIR:-/tmp}/storage-cache.XXXXXX") || exit 1
trap 'rm -rf "$SCRATCH"' EXIT INT TERM

: > "$OUT" || exit 1

emit() { echo "$1"; echo "$1" >> "$OUT"; }
gate() { emit "GATE_FAIL step=$1 reason=$2"; exit 3; }

# The value of one response header, case-insensitively, from a curl -D dump.
header() {
  awk -v want="$2" 'BEGIN { IGNORECASE = 1 }
    { sub(/\r$/, "") }
    tolower(substr($0, 1, length(want) + 1)) == tolower(want) ":" {
      v = substr($0, length(want) + 2); sub(/^[ \t]+/, "", v); val = v
    }
    END { print val }' "$1"
}

# The median of the numbers in a file, one per line.
median() {
  sort -n "$1" > "$SCRATCH/median.sorted"
  awk '{ a[NR] = $1 } END {
    if (NR == 0) { print ""; exit }
    if (NR % 2) print a[(NR + 1) / 2]; else print int((a[NR / 2] + a[NR / 2 + 1]) / 2)
  }' "$SCRATCH/median.sorted"
}

emit "measured_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)"

# ---- step 0: tools and a settled rollout ----
for t in curl jq shasum awk sort; do
  command -v "$t" > /dev/null 2>&1 || gate 0 "missing-tool-$t"
done
if command -v aws > /dev/null 2>&1; then emit "step0_aws=present"; else emit "step0_aws=absent"; fi
[ -f "$JOURNEY" ] || gate 0 "journey-not-found"
emit "journey_file=${JOURNEY#$REPO_ROOT/}"
emit "journey_sha256=$(shasum -a 256 "$JOURNEY" | awk '{ print $1 }')"

health_build() {
  local body
  body=$(curl -sS -m 20 "$SITE/api/health") || return 1
  echo "$body" | jq -r '.build // empty'
}
B1=$(health_build) || gate 0 "health-read-1-failed"
sleep 30
B2=$(health_build) || gate 0 "health-read-2-failed"
emit "step0_health_build_1=$B1"
emit "step0_health_build_2=$B2"
[ -n "$B1" ] && [ "$B1" = "$B2" ] || gate 0 "build-changed-between-health-reads"
emit "MEASURED_BUILD=$B1"

# ---- step 1: the portrait URLs ----
jq -r '.requests[] | select(.url | contains("/storage/v1/object/public/")) | .url' "$JOURNEY" > "$SCRATCH/urls" \
  || gate 1 "jq-failed"
N=$(awk 'END { print NR }' "$SCRATCH/urls")
emit "step1_url_count=$N"
[ "$N" = "$EXPECTED_URLS" ] || gate 1 "url-count-$N-not-$EXPECTED_URLS"
sed 's#^https://\([^/]*\)/.*#\1#' "$SCRATCH/urls" | sort -u > "$SCRATCH/hosts"
HOSTS=$(awk 'END { print NR }' "$SCRATCH/hosts")
[ "$HOSTS" = "1" ] || gate 1 "url-hosts-$HOSTS-not-1"
STORAGE_HOST=$(cat "$SCRATCH/hosts")
emit "step1_storage_host=$STORAGE_HOST"
emit "PORTRAIT_URLS=$N"

# ---- steps 2 and 3: two passes ----
# One line per URL: status|bytes|time_s|content_type|cache-control|etag|last-modified|age|cf-cache-status|object
emit "# fields: status|bytes|time_s|content_type|cache_control|etag|last_modified|age|cf_cache_status|object"
run_pass() {
  local pass="$1" i=0 url w rc status bytes time ctype cc etag lm age cdn obj
  : > "$SCRATCH/p${pass}_bytes"
  : > "$SCRATCH/p${pass}_cdn"
  while IFS= read -r url; do
    i=$((i + 1))
    w=$(curl -sS -m 60 -o /dev/null -D "$SCRATCH/h" -w '%{http_code} %{size_download} %{time_total} %{content_type}' "$url")
    rc=$?
    if [ "$rc" -ne 0 ]; then w="000 0 0 -"; : > "$SCRATCH/h"; fi
    set -- $w
    status="$1"; bytes="$2"; time="$3"; ctype="${4:--}"
    cc=$(header "$SCRATCH/h" cache-control)
    etag=$(header "$SCRATCH/h" etag)
    lm=$(header "$SCRATCH/h" last-modified)
    age=$(header "$SCRATCH/h" age)
    cdn=$(header "$SCRATCH/h" cf-cache-status)
    obj="${url##*/}"
    emit "$(printf 'p%s_%02d=%s|%s|%s|%s|%s|%s|%s|%s|%s|%s' "$pass" "$i" "$status" "$bytes" "$time" "$ctype" "${cc:--}" "${etag:--}" "${lm:--}" "${age:--}" "${cdn:--}" "$obj")"
    echo "$bytes" >> "$SCRATCH/p${pass}_bytes"
    echo "${cdn:-none}" >> "$SCRATCH/p${pass}_cdn"
    echo "${cc:-none}" >> "$SCRATCH/cc"
    echo "$i ${age:-}" >> "$SCRATCH/p${pass}_age"
    if [ "$pass" = "1" ] && [ "$status" != "200" ]; then gate 2 "pass1-url-$i-status-$status"; fi
  done < "$SCRATCH/urls"
  emit "p${pass}_bytes_total=$(awk '{ s += $1 } END { printf "%d", s }' "$SCRATCH/p${pass}_bytes")"
  emit "p${pass}_cdn_status=$(sort "$SCRATCH/p${pass}_cdn" | uniq -c | awk '{ printf "%s%s:%s", (NR > 1 ? "," : ""), $2, $1 }')"
}

: > "$SCRATCH/cc"
emit "pass1_started=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
run_pass 1
emit "pass1_ended=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
sleep "$GAP"
emit "pass2_started=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
run_pass 2
emit "pass2_ended=$(date -u +%Y-%m-%dT%H:%M:%SZ)"

emit "JOURNEY_BYTES_P1=$(awk '{ s += $1 } END { printf "%d", s }' "$SCRATCH/p1_bytes")"
emit "JOURNEY_BYTES_P2=$(awk '{ s += $1 } END { printf "%d", s }' "$SCRATCH/p2_bytes")"
emit "CACHE_CONTROL_SEEN=$(sort -u "$SCRATCH/cc" | awk '{ printf "%s%s", (NR > 1 ? " ; " : ""), $0 }')"
emit "CDN_STATUS_P1=$(sort "$SCRATCH/p1_cdn" | uniq -c | awk '{ printf "%s%s:%s", (NR > 1 ? "," : ""), $2, $1 }')"
emit "CDN_STATUS_P2=$(sort "$SCRATCH/p2_cdn" | uniq -c | awk '{ printf "%s%s:%s", (NR > 1 ? "," : ""), $2, $1 }')"
RISES=$(awk 'NR == FNR { a[$1] = $2; next }
  $2 != "" && (a[$1] == "" || $2 + 0 > a[$1] + 0) { r = 1 }
  END { print (r ? "yes" : "no") }' "$SCRATCH/p1_age" "$SCRATCH/p2_age")
emit "AGE_RISES=$RISES"
emit "ORIGINAL_BYTES_MEDIAN=$(median "$SCRATCH/p1_bytes")"
emit "ORIGINAL_BYTES_MIN=$(sort -n "$SCRATCH/p1_bytes" | awk 'NR == 1')"
emit "ORIGINAL_BYTES_MAX=$(sort -n "$SCRATCH/p1_bytes" | awk 'END { print }')"

# ---- step 4: the rendition ----
W1="$WIDTH"
W2=$((WIDTH * 2))
emit "DISPLAY_WIDTH_PX=$W1"
: > "$SCRATCH/r_status"
for w in "$W1" "$W2"; do
  : > "$SCRATCH/r_bytes_$w"
  for idx in $RENDER_SAMPLE; do
    url=$(awk -v n="$idx" 'NR == n' "$SCRATCH/urls")
    rurl="$(echo "$url" | sed 's#/storage/v1/object/public/#/storage/v1/render/image/public/#')?width=$w&resize=contain"
    out=$(curl -sS -m 60 -o "$SCRATCH/rbody" -D "$SCRATCH/h" -w '%{http_code} %{size_download} %{content_type}' "$rurl")
    rc=$?
    if [ "$rc" -ne 0 ]; then out="000 0 -"; fi
    set -- $out
    rstatus="$1"; rbytes="$2"; rtype="${3:--}"
    rcdn=$(header "$SCRATCH/h" cf-cache-status)
    if [ "$rstatus" = "200" ]; then
      echo "$rbytes" >> "$SCRATCH/r_bytes_$w"
      refusal="-"
    else
      refusal=$(head -c 300 "$SCRATCH/rbody" | tr '\n\r|' '   ')
    fi
    echo "$rstatus" >> "$SCRATCH/r_status"
    emit "$(printf 'render_w%s_%02d=%s|%s|%s|%s|%s|%s' "$w" "$idx" "$rstatus" "$rbytes" "$rtype" "${rcdn:--}" "${url##*/}" "$refusal")"
  done
done
emit "RENDER_STATUS=$(sort "$SCRATCH/r_status" | uniq -c | awk '{ printf "%s%s:%s", (NR > 1 ? "," : ""), $2, $1 }')"
emit "RENDER_BYTES_MEDIAN_W=$(median "$SCRATCH/r_bytes_$W1")"
emit "RENDER_BYTES_MEDIAN_2W=$(median "$SCRATCH/r_bytes_$W2")"
: > "$SCRATCH/orig_sample"
for idx in $RENDER_SAMPLE; do awk -v n="$idx" 'NR == n' "$SCRATCH/p1_bytes" >> "$SCRATCH/orig_sample"; done
emit "RENDER_SAMPLE_ORIGINAL_BYTES_MEDIAN=$(median "$SCRATCH/orig_sample")"

# ---- step 5: the distribution ----
if command -v aws > /dev/null 2>&1 && aws sts get-caller-identity > /dev/null 2>&1; then
  aws cloudfront list-distributions --output json > "$SCRATCH/dists.json" || gate 5 "list-distributions-failed"
  DIST_ID=$(jq -r --arg a "$SITE_ALIAS" '.DistributionList.Items[] | select((.Aliases.Items // []) | index($a)) | .Id' "$SCRATCH/dists.json")
  if [ -n "$DIST_ID" ]; then
    aws cloudfront get-distribution-config --id "$DIST_ID" --output json > "$SCRATCH/dist.json" || gate 5 "get-distribution-config-failed"
    emit "DISTRIBUTION_READ=api"
    emit "distribution_id=$DIST_ID"
    emit "DISTRIBUTION_ORIGINS=$(jq -r '[.DistributionConfig.Origins.Items[] | "\(.Id)@\(.DomainName)"] | join(",")' "$SCRATCH/dist.json")"
    emit "DISTRIBUTION_BEHAVIOURS=$(jq -r '[(.DistributionConfig.CacheBehaviors.Items // [])[] | "\(.PathPattern)->\(.CachePolicyId)"] + ["default->\(.DistributionConfig.DefaultCacheBehavior.CachePolicyId)"] | join(",")' "$SCRATCH/dist.json")"
    emit "distribution_price_class=$(jq -r '.DistributionConfig.PriceClass' "$SCRATCH/dist.json")"
  else
    emit "DISTRIBUTION_READ=terraform-only"
    emit "distribution_read_reason=no-distribution-with-alias-$SITE_ALIAS"
  fi
else
  emit "DISTRIBUTION_READ=terraform-only"
  emit "distribution_read_reason=no-aws-session"
fi

emit "measure_complete=yes"
exit 0
