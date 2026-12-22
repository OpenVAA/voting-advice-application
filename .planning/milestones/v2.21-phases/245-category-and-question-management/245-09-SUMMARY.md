---
phase: 245-category-and-question-management
plan: 09
subsystem: admin-app questions list (deleting)
tags: [admin-app, questions, delete, svelte5, a11y, e2e, tdd]
requires:
  - writer deleteQuestion (DeleteOutcome), deleteQuestionCategory (DeleteCategoryOutcome, notEmpty from 23503) (245-03)
  - the setQuestionDraft action, the page banner and the refusal alert banner, the fetch + deserialize dialog-confirm pattern (245-08)
  - QuestionCategorySection headerActions and rowActions snippets, the list load's counts (245-06/07)
  - admin-questions spec, fixture, OWNED and LIST_TEST_IDS (245-04, 245-06, 245-08)
provides:
  - form actions deleteQuestion and deleteCategory on /admin/questions
  - DeleteQuestionBody component (lib/admin/questions/components)
  - row Delete and header Delete category controls; the delete-question, counts-unknown, delete-category and not-deletable dialogs; focus rules after a delete
  - page-object steps rowDelete, openDelete, categoryDelete, openCategoryDelete; service-role steps questionExists, categoryExists; AnsweredQuestion.externalId
  - LIST_TEST_IDS.deleteCategoryConfirm, LIST_TEST_IDS.categoryNotDeletableClose
affects: [245-10, 245-11, 245-12, 245-13, 246]
tech-stack:
  added: []
  patterns:
    - a dialog that may not act gets its own AdminDialog with an actions snippet, never a disabled confirm the kit cannot express
    - the database is the authority on a category's emptiness: a 23503 answered as 422 notEmpty, never a count-then-delete
key-files:
  created:
    - apps/frontend/src/lib/admin/questions/components/DeleteQuestionBody.svelte
    - apps/frontend/src/lib/admin/questions/components/DeleteQuestionBody.type.ts
    - apps/frontend/src/lib/admin/questions/components/DeleteQuestionBody.svelte.test.ts
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-09-e2e.md
  modified:
    - apps/frontend/src/lib/admin/questions/components/index.ts
    - apps/frontend/src/routes/admin/(protected)/questions/+page.server.ts
    - apps/frontend/src/routes/admin/(protected)/questions/page.server.test.ts
    - apps/frontend/src/routes/admin/(protected)/questions/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/page.svelte.test.ts
    - tests/tests/specs/admin/admin-questions.spec.ts
    - tests/tests/fixtures/admin/adminQuestions.fixture.ts
    - tests/tests/utils/adminQuestionsData.ts
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-applied-versions.txt
decisions:
  - "With unknown answer counts, Delete opens an AdminDialog (admin-questions-delete-counts-unknown) holding the counts-unknown sentence, Unpublish instead for a published question and Close: no confirm, no Cancel, no type-to-confirm field (the kit's ConfirmDialog cannot disable its confirm, and the kit is not edited)."
  - "The type-to-confirm phrase is the external id, else the default-locale name, else the untitled text."
  - "A notEmpty refusal closes the delete-category dialog, reloads the list and states delete.categoryBlockedBody with the reloaded question count in the alert banner. Any other refusal of a delete, or of Unpublish instead, stays inside the dialog as errors.writeFailed."
  - "Unpublish instead posts setQuestionDraft (draft true) through fetch, holds the dialog open with pending while it runs, then closes it; focus returns to the row's Delete, or, when a filter takes the question out, to its category heading or the total line, with list.leftFilter appended to the outcome."
  - "After a category delete, focus goes to the heading of the category listed after it before the reload, else the total line (Add category arrives in 245-11)."
metrics:
  duration: ~1 h 35 min
  completed: 2026-12-14
---

# Phase 245 Plan 09: deleting on the question list Summary

