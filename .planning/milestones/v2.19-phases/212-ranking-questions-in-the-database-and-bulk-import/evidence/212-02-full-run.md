# 212-02: the phase's full-suite run, `212-full`

- **HEAD of the run:** `5b694689fb367b164e6c15bb30ad97a3006339b9` (`tests/e2e-runs/212-full/head`). It holds every code
  commit of plans 212-01 (`c56d06f6b`, `a61bafa5a`, `565cd80d9`) and 212-02 (`326bc0c78`, `5b694689f`). It also holds
  the commits made after `211-full`: Phase 211's review fixes (`c428d9b9b`, `417010aa7`) and the removal of the spike
  route (`f456d2cc4`). `worktree-status.txt` lists only the untracked
  `.planning/workstreams/preference-order/config.json`, which is outside `apps`, `packages`, `tests` and `infra`.
- **Date (UTC):** 2026-12-10. The wrapper started at 10:24:27Z and ended at 11:15:30Z, about 51 min.
  `E2E_SLOW_HOST=1` was set (3 workers, 180 s ceiling).
- **Last full run on record before it:** `211-full`, 1018/1018 at `c858ae1cd` (`211-04-full-run.md`).
- **Expected: 1018.** This is `211-full`'s 1018 plus the deltas of 211's post-run commits (+0), 212-01 (+0) and
  212-02 (+0), and it was computed before the run. `git diff --stat c858ae1cd..HEAD -- tests/` printed nothing, so no
  spec or fixture changed. **Expected skipped: 0**, the same as `211-full`.

## The run

```bash
tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/212-full --no-db-reset --no-watch
node tests/scripts/e2e-evidence.mjs tests/e2e-runs/212-full
```

`e2e-evidence.mjs: tests/e2e-runs/212-full -- total 1018, passed 1018, failed 0, flaky 0, skipped 0, didNotRun 0`

- **Wrapper exit:** 0 (`wrapper-exit`).
- **Void marker:** there is no `VOID-host-suspend.txt`, and `summary.void` is null.
- **Preflight:** 1 success, 0 failures.
- **Restore:** `restore: ok`.
- **Totals:** total 1018, passed 1018, failed 0, flaky 0, skipped 0, didNotRun 0, over 138 projects. Every project
  has `passed == total`. There was one run and no re-run.

## Reconciliation against `211-full`

| Source | Delta | Running total |
|---|---|---|
| `211-full` (`c858ae1cd`) | | 1018 |
| 211 post-run commits (review fixes, spike-route removal; no spec) | +0 | 1018 |
| 212-01 (schema, migration 00026, pgTAP, dev-seed; no spec) | +0 | 1018 |
| 212-02 (provider lift, app-shared types/test, dev-seed delegation; no spec) | +0 | 1018 |
| **Expected** | **+0** | **1018** |
| **Actual** | | **1018 passed of 1018** |

Per project, `byProject` of `212-full` was compared with that of `211-full` across all 138 projects. Every project's
total is identical, and no project appears in one run and not the other.

## Titles against `211-full`

The titles are unchanged. `tests/` has no diff since `c858ae1cd`.

## Targeted runs of the plan (after the last code commit, HEAD `5b694689f`)

| Project | Run dir | Wrapper exit | Run totals (incl. setup deps) | Project total | `211-full` | Delta |
|---|---|---|---|---|---|---|
| voter-journey | `tests/e2e-runs/212-02-voter-journey` | 0 | 4/4, failed 0, flaky 0, didNotRun 0 | 2 | 2 | 0 |
| contestant-journey | `tests/e2e-runs/212-02-contestant-journey` | 0 | 7/7, failed 0, flaky 0, didNotRun 0 | 3 | 3 | 0 |
| cold-entry-dataroot | `tests/e2e-runs/212-02-cold-entry-dataroot` | 0 | 5/5, failed 0, flaky 0, didNotRun 0 | 3 | 3 | 0 |

No run was void.

`212-full` is the new last full run on record.
