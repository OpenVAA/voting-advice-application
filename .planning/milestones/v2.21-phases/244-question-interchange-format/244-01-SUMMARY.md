---
phase: 244-question-interchange-format
plan: 01
subsystem: app-shared / question interchange
tags: [zod, interchange, import, export, questions, IO-01]
requires: []
provides:
  - "packages/app-shared/src/data/interchange/ (schema v1, error codes, parse, bulk_import mapper, stored-row mapper, folder barrel)"
  - "packages/app-shared/src/data/interchange/fixtures/allQuestionTypes.v1.json (shared by 244-03 and 244-04)"
affects: [244-03 (package-root export, table form), 244-04 (dev-seed loading), 244-05 (forbidden-key re-check), 247 (import/export)]
tech-stack:
  added: []
  patterns:
    - "Coded zod issues: custom issues carry params.code, issuesFromZod maps built-ins with an exhaustive switch and a never default"
    - "Two-way compile-time type equality against @openvaa/data with import type only"
    - "Null detection via safeParse(..., { reportInput: true })"
key-files:
  created:
    - packages/app-shared/src/data/interchange/questionInterchangeErrors.ts
    - packages/app-shared/src/data/interchange/questionInterchange.schema.ts
    - packages/app-shared/src/data/interchange/parseQuestionInterchange.ts
    - packages/app-shared/src/data/interchange/toBulkImportItems.ts
    - packages/app-shared/src/data/interchange/fromStoredRows.ts
    - packages/app-shared/src/data/interchange/index.ts
    - packages/app-shared/src/data/interchange/fixtures/allQuestionTypes.v1.json
    - packages/app-shared/src/data/interchange/questionInterchange.schema.test.ts
    - packages/app-shared/src/data/interchange/parseQuestionInterchange.test.ts
    - packages/app-shared/src/data/interchange/toBulkImportItems.test.ts
    - packages/app-shared/src/data/interchange/fromStoredRows.test.ts
  modified: []
decisions:
  - "Envelope format 'openvaa-questions', version 1, supported [1]; references are plain external-id strings, uuid-shaped references refused (uuid_reference)"
  - "image refused in v1 (forbidden_key); the stored-row mapper omits it with an image_omitted notice"
  - "null refused as the value of any item, choice or colour key (null_value); nulls inside custom_data and settings are content"
  - "normalizableValue required on singleChoiceOrdinal choices, optional elsewhere"
  - "Choice id string or number; preferenceOrder ids non-blank strings (blank_choice_id also covers a non-string ranking id)"
  - "One strict question object with a superRefine preflight, not a discriminated union"
  - "Type lists are app-shared as-const tuples held to @openvaa/data QuestionType, QuestionCategoryType and EntityType by a two-way type equality (import type only)"
  - "Locales checked against options.locales, defaulting to staticSettings.supportedLocales codes"
  - "Canonical form drops empty translations and localized keys left empty; an emptied choice label stays {} since a choice requires a label"
  - "questionInterchangeFromStoredRows takes an optional locales (the project's) and re-parses its output, so the output is canonical"
metrics:
  duration: ~25 min
  completed: 2026-12-13
  tasks: 3
  files: 11
---

# Phase 244 Plan 01: Question Interchange Format v1 Summary

A strict, versioned zod format (`openvaa-questions`, version 1) for question categories and questions keyed by external ids. Its parse checks the version first and answers with error codes only, never English. It runs a per-type preflight that mirrors `validate_question_choices`, and two mappers cover the format: one to `bulk_import` items, one from stored rows.

## Decisions (accepted at the research's recommendation; the operator can overrule each)

