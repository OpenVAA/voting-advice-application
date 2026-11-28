---
phase: 198-account-lookups-and-session-round-trip
plan: 03
subsystem: e2e-verification
tags: [e2e, playwright, verification, perf]
requires: [198-01, 198-02]
provides:
  - Targeted browser proof of PERF-02 and PERF-03 on the phase's final code (one run covering all 30 affected projects, 750 passed)
  - Closed todos 2026-11-15-invitation-link-request-sequential-scan and 2026-10-02-writer-second-getuser-round-trip
affects: [Phase 198 close (full run gated on Phase 197)]
tech-stack:
  added: []
  patterns:
    - "Choose the smallest covering --project run from the config's dependency closure; perm-closed-project's closure is the whole gate suite minus _probes"
    - "Read-only DB guard inside the locked shell asserting this checkout's migration is applied, with a locked db:reset fallback"
key-files:
  created:
    - .planning/workstreams/contestant-production/phases/198-account-lookups-and-session-round-trip/evidence/198-03-e2e.md
  modified:
    - .planning/workstreams/contestant-production/phases/198-account-lookups-and-session-round-trip/198-VALIDATION.md
    - .planning/todos/completed/2026-11-15-invitation-link-request-sequential-scan.md (moved from pending)
    - .planning/todos/completed/2026-10-02-writer-second-getuser-round-trip.md (moved from pending)
decisions:
  - "Task 1's 30 per-project runs were replaced by one --project perm-closed-project run, whose dependency closure (129 of 130 projects) covers every derived project"
  - "The phase-close full run is not made: Phase 197 is not ticked complete in the ROADMAP"
metrics:
  duration: "~1h05m (19:55-21:05 UTC 2026-11-28), 6 min of it waiting for the shared lock and 46 min the run"
  completed: 2026-11-28 (Task 1 and the non-gated parts of Task 2; the full run is pending)
  tasks: "1 of 2 complete; Task 2 blocked on Phase 197 for its full run"
  files: 4
---

# Phase 198 Plan 03: Targeted E2E proof and todo closure Summary

The phase's final code (HEAD `699f65d5b`) is green in the browser. One locked wrapper run covered all 30 projects whose tests drive the changed trigger, lookups or writer: sign-in, bank and identity-provider sign-in, link and recovery requests, registration, and the protected Contestant and Admin apps. The run passed 750 tests with 0 failed, 0 did-not-run, no void marker, exit 0, and the stack restore was ok. Every project's count equals its baseline count, so every delta is 0. The two source todos are closed. **The phase-close full run is not made:** Phase 197 (PERF-05) is not complete, so this plan stops at that gate.

## What was done

- **Task 1 (commit `5c825bcba`):**
  - **Derivation.** The grep matched 39 spec files and added 13 projects to the plan's 17, giving 30.
  - **Covering run.** The dependency closures from `tests/playwright.config.ts` showed that `perm-closed-project` depends on every other gate project, so `--project perm-closed-project` covers all 30 in one run. The alternative was at least two 109-project chains (`contestant-identity-provider` and `admin-access`) plus five small runs.
  - **Baseline.** No full run of this branch is on record, so the baseline is the `--list` count on HEAD: 750 tests in 129 projects.
  - **Database guard.** Inside the locked shell, a read-only check confirmed that the shared database carries this checkout's `00006` in its fixed form. The `db:reset` fallback was not needed.
  - **Result.** 750 passed in 44.3 min with 3 workers and 0 retries. Heartbeat max lateness was 276 ms.
  - Evidence: `evidence/198-03-e2e.md`.
- **Task 2, the parts not gated on Phase 197 (commit `def583709`):**
  - Both todos moved with `git mv` to `.planning/todos/completed/`, each with a `## Resolution` section. The sequential-scan todo names `00006_account_lookup_indexes.sql`, file 60 and its red/green evidence. The second-getUser todo names `getUserRoundTrip.test.ts`, its red/green/mutant evidence and the E2E run.
  - VALIDATION rows 198-01-01 through 198-03-01 are set to green with their evidence. `wave_0_complete: true` is set and the Wave 0 items are ticked.
  - Left for the full run: row 198-03-02 stays pending, `status` stays `draft` and Approval stays pending.
  - Evidence: `FULL RUN: waiting for Phase 197 (PERF-05)`.

## E2E runs

| Run dir | Command | Exit | Result | Verdict |
|---|---|---|---|---|
| tests/e2e-runs/198-perm-closed-project | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p198 && ... && (yarn db:stop >/dev/null 2>&1 \|\| true) && openvaa-stack-up && { $S/dbcheck.sh \|\| { yarn db:reset && $S/dbcheck.sh; }; } && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/198-perm-closed-project --no-db-reset --no-watch --project perm-closed-project; ...'` (verbatim in the evidence) | 0 | 750 passed / 0 failed / 0 did-not-run / 0 flaky / 0 skipped | green, counted |

