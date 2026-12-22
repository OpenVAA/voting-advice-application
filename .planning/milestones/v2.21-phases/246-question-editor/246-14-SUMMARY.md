---
phase: 246-question-editor
plan: 14
subsystem: admin-questions
tags: [admin, questions, editor, list, entry-points, e2e, a11y]
requires:
  - phase: 246-11
    provides: "AdminAppQuestion, edit page, EDITOR_TEST_IDS, owned cat-a / cat-empty"
  - phase: 246-13
    provides: "AdminAppQuestionNew with ?category=<uuid> preselection, adminQuestionEditor.newPath"
provides:
  - "QuestionCategorySection emptyAction?: Snippet<[AdminQuestionCategoryRow]>, rendered in the empty category's EmptyState, never in reorder mode"
  - "Questions list: Add question as each header's first action and in an empty category's empty state (AdminAppQuestionNew?category=<id>), and each question name linked to AdminAppQuestion"
  - "admin-questions: the entry-point test (+1); admin-a11y-scan: admin-question-editor pair on a base question's edit page (+2)"
affects: [246-15]
tech-stack:
  added: []
  patterns:
    - "A section action that takes its row is handed to a kit component taking a no-argument Snippet through a local wrapper snippet that renders it with the row"
key-files:
  created:
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-14-e2e.md
  modified:
    - apps/frontend/src/routes/admin/(protected)/questions/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/page.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/components/QuestionCategorySection.svelte
    - apps/frontend/src/lib/admin/questions/components/QuestionCategorySection.type.ts
    - apps/frontend/src/lib/admin/questions/components/QuestionCategorySection.svelte.test.ts
    - tests/tests/utils/adminQuestionsData.ts
    - tests/tests/specs/admin/admin-questions.spec.ts
    - tests/tests/specs/admin/admin-a11y-scan.spec.ts
    - tests/playwright.config.ts
    - scripts/assert-a11y-scan-wiring.mjs
key-decisions:
  - "The name link is passed only to the normal-mode sections. Reorder mode renders its own sections without nameCell, so the names there are plain text without a reorder check in the snippet"
  - "One addQuestion snippet serves both the header action and the empty-state action and differs only in the test id, so the two links cannot drift apart"
  - "The scan entry finds its question by external id in beforeAll, as the contestant entry does, and builds the address inside open"
requirements-completed: [EDIT-01, EDIT-04]
duration: 40min
completed: 2026-12-15
---

# Phase 246 Plan 14: Question list entry points and the editor's page scan Summary

**The questions list now leads to the editor. Every category header starts with Add question, which opens `R/questions/new?category=<id>` with that category chosen. An empty category offers the same link in its empty state, through the section's new `emptyAction` snippet. Every question name links to its editor, except in reorder mode. The edit page of a base-dataset question is now in the Admin App's light and dark page scans. Both tests were seen failing first, the scan pair under a reverted negative-control mutation. `admin-questions` passed 66/66 (+1, +24 against 245-full) and `admin-a11y-scan` passed 18/18 (+2).**

## Performance

- **Duration:** about 40 min (01:10–01:50 UTC), including four E2E runs
- **Completed:** 2026-12-15
- **Tasks:** 2 of 2
- **Files:** 10 modified, 1 evidence file created (plus the appended `246-applied-versions.txt`)

## Accomplishments

- **`QuestionCategorySection`**
  - Gained `emptyAction?: Snippet<[AdminQuestionCategoryRow]>`, with TSDoc and a docstring bullet.
  - An empty category renders it as its `EmptyState` action, through a local `categoryEmptyAction` snippet.
  - It is left out in reorder mode and whenever the category has rows.
- **List page (`questions/+page.svelte`)**
  - `nameCell`: `<a class="link font-bold" data-testid="admin-questions-row-edit">` linking to `AdminAppQuestion`, inside the section's `{id}-name` span.
  - Header actions are now in this order: Add question, Edit category, publish toggle, Delete category. Add question has `icon="create"`, `class="w-auto"` and `aria-describedby="{id}-heading"`, and its text is `editor.addQuestion`.
  - `emptyAction` is the same button with `data-testid="admin-questions-category-empty-add-question"`.
  - The docstring gained a bullet on these entry points.
- **Unit tests**
  - Section: 3 new cases. The empty action is given the category and is axe-clean, it is absent when the category has questions, and it is absent in reorder mode.
  - Page: 2 new cases, name links and the empty-category Add question, both axe-checked.
  - Page, extended: the header test now checks that Add question comes first, its href and its description. The reorder-mode test now checks there are no name links and no Add question, and that the name is plain text.
  - All four new behaviours were seen red before the implementation.
