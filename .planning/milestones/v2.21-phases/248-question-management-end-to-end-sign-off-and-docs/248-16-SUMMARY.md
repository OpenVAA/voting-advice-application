---
phase: 248-question-management-end-to-end-sign-off-and-docs
plan: 16
subsystem: admin-questions
tags: [admin-app, category-editor, reorder, form-actions, status-banner, e2e, uat-gap, close-01]
requires: [248-08, 248-09, 248-11, 248-13, 248-15]
provides:
  - "CategoryForm ends in FormActions: Cancel (a link to the questions list) left of Save category, sticky row, idle Save with No changes to save"
  - "Category edit page: one always-mounted sr-only live region (admin-question-category-announcer) outside the keyed form; the saved message's visible copy in the row"
  - "Reorder mode: Discard new order / Save order as a sticky FormActions row after the list; reorder refusals inside the row"
affects: [248-17]
tech-stack:
  added: []
  patterns:
    - "Dirty state from the form as rendered: serialize `new FormData(form)` after mount and after every input/change, each after `await tick()`, and compare with the mount-time snapshot"
key-files:
  created:
    - .planning/workstreams/admin-content/phases/248-question-management-end-to-end-sign-off-and-docs/evidence/248-16-e2e.md
  modified:
    - apps/frontend/src/lib/admin/questions/components/CategoryForm.svelte
    - apps/frontend/src/lib/admin/questions/components/CategoryForm.type.ts
    - apps/frontend/src/lib/admin/questions/components/CategoryForm.svelte.test.ts
    - apps/frontend/src/routes/admin/(protected)/questions/categories/new/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/categories/[categoryId=uuid]/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/categories/[categoryId=uuid]/page.svelte.test.ts
    - apps/frontend/src/routes/admin/(protected)/questions/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/page.svelte.test.ts
    - tests/tests/specs/admin/admin-questions.spec.ts
    - tests/tests/fixtures/admin/adminQuestions.fixture.ts
    - tests/tests/utils/adminQuestionsData.ts
decisions:
  - "Save category is idle while the form as rendered equals its mount-time snapshot, except after a conflict and when mounted with a refused post's values (mirrors 248-13's editor rule)"
  - "The category form's ErrorSummary moved into the row's message area, as 248-13 placed the editor's (no fallback needed)"
  - "Cancel on the category form is a link (cancelHref): the form has no leave guard"
  - "In reorder mode the refusal (with Reload questions when stale) renders only in the row; outside reorder mode it stays in the page-top alert; both through one snippet"
  - "The reorder row's sticky tolerance in E2E is 0–8 px, as 248-13's editor test, not the plan's 1 px"
metrics:
  duration: "about 1 h 15 min"
  completed: 2026-12-17
  tasks: 3
  files: 12
---

# Phase 248 Plan 16: Category editor and reorder save rows Summary

The category editor, the new-category page and reorder mode on the questions list now share the question editor's save row: the kit's `FormActions`, sticky at the window's bottom while its section is on screen, with Cancel (Discard new order in reorder mode) left of Save and the messages about the save above Save. Save category is idle with the reason No changes to save until the form changes; the saved message is a dismissible copy above Save category and is announced from a live region that survives the form's remount. This carries UAT gaps 3–6 to the other question-management sections whose save actions can be off-screen, subject to 248-17's full run.

## Behaviour changes

- **Idle Save category** (gap 3): `submitDisabled = !dirty && !conflict && !mountedWithPostedValues`, reason `adminApp.kit.formActions.unchanged`. `dirty` compares `URLSearchParams(FormData(form))` serialized after `onMount` + `tick()` with the same serialization taken after `tick()` on every `input`/`change`, so inputs that follow state set by a control (the hidden election ids, checkbox `checked` bound to state) are read as rendered. Undoing a change makes Save idle again.
- **Cancel** (gap 4): `cancelHref` = the questions list, test id `admin-question-category-cancel`. No leave guard exists on the category form.
- **Sticky row** (gap 5): `FormActions` is the form's last child; in reorder mode it follows the categories' list inside the page column, after the instructions and the list.
- **Messages above Save** (gap 6): the category row's `messages` hold the `{#key answered}` ErrorSummary (not dismissible, still focused on a refused save), the conflict banner (`dismissible={false}`, Reload category) and the write-failure alert (`dismissKey={form}`, focus back to Save category). In reorder mode, the stale/failed refusal (with Reload questions) shows in the row with focus back to Save order on dismiss; after reorder mode ends, outcomes go to the page-top banners as before.
- **Announcing** (WCAG 4.1.3): the category page's visible live `StatusBanner` became `<div class="sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="admin-question-category-announcer">` outside `{#key data.category.updated_at}`; the form gets `status={saved}` and `statusKey={form}` (`statusLive={false}`, test id `admin-question-category-status`).
- Reorder by keyboard and drag, its announcer, the stale refusal's Reload questions, the pending hold and the leave dialog are unchanged (60 page unit tests pass, the existing reorder tests unchanged).

