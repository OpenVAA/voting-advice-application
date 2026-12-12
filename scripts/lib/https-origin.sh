# shellcheck shell=bash
#
# https-origin.sh -- The one rule for an https origin a script may be aimed at. Sourced, never run.
#
# infra/scripts/relay-refusals.sh and infra/scripts/load-check.sh accept a remote target only through `confirmed_target`, which applies this rule and the confirmation that goes with it.
#
# A strict https origin is `https://<host>[:<port>]` with one optional trailing `/` and nothing else:
#   - the host is one or more dot-separated labels, each 1 to 63 characters of a-z, 0-9 and `-`, neither starting nor ending with `-`, the whole host at most 253 characters (a dotted IPv4 address has this shape);
#   - the port is a number from 1 to 65535 with no leading zero, and not 443.
# So user info, a path, a query, a fragment, whitespace, an uppercase letter, a trailing dot, a bracketed IPv6 host and the ports 0, 443 and above 65535 are refused. The callers compare origins as strings, while a URL parser lowercases the host and drops the default port; one spelling per origin keeps those comparisons in agreement.

# $1 = the value. Prints the origin without its trailing `/` and returns 0 when the value is a strict https origin; prints nothing and returns 1 otherwise.
https_origin() {
  local LC_ALL=C
  local value="$1" origin host port
  local label='[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?'
  local origin_re="^(https://(${label}(\\.${label})*)(:([1-9][0-9]{0,4}))?)/?\$"
  [[ "$value" =~ $origin_re ]] || return 1
  origin="${BASH_REMATCH[1]}"
  host="${BASH_REMATCH[2]}"
  port="${BASH_REMATCH[7]}"
  [ "${#host}" -le 253 ] || return 1
  if [ -n "$port" ] && { [ "$port" -gt 65535 ] || [ "$port" -eq 443 ]; }; then
    return 1
  fi
  printf '%s\n' "$origin"
}

# $1 = the base URL, $2 = the confirmation (empty when none was given), $3 = the regex of the local origins the caller admits, $4 = those origins in words, for the refusal.
# A local base passes when the confirmation is empty or equal to it, and is printed unchanged. An https origin needs a confirmation equal to the base as given, character for character, and is printed without its trailing `/`. Anything else, and a confirmation that fails, ends in `usage_error` from scripts/lib/cli.sh, which the caller sources.
confirmed_target() {
  local base="$1" confirm="$2" local_re="$3" local_description="$4" origin
  if [[ "$base" =~ $local_re ]]; then
    [ -z "$confirm" ] || [ "$confirm" = "$base" ] || usage_error "--confirm-target is not the base URL"
    printf '%s\n' "$base"
  elif origin="$(https_origin "$base")"; then
    [ -n "$confirm" ] || usage_error "an https:// base URL needs --confirm-target repeating it"
    [ "$confirm" = "$base" ] || usage_error "--confirm-target is not the base URL"
    printf '%s\n' "$origin"
  else
    usage_error "--base-url must be an https:// origin, https://<host>[:<port>] with a lowercase host and no user info, path, query or fragment, or $local_description"
  fi
}
