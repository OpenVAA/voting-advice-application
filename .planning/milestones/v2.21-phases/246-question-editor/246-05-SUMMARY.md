---
phase: 246-question-editor
plan: 05
subsystem: admin question editor, pure form core
tags: [forms, validation, change-set, custom-data, choices, tdd]
requires: [246-01, 246-03, 246-04]
provides:
  - "questionForm.ts: QuestionFormModel, FormChoice, QuestionFormError, readQuestionForm, parseQuestionForm, validateQuestionModel, rowToFormModel, newQuestionFields, changedQuestionFields, customDataPatch, applyCustomDataPatch, TYPE_SETTING_KEYS, CHOICE_TYPES"
  - "scopeFields.ts: sameIdList, withUnofferedTypes, FORM_ENTITY_TYPES (lifted from categoryForm.ts)"
  - "choiceId.ts: newChoiceId, CHOICE_ID_PATTERN"
  - "externalId.ts: generateQuestionExternalId, QUESTION_EXTERNAL_ID_PATTERN, shared randomId"
affects: [246-08, 246-10, 246-11]
tech-stack:
  added: []
  patterns: ["one pure form module shared by browser and server: read, validate to codes, map row to model, model to smallest write", "custom_data merged through an owned-key patch"]
key-files:
  created:
    - apps/frontend/src/lib/admin/questions/questionForm.ts
    - apps/frontend/src/lib/admin/questions/questionForm.test.ts
    - apps/frontend/src/lib/admin/questions/scopeFields.ts
    - apps/frontend/src/lib/admin/questions/scopeFields.test.ts
    - apps/frontend/src/lib/admin/questions/choiceId.ts
    - apps/frontend/src/lib/admin/questions/choiceId.test.ts
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-05-e2e.md
  modified:
    - apps/frontend/src/lib/admin/questions/categoryForm.ts
    - apps/frontend/src/lib/admin/questions/externalId.ts
    - apps/frontend/src/lib/admin/questions/externalId.test.ts
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-applied-versions.txt
decisions:
  - "An error for a bound pair (minAboveMax, rangeEmpty) is placed on the lower bound's field, settings:<lowerKey>"
  - "A new code notNumber covers a non-numeric number-question bound, because the contract's code list had no code for that case"
  - "randomId in externalId.ts is exported, so that choiceId.ts draws through the same generator instead of duplicating it"
  - "allow_open and required are compared with null read as true, so an untouched form writes nothing. allow_open is still written whenever it differs from the effective flag, so the column ends equal to a stored custom_data.allowOpen override"
  - "A stored plain-text choice label counts as unchanged when the posted texts hold exactly that one text. This avoids changedQuestionFields needing a default locale"
metrics:
  duration: ~40 min
  completed: 2026-12-14
  tasks: 3
  files: 11
---

# Phase 246 Plan 05: Question form core Summary

The question editor now has a pure form core that is tested before any UI uses it. It reads a post strictly: a bad `choices.order` or an orphan choice input is `malformed`, and choice ids keep their JSON type. It validates each type with field codes, including `rangeEmpty` and `scaleFlat`. It maps a stored row to the form model, and builds the smallest change set. That change set merges locales, keeps unknown choice keys and job `custom_data` keys, and writes `allow_open` equal to a stored `allowOpen` override. The plan also lifts the shared scope helpers out of `categoryForm.ts` and adds the choice-id and question external-id generators.

## Exported API

- **`questionForm.ts`**
  - Types: `QuestionType`, `FormChoice`, `QuestionFormModel`, `QuestionFormField`, `QuestionFormCode`, `QuestionFormError`, `QuestionFormOptions`, `QuestionFormResult`, `CustomDataPatch`.
  - Constants: `CHOICE_TYPES`, `TYPE_SETTING_KEYS`.
  - Functions: `readQuestionForm`, `parseQuestionForm`, `validateQuestionModel`, `rowToFormModel`, `newQuestionFields`, `changedQuestionFields`, `customDataPatch`, `applyCustomDataPatch`.
