---
phase: 207-portrait-caching-and-election-scale-load
plan: 13
subsystem: ci-evidence
tags: [load-06, gap-closure, ci-evidence, github-actions, trufflehog, supabase-types, dependency-audit, e2e-full-run]
status: complete
requires: ["207-12"]
provides:
  - "evidence/207-13-ci-evidence.md: two source-only commits of the closing tree, each scanned with the secret-scan job's trufflehog 3.97.9 arguments; attempt 1 (ae0c5fff6, run 48402901655) failed and was diagnosed; attempt 2 (984cf30cc on ci-evidence/207-final-2, run 48484705573) green, 13 of 13 jobs success"
  - "the full run tests/e2e-runs/207-final-full-4: 1018/1018 at 0886c8984, the tree CI judged, deltas +0 against 207-final-full-3, titles equal"
  - "fix 216988577: dompurify 3.4.16 -> 3.5.1 in yarn.lock for GHSA-hrxw-jjj6-2g2j (no new package, baseline unchanged)"
  - "fix 0886c8984: the 15 pgTAP helper functions removed from packages/supabase-types/src/database.ts (operator decision 207-13-A)"
  - "VALIDATION rows 207-13-01 to 207-13-03 and the CI evidence line"
affects: ["phase 207 verification (the closing tree is green in CI)", "later plans that regenerate Supabase types: on a freshly reset database, before pgTAP (207-13-A)"]
key-files:
  created:
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-13-ci-evidence.md
  modified:
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-VALIDATION.md
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-OPERATOR-DECISIONS.md
    - .planning/workstreams/contestant-production/STATE.md
    - packages/supabase-types/src/database.ts
    - yarn.lock
tech-stack:
  added: []
  patterns:
    - "a red CI evidence run is diagnosed from its failed-job logs, fixed in deviation commits and published again under a new ci-evidence/<name>-2 branch, never rerun"
    - "attempt-1 record lines are kept with an ATTEMPT1_ prefix so the unprefixed lines of the evidence file are the final attempt's only"
key-decisions:
  - "Supabase types are generated on a freshly reset database, without the pgTAP helpers, as CI's supabase-types-drift job does; this overrides the phase brief's rule (207-13-A)"
  - "dompurify is moved within its existing range to 3.5.1 for a new advisory rather than accepted into the audit baseline"
  - "attempt 2 publishes to ci-evidence/207-final-2 with attempt key 207-13-2b; ci-evidence/207-final keeps attempt 1's failed commit"
