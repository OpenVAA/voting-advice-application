---
phase: 248-question-management-end-to-end-sign-off-and-docs
plan: 15
subsystem: admin-app
tags: [admin-app, admin-dialog, import, layout, uat-gap, close-01, close-02]
requires: [248-09, 248-11, 248-13, 248-14]
provides:
  - "AdminDialog: the box is a flex column (via Modal's boxClass), the body a min-h-0 overflow-y-auto region (data-testid admin-dialog-body) and the actions outside it"
  - "ImportPreview: the rows region shrinks first, floor min(10rem, its rows' full height), no viewport cap; Needs confirmation heading with a hidden warning icon and text-error"
  - "ImportDialog: Commit's disabled reason in the actions above Commit; no Choose another file (button, session method, catalogue key)"
  - "#lib/testing/resizeObserver.ts: installResizeObserver() for jsdom tests that mount dimension bindings"
affects: [248-16, 248-17]
tech-stack:
  added: []
  patterns:
    - "A kit dialog's body is the part that shrinks and scrolls; a child that should give up height first is a min-h-0 flex column or carries min-h-0 and its own overflow"
    - "A floor that must never exceed the content: min-h-[min(10rem,var(--x))] with --x measured through bind:clientHeight"
key-files:
  created:
    - apps/frontend/src/lib/testing/resizeObserver.ts
    - .planning/workstreams/admin-content/phases/248-question-management-end-to-end-sign-off-and-docs/evidence/248-15-e2e.md
  modified:
    - apps/frontend/src/lib/admin/components/dialog/AdminDialog.svelte
    - apps/frontend/src/lib/admin/components/dialog/AdminDialog.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/import/components/ImportDialog.svelte
    - apps/frontend/src/lib/admin/questions/import/components/ImportDialog.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/import/components/ImportPreview.svelte
    - apps/frontend/src/lib/admin/questions/import/components/ImportPreview.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/import/importSession.svelte.ts
    - apps/frontend/src/lib/admin/questions/import/importSession.svelte.test.ts
    - apps/frontend/src/routes/admin/(protected)/questions/page.svelte.test.ts
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/adminApp.import.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - tests/tests/specs/admin/admin-questions.spec.ts
    - tests/tests/utils/adminQuestionsData.ts
key-decisions:
  - "248-15: every Admin dialog keeps its actions in view: AdminDialog adds flex flex-col to the box through Modal's boxClass and makes its body the min-h-0 scrolling region; Modal and ModalContainer are untouched"
  - "248-15: the import preview's rows region floor is min(10rem, its rows' full height), so a short file's region is exactly as tall as its rows; a plain min-h-[10rem] would have forced short previews to 10rem"
  - "248-15: the operator's text-destructive is DaisyUI's text-error (the theme has no destructive token; no new token added)"
  - "248-15: Commit's disabled reason moves into the dialog's actions, above Commit"
metrics:
  duration: "about 1 h 10 min"
  completed: 2026-12-17
---

# Phase 248 Plan 15: Import dialog fits its content Summary

**What changed:** the Admin dialog's box is now a column whose body shrinks and scrolls while the title and actions keep their height, so no Admin dialog can push its buttons out of view. In the import dialog the preview's rows region is what gives up height, down to 10rem. Commit's disabled reason now sits in the actions above Commit. Choose another file is gone, and Needs confirmation is marked with a warning icon and the error colour. This closes UAT gaps 8, 9 and 10.

## The empty space below Cancel

I found the cause by reading the CSS; operator ruling 2026-12-17 means no browser run was made. DaisyUI 5.8.2's `.modal-box` is itself the scroller (`overflow-y: auto`, `max-height: calc(100vh - 5em)`). It held:
- the title,
- a body whose preview region was capped at `50vh` whatever the box's own height,
- the reason,
- Choose another file,
- the action row.

On a desktop window all of that is taller than the box. So the box scrolled, the actions began below its visible edge, and scrolled to the end it showed its 1.5rem bottom padding under Cancel. The new E2E test bounds the gap below Cancel to the box's bottom padding + 1 px, and checks that the box itself does not scroll.

## The layout chain

1. `Modal`'s `.modal-box` gets `flex flex-col`, through `boxClass` merged with the caller's own classes (ImportDialog keeps `sm:max-w-5xl`). Title and `modal-action` are flex items with automatic minimums, so they keep their content height.
2. The AdminDialog body, `gap-md flex min-h-0 flex-col overflow-y-auto` with `data-testid="admin-dialog-body"`, is the one item that may shrink below its content. It scrolls only once its children cannot shrink any further.
3. The ImportPreview root is `min-h-0 flex-col`, so it shrinks inside the body.
4. The rows region is `shrink overflow-y-auto` with `min-h-[min(10rem,var(--import-rows-height))]`. `--import-rows-height` is its full unclamped height, measured as the inner rows' `clientHeight` plus the region's borders through dimension bindings. The `py-md` padding moved from the region to the inner rows wrapper so that the measurement includes it.

## Colour mapping

The theme has no `destructive` token (`command grep -rn destructive apps/frontend/src/app.css apps/frontend/src/tailwind-theme.css` prints nothing). DaisyUI's semantic destructive colour is `error`, so the heading uses `text-error`. No theme token was added, because v2.20's branding writes the semantic colours.

