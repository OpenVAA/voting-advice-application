---
phase: 245-category-and-question-management
plan: 10
subsystem: admin-app question categories (create and edit, server side)
tags: [admin-app, questions, categories, forms, tdd, e2e]
requires:
  - writer getQuestionCategory, createQuestionCategory, updateQuestionCategory, questionAnswerCounts (245-03)
  - the question list load and its elections/constituencies read (245-06)
  - mergeLocalizedField (lib/admin/contestants/localizedField.ts), adminFormAction, versionOf
provides:
  - lib/admin/questions/categoryForm.ts (parseCategoryForm, newCategoryFields, changedCategoryFields, MAX_NAME_LENGTH, MAX_INFO_LENGTH, the form's error and value types)
  - categories/new +page.server.ts (load, save → 303 ?created=<id>)
  - categories/[categoryId=uuid] +page.server.ts (load with answerTotal, save with expectedVersion)
  - questions/scopeChoices.server.ts (readScopeChoices, QuestionListElection, QuestionListConstituency)
  - the list load's created
  - ROUTE.AdminAppQuestionCategoryNew, ROUTE.AdminAppQuestionCategory and their pageview entries
affects: [245-11]
tech-stack:
  added: []
  patterns:
    - parsed localized fields keep a cleared locale as an empty text, so a merge can tell it from a locale the form did not carry
    - a form page whose save is checked against read choices refuses to load (500) when the choices cannot be read
key-files:
  created:
    - apps/frontend/src/lib/admin/questions/categoryForm.ts
    - apps/frontend/src/lib/admin/questions/categoryForm.test.ts
    - apps/frontend/src/routes/admin/(protected)/questions/scopeChoices.server.ts
    - apps/frontend/src/routes/admin/(protected)/questions/categories/new/+page.server.ts
    - apps/frontend/src/routes/admin/(protected)/questions/categories/new/page.server.test.ts
    - apps/frontend/src/routes/admin/(protected)/questions/categories/[categoryId=uuid]/+page.server.ts
    - apps/frontend/src/routes/admin/(protected)/questions/categories/[categoryId=uuid]/page.server.test.ts
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-10-e2e.md
  modified:
    - apps/frontend/src/routes/admin/(protected)/questions/+page.server.ts
    - apps/frontend/src/routes/admin/(protected)/questions/page.server.test.ts
    - apps/frontend/src/lib/routes/route.ts
    - apps/frontend/src/lib/analytics/pageviewRoutes.ts
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-applied-versions.txt
decisions:
  - "Error fields are name, short_name, info, category_type and scope: tooLong is reported on the field whose text is too long, not always on name."
  - "Names and short names are bounded at 200 characters per locale (MAX_NAME_LENGTH, the contestant page's value, re-declared because that constant is not exported); descriptions at 5000 (MAX_INFO_LENGTH)."
  - "parseCategoryForm keeps a cleared locale as '' in its fields; newCategoryFields normalises them for a create and changedCategoryFields merges them over the stored row."
  - "A scope is compared as a set, and [] equals null (both mean all). Stored entity types the form does not offer (alliance, faction) are kept when the checked types change."
  - "The category and new-category loads answer error(500) when the elections or constituencies cannot be read, and save answers 500 then, so a form without its choices can never clear a stored scope."
  - "answerTotal is null when the counts failed or any question of the category has no count entry."
  - "A stale expectedVersion is answered 409 with the current row before any diff or write; an invalid form is answered 422 first."
metrics:
  duration: ~35 min
  completed: 2026-12-14
---

# Phase 245 Plan 10: category create and edit, server side Summary

The server now decides category create and edit for MANAGE-02. A pure `categoryForm.ts` reads the posted form: names, short names and descriptions in each project locale, the type (`opinion` or `info`, `opinion` when absent), and the scope as three checkbox groups checked against the project's elections and constituencies and the two offered entity types, with nothing checked stored as `null`. It answers field codes (`nameMissing`, `tooLong`, `invalidType`, `unknownScope`) with the posted values, or fields. A change set merges each localized field over the stored row through `mergeLocalizedField`, so stored locales the form does not carry survive and a cleared locale is removed, and it names only changed columns of `QuestionCategoryFields`. `categories/new` creates a draft, last, with the writer's generated external id, and redirects 303 to `/admin/questions?created=<id>`. `categories/[categoryId=uuid]` loads the category byte-for-byte with its answer total and saves only the changed columns under the form's `expectedVersion`, answering 409 with the current row on a conflict. The list load names a just-created category in `created`.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 RED | c54d737d9 | test(245-10): failing tests for the category form module |
| 1 GREEN | a956a0be6 | feat(245-10): category form parsing |
| 2 RED | 45a19df81 | test(245-10): failing tests for the category routes' server side |
| 2 GREEN | 30bffae2c | feat(245-10): category create and edit server side |
| 3 | a1bea82a5 | docs(245-10): gates and targeted E2E evidence |

All pushed to `origin/feat/admin-content-editing`. Each RED state was run and seen failing: Task 1, the suite failed to resolve `./categoryForm`; Task 2, both new test files failed to resolve their `+page.server` and the list file had 3 failures (`created` absent). `route.ts`, `pageviewRoutes.ts` and both category `+page.server.ts` were last changed / added in the one GREEN commit `30bffae2c`. `routeConsistency.test.ts` is unchanged since the plan start, and it and `pageviewRoutes.test.ts` passed at the RED commit and at GREEN.

## Tests

- `categoryForm.test.ts`: 17 tests: trimming, a cleared locale kept as '', a locale outside the project ignored, `nameMissing` (blank, absent, a file), `tooLong` per field at the bound and one over, `invalidType` and the `opinion` default, null scopes, deduplicated scopes, `unknownScope` (foreign id, padded id, alliance, faction), all errors with values, `newCategoryFields`, and `changedCategoryFields` (no change, locale survival and removal, type and scope, set comparison, unoffered entity types kept, never a column the page does not edit).
- `categories/new/page.server.test.ts`: 10 tests: load (not admitted, choices, 500), save (gate before form, 403, 422 with codes and values and no write, created → 303 `?created=<id>` with normalised fields, no external id/draft/order from the form, 403/500 from the writer, failed choices read → 500).
- `categories/[categoryId=uuid]/page.server.test.ts`: 17 tests: load (not admitted, category byte-identical with `answerTotal` 6, empty category 0, counts failure or a missing entry → null, 404, 500), save (gate, 403, 400 for missing and blank `expectedVersion` before any read, 422, only changed keys with the version untouched, no change → no write, stale version → 409 `current`, write `changed` → re-read → 409, 404/500 reads, 403/500 writes, choices failure → 500).
- List `page.server.test.ts`: +2 tests for `created` (a loaded category by default-locale name; empty, malformed, foreign, padded, or not admitted → null).

## Gates

| Gate | Exit |
|------|------|
| `yarn lint:check` | 0 |
| `yarn workspace @openvaa/frontend check` | 0 (4138 files, 0 errors, 0 warnings) |
| `yarn workspace @openvaa/frontend test:unit` (whole suite) | 0 (481 files: 480 passed, 1 skipped; 12903 tests: 12870 passed, 33 skipped; +54 from 245-09's 12849) |
| `yarn assert:admin-kit-markup` | 0 (124 files, 0 findings) |
| staged-path guard (every commit) | printed nothing |

Acceptance greps: both `export function`s 2; `mergeLocalizedField` 5; non-comment `color|image|subtype|election_rounds|custom_data|sort_order` in `categoryForm.ts` 0; the two `NO_PARAMS` entries 2; the two ROUTE keys 2; `redirect(303` 1; `adminFormAction` 3 in each route; `new Date` 0.

## E2E (details in `evidence/245-10-e2e.md`)

| Run | HEAD | Project result | Notes |
|-----|------|----------------|-------|
| `245-10-admin-questions` | 30bffae2c | **24/24** (26/26 with setup and teardown) | pins OK, titles identical to 245-09 |
| `245-10-admin-a11y-scan` | 30bffae2c | **16/16** (`A11Y + 2`, A11Y = 14 + 0) | pins OK, titles identical to 245-09 |

Applied versions `verdict=OK`, wrapper exit 0, restore ok, not void; both green on the first attempt. Deltas in this plan: **admin-questions 0, admin-a11y-scan 0**.

## Deviations from Plan

1. **[Rule 2] `QuestionCategoryFields.entity_type` widened** in `supabaseAdminWriter.ts` (outside the plan's file list) from `Array<'candidate' | 'organization'> | null` to `AdminQuestionCategoryRow['entity_type']`. Without it a save that changes the checked entity types would silently drop a stored `alliance` or `faction`, which the form cannot show. The form still only accepts candidate and organization (`unknownScope` otherwise). Type-only change; the writer's code is unchanged.
2. **Third export `newCategoryFields`** in `categoryForm.ts`, and the error `field` union widened with `short_name` and `info`. Parsed localized fields carry a cleared locale as `''` so that `changedCategoryFields` can remove it, so a create needs a normalising step; and `tooLong` on a short name or description is reported on that field. 245-11 consumes the wider union.
3. **`MAX_NAME_LENGTH` re-declared** (200, same value) in `categoryForm.ts`, because the contestant page does not export it; `MAX_INFO_LENGTH` = 5000 is new.
4. **Shared read `scopeChoices.server.ts`** beside the list's `+page.server.ts` (the plan's conditional extraction applied: both new routes need it). `QuestionListElection` and `QuestionListConstituency` moved there; nothing else imported them.
5. **Load fails with 500 when the scope choices cannot be read** (both category routes), rather than answering empty choices: an edit form rendered without its election and constituency checkboxes would post none and clear the stored scope. Save also answers 500 then.
6. **Test fix during GREEN (Task 1):** the RED case "an uppercase election id → unknownScope" used an id made only of digits, whose uppercase is the same string; it became a padded id (`"<id> "`). The rest of the RED test is unchanged.
7. **[Environment] Worktree.** Every command ran in `/home/user/wt-245`, as in 245-01 deviation 1.

## Known Stubs

None. The two category routes have no `+page.svelte` until 245-11, as the plan states; nothing links to them yet.

## Threat Flags

None beyond the plan's register: T-245-38 (gate first, project from `scopedFrom`), T-245-39 (enum type, project scope ids, bounded texts, unedited columns never written), T-245-40 (`expectedVersion` passed untouched), T-245-41 (external id never read from the form), T-245-42 (`created` resolved only against the loaded categories) are each covered by a unit test.

## Note for 245-11

The app's supported locales here are en, fi and sv; the 245-11 test 1 text ("all seven locales") should be read through the project's supported locales.

## Self-Check: PASSED