requirements-completed: [LOAD-06]
metrics:
  started: 2026-12-09T20:30Z
  completed: 2026-12-10T07:05Z
  duration: about 10 h 35 min wall clock (most of it the two CI runs, about 40 and 52 min, the full run 32 min, and the wait for the operator's push)
actuals:
  tokens: 8100
  tasks: 3
  commits: 5
plan_head_before: fc19818f57f07de7ebba4cfb2ff8e752c88888dd
plan_head_after: 21c3b68e8
---

# Phase 207 Plan 13: The phase's CI evidence run, green on the second attempt (run 48484705573, 13/13 jobs) Summary

**The closing tree of phase 207 is green in CI, job by job.** The first source-only commit (`ae0c5fff6` on
`ci-evidence/207-final`, run 48402901655) failed in two jobs that no local gate of 207-12 runs: `supabase-types-drift`,
because pgTAP helper functions had been committed into the generated types since `937809f27`, and `dependency-audit`,
because a new `dompurify` advisory (GHSA-hrxw-jjj6-2g2j) was published after the audit baseline. Both were diagnosed
from the job logs, reproduced locally and fixed in two deviation commits; the phase's full run was then made again on
the fixed tree (`207-final-full-4`, 1018/1018 at `0886c8984`), and a second source-only commit of exactly that tree
(`984cf30cc` on `ci-evidence/207-final-2`) ran green: run 48484705573, conclusion `success`, all 13 jobs `success`.

## Tasks

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 (tracer) | The source-only commit of the closing tree, scanned and tied to the full run (attempts 1 and 2) | `be5cb1103` (attempt 1), `75275cfec` (attempt 2, with the diagnosis, fixes' gates and full run) | `evidence/207-13-ci-evidence.md`, `STATE.md`, `207-OPERATOR-DECISIONS.md` |
| 2 (checkpoint, orchestrator) | The push and the run, bound as `207-13-2` (attempt 1) and `207-13-2b` (attempt 2) | — (remote refs `ci-evidence/207-final`, `ci-evidence/207-final-2`) | none tracked |
| 3 | The run, read job by job, and the VALIDATION rows | `21c3b68e8` (attempt 2); attempt 1's read is in `75275cfec` | `evidence/207-13-ci-evidence.md`, `207-VALIDATION.md` |
| deviation | dompurify 3.5.1 for GHSA-hrxw-jjj6-2g2j | `216988577` | `yarn.lock` |
| deviation | the pgTAP helpers dropped from the generated types | `0886c8984` | `packages/supabase-types/src/database.ts` |

## Task 3, attempt 2: the green run

- `attempt.sh bound 207-13-2b OPERATOR_REPLY plan=207-13 task=2` exited 0; `git ls-remote origin
  refs/heads/ci-evidence/207-final-2` and `refs/evidence/207/ci` both name `984cf30cc7528278c6d4187c1f45f12fab4aa4ca`.
- `gh run view 48484705573` (read-only): workflow `main.yaml`, event `push`, completed 06:58:19Z, `headSha` equal to
  `PUSH_COMMIT`, conclusion `success`, 13 jobs, each `success`; `main.yaml` has no job-level `if:`, so no job could be
  skipped by its own condition. The run's only skipped step is `e2e-tests`' "Print the edge runtime's log"
  (`if: failure()`).
- The two attempt-1 failures ran every step green. `supabase-tests` ran its paths-filtered pgTAP steps (none skipped).
- The residue-only reds of 207-12 (`lint:check`, `format:check`) ran green on the clean tree in
  `frontend-and-shared-module-validation` (`RESIDUE_GATE_*_CI=` lines).

Final evidence lines:

```
CI_PUSHED=yes
CI_ATTEMPT_KEY=207-13-2b
CI_RUN_ID=48484705573
CI_RUN_URL=https://github.com/OpenVAA/voting-advice-application/actions/runs/48484705573
CI_HEAD_SHA=984cf30cc7528278c6d4187c1f45f12fab4aa4ca
CI_HEAD_SHA_EQUALS_PUSH_COMMIT=yes
CI_CONCLUSION=success
CI_JOB_COUNT=13
JOB=<each of the 13 jobs> conclusion=success
```

## E2E

This plan's two deviation commits reach the frontend's dependency tree (`yarn.lock`) and a workspace package
(`database.ts`), so the E2E evidence was made again in attempt 2: targeted runs `tests/e2e-runs/207-13-voter-journey`
(4/4) and `tests/e2e-runs/207-13-contestant-journey` (7/7), then the full run `tests/e2e-runs/207-final-full-4`,
1018/1018, wrapper exit 0, no void marker, restore ok. Against `207-final-full-3`: 138 projects, 0 count deltas,
title sets equal. Summed deltas of this plan: +0 (no file under `tests/` changed).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] pgTAP helper functions in the generated Supabase types**
- **Found during:** Task 3, attempt 1 (`supabase-types-drift`, job 148657179891)
- **Issue:** 15 test-only functions from `00-helpers.test.sql` and the `invitation-link-witness.psql` fixture had been
  in `database.ts` since `937809f27`; CI generates types without them. The phase brief's rule ("regenerate after the
  suite has installed the pgTAP helpers") produces the rejected file.
- **Fix:** regenerated on a freshly reset database; local diff identical to the job's. Recorded as operator decision
  207-13-A, with the reversal.
- **Files modified:** `packages/supabase-types/src/database.ts`
- **Commit:** `0886c8984`

**2. [Rule 1 - Bug] new high advisory in dompurify**
- **Found during:** Task 3, attempt 1 (`dependency-audit`, job 148657180014)
- **Issue:** GHSA-hrxw-jjj6-2g2j (published 2026-12-03) against the resolved `dompurify` 3.4.16.
- **Fix:** `yarn up -R dompurify` within the existing range to 3.5.1 (past the 7-day age gate, same upstream); the one
  caller uses no option the release changed; `yarn audit:deps` exit 0 with the baseline unchanged.
- **Files modified:** `yarn.lock`
- **Commit:** `216988577`

**3. [Plan-shape] the second attempt's names**
- The plan names `ci-evidence/207-final`, attempt key `207-13-2` and `PUSH_TARGET_REF=refs/heads/ci-evidence/207-final`.
  Per Task 3's own instruction for a failed job, attempt 2 used `ci-evidence/207-final-2` and the key `207-13-2b`;
  attempt 1's lines are kept with the `ATTEMPT1_` prefix. Task 1's and Task 2's verify commands therefore match
  attempt 2 only with the `-2`/`2b` names; Task 3's verify passes as written.

## Operator decisions

- **207-13-A** (in `207-OPERATOR-DECISIONS.md`): types regenerated on a reset database, against the brief's rule.

## Verification

| Check | Result |
|---|---|
| Task 3 verify (as written in the plan) | `TASK3_VERIFY_OK` |
| `refs/evidence/207/ci` equals `PUSH_COMMIT`; `git diff --quiet HEAD PUSH_COMMIT -- . ':!.planning'` | yes; exit 0 |
| `attempt.sh bound 207-13-2b OPERATOR_REPLY plan=207-13 task=2` | exit 0 |
| Remote `ci-evidence/207-final-2` | names `984cf30cc` |
| `gh run view 48484705573` | `success`, 13/13 jobs `success`, `headSha` `984cf30cc` |
| `JOB=` lines with a conclusion other than success or skipped | 0 |
| VALIDATION rows `207-13-01` to `207-13-03` | present |

## Threat model

T-207-42: `PUSH_PLANNING_PATHS=0`, local scan `SCAN_EXIT=0` on both commits, the push made only at top level by the
orchestrator. T-207-43: `PUSH_TOUCHES_NON_MD=yes`, the run matched by `headSha`, read job by job and step by step.
T-207-SC: no new package; `dompurify` is an existing dependency moved within its range. No new security surface.

## Notes for later

- Regenerate Supabase types on a freshly reset database, before any pgTAP run (207-13-A); the brief's opposite rule is
  superseded for this workstream.
- `ci-evidence/207-final` (attempt 1, red) and `ci-evidence/207-final-2` (green) both stay on the remote.

## Self-Check: PASSED

- FOUND: `207-13-SUMMARY.md`, `evidence/207-13-ci-evidence.md`
- FOUND (ancestors of HEAD): `be5cb1103`, `216988577`, `0886c8984`, `75275cfec`, `21c3b68e8`