- **E2E**
  - `LIST_TEST_IDS` gained `rowEdit`, `categoryAddQuestion` and `categoryEmptyAddQuestion`.
  - New test in `admin-questions`, with a spec header bullet.
  - The `admin-question-editor` scan entry is on `test-e2e-base-qu-info-singleChoiceCategorical`, resolved in `beforeAll`. Its reach is proven by a filled English name, the `singleChoiceCategorical` type and a visible choice.
  - The spec header now reads "nine protected pages … a question's editor … Eighteen tests". The `admin-a11y-scan` project comment and the wiring guard's counts are updated to match (16 → 18).

## Task Commits

1. **Task 1: entry-point test and editor scan entry (RED)**: `af6c03022` (test)
2. **Task 2: list entry points**: `b797fdad7` (feat), then the green evidence in `eb39fbcc0` (docs)

## E2E

| Run | HEAD | Result |
|---|---|---|
| `246-14-red-admin-questions` | `112e35a6b` + uncommitted tests | 68 total, 67 passed. **Only the new test failed**, because `cat-a`'s `admin-questions-category-add-question` was not found. Not void |
| `246-14-red-admin-a11y-scan` | `112e35a6b` + uncommitted tests + mutation | 20 total, 18 passed. **Only the new pair failed**, on axe `image-alt`. Not void |
| `246-14-admin-questions` | `b797fdad7` | **68/68**, wrapper exit 0. `project-pins.mjs` exit 0, verdict OK, project 66 (baseline 42, +24) |
| `246-14-admin-a11y-scan` | `b797fdad7` | **20/20**, wrapper exit 0. `project-pins.mjs` exit 0, verdict OK, project 18 (baseline 16, +2) |

**Negative control.** Inserted `  <img src="" />` as the first child of `<MainContent>` in `apps/frontend/src/routes/admin/(protected)/questions/[questionId=uuid]/+page.svelte`. Reverted it with `git checkout -- "<that path>"`. `git diff --name-only -- apps packages` was empty before the RED commit, and no commit contains the mutation.

**Deltas against 245-full:**
- `admin-questions`: 42 → 66. That is **+1** from this plan and **+24** cumulative (246-11 +12, 246-12 +7, 246-13 +4, 246-14 +1).
- `admin-a11y-scan`: 16 → 18, **+2**.
- No other project drives the changed page or component.

**Title pins (ADDED by this plan):**
- `editor: Add question opens the editor with its category chosen, an empty category offers it too, and a question name opens its editor`
- `axe accessibility scan — admin-question-editor` and `axe accessibility scan — admin-question-editor (dark)`

## Gate exits

| Gate | Exit |
|---|---|
| vitest: `QuestionCategorySection` and the list page test (the plan's command) | 0 (2 files, 73 tests). Red first: 4 failed |
| vitest: `src/lib/admin/questions` + `routes/admin/(protected)/questions` | 0 (32 files, 507 tests) |
| `yarn workspace @openvaa/frontend check` | 0 errors, 0 warnings |
| `yarn assert:admin-kit-markup`, `yarn assert:comment-hygiene`, `node scripts/assert-a11y-scan-wiring.mjs` | 0 |
| `yarn lint:check` (which includes `typecheck:tests`) | 0 |
| `command grep -c "\b16\b\|Sixteen"` on the scan spec and the wiring guard | 0 and 0 |
| Staged-path guard, before every commit | empty |

## Deviations from Plan

**1. [Verify wording] Task 1's `git log -1` clause**
- Task 1's automated verify ends with `git log -1 --format=%s | grep "^test(246-14)"`. That clause holds only until the next commit.
- It held at the RED commit. The final re-check used `git log --format=%s`, and every other clause passed unchanged.

**2. [Plan wording] The name link's reorder-mode check**
- The plan says the `nameCell` snippet renders plain text "while `reorder`".
- Reorder mode renders its own `QuestionCategorySection` instances, and none of them is given `nameCell`. So the names there fall back to the section's plain name, and the snippet needs no reorder branch.
- Both the unit test and the E2E test assert that reorder mode has no link.

**3. [Evidence] `246-applied-versions.txt`**
- Every hold appends one line to this file, so it was committed with the RED and evidence commits, as in earlier plans.

Otherwise the plan was executed as written. No new package and no stack repair were needed: the stack was healthy at the start (auth health 200).

## Known Stubs

None.

## Threat Flags

None. These threats are mitigated as planned:

- **T-246-60:** the `?category=` link carries only the id of a category the list loaded, and it is URI-encoded. The create route preselects it only when it is one of the project's categories (246-13).
- **T-246-61:** the mutation was reverted and checked before the RED commit.

T-246-62 is accepted: the scan reads one base question and writes nothing.

## Self-Check: PASSED

- FOUND: the list page, `QuestionCategorySection.type.ts`, `evidence/246-14-e2e.md`
- FOUND: `tests/e2e-runs/246-14-red-admin-questions`, `246-14-red-admin-a11y-scan`, `246-14-admin-questions`, `246-14-admin-a11y-scan`
- FOUND: commits `af6c03022`, `b797fdad7`, `eb39fbcc0`