## What was done

- **Task 1** (`70d0e9f6e`): CategoryForm, its type (`status`, `statusKey` with TSDoc), both category pages, unit tests. Red first: 8 CategoryForm cases (7 new, plus the adapted error-summary case) and 3 page cases failed; then green.
- **Task 2** (`9c18efbc3`): questions list reorder row as `FormActions` (`submitType="button"`, `onSubmit={saveOrder}`, `submitId={saveOrderId}`, `pending={saving}`, `submitDisabled={!changed}`, `onCancel={discardOrder}`, Discard label, test ids kept); the refusal banner extracted into a `refusal` snippet used at the top (outside reorder mode) and in the row. Two page unit tests added, red first (both failed), then green.
- **Task 3** (`d03993339`, evidence in the docs commit): two E2E tests, page-object additions, the category error-summary scans' `reach` adapted. No E2E run (operator ruling 2026-12-17).

## ErrorSummary placement

Moved into the row, as 248-13 did for the editor. The unit test checks it is in the row, before Save category, focused after a refused save, has no Dismiss, and that its first link focuses the name field.

## Runs and deltas

Targeted runs skipped by operator ruling 2026-12-17; proved by 248-17's full run. Expected delta: admin-questions +2 (titles in `evidence/248-16-e2e.md`). Cumulative against `248-full`: admin-access +2, admin-questions +8, admin-contestants +1, admin-nomination-review +1; full-suite expectation 1164.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical] Focus on Save category after a save**
- **Found during:** Task 1
- **Issue:** a save remounts the keyed form, so the pressed Save category is destroyed and focus falls to the body.
- **Fix:** CategoryForm focuses Save category on mount when `form.type === 'saved'`, as QuestionForm does.
- **Commit:** `70d0e9f6e`

**2. [Rule 1 - Mirror] Idle-Save rule includes posted values**
- The plan wrote `submitDisabled={!dirty && !conflict}`; the form also stays pressable when mounted with a refused post's values (a non-JS post), as 248-13's editor rule does.

**3. [Rule 3 - Blocking] Category page object waits for hydration**
- `gotoNew`/`gotoEdit` now wait for the navigation focus reset: text typed before hydration would be read as the starting point and leave Save category idle (248-13 found the same for the editor).

**4. Unit tests for Task 2**
- The plan named no test file for Task 2; two page unit tests were added (row after the list, Discard before Save order; refusal in the row, dismissible, focus to Save order), red then green.

**5. E2E sticky tolerance 0–8 px** instead of 1 px, matching 248-13's measured 5.17 px gap on the same component.

**6. Operator ruling 2026-12-17**: no red, pre or targeted green run; the Task 3 verify (`248-16-green*`) is not met by design. STATE.md and ROADMAP.md edited by hand at the orchestrator's instruction, against the plan's execution rule; CLOSE-01 not marked complete.

## Gates

- `npx vitest run src/lib/admin src/routes/admin`: 107 files, 1609 tests passed (after Task 2)
- `yarn workspace @openvaa/frontend test:unit`: 530 files passed, 1 skipped; 14578 passed, 33 skipped
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings (after each task)
- `yarn assert:admin-kit-markup`, `assert:admin-literals`, `assert:comment-hygiene`: 0 findings
- Prettier and ESLint on every touched file: clean; `yarn typecheck:tests`: exit 0
- Staged-path guard: empty before every commit; no v2.20-owned file changed; no shared component outside `lib/admin` changed

## Open items for 248-17's Human re-check

- Category editor: Save category is idle on a fresh new-category page too, with No changes to save (the operator's rule applied to both pages, as on the new-question page).
- The category form's error summary now appears in the sticky row at the bottom, not above the first field.
- Reorder mode: Save order lost its check icon (FormActions has no icon prop) and Discard new order now sits left of Save order (was right of it), below the list instead of under the instructions.
- The reorder row's stuck position (0–8 px tolerance) and the row's height with a refusal on a phone: look whether a gap shows under the row and whether the list stays usable.
- The two new tests and the category scan adaptation are unproven in a browser until `248-gaps-full`.

## Known Stubs

None.

## Threat Flags

None: T-248-38 (Save enabled whenever `conflict` is set) is implemented and unit-tested; T-248-37 accepted (Discard behaviour unchanged, the leave guard still asks).

## Self-Check: PASSED

Files: this SUMMARY, `evidence/248-16-e2e.md` and every modified source file exist. Commits: `70d0e9f6e`, `9c18efbc3`, `d03993339` are in the history.
