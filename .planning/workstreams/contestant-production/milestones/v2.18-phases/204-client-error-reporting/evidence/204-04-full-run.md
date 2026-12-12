# 204-04 phase-close full run — evidence

**Status:** deferred at phase execution to the orchestrator's merged wave B run (wave B execution rules, 2026-12-01: no E2E in the phase worktrees); that run is green, see § Wave B final full run below.

PHASE_E2E: recorded under § Wave B final full run below (green).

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

## Wave B final full run (2026-12-02)

PHASE_E2E=green

- **Run:** `tests/e2e-runs/waveB-final-full`, `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/waveB-final-full --no-db-reset --no-watch` (no `--project`) under the shared E2E lock, on branch `gsd/v2.18-wave-b-merge`. Run HEAD `f76480489`; its code is that of `5eeccd496`, the last code commit (the commits after it change `.planning/` only). Started 2026-12-02T11:06:31Z, ended 11:56:40Z (49.1 min, 3 workers).
- **Result:** 872 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run (`results.json` stats: expected 872, unexpected 0, flaky 0, skipped 0). Wrapper exit 0, no `VOID-host-suspend.txt`. Migrations 00001–00010 applied, equal to the tree's (`00008_nomination_write_integrity`, `00009_project_default_locale`, `00010_candidate_mail_locale_and_brand`).
- **Baseline:** `tests/e2e-runs/196-full`, 773/773 at `94df882d2`.
- **Reconciliation**, per project from the two runs' `results.json`. Every project not listed has the same count in both runs:

| Project | 196-full | waveB-final-full | Delta | Named delta (source) |
|---|---|---|---|---|
| `perm-contestant-nominations` | 106 | 164 | +58 | Phase 201: 201-03 +3, 201-04 +7, 201-05 +40, 201-06 +8 (`201-07-full-run.md`) |
| `voter-locale-prefix` | 0 | 3 | +3 | Phase 202: 202-02 (`202-06-full-run.md`) |
| `candidate-mail` | 0 | 3 | +3 | Phase 203: 203-04 (`203-04-SUMMARY.md`) |
| `client-error-reporting` | 0 | 5 | +5 | Phase 204: 204-03 (`204-04-full-run.md`) |
| `perm-candidate-editing` | 0 | 28 | +28 | Phase 205: 205-01..06 (`205-07-full-run.md`) |
| `data-setup-perm-candidate-editing` | 0 | 1 | +1 | Phase 205: 205-01 |
| `data-teardown-perm-candidate-editing` | 0 | 1 | +1 | Phase 205: 205-01 |
| **Total** | **773** | **872** | **+99** | 58 + 3 + 3 + 5 + 30 |

Every project's actual delta equals its named delta; no project differs.

- **Dev-server log scans** (`tests/e2e-runs/waveB-final-full/devserver.log`, 8554 lines): `but this build's base locale is` 0 lines; `project_default_locale answered no value` 0; `reading 'map'` 0; `"msg":"Client error"` 7 lines, all probe lines of `client-error-reporting` (see the Phase 204 evidence), 0 non-probe findings; `"msg":"Client error reports dropped"` 0. Vite's `[Unhandled error]` / `[Unhandled rejection]` client lines: 21, of which 7 are the same probes and 14 are `AbortError: The play() request was interrupted …` rejections of a media element (the reporter drops an `AbortError` by design, so they produce no `Client error` record).
- **Earlier wave B runs on the merged tree:** `waveB-full-1`, `waveB-full-2` (red; diagnosed and fixed by the commits listed below), `waveB-201fix-perm-closed-1` (red), `waveB-201fix-perm-closed-2` (`--project perm-closed-project`, 872/872, exit 0, no void marker), then the red-first and voter-guard runs recorded in the plans' evidence files (operator decisions 2026-12-01 § 5).

### Phase 204 on this run

- **Covering run (D14):** this full run is the covering run of 204-02 and 204-03 and the phase-close run of 204-04. Premise re-read on the merged tree: after `L = e9ae2c8ed` the code of the sibling phases and the wave B fixes landed (merges `c0e41aa1d`, `50e6943c8`, `347d6129d`, `0f6d40c65`; fixes listed in the run section), so the premise "only documentation after L" holds for this phase's branch but not for the tree; the run is a full run of that tree, so it covers every project either way.
- **Count:** `client-error-reporting` 5 = 0 + 5; every other project +0 from this phase.
- **Log scan** of `tests/e2e-runs/waveB-final-full/devserver.log`:
  - `grep -c '"msg":"Client error"'` = **7**; `grep -c '"msg":"Client error reports dropped"'` = **0**.
  - Probe lines: **7** (at least 7 expected), each matched to its test's `client-error-probe` annotation in `results.json`:

| Test | `attributes.kind` | Route id | Match |
|---|---|---|---|
| 1 voter thrown error | error | `/(voters)/elections` | `TypeError` `probe ibwvpjkzhaal` |
| 2 voter rejection | rejection | `/(voters)/elections` | `TypeError` `probe yjvsrtkibhqw` |
| 3 contestant thrown error | error | `/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]` | `TypeError` `probe nbilhyrjbntg` |
| 4 contestant rejection | rejection | same | `TypeError` `probe ofodubumtdla` |
| 5 PII record, custom class | error | `/(voters)/elections` | `err.type` `ProbexkicocntpxjeError` |
| 5 PII record, engine message | error | `/(voters)/elections` | `TypeError` `probe mhrljswdkknt [value] [email] [token] [url]` (redacted) |
| 5 PII record, string rejection | rejection | `/(voters)/elections` | `NonError`, empty message, `time` 1796210305098 inside the `bpzlhholfusx` window [1796210305088, 1796210305102] |

  - Non-probe `Client error` lines: **0**, so no finding todo is filed. No probe needed a retried `toPass` attempt (one annotation per nonce).
  - Not a `Client error` record, noted for completeness: Vite printed 14 `[Unhandled rejection] AbortError: The play() request was interrupted …` lines of a media element during the run. The reporter drops an `AbortError` by design (204-03), so they reach no record; whether the media element should catch its `play()` promise is outside this phase.
- **Wave B fix commits touching this phase's code or docs:** `5e3a454c3` fix(wave-b): keep the E2E docs gate and formatting green on the merged tree (`tests/README.md`'s `client-error-reporting` note no longer names a bare E2E command beside `yarn dev`; the operations page's `## Client errors` section reformatted).
- - **Frontend unit suite on the same tree** (`yarn workspace @openvaa/frontend test:unit` at `f76480489`, run at this close): 373 files passed, 1 skipped; 10133 tests passed, 33 skipped; exit 0. The repository-wide `yarn test:unit`, `test:db` and `db:lint:sql` were not re-made at this close (no database is touched by it); the database legs were green on each phase branch (see the gates above) and the merged tree's migrations applied cleanly in the full run.
- **Todo:** `2026-11-28-client-runtime-error-reporting.md` moved to `.planning/todos/completed/` with its resolution naming Phase 204 and `tests/e2e-runs/waveB-final-full`.
- **ROADMAP:** 204-02, 204-03 and 204-04 ticked on this green run.
