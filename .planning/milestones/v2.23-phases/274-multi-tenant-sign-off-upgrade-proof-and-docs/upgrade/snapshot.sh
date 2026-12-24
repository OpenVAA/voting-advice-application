#!/usr/bin/env bash
# snapshot.sh <label> --db-url <url> --project-id <uuid> [--origin <url>] [--other-locale <code>] [--db-only]
#
# Writes upgrade/<label>/ beside this script: what a single-project deployment shows, scoped to one
# project, for the v2.21 -> tip upgrade proof of phase 274 (CLOSE-03). Every observable is matched
# by compare.sh to ALLOWLIST.md.
#
# It reads no secret value. Values that must be shown equal are hashed (sha256) inside the database
# or here; a key is named, never printed. The inputs that are not flags come from the environment:
#   SNAPSHOT_PUBLISHABLE_KEY  the stack's publishable key, sent as the frontend sends it (required
#                             unless --db-only; never written)
#   SNAPSHOT_ADMIN_EMAIL      the admin's address for the recovery mail (required unless --db-only;
#                             written only as its sha256)
#   SNAPSHOT_API_URL          default http://127.0.0.1:54321
#   SNAPSHOT_MAILPIT_URL      default http://127.0.0.1:54324
#   SNAPSHOT_EDGE_CONTAINER   default supabase_edge_runtime_openvaa-local
#
# Exits non-zero on any connection failure (database, frontend, API, Mailpit, docker).
set -euo pipefail

usage() {
  echo "usage: $0 <label> --db-url <url> --project-id <uuid> [--origin <url>] [--other-locale <code>] [--db-only]" >&2
  exit 2
}

[ $# -ge 1 ] || usage
LABEL=$1
shift
DB_URL=''
PID=''
ORIGIN='http://localhost:5173'
OTHER_LOCALE='fi'
DB_ONLY=0
while [ $# -gt 0 ]; do
  case $1 in
    --db-url) DB_URL=${2:?}; shift 2 ;;
    --project-id) PID=${2:?}; shift 2 ;;
    --origin) ORIGIN=${2:?}; shift 2 ;;
    --other-locale) OTHER_LOCALE=${2:?}; shift 2 ;;
    --db-only) DB_ONLY=1; shift ;;
    *) usage ;;
  esac
done
[ -n "$DB_URL" ] && [ -n "$PID" ] || usage
[[ $LABEL =~ ^[a-z0-9][a-z0-9-]*$ ]] || { echo "label must be lower-case letters, digits and hyphens" >&2; exit 2; }
[[ $PID =~ ^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$ ]] || { echo "--project-id must be a lower-case uuid" >&2; exit 2; }

