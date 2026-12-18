---
phase: 246-question-editor
plan: 10
subsystem: admin-frontend
tags: [admin, questions, editor, svelte5, form, a11y, tdd]
requires:
  - phase: 246-05
    provides: "readQuestionForm, validateQuestionModel, rowToFormModel, QuestionFormModel, CHOICE_TYPES, TYPE_SETTING_KEYS"
  - phase: 246-06
    provides: "semanticDiff, needsConfirmation, SemanticChange, SemanticChanges.svelte"
  - phase: 246-07
    provides: "questionRefusalKey"
  - phase: 246-08
    provides: "ChoiceEditor, TypeSettings, questionFormErrorMessage"
  - phase: 246-09
    provides: "EditorReply bodies (mirrored client-side as QuestionFormActionResult)"
provides:
  - "QuestionForm.svelte: the whole editor form (summary band, live lines, S1-S3, banners, error summary, D1, D2)"
  - "QuestionForm.type.ts: AnswerCounts, QuestionFormActionResult, QuestionFormProps"
  - "Barrel exports for QuestionForm, ChoiceEditor, TypeSettings, SemanticChanges"
  - "ChoiceEditor and TypeSettings take an optional `id` base for their control ids"
affects: [246-11, 246-13]
tech-stack:
  added: []
  patterns:
    - "Uncontrolled kit inputs + one live model: oninput/onchange on <form> → readQuestionForm(new FormData(form)) → $state model; dirty = canonical JSON vs the model read on mount"
    - "Choice snapshot on a type change, read while the old ChoiceEditor is still mounted; seeds two choices with newChoiceId when empty"
    - "Conflict memory: the newer row and counts of a `changed` reply are kept in $state, so a later `confirm` or refusal reply does not drop the newer version"
key-files:
  created:
    - apps/frontend/src/lib/admin/questions/components/QuestionForm.svelte
    - apps/frontend/src/lib/admin/questions/components/QuestionForm.type.ts
    - apps/frontend/src/lib/admin/questions/components/QuestionForm.svelte.test.ts
  modified:
    - apps/frontend/src/lib/admin/questions/components/index.ts
    - apps/frontend/src/lib/admin/questions/components/ChoiceEditor.svelte
    - apps/frontend/src/lib/admin/questions/components/ChoiceEditor.type.ts
    - apps/frontend/src/lib/admin/questions/components/TypeSettings.svelte
    - apps/frontend/src/lib/admin/questions/components/TypeSettings.type.ts
key-decisions:
  - "Error-summary links into ChoiceEditor/TypeSettings: both take an optional `id` base prop (default $props.id(), as LocalizedField and ErrorSummary do); the form passes `{uid}-choices` and `{uid}-settings` and builds `{id}-choice-{key}-label-{locale}`, `{id}-choice-{key}-value`, `{id}-setting-{key}`; a list-level `choices` error links to the first choice's label (its value for scaleFlat) or to Add choice, which now carries `{id}-choice-add`"
  - "The newer row of a `changed` reply is remembered in $state until the form remounts, so Save question again keeps the newer expectedVersion even after a following `confirm` reply replaces the `form` prop"
  - "The server `confirm` reply opens D1 once per reply object (identity), not per answered counter: a reply mounted with the form opens it too"
  - "The answered-type note is shown only for a total above zero or unknown (UI-SPEC S2), though the catalogue has a =0 variant"
  - "The summary band's QuestionStatus gets no reasons: the live Before-publishing line already carries them, so they are not shown twice"
requirements-completed: [EDIT-01, EDIT-02, EDIT-03, EDIT-05, EDIT-06]
duration: 25min
completed: 2026-12-14
---

# Phase 246 Plan 10: Question editor form Summary

