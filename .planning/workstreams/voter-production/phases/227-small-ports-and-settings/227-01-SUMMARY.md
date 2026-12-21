---
phase: 227-small-ports-and-settings
plan: 01
subsystem: app-shared settings
tags: [settings, matching, few-candidates, customData]
requires: []
provides:
  - "matching.distanceMetric (DISTANCE_METRIC_NAMES, DistanceMetricName)"
  - "elections.fewNominationsWarning (FewNominationsWarningSettings) and the pure rule isFewNominations / fewNominationTypes / fewNominationsWarningOn"
  - "questions.showQuestionNumber, questions.showArgumentsInBasicInfo"
  - "CustomData['Question'].rangeLabels"
affects: [227-02, 227-03, 227-04, 227-05, 227-06, 227-07, 227-08, 227-09, 227-10, 227-11]
key-files:
  created:
    - packages/app-shared/src/settings/fewNominationsWarning.ts
    - packages/app-shared/src/settings/fewNominationsWarning.test.ts
  modified:
    - packages/app-shared/src/index.ts
    - packages/app-shared/src/settings/dynamicSettings.type.ts
    - packages/app-shared/src/settings/dynamicSettings.ts
    - packages/app-shared/src/data/schemas/storedSettings.schema.ts
    - packages/app-shared/src/data/schemas/storedSettings.schema.test.ts
    - packages/app-shared/src/data/customData.type.ts
    - packages/app-shared/src/utils/mergeSettings.test.ts
decisions:
  - "Shipped fewNominationsWarning default is { thresholds: {}, showIn: ['results', 'picker'] }: no threshold, so no warning anywhere"
  - "DISTANCE_METRIC_NAMES lives in app-shared; the name-to-DISTANCE_METRIC mapping stays in the frontend, so app-shared does not depend on @openvaa/matching"
metrics:
  completed: 2026-12-21
  tasks: 2
---

# Phase 227 Plan 01: Settings and rangeLabels key in app-shared Summary

The four Phase 227 settings (`matching.distanceMetric`, `elections.fewNominationsWarning`, `questions.showQuestionNumber`, `questions.showArgumentsInBasicInfo`) ship off or unchanged. The two structured ones are strict stored members that are caught to absent when invalid. A pure few-candidates rule module is added, and `CustomData['Question'].rangeLabels` is typed.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | Few-candidates module, red tests first | 0708a4c1c |
| 2 | Setting types, shipped defaults, strict stored members, rangeLabels key | 04a817f17 |

## TDD record

- **Task 1:** red came first. Before `fewNominationsWarning.ts` existed, the test file failed on its import, with no tests run. After the module was added, 11/11 tests passed.
- **Task 2:** red came first. With the settings source edits held back and the schema still unchanged, 20 new tests failed. The one new test that passed was the merge case for stored `showIn: []`. It is a whole-array replacement, which `mergeSettings` already did, so it pins existing behaviour. After the source change, all tests passed.
- **app-shared totals:** 41 files and 789 tests pass. `yarn build --filter=@openvaa/app-shared` and `yarn workspace @openvaa/app-shared lint` are both clean.

## Notes for later plans

- `fewNominationTypes({ counts, setting, place })` returns the warned types in the order candidate, then organization. A type missing from `counts` never warns, and a count of zero is never "few".
- `fewNominationsWarningOn({ setting, place })` is the cheap guard to call before counting nominations.
- `matching.distanceMetric` is typed `'manhattan' | 'euclidean'`. Plan 03 maps it to `DISTANCE_METRIC`.
- `rangeLabels` is typed as resolved strings (`top?`, `bottom?`). The provider still has to resolve the stored `LocalizedString` values, and this plan adds no provider or validation code for it.
- There are no frontend tests that snapshot the default settings, so the grep for `showResultsLink` in `apps/frontend/src/**/*.test.ts` finds nothing. No code outside app-shared builds a full `DynamicSettings` literal.

## Flag list for Kalle's localized-images branch

- `packages/app-shared/src/data/schemas/storedSettings.schema.ts` changes in four places:
  - Three members are added: `matching.distanceMetric`, `elections.fewNominationsWarning`, and the two booleans in `questions`.
  - Two imports are added.
  - The header doc's sentence listing the members caught to absent now includes the two new caught members.
- `packages/app-shared/src/settings/dynamicSettings.type.ts` and `dynamicSettings.ts` change. The lead sentence of the `elections` block is amended.
- `packages/app-shared/src/data/customData.type.ts` changes: `Question.rangeLabels` is added.

## Deviations from Plan

- The mergeSettings default and merge cases went into the existing `packages/app-shared/src/utils/mergeSettings.test.ts`, which the plan allows. That file is not in the plan's `files_modified` list.
- STATE.md and ROADMAP.md were not edited, as the orchestrator instructed, although the plan's verification asked for it.

Otherwise the plan was executed as written.

## E2E

No E2E run, delta 0. The plan changes no frontend code.

## Self-Check: PASSED

- Both created files exist, and both commits (0708a4c1c, 04a817f17) are in `git log`.