API_URL=${SNAPSHOT_API_URL:-http://127.0.0.1:54321}
MAILPIT_URL=${SNAPSHOT_MAILPIT_URL:-http://127.0.0.1:54324}
EDGE_CONTAINER=${SNAPSHOT_EDGE_CONTAINER:-supabase_edge_runtime_openvaa-local}

HERE=$(cd "$(dirname "$0")" && pwd)
OUT="$HERE/$LABEL"
if [ -e "$OUT" ] && [ -n "$(ls -A "$OUT" 2>/dev/null)" ]; then
  echo "$OUT exists and is not empty; refusing to overwrite a snapshot" >&2
  exit 2
fi
mkdir -p "$OUT"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

sha() { printf '%s' "$1" | sha256sum | cut -d' ' -f1; }

# psql with the connection on the command line is the URL of a local stack, whose password is the
# CLI's published default; the project id is passed as a variable.
# The SQL is the last argument, sent on standard input so that psql interpolates :'pid'.
q() {
  local sql=${!#}
  printf '%s\n' "$sql" | psql "$DB_URL" -X -A -t -q -v ON_ERROR_STOP=1 -v pid="$PID" "${@:1:$#-1}" -f -
}

q 'SELECT 1' >/dev/null || { echo "database unreachable" >&2; exit 1; }
[ "$(q "SELECT count(*) FROM public.projects WHERE id = :'pid'")" = 1 ] \
  || { echo "project $PID not found" >&2; exit 1; }

has_column() { [ "$(q "SELECT count(*) FROM information_schema.columns WHERE table_schema = '$1' AND table_name = '$2' AND column_name = '$3'")" = 1 ]; }
has_table() { [ "$(q "SELECT count(*) FROM information_schema.tables WHERE table_schema = '$1' AND table_name = '$2'")" = 1 ]; }

########################################################################
# Database (every file scoped to the project, or to the one-row tables)
########################################################################

q "SELECT version FROM supabase_migrations.schema_migrations ORDER BY version" > "$OUT/migrations.txt"

if has_table public project_domains; then
  echo present > "$OUT/project-domains-table.txt"
  q "SELECT count(*) FROM public.project_domains" > "$OUT/project-domains-count.txt"
else
  echo absent > "$OUT/project-domains-table.txt"
  echo 0 > "$OUT/project-domains-count.txt"
fi

# v2.21's columns of public.projects (base schema/100-tenancy.sql:16-27).
q "SELECT jsonb_pretty(jsonb_build_object(
  'id', id, 'account_id', account_id, 'name', name, 'default_locale', default_locale,
  'open_for_voters', open_for_voters, 'created_at', created_at, 'updated_at', updated_at))
  FROM public.projects WHERE id = :'pid'" > "$OUT/project.json"

# The columns 00038 and 00041 add to public.projects, when they exist (ALLOWLIST A9).
added='{}'
for c in status locales features; do
  if has_column public projects "$c"; then
    v=$(q "SELECT to_jsonb($c)::text FROM public.projects WHERE id = :'pid'")
    added=$(jq -c --arg k "$c" --argjson v "${v:-null}" '. + {($k): $v}' <<<"$added")
  fi
done
jq -S . <<<"$added" > "$OUT/project-added.json"

q "SELECT jsonb_pretty(to_jsonb(s) - 'id' || jsonb_build_object('id', s.id))
  FROM public.app_settings s WHERE s.project_id = :'pid'" > "$OUT/app-settings.json"

# v2.21's columns of private.deployment_settings (base schema/109-deployment-settings.sql).
q "SELECT jsonb_pretty(jsonb_build_object('singleton', singleton, 'behind_cloudflare', behind_cloudflare,
  'access_caller_max', access_caller_max)) FROM private.deployment_settings" > "$OUT/deployment-settings.json"

added='{}'
for c in tenant_zone reserved_subdomains default_served_entity_types default_features; do
  if has_column private deployment_settings "$c"; then
    v=$(q "SELECT to_jsonb($c)::text FROM private.deployment_settings")
    added=$(jq -c --arg k "$c" --argjson v "${v:-null}" '. + {($k): $v}' <<<"$added")
  fi
done
jq -S . <<<"$added" > "$OUT/deployment-settings-added.json"

# Key and sha256 of the value; the value never leaves the database.
q -F ' ' "SELECT key, encode(sha256(convert_to(value, 'UTF8')), 'hex') FROM public.storage_config ORDER BY key" \
  > "$OUT/storage-config.txt"

q "SELECT jsonb_pretty(public.get_public_app_settings(:'pid'))" > "$OUT/public-app-settings.json"

# An address in adminContact is written as its sha256 only.
q "SELECT public.account_access_mail_settings(:'pid')::text" > "$WORK/mail-settings.raw"
contact=$(jq -r 'if (.adminContact | type) == "object" then (.adminContact.email // "") else "" end' "$WORK/mail-settings.raw")
if [ -n "$contact" ]; then
  jq -S --arg h "sha256:$(sha "$contact")" '.adminContact.email = $h' "$WORK/mail-settings.raw" > "$OUT/mail-settings.json"
else
  jq -S . "$WORK/mail-settings.raw" > "$OUT/mail-settings.json"
fi
unset contact

