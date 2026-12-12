---
phase: 211-ranking-answers-in-the-data-model-and-matching
plan: 02
subsystem: data-model
tags: [preference-order, ranking, data, matching, frontend-placeholder]
requires:
  - "211-01: normalizePreferenceOrder / preferenceOrderDimensions in @openvaa/core"
provides:
  - "PreferenceOrderQuestion (QUESTION_TYPE.PreferenceOrder, OBJECT_TYPE.PreferenceOrderQuestion) in @openvaa/data"
  - "getEffectiveRankingBounds; effectiveMin / effectiveMax / requiresCompleteRanking getters"
  - "isPreferenceOrderQuestion guard; isChoiceQuestion widened; isMultipleChoiceQuestion unchanged"
  - "DataRoot.formatAnswer ranking branch"
  - "QuestionInput unsupported-question placeholder for a type with no input kind"
affects:
  - "Phase 212 (storage of bounds, provider lift) reads min/max and the effective getters"
  - "Phase 213 replaces the QuestionInput placeholder entry with the ranking input"
tech-stack:
  added: []
  patterns:
    - "Variant registration through the data skill's extension-patterns steps"
    - "Record<QuestionType, InputProps['type'] | undefined> as the no-input marker"
key-files:
  created:
    - packages/data/src/objects/questions/variants/preferenceOrderQuestion.ts
    - packages/data/src/objects/questions/variants/preferenceOrderQuestion.type.ts
    - packages/data/src/objects/questions/variants/preferenceOrderQuestion.test.ts
    - apps/frontend/src/lib/components/input/QuestionInput.svelte.test.ts
    - apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte.test.ts
  modified:
    - packages/data/src/objects/questions/base/questionTypes.ts
    - packages/data/src/objects/questions/base/answer.type.ts
    - packages/data/src/objects/questions/variants/variants.ts
    - packages/data/src/core/objectTypes.ts
    - packages/data/src/internal.ts
    - packages/data/src/index.ts
    - packages/data/src/testUtils/testData.ts
    - packages/data/src/utils/typeGuards.ts
    - packages/data/src/utils/typeGuards.test.ts
    - packages/data/src/utils/formatAnswer.type.ts
    - packages/data/src/root/dataRoot.ts
    - packages/data/src/root/dataRoot.test.ts
    - packages/data/README.md
    - apps/frontend/src/lib/components/input/QuestionInput.svelte
    - .claude/skills/data/object-model.md
    - .claude/skills/data/SKILL.md
    - .claude/skills/data/extension-patterns.md
decisions:
  - "PreferenceOrderQuestion's raw min/max getters landed in Task 1, not Task 2: DataAccessor<PreferenceOrderQuestionData> requires them for the class to compile"
  - "isAnswered narrows ensured.value with isMissingValue before counting, because Answer's value type includes MissingValue"
  - "QuestionInput's regression pin looks for [role=\"combobox\"], the element the select-multiple Input actually renders (it has no <select>)"
metrics:
  duration: "~60 min (of which ~42 min E2E)"
  completed: 2026-12-10
  tasks: 3
  files: 22
requirements-completed: [DATA-01, DATA-02, DATA-03, MATCH-01]
---

# Phase 211 Plan 02: PreferenceOrderQuestion in @openvaa/data Summary

`PreferenceOrderQuestion` is now a registered, matchable `@openvaa/data` question whose `Array<Id>` ranking validates (stale ids dropped, duplicates/malformed items and `[]` missing), is bounded only in `isAnswered` through `getEffectiveRankingBounds`, encodes for matching by delegating in one line to the core `normalizePreferenceOrder`, formats in rank order, and renders the unsupported-question message in both the Contestant App's `QuestionInput` and the voter's `OpinionQuestionInput`.

## Tasks