- **`scopeFields.ts`**: `sameIdList`, `withUnofferedTypes` (now generic over the type string), `FORM_ENTITY_TYPES`.
- **`choiceId.ts`**: `CHOICE_ID_PATTERN`, `newChoiceId(existing)`, which draws again on a clash.
- **`externalId.ts`**: `QUESTION_EXTERNAL_ID_PATTERN`, `generateQuestionExternalId`, `randomId(prefix, length)`. `generateCategoryExternalId` behaves as before.

## Tasks

| Task | Name | Commits |
|------|------|---------|
| 1 | scopeFields lift, choiceId, generateQuestionExternalId | RED `1456e1620`, GREEN `fa38bbdd8` |
| 2 | questionForm.ts, RED then GREEN | RED `528d90a25`, GREEN `25499095a` |
| 3 | Gates and targeted E2E | `f2bd10afb` |

## RED/GREEN counts

- **Task 1 RED:** all 3 new test files failed. `scopeFields` and `choiceId` failed on missing modules. `externalId` failed with `generateQuestionExternalId is not a function`.
- **Task 1 GREEN:** `src/lib/admin/questions` passed 15 files and 179 tests. `categoryForm.test.ts` is unchanged (`git diff --stat` is empty).
- **Task 2 RED:** 49 of 49 failed against throwing stubs.
- **Task 2 GREEN:** 49 of 49 passed. `src/lib/admin/questions` passed 16 files and 228 tests.
- The RED commits are lint- and prettier-clean.

## Gate exits

| Gate | Exit |
|------|------|
| `yarn workspace @openvaa/frontend check` | 0 (0 errors, 0 warnings) |
| `npx vitest run src/lib/admin/questions "src/routes/admin/(protected)/questions"` | 0 (21 files, 361 tests) |
| `yarn assert:comment-hygiene` | 0 (0 violations) |
| `prettier --check` on touched files | 0 |
| `yarn lint:check` | 0 |

## E2E

| Project | Run dir | HEAD | Wrapper exit | Wrapper total / passed | Project total / passed | Baseline (245-full) | Delta | Pins |
|---------|---------|------|--------------|------------------------|------------------------|---------------------|-------|------|
| admin-questions | `tests/e2e-runs/246-05-admin-questions` | `25499095a` | 0 | 44 / 44 | 42 / 42 | 42 | 0 | exit 0, OK |

The applied-versions line reads `00001…00037 verdict=OK`. The run is not void. The plan changes no titles.

## Deviations from Plan

### Recorded rulings

- **UI-SPEC deviation (Open Question 1), as planned:** P2 refuses lowest = highest with `rangeEmpty` and lowest > highest with `minAboveMax`. An ordinal question whose values are all equal is refused with `scaleFlat`. A duplicate value among otherwise different values is not refused here.

### Auto-fixed issues

1. **[Rule 2 - Missing code] Added `notNumber` to `QuestionFormCode`.**
   - **Found during:** Task 2.
   - **Issue:** a number question's bound that is not a number had no code in the contract. Every other numeric setting is whole, so it reports `wholeNumber`.
   - **Fix:** the new `notNumber` code. 246-08 and 246-10 need a message for it.
   - **Commit:** `25499095a`.
2. **[Rule 3 - Blocking] `randomId` is exported, not private.**
   - **Found during:** Task 1.
   - **Issue:** `choiceId.ts` needs the same base-36 generator.
   - **Fix:** exporting it keeps a single implementation. The plan called it private only with the two external-id generators in mind.
   - **Commit:** `fa38bbdd8`.
3. **[Rule 3 - Blocking] `withUnofferedTypes` is generic, and `FORM_ENTITY_TYPES` moved with it.**
   - **Found during:** Task 1.
   - **Issue:** the old signature was typed against `QuestionCategoryFields`, and the function needs the offered-types list.
   - **Fix:** made it generic over the type string so that both the category and question forms can use it. Behaviour is unchanged, and `categoryForm.test.ts` passes untouched.
   - **Commit:** `fa38bbdd8`.

## Known Stubs

None.

## Self-Check: PASSED
