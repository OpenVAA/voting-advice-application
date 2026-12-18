---
phase: 246-question-editor
plan: 07
subsystem: admin question editor, Supabase admin writer
tags: [admin-writer, version-guard, refusals, edit-04, edit-05, edit-06, tdd]
requires: [246-01, 246-02, 246-03, 246-04, 246-05, 246-06]
provides:
  - "SupabaseAdminWriter: getQuestionForEditor, listQuestionCategories, lastQuestionSortOrder, createQuestion, saveQuestion"
  - "QUESTION_FIELD_KEYS, pickQuestionFields (exported from supabaseAdminWriter.ts)"
  - "QuestionEditorReadOutcome, QuestionCategoriesOutcome, LastKeyOutcome, CreateQuestionOutcome, SaveQuestionOutcome (re-exported from lib/api/adminWriter.ts)"
  - "REFUSAL_CODES.answersInvalidated = 'OV012'"
  - "lib/admin/questions/questionRefusals.ts: QuestionRefusal, questionRefusalKey"
affects: [246-08, 246-09, 246-10, 247]
tech-stack:
  added: []
  patterns: ["one version-guarded PostgREST UPDATE per save, no RPC", "refusal to message key by an exhaustive switch over the outcome type"]
key-files:
  created:
    - apps/frontend/src/lib/admin/questions/questionRefusals.ts
    - apps/frontend/src/lib/admin/questions/questionRefusals.test.ts
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-07-e2e.md
  modified:
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.test.ts
    - apps/frontend/src/lib/api/adminWriter.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/refusalCodes.ts
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-applied-versions.txt
decisions:
  - "createQuestion answers `invalid` with no read and no insert when `category_id` or `type` is missing, because both are NOT NULL in the insert type and AdminQuestionFields makes every key optional"
  - "The JSON columns (`choices`, `custom_data`) are typed as `Json` by a private `questionColumns` helper with one `// reason:` cast. `pickQuestionFields` keeps the contracted `AdminQuestionFields` signature"
  - "P0001, 23514 and 22023 map to `invalid` through a writer-local INVALID_QUESTION_CODES list. REFUSAL_CODES gains only `answersInvalidated`, as the plan says"
  - "saveQuestion logs every refusal by its code except `changed`, as versionedWriteOutcome does. With no row and no error it answers `not-found`, where versionedWriteOutcome would answer failure"
metrics:
  duration: ~30 min
  completed: 2026-12-14
  tasks: 2
  files: 8
---

# Phase 246 Plan 07: Editor writer and refusal keys Summary

The Supabase admin writer can now read a question for the editor, list categories, read a category's last key, create a draft question (keyed last through `keyBetween`, with a `question-` external id retried once on 23505), and save a question with one UPDATE guarded by `updated_at: expectedVersion`. Every database refusal is told apart by its SQLSTATE alone, and `questionRefusalKey` turns each refusal into one localised message key.

## Tasks

| Task | Name | Commits |
|------|------|---------|
| 1 | Writer reads and writes for the editor, RED then GREEN | 90cb37155 (test), fbd843be1 (feat) |
| 2 | questionRefusals, gates, targeted E2E | 1112ade36 (test), 9fe5857c3 (feat), 8b492d8f7 (docs) |

## Methods and types

