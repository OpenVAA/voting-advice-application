#!/usr/bin/env bash
# Red step of 206-12: the old `role="button"` planted back on the Button only for the named controls of one red run, so every other Button keeps its role per element and the projects of the closure stay green.
#
# Usage: bash tests/e2e-runs/206-12-red.sh <run-dir> <project> <grep> <target> [<target> ...]
# A target is `text:<the en text>`, `testid:<data-testid>` or `icon:<icon name>`; the plant gives `role="button"` to a Button whose effective text, test id or icon matches one.
cd "$(git rev-parse --show-toplevel)" || exit 2
RUN_DIR="$1"; PROJECT="$2"; GREP="$3"; shift 3
[ -n "$RUN_DIR" ] && [ -n "$PROJECT" ] && [ -n "$GREP" ] && [ "$#" -ge 1 ] || { echo 'usage: 206-12-red.sh <run-dir> <project> <grep> <target>...' >&2; exit 2; }
F=apps/frontend/src/lib/components/button/Button.svelte
SAVE="$(mktemp -d)"
cp "$F" "$SAVE/Button.svelte" || exit 2
trap 'cp "$SAVE/Button.svelte" "$F"; rm -rf "$SAVE"; echo "restored; tree:"; git status --porcelain -- apps packages tests' EXIT
python3 - "$F" "$@" <<'PY' || exit 2
import json, sys
path, targets = sys.argv[1], sys.argv[2:]
text = open(path).read()
script_anchor = '<script lang="ts">\n'
role_anchor = 'role={elementRole}'
assert text.count(script_anchor) == 1, 'the script anchor must occur exactly once'
assert text.count(role_anchor) == 1, 'the role anchor must occur exactly once'
text = text.replace(script_anchor, script_anchor + '  const PLANT_TARGETS: Array<string> = ' + json.dumps(targets) + ';\n')
text = text.replace(
    role_anchor,
    "role={PLANT_TARGETS.includes(`text:${effectiveText}`) || PLANT_TARGETS.includes(`testid:${restProps['data-testid']}`) || PLANT_TARGETS.includes(`icon:${icon}`) ? 'button' : elementRole}",
)
open(path, 'w').write(text)
PY
git diff -- "$F"
bash tests/e2e-runs/206-db-check.sh || exit 2
tests/scripts/e2e-run.sh --run-dir "$RUN_DIR" --no-db-reset --no-watch --project "$PROJECT" --grep "$GREP"
STATUS=$?
node tests/scripts/e2e-evidence.mjs "$RUN_DIR"
exit $STATUS