# The project's users: holders of a grant on the project or on one of its entities. The address
# only as its sha256; the six columns seed.sql:224-231 sets, as NULL or not.
q -F $'\t' "
  WITH members AS (
    SELECT g.user_id FROM public.grants g WHERE g.scope = 'project' AND g.target_id = :'pid'
    UNION
    SELECT g.user_id FROM public.grants g JOIN public.candidates c ON c.id = g.target_id
      WHERE g.scope = 'entity' AND c.project_id = :'pid'
    UNION
    SELECT g.user_id FROM public.grants g JOIN public.organizations o ON o.id = g.target_id
      WHERE g.scope = 'entity' AND o.project_id = :'pid'
  )
  SELECT u.id,
    encode(sha256(convert_to(coalesce(u.email, ''), 'UTF8')), 'hex'),
    CASE WHEN u.email_confirmed_at IS NULL THEN 'unconfirmed' ELSE 'confirmed' END,
    CASE WHEN u.email_change IS NULL THEN 'null' ELSE 'set' END,
    CASE WHEN u.email_change_token_new IS NULL THEN 'null' ELSE 'set' END,
    CASE WHEN u.email_change_token_current IS NULL THEN 'null' ELSE 'set' END,
    CASE WHEN u.phone_change IS NULL THEN 'null' ELSE 'set' END,
    CASE WHEN u.phone_change_token IS NULL THEN 'null' ELSE 'set' END,
    CASE WHEN u.reauthentication_token IS NULL THEN 'null' ELSE 'set' END
  FROM auth.users u JOIN members m ON m.user_id = u.id ORDER BY u.id" > "$WORK/users.tsv"
{
  printf 'id\temail_sha256\temail_confirmed\temail_change\temail_change_token_new\temail_change_token_current\tphone_change\tphone_change_token\treauthentication_token\n'
  cat "$WORK/users.tsv"
} > "$OUT/auth-users.tsv"

# Row counts of every public table with a project_id column, for this project.
: > "$OUT/row-counts.txt"
while read -r t; do
  [ -n "$t" ] || continue
  printf '%s %s\n' "$t" "$(q "SELECT count(*) FROM public.\"$t\" WHERE project_id = :'pid'")" >> "$OUT/row-counts.txt"
