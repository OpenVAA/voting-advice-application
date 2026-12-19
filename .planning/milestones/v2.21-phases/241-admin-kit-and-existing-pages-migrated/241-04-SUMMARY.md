---
phase: 241-admin-kit-and-existing-pages-migrated
plan: 04
subsystem: frontend/admin-kit
tags: [admin, kit, table, pagination, sorting, a11y, svelte5]
requires:
  - adminApp.kit messages (241-01)
  - e2e-hold.sh, project-pins.mjs (241-01)
provides:
  - Pagination (table/) — K10, exported from the table barrel
  - AdminTable sort (K9), pagination and empty snippet; kit checkbox style (U-11)
affects: [241-05, 245]
tech-stack:
  added: []
  patterns: [controlled sort via caller-built href or onSort, pagination rendered as a sibling below the scroll region, empty snippet replaces the region]
key-files:
  created:
    - apps/frontend/src/lib/admin/components/table/Pagination.svelte
    - apps/frontend/src/lib/admin/components/table/Pagination.type.ts
    - apps/frontend/src/lib/admin/components/table/Pagination.svelte.test.ts
    - .planning/workstreams/admin-content/phases/241-admin-kit-and-existing-pages-migrated/evidence/241-04-e2e.md
    - .planning/workstreams/admin-content/phases/241-admin-kit-and-existing-pages-migrated/evidence/241-applied-versions.txt
  modified:
    - apps/frontend/src/lib/admin/components/table/AdminTable.svelte
    - apps/frontend/src/lib/admin/components/table/AdminTable.type.ts
    - apps/frontend/src/lib/admin/components/table/AdminTable.svelte.test.ts
    - apps/frontend/src/lib/admin/components/table/index.ts
decisions:
  - "AdminTable's sort and pagination are fully controlled: the table builds links only through the caller's href callbacks and never reorders rows"
  - "Pagination is rendered as a sibling after the scroll region (or the empty snippet), not inside it, so the region's restProps and test id are unchanged"
  - "The caption's sort sentence is preceded by an explicit space text node outside the sr-only span, so the caption reads as two sentences"
  - "AdminSortDirection is exported as a named alias for 'ascending' | 'descending'"
metrics:
  duration: ~80 min (most of it waiting on the shared stack lock)
  completed: 2026-12-13
  tasks: 2
  files: 9
---

# Phase 241 Plan 04: AdminTable sorting, pagination and empty state Summary

`AdminTable` now takes three new props. `sort` (K9) gives each sortable column's header one link or button, marks only the active header with `aria-sort`, shows a direction icon and adds a visually hidden sentence to the caption that names the sort. `pagination` (K10) renders the new `Pagination` below the table. `empty` replaces the table when there are no rows. Its selection checkboxes now use `checkbox checkbox-primary`. Both admin lists and the invitation landing still pass every E2E test, with a delta of 0 against `242-full`.

## Tasks

| # | Task | Commits |
|---|------|---------|
| 1 | Pagination, and AdminTable sorting, pagination, empty snippet and checkbox style (TDD) | 40754d942 (RED test), 27aba266f (feat) |
| 2 | Targeted E2E runs of the projects that render AdminTable | ed898bd0c (docs, evidence) |

For the RED commit, both test files were seen failing first. The Pagination suite could not resolve its module, and 6 AdminTable cases failed. The implementation was then committed separately.

## Final contracts

- `AdminColumn` gains `sortable?: boolean`.
- `AdminTableSort = { column; direction: AdminSortDirection; href?(column, direction); onSort?(column, direction) }`. A header is a link when `href` is given and a `<button type="button">` otherwise. A new column sorts ascending, and the active column switches to the other direction. The icon is `moveUp`/`moveDown` in `text-primary` on the active column and `sort` in `text-secondary` on the others, always `aria-hidden`.
- `AdminTableProps` gains `sort?`, `pagination?: PaginationProps` and `empty?: Snippet`.
- `PaginationProps = SvelteHTMLElements['nav'] & { page; pageCount; href?; onPage?; navTestId?; previousTestId?; nextTestId? }`. It renders nothing when `pageCount <= 1 && page <= 1`. Previous appears only when `page > 1` and Next only when `page < pageCount`. The controls are links when `href` is given, otherwise buttons that call `onPage`.
- `index.ts` exports `AdminTable`, `Pagination` and all their types.

## Verification

- Unit: `yarn workspace @openvaa/frontend test:unit src/lib/admin src/routes/admin` ran 39 files and 474 tests, all passing. That includes ContestantTable and the pending-tasks page test. All 10 existing AdminTable tests are kept. There are 8 new AdminTable tests and 6 new Pagination tests, and every new rendering case ends with `expectNoAxeViolations`.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. `yarn lint:check`: exit 0.

## E2E (targeted, after the last code commit 27aba266f)

| Project | Run directory | Wrapper exit | Project tests | Baseline (`242-full`) | Delta | Title pins |
|---|---|---|---|---|---|---|
| admin-contestants | `tests/e2e-runs/241-04-admin-contestants` | 0 | 47 passed | 47 | +0 | no ADDED, no REMOVED |
| admin-nomination-review | `tests/e2e-runs/241-04-admin-nomination-review` | 0 | 47 passed | 47 | +0 | no ADDED, no REMOVED |
| invitation-landing | `tests/e2e-runs/241-04-invitation-landing` | 0 | 8 passed | 8 | +0 | no ADDED, no REMOVED |

Each run has `failed` 0, `flaky` 0 and `didNotRun` 0. `e2e-spec-verdict.mjs` gives `VERDICT OK` for each, and each has a `verdict=OK` line in `evidence/241-applied-versions.txt` (migrations 00001–00028). There was no void run. Details are in `evidence/241-04-e2e.md`. The summed project delta for this plan is 0.

## Deviations from Plan

None in behaviour. The plan's interface wrote the direction type inline; `AdminSortDirection` names the same union, and `AdminTableSort` is otherwise the same as the plan's.

## Threat model

- T-241-10: the table interpolates no URL itself. Every `href` comes from the caller's `sort.href` or `pagination.href`.
- T-241-11: the onSort test checks that the rows' DOM order still equals the `rows` prop after `onSort` is called.
- T-241-12: all three runs went through `e2e-hold.sh`, and each has its applied-version line.

## Known Stubs

None.

## Self-Check: PASSED

- Files: Pagination.svelte, Pagination.type.ts, Pagination.svelte.test.ts and evidence/241-04-e2e.md exist.
- Commits: 40754d942, 27aba266f and ed898bd0c are present in `git log`.