## Removed key

`adminApp.import.import.chooseAnother` is removed from all seven `adminApp.import.json` files, and `translationKey.ts` was regenerated. No key was added. `ImportSession.chooseAnother()` (an alias of `reset()`) is removed. The test that a check answering late is dropped already ran through `reset()`, and its second half now also uses `reset()` from the preview.

## Runs and deltas

Targeted runs skipped by operator ruling 2026-12-17; proved by 248-17's full run. No E2E run was made. Deltas: admin-questions +2. The titles, the assertions and the projects to watch are in `evidence/248-15-e2e.md`. Cumulative against `248-full`: admin-access +2, admin-questions +6, admin-contestants +1, admin-nomination-review +1. The full-suite expectation is 1162, plus akita's own changes since the rebase.

## Commits

| Task | Commit | Message |
| --- | --- | --- |
| 1 | `d08d30c6b` | fix(admin): dialogs keep their actions in view; the import preview gives up height |
| 2 | `b47aa82de` | fix(admin): leaner import preview and a marked Needs confirmation section |
| 3 | `e3b73cdea` | test(admin): the import dialog fits its content and keeps its actions |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] A plain `min-h-[10rem]` would force short previews to 10rem**
- **Found during:** Task 1
- **Issue:** the plan's class string gives every preview region a 10rem minimum. That contradicts its own E2E assertion that a one-row preview is exactly as tall as its content, and it brings back empty space for short files.
- **Fix:** the floor is `min(10rem, full height)`, with the full height measured by `bind:clientHeight`/`bind:offsetHeight`. The artifact check's literal `min-h-[10rem]` is not present; `min-h-[min(10rem,var(--import-rows-height))]` is.
- **Commit:** `d08d30c6b`

**2. [Rule 3 - Blocking] jsdom has no ResizeObserver**
- Svelte's dimension bindings create one when they mount. A new test helper, `#lib/testing/resizeObserver.ts` with `installResizeObserver()`, installs an inert one on the global object, so `vi.unstubAllGlobals()` in the questions page test keeps it. It is used in the ImportPreview, ImportDialog and questions page tests.
- **Commit:** `d08d30c6b`

**3. E2E "exactly two buttons in the actions"**
- The action row is the shared Modal's markup and has no test id. The tests may not use CSS locators, and Modal is not to be edited. The test therefore asserts that the body has no button and the dialog has exactly three: Import changes, Cancel and Modal's Close dialog. The unit test asserts that the `.modal-action` holds exactly Commit and Cancel.

**4. Red tests in Task 2 without a session assertion**
- The removal of `chooseAnother` is proven by the plan's grep gate (which a `'chooseAnother' in session` assertion would itself have tripped) and by typecheck. Two tests went red first: the actions/body test and the Needs confirmation heading test.

**5. `tests/tests/fixtures/admin/adminQuestionImport.ts` unchanged**
- It had no Choose another file step. The test id was removed from `adminQuestionsData.ts`, which also gained `ADMIN_DIALOG_BODY_TEST_ID`, in commit `e3b73cdea` rather than in Task 2's commit.

**6. Operator ruling 2026-12-17**
- No E2E run was made: no red, pre or targeted green run. The plan's Task 3 verify (a `248-15-green*` run) is not met, by design.
- STATE.md and ROADMAP.md were edited by hand at the orchestrator's instruction, against the plan's execution rule. CLOSE-01 is not marked complete.

## Gates

- Unit tests went red, then green:
  - Task 1: 3 red (the AdminDialog body, the preview floor, the reason in the actions).
  - Task 2: 2 red (the ImportDialog actions/body, the Needs confirmation heading).
- `yarn workspace @openvaa/frontend test:unit`: 530 files passed, 1 skipped; 14568 passed, 33 skipped.
- Admin, routes/admin and i18n subset after Task 2: 115 files and 5646 tests, all passed.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
- `yarn lint:check`: exit 0. This includes `typecheck:tests`, `assert:admin-kit-markup`, `assert:admin-literals` and `assert:comment-hygiene`. The remaining warnings are in files outside this plan.
- Prettier and ESLint on every touched file: clean. `yarn workspace @openvaa/supabase typecheck`: exit 0.
- The plan's grep gate for `chooseAnother|choose-another` across src, messages and tests prints nothing.
- The staged-path guard was empty before every commit. `git diff HEAD~3 -- apps/frontend/src/lib/components/modal` is empty.

## Open items for 248-17's Human re-check

- Look at the import dialog with a long file at desktop and phone sizes: Commit and Cancel stay in view, and the rows region shrinks to 10rem; on a phone the dialog body then scrolls. Commit's reason is now a centred line above Commit, in the actions.
- Every Admin dialog's body now scrolls when it is taller than the window, instead of the whole box scrolling. Check one long form dialog (for example on the contestant page) on a phone.
- Needs confirmation's `text-error` heading in light and dark: the axe scan proves contrast. Re-check it under v2.20 branding with UAT check 6.
- Without Choose another file, replacing the file means Cancel and reopening the dialog: confirm that this is wanted.
