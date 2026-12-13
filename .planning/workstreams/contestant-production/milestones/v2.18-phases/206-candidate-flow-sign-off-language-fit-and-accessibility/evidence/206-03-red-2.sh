#!/usr/bin/env bash
# Second red step of 206-03, for the tests the first plant left green: the clip plant with letter-spacing widened to 0.5em in pageGeometry.expectNothingClipped (main clips horizontally, no text of main or an open dialog wraps), then contestant-entry-phone. The plant changes the measured page, not the measuring code, and is applied only when the clip step runs, after the page-width step has passed.
cd "$(git rev-parse --show-toplevel)" || exit 2
F=tests/tests/fixtures/shared/pageGeometry.fixture.ts
SAVE="$(mktemp -d)"
cp "$F" "$SAVE/pageGeometry.fixture.ts" || exit 2
trap 'cp "$SAVE/pageGeometry.fixture.ts" "$F"; rm -rf "$SAVE"; git status --porcelain -- apps packages tests' EXIT
python3 - "$F" <<'PY' || exit 2
import sys
path = sys.argv[1]
text = open(path).read()
old = "    async expectNothingClipped(): Promise<void> {\n"
new = old + "      await page.addStyleTag({ content: 'main { overflow-x: hidden !important; } main *, dialog[open] * { white-space: nowrap !important; letter-spacing: 0.5em !important; }' });\n"
assert text.count(old) == 1, 'the planted anchor must occur exactly once'
open(path, 'w').write(text.replace(old, new))
PY
git diff --stat -- "$F"
bash tests/e2e-runs/206-db-check.sh || exit 2
tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/206-03-red-2 --no-db-reset --no-watch --project contestant-entry-phone --grep "the login screen|the sign-in screen|the password-reset page"
