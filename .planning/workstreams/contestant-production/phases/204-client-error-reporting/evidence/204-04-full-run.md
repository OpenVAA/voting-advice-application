# 204-04 phase-close full run — evidence

**Status:** deferred to the orchestrator's merged wave B run (wave B execution rules, 2026-12-01: no E2E in the phase worktrees).

PHASE_E2E=deferred

## Tree

- Branch `gsd/v2.18-phase-204-exec`, HEAD at the time of writing: `dba8e4bb5` (docs commit of 204-04), 2026-12-01.
- Baseline (STATE.md § Progress): `tests/e2e-runs/196-full`, 773/773 at `94df882d2`, 760 titles, migrations 00001..00007.
- This phase adds no migration; the tree's `apps/supabase/supabase/migrations/` ends at `00007_account_lookup_indexes.sql`.

## Deltas against the baseline

| Plan | Project | Delta | Source |
|------|---------|-------|--------|
| 204-01 | every project | 0 | 204-01-SUMMARY.md (derivation grep) |
| 204-02 | every project | 0 | 204-02-SUMMARY.md (leg inert under `ANALYTICS_PROVIDER=log`) |
| 204-03 | `client-error-reporting` | +5 (new project) | 204-03-SUMMARY.md |
| 204-03 | every other project | 0 | 204-03-SUMMARY.md |
| 204-04 | every project | 0 | docs, README, CLAUDE.md only |

Sibling phases 201, 202, 203 and 205 are merged by the orchestrator; their deltas are added from their own SUMMARY files at the merged run.

`npx playwright test --list` on this branch: 781 tests in 143 files; `client-error-reporting` lists 5.

## Deferral premise (step 1a)

Last code commits: 204-02 `3e8bb4a4b`, 204-03 `e9ae2c8ed`; `git merge-base --is-ancestor 3e8bb4a4b e9ae2c8ed` holds, so `L = e9ae2c8ed`.

`git diff --stat e9ae2c8ed..HEAD -- apps packages tests ':!tests/README.md'` at `dba8e4bb5`:

```
 .../deployment/operations/+page.md                 | 54 ++++++++++++++++++++++
 .../developers-guide/frontend/intro/+page.md       |  2 +
 2 files changed, 56 insertions(+)
```

Both are `apps/docs` pages (204-04 Task 1), which no E2E project drives: delta 0. No code changed after `L`.

`git log --oneline e9ae2c8ed..HEAD`:

```
dba8e4bb5 docs(204-04): document client error reporting for operators
9dbc113e0 docs(204-03): complete the browser reporter plan (E2E deferred)
```

On the merged tree, the orchestrator re-reads this premise against the merge commits (sibling code lands there).

## What the orchestrator runs

1. `client-error-reporting` red half (see 204-03-SUMMARY § Deferred E2E) and green:
   `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/204-03-green --no-db-reset --no-watch --project client-error-reporting` → 5 passed.
2. The phase-close full run, which is also the covering run of 204-02 and 204-03 (D14):
   `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<merged-run> --no-db-reset --no-watch`, judged against `196-full` plus the summed deltas above; every project equal to baseline + deltas, 0 failed, 0 did not run, not void.
3. Log scan of that run's `devserver.log`:
   - `grep -c '"msg":"Client error"'` and `grep -c '"msg":"Client error reports dropped"'`.
   - Probe lines: `err.message` starting `probe ` + 12 lowercase letters, or `err.type` matching `^Probe[a-z]{12}Error$`, or a `NonError` record whose `time` falls inside a `client-error-probe` annotation window of test 5 in `results.json`. Expect at least 7.
   - Every other `Client error` line is a finding (route id, type, message, grouped by count), each filed as a pending todo (`area: frontend`) unless it is a defect of 204-01/02/03's own code (then fix with a red-first unit test and re-run).
4. `yarn test:unit` on the same tree.
5. On green: write `PHASE_E2E=green` here, tick 204-02, 204-03 and 204-04 in ROADMAP.md, and move `.planning/todos/pending/2026-11-28-client-runtime-error-reporting.md` to `.planning/todos/completed/` with a `resolution:` line naming Phase 204 and the run dir.

## Unit suite on this branch

`yarn test:unit` (apps/frontend) at `e9ae2c8ed`: 361 files passed, 1 skipped; 9962 tests passed, 33 skipped.