**One `QuestionForm` composes the whole editor. It has the summary band, live missing-translation and Before-publishing lines from 245's readiness rule, and three sections where typed choices survive a type switch. It also carries the conflict and refusal banners, a linked error summary, the answer-aware semantic-change confirmation (D1) and the dirty-state leave guard (D2). All of it is unit-tested with axe in every state and exported through the components barrel.**

## Performance

- **Duration:** about 25 min
- **Completed:** 2026-12-14
- **Tasks:** 3 of 3 (RED, body, GREEN)
- **Files:** 3 created, 5 modified

## Accomplishments

- **New and edit form.** The edit page has a summary band (`<dl>`) with the status, the answer counts or Not available, and the external id with its hint, plus the live note while voters see the question. On the new page the type starts on Choose a type with no panel and the category on Choose a category, unless the page preselects one. Allow an explanation and Answer required start checked.
- **Live lines.** Missing-translation lines follow the question (always), the short name and description (once one locale has text) and each choice label. They are joined with `Intl.ListFormat` in the UI locale. The Before-publishing line comes from `questionReadiness` over the model, with choices passed as `{ id, label }`.
- **Type and answers.** The type hint follows the selection, and the answered-type note shows for an answered or unknown-count question. A switch keeps the typed choices and seeds two choices when none exist. `TypeSettings` sits in `{#key type}` (several-choice and ranking types get both editors). The ranking note is derived from the stored row and counts.
- **Category and scope.** Each category option shows the category's type, and a draft says so. A scope line and an outside-scope warning follow the chosen category. The scope groups match CategoryForm, with the stored elections posted hidden when the project has one election.
- **Banners and errors.** The conflict alert has Reload question (`invalidateAll` then `onreload`), the newer `expectedVersion` and Save question again. Each refusal gets one alert from `questionRefusalKey`, plus Back to questions for `not-found` and `forbidden`. `malformed` shows `errors.writeFailed`. The `ErrorSummary` is keyed per answer, lists errors in form order and links to each control.
- **D1.** The submit gate runs browser validation first, then `semanticDiff` against the newer row (or the stored one) with the matching counts, then `needsConfirmation`. Cancel focuses Save; Save changes posts a hidden `confirmed=true` with `requestSubmit`. A server `confirm` reply opens the same dialog with its own counts and changes.
- **D2.** `beforeNavigate` holds a navigation while the form is dirty and no save is pending; `leave` navigations are skipped. Confirming continues with `goto` (same origin) or `location.assign`; Cancel focuses Save. `beforeunload` is registered only while dirty. `PreventNavigation` and `window.confirm` are not used.

## Task Commits

1. **Task 1: QuestionForm unit tests (RED)**: `58d20afef` (test)
2. **Task 2: form sections, banners and validation**: `25d246068` (feat)
3. **Task 3: D1 confirmation, leave guard, barrel (GREEN)**: `516a3cf92` (feat)

## TDD record

- **RED** (`58d20afef`): 31 tests, **31 failed** (stub renders an empty `<form>`).
- **After Task 2** (`25d246068`): 24 passed, 7 failing. All 7 are D1 or leave-guard cases, as the plan expects:
  - asks before a label change on an answered question … Save changes submits confirmed (D1 + D1 axe)
  - asks with the unknown-count sentence when the answers could not be counted (D1)
  - opens the confirmation with the server counts and changes after a confirm reply (server confirm)
  - after a save over a newer version: … the confirmation judged against the newer row (its D1 half)
  - holds a navigation away from unsaved changes in a danger dialog … (D2 + D2 axe)
  - does not hold a clean form, a full unload, nor a navigation while a save is pending (D2)
  - asks the browser before an unload only while the form is dirty (D2)
- **GREEN** (`516a3cf92`): **31/31 passed**.

## Axe states (expectNoAxeViolations, 9 call sites)

New empty form; edit published with answers; edit draft with missing translations; ErrorSummary (browser validation); D1 open; conflict banner; each of the five refusal banners (`it.each`); D2 open.

## Gate exits (after the last code commit)