The question list can now delete questions and empty categories. Each row has a warning-coloured Delete and each category header a Delete category, both described by the item's name. Deleting a question opens a danger dialog. It says how many answers the delete removes, in all and from candidates and from parties, offers Unpublish instead for a published question, and keeps Delete question disabled until the question's external id is typed. When the answer counts could not be read, Delete opens a dialog that says the question cannot be deleted now and offers only Unpublish instead and Close. A category that still holds questions opens a dialog explaining why it cannot be deleted, with one Close. An empty category is deleted through a danger dialog. The database decides in both deletes: the question's answers go with it through its delete trigger, and the category's foreign key refuses a non-empty delete, answered as `notEmpty`.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 RED | 6f6c6ffa3 | test(245-09): failing delete tests |
| 2 RED | ea10725d2 | test(245-09): failing tests for the delete actions and the delete dialog body |
| 2 GREEN | 3fbd584af | feat(245-09): delete actions and the delete dialog body |
| 3 RED | 9c616fb5f | test(245-09): failing tests for the delete dialogs on the questions list |
| 3 GREEN | 4360c69f7 | feat(245-09): delete dialogs on the questions list |
| 4 | 4a615fff6 | docs(245-09): targeted E2E evidence |

All are pushed to `origin/feat/admin-content-editing`. Each RED commit came before its GREEN commit, and each RED state was run and seen failing (Task 2: 17 failed, the component file missing and `actions[name] is not a function`; Task 3: 12 failed on the missing controls).

## What was built

- **Actions** (`+page.server.ts`): `deleteQuestion` and `deleteCategory`, each an `adminFormAction`, so the gate runs before the form is read. Each takes `id`, a canonical uuid, else 400. They answer `{ type: 'done', notice: 'questionDeleted' | 'categoryDeleted', id }`, `fail(422, { type: 'refused', reason: 'notEmpty' })` for a category that still holds questions, `fail(404, { type: 'refused', reason: 'not-found' })`, 403 for a forbidden delete and 500 for a failure. The module docblock and each action's TSDoc state that the answers cascade through `cascade_question_delete_to_answers` and that the foreign key decides emptiness.
- **`DeleteQuestionBody`**: the consequence sentence (`delete.questionAnswers`, selector `total`) or the counts-unknown sentence under `reasonId`; then `delete.unpublishOffer` with Unpublish instead (`icon="hide"`, `admin-questions-delete-unpublish-instead`, disabled while `pending`), or `delete.alreadyDraft` for a draft. `showUnpublishButton={false}` keeps the sentence and drops the button.
- **Page** (`+page.svelte`):
  - The `rowActions` snippet holds the publish toggle and Delete (`color="warning"`, `icon="trash"`, `aria-describedby="{id}-name"`, `admin-questions-row-delete`). The `headerActions` snippet holds the category toggle and Delete category (`color="warning"`, `icon="trash"`, `aria-describedby="{id}-heading"`, `admin-questions-category-delete`), always enabled.
  - **Delete question:** `ConfirmDialog tone="danger"`, title `delete.questionTitle`, body `DeleteQuestionBody`, `typeToConfirm` the phrase, confirm `delete.questionConfirm` (`admin-questions-delete-confirm`). Opened only when the question has counts.
  - **Counts unknown:** `AdminDialog` `admin-questions-delete-counts-unknown`, body `DeleteQuestionBody counts={null} showUnpublishButton={false}`, and an `actions` snippet with Unpublish instead (published only) and Close (`variant="main"`, `common.close`, `admin-questions-delete-counts-unknown-close`, closing through the dialog ref).
  - **Delete category:** `ConfirmDialog tone="danger"` (`delete.categoryTitle`, `delete.categoryBody`, `delete.categoryConfirm`, `admin-questions-delete-category-confirm`) for an empty category; `AdminDialog` `admin-questions-category-not-deletable` (`delete.categoryBlockedTitle`, `delete.categoryBlockedBody`) with one Close for a non-empty one.
  - Every write posts through `fetch` + `deserialize`, then `invalidateAll()` and `tick()`. Outcomes go to the live banner, and `notEmpty` goes to the alert banner. Focus after a question delete goes to its category's `h2`, or to the total line when the category is no longer listed. After a category delete it goes to the next category's `h2`, else the total line.

