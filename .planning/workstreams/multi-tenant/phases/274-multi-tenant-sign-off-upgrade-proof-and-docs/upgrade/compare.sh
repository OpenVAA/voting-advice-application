#!/usr/bin/env bash
# compare.sh <before dir> <after dir>
#
# Compares two snapshots written by snapshot.sh and matches each difference to an item of
# ALLOWLIST.md. Prints one line per observable: `SAME <file>`, `<A-id> <file> <detail>` for an
# allowlisted difference, `UNLISTED <file> <detail>` for any other. The `*-added.json` files are
# checked against A9's expected values; a mismatch is printed `UNLISTED`.
# Exits 1 on any UNLISTED line, 0 otherwise. When one snapshot was written with --db-only, the
# HTTP, function, mail and log files are skipped (`SKIP`).
set -euo pipefail

[ $# -eq 2 ] || { echo "usage: $0 <before dir> <after dir>" >&2; exit 2; }
B=$1
A=$2
[ -d "$B" ] && [ -d "$A" ] || { echo "both arguments must be snapshot directories" >&2; exit 2; }

unlisted=0
say() { printf '%s\n' "$*"; }
bad() { unlisted=1; say "UNLISTED $*"; }

# A9's expected values (ALLOWLIST.md § A9).
A9_PROJECT='{"features":null,"locales":null,"status":"active"}'
A9_DEPLOYMENT='{"default_features":["llm"],"default_served_entity_types":{"candidate":{"registrationModes":[]}},"reserved_subdomains":[],"tenant_zone":null}'
# A13: the migrations the upgrade adds.
A13_ADDED=$'00038\n00039\n00040\n00041\n00042\n00043\n00044\n00045\n00046'
# A10: the keys each published settings function adds, each null for a project that set nothing.
A10_PUBLIC='[["analytics","enabled"],["analytics","consentMode"],["analytics","visitIdMode"]]'
A10_MAIL='[["locales"],["senderName"],["adminContact"]]'
# A9: tables the migrations add that carry a project_id (row-counts.txt), each with 0 rows here.
A9_TABLES='project_domains support_tickets'

DB_FILES='migrations.txt project-domains-table.txt project-domains-count.txt project.json project-added.json app-settings.json deployment-settings.json deployment-settings-added.json storage-config.txt public-app-settings.json mail-settings.json auth-users.tsv row-counts.txt'
WEB_FILES='http.tsv functions.tsv mail.json edge-log.txt'

skip_web=0
if [ ! -f "$B/http.tsv" ] || [ ! -f "$A/http.tsv" ]; then skip_web=1; fi

compare_added() { # <file> <expected json>
  local f=$1 exp=$2 b a
  b=$(jq -cS . "$B/$f")
  a=$(jq -cS . "$A/$f")
  if [ "$b" = "$a" ]; then
    if [ "$a" = "$(jq -cS . <<<"$exp")" ] || [ "$a" = '{}' ]; then say "SAME $f"; else bad "$f equal on both sides but not A9's value: $a"; fi
    return
  fi
  if { [ "$b" = '{}' ] || [ "$b" = "$(jq -cS . <<<"$exp")" ]; } && [ "$a" = "$(jq -cS . <<<"$exp")" ]; then
    say "A9 $f after = $a (A9's expected value)"
  else
    bad "$f before=$b after=$a expected=$(jq -cS . <<<"$exp")"
  fi
}

compare_function_keys() { # <file> <id> <paths json>
  local f=$1 id=$2 paths=$3 ok
  ok=$(jq -n --slurpfile b "$B/$f" --slurpfile a "$A/$f" --argjson p "$paths" '
    ($b[0]) as $b | ($a[0]) as $a
    | ([$p[] | . as $q | select(($b | getpath($q)) != null or ($b | try (getpath($q[:-1]) | has($q[-1])) catch false))] | length) as $pre
    | ($a | delpaths($p)) == ($b | delpaths($p))
      and ([$p[] | . as $q | ($a | getpath($q))] | all(. == null))
      and ([$p[] | . as $q | ($a | try (getpath($q[:-1]) | has($q[-1])) catch false)] | all)
      and $pre == 0')
  if [ "$ok" = true ]; then
    say "$id $f adds $(jq -c '[.[] | join(".")]' <<<"$paths") = null; every other key unchanged"
  else
    bad "$f differs beyond $id's added keys"
  fi
}

for f in $DB_FILES; do
  if [ ! -f "$B/$f" ] || [ ! -f "$A/$f" ]; then bad "$f missing from one snapshot"; continue; fi
  case $f in
    project-added.json) compare_added "$f" "$A9_PROJECT"; continue ;;
    deployment-settings-added.json) compare_added "$f" "$A9_DEPLOYMENT"; continue ;;
    project-domains-count.txt)
      b=$(tr -d ' \n' < "$B/$f"); a=$(tr -d ' \n' < "$A/$f")
      if [ "$b" = 0 ] && [ "$a" = 0 ]; then say "SAME $f (0 rows)"; else bad "$f before=$b after=$a (must be 0)"; fi
      continue ;;
  esac
  if cmp -s "$B/$f" "$A/$f"; then say "SAME $f"; continue; fi
  case $f in
    migrations.txt)
      nb=$(wc -l < "$B/$f")
      if [ "$(head -n "$nb" "$A/$f")" = "$(cat "$B/$f")" ] && [ "$(tail -n +"$((nb + 1))" "$A/$f")" = "$A13_ADDED" ]; then
        say "A13 $f $nb -> $(wc -l < "$A/$f"), added exactly 00038-00046"
      else
        bad "$f differs other than by 00038-00046 appended"
      fi ;;
    project-domains-table.txt)
      if [ "$(cat "$B/$f")" = absent ] && [ "$(cat "$A/$f")" = present ]; then say "A9 $f absent -> present"; else bad "$f $(cat "$B/$f") -> $(cat "$A/$f")"; fi ;;
    public-app-settings.json) compare_function_keys "$f" A10 "$A10_PUBLIC" ;;
    mail-settings.json) compare_function_keys "$f" A10 "$A10_MAIL" ;;
    row-counts.txt)
      while IFS= read -r line; do
        case $line in
          '> '*)
            t=$(awk '{print $2}' <<<"$line"); n=$(awk '{print $3}' <<<"$line")
            if ! grep -q -E "^$t " "$B/$f" && [[ " $A9_TABLES " == *" $t "* ]] && [ "$n" = 0 ]; then
              say "A9 $f new table $t with 0 rows"
            else
              bad "$f ${line#> } (before: $(grep -E "^$t " "$B/$f" || echo none))"
            fi ;;
          '< '*)
            t=$(awk '{print $2}' <<<"$line")
            grep -q -E "^$t " "$A/$f" || bad "$f ${line#< } gone after" ;;
        esac
      done < <(diff "$B/$f" "$A/$f" || true) ;;
    *) bad "$f differs (no item allows a change; A11)" ;;
  esac
