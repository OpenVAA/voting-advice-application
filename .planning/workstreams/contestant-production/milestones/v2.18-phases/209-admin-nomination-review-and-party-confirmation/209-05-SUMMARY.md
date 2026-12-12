---
phase: 209-admin-nomination-review-and-party-confirmation
plan: 05
subsystem: frontend
tags: [svelte5, admin, table, selection, a11y, refactor]
requires:
  - phase: 208
    provides: ContestantTable, NominationCell, contestantColumns
provides:
  - AdminTable (generic over TRow), AdminColumn<TRow>, AdminTableSelection<TRow>, AdminTableProps<TRow> from `#lib/admin/components/table/index.ts`
  - ContestantTable as a wrapper over AdminTable with an unchanged DOM
affects: [209-08, 209-09, 209-10, 209-16]
tech-stack:
  added: []
  patterns:
    - "generic Svelte 5 component (`generics=\"TRow\"`) whose columns carry `Snippet<[TRow, string]>` cell snippets; the table renders the cell element"
    - "caller-held selection: `selected` set in, `onChange(next)` out; header indeterminate set from an `$effect` on a bound element"
key-files:
  created:
    - apps/frontend/src/lib/admin/components/table/AdminTable.svelte
    - apps/frontend/src/lib/admin/components/table/AdminTable.type.ts
    - apps/frontend/src/lib/admin/components/table/AdminTable.svelte.test.ts
    - apps/frontend/src/lib/admin/components/table/index.ts
  modified:
    - apps/frontend/src/lib/admin/contestants/components/ContestantTable.svelte
    - apps/frontend/src/lib/admin/contestants/components/ContestantTable.type.ts
    - apps/frontend/src/lib/admin/contestants/components/NominationCell.svelte
key-decisions:
  - "AdminTable renders every cell element (`<th scope=\"row\">` for a rowHeader column, `<td>` otherwise) with the column's cellTestId and cellClass; a column's snippet renders only the content"
  - "A column's cell snippet is called with the row and the column id, so one snippet serves every nomination column (markup snippets cannot be curried)"
  - "NominationCell renders the cell's content only; its `whitespace-nowrap` class and `admin-contestants-nomination-cell` test id moved to the column definition"
  - "Selection is held by the caller: AdminTable takes `selected` (ReadonlySet, so a SvelteSet fits) and calls `onChange` with a new Set; the header toggles only the current page's ids"
requirements-completed: []
duration: 18min
completed: 2026-12-04
---

# Phase 209 Plan 05: Generic AdminTable Summary

**One generic `AdminTable<TRow>` with typed snippet columns, a focusable labelled scroll region, sticky and row-header columns and an optional caller-held row selection (labelled checkboxes, page select-all with indeterminate). The contestant list now renders through it with byte-identical normalised DOM.**

## Performance

- **Duration:** about 18 min (2026-12-04T19:52Z to 20:10Z)
- **Tasks:** 2 of 2
- **Files:** 4 created, 3 modified

## Accomplishments

- `AdminTable.svelte` (`generics="TRow"`): the region, its `svelte-warning: accepted` comment, the table, caption and `scope="col"` headers are the Phase 208 markup, now with `regionLabel`, `regionTestId`, `tableTestId` and `rowTestId` as props. Rows are keyed by `rowId(row)`, columns by `column.id`. Sticky columns get `sticky left-0 z-10 bg-base-100` on the header and the cells.
- Selection: with `selection`, a first column of native checkboxes, each `aria-label={selection.label(row)}` and checked for ids in `selected`. The header checkbox is `aria-label={selectAllLabel}`, checked when every row on the page is selected, `indeterminate` (from an `$effect` on the bound element) when some are, and disabled on an empty page. A row toggle or the header calls `onChange` with a new `Set`. The header adds or removes only this page's ids, so ids from other pages stay.
- `ContestantTable.svelte` builds `AdminColumn<ContestantListRow>[]` in a `$derived` from its `columns` prop (headers read `ctx.locale` there), with one snippet per kind (name link, state, confirmed, email, identifier, external id, nomination) and the same region label, test ids and caption. `ContestantTableProps` and the caller are unchanged.
- No `@html` in `AdminTable.svelte` (T-209-25: `grep -c "@html"` = 0). No message keys were added.

