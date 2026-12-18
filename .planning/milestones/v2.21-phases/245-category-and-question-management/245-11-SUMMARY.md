---
phase: 245-category-and-question-management
plan: 11
subsystem: admin-app question categories (create and edit pages)
tags: [admin-app, questions, categories, forms, svelte5, a11y, e2e, tdd]
requires:
  - categories/new and categories/[categoryId=uuid] +page.server.ts, categoryForm.ts field codes, the list load's created (245-10)
  - the question list page, its banner, QuestionCategorySection headerActions, the category-delete focus rule (245-06 to 245-09)
  - admin-questions spec, fixture, OWNED, UI_NAME_MARKER, CATEGORY_PAGE_TEST_IDS, baseAnsweredQuestion() (245-04 to 245-09)
provides:
  - CategoryForm component (lib/admin/questions/components) with CategoryFormProps and CategoryFormActionResult
  - categories/new and categories/[categoryId=uuid] +page.svelte
  - list Add category (main), Edit category per header, empty-state Add category, the created banner
  - catalogue keys adminApp.questions.category.errors.{nameMissing,tooLong,invalidType,unknownScope} and category.typeChangeBodyUnknown in all seven catalogues
  - E2E page object createAdminQuestionCategoryPage; service-role steps categoryRow, categoryIdNamed, categorySortOrders, bumpCategoryVersion, categoryAnswerTotal, electionNames; list steps addCategory, categoryEdit
