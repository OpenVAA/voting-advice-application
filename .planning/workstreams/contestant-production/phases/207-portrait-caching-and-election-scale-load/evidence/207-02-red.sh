#!/usr/bin/env bash
# Red step of 207-02: plan 01's rendition URL builder (storageUrl.ts, Task 1) reverse-applied, then the voter-portrait-cache project. Without the thumbnail format Avatar requests the originals under /storage/v1/object/public/.
cd "$(git rev-parse --show-toplevel)" || exit 2
FIRST=ba3b0cd60
F=(apps/frontend/src/lib/api/adapters/supabase/utils/storageUrl.ts)
trap 'git restore --source=HEAD --worktree -- "${F[@]}"; git status --short -- apps' EXIT
git diff "$FIRST^" HEAD -- "${F[@]}" | git apply -R || exit 2
git status --short -- apps | head -20
bash tests/e2e-runs/209-db-check.sh || exit 2
tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/${RED_DIR:-207-02-red} --no-db-reset --no-watch --project voter-portrait-cache