## Task Commits

1. **Task 1 RED:** `8cf11d3cd` `test(209-05): add failing tests for the generic AdminTable with selection`. The test failed to import the missing `AdminTable.svelte` (Test Files 1 failed, no tests).
2. **Task 1 GREEN:** `2bad088b8` `feat(209-05): generic AdminTable with optional row selection`. 10/10 pass.
3. **Task 2:** `4b4ed762b` `refactor(209-05): the contestant list renders through AdminTable`. This commit also changes the cell snippet signature and fixes the test's generic mount (see the deviations).

## Checks

- `yarn vitest run src/lib/admin/components/table`: 10/10 tests (captioned headers in order with sticky, row header and snippets with the cell test id and class, labelled focusable region, no checkbox without selection, labelled row checkboxes checked from `selected`, row toggle, select-all keeping other pages' ids, clearing a fully selected page, indeterminate through partial, full and empty states, select-all from a partial page).
- Whole frontend unit suite: **387 files passed, 1 skipped; 10817 tests passed, 33 skipped.**
- `ContestantTable.svelte.test.ts` unchanged: `git diff a4569c417 -- …/ContestantTable.svelte.test.ts tests/ | wc -l` = **0**. All its 11 tests pass.
- **DOM identity (extra check):** a temporary test, deleted before the commit, mounted the HEAD~0 `ContestantTable`/`NominationCell` and the new ones with the same rows. It covered candidate rows with a confirmed nomination, two nominations in one election, two accounts and an external id, plus an organization row. It compared `innerHTML` with Svelte's comment anchors and inter-tag whitespace removed: **equal**, including attribute order on the nomination `<td class="whitespace-nowrap" data-testid="admin-contestants-nomination-cell">` and the sticky row `<th>`.
- `yarn workspace @openvaa/frontend check`: 2578 files, **0 errors, 0 warnings**.
- `TURBO_ENV_MODE=loose yarn lint:check`: 25/25 tasks successful. The one frontend warning is pre-existing and outside this plan (`IdentityProviderGate.svelte.test.ts:605`, unused `state`).
- `yarn assert:comment-hygiene`: 0 violations.
- Acceptance greps: `generics="TRow"` 1, `svelte-warning: accepted` 1, `indeterminate` 3 in `AdminTable.svelte`. `<AdminTable` 1 and `<table` 0 in `ContestantTable.svelte`.

## Targeted E2E

Command (clean `apps packages tests` tree, HEAD `4b4ed762b`):
`flock "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up; bash tests/e2e-runs/209-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/209-05-admin-contestants --no-db-reset --no-watch --project admin-contestants'`

Result: **wrapper exit 0, non-void (no `VOID-host-suspend.txt`), 48 passed in 5.7 min.** 0 failed, 0 flaky, 0 skipped, 0 did not run. Preflight 1 success and 0 failures. Restore ok.

| Project | 208.1-full | 209-05-admin-contestants | Delta |
|---|---|---|---|
| admin-contestants | 46 | 46 | 0 |
| data-setup-base (closure) | 1 | 1 | 0 |
| data-teardown-base (closure) | 1 | 1 | 0 |

The sorted `project | file | title` lists of all three projects are identical to `208.1-full`'s (`diff` empty), so no title changed. `admin-account-flows` is not in this closure, and the deferred `admin-account-flows.spec.ts:161` item was not exercised here.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `NominationCell` rendered its own `<td>`**
- **Found during:** Task 2
- **Issue:** `AdminTable` renders the cell element around a column's snippet. `NominationCell`'s root `<td>` would have nested a `<td>` inside a `<td>` and changed the DOM.
- **Fix:** `NominationCell.svelte` (not in `files_modified`) now renders only the cell's content. Its `whitespace-nowrap` class and test id come from the column's new optional `cellClass` and `cellTestId`. `NominationCellProps` lost its `SvelteHTMLElements['td']` part, and the `@component` doc says the table renders the cell. It is still exported from the contestants barrel and has no other caller. The DOM is identical, as the DOM check above shows.
- **Commit:** `4b4ed762b`

**2. [Rule 3 - Blocking] A column's cell snippet also receives the column id**
- **Found during:** Task 2
- **Issue:** the plan's `cell: Snippet<[TRow]>` gives a nomination column's snippet no way to know its election, and a markup snippet cannot be curried.
- **Fix:** `cell: Snippet<[TRow, string]>`, called with `(row, column.id)`. A one-parameter snippet still type-checks against it, so plan 08's columns can ignore the id. `ContestantTable` looks up the nomination column's `parentLabel` by election id in a `$derived` map.
- **Commit:** `4b4ed762b`

**3. [Additive] `cellClass` on `AdminColumn` and `AdminTableSelection<TRow>` as a named type**
- `cellClass?: string` is needed by deviation 1. The selection's type is named so plan 09 can import it. `selected` is `ReadonlySet<string>`, which is wider than the plan's `Set<string>`, so a `SvelteSet` or a plain `Set` both fit.

**4. Test typing:** the generic component is mounted as `mount(AdminTable<Row>, …)`, an instantiation expression. Without it, `check` inferred `TRow = unknown` and reported 3 errors. Fixed in `4b4ed762b`.

## Issues Encountered

None. The RED run failed as expected, GREEN passed, and the targeted run was green on its first attempt.

## Known Stubs

None.

## Threat Flags

None. T-209-25: the cells are snippets that render text, and `AdminTable.svelte` has no `@html`. T-209-26 is accepted as planned.

## TDD Gate Compliance

RED `8cf11d3cd` (`test(209-05)`) precedes GREEN `2bad088b8` (`feat(209-05)`). Task 2 is a `refactor` commit. It is proven by the unchanged `ContestantTable.svelte.test.ts` and the 0-delta E2E run.

## Notes for Later Plans

- **Plan 08:** import `AdminTable` and `type AdminColumn` from `#lib/admin/components/table/index.ts`. Mount the generic in tests as `mount(AdminTable<Row>, …)`. Cell snippets render content only. Put a cell's test id and classes on the column (`cellTestId`, `cellClass`), and give a row-header column `rowHeader: true`. Keys come from `column.id`, so ids must be unique per table.
- **Plan 09:** `selection = { selected, label, selectAllLabel, onChange }`. `selected` may be a `SvelteSet`, but `onChange` receives a new plain `Set`, so either replace the state (`selected = next`) or `clear()` and refill the `SvelteSet`. The header checkbox is disabled on an empty page. With selection on, the checkbox column is first and is not sticky, while a `sticky` column after it still pins at `left-0`.
- **Plan 16 (components skill):** list `AdminTable` with these props. There is no admin components README to add a row to.
- Keyboard: the checkboxes are native, so Space toggles them. jsdom cannot press Space for real, so the browser proof of keyboard selection belongs to plan 14's queue spec.

## Self-Check: PASSED

- Created files exist: `AdminTable.svelte`, `AdminTable.type.ts`, `AdminTable.svelte.test.ts`, `index.ts` under `apps/frontend/src/lib/admin/components/table/`. The run directory `tests/e2e-runs/209-05-admin-contestants/results.json` also exists.
- Commits `8cf11d3cd`, `2bad088b8` and `4b4ed762b` are in `git log`.
- No tracked file was deleted between `8cf11d3cd~1` and `HEAD` (`git diff --diff-filter=D` empty).
