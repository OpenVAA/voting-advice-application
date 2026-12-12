---
phase: 197-slow-first-route-load-fixed
plan: 07
subsystem: e2e-harness
tags: [e2e, perf, closing-runs, phase-close]
requires:
  - 197-04 (197-baseline, 197-DIAGNOSIS.md § Named cause)
  - operator decision 2026-11-29 (close on evidence; 197-05 and 197-06 skipped)
provides:
  - 197-DIAGNOSIS.md § Operator decision (2026-11-29), § Closing runs, § Criterion 4
  - tests/e2e-runs/197-07-full-1, -2, -3 (git-ignored)
  - the todo 2026-11-01-e2e-intermittent-slow-first-route-load.md, closed
  - 197-05-SUMMARY.md and 197-06-SUMMARY.md (skipped)
affects: [phases 198, 199, 200 (unpaused)]
tech-stack:
  added: []
  patterns: [code-tree pin per run, idle check and load1 < 1.0 before every locked run]
key-files:
  created:
    - .planning/workstreams/contestant-production/phases/197-slow-first-route-load-fixed/197-05-SUMMARY.md
    - .planning/workstreams/contestant-production/phases/197-slow-first-route-load-fixed/197-06-SUMMARY.md
  modified:
    - .planning/workstreams/contestant-production/phases/197-slow-first-route-load-fixed/197-DIAGNOSIS.md
    - .planning/workstreams/contestant-production/phases/197-slow-first-route-load-fixed/197-VALIDATION.md
    - .planning/workstreams/contestant-production/phases/197-slow-first-route-load-fixed/197-05-PLAN.md
    - .planning/workstreams/contestant-production/phases/197-slow-first-route-load-fixed/197-06-PLAN.md
    - .planning/todos/completed/2026-11-01-e2e-intermittent-slow-first-route-load.md (moved from pending/)
decisions:
  - "Phase 197 closed on evidence (operator, 2026-11-29): criterion 1 closed as not reproducible at 3 workers, class 4 the leading candidate; criterion 2 waived; no fix"
  - "Three consecutive green full runs at CLOSING_HEAD 8d843c8e7: 750/750 each, cold reopens 0, no optimizer re-run"
  - "Criterion 4 holds: no budget, retry, reopen or worker change in any commit over the budget files since ba862d9d5"
metrics:
  duration: ~2 h 20 min wall (10:20Z to 12:45Z)
  completed: 2026-11-29
requirements: [PERF-05]
---

# Phase 197 Plan 07: Closing runs and phase close Summary

Phase 197 is closed on evidence, by the operator's decision of 2026-11-29. Plans 05 and 06 were skipped, so there is no fix and no negative control. On one pinned code tree, three consecutive complete full runs were green: 750 of 750 each, with no cold reopen and no optimizer re-run. Criterion 4 holds: no commit raised a budget or added a retry, reopen or worker change. The todo is closed, and its resolution states the decision. It does not claim a fix.

**Sibling sessions (phases 198, 199 and 200) may resume.** Their closing full runs are no longer gated by PERF-05. The last run's stack restore ended at about 12:39:37Z.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| pre | Operator decision recorded; 05 and 06 marked not executed, with skip summaries | 8d843c8e7 |
| 1 | Box idle, siblings paused, CLOSING_HEAD pinned (checkpoint resolved by the operator) | ca550e967 |
| 2 | Three consecutive green complete full runs (N = 3) | c0342a4ab |
| 3 | Criterion 4, todo closed, VALIDATION signed off | a6bde9d6b |

## Checkpoint resolution (Task 1)

- The operator's signal, verbatim: **"Box idle"**. It answered: "Its first step needs your confirmation, recorded word for word, that the box is idle and phases 198, 199 and 200 are paused." The orchestrator relayed it and confirmed that no sibling agent was running.
- Idle check at 10:27:02Z: load1 0.18, `NO-FOREIGN-PROCESS`, plus one `stack:` line.
- `CLOSING_HEAD=8d843c8e7ed1b6d5e18bf8c799a9ca1f96acded5`. Its code tree equals EVIDENCE_HEAD's: `git log 6da709bd0..8d843c8e7 -- . ':!.planning'` is empty.
- EXPECTED_EXECUTED = 750 (gate listing: 750 tests in 140 files).

## E2E runs

Each run was its own command, made serially:

```
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p197 && echo "porcelain-pre: [$(git status --porcelain -- apps packages tests)]" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/197-07-full-<n> --no-db-reset --no-watch --vite-debug'
```

| Run | Verdict | Executed / failed / flaky / didNotRun | coldReopens / depsChanged / reloads | Ratio vs baseline 0-150 s / 300 s+ |
| --- | --- | --- | --- | --- |
| 197-07-full-1 | green, exit 0, no void, both verdicts exit 0 | 750 / 0 / 0 / 0 | 0 / 0 / 0 | 0.82 / 0.97 |
| 197-07-full-2 | green, exit 0, no void, both verdicts exit 0 | 750 / 0 / 0 / 0 | 0 / 0 / 0 | 0.91 / 0.98 |
| 197-07-full-3 | green, exit 0, no void, both verdicts exit 0 | 750 / 0 / 0 / 0 | 0 / 0 / 0 | 0.87 / 1.00 |

