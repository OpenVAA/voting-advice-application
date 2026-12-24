---
phase: 225-question-weights
plan: 02
subsystem: settings
tags: [app-shared, settings, question-weights, auto-advance, schema, package]
requires: []
provides:
  - QUESTION_WEIGHT_PRESETS (half-normal-double 0.5/1/2, normal-double 1/2), QUESTION_WEIGHT_PRESET_NAMES, DEFAULT_QUESTION_WEIGHT
  - QuestionWeightOption, QuestionWeightPresetName, QuestionWeightsSetting and the strict QuestionWeightsSettingSchema (with a compile-time parity check)
  - getQuestionWeightOptions, resolveAutoAdvance
  - DynamicSettings.matching.questionWeights (shipped 'none') and DynamicSettings.questions.autoAdvance (no default)
  - StoredSettingsSchema members matching.questionWeights (caught) and questions.autoAdvance
affects: [225-05, 225-06, 225-07, 225-08, 225-09, feat/localized-branding-images]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - packages/app-shared/src/settings/questionWeights.ts
    - packages/app-shared/src/settings/questionWeights.test.ts
  modified:
    - packages/app-shared/src/index.ts
    - packages/app-shared/src/settings/dynamicSettings.type.ts
    - packages/app-shared/src/settings/dynamicSettings.ts
    - packages/app-shared/src/data/schemas/storedSettings.schema.ts
    - packages/app-shared/src/data/schemas/storedSettings.schema.test.ts
decisions:
  - A2 extra preset 'normal-double' (1, 2) added; A3 distinct weights enforced; A1 a rejected stored value parses as absent (weights off)
  - The barrel export sits in alphabetical order after ./settings/headerSettings rather than beside ./settings/videoSettings
metrics:
  duration: 30min
  completed: 2026-12-20
---

# Phase 225 Plan 02: Question weights and auto-advance settings Summary

`@openvaa/app-shared` now holds the weights vocabulary: two presets, the setting type `'none' | 'half-normal-double' | 'normal-double' | Array<{ weight; label? }>`, its strict schema, `getQuestionWeightOptions` and `resolveAutoAdvance`; `DynamicSettings` gains `matching.questionWeights` (shipped `'none'`) and `questions.autoAdvance` (unset), and the stored schema validates both.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | The questionWeights module | 7d048e38c | questionWeights.ts, questionWeights.test.ts, index.ts |
| 2 | DynamicSettings, defaults and the stored schema | b17465f09 | dynamicSettings.type.ts, dynamicSettings.ts, storedSettings.schema.ts, storedSettings.schema.test.ts |

## Behaviour

- `QuestionWeightsSettingSchema` = union of `'none'`, `z.enum(QUESTION_WEIGHT_PRESET_NAMES)` and a list of strict `{ weight: positive number, label?: LocalizedString }` with `min(2)`, exactly one weight 1 and distinct weights (each rule its own message). Zod 4's `z.number()` already refuses `Infinity`. `QuestionWeightsSettingSchemaParity` checks the schema against the type at compile time.
- `getQuestionWeightOptions('none')` → `[]`, a preset → its options, a list → itself.
- `resolveAutoAdvance({ autoAdvance, questionWeights })` → `autoAdvance ?? (no options)`.
- Stored schema: `matching.questionWeights: QuestionWeightsSettingSchema.optional().catch(undefined)`; `questions.autoAdvance: z.boolean().optional()`. The schema's doc comment names `matching.questionWeights` beside `contestantApp.questions` as the members whose invalid value parses as absent.

## Tests

- Red first: `questionWeights.test.ts` could not import the module; the five new stored-schema tests failed (shipped default undefined, unknown keys).
- Green: `questionWeights.test.ts` 19 tests (every accept and reject case of the plan's behaviour block, both presets' single default); stored schema: shipped `'none'`, rejected list parses to `{ matching: { minimumAnswers: 3 } }`, preset unchanged, `autoAdvance: false` accepted, `'no'` rejected at `questions.autoAdvance`. app-shared 738 tests in 39 files.

## Checks

- `yarn build --filter=@openvaa/app-shared` green; frontend `yarn check` 0 errors, 0 warnings (4356 files).
- Lint chain `LINTCHAIN_OK`; `yarn test:unit` 27 of 27 turbo tasks (app-shared 738, frontend 14032 passed / 33 skipped).
- `grep "questionWeights: 'none'" dynamicSettings.ts` finds the default; `grep autoAdvance dynamicSettings.ts` finds nothing.
- No E2E run (shipped default `'none'`, nothing served changes). Delta 0.

## Deviations from Plan

- The barrel line went in alphabetical order (after `./settings/headerSettings`) instead of directly beside `./settings/videoSettings`. No other deviation.

## Flags for Kalle's localized-images branch

- **Changed:** `packages/app-shared/src/data/schemas/storedSettings.schema.ts` — new members `matching.questionWeights` (`.optional().catch(undefined)`), `questions.autoAdvance`, a new import of `QuestionWeightsSettingSchema` and one sentence of the schema's doc comment (the partial-preserve exceptions). Also `storedSettings.schema.test.ts` (header sentence and a new describe at the end) and `dynamicSettings.type.ts` / `dynamicSettings.ts` (`matching`, `questions`).
- **Unchanged:** storedImage, storedCustomization and staticSettings schemas, ImageSlot.svelte, brandingActions.ts, brandingUpload.ts, the provider's customization resolution, account mail settings.

## Self-Check: PASSED

The two created files exist; commits 7d048e38c and b17465f09 are in `git log`.
