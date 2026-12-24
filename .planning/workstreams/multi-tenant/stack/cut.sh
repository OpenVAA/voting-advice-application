#!/usr/bin/env bash
# cut.sh <base> <target> <outfile>: builds rename commit + every slice as unreferenced commits.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
D=${STACK_TMP:?a scratch directory}; SRC=.claude/skills/ship-review-stack/sources
BASE=$(git rev-parse "$1"); export TARGET; TARGET=$(git rev-parse "$2"); OUT=$3; : > "$OUT"
export GIT_INDEX_FILE=$D/idx; rm -f "$GIT_INDEX_FILE"; git read-tree "$BASE"
git ls-tree -r -z "$BASE" -- 'apps/frontend/src/routes/admin/(protected)' > $D/old.z
git ls-tree -r -z --name-only "$TARGET" -- 'apps/frontend/src/routes/admin/[[project=uuid]]' > $D/new.z
python3 -I - $D/old.z $D/new.z $D/unmoved.txt <<'P' | git update-index -z --index-info
import sys
old=[x for x in open(sys.argv[1],'rb').read().split(b'\0') if x]
new=set(x for x in open(sys.argv[2],'rb').read().split(b'\0') if x)
o=sys.stdout.buffer; un=open(sys.argv[3],'wb'); n=0
A=b'apps/frontend/src/routes/admin/(protected)/'; B=b'apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/'
for r in old:
    m,p=r.split(b'\t',1); mode,_,oid=m.split(); q=B+p[len(A):]
    if q not in new: un.write(p+b'\n'); continue
    o.write(b'0 '+b'0'*40+b'\t'+p+b'\0'+mode+b' '+oid+b'\t'+q+b'\0'); n+=1
sys.stderr.write('moved=%d\n'%n)
P
MSG_TAIL=$'\n\nCo-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_011oCVHX7M8xWqzMjcRMZokv'
TIP=$(git commit-tree "$(git write-tree)" -p "$BASE" -m "refactor: move the Admin App's pages under an optional project segment, no other change$MSG_TAIL")
printf '01\tadmin-route-move\t%s\n' "$TIP" >> "$OUT"
while IFS= read -r line; do
  case "$line" in ''|'#'*) continue;; esac
  F=(); while IFS= read -r x; do F+=("$x"); done < <(printf '%s\n' "$line" | tr '\t' '\n')
  id=${F[0]}; br=${F[1]}; sub=${F[2]}
  export PARENT=$TIP; printf '%s %s ' "$id" "$br" >&2
  TIP=$(bash $SRC/build-slice.sh "$sub$MSG_TAIL" "${F[@]:3}")
  [ "$TIP" = "$PARENT" ] || printf '%s\t%s\t%s\n' "$id" "$br" "$TIP" >> "$OUT"
done < .planning/workstreams/multi-tenant/stack/partition.tsv
unset GIT_INDEX_FILE; bash $SRC/verify-identity.sh "$TARGET" "$TIP"
