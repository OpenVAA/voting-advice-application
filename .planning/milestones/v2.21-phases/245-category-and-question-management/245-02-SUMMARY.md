---
phase: 245-category-and-question-management
plan: 02
subsystem: app-shared schemas, frontend admin question core
tags: [zod, tdd, admin-app, questions, readiness, filters]
requires:
  - INTERCHANGE_* enums (questionInterchange.schema.ts)
  - bySortOrderThenId (app-shared)
  - isBlankText (frontend localizedText.ts), isCanonicalUuid (frontend uuid.ts)
provides:
  - AdminQuestionCategoryRowSchema / AdminQuestionRowSchema (+ types, ADMIN_QUESTION_CATEGORY_COLUMNS, ADMIN_QUESTION_COLUMNS)
  - QuestionAnswerCountsSchema, QuestionReorderPayloadSchema (MAX_REORDER_CATEGORIES 1000, MAX_REORDER_QUESTIONS 5000)
  - generateCategoryExternalId, CATEGORY_EXTERNAL_ID_PATTERN
  - QuestionListQuery, parseQuestionListQuery, serializeQuestionListQuery, hasActiveFilter, EMPTY_QUESTION_LIST_QUERY
  - questionReadiness, categoryReadiness, ReadinessReason, READINESS_REASON_CODES
  - effectiveStatus, scopeIncludes, buildQuestionList, QuestionListSection, QuestionList