## Tests

- **`page.server.test.ts`:** 11 new delete cases, 38 tests in all. They cover the gate before the form ×2, four 400 cases, the two done answers, notEmpty 422, and 404/403/500 for each action.
- **`DeleteQuestionBody.svelte.test.ts`:** 6 tests, axe in 4 states: no answers and draft; 3+1 published; unknown and draft; unknown and published. They also cover `showUnpublishButton={false}` and the disabled button while pending.
- **`page.svelte.test.ts`:** 12 new tests, 34 in all. They cover:
  - the controls, with axe;
  - the delete dialog with its counts, phrase and enabling, the POST and banner, and focus on the heading, with axe while it is open;
  - the default-locale-name phrase;
  - focus on the total line under a filter;
  - a refusal kept in the dialog;
  - Unpublish instead;
  - the counts-unknown dialog for a published question, where the buttons are Unpublish instead, Close and the kit's close-dialog icon, none is unnamed, none is Cancel, and there is no confirm and no input. It is checked with axe, and Close posts nothing;
  - the counts-unknown dialog for a draft, where the buttons are Close and the kit icon;
  - the not-deletable dialog, where the action row holds one Close, with axe;
  - the empty-category delete and its focus, with axe;
  - focus on the total line after the last category is deleted;
  - the `notEmpty` refusal in the alert banner.

  The 245-07 test "renders no action whose page or write does not exist yet" no longer lists the two delete ids.
- **E2E (`admin-questions`):** five `delete:` tests and three dialog scans, light and dark: 11 new tests, 24 in all. The base-question test (`delete: the dialog for an answered base question …`) never clicks Unpublish instead or Delete question. It types the external id only to prove that the confirm becomes enabled, then presses Cancel. It then asserts that the question still exists, that its `draft` and its answer counts are unchanged, and that focus has returned to the row's Delete. The only real deletes are of `q-ready`, an owned unanswered draft, and of `cat-empty`.

## Gates

All ran on the final code at `4360c69f7`.

| Gate | Exit |
|------|------|
| `yarn lint:check` | 0 |
| `yarn workspace @openvaa/frontend check` | 0 (2791 files, 0 errors, 0 warnings) |
| `yarn workspace @openvaa/frontend test:unit` (whole suite) | 0 (478 files: 477 passed, 1 skipped; 12849 tests: 12816 passed, 33 skipped). This is +29 from 245-08's 12820. |
| `yarn assert:admin-kit-markup` | 0 (120 files, 0 findings) |
| `yarn typecheck:tests` | 0 |
| staged-path guard (every commit) | printed nothing |

Acceptance greps:
- `test('delete: ` appears 5 times, and each of the three scan names once.
- `deleteQuestion: adminFormAction` and `deleteCategory: adminFormAction` together appear 2 times, and `notEmpty` appears 4 times.
- `expectNoAxeViolations` is called 4 times in `DeleteQuestionBody.svelte.test.ts`.
- In the page:
  - `typeToConfirm` appears 1 time and `tone="danger"` 2 times.
  - The four control and dialog ids appear 5 times.
  - `admin-questions-delete-counts-unknown"` appears 1 time and `admin-questions-delete-counts-unknown-close` 1 time.
  - `confirmDisabled` appears 0 times.
  - `snippet actions` appears 2 times and `closeModal()` 3 times.

## E2E (details in `evidence/245-09-e2e.md`)

| Run | HEAD | Project result | Notes |
|-----|------|----------------|-------|
| `245-09-red-admin-questions` | c8a9a0ff2 + Task 1 spec | 13 passed, **11 failed** (expected) | Each new test failed on the missing `admin-questions-row-delete` or `admin-questions-category-delete` |
| `245-09-admin-questions` | 4360c69f7 | **24/24** (26/26 with setup and teardown) | pins OK |
| `245-09-admin-a11y-scan` | 4360c69f7 | **16/16** (`A11Y + 2`, A11Y = 14 + 0) | pins OK |

