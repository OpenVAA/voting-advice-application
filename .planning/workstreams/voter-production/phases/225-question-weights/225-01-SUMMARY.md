---
phase: 225-question-weights
plan: 01
subsystem: matching
tags: [matching, question-weights, package]
requires: []
provides:
  - createSubspace({ questions, subset, questionWeights? }) keeping the subset's base weights
  - MatchingAlgorithm.match weighting every question group's submatch with options.questionWeights
  - golden test (all-default weights equal the unweighted result) and category weight tests
affects: [225-05]
tech-stack:
  added: []
  patterns: []
key-files:
  created: []
  modified:
    - packages/matching/src/space/createSubspace.ts
    - packages/matching/src/algorithms/matchingAlgorithm.ts
    - packages/matching/src/algorithms/matchingAlgorithm.type.ts
    - packages/matching/tests/space.test.ts
    - packages/matching/tests/algorithms.test.ts
    - packages/matching/README.md
    - .claude/skills/matching/algorithm-reference.md
decisions:
  - Weights apply to category submatches unconditionally (D-01); no opt-in option
metrics:
  duration: 25min
  completed: 2026-12-20
---

# Phase 225 Plan 01: Weighted category submatches Summary

`@openvaa/matching` now weights category submatches with the same `questionWeights` as the overall distance: `createSubspace` gives each subset question its base weight (default 1) and every other question 0, and `MatchingAlgorithm.match` passes `options.questionWeights` to it.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Weighted subspaces, red tests first | f1a8d0157, a0c8eed11 | createSubspace.ts, matchingAlgorithm.ts, matchingAlgorithm.type.ts, space.test.ts, algorithms.test.ts |
| 2 | README, skill reference, package gates | c309661ab | README.md, algorithm-reference.md |

## Tests

- Red first: with the tests written and the source unchanged, 4 failed (`createSubspace` base-weight case, the weighted-category, one-category and zero-weight cases; the golden and the scaling test's global part passed already, as expected for the default path).
- Green after the change: matching 72 tests in 6 files.
- New `describe('question weights and submatches')` in `algorithms.test.ts` on a fixture of Likert-5, Likert-7, 2-choice and 4-choice categorical questions (subdimensions covered), two groups and four targets (one with a missing answer):
  - golden: all ids weighted 1 deep-equals no `questionWeights` (targets, order, global and every submatch distance) (WEIGHT-03)
  - `{ likert5: 2, categorical2: 0.5 }` gives the hand-computed weighted Manhattan value globally and in both groups (WEIGHT-04)
  - a weighted group differs from its unweighted value
  - one group holding every question: each submatch equals the global distance under non-default weights
  - a group whose only question has weight 0: distance `COORDINATE.Extent / 2`
- `space.test.ts`: `createSubspace` with `questionWeights` keeps a subset question's weight 2 and ignores a weight outside the subset.

## Checks

- `yarn build --filter=@openvaa/matching` green.
- Lint chain (turbo lint, tests eslint, typecheck:tests, turbo typecheck, supabase typecheck with DENO_CERT, every `assert:*`): first run failed on `func-style` in the new golden test (fixed in a0c8eed11); rerun `LINTCHAIN_OK`.
- `yarn test:unit` (DENO_CERT set, after `openvaa-stack-up`): 27 of 27 turbo tasks successful.
- `grep -n "disregarded\|not applied to the subgroups" packages/matching/src` finds nothing; `grep -n "keep their weights"` finds step 4c of the skill reference.
- No E2E run (nothing served changes). Delta 0.

## Deviations from Plan

**1. [Rule 1 - Lint] Golden-test helper written as an arrow function**
- **Found during:** the lint chain
- **Fix:** `summarize` is a function declaration; separate commit a0c8eed11 (the earlier commits were not yet pushed, but history is not rewritten in this workflow).

**2. [Environment] Local Supabase stack was down at the first `yarn test:unit`**
- `@openvaa/dev-seed`'s integration test failed with `fetch failed`; `openvaa-stack-up` was run and the suite re-run.

## Flags for Kalle's localized-images branch

None of these changed in this plan: storedSettings, storedImage, storedCustomization or staticSettings schemas, ImageSlot.svelte, brandingActions.ts, brandingUpload.ts, the provider's customization resolution, account mail settings.

## Self-Check: PASSED

Commits f1a8d0157, c309661ab and a0c8eed11 are in `git log`; the modified files exist.