affects: [245-03, 245-05 .. 245-13]
tech-stack:
  added: []
  patterns: [select column list derived from the strict schema's shape, so writer and parser cannot drift]
key-files:
  created:
    - packages/app-shared/src/data/schemas/questionAdmin.schema.ts
    - packages/app-shared/src/data/schemas/questionAdmin.schema.test.ts
    - apps/frontend/src/lib/admin/questions/externalId.ts
    - apps/frontend/src/lib/admin/questions/externalId.test.ts
    - apps/frontend/src/lib/admin/questions/listQuery.ts
    - apps/frontend/src/lib/admin/questions/listQuery.test.ts
    - apps/frontend/src/lib/admin/questions/readiness.ts
    - apps/frontend/src/lib/admin/questions/readiness.test.ts
    - apps/frontend/src/lib/admin/questions/listModel.ts
    - apps/frontend/src/lib/admin/questions/listModel.test.ts
  modified:
    - packages/app-shared/src/data/schemas/index.ts
decisions:
  - "Stored choice ids are string or number (DB requires strings only for preferenceOrder); the choice object is loose so unedited keys survive"
  - "name/short_name/info are nullable in the row schemas (columns are nullable jsonb)"
  - "A URL filter parameter given more than once drops to unset"
  - "categoryReadiness takes the category's own questions; it does not filter by category_id"
metrics:
  duration: ~20 min
  completed: 2026-12-14
---

# Phase 245 Plan 02: Question management pure core Summary

This plan adds the strict zod row and payload schemas for question categories and questions to `@openvaa/app-shared`. It also adds four tested pure modules under `apps/frontend/src/lib/admin/questions/`: the category external-id generator (`category-` plus ten base-36 characters from `crypto.getRandomValues`), the list's URL query, the readiness rules (as reason codes) and the list model (stored order, scope and status filters, totals).

## Commits

| Task | Gate | Commit | Message |
|------|------|--------|---------|
| 1 | RED | d9c0a6e28 | test(245-02): failing tests for question admin schemas, external id and list query [package] |
| 1 | GREEN | 99ef4d528 | feat(245-02): question admin schemas, category external id and list query [package] |
| 2 | RED | 769ae6ccb | test(245-02): failing tests for readiness and the question list model |
| 2 | GREEN | 522b36b67 | feat(245-02): readiness rules and question list model |

All four commits are pushed to `origin/feat/admin-content-editing`.

## TDD runs

- **Task 1 RED:** the app-shared schema test failed (exit 1, "1 failed, no tests", module missing). The frontend `vitest run src/lib/admin/questions` also failed (exit 1, "2 failed, no tests").
- **Task 1 GREEN:** after `yarn build --filter=@openvaa/app-shared`, the schema test passed 20/20 and externalId + listQuery passed 24/24.
- **Task 2 RED:** readiness + listModel failed (exit 1, "2 failed, no tests").
- **Task 2 GREEN:** `vitest run src/lib/admin/questions` passed 60/60 across 4 files.

Case counts from `grep -c "it(\|test(\|it.each("`: readiness.test.ts has 16 (at least 12 required) and listModel.test.ts has 20 (at least 14 required).

TDD gate compliance: each `test(...)` commit comes before its `feat(...)` commit. No refactor commit was needed.

## Gates

| Gate | Exit | Result |
|------|------|--------|
| `yarn lint:check` | 0 | passed |
| `yarn workspace @openvaa/frontend check` | 0 | 4104 files, 0 errors, 0 warnings |
| `yarn workspace @openvaa/frontend test:unit` (whole suite) | 0 | 469 files (468 passed, 1 skipped); 12666 tests (12633 passed, 33 skipped). That is +4 files and +60 tests over 245-01 |
| `yarn workspace @openvaa/app-shared test:unit` | 0 | 29 files, 502 tests passed |
| `yarn assert:comment-hygiene` | 0 | 0 violations |
| Staged-path guard (before every commit) | — | printed nothing |

All acceptance greps hold: 4 schema exports; the enums are imported (4 matches); `'default'` appears 0 times; there is 1 barrel line; `getRandomValues` appears 1 time and `Math.random` 0 times; there are 2 readiness exports, the choice-type constant is used, there are 3 list-model exports, `bySortOrderThenId` is used, and there are 0 English status strings.

E2E: this plan changes no route, spec or fixture, so it made no run. All project deltas are 0 and no title pins changed.

## Deviations from Plan

1. **[Environment] Worktree.** All commands ran in `/home/user/wt-245` instead of `/home/user/voting-advice-application`, as in 245-01 deviation 1.
2. **[Rule 1 - Bug] A choice `id` may be a string or a number.** The interface says `id: string`. However, `validate_question_choices` in `103-questions.sql` requires string ids only for `preferenceOrder` and compares numeric ids such as 1 and 1.0. The interchange `ChoiceSchema` also accepts both. A string-only id would refuse real stored rows and break the whole list load. The choice object is `z.looseObject`, which is the zod 4 form of the plan's "& passthrough". A test pins a numeric id together with an extra key.
3. **[Rule 1 - Bug] `name` is nullable in both row schemas.** The column is nullable `jsonb`. Readiness treats a null name as missing in every locale, and a test covers this.
4. **[Rule 2] `entity_type` is typed as the `INTERCHANGE_ENTITY_TYPES` enum** instead of `Array<string>`. The database trigger enforces the same set.
5. **[Rule 2] A repeated URL parameter drops to unset.** The behaviour list asks for this, but the contestant `oneOf` precedent reads only `params.get`. `listQuery.ts` adds a `single()` helper for it.
6. **[Formatting] The Task 1 RED commit contained two test files that Prettier had not formatted.** The GREEN commit 99ef4d528 formatted them. Only whitespace changed.
7. **`getRandomValues` count.** The externalId TSDoc first named `crypto.getRandomValues` as well, which made the acceptance grep print 2. The TSDoc now says "the Web Crypto random source", so the grep prints 1.
8. **Extra exports beyond the interfaces:** `MAX_REORDER_CATEGORIES`, `MAX_REORDER_QUESTIONS`, the `QuestionAnswerCounts` type, the `QUESTION_LIST_*` value lists and their types, `ReadinessReasonCode` and `QuestionList`. All of them are additive.

## Known Stubs

None.

## Notes for the operator

- `categoryReadiness(category, questions, locales)` checks every question it is passed. Callers must pass only that category's questions, which matches the interface's `Pick` without `id`.
- `ADMIN_QUESTION_*_COLUMNS` are built from `Object.keys(schema.shape)`, so the select list and the strict parse cannot drift. The columns are `id, external_id, name, short_name, info, election_ids, constituency_ids, entity_type, sort_order, draft, updated_at`, plus `category_type` for categories, or `category_id, type, choices` for questions.

## Self-Check: PASSED

- All ten created files exist and `schemas/index.ts` has the barrel line.
- Commits d9c0a6e28, 99ef4d528, 769ae6ccb and 522b36b67 are in `git log` and pushed.