Every run had applied versions `verdict=OK`, and none was void. Restore was ok for every run. Both green runs passed on their first attempt, and no test was retried.

Deltas: **admin-questions +11** (24 against the baseline's 0) and **admin-a11y-scan 0**. ADDED in this plan are exactly the eleven titles of the interfaces, and none was removed. No other project was run. The spec writes only owned rows and deletes only an owned draft question and an owned empty category. No other project's spec, fixture or route under test changed.

## Deviations from Plan

1. **The kit's close-dialog icon button.** Every kit dialog (`Modal`) carries its own icon button, `common.closeDialog`, beside the action row. A dialog that "has exactly one button" is therefore not possible without editing the kit, which is off-limits. The tests read the plan's rule as: the action row holds exactly one Close, plus the kit's icon. The not-deletable dialog's buttons are Close and the icon. The counts-unknown dialog's buttons are Unpublish instead, Close and the icon, or Close and the icon for a draft. No button is unnamed and none is Cancel. The E2E assertion in the not-deletable test was corrected after the red run and before the Task 1 commit. That test had already failed earlier, at the missing Delete category, so the red evidence is unaffected. This is recorded in the evidence file.
2. **[Rule 3] New test ids in `tests/tests/utils/adminQuestionsData.ts`**, which is outside the plan's file list: `deleteCategoryConfirm` (`admin-questions-delete-category-confirm`), the content test id of the delete-category scan and the confirm's locator; and `categoryNotDeletableClose` (`admin-questions-category-not-deletable-close`).
3. **`AnsweredQuestion.externalId`.** This field was added to the fixture's `baseAnsweredQuestion()` so that test 1 can prove that typing the phrase enables the confirm.
4. **The UI-SPEC D2 / Q-09 wording.** "Confirm stays disabled with that sentence as its reason" is met as the plan's objective allows: a separate dialog with no confirm at all, so no delete can be confirmed while the counts are unknown.
5. **A reload after a `notEmpty` refusal.** 245-08 does not reload the list after a refusal. `notEmpty` means the page is stale, so the list is reloaded, and the alert banner's count is the reloaded one.
6. **Rebase blocked by unstaged work.** A pull before the Task 1 push hit unstaged files from the next tasks. The orchestrator had pushed `e9d0aaefb`. No stash was used. The Task 3 test edits were copied aside and that one file was restored with `git checkout -- <file>`. The Task 2 RED tests were committed, and the branch was rebased and pushed. The Task 3 tests were then put back.
7. **[Environment] Worktree.** Every command ran in `/home/user/wt-245`, as in 245-01 deviation 1.

## Known Stubs

None in this plan's surface. After the last category is deleted, focus falls back to the total line until 245-11 adds Add category, as the plan states.

## Threat Flags

None beyond the plan's threat model.
- **T-245-32:** `adminFormAction` runs the gate first, and the order is unit-tested.
- **T-245-33:** a danger dialog with the counts, type-to-confirm and Unpublish instead. The counts-unknown dialog has no confirm.
- **T-245-34:** the foreign key's 23503 is the only emptiness check.
- **T-245-37:** the base dialog is only cancelled and asserted unchanged, and only owned rows are deleted.

## Notes for the operator

- The six non-English texts of the `delete.*` messages were already in the catalogue from 245-04. This plan added no message.
- Later plans adding a dialog that may only close should use an `AdminDialog` with an `actions` snippet, as here. The kit's icon close button is always present beside the action row.

## Self-Check: PASSED

- These files exist: `DeleteQuestionBody.svelte`, `.type.ts` and `.svelte.test.ts`, `evidence/245-09-e2e.md`, and the three 245-09 run directories with `summary.json`.
- Commits 6f6c6ffa3, ea10725d2, 3fbd584af, 9c616fb5f, 4360c69f7 and 4a615fff6 are in `git log` and on `origin/feat/admin-content-editing`.