- `getQuestionForEditor(id)` selects `ADMIN_QUESTION_EDITOR_COLUMNS` through `scopedFrom`. Null gives `not-found`. A schema failure or a read error gives `failure`, logged by code.
- `listQuestionCategories()` makes a paged `fetchAllRows` read ordered by `sort_order` (nulls last), then by `id`.
- `lastQuestionSortOrder(categoryId)` filters `.eq('category_id')`, orders `sort_order` descending with nulls last, takes `.limit(1)`, and answers the key or null.
- `createQuestion(fields)` inserts a draft with `keyBetween(last)` as its key: 0 in an empty category, 5.5 after 4.5. Refusals: 23505 retries once with a new id, and a second 23505 is `failure`. 42501 is `forbidden`. P0001, 23514 and 22023 are `invalid`. A failed key read is `failure` and nothing is inserted.
- `saveQuestion(id, changes, expectedVersion)` sends `.update({ ...picked, updated_at: expectedVersion })`. It never writes `draft`, `external_id` or `id`. The microsecond version string is passed unchanged. Outcomes: OV007 is `changed`, OV012 is `answers`, 42501 is `forbidden`, the three invalid codes are `invalid`, no row with no error is `not-found`, and any other code is `failure`.
- `questionRefusalKey`: `answers`, `invalid` and `forbidden` map to `editor.refused.*`, `not-found` maps to `editor.refused.deleted`, and `failure` maps to `errors.writeFailed`. The switch ends in a `never` default that throws.
- `updateQuestion`, the job path, is unchanged and still the only method of that name.

## Verification

- RED and GREEN: the writer's RED run had 33 failing tests. GREEN made all 143 writer tests pass. The refusal test's RED run failed to resolve the module, and GREEN passed 7 of 7.
- Whole frontend unit suite: 488 files passed and 1 skipped; 13318 tests passed and 33 skipped.
- Gate exits: `yarn workspace @openvaa/frontend check` 0 (0 errors, 0 warnings), `yarn assert:project-scoped-queries` 0 (0 violations), `yarn assert:comment-hygiene` 0, `yarn lint:check` 0, and `prettier --check` on the six touched source files 0.
- Acceptance greps: the five methods 5, `async updateQuestion(` 1, the outcome re-exports 3, the refusal keys 5. No added line reads `error.message`.

### E2E

| Project | Run dir | HEAD | Wrapper exit | Project total / passed | Baseline (245-full) | Delta | Pins |
|---------|---------|------|--------------|------------------------|---------------------|-------|------|
| admin-questions | `tests/e2e-runs/246-07-admin-questions` | `9fe5857c3` | 0 | 42 / 42 | 42 | 0 | exit 0, OK |

The run is not void and the applied-versions verdict is OK. Details are in `evidence/246-07-e2e.md`.

## Ownership with Phase 247

This plan owns `getQuestionForEditor`, `listQuestionCategories`, `lastQuestionSortOrder`, `createQuestion`, `saveQuestion`, `QUESTION_FIELD_KEYS`, `pickQuestionFields` and their outcome types in `SupabaseAdminWriter`. Phase 247 adds its own names. If a rebase conflicts in `supabaseAdminWriter.ts`, keep both sides' methods.

## TDD Gate Compliance

Both RED commits (90cb37155, 1112ade36) come before their GREEN commits (fbd843be1, 9fe5857c3).

## Deviations from Plan

1. **[Rule 3 - Blocking] The JSON columns needed typing for the table's write types.** `svelte-check` rejected `AdminQuestionFields` as the insert and update payload, because `custom_data` and `choices` type object members as `unknown`, not `Json`, and the insert type requires `type`. I added a private `questionColumns` helper that does the conversion with one documented cast. `createQuestion` now requires both `category_id` and `type` and answers `invalid` without either; a unit case covers this. Commit fbd843be1.
2. **The additions-only diff criterion is off by one line.** Adding `generateQuestionExternalId` to the existing `externalId.ts` import changed one import line, so `git diff … | grep -c '^-[^-]'` prints 1, not 0. A second import from the same module would break the lint rule against duplicate imports. No existing method, type or doc line changed.
3. **The RED refusal test commit was not lint-clean.** Commit 1112ade36 had a `simple-import-sort` error. The GREEN commit fixed it.

## Validation codes

This plan adds no validation codes. The `notNumber` message from 246-05 is still owed by 246-08 or 246-10.

## Known Stubs

None. No page calls the new methods or `questionRefusalKey` yet; 246-09 and 246-10 wire them in.

## Self-Check: PASSED

All listed files exist, and commits 90cb37155, fbd843be1, 1112ade36, 9fe5857c3 and 8b492d8f7 are on `feat/admin-content-editing`.
