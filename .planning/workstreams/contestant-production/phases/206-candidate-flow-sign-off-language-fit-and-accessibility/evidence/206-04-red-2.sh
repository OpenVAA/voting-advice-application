#!/usr/bin/env bash
# Red step of 206-04: the clip plant in pageGeometry.expectNothingClipped (main clips horizontally, no text of main or an open dialog wraps), applied only in the contestant-identity-provider project so the projects of its closure stay unplanted and green, then the fi and sv 320 px tests of contestant-identity-provider. The plant changes the measured page, not the measuring code, and is applied only when the clip step runs, after the page-width step has passed.
cd "$(git rev-parse --show-toplevel)" || exit 2
F=tests/tests/fixtures/shared/pageGeometry.fixture.ts
SAVE="$(mktemp -d)"
cp "$F" "$SAVE/pageGeometry.fixture.ts" || exit 2
trap 'cp "$SAVE/pageGeometry.fixture.ts" "$F"; rm -rf "$SAVE"; git status --porcelain -- apps packages tests' EXIT
python3 - "$F" <<'PY' || exit 2
import sys
path = sys.argv[1]
text = open(path).read()
old_import = "import { expect } from '@playwright/test';\n"
old = "    async expectNothingClipped(): Promise<void> {\n"
new = old + "      if (test.info().project.name === 'contestant-identity-provider') await page.addStyleTag({ content: 'main { overflow-x: hidden !important; } main *, dialog[open] * { white-space: nowrap !important; }' });\n"
assert text.count(old) == 1, 'the planted anchor must occur exactly once'
assert text.count(old_import) == 1, 'the import anchor must occur exactly once'
text = text.replace(old_import, "import { expect, test } from '@playwright/test';\n").replace(old, new)
open(path, 'w').write(text)
PY
git diff --stat -- "$F"
bash tests/e2e-runs/206-db-check.sh || exit 2
tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/206-04-red-2 --no-db-reset --no-watch --project contestant-identity-provider --grep "phone 320 in"
