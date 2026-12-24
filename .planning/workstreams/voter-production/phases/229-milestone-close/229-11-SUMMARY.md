---
phase: 229-milestone-close
plan: 11
subsystem: evidence, records
tags: [e2e, ci, CLOSE-01, CLOSE-02, CLOSE-03]
requires: [229-10]
provides:
  - "the proof of the milestone's final code"
  - "the milestone's records"
metrics:
  completed: 2026-12-23
  tasks: 3 of 3
---

# Phase 229 Plan 11: Final Evidence and Records Summary

The code commit judged here is **a1b2a352be**. One complete full run and one CI run are green on it, at the first attempt.

**Superseded:** the contrast scan (229-12) and a test fix came after it. The final proofs are `229-close-full-3`, 1346 of 1346, and CI run [51489075786](https://github.com/OpenVAA/voting-advice-application/actions/runs/51489075786), 12 of 12 jobs, both on 80037323d8. The CI run between them failed one test; `229-VALIDATION.md` § Final result has the cause.

| Proof | Result |
| --- | --- |
| `tests/e2e-runs/229-close-full`, head bf3a0b44a7 | 1342 of 1342, none skipped or flaky, 85 minutes, wrapper exit 0, no void marker |
| `e2e_check.py green` against `229-01-admin-access-4` and the overrides | every project at its expected count |
| CI run 51370768365, branch `ci-evidence/229-milestone-close` | 12 of 12 jobs green |

CI: https://github.com/OpenVAA/voting-advice-application/actions/runs/51370768365

| CI job | Result |
| --- | --- |
| secret-scan, dependency-audit, docker-image-build, infra-validate, skill-drift-check, sql-lint, node-engine-range-negative-control, dev-seed-integration | success |
| frontend-and-shared-module-validation | success |
| e2e-tests | success, 65 minutes of 125 |
| e2e-visual | success, 5 minutes |
| webkit-video | success, 45 minutes |

## Deviations from the plan

- The walk ended before the final run, so its fixes are in the proven code, and CLOSE-02 is ticked and not left open. Kalle's word on 2026-12-23: "Walk is finished". The plan's check that CLOSE-02 is unticked therefore no longer applies.
- The checks on the walk's fixes, and the questions table's word break Kalle asked for, are in 229-10-FOLLOWUP.md.

## Left

- What nobody checked by hand: 229-WALK.md, section 8.
- The owed list: `.planning/PROJECT.md`, § v2.20.
- A later product or test change reopens CLOSE-01.