| Task | Name | Commit | Key files |
|------|------|--------|-----------|
| 1 | A preferenceOrder question loads into a DataRoot and normalizes through the core helper | ba2e09ed0 | preferenceOrderQuestion.ts/.type.ts/.test.ts, questionTypes.ts, answer.type.ts, variants.ts, objectTypes.ts, internal.ts, index.ts, testData.ts, skill + README listings |
| 2 | Ranking answers validate, bound, guard and format | e1aab3066 | preferenceOrderQuestion.ts, typeGuards.ts, formatAnswer.type.ts, dataRoot.ts, tests, extension-patterns.md, SKILL.md freshness |
| 3 | QuestionInput placeholder, voter input renders no checkboxes, Contestant App projects green | 19e49927d | QuestionInput.svelte + two component tests |

## Red-first and mutation evidence

- **Task 1 tracer (red):** `yarn turbo run test:unit --filter=@openvaa/data` failed: `preferenceOrderQuestion.test.ts` threw "Test setup error: Test data does not contain a PreferenceOrder question" (1 file failed, 48 passed). Green after the registration: 49 files, 307 tests.
- **Task 2 behaviour (red):** 12 failing tests in 3 files: the format case (hit `Unsupported question type`), two guard cases (missing `isPreferenceOrderQuestion`), stale-id drop and `[]`-is-missing (inherited all-or-nothing `_ensureValue`), and every bounds case (missing `getEffectiveRankingBounds` and getters). Green after: 49 files, 325 tests, including the 325-ranking n = 5 parity test.
- **Task 2 widened-guard mutation:** adding `|| obj.objectType === OBJECT_TYPE.PreferenceOrderQuestion` to `isMultipleChoiceQuestion` made 2 tests fail: "A ranking question is not a multiple-choice categorical question" and "Should format a ranking answer in rank order" (the categorical branch caught it first). Restored from a scratch copy; `git diff` on `typeGuards.ts` showed only the intended edits; 325/325 green again.
- **Task 3 component tests (red):** against the unmodified `QuestionInput`, both ranking cases failed with `TypeError: Cannot read properties of undefined (reading 'startsWith')` (no answer) and `(reading 'endsWith')` (with an answer). The `OpinionQuestionInput` case passed unmutated, as expected.
- **Task 3 widened-guard mutation through dist:** same mutation, `yarn turbo run build --filter=@openvaa/data`, then the `OpinionQuestionInput` test failed: `expected 'Ranking     One   Two   Three ' to contain 'error.unsupportedQuestion'` (the choices rendered as checkboxes). Restored, rebuilt, green.
- **Task 3 green:** `npx vitest run src/lib/components/input src/lib/components/questions/OpinionQuestionInput.svelte.test.ts`: 22 files, 342 tests passed. `yarn workspace @openvaa/frontend typecheck`: 0 errors (2 warnings, both in `src/routes/spike/preference-order/RankingButtons.svelte`, which this plan does not touch).

## Gates

- `yarn turbo run test:unit typecheck lint --filter=@openvaa/data`: green (core is built and tested as a dependency).
- `yarn assert:comment-hygiene`: exit 0 after every task.
- Prettier check on all touched files: clean.

## E2E