- **Envelope.** `format: 'openvaa-questions'`, `version: 1`, `SUPPORTED_QUESTION_INTERCHANGE_VERSIONS = [1]`. References (`category`, `elections[]`, `constituencies[]`) are plain external-id strings, never `{ external_id }` objects and never uuids. A uuid-shaped reference (any letter case) is refused with `uuid_reference`, so a project whose own external ids are uuid-shaped cannot use them as references in this format.
- **`image`** is refused in v1 (`forbidden_key`) because stored paths carry project and row uuids. For Phase 247 this means the JSON export leaves images out and must say so. `questionInterchangeFromStoredRows` returns an `image_omitted` notice at the row's path (`['questions', i]` / `['question_categories', i]`).
- **`null`** is refused as the value of any item, choice or colour key (`null_value`). Nulls inside `custom_data` and `settings` are content and carried as they are. An absent key means "leave unchanged"; how a file clears a value is left to Phase 247.
- **`normalizableValue`**: required (a finite number) on `singleChoiceOrdinal` choices (`missing_normalizable_value`), optional elsewhere.
- **Choice `id`** may be a string or a number. `preferenceOrder` ids must be non-blank strings (`blank_choice_id`, which also answers a numeric ranking id). A choice `label` is a localized object or a plain string.
- **Question shape.** One strict question object with a `superRefine` preflight, not a discriminated union. As a result, `choices` on a text question answers `choices_not_allowed`, not `unknown_key`.
- **Type lists.** `INTERCHANGE_QUESTION_TYPES`, `INTERCHANGE_CATEGORY_TYPES` and `INTERCHANGE_ENTITY_TYPES` are `as const` tuples, held to `QuestionType`, `QuestionCategoryType` and `EntityType` of `@openvaa/data` by a two-way `Equals` type assertion that uses `import type` only. There is no value import of `@openvaa/data`. The database-enum parity is 244-04's job.
- **Locales** are checked against `options.locales`, which defaults to the `staticSettings.supportedLocales` codes. An unknown locale answers `invalid_locale` with `params.locale`. No locale is hard-coded.
- **Canonical form.** Empty-string translations are dropped, and so is a localized key left empty. Choice labels follow the same rule, except that a choice label left empty stays `{}`, because a choice requires a label.
- **Concurrency.** Phase 243's concurrency semantics stay out of the format: `updated_at` is forbidden.
- **Stored-row mapper.** It is built here. `linkQuestionScopes` in dev-seed is kept (244-04).

### Forbidden keys as committed

`INTERCHANGE_FORBIDDEN_KEYS = ['id', 'project_id', 'created_at', 'updated_at', 'category_id', 'election_ids', 'constituency_ids', 'image']`.

The question columns were re-read on the branch head before this list was written (`git log -- apps/supabase/supabase/schema/103-questions.sql`, latest `9618af11d`, 242-01). They were checked again after each rebase. Phase 243 had **not** added a column to `questions` or `question_categories` at that time; 243's own commits on the branch so far are a failing pgTAP test (`f51a321c1`). 244-05 Task 2 re-checks the list.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Error vocabulary, v1 schema, per-type preflight, shared fixture | 9ad6c80c0 | questionInterchangeErrors.ts, questionInterchange.schema.ts, fixtures/allQuestionTypes.v1.json, questionInterchange.schema.test.ts |
| 2 | Version-first coded parse, cross-item checks, canonical form | a58e3e813 | parseQuestionInterchange.ts, parseQuestionInterchange.test.ts |
| 3 | Mappers to bulk_import items and from stored rows, folder barrel | f04315c26 | toBulkImportItems.ts, fromStoredRows.ts, their tests, index.ts |

## Red / green evidence

- **Task 1.** Red: `questionInterchange.schema.test.ts` failed to load because its modules did not exist yet (1 test file failed on the import of `./questionInterchange.schema`). Green: 49 tests passed in `src/data/interchange`. `typecheck` and `lint` exit 0.
  - Compile-time negative control: removing `'date'` from `INTERCHANGE_QUESTION_TYPES` failed typecheck with `TS2322: Type 'true' is not assignable to type 'false'` on the `listsEqualDataTypes` assertion. The line was then restored.
