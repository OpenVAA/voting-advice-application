---
phase: 245-category-and-question-management
plan: 05
subsystem: frontend-admin
tags: [admin-app, reorder, drag, a11y, tdd]
requires:
  - 245-01 (adminApp.questions.reorder.move* messages)
  - 245-02 (AdminQuestionCategoryRow, AdminQuestionRow, QuestionReorderPayload)
provides:
  - reorderModel.ts: Arrangement, arrangementOf, moveCategory, moveCategoryBy, moveQuestion, moveQuestionBy, isUnchanged, toReorderPayload
  - reorderDrag.svelte.ts: createZoneSortable (handle(id), zone(), draggingId, gap)
  - components/ReorderControls.svelte (+ type) and the components barrel
affects: [245-13]
tech-stack:
  added: []
  patterns: [zone-scoped pointer sortable marked by data-reorder-zone / data-reorder-item]
key-files:
  created:
    - apps/frontend/src/lib/admin/questions/reorderModel.ts
    - apps/frontend/src/lib/admin/questions/reorderModel.test.ts
    - apps/frontend/src/lib/admin/questions/reorderDrag.svelte.ts
    - apps/frontend/src/lib/admin/questions/reorderDrag.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/components/ReorderControls.svelte
    - apps/frontend/src/lib/admin/questions/components/ReorderControls.type.ts
    - apps/frontend/src/lib/admin/questions/components/ReorderControls.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/components/index.ts
  modified: []
decisions:
  - "Zone items are [data-reorder-item] elements whose nearest [data-reorder-zone] ancestor is the zone; zone() sets that attribute, so a question zone nested in a category row is not counted by the category zone"
  - "zone is a factory, zone(), as the interface writes it, alongside handle(id)"
  - "The ghost also loses data-testid, data-zone and data-reorder-zone, so no E2E locator or focus lookup finds it"
metrics:
  duration: ~25 min
  completed: 2026-12-14
---

# Phase 245 Plan 05: Reorder model, drag attachment and controls Summary

These are the reorder parts for MANAGE-03, each tested on its own. A pure arrangement model returns null for a move that is impossible, crosses zones or changes nothing. A pointer drag works from the handle only, within one zone, and is adapted from the ranking sortable without importing or editing it. `ReorderControls` gives an `aria-hidden` handle plus Move up / Move down buttons named for the item.

## Commits

| # | Hash | Message |
|---|------|---------|
| 1 | 8a18e8306 | test(245-05): failing tests for the reorder arrangement |
| 2 | 36bbb3325 | feat(245-05): reorder arrangement model |
| 3 | 04430fca9 | test(245-05): failing tests for the reorder drag and controls |
| 4 | 0e7d0666f | feat(245-05): reorder drag attachment and controls |

Every commit is pushed to `origin/feat/admin-content-editing`. TDD gates: each `test(...)` commit comes before its `feat(...)`. No refactor commit was needed.

## TDD runs

- **Task 1 RED:** `vitest run reorderModel.test.ts` exited 1 ("1 failed, no tests"; the module was missing). **GREEN:** 16/16.
- **Task 2 RED:** `vitest run reorderDrag.svelte.test.ts components` exited 1 ("2 failed, no tests"). **GREEN:** 14 + 11.

## Case counts

| File | Cases |
|------|-------|
| reorderModel.test.ts | 16. One asserts `QuestionReorderPayloadSchema.safeParse(toReorderPayload(a)).success`. Fixtures are deep-frozen. |
| reorderDrag.svelte.test.ts | 14: non-handle press, threshold, drag/gap/drop up, drop down, touch from the handle, Escape, blur, outside the tolerance vs inside it, Escape consumed, listener add/remove counts after a release and after a blur, disabled, click suppression (pointer vs keyboard), ghost inert/aria-hidden/stripped, nested zone not counted |
| ReorderControls.svelte.test.ts | 11. `expectNoAxeViolations` runs for the first, middle and last positions. |
| `vitest run src/lib/admin/questions` | 7 files, 101 tests, exit 0 |

## Gates (exits)

| Gate | Exit |
|------|------|
| `yarn workspace @openvaa/frontend vitest run src/lib/admin/questions` | 0 (101 passed) |
| `yarn assert:admin-kit-markup` | 0 |
| `yarn lint:check` | 0 (after deviation 1; warnings only, all in files this plan did not touch) |
| `yarn workspace @openvaa/frontend check` | 0 (4112 files, 0 errors, 0 warnings) |
| `yarn workspace @openvaa/frontend test:unit` (whole suite, after `paraglide:compile`) | 0: 471 files passed, 1 skipped; 12707 tests passed, 33 skipped |
| `git diff --quiet origin/feat/admin-content-editing -- …/ranking/sortable.svelte.ts` | 0. The last commit to touch it is still `d020cc44b`. |
| reorderDrag import of the shared sortable | 0 matches |
| ReorderControls `aria-hidden="true"` / drag-handle test id / raw elements | 1 / 1 / 0 |
| reorderModel exported functions | 7 |
| Staged-path guard before each commit | empty |

## E2E

This plan changes no route, spec, fixture or helper that a route serves, so no E2E run was made. Deltas are 0 for every project, and no title pins changed.

## Deviations from Plan

1. **[Rule 3 - Blocking] RED test file adjusted in GREEN for lint.** `ReorderControls.svelte.test.ts` used an arrow `const`, which `func-style` refuses. It is now a function declaration. The assertions did not change, and the edit is part of commit 0e7d0666f.
2. **[Rule 2] Nested-zone safety in `gapAt`.** The ranking sortable counts every `[data-ranked-item]` inside its zone. In the admin list a question zone sits inside a category row, so `gapAt` counts only the items whose nearest `[data-reorder-zone]` is the zone itself. `zone()` adds that attribute, and a test covers it.
3. **[Rule 2] More attributes stripped from the ghost.** Besides `id`, the ghost loses `data-testid`, `data-zone` and `data-reorder-zone`. Without this, an E2E locator on the drag-handle test id, or the host's focus lookup by `data-move`/`data-index`/`data-zone`, could match the ghost.
4. **Interpretation:** `ReorderControls` reads `t` from `getAppContext()` as the plan says. `RankingInput` uses `getComponentContext()` instead.
5. **Docstring wording:** the `@component` block describes the handle's test id instead of quoting it, so the acceptance count of `admin-questions-drag-handle` is exactly 1.

## Known Stubs

None.

## Notes for 245-13

- Wire the controls like this: `{@attach sortable.zone()}` on the element that holds a zone's rows, `data-reorder-item` on each row (by position, not keyed), and `handle={sortable.handle(id)}` on `ReorderControls`. `onDrop(id, toIndex)` fires after `move`, which is the place to announce and move focus (R4).
- The zone tolerance is 24 px, as in the ranking sortable. A question released within 24 px below its own category's zone, for example over the top edge of the next category header, still drops at the end of its own category. It never crosses a zone, so the model stays zone-safe. If R4's rule that "over another category the cue is not shown" has to hold at that edge too, 245-13 can lay the zones out with that much spacing.

## Threat Flags

None. T-245-18: moves are zone-scoped, and the model returns null otherwise. T-245-19: `end()` cleanup is tested by listener counts, and the Escape, blur and outside-release paths are tested. T-245-20: the shared sortable is not edited (diff check exit 0).

## Self-Check: PASSED

All eight created files exist, and commits 8a18e8306, 36bbb3325, 04430fca9 and 0e7d0666f are on `origin/feat/admin-content-editing`.