done

if [ "$skip_web" = 1 ]; then
  for f in $WEB_FILES; do say "SKIP $f (a --db-only snapshot)"; done
else
  # http.tsv, column by column, rows keyed by path and host.
  f=http.tsv
  if cmp -s "$B/$f" "$A/$f"; then
    say "SAME $f"
  else
    header=$(head -1 "$A/$f")
    [ "$header" = "$(head -1 "$B/$f")" ] || bad "$f header differs"
    # Fields are split on US (0x1f), not on tab: a tab IFS would merge empty fields.
    US=$'\x1f'
    IFS=$US read -r -a cols <<<"$(tr '\t' "$US" <<<"$header")"
    default_locale_row=$(awk -F'\t' 'NR > 1 && $1 ~ /^\/[a-z][a-z]\/$/ {print $1; exit}' "$B/$f")
    while IFS=$US read -r -a brow; do
      key="${brow[0]}"$'\t'"${brow[1]}"
      arow_line=$(awk -F'\t' -v p="${brow[0]}" -v h="${brow[1]}" 'NR > 1 && $1 == p && $2 == h' "$A/$f")
      if [ -z "$arow_line" ]; then bad "$f row ${brow[0]} ${brow[1]} missing after"; continue; fi
      IFS=$US read -r -a arow <<<"$(tr '\t' "$US" <<<"$arow_line")"
      for i in "${!cols[@]}"; do
        c=${cols[$i]}; bv=${brow[$i]:-}; av=${arow[$i]:-}
        [ "$bv" = "$av" ] && continue
        p=${brow[0]}
        if [ "$p" = "$default_locale_row" ] && [ "${arow[2]}" = 307 ] && [ "${arow[3]}" = / ]; then
          say "A2 $f $p $c: '$bv' -> '$av'"
        elif { [ "$c" = data_default_locale ] || [ "$c" = data_locales ]; } && [ -z "$bv" ] && [ -n "$av" ]; then
          say "A12 $f $p (${brow[1]}) $c: '' -> '$av'"
        elif { [ "$c" = mailto ] || [ "$c" = contact_support ] || [ "$c" = support_form ]; } \
          && { [ "$p" = /contestant/help ] || [ "$p" = /contestant/login ] || [ "$p" = /admin/login ]; }; then
          say "A1 $f $p $c: $bv -> $av"
        elif [ "$c" = location ] && [[ "$av" == /* && "$av" != //* ]] && [ "$bv" = "http://localhost:5173$av" ]; then
          # A2a, the operator's amendment of 2026-12-21 (274-UPGRADE-PROOF.md): same target, root-relative.
          say "A2a $f $p (${brow[1]}) $c: '$bv' -> '$av'"
        else
          bad "$f $p (${brow[1]}) $c: '$bv' -> '$av'"
        fi
      done
    done < <(tail -n +2 "$B/$f" | tr '\t' "$US")
    while IFS=$US read -r p h _; do
      awk -F'\t' -v p="$p" -v h="$h" 'NR > 1 && $1 == p && $2 == h {found = 1} END {exit !found}' "$B/$f" \
        || bad "$f row $p $h only after"
    done < <(tail -n +2 "$A/$f" | tr '\t' "$US")
  fi

  f=functions.tsv
  if cmp -s "$B/$f" "$A/$f"; then
    say "SAME $f"
  else
    while IFS=$'\t' read -r name req status; do
      after=$(awk -F'\t' -v n="$name" -v r="$req" 'NR > 1 && $1 == n && $2 == r {print $3}' "$A/$f")
      [ "$after" = "$status" ] && continue
      if [ "$name" = support-notify ] && [ "$after" = 401 ]; then
        say "A14 $f support-notify $status (not served) -> 401 (its own refusal)"
      else
        bad "$f $name ($req) $status -> ${after:-missing}"
      fi
    done < <(tail -n +2 "$B/$f")
  fi

  f=mail.json
  if cmp -s "$B/$f" "$A/$f"; then
    say "SAME $f (A7: From display name, Reply-To and link equal)"
  else
    for k in $(jq -r 'keys[]' "$B/$f" "$A/$f" | sort -u); do
      bv=$(jq -c --arg k "$k" '.[$k]' "$B/$f"); av=$(jq -c --arg k "$k" '.[$k]' "$A/$f")
      [ "$bv" = "$av" ] || bad "$f $k: $bv -> $av (A7 requires equal)"
    done
  fi

  f=edge-log.txt
  if cmp -s "$B/$f" "$A/$f"; then say "SAME $f"; else say "A6 $f the recovery's log lines changed form ($(wc -l < "$B/$f") -> $(wc -l < "$A/$f") distinct line forms)"; fi
fi

if [ "$unlisted" = 1 ]; then
  say "RESULT: UNLISTED differences found"
  exit 1
fi
say "RESULT: every difference is allowlisted"