- **Checks on every run:**
  - before: idle check `NO-FOREIGN-PROCESS`, load1 below 1.0, pin-pre 0, `porcelain-pre: []`;
  - after: pin-post 0 (head `ca550e967`, which differs from CLOSING_HEAD only in `.planning/`);
  - `observed_workers=3`, `workers_override=none`.
- The first `/contestant/login/email` and `/contestant` documents took 1.1 to 1.8 s, against the baseline's 1.5 / 1.1 s. load1 peaked at 15.9 to 18.1, against the baseline's 15.2.
- **Test-count delta against 197-baseline (the last full run): 0** in every project. The title sets are identical (750 = 750). Title pins: none.

## Deviations from Plan

1. **[Operator decision] Plans 05 and 06 were skipped.** No FIX_SHAS, FIX_FILES or CONTROL_HEAD exists. Consequences:
   - The control re-check is replaced by a drift check against EVIDENCE_HEAD. It is empty, so no re-check arm ran.
   - Criterion 4 (c) covers the phase's code commits, the probe file included.
   - The todo's resolution cites no `197-06-arm-*` directories (there are none) and states that no fix was made. The plan's acceptance items that require FIX_SHAS and arm paths are not applicable.
   - In VALIDATION.md, the 197-04-T3, 197-05-T2, 197-05-T3 and 197-06-T2 rows are marked `⚪ waived` (a legend entry was added), not ✅ or ❌.
2. **[Orchestrator ruling] Lock substitution and wrapper form.**
   - Every lock the plan writes as `flock "$HOME/.openvaa-e2e.lock"` was run as `flock -o "$HOME/.openvaa-e2e-v2.lock"`.
   - Each locked shell re-points the stack at this checkout and echoes the in-lock porcelain.
   - The Task 2 acceptance item "command line beginning `flock \"$HOME/.openvaa-e2e.lock\"`" therefore counts 0, as expected.
3. **Idle-check timing (as in 197-04).** Before runs 2 and 3, the runner waited for load1 to fall below 1.0 after the previous run's restore.
4. **VALIDATION sign-off.** The "Feedback latency < 2400s" box stays unticked, with the reason: the full runs took 2511 to 2591 s on this box. Every other box holds and is ticked.
5. **Task 3's first commit** captured only the `git mv`, because a stale pathspec failed the `git add`. It was amended at once to include the content (now a6bde9d6b). The commit is local only.

## Known Stubs

None (planning artefacts only).

## Threat Flags

None. T-197-21: N and the counting rule were fixed before the first run, and the code tree was pinned with pre and post checks. T-197-22: cold reopens and depsChanged are 0 in all three runs. T-197-23: the resolution cites paths and SHAs only. T-197-24: § Criterion 4 (b) shows no non-phase commit over the budget files.

## Orchestrator record

- **REQUIREMENTS / PERF-05: recommend ticking it, annotated "closed on evidence (operator decision 2026-11-29)".**
  - Criteria 3 (three consecutive green full runs) and 4 (no timeout or retry as the fix) are met in full.
  - Criterion 1 is closed by the decision as not reproducible at 3 workers, with class 4 the leading candidate.
  - Criterion 2 is waived by the same decision.
  - If the orchestrator wants PERF-05 ticked only when every criterion is met as worded, leave it unticked and record it as "waived in part". The operator decides.
- **STATE:** plans 197-05 and 197-06 were skipped by operator decision, and 197-07 is complete (3 tasks plus the pre-work, 6 planning files). Phase 197 is complete, ready for `/gsd:verify-work`.
  - Decisions to add:
    - "Phase 197 closed on evidence (operator 2026-11-29): slow first load not reproducible at 3 workers; class 4 cold transforms leading candidate; no fix, criterion 2 waived"
    - "Closing runs 197-07-full-1..3 at 8d843c8e7: 750/750 each, cold reopens 0, depsChanged 0"
  - Blocker to remove: "Phase 197 criterion 1 unmet ... operator decision needed (plan 05 checkpoint)".
- **Metrics:** 197-07, about 2 h 20 min, 3 tasks, 6 files. 197-05 and 197-06: skipped, 0.
- **ROADMAP:** phase 197 at 7/7 plans (05 and 06 counted as skipped), complete.
- **Todo:** `2026-11-01-e2e-intermittent-slow-first-route-load.md` has moved to `.planning/todos/completed/`.
- **Siblings:** phases 198, 199 and 200 may resume. Their closing full runs are no longer gated by PERF-05.

## Self-Check: PASSED

- 197-DIAGNOSIS.md (§ Operator decision, § Closing runs, § Criterion 4), 197-VALIDATION.md (0 `⬜ pending`, `status: complete`), 197-05-SUMMARY.md, 197-06-SUMMARY.md, and the completed todo with `## Resolution`: FOUND. The pending todo is gone.
- Commits 8d843c8e7, ca550e967, c0342a4ab and a6bde9d6b: FOUND.
- Run dirs tests/e2e-runs/197-07-full-1, -2 and -3: FOUND (git-ignored), each with timing.json.
