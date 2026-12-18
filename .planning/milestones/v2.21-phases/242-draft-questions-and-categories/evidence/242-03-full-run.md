# 242-03 — the phase's full E2E run `242-full`

## Expected total, written before the run

- Last full run on record: `tests/e2e-runs/240-full` (Phase 240's closing run), HEAD `173b8b1b5`, wrapper exit 0, total 1028, passed 1028, failed 0, flaky 0, skipped 0, didNotRun 0. It supersedes `v2.19-debt-full` (1027 at `36e24477b`); 240-full already includes every 242 code commit (`c556a8684`, `27ba377e6`, `9618af11d`, `12255afd2`).
- Plans committed since that run: none with a spec change. 242-01: delta 0 (no spec or fixture changed); 242-02: delta 0; 242-03: delta 0. Phase 240 commits after `173b8b1b5` (`ed9c44d4d`, `32d4a3a23`) are planning docs only.
- **Expected: passed 1028, skipped 0, failed 0, flaky 0, didNotRun 0.**

## Run

Command: `flock -o /tmp/claude-0/openvaa-stack.lock tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/242-full --no-db-reset --no-watch` (E2E_SLOW_HOST=1)

## Result

| Field | Value |
|---|---|
| Run dir | `tests/e2e-runs/242-full` |
| HEAD (`head`) | `32d4a3a23904d1a7c4cef98aa4ae963bce8891ad` (contains every 242 code commit) |
| Started / ended | 2026-12-13T00:22:53Z / 2026-12-13T01:15:16Z (~52 min, E2E_SLOW_HOST=1) |
| Wrapper exit | 0; restore ok; no `VOID-host-suspend.txt` |
| Counts | total 1028, passed 1028, failed 0, flaky 0, skipped 0, didNotRun 0 |
| Expected | passed 1028, skipped 0 — **met** |

## Per-project reconciliation against `240-full`

`byProject` totals compared for all 138 projects of the two runs: 0 differ. Test titles (project :: suite path :: title) compared: 1028 each, 0 added, 0 removed.

`242-full` is the new last full run on record.