All three runs at HEAD `19e49927d` (the plan's last code commit), one project per run, sequential, no overlap with another wrapper. None has a `VOID-host-suspend.txt`. The plan's `summary.json` verify gate passes for all three.

| Run dir | Wrapper exit | Listed total | counts.total | passed | failed / flaky / skipped / didNotRun |
|---------|--------------|--------------|--------------|--------|--------------------------------------|
| tests/e2e-runs/211-02-contestant-journey | 0 | 7 | 7 | 7 | 0 / 0 / 0 / 0 |
| tests/e2e-runs/211-02-contestant-a11y-scan | 0 | 51 | 51 | 51 | 0 / 0 / 0 / 0 |
| tests/e2e-runs/211-02-perm-candidate-editing | 0 | 820 | 820 | 820 | 0 / 0 / 0 / 0 |

Per-project tables:

- **contestant-journey:** contestant-journey 3/3, data-setup-base 1/1, data-setup-contestant-journey 1/1, data-teardown-base 1/1, data-teardown-contestant-journey 1/1.
- **contestant-a11y-scan:** contestant-a11y-scan 41/41, auth-setup 2/2, data-setup-base 1/1, data-setup-entity-selection 3/3, data-setup-passwordless-session 1/1, data-teardown-base 1/1, data-teardown-entity-selection 1/1, data-teardown-passwordless-session 1/1.
- **perm-candidate-editing** (the whole permanent chain, 113 projects, each passed == total): perm-candidate-editing 37/37, perm-contestant-nominations 164/164, perm-unnominated-entities 76/76, perm-organization-editing 47/47, admin-nomination-review 47/47, admin-contestants 46/46, contestant-entity-selection 48/48, contestant-entry-phone 67/67, contestant-entry-scan 45/45, contestant-a11y-scan 41/41, admin-account-flows 25/25, contestant-email-registration 17/17, and every remaining perm-*, data-setup-*, data-teardown-*, voter-* and contestant-* project in the chain at passed == total (the full table is in the run dir's `summary.json`).

Test-count delta against `206-full` (1018): **+0** for every project. `git diff --stat d8666e2dd..HEAD -- tests/` is empty; this plan adds, renames or changes no spec or fixture, so no title changes.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Raw `min`/`max` getters moved into Task 1**
- **Found during:** Task 1
- **Issue:** `implements DataAccessor<PreferenceOrderQuestionData>` requires a getter for every data property; the build failed with "missing the following properties ... min, max".
- **Fix:** Added the raw `min`/`max` getters (`?? null`, as `NumberQuestion`) in Task 1; Task 2 added the effective getters and validation as planned.
- **Files modified:** packages/data/src/objects/questions/variants/preferenceOrderQuestion.ts
- **Commit:** ba2e09ed0

**2. [Rule 1 - Bug] `isAnswered` narrowing**
- **Found during:** Task 2
- **Issue:** `ensured.value` is typed `Array<Id> | MissingValue`, so `.length` failed typecheck (TS18048).
- **Fix:** `if (!ensured || isMissingValue(ensured.value)) return false;` before counting.
- **Commit:** e1aab3066

**3. [Rule 1 - Bug in test] Regression-pin selector**
- **Found during:** Task 3
- **Issue:** The `select-multiple` Input renders a `[role="combobox"]`, not a `<select>`, so the multi-select regression pin failed against unmodified code for the wrong reason.
- **Fix:** The pin, and the "no input" checks for the ranking cases, query `[role="combobox"]` as well.
- **Commit:** 19e49927d

**4. TSDoc on `PreferenceOrderQuestionData`:** added an interface TSDoc (CLAUDE.md: every exported symbol), which the `NumberQuestionData` pattern lacks.

## Threat model

T-211-04: `_ensureValue` checks shape, uniqueness (before stale ids are dropped) and known ids; pinned by the validity cases. T-211-05: the `formatAnswer` branch ensures first and maps through `getChoices`, with no `getChoice(id)!` dereference; an unanswered ranking formats as the missing answer. T-211-06: impossible bounds throw `DataProvisionError` naming the question id and the bound; oversize bounds clamp. T-211-07: `type` and `inputProps` return `undefined` before any string method runs; pinned by the component tests, seen red first. No new surface beyond the register.

## Known Stubs

- `apps/frontend/src/lib/components/input/QuestionInput.svelte`: `[QUESTION_TYPE.PreferenceOrder]: undefined` renders `error.unsupportedQuestion`. Intentional placeholder (plan D-07/D-15); Phase 213 replaces it with the ranking input.

## Self-Check: PASSED

- FOUND: packages/data/src/objects/questions/variants/preferenceOrderQuestion.ts
- FOUND: packages/data/src/objects/questions/variants/preferenceOrderQuestion.type.ts
- FOUND: packages/data/src/objects/questions/variants/preferenceOrderQuestion.test.ts
- FOUND: apps/frontend/src/lib/components/input/QuestionInput.svelte.test.ts
- FOUND: apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte.test.ts
- FOUND: commit ba2e09ed0
- FOUND: commit e1aab3066
- FOUND: commit 19e49927d