affects: [245-12, 245-13, 245-14, 246]
tech-stack:
  added: []
  patterns:
    - a version-guarded form shows its conflict only while the refusal's version differs from the page's, so Reload (invalidateAll + {#key version} remount) clears it without resetting the action result
    - a server-validated form carries novalidate so a refused save reaches the error summary instead of the browser's bubble
    - a confirmation before submit cancels the enhance submission, and the dialog's confirm calls requestSubmit for one confirmed pass
key-files:
  created:
    - apps/frontend/src/lib/admin/questions/components/CategoryForm.svelte
    - apps/frontend/src/lib/admin/questions/components/CategoryForm.type.ts
    - apps/frontend/src/lib/admin/questions/components/CategoryForm.svelte.test.ts
    - apps/frontend/src/routes/admin/(protected)/questions/categories/new/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/categories/[categoryId=uuid]/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/categories/[categoryId=uuid]/page.svelte.test.ts
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-11-e2e.md
  modified:
    - apps/frontend/src/lib/admin/questions/components/index.ts
    - apps/frontend/src/routes/admin/(protected)/questions/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/page.svelte.test.ts
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/adminApp.questions.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - tests/tests/specs/admin/admin-questions.spec.ts
    - tests/tests/fixtures/admin/adminQuestions.fixture.ts
    - tests/tests/utils/adminQuestionsData.ts
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-applied-versions.txt
decisions:
  - "Field errors are new catalogue messages under category.errors (nameMissing names the default locale's language, tooLong names the bound: 200 for names and short names, 5000 for descriptions). The catalogue had no message for 245-10's codes."
  - "An unknownScope error is shown on the first scope group the form shows (Elections, else Constituencies, else Answered by), and the summary link focuses that group's first checkbox."
  - "The type-change dialog also opens when answerTotal is null, with a new sentence category.typeChangeBodyUnknown saying the answers could not be counted; it does not open when the total is 0 or for a new category."
  - "The conflict banner shows while form.type is changed and form.current.updated_at differs from the loaded category's version. The form then posts current.updated_at and the button reads Save category again. Reload category calls invalidateAll; the {#key updated_at} remount then shows the stored row and the banner goes."
  - "The form is novalidate: the default locale's name keeps required (announced and marked) but a nameless save reaches the server, which answers 422 and the error summary takes focus."
  - "Each type option's hint is shown under the chosen option (RadioGroup's option snippet) and describes the group; the shared RadioGroup has no per-option description."
  - "With one election the Elections group is not shown, and the stored election ids that are still the project's are posted as hidden inputs, so a save never clears a stored election scope the form cannot show."
  - "Any other refusal (400, 403, 404, 500) is an alert banner errors.writeFailed inside the form."
  - "The created banner is set once per created id from data.created; the ?created= query is left in the address."
metrics:
  duration: ~1 h 10 min
  completed: 2026-12-14
---

# Phase 245 Plan 11: category create and edit pages Summary

Admins can now add and edit question categories from the question list (MANAGE-02). The list has an **Add category** link as its one main toolbar action, and the empty state of a project with no category offers it too. Each category header has an **Edit category** link before its publish toggle, described by the category heading. After a create, the list's live banner says "Category … added as a draft." Both category pages use one `CategoryForm`:

- **Names:** name (required in the default locale), short name and description, with one input per project locale and the default locale first.
- **Type and scope:** Opinion (the default) or Information, then Elections (only with more than one election), Constituencies (scrollable, only when there are any) and Answered by.
- **External id:** shown read-only on the edit page.
- **Save category** is the main action.

A refused save shows the kit's `ErrorSummary` above the first field. The summary takes focus, and each field shows its own error. A save over a newer version gets a warning alert with **Reload category**, and the button becomes **Save category again**, which posts the newer version and keeps what the admin typed. On a category whose questions have answers, a save that changes the type first opens a danger dialog naming the answer total. Cancel leaves the form unsent. The edit page wraps the form in `{#key data.category.updated_at}` and says "Category … saved." in its live banner.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 RED | 7d716aaa8 | test(245-11): failing category page tests |
| 2 RED | abe3308c0 | test(245-11): failing tests for the category form and pages |
| 2 GREEN | cc1aaee5e | feat(245-11): category pages and list links |
| 3 | c926d1c72 | docs(245-11): targeted E2E evidence |

All are pushed to `origin/feat/admin-content-editing`. The Task 2 RED state was run and seen failing: 16 failed (11 in `CategoryForm.svelte.test.ts`, which had no `CategoryForm` export, and 5 list tests), and the category page test file could not resolve `./+page.svelte`.

## Tests

- **`CategoryForm.svelte.test.ts`**: 11 tests, with axe in 5 states (new, edit, with the error summary, with the conflict banner, with the type-change dialog open). They cover:
  - the new and edit forms, and the groups hidden with one election and no constituencies, with the stored election kept;
  - the error summary: its focus, links, posted values, field errors and link focus;
  - the conflict: alert role, newer version, Save category again, Reload calling `invalidateAll`, and no conflict once the page shows that version;
  - other refusals;
  - the type change: an unchanged type submits at once; a changed one asks, Cancel sends nothing and Change type re-submits once; an unknown count asks with the unknown sentence; no answers or a new category does not ask.
- **Category page `page.svelte.test.ts`**: 3 tests: the title naming the category, Back to questions, the empty mounted banner (with axe), the saved banner, and the remount with stored values and the new version.
- **List `page.svelte.test.ts`**: +4 tests and 3 changed:
  - new: Add category (a link, before the filters, with axe); Edit category (href, `aria-describedby`, placed before the toggle, with axe); the created banner; no Add category when the list could not be read;
  - changed: the empty state now has Add category, focus after the last category delete goes to Add category, and "no action whose page does not exist yet" now checks only Reorder.
- **E2E (`admin-questions`)**: five `category:` tests and the `admin-question-category-page-errors` scan pair, +7 tests (31 in all).
  - Test 1 names its category `"[admin-questions] New <token>"`.
  - Test 4 only cancels the base category's dialog and asserts that its `category_type` and `updated_at` are unchanged.

## Gates

| Gate | Exit |
|------|------|
| `yarn lint:check` | 0 |
| `yarn workspace @openvaa/frontend check` | 0 (2806 files, 0 errors, 0 warnings) |
| `yarn workspace @openvaa/frontend test:unit` (whole suite) | 0 (483 files: 482 passed, 1 skipped; 12931 tests: 12898 passed, 33 skipped). This is +28 from 245-10's 12903. |
| `yarn assert:admin-kit-markup` | 0 (128 files, 0 findings) |
| `yarn typecheck:tests` | 0 |
| staged-path guard (every commit) | printed nothing |

Acceptance greps:
- Category tests: `test(['"]category: ` matches 5; one title contains an apostrophe, so Prettier writes it in double quotes.
- `admin-question-category-page-errors`: once as the scan's name, and once more in the spec docblock.
- List page: `admin-questions-add-category|admin-questions-category-edit` appears 2 times.
- `CategoryForm.svelte`: `readonly` appears 1 time, `expectedVersion` 2 times and `'default'` 0 times.
- `expectNoAxeViolations` is awaited 5 times in `CategoryForm.svelte.test.ts`, one per state.
- The `variant="main"` count is in deviation 1.

## E2E (details in `evidence/245-11-e2e.md`)

| Run | HEAD | Project result | Notes |
|-----|------|----------------|-------|
| `245-11-red-admin-questions` | 7fa6b6b3e + Task 1 spec | 24 passed, **7 failed** (expected), 0 did not run | Each new test failed on the missing `admin-questions-add-category` / `admin-questions-category-edit` or `admin-question-category-save` |
| `245-11-admin-questions` | cc1aaee5e | **31/31** (33/33 with setup and teardown) | pins OK |
| `245-11-admin-a11y-scan` | cc1aaee5e | **16/16** (`A11Y + 2`, A11Y = 14 + 0) | pins OK |

Every run had applied versions `verdict=OK`, restore ok and no void marker. Both green runs passed on their first attempt, and no test was retried.

Deltas in this plan: **admin-questions +7** and **admin-a11y-scan 0**. ADDED are exactly the seven titles of the interfaces, and none was removed. No other project was run, because no other project drives these routes or uses this spec or fixture.

## Deviations from Plan

1. **`variant="main"` on the list page is 3, not 1.** The plan's acceptance grep expects 1, which is Add category. The two Close buttons of the counts-unknown and not-deletable dialogs (245-09) were already `variant="main"`, so the count before this plan was 2. The page's toolbar holds one main action, Add category. The dialogs are 245-09's and were not changed.
2. **[Rule 2] New catalogue keys in all seven locales** (`apps/frontend/messages/*/adminApp.questions.json`, outside the plan's file list): `category.errors.nameMissing|tooLong|invalidType|unknownScope` and `category.typeChangeBodyUnknown`. The catalogue had no text for 245-10's field codes or for an unknown answer total. `translationKey.ts` was regenerated with `generate:translation-key-type`. The six non-English texts are this executor's translations and should be reviewed by a native speaker (see Notes).
3. **[Rule 3] Test ids in `tests/tests/utils/adminQuestionsData.ts`** (outside the file list): `CATEGORY_PAGE_TEST_IDS` gained `reload`, `status`, `conflict`, `errors`, `externalId` and `typeChangeConfirm`, and the types `CategoryPageField` and `CategoryScopeGroup` were added.
4. **Fixture steps beyond the plan's list:** `categoryIdNamed`, `categorySortOrders`, `categoryAnswerTotal` and `electionNames`. Tests 1, 2 and 4 need the new row's id, its order, the category's answer total and the first election's label.
5. **[Rule 1] Stored election kept with one election.** With one election the Elections group is not shown. Posting nothing would have cleared a stored election scope, so the stored ids that are still the project's are posted as hidden inputs.
6. **Type-change dialog with an unknown total.** Following the 245-10 note, `answerTotal` null asks too, with its own sentence (decision 3).
7. **`novalidate` on the form.** It lets a nameless save reach the server's error summary, as test 5 and the UI-SPEC's C1 require. `required` still marks and announces the field.
8. **Type hints under the chosen option only.** The shared `RadioGroup` cannot describe each option, and the shared component is off-limits. The chosen type's hint is shown under it and describes the group.
9. **Test fixes during GREEN** (Task 2), committed with GREEN:
   - the section-heading assertion was scoped to the `<form>`, because the closed `ConfirmDialog`'s title is also an `h2`;
   - an arrow-function helper became a function declaration (ESLint `func-style`).
   No expectation changed.
10. **Category page test mock.** `MainContent` is mocked inline as a function that inserts the title as an `h1`, so the page title can be asserted without an extra file.
11. **"All seven locales" read as the project's locales** (en, fi, sv), as the orchestrator instructed. Test 1 fills every `staticSettings.supportedLocales` input, and test 2 asserts that the four stored locales the form does not show (da, et, fr, lb) survive.
12. **[Environment] Worktree.** Every command ran in `/home/user/wt-245`, as in 245-01 deviation 1.

## Known Stubs

None. Reorder questions is still absent from the toolbar, which belongs to a later plan in this phase.

## Threat Flags

None beyond the plan's register:
- **T-245-60:** hidden `expectedVersion`, swapped to `current.updated_at` only while the conflict banner shows, and the `{#key}` remount. Unit- and E2E-tested.
- **T-245-61:** a danger dialog naming the total, or saying the total is unknown, before the request is sent.
- **T-245-62:** text interpolation only, no `{@html}`.
- **T-245-63:** UI-created categories carry `UI_NAME_MARKER`, and the base category in test 4 is never written; its `updated_at` is asserted.

## Notes for the operator

- Please review the non-English texts of the five new messages (da, et, fi, fr, lb, sv). The Finnish, Swedish, Danish, Estonian, French and Luxembourgish texts put the language name after a colon (`Kirjoita nimi kielellä: {language}.`), because the language names are not inflected.
- The list's `?created=<id>` stays in the address after a create, so reloading the list announces the creation again. Stripping it would need a `replaceState`, and it was left as is.

## Self-Check: PASSED

- These files exist: `CategoryForm.svelte`, `.type.ts` and `.svelte.test.ts`, both category `+page.svelte`, the category `page.svelte.test.ts`, `evidence/245-11-e2e.md`, and the three 245-11 run directories with `summary.json`.
- Commits 7d716aaa8, abe3308c0, cc1aaee5e and c926d1c72 are in `git log` and on `origin/feat/admin-content-editing`.