**Test-count deltas:** all 30 targeted projects have a delta of 0 against the HEAD listing; the per-project table is in the evidence. The phase adds, renames and removes no E2E test (`git diff e51050421..699f65d5b -- tests` is empty). Title pins: none.

## Commits

| Commit | Subject |
|---|---|
| 5c825bcba | test(198-03): record the targeted E2E run covering every affected project |
| def583709 | docs(198-03): close the phase's two todos; full run waits for Phase 197 |
| (this commit) | docs(198-03): summary, full run pending Phase 197 |

## Deviations from Plan

1. **[Orchestrator ruling] Lock substitution.** Every lock the plan writes as `flock "$HOME/.openvaa-e2e.lock"` ran as `flock -o "$HOME/.openvaa-e2e-v2.lock"`. dockerd holds the old lock file for good. The evidence's commands therefore start with the v2 form, not the plan's literal one. Stack-up, the fallback reset and the run were made as one locked shell that first re-points the stack at this checkout.
2. **[Shared-stack rule 6] One covering run instead of 30 per-project runs.** `--project perm-closed-project` has a dependency closure of 129 of the 130 projects (all but `_probes`), which covers all 30 derived projects. So the plan's "one wrapper run per project, each under its own `--run-dir 198-<project>`" became one run under `tests/e2e-runs/198-perm-closed-project`. In content this run is the whole gate suite (750 tests), but it is Task 1's targeted proof and does **not** stand in for the phase-close full run, which stays gated on Phase 197. One consequence is that the phase will make two whole-suite-sized runs (this one and the closing one). That cannot be avoided: the targeted proof was required now and the closing run is gated.
3. **[Rule 2] Database guard.** The plan does not check that the shared database carries this phase's migration. Siblings share the database and run with `--no-db-reset`, so the locked shell asserted `00006` in its fixed form (the `u1.created_at` read and the trigger) before the run, with `yarn db:reset` as the fallback.
4. **Baseline.** There was no full run on record, so the baseline is the `--list` count on HEAD, as the plan allows.
5. **Verify paths.** The plan's `<verify>` commands `cd /home/user/voting-advice-application`. They were run in this worktree instead.
6. **Workstream files.** Per the orchestrator, STATE/ROADMAP/REQUIREMENTS are not edited; see the Orchestrator record below.

## Known Stubs

None.

## Threat Flags

None. Only planning and evidence files changed.

## CHECKPOINT: phase-close full run gated on Phase 197

Task 2's full run, `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p198 && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/198-full --no-db-reset --no-watch'`, has not been made. The ROADMAP has `- [ ] **Phase 197**`.

Once Phase 197 is ticked complete with a passed verification, a continuation should:

1. Re-check that the database carries `00006` (the same guard).
2. Make the run under `198-full` (or `-rN` if a run is void).
3. Judge it against 750 tests with a summed delta of 0, plus the deltas of any sibling plans merged into this branch by then.
4. Record it under `FULL RUN` in the evidence.
5. Set VALIDATION row 198-03-02 to green, `status: complete` and `**Approval:** approved <date>`.

## Orchestrator record

- **ROADMAP.md, Phase 198:**
  - Plan 198-03 is not complete. Task 1 is done; Task 2 is done except the phase-close full run, which is blocked on Phase 197. Leave `- [ ] 198-03-PLAN.md` unticked until the full run is green.
  - Success criteria 1 and 2 now have browser proof (targeted run, 750 passed).
- **REQUIREMENTS.md:** PERF-02 and PERF-03 hold in the running application on the targeted run. Tick them at phase close, after the full run.
- **STATE.md:**
  - Decision: "A `--project perm-closed-project` run covers the whole gate suite except `_probes` (its closure is 129 of 130 projects). Use it as the single covering targeted run when a phase's derived projects span both the identity-provider and the admin-access chains."
  - Blocker: "198-03 Task 2's full run waits for Phase 197 (PERF-05)."
  - Metric: phase 198, plan 03, about 1h05m, 1 of 2 tasks complete, 4 files.
- **Open red windows:** none.

## Self-Check: PASSED

- FOUND: evidence/198-03-e2e.md (31 `tests/e2e-runs/198-` references, a `FULL RUN` section)
- FOUND: both todos under .planning/todos/completed/, none under pending
- FOUND: tests/e2e-runs/198-perm-closed-project (exit 0, no VOID-host-suspend.txt)
- FOUND: commits 5c825bcba, def583709