done < <(q "SELECT c.table_name FROM information_schema.columns c JOIN information_schema.tables t
  ON t.table_schema = c.table_schema AND t.table_name = c.table_name AND t.table_type = 'BASE TABLE'
  WHERE c.table_schema = 'public' AND c.column_name = 'project_id' ORDER BY c.table_name")

if [ "$DB_ONLY" = 1 ]; then
  echo "snapshot $LABEL written (database only) to $OUT"
  exit 0
fi

########################################################################
# HTTP: the frontend
########################################################################

: "${SNAPSHOT_PUBLISHABLE_KEY:?SNAPSHOT_PUBLISHABLE_KEY must be set (never printed)}"
: "${SNAPSHOT_ADMIN_EMAIL:?SNAPSHOT_ADMIN_EMAIL must be set (written as its sha256 only)}"

DEFAULT_LOCALE=$(q "SELECT default_locale FROM public.projects WHERE id = :'pid'")
ORIGIN_HOSTPORT=${ORIGIN#*://}
ORIGIN_PORT=${ORIGIN_HOSTPORT##*:}

attr() { # attr <file> <tag-regex> <attribute>: the attribute's value on the first matching tag, or empty
  grep -o -m1 -E "<$2[^>]*>" "$1" | grep -o -E " $3=\"[^\"]*\"" | head -1 | sed -E "s/^ $3=\"(.*)\"$/\1/" || true
}

count() { # count <fixed string> <file>: occurrences
  { grep -o -F "$1" "$2" || true; } | wc -l | tr -d ' '
}

fetch() { # fetch <path> [host]
  local path=$1 host=${2:-} body="$WORK/body" headers="$WORK/headers" url resolve=()
  if [ -n "$host" ]; then
    url="http://$host:$ORIGIN_PORT$path"
    resolve=(--resolve "$host:$ORIGIN_PORT:127.0.0.1")
  else
    url="$ORIGIN$path"
  fi
  : > "$body"; : > "$headers"
  local status
  status=$(curl -sS --max-time 60 "${resolve[@]}" -o "$body" -D "$headers" -w '%{http_code}' "$url") \
    || { echo "frontend unreachable: $url" >&2; exit 1; }
  [ "$status" != 000 ] || { echo "frontend unreachable: $url" >&2; exit 1; }
  local location title mailto contact form
  location=$(grep -i -m1 '^location:' "$headers" | sed -E 's/^[Ll]ocation: *//' | tr -d '\r' || true)
  title=$(tr '\n' ' ' < "$body" | grep -o -m1 -E '<title[^>]*>[^<]*</title>' | head -1 | sed -E 's/<[^>]*>//g; s/^ +| +$//g' || true)
  mailto=$(count 'href="mailto:' "$body")
  contact=$(count 'data-testid="contestant-contact-support"' "$body")
  form=$(count 'data-testid="support-form"' "$body")
  printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' \
    "$path" "${host:-origin}" "$status" "$location" \
    "$(attr "$body" body data-project-id)" "$(attr "$body" html lang)" \
    "$(attr "$body" html data-default-locale)" "$(attr "$body" html data-locales)" \
    "$title" "$mailto" "$contact" "$form"
}

{
  printf 'path\thost\tstatus\tlocation\tdata_project_id\tlang\tdata_default_locale\tdata_locales\ttitle\tmailto\tcontact_support\tsupport_form\n'
  for p in / /elections /about /info /privacy /contestant/login /contestant/help /admin/login /api/health \
    "/$DEFAULT_LOCALE/" "/$OTHER_LOCALE/"; do
    fetch "$p"
  done
  fetch / anything.localhost
} > "$OUT/http.tsv"

########################################################################
# Functions
########################################################################

fn_status() { # fn_status <name> <body> [publishable]
  local extra=()
  if [ "${3:-}" = publishable ]; then
    extra=(-H "apikey: $SNAPSHOT_PUBLISHABLE_KEY" -H "Authorization: Bearer $SNAPSHOT_PUBLISHABLE_KEY")
  fi
  local s
  s=$(curl -sS --max-time 60 -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' \
    "${extra[@]}" --data "$2" "$API_URL/functions/v1/$1") || { echo "API unreachable" >&2; exit 1; }
  [ "$s" != 000 ] || { echo "API unreachable" >&2; exit 1; }
  echo "$s"
}

{
  printf 'function\trequest\tstatus\n'
  printf 'support-notify\tunauthenticated POST {}\t%s\n' "$(fn_status support-notify '{}')"
  printf 'account-access\tPOST empty body, publishable key\t%s\n' "$(fn_status account-access '' publishable)"
} > "$OUT/functions.tsv"

########################################################################
# One account-access recovery for the admin, as the frontend asks it
########################################################################

curl -sS --max-time 30 -o /dev/null -X DELETE "$MAILPIT_URL/api/v1/messages" || { echo "Mailpit unreachable" >&2; exit 1; }
docker inspect "$EDGE_CONTAINER" >/dev/null || { echo "edge container $EDGE_CONTAINER not found" >&2; exit 1; }
# A clear second between the calls above and the window the log is read from.
sleep 2
SINCE=$(date -u +%Y-%m-%dT%H:%M:%SZ)
sleep 1
REQ_BODY=$(jq -cn --arg email "$SNAPSHOT_ADMIN_EMAIL" --arg pid "$PID" --arg locale "$DEFAULT_LOCALE" \
  '{email: $email, locale: $locale, app: "admin", operation: "request-recovery", project_id: $pid}')
REQ_STATUS=$(fn_status account-access "$REQ_BODY" publishable)
REQUESTED_AT=$(date -u +%Y-%m-%dT%H:%M:%SZ)

messages=0
for _ in $(seq 60); do
  messages=$(curl -sS --max-time 10 "$MAILPIT_URL/api/v1/messages" | jq '.messages | length') \
    || { echo "Mailpit unreachable" >&2; exit 1; }
  [ "$messages" -ge 1 ] && break
  sleep 1
done
# Let the background work finish writing its log lines.
sleep 5

if [ "$messages" -ge 1 ]; then
  id=$(curl -sS --max-time 10 "$MAILPIT_URL/api/v1/messages" | jq -r '.messages[0].ID')
  curl -sS --max-time 10 "$MAILPIT_URL/api/v1/message/$id" > "$WORK/message.json"
  link=$( (jq -r '.Text // ""' "$WORK/message.json"; jq -r '.HTML // ""' "$WORK/message.json") \
    | grep -o -m1 -E 'https?://[^" <>)]*auth/confirm[^" <>)]*' | head -1 | sed 's/&amp;/\&/g' || true)
  link_origin=$(sed -E 's#^(https?://[^/]*).*#\1#' <<<"$link")
  link_path=$(sed -E 's#^https?://[^/]*([^?]*).*#\1#' <<<"$link")
  link_params=$(sed -E 's#^[^?]*\??##' <<<"$link" | tr '&' '\n' | sed 's/=.*//' | grep -v '^$' | paste -sd, - || true)
  from_name=$(jq -r '.From.Name // ""' "$WORK/message.json")
  reply_count=$(jq '(.ReplyTo // []) | length' "$WORK/message.json")
  reply_domain=$(jq -r '((.ReplyTo // [])[0].Address // "") | split("@") | .[1] // ""' "$WORK/message.json")
else
  link_origin=''; link_path=''; link_params=''; from_name=''; reply_count=0; reply_domain=''
fi
jq -S -n --arg rs "$REQ_STATUS" --argjson m "$messages" --arg lo "$link_origin" --arg lp "$link_path" \
  --arg lq "$link_params" --arg fn "$from_name" --argjson rc "$reply_count" --arg rd "$reply_domain" \
  --arg to "$(sha "$SNAPSHOT_ADMIN_EMAIL")" \
  '{request_status: $rs, messages: $m, to_sha256: $to, link_origin: $lo, link_path: $lp, link_params: $lq,
    from_name: $fn, reply_to_present: ($rc > 0), reply_to_domain: $rd}' > "$OUT/mail.json"
printf '%s\n' "$REQUESTED_AT" > "$WORK/requested-at"

# The recovery's log lines: their form only. A JSON line gives its level, keys, `fn`, `msg` and,
# for a `call` line, `project`; a text line gives its level and its leading bracketed tag.
docker logs --since "$SINCE" "$EDGE_CONTAINER" 2>&1 | tr -d '\r' \
  | grep -E '^\[(Info|Error|Warn|Debug|Log)\] ' > "$WORK/edge.log" || true
: > "$WORK/edge-form.txt"
while IFS= read -r line; do
  level=$(sed -E 's/^\[([A-Za-z]+)\] .*/\1/' <<<"$line")
  rest=${line#*] }
  if jq -e 'type == "object"' >/dev/null 2>&1 <<<"$rest"; then
    jq -r --arg level "$level" '"\($level)\tjson\tkeys=\(keys | join(","))\tfn=\(.fn // "")\tmsg=\(.msg // "")\tproject=\(if .msg == "call" then (.project // "") else "" end)"' <<<"$rest" >> "$WORK/edge-form.txt"
  else
    tag=$(grep -o -m1 -E '^\[[A-Za-z0-9_.-]+\]' <<<"$rest" || true)
    printf '%s\ttext\ttag=%s\n' "$level" "${tag:-none}" >> "$WORK/edge-form.txt"
  fi
done < "$WORK/edge.log"
sort -u "$WORK/edge-form.txt" > "$OUT/edge-log.txt"

echo "snapshot $LABEL written to $OUT (recovery requested at $REQUESTED_AT; mails: $messages)"
