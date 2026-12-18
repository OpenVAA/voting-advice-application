---
phase: 246-question-editor
plan: 02
subsystem: app-shared ordering utility, @openvaa/data question order
tags: [ordering, fractional-keys, tdd, data-model]
requires: [246-01]
provides:
  - "keyBetween, evenKeys, diffToMoves, ORDER_KEY_EPSILON, KeyedRow, KeyMove from @openvaa/app-shared"
  - "DataRoot.questions sorted by category position, then question position"
affects: [246-03, 246-04, 246-07, 246-09]
tech-stack:
  added: []
  patterns: ["minimal-move reorder: longest strictly increasing run of stored keys as anchors, even spacing between them, whole-list even re-key on gap exhaustion"]
key-files:
  created:
    - packages/app-shared/src/utils/orderKeys.ts
    - packages/app-shared/src/utils/orderKeys.test.ts
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-02-e2e.md
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-applied-versions.txt
  modified:
    - packages/app-shared/src/index.ts
    - packages/data/src/root/dataRoot.ts
    - packages/data/src/root/dataRoot.test.ts
    - .claude/skills/data/object-model.md
decisions:
  - "ORDER_KEY_EPSILON = 1e-9 as an absolute gap floor: 30 inserts into one gap fit, the 31st re-keys the list"
  - "diffToMoves validates the permutation itself (RangeError) and returns moves in desired order"
  - "DataRoot.questions uses order(category) || order(question), the frontend sortQuestions rule, inside @openvaa/data"
metrics:
  duration: ~45 min
  completed: 2026-12-14
  tasks: 2
  files: 8
---

# Phase 246 Plan 02: Fractional order keys and category-first question list Summary

`@openvaa/app-shared` now exports a pure order-key utility. `diffToMoves` returns only the rows that must move: the longest strictly increasing run of stored keys stays put, moved rows are spaced evenly between their anchors, and the list is re-keyed `0 … n − 1` when a gap falls below `1e-9`. `DataRoot.questions` now sorts by category position first, so per-category keys cannot interleave the flat list.

## Task 1: orderKeys (RED `922bc31c6`, GREEN `d2214c267`)

- **RED:** 23 tests, all 23 failing against a stub that throws. The RangeError cases failed too, because the stub throws a plain `Error`.
- **GREEN:** 23 of 23 pass, and `bySortOrderThenId.test.ts` passes unchanged (28 in total). The whole app-shared suite passes, and `yarn build --filter=@openvaa/app-shared` and `typecheck` both exit 0.
- **Barrel:** `export * from './utils/orderKeys';` sits after `mergeSettings`.
- **Acceptance greps:** the three `export function` lines count 3, the `ORDER_KEY_EPSILON = 1e-9` line counts 1, and Supabase/frontend imports count 0.
- **Algorithm:**
  - Anchors come from O(n log n) patience sorting with predecessor links. Null and non-finite keys are skipped, and the run is strict, so of two rows that share a key at most one is kept.
  - Before the first anchor the keys are `first − k … first − 1`. After the last anchor they are `last + 1 … last + k`. Between two anchors they are `a + (b − a)·i/(k+1)`.
  - If no row can anchor, or any step is below epsilon, or any new key fails `prev < key < next`, the result is `evenKeys(stored, desired)`.
- **Capacity:** with the absolute epsilon, exactly 30 successive halvings fit into one gap, because the 30th insert's gap is 2^-29 ≈ 1.9e-9. The 31st insert is undefined, and `diffToMoves` then re-keys the list. This meets the "at least 30" truth. It is below D-04's raw double capacity (≈52 / ≈45) by design of the chosen epsilon.

## Task 2: DataRoot.questions (RED `59704d494`, GREEN `fdee7c826`)

- **RED:** the 2 new cases in `dataRoot.test.ts` fail against the flat sort. They are category A3, A4 before B−5, and id tie-breaks at equal orders. The first RED attempt hit a TDZ ReferenceError from a shadowed helper name. It was fixed before the commit, so the committed RED fails on the assertions.
- **GREEN:** the getter is `getCollectionAsArray('questions').sort((a, b) => order(a.category, b.category) || order(a, b))`, with TSDoc. The whole `packages/data` suite passes (343 tests). **No existing expectation needed changing.**
- **Skill note:** `.claude/skills/data/object-model.md` did not state the order of `root.questions`. One sentence was added under the collection-getter table: collections sort by `order` then id, and `questions` sorts category-first, the same rule as `sortQuestions`.
- **Reader audit** (full table in `evidence/246-02-e2e.md`):
  - The flat-list readers are `DataRoot.questions`, `findQuestions()` without type or filters, `Entity.answeredQuestions`, which is rendered only by `EntityDetails` after `sortQuestions`, and `QuestionCategory.questions`, which re-sorts within its category.
  - No `apps/frontend/src` file reads `dataRoot.questions`.
  - No page renders the flat list unsorted, so no extra E2E project was needed.

## Gates

| Gate | Exit |
|------|------|
| `yarn build` | 0 |
| `yarn test:unit` (whole repo; frontend 482 files passed, 1 skipped) | 0 |
| `yarn workspace @openvaa/frontend check` (4277 files, 0 errors, 0 warnings) | 0 |

## Targeted E2E (HEAD `fdee7c826`, baseline 245-full)

| Project | Total/passed | Delta | ADDED/REMOVED |
|---------|--------------|-------|---------------|
| voter-journey | 3/3 | 0 | none |
| contestant-journey | 3/3 | 0 | none |
| cold-entry-dataroot | 3/3 | 0 | none |
| cold-entry-dataroot-contestant | 1/1 | 0 | none |
| voter-journey-mobile | 1/1 | 0 | none |
| voter-results-redraw | 5/5 | 0 | none |

Every wrapper exited 0, none was void, every applied-versions verdict is OK, and `project-pins.mjs` exited 0 for each. Evidence commit: `28c8d7801`.

## Commits

- `922bc31c6` test(246-02): failing order-key tests [package]
- `d2214c267` feat(246-02): fractional order-key utility [package]
- `59704d494` test(246-02): failing category-first question order [package]
- `fdee7c826` feat(246-02): DataRoot.questions in category order [package]
- `28c8d7801` docs(246-02): targeted E2E evidence

## Deviations from Plan

1. **[Rule 1 - Bug] The RED test commit carried a lint error.** `922bc31c6` contains an arrow-function `const` (`func-style`). It was fixed in the GREEN commit `d2214c267` by replacing it with a `Map` lookup. The final tree lints clean.
2. **Skill note added although no sentence stated the order.** The plan updates the skill only "if" it states the order of `root.questions`. It did not, but the file was in `files_modified`, so one accurate sentence was added. It deliberately does not claim that `get_questions` orders category-first, because that comes with migration 00037 in a later plan.

The catalogue key-comparison check flagged by 246-01 was not reused in this plan.

## TDD Gate Compliance

`test(246-02)` precedes `feat(246-02)` for both features (922bc31c6 → d2214c267; 59704d494 → fdee7c826). No refactor commit was needed.

## Known Stubs

None.

## Self-Check: PASSED

- All files in key-files exist on disk.
- All five commits are present in `git log`.
