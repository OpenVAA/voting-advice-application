---
phase: 246-question-editor
plan: 09
subsystem: admin-frontend
tags: [admin, questions, editor, server, optimistic-concurrency, tdd]
requires:
  - phase: 246-05
    provides: "parseQuestionForm, changedQuestionFields (custom_data via applyCustomDataPatch), newQuestionFields"
  - phase: 246-06
    provides: "semanticDiff, needsConfirmation, SemanticChange"
  - phase: 246-07
    provides: "getQuestionForEditor, listQuestionCategories, lastQuestionSortOrder, createQuestion, saveQuestion, QuestionRefusal"
provides:
  - "loadQuestionEditor, saveQuestionEdit, createQuestionFromForm"
  - "EditorLoad, EditorReply, CreateReply, AnswerTotals, QuestionEditorWriter, EditorScope types"
affects: [246-10, 246-11, 246-13]
tech-stack:
  added: []
  patterns:
    - "Route-agnostic server module that returns { status, body } replies; the routes map them to fail()/redirect"
    - "Writer passed in as a Pick of the admin writer's methods, so tests mock it without vi.mock"
key-files:
  created:
    - apps/frontend/src/lib/server/admin/questionEditor.ts
    - apps/frontend/src/lib/server/admin/questionEditor.test.ts
  modified: []
key-decisions:
  - "Server-side D1 re-check (research A3) adopted: a save re-reads the row and counts and answers 409 confirm unless the post carries confirmed=true"
  - "The scope option is a structural { elections, constituencies } of ids, so lib/server does not import from routes; ScopeChoices satisfies it"
  - "A move into a category of another category_type is semantic (categoryType) and asks before the placement key is read"
requirements-completed: [EDIT-04, EDIT-05, EDIT-06]
duration: 12min
completed: 2026-12-14
---

# Phase 246 Plan 09: Question editor server logic Summary

**One tested server module for the editor's two routes. The load reads in parallel. The save is version-guarded and re-runs the semantic check against the re-read row and fresh answer counts, keeps job-owned `custom_data` keys and places a moved question last in its new category with `keyBetween`. The create passes only the form's own columns. Every refusal is a code.**

## Performance

- **Duration:** about 12 min
- **Completed:** 2026-12-14
- **Tasks:** 1 of 1 (TDD: RED and GREEN commits)
- **Files:** 2 created

## Exported API (`#lib/server/admin/questionEditor.ts`)

- `loadQuestionEditor({ writer, questionId, categoryParam }): Promise<EditorLoad>`
  - Edit mode reads the question, the categories and the counts in parallel. A `not-found` question gives `not-found`. A failed question or category read gives `failure`. A failed count read gives `counts: null`.
  - Create mode reads only the categories. `initialCategoryId` is `categoryParam` only when that is one of the project's categories, otherwise null. In edit mode it is always null.
- `saveQuestionEdit({ writer, id, form, locales, defaultLocale, scope }): Promise<EditorReply>`, in this order:
  1. Read the version; if it is missing, 400 `malformed`.
  2. Re-read the question, the categories and the counts in parallel. A missing row gives 404 `refused not-found`; a failed read gives 500 `refused failure`.
  3. Parse the post; a malformed post gives 400 and field errors give 422.
  4. If the version differs, 409 `changed` with `current` and the counts.
  5. If nothing changed, 200 `saved` with the stored version and no write.
  6. If the change is semantic, the post is not confirmed and the question has answers (or its answers could not be counted), 409 `confirm`.
  7. If the category changed, add `sort_order = keyBetween(last, undefined)`.
  8. Call `saveQuestion(id, changes, expectedVersion)`.