| Gate | Exit |
|---|---|
| `npx vitest run src/lib/admin/questions` (23 files, 321 tests, includes the four component tests) | 0 |
| `npx vitest run "src/routes/admin/(protected)/questions"` (5 files, 133 tests: barrel consumers) | 0 |
| `yarn workspace @openvaa/frontend check` (4305 files, 0 errors, 0 warnings) | 0 |
| `yarn assert:admin-kit-markup` (0 findings) | 0 |
| `yarn assert:comment-hygiene` (0 violations) | 0 |
| `yarn lint:check` | 0 |
| `prettier --check` on touched files | 0 |
| Staged-path guard (forbidden kit/catalogue paths), before every commit | empty |

Acceptance greps: the `readQuestionForm|needsConfirmation|beforeNavigate|beforeunload|questionRefusalKey` count is 10. The `PreventNavigation|window.confirm|error.message` count is 0, and so is the reactive destructure of `locale`. `bind: keep` appears 3 times (form, D1, D2), the barrel has 4 of its exports, the component is 933 lines, and the test file calls `expectNoAxeViolations` 9 times.

## E2E

No E2E run in this plan. No page mounts `QuestionForm` until 246-11 (the edit route) and 246-13 (the new route), so no Playwright project drives this code yet. The plan's execution rules say so too. Project test-count deltas against the last full run: none (no spec or fixture changed).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] ChoiceEditor and TypeSettings gained an optional `id` base prop**
- **Found during:** Task 2
- **Issue:** Both built their control ids from their own `$props.id()`, so the form's error summary could not link to a choice label or value, or to a setting (the 246-08 carry-over).
- **Fix:** Added `id?: string` (default `$props.id()`) to both, with `Omit<…, 'id'>` on the element attributes. The id-derived constants became `$derived`, and Add choice got `{id}-choice-add`. Docstrings and TSDoc were updated. Their tests (29) still pass.
- **Files modified:** ChoiceEditor.svelte/.type.ts, TypeSettings.svelte/.type.ts (not in the plan's `files_modified`)
- **Commit:** `25d246068`

**2. [Rule 1 - Bug] Conflict version kept across replies**
- **Found during:** Task 2 design
- **Issue:** If the conflict were derived from the `form` prop alone, a later `confirm` reply would put the old `expectedVersion` back, and Save question again would loop on `changed`.
- **Fix:** The newer row and counts are kept in `$state` from the first `changed` reply until the form remounts.
- **Commit:** `25d246068`

**3. [Rule 1 - Test] Two RED expectations corrected**
- **Found during:** Task 2
- **Issue:** (a) The readiness sentence nests its reason phrase inside `readiness.notReady`, so the fake `t` escapes the inner JSON. The test now checks the key and the language name separately. (b) The RED test expected the answered-type note at zero answers, but UI-SPEC S2 shows it only for a total above zero or unknown, so the test now asserts that it is absent.
- **Commit:** `25d246068`

**4. [Plan wording] D1 opened once per server reply, not "once per `answered`"**
- A `confirm` reply present when the form mounts must also open D1, and the `answered` counter does not change for it. D1 is therefore keyed on reply identity.

**5. [Intermediate lint warning] Task 2 commit**
- `dirty` was declared but not yet read in `25d246068` (one `no-unused-vars` warning, not an error). The leave guard in `516a3cf92` reads it. `yarn lint:check` exits 0 at the final commit.

## Known Stubs

None. `questionName: (id) => id` in the readiness call is never reached, because a question has no `questionsNotReady` reason.

## Self-Check: PASSED

- FOUND: apps/frontend/src/lib/admin/questions/components/QuestionForm.svelte
- FOUND: apps/frontend/src/lib/admin/questions/components/QuestionForm.type.ts
- FOUND: apps/frontend/src/lib/admin/questions/components/QuestionForm.svelte.test.ts
- FOUND: commits 58d20afef, 25d246068, 516a3cf92
