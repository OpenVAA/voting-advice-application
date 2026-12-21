---
phase: 228-analytics-and-research-hooks
plan: 03
subsystem: app-shared settings
tags: [settings, zod, research, test-conditions]
requires: []
provides:
  - "TEST_CONDITION_PARAM, TEST_CONDITION_NAME_PATTERN, TestConditionVariant, TestConditions, readTestConditionParam, testConditionVariant (exported from @openvaa/app-shared)"
  - "DynamicSettings.testConditions?: TestConditions (no default)"
  - "StoredSettingsSchema with a caught testConditions member (variants validated by the strict StoredSettingsBaseSchema)"
affects: [228-04, 228-05, 228-06, 228-07, 228-10]
tech-stack:
  added: []
  patterns:
    - "Self-excluding variant: StoredSettingsBaseSchema.extend({ testConditions: record(name, Base.optional().catch(undefined)) + drop-undefined transform, .optional().catch(undefined) })"
key-files:
  created:
    - packages/app-shared/src/settings/testConditions.ts
    - packages/app-shared/src/settings/testConditions.test.ts
  modified:
    - packages/app-shared/src/index.ts
    - packages/app-shared/src/settings/dynamicSettings.type.ts
    - packages/app-shared/src/data/schemas/storedSettings.schema.ts
    - packages/app-shared/src/data/schemas/storedSettings.schema.test.ts
key-decisions:
  - "A condition name follows TEST_CONDITION_NAME_PATTERN /^[A-Za-z0-9_-]{1,64}$/, the same literal as the frontend ID_PATTERN"
  - "Parameter and variant lookups accept own keys only (Object.hasOwn); prototype keys give undefined"
metrics:
  duration: ~20 min
  completed: 2026-12-21
requirements: [ANLT-02, ANLT-03]
---

# Phase 228 Plan 03: Test Conditions Setting Summary

`@openvaa/app-shared` gains the test-conditions setting: a `testConditions.ts` module with the parameter name, the name rule and two pure own-key lookups; `DynamicSettings.testConditions?` with no shipped default; and a strict stored member in which each variant is validated by the same strict base schema (so it cannot name `testConditions`), a bad variant drops only itself and a bad name or non-object map drops the whole map, with every sibling setting kept. `survey.linkTemplate`'s TSDoc now names `{sessionId}` and `{trackingId}`.

## Tasks

| Task | Name | Commits | Files |
|------|------|---------|-------|
| 1 | The testConditions module, red first | 54d99b806 (RED), 4e45ad1f4 (GREEN) | testConditions.ts, testConditions.test.ts, index.ts |
| 2 | DynamicSettings member, linkTemplate doc and the strict stored member | 3d24a676b (RED), b9bafc5fa (GREEN) | dynamicSettings.type.ts, storedSettings.schema.ts, storedSettings.schema.test.ts |

## Verification

- RED: `testConditions.test.ts` failed with no module; the 11 new schema cases failed before the member existed.
- GREEN: app-shared vitest 42 files, 828 tests pass (26 new in `testConditions.test.ts`, 12 new in the `StoredSettingsSchema — testConditions` block; no existing expectation changed).
- `yarn build --filter=@openvaa/app-shared`, `tsc --noEmit`, `yarn workspace @openvaa/app-shared lint`, Prettier: clean.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
- Consumers of `StoredSettingsSchema` re-run: frontend `src/lib/api/adapters/supabase` (924 pass, 33 skipped as before) and dev-seed `writerSettingsValidation` + templates (406 pass).
- `grep testConditions packages/app-shared/src/settings/dynamicSettings.ts`: nothing (no default).

## E2E

No E2E run, delta 0 (package-only change; no route or spec served differently).

## Deviations from Plan

- **Transform written as a loop**, not `Object.fromEntries(...filter)`, so the kept map is typed `Record<string, StoredSettingsBase>` without a cast. Same behaviour.
- **Extra test cases** beyond the behaviour list: a 64-character name accepted, `hasOwnProperty` as a prototype key, `a@b` against the pattern, and "ships no conditions". No change to scope.
- TDD commits: each task has a `test[package]` RED commit and a `feat[package]` GREEN commit rather than one commit per plan.

## Flags for Kalle's localized-images branch

- `packages/app-shared/src/data/schemas/storedSettings.schema.ts` is restructured: the former `export const StoredSettingsSchema = z.strictObject({...})` is now the non-exported `StoredSettingsBaseSchema`, and `StoredSettingsSchema = StoredSettingsBaseSchema.extend({ testConditions })`. A member added to the stored schema on that branch goes into the base object (so variants may set it too). The base docblock's caught-members list gained `testConditions`.
- `packages/app-shared/src/settings/dynamicSettings.type.ts` changed: new last member `testConditions?`, a new type import, and the `survey.linkTemplate` TSDoc.

## Notes for later plans

- Use `readTestConditionParam({ searchParams, conditions })` and `testConditionVariant({ conditions, name })`; a stored name no longer in the map reads as no condition through `testConditionVariant`.
- A variant is validated like a stored row: a variant that sets `survey` must include `survey.linkTemplate`, or the whole condition is dropped (docs, plan 10).
- The stored variant's `notifications.*.title/content` are locale objects: the Supabase provider's `_getAppSettings` must localise each variant's notifications as it does the root's (research Pattern 3, "Adapter"), or a variant notification renders `[object Object]`.

## Self-Check: PASSED
