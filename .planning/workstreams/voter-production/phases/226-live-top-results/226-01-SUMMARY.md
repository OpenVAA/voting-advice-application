---
phase: 226-live-top-results
plan: 01
subsystem: app-shared settings
tags: [settings, zod, results-preview, neutrality]
requires: []
provides:
  - "RESULTS_PREVIEW_CONTENTS, RESULTS_PREVIEW_ENTITY_TYPES, RESULTS_PREVIEW_MAX, RESULTS_PREVIEW_DEFAULT_NUM_RESULTS"
  - "ResultsPreviewContent, ResultsPreviewEntityType, ResultsPreviewSettings, ResolvedResultsPreview"
  - "resolveResultsPreview({ resultsPreview, minimumAnswers })"
  - "DynamicSettings.questions.resultsPreview (required, shipped off)"
  - "StoredSettingsSchema questions.resultsPreview (caught to absent)"
affects: [226-02, 226-03, 226-04, 226-05, 226-06, 226-07, 226-08]
tech-stack:
  added: []
  patterns: ["as-const vocabulary + derived type + resolver (questionWeights.ts shape)", "caught strict stored member (.optional().catch(undefined))"]
key-files:
  created:
    - packages/app-shared/src/settings/resultsPreview.ts
    - packages/app-shared/src/settings/resultsPreview.test.ts
  modified:
    - packages/app-shared/src/index.ts
    - packages/app-shared/src/settings/dynamicSettings.type.ts
    - packages/app-shared/src/settings/dynamicSettings.ts
    - packages/app-shared/src/data/schemas/storedSettings.schema.ts
    - packages/app-shared/src/data/schemas/storedSettings.schema.test.ts
decisions:
  - "resolveResultsPreview treats a non-number numResults like a non-finite one (falls back to 3) via a typeof guard rather than a cast"
  - "Stored resultsPreview.contents stays open strings; no schema-parity type for this setting"
metrics:
  duration: ~15 min
  completed: 2026-12-20
  tasks: 2
  files: 7
---

# Phase 226 Plan 01: Results preview setting Summary

`questions.resultsPreview` added to `@openvaa/app-shared`. It ships off (`enabled: false`), uses a strict stored-schema member that turns a bad value into absent without dropping the other `questions` members, and has a `resolveResultsPreview` resolver. The resolver clamps `numResults` to 1..10, raises `minAnswers` to at least `matching.minimumAnswers`, and drops content parts it does not know.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | resultsPreview module and resolver (red first) | 973c3aa03 | resultsPreview.ts, resultsPreview.test.ts, index.ts |
| 2 | Setting type, shipped default, strict stored member + rejection tests (red first) | 7c17894d2 | dynamicSettings.type.ts, dynamicSettings.ts, storedSettings.schema.ts, storedSettings.schema.test.ts |

## TDD record

- Task 1 RED: `vitest run src/settings/resultsPreview.test.ts` failed because the module did not exist yet ("Test Files 1 failed, no tests"). GREEN: 9/9 pass.
- Task 2 RED: the new `describe('StoredSettingsSchema — questions.resultsPreview')` failed 10 of 10 tests. GREEN: 10/10 pass.
- The tests and the implementation were committed together in each task's commit, following phase 225's `feat[package]` precedent. No separate `test(...)` commits exist. The failing runs above are the record that the tests failed first.

## Test counts

- `@openvaa/app-shared` vitest went from 738 to 757 tests (+19: 9 resolver, 10 schema) in 40 files, all green. No existing expectation was changed.
- `@openvaa/dev-seed` `tests/templates/base-app-settings.test.ts`: 15/15 green. dev-seed `tsc --noEmit` is clean.
- No frontend unit test contains `showResultsLink`, so the plan's frontend default-settings snapshot check does not apply.
- E2E: none. The plan prescribes no E2E run, since there is no frontend or runtime change.

## Gates

- `yarn build --filter=@openvaa/app-shared` passed. `yarn workspace @openvaa/app-shared lint` exited 0. app-shared `tsc --noEmit` is clean. Prettier is clean.
- Frontend `svelte-check` passed for everything in settings. It reports 5 errors, all in `apps/frontend/src/lib/utils/markdown.ts` (implicit-any and `parser` in the marked renderer). This plan does not touch that file, so they are out of scope.

## Deviations from Plan

None that change behaviour. One small implementation detail: the resolver checks `typeof requested === 'number' && Number.isFinite(requested)` instead of casting, so an absent `numResults` also falls back to the default of 3. The plan's "non-finite → default" rule already covers this.

## Flag list for the localized-images branch

- **Changed:** `packages/app-shared/src/data/schemas/storedSettings.schema.ts`. It has a new `questions.resultsPreview` member, a new import of `RESULTS_PREVIEW_ENTITY_TYPES`, and one extended doc sentence in the partial-preserve exceptions paragraph.
- **Changed:** `packages/app-shared/src/settings/dynamicSettings.type.ts` (new required `questions.resultsPreview` and its import) and `packages/app-shared/src/settings/dynamicSettings.ts` (shipped default).
- **Unchanged:** storedImage, storedCustomization and staticSettings schemas, `ImageSlot.svelte`, `brandingActions.ts`, `brandingUpload.ts`, the provider's customization resolution, and the account mail settings.

## Threat model

- T-226-01: mitigated. The strict member uses `.int().min()` and `.catch(undefined)`, and schema tests pin six rejections. The resolver clamps values and filters `contents`, and resolver tests pin both.
- T-226-02: mitigated. The schema test pins `enabled: false` as shipped, `contents: []` is supported and tested, and the TSDoc on both the type and the setting names the anchoring and steering trade-off.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: packages/app-shared/src/settings/resultsPreview.ts
- FOUND: packages/app-shared/src/settings/resultsPreview.test.ts
- FOUND: commit 973c3aa03
- FOUND: commit 7c17894d2
