---
phase: 211-ranking-answers-in-the-data-model-and-matching
plan: 01
subsystem: core/matching
tags: [preference-order, ranking, matching, kendall-tau, core]
requires: []
provides:
  - "normalizePreferenceOrder({ choiceIds, ranking }) in @openvaa/core"
  - "preferenceOrderDimensions(choiceCount) in @openvaa/core"
affects: [211-02, 211-03]
tech-stack:
  added: []
  patterns: ["pairwise preference encoding (one coordinate per choice pair, row-major i < j)", "Map<Id, number> rank table (never a plain object keyed by id)"]
key-files:
  created:
    - packages/core/src/matching/preferenceOrder.ts
    - packages/core/src/matching/preferenceOrder.test.ts
  modified:
    - packages/core/src/index.ts
decisions:
  - "The core barrel export of preferenceOrder sits after missingValue.type (alphabetical), not between matchableQuestion.type and missingValue: the simple-import-sort/exports lint rule requires sorted exports"
metrics:
  duration: "~10 min"
  completed: 2026-12-10
  tasks: 2
  files: 3
requirements-completed: [MATCH-01]
---

# Phase 211 Plan 01: Pairwise preference-order encoding in @openvaa/core Summary

One `@openvaa/core` helper, `normalizePreferenceOrder`, turns a best-first ranking of a question's choices into one `COORDINATE.Max`/`Min`/`Neutral` coordinate per choice pair (a scalar for two choices, all-missing for a missing or empty ranking), with `preferenceOrderDimensions` giving the matching dimension count; both are exported from the built package and pinned by tests including the exhaustive n = 4 Kendall tau equality.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Encoding helper through the built barrel (tracer, red first) | 2eab52108 | preferenceOrder.ts, preferenceOrder.test.ts, index.ts |
| 2 | Whole contract pinned by tests, with mutations M1-M3 | ba87aba6d | preferenceOrder.test.ts |

## Red-first evidence (Task 1)

Before `preferenceOrder.ts` existed, `yarn turbo run test:unit --filter=@openvaa/core` failed:

```
FAIL  src/matching/preferenceOrder.test.ts [ src/matching/preferenceOrder.test.ts ]
Error: Cannot find module './preferenceOrder' imported from .../packages/core/src/matching/preferenceOrder.test.ts
Test Files  1 failed | 3 passed (4)
```

After the implementation: 4 files, 9 tests passed; typecheck green; `node --input-type=module -e "await import('@openvaa/core')"` found `normalizePreferenceOrder` and `preferenceOrderDimensions(4) === 6` in the built `dist`.

## Mutation results (Task 2)

Each was a temporary edit of `preferenceOrder.ts`, run with `vitest run src/matching/preferenceOrder.test.ts`, then restored with `git checkout --`; the final `git diff --exit-code HEAD -- packages/core/src/matching/preferenceOrder.ts` was clean.

- **M1** (an unranked pair emits `MISSING_VALUE` instead of `Neutral`): red, 1 failed / 10 passed: `normalizePreferenceOrder > ranks every ranked choice above every unranked one and leaves unranked pairs neutral`.
- **M2** (an empty or missing ranking gives all-`Neutral`): red, 2 failed / 9 passed: `returns a scalar missing value for a missing or empty ranking of two choices` and `returns all-missing coordinates for a missing or empty ranking of more than two choices`.
- **M3** (two choices give a one-item array, both in the encoded and the missing branch): red, 2 failed / 9 passed: `returns a scalar coordinate for two choices` and `returns a scalar missing value for a missing or empty ranking of two choices`.

No mutation left the suite green, so no test needed strengthening.

## Verification

- `yarn turbo run test:unit typecheck lint --filter=@openvaa/core`: 5/5 tasks green, 19 core tests passed (11 new in `preferenceOrder.test.ts`).
- `yarn assert:comment-hygiene`: exit 0, 0 violations.
- Prettier check on the three files: clean.

## E2E

No targeted E2E run: the plan adds two functions that no route, spec or fixture calls yet, so no E2E project drives code it changes. Test-count delta against `206-full` (1018): **+0**. The phase's closing full run (plan 211-04) covers it.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Barrel export placement**
- **Found during:** Task 1
- **Issue:** The plan put `export * from './matching/preferenceOrder';` between `matchableQuestion.type` and `missingValue`; core lint (`simple-import-sort/exports`) rejected it.
- **Fix:** `eslint --fix` moved it after `export * from './matching/missingValue.type';`. The barrel line itself (the key link) is unchanged.
- **Files modified:** packages/core/src/index.ts
- **Commit:** 2eab52108

## Threat model

T-211-01 (repeated ids): stated in the TSDoc as the caller's precondition. T-211-02: the rank table is a `Map<Id, number>`. No new surface beyond the register.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: packages/core/src/matching/preferenceOrder.ts
- FOUND: packages/core/src/matching/preferenceOrder.test.ts
- FOUND: commit 2eab52108
- FOUND: commit ba87aba6d
