---
phase: 211-ranking-answers-in-the-data-model-and-matching
plan: 03
subsystem: matching
tags: [preference-order, ranking, matching, kendall-tau, missing-values]
requires:
  - "normalizePreferenceOrder / preferenceOrderDimensions in @openvaa/core (211-01)"
provides:
  - "RankedPreferenceQuestion in @openvaa/matching"
  - "MatchingAlgorithm.match drops a question whose reference answer normalises to all-missing"
affects: [211-04, frontend matching]
tech-stack:
  added: []
  patterns: ["matching example question validating ids then delegating to the core encoding helper", "reference filter on normalised values (isMissingValue)"]
key-files:
  created:
    - packages/matching/src/question/rankedPreferenceQuestion.ts
    - packages/matching/tests/rankedPreference.test.ts
    - apps/frontend/src/lib/utils/matching/allMissingReference.test.ts
  modified:
    - packages/matching/src/question/index.ts
    - packages/matching/src/algorithms/matchingAlgorithm.ts
    - packages/matching/tests/algorithms.test.ts
    - packages/matching/README.md
    - .claude/skills/matching/SKILL.md
    - .claude/skills/matching/algorithm-reference.md
decisions:
  - "RankedPreferenceQuestion rejects a repeated id with its own message ('Choice with id X is ranked more than once.') and a non-string item before delegating, so the core helper's uniqueness precondition always holds"
  - "The reference filter calls normalizeValue without a try/catch: a malformed voter answer still throws, only an all-missing normalisation drops its question"
metrics:
  duration: "~25 min"
  completed: 2026-12-10
  tasks: 3
  files: 9
requirements-completed: [MATCH-01, MATCH-02, MATCH-03, MATCH-04]
---

# Phase 211 Plan 03: RankedPreferenceQuestion and the all-missing reference filter Summary

`@openvaa/matching` gains `RankedPreferenceQuestion`, which validates a best-first id list and delegates to `@openvaa/core`'s `normalizePreferenceOrder`; through the real `MatchingAlgorithm` it reproduces every worked number, the exhaustive Kendall tau (n = 4) and penalty-1/2 (n = 5 top-k) equalities, the 0.2083 / 0.1944 weighting and a 0.1667 SubMatch; and `MatchingAlgorithm.match` now drops a question whose voter answer normalises to all-missing instead of throwing for the whole result.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | RankedPreferenceQuestion tracer through MatchingAlgorithm (red first) | b894ba2e7 | rankedPreferenceQuestion.ts, question/index.ts, rankedPreference.test.ts, SKILL.md, algorithm-reference.md, README.md |
| 2 | Worked distances, properties, weighting, SubMatch, class cases; M1/M2 | 43786c11a | rankedPreference.test.ts |
| 3 | All-missing reference filter, red first in both packages; pins; listings | 3f576e596 | algorithms.test.ts, matchingAlgorithm.ts, allMissingReference.test.ts, algorithm-reference.md, README.md |

## Red-first evidence

**Task 1 tracer** (before the class existed), `yarn turbo run test:unit --filter=@openvaa/matching`:

```
FAIL tests/rankedPreference.test.ts > ... > a swap of the top two choices gives the Kendall distance 1/6
TypeError: RankedPreferenceQuestion is not a constructor
FAIL tests/rankedPreference.test.ts > ... > normalizeValue equals the core helper
Test Files 1 failed | 5 passed (6)   Tests 2 failed | 43 passed (45)
```

After: 6 files, 45 tests passed; typecheck and lint green.

**Task 3, matching package** (controls added, filter unchanged), `vitest run tests/algorithms.test.ts`:

```
FAIL ... > an empty ranking drops its question and the rest is matched as without it
Error: Missing coordinates in Positions are not allowed.
FAIL ... > a reference whose only answer is an empty ranking has no answers matching the questions
AssertionError: expected [Function] to throw error including 'Reference has no answers matching the…' but got 'Missing coordinates in Positions are …'
Tests 2 failed | 13 passed (15)
```

The two pins (partly missing vector, `normalizeValue` error propagation) passed before the change, as intended.

**Task 3, frontend real classes** (`DataRoot`, `MultipleChoiceCategoricalQuestion`, `SingleChoiceOrdinalQuestion` from the existing `@openvaa/data` dist; matching rebuilt without the filter):

