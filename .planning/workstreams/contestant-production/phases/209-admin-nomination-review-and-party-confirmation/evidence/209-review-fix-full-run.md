# 209 review fix: full-suite run

- **HEAD of the run:** `ceb047ce1345f2631139826fa256b50096518332` (`tests/e2e-runs/209-full-2/head`), the last of the review-fix commits (`d420a24cf` CR-01, `db484d8ac` WR-01, `bbd900a9d` + `a2322ec6e` WR-02, `b76eb9386` WR-03, `ceb047ce1` WR-05). `worktree-status.txt` holds only ` M .planning/config.json`, the orchestrator's `_auto_chain_active` flag.
- **Date (UTC):** 2026-12-05, wrapper started 08:55:39Z, ended 09:56:58Z (`results.json` `duration` 3,629,390 ms).
- **Baseline:** `209-full`, 973/973 across 137 projects at `2274c97d6`.
- **Expected:** 973. The fixes add no E2E test and rename none; their regressions are pgTAP (`74-own-nomination-not-placeholder`, `75-name-request-clear-short-name`) and unit tests.

## Database

Under the lock, before the run: `openvaa-stack-up` exit 0, `yarn db:reset` exit 0, so migrations `00001` to `00025` apply from scratch (`00024_own_nomination_not_placeholder`, `00025_name_request_clear_short_name` new). On the same tree, after a fresh reset: `test:db` **Files=83, Tests=3794, Result: PASS**.

## The run

```bash
flock "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up; yarn db:reset; tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/209-full-2 --no-db-reset --no-watch'
```

- **Run dir:** `tests/e2e-runs/209-full-2`
- **Wrapper exit:** 0 (`exit`, `wrapper-exit`). No `VOID-host-suspend.txt`. Preflight 1 success, 0 failures. Restore: `db:stop` and `db:start` exit 0.
- **Totals (`results.json` stats):** expected **973**, unexpected 0, flaky 0, skipped 0; no test has a second result. `node tests/scripts/e2e-evidence.mjs tests/e2e-runs/209-full-2`: total 973, passed 973, failed 0, flaky 0, skipped 0, didNotRun 0.

## Reconciliation against `209-full` (from both `results.json`)

| Project | `209-full` | Delta | Expected | Actual |
|---|---|---|---|---|
| all 137 projects | 973 | +0 | 973 | 973, each project equal to its baseline |

Titles compared by project, file and full title: 0 added, 0 removed.

## Gates on the same tree

- `yarn build` exit 0 (14/14 tasks); frontend `yarn typecheck` and `yarn check` 0 errors, 0 warnings; `paraglide:compile` exit 0.
- `yarn test:unit` exit 0, 27/27 tasks (frontend 11538 passed / 33 skipped).
- `yarn workspace @openvaa/supabase typecheck` exit 0.
- `yarn lint:check` exit 0; `yarn format:check` exit 0.
- Every `assert:*` script exit 0 (24), `assert:migrations-frozen` at 25 migrations.
- `yarn check:schema-equivalence`: EQUAL. `yarn db:lint:sql`: 0 errors, the 3 existing FK-index warnings. `yarn db:types`: no change (no signature changed).
- `hygiene-grep-report.sh --assert-clean` fails repo-wide on occurrences that predate this pass; the lines this pass adds under `apps/`, `packages/` and `tests/` match none of its patterns.
