#!/usr/bin/env bash
# testid-diff.sh <git-ref> <file>...
#
# For each file, compares the test-id values (data-testid=, any ...TestId= prop and
# testIdPrefix=, quoted or as a {...} expression, compared as text) at <git-ref>
# with those in the working file, and prints `REMOVED <file> <value>` and
# `ADDED <file> <value>`. A file absent at the ref or in the tree counts as empty.
# Always exits 0; the caller judges the output.
set -uo pipefail

if [ "$#" -lt 2 ]; then
  echo "usage: $0 <git-ref> <file>..." >&2
  exit 0
fi
REF="$1"
shift

extract() {
  grep -oE '(data-testid|[A-Za-z]*TestId|testIdPrefix)=("[^"]*"|\{[^}]*\})' | sed -E 's/^[^=]*=//' | LC_ALL=C sort -u
}

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

for FILE in "$@"; do
  git show "$REF:./$FILE" 2>/dev/null | extract > "$TMP/old" || true
  if [ -f "$FILE" ]; then extract < "$FILE" > "$TMP/new" || true; else : > "$TMP/new"; fi
  LC_ALL=C comm -23 "$TMP/old" "$TMP/new" | while IFS= read -r v; do echo "REMOVED $FILE $v"; done
  LC_ALL=C comm -13 "$TMP/old" "$TMP/new" | while IFS= read -r v; do echo "ADDED $FILE $v"; done
done
exit 0
