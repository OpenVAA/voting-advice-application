# Phase 240 full E2E run (`240-full`)

## Expected totals (written before the run)

- Last full run on record: `tests/e2e-runs/v2.19-debt-full`, 1027 passed / 1027, at `36e24477b` (STATE.md § Progress).
- Phase 240 deltas: `admin-contestants` +1 (the `menu:` test, `21c0f1978`). Every other project 0.
- Phase 242 commits in the tree (`27ba377e6`, `9618af11d`, `12255afd2`): their summaries and plan record no change to an E2E spec, fixture, the Playwright config or a dev-seed template, so 0.
- **Expected: 1028 passed, 0 failed, 0 flaky, 0 did not run, skipped as in the last full run (0).**

Command: `flock -o /tmp/claude-0/openvaa-stack.lock tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/240-full --no-db-reset --no-watch`

## Result

- Run dir: `tests/e2e-runs/240-full`; HEAD `173b8b1b5` (contains 240's `21c0f1978`, `bc53df3f1` and 242's `27ba377e6`, `9618af11d`, `12255afd2`). The wrapper's `worktree-status.txt` lists only untracked planning files: no uncommitted code was judged.
- Started 2026-12-12T23:23:43Z, ended 2026-12-13T00:15:17Z (Playwright 51.0 min).
- Wrapper exit 0 (`exit`, `wrapper-exit`); Playwright exit 0; preflight 1 success, 0 failures; stack restore ok.
- No `VOID-host-suspend.txt`.
- `results.json` stats: expected (passed) 1028, unexpected (failed) 0, flaky 0, skipped 0; 1028 of 1028 listed tests ran, so did-not-run 0.
- `admin-contestants`: 47 tests (46 in the last full run, +1 `menu:`).
- Expected 1028 passed = 1027 + 1 (240) + 0 (242): **actual equals expected**.

Verdict: PASS. `240-full` is the new last full run on record.