- Writer outcomes map as follows: `changed` re-reads the row and gives 409 `changed`, or 404 if the row is gone. `answers` gives 409, `invalid` 400, `forbidden` 403, `not-found` 404 and `failure` 500, each as `refused`.
- `createQuestionFromForm({ writer, form, locales, defaultLocale, scope }): Promise<CreateReply>` parses the post against the project's categories. A valid post sends `newQuestionFields(model)` to `createQuestion` and answers 303 `created` with the new id; `forbidden`, `invalid` and `failure` give 403, 400 and 500.
- `QuestionEditorWriter` is `Pick<SupabaseAdminWriter, …six methods>`. `EditorScope` is `{ elections, constituencies }`, each a list of `{ id }`.

## TDD

- **RED** (`256c99d1e`): 41 tests, all 41 failing against stubs that throw.
- **GREEN** (`e7224e195`): 41 of 41 pass.
- The tests cover:
  - changed with counts, both before the write and after a `changed` write;
  - confirm without the flag (counts known) and with unknown counts (`null`);
  - `confirmed=on` still asks;
  - a change with 0 answers writes without asking;
  - a text-only change writes only the changed column;
  - job key kept (`{ infoSections, min: 0, max: 5 }` with `max` cleared is written as `{ infoSections, min: 0 }`);
  - placement 4 → 5 and empty → 0;
  - a move to another category type asks first;
  - a foreign category gives `categoryMissing`;
  - every refusal status;
  - no `message` property anywhere in a reply body;
  - posted `draft`, `external_id` and `sort_order` are ignored on create.

## Gate exits

| Gate | Exit |
| --- | --- |
| `npx vitest run src/lib/server/admin/questionEditor.test.ts` | 0 (41 of 41) |
| `yarn workspace @openvaa/frontend check` | 0 (0 errors, 0 warnings) |
| `yarn assert:comment-hygiene` | 0 |
| `yarn assert:no-session-in-loads` | 0 (scans only routes and one shared load module; it does not cover this file) |
| `eslint` and `prettier --check` on both files | 0 |
| Acceptance greps: 3 exported functions, 0 `.message`, 0 service role | as specified |

## The A3 ruling

Adopted. Answers that arrive after the page loaded do not bump the question's version. So the server runs `semanticDiff` against the re-read row, using the stored category's and the target category's `category_type`, and checks it with `needsConfirmation` against the fresh counts. `confirmed` counts only when it equals `'true'` and applies only to that submit. The confirm dialog of 246-10 sets the hidden `confirmed=true` and reopens with the server's counts on a `confirm` reply.

## E2E

None in this plan. No route imports the module until 246-11, so no project serves it yet. The targeted browser proof comes with the routes.

## Deviations from Plan

**1. [Rule 3 - Blocking] `custom_data` is built inside `changedQuestionFields`, not rebuilt in the editor**
- **Found during:** Task 1 (GREEN).
- **Issue:** The implementation block asked for an editor-side `customDataPatch` → `applyCustomDataPatch` step. But 246-05's `changedQuestionFields(stored, model, locales)` already does exactly that over the stored object it is given, which here is the re-read row. Rebuilding it would duplicate the logic and risk the two copies drifting apart.
- **Fix:** The editor passes the re-read row to `changedQuestionFields`. The module doc names `applyCustomDataPatch` as the mechanism, and the job-key test proves the behaviour.
- **Commit:** `e7224e195`

**2. [Rule 1 - Bug] A category missing from the re-read list answers 500 `failure`**
- A stored or target category without a known `category_type` cannot be judged semantically. The form already refuses a foreign target with 422 `categoryMissing`. The only case left is a stored category missing from the list, a race that should never happen, and it is logged and refused rather than guessed.

Otherwise the plan was executed as written. The plan's `ScopeChoices` parameter is typed structurally (`EditorScope`) so that `lib/server` does not import from `routes/`.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: apps/frontend/src/lib/server/admin/questionEditor.ts
- FOUND: apps/frontend/src/lib/server/admin/questionEditor.test.ts
- FOUND: 256c99d1e (RED), e7224e195 (GREEN)