```
FAIL ... > an empty multiple-choice selection drops its question      Error: Missing coordinates in Positions are not allowed.
FAIL ... > a stale multiple-choice id drops its question              Error: Missing coordinates in Positions are not allowed.
FAIL ... > a stale Likert id drops its question                       Error: Missing coordinates in Positions are not allowed.
FAIL ... > a voter whose only answer is an empty selection ...        AssertionError: ... but got 'Missing coordinates in Positions are …'
Tests 4 failed (4)
```

After the filter: matching 65/65 tests; frontend `src/lib/utils/matching` 5 files, 27 tests passed.

## Mutation results

Task 2 (temporary post-processing of the helper's output in `RankedPreferenceQuestion.normalizeValue`, restored with `git checkout --`; `git diff --exit-code HEAD` clean afterwards):

- **M1** (`Neutral` -> `MISSING_VALUE`): red, 5 failed / 13 passed: helper parity (tracer), Worked distances `Manhattan, RelativeMaximum` and `voter top-2 B>A, Manhattan, RelativeMaximum` (the top-k targets), the n = 5 penalty-1/2 property, and the n = 5 top-k parity. The Neutral-imputation worked rows stay green under M1 by construction: Neutral imputation maps the injected missing coordinate back to `Neutral`, so they cannot distinguish it; the RelativeMaximum rows and the property catch it.
- **M2** (`Neutral` -> `COORDINATE.Min`): red, 8 failed / 10 passed: tracer parity, all five worked-distance rows, the penalty-1/2 property and the top-k parity.

Task 3 pins (temporary edits of the filter, restored from a copy; suite 65/65 afterwards):

- **(a)** `some` -> `every` non-missing: red, 1 failed: `a partly missing reference vector is kept and throws in the distance step`.
- **(b)** `normalizeValue` wrapped in a try/catch that drops the question: red, 1 failed: `an error from normalizeValue propagates`.

## Verification

- `yarn turbo run test:unit typecheck lint --filter=@openvaa/matching`: green (65 tests).
- `git diff --exit-code --stat e92bfc452 -- packages/matching/src/space packages/matching/src/distance packages/matching/src/missingValue packages/matching/src/match`: no diff (MATCH-03).
- After `yarn turbo run build --filter='@openvaa/frontend^...'`: `(cd apps/frontend && npx vitest run src/lib/utils/matching)` 27/27.
- `yarn assert:comment-hygiene`: exit 0.
- Prettier: clean on every touched file.

## E2E (targeted, after the last code commit)

- Run dir: `tests/e2e-runs/211-03-voter-journey`, HEAD `3f576e596`, `--project voter-journey`.
- Listed total (`--list --project voter-journey`): 4 (data-setup-base 1, voter-journey 2, data-teardown-base 1).
- Result: wrapper exit 0, no void marker, preflight 1 success / 0 failures, counts total 4, passed 4, failed 0, flaky 0, skipped 0, didNotRun 0; every project in `byProject` fully passed; shared stack restore ok.
- Delta against `206-full`: **+0** (no spec or fixture touched; `git diff --stat d8666e2dd..HEAD -- tests/` is empty). `perm-org-matching` is covered by plan 211-04's full run.

## Deviations from Plan

None in behaviour. Minor notes:

- The repeated-id error has its own wording (`Choice with id X is ranked more than once.`); the plan only required that it throws.
- M1 did not turn the Neutral-imputation top-k worked rows red (indistinguishable by construction, see above); the n = 5 property and the RelativeMaximum top-k rows did, which is the coverage the plan asks for, so no test was strengthened.

## Threat model

T-211-08 mitigated (all-missing voter answers drop their question, proven red first in both packages). T-211-09 mitigated (propagation and partly-missing pins, each seen red under a mutation). T-211-10 mitigated (unknown and repeated ids throw before delegating; class unit cases). No new surface.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: packages/matching/src/question/rankedPreferenceQuestion.ts
- FOUND: packages/matching/tests/rankedPreference.test.ts
- FOUND: apps/frontend/src/lib/utils/matching/allMissingReference.test.ts
- FOUND: commits b894ba2e7, 43786c11a, 3f576e596