- **Task 2.** Red: `Cannot find module './parseQuestionInterchange'` (1 file failed, no tests). Green: 69 tests passed.
  - **Canonicalisation negative control:** returning `parsed.data` in place of `canonicalise(parsed.data)` turned 2 tests red: "drops empty translations and the localized objects they leave empty" and "drops empty translations of choice labels…" (2 failed, 18 passed). The step was then restored.
- **Task 3.** Red: `Cannot find module './fromStoredRows'` and `'./toBulkImportItems'` (2 files failed). Green: 82 tests passed in the folder. The whole app-shared suite: 21 files and 362 tests passed. Typecheck, lint and `yarn assert:comment-hygiene` (0 violations) all exit 0.

## Acceptance checks

- No value import of `@openvaa/data` (the grep count is 0).
- The fixture has 10 question types and 3 category types (the `node -e` check exits 0).
- Every per-type code is present in the schema test.
- The `message:` count in `questionInterchangeErrors.ts` is 0.
- `'en'` appears 0 times in `parseQuestionInterchange.ts`.
- `project_id` appears outside comments in `toBulkImportItems.ts` 0 times.
- `index.ts` has 5 `export * from` lines.
- `git log --grep='(244-01)' -- packages/app-shared/src/index.ts` prints nothing: the package root is untouched.

## Deviations from Plan

### Auto-fixed / added

**1. [Rule 2 - Missing functionality] `locales` option on `questionInterchangeFromStoredRows`**
- **Issue:** the mapper re-parses its output. Without a locale list, a project whose locales go beyond `staticSettings` would see its export refused with `invalid_locale`.
- **Fix:** added an optional `locales` to the input, passed through to `parseQuestionInterchange`.
- **Commit:** f04315c26

**2. [Rule 2] `EntityType` parity**
- `INTERCHANGE_ENTITY_TYPES` is also held to `@openvaa/data`'s `EntityType` by the same two-way equality, at no cost.

**3. Stored `draft` in the round-trip test**
- `draft` is `NOT NULL` in the database, so the stored-row mapper always emits it.
- The round-trip test therefore compares against the fixture with `draft: false` filled in on the items that leave it out. Every other key round-trips to the fixture exactly, and the mapped document re-parses unchanged.

**4. A header comment on the folder barrel `index.ts`**
- Added because the execution rules require one on every file. The `data/schemas/index.ts` analog has none.

**5. `isInterchangeErrorCode` helper**
- Exported from `questionInterchangeErrors.ts` as a small type guard. Phase 247 can reuse it.

### Notes

- `issuesFromZod` tells `null` apart through `input === null`. This needs the parse to run with `reportInput: true`, which `parseQuestionInterchange` does. The function's TSDoc states this.
- zod 4.6.7's issue union, read from `node_modules/zod/v4/core/errors.d.ts`, has these codes: `invalid_type`, `too_big`, `too_small`, `invalid_format`, `not_multiple_of`, `unrecognized_keys`, `invalid_union`, `invalid_key`, `invalid_element`, `invalid_value`, `custom`.
  - All of them are mapped explicitly: `not_multiple_of` maps to `out_of_range`, and `invalid_key` / `invalid_element` map to `invalid_value`.
  - A `never` default closes the switch.
- No rebase conflicts occurred. The pulls brought in other phases' commits (243, 241 docs) that touched none of this plan's files.

## E2E

None was due. This plan adds a new folder in `@openvaa/app-shared` and does not touch the package root (`src/index.ts`, which 244-03 owns). Nothing it adds reaches a browser bundle or a route, so no E2E project is affected. It made no stack run (no database, pgTAP or E2E command), as the plan specifies.

## Known Stubs

None.

## Threat Flags

None. T-244-01, -02, -03 and -05 are mitigated as planned: forbidden keys, `uuid_reference`, strict objects at every level, and a test that asserts the key set of every issue.

## Self-Check: PASSED

- All 11 created files exist.
- Commits 9ad6c80c0, a58e3e813 and f04315c26 are on `origin/feat/admin-content-editing`.
