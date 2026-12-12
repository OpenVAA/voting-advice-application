---
phase: 208-admin-candidate-management
plan: 09
subsystem: admin-frontend
tags: [admin, frontend, svelte, e2e, axe, contestant-admin, list]
requires:
  - 208-02 (reserved base rows, admin-contestants project, personas fixture)
  - 208-04 (admin_contestant_page)
  - 208-06 (contestant-admin Edge Function)
  - 208-08 (listQuery, columns, writer listContestants, routes, adminApp.contestants)
provides:
  - /admin/contestants list page (URL-driven server load, tabs, GET search and filters, pager, empty / no-result / failed states)
  - lib/admin/contestants/components ContestantTable and NominationCell
  - Admin home button and AdminNav entry for the list
  - CONTESTANT_LIST_PAGE_SIZE / contestantListPageCount with an agreement test against the Edge Function
  - admin-contestants spec - 6 list/search/filter/refusal tests and 3 light+dark scans; page object, sign-in, token and function-call helpers
  - declareLightAndDarkScans(entry, on?) - scans can be declared through a spec's extended test type
affects: [208-10, 208-11]
tech-stack:
  added: []
  patterns:
    - "A spec with an extended test type and shared-state hooks passes that test to declareLightAndDarkScans so the scans run in the same worker"
    - "GET forms that work without JS, enhanced by onsubmit -> goto(serialized query, { reset: false })"
key-files:
  created:
    - apps/frontend/src/routes/admin/(protected)/contestants/+page.server.ts
    - apps/frontend/src/routes/admin/(protected)/contestants/+page.svelte
    - apps/frontend/src/lib/admin/contestants/components/ContestantTable.svelte
    - apps/frontend/src/lib/admin/contestants/components/ContestantTable.type.ts
    - apps/frontend/src/lib/admin/contestants/components/ContestantTable.svelte.test.ts
    - apps/frontend/src/lib/admin/contestants/components/NominationCell.svelte
    - apps/frontend/src/lib/admin/contestants/components/index.ts
  modified:
    - apps/frontend/src/routes/admin/(protected)/+page.svelte
    - apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte
    - apps/frontend/src/lib/admin/contestants/listQuery.ts (+ .test.ts)
    - apps/frontend/src/lib/analytics/pageviewRoutes.ts
    - apps/frontend/src/lib/routes/routeConsistency.test.ts
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/adminApp.contestants.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - tests/tests/specs/admin/admin-contestants.spec.ts
    - tests/tests/fixtures/admin/adminContestants.fixture.ts
    - tests/tests/utils/adminContestantsData.ts
    - tests/tests/utils/themedAxeScans.ts
    - scripts/assert-a11y-scan-wiring.mjs
decisions:
  - "The load reads url.searchParams on purpose: admin pages are not under (located), and a rerun on every query, filter, tab or page change is the intended server round trip"
  - "The load awaits parent() and makes no Edge call for a user the protected layout did not admit (the Edge gate refuses such a caller anyway); it returns { query, page, error } and never the session"
  - "Search and filters are GET forms (work without JS); with JS they goto the serialized query with { reset: false } and reset page to 1; the tab change keeps q and the filters and resets page. SvelteKit 3 has no keepFocus/noScroll: reset: false is its equivalent"
  - "The whole table sits in one role=region, tabindex=0 element named by columns.nominationsRegion, scrolling sideways, with the name column sticky; the tabindex warning is accepted with the svelte-warning comment"
  - "The admin menu entry and the home button use t('adminApp.contestants.title')"
  - "Email column: first non-null address plus '+{account_count-1}' only when an address is shown; identifier column: first masked identifier"
  - "A page past the last shows the no-result state and the pager's previous link"
  - "Page size 50 mirrored as CONTESTANT_LIST_PAGE_SIZE, pinned to the Edge Function's contract.ts PAGE_SIZE by a unit test"
  - "The list tests sit in their own non-serial describe so a failure leaves the next case to run (and each fails on its own in the red run)"
metrics:
  duration: "~100 min"
  completed: 2026-12-03
  tasks: 3
  files: 30
---

# Phase 208 Plan 09: Admin contestant list Summary

The Admin App now has a contestant list. An admin opens it from the Admin home or the admin menu and switches between Candidates and Parties tabs. The list is searched, filtered and paged on the server, 50 rows a page, and the address bar holds the tab, the search, the filters and the page. Each row shows the account state, confirmation, first address with `+n`, masked identifier, external id and one nomination cell per election, and links to the contestant's page. A candidate and another project's admin are refused, in the browser and at the `contestant-admin` function. The list passes the axe gate in both themes.

## What was built

**Task 1** (RED `ca301516c`, GREEN `1b0e4a3d7`)
- `ContestantTable` renders:
  - a `<caption>` and a `th scope="col"` per column;
  - the name as `th scope="row"` linking to `AdminAppContestant`;
  - state, confirmed, email, identifier and external id cells;
  - a `NominationCell` per election column.
- `NominationCell` shows one nomination as `No. 801 · party · constituency`. A confirmed nomination gets an aria-hidden `✓` and visually hidden text; an unconfirmed one gets visually hidden text only. Two or more nominations read as the plural count, and none leaves the cell empty.
- Names are localized with `translate(…, ctx.locale)`. Only `t` and `getRoute` are destructured from the context.
- New key `adminApp.contestants.nomination.confirmed` in all 7 catalogues; `TranslationKey` regenerated.
- 11 component tests.

**Task 2** (`56f78e77c`, then `01a1beb31` and `f72333266`)
- The route: `+page.server.ts` (no actions) and `+page.svelte`. The page has the Tabs with `tabPanelAttributes`, the search form, the filter fieldset (constituencies narrowed to the chosen election), the total (`aria-live`), the table, the pager, and the empty, no-result and load-failed states.
- The Admin home button and the AdminNav item.
- The `AdminAppContestants` row was removed from `KNOWN_UNBUILT_PROTECTED_ROUTES`, and the wording of the `AdminAppContestant` row was updated (the list now links to it).
- `ROUTE.AdminAppContestants` was added to `PAGEVIEW_ROUTES` with no params. Pageviews strip the query, so search terms never reach analytics.

**Task 3** (`f25901214`, `de4f2ffe9`, `a46dcfae5`, `be45b7a20`)
- Data module: `LIST_TEST_IDS`, `fieldCellTestId`, `LIST_TAB_INDEX`, `ELECTION_NAMES`, the party, alliance and constituency names, `NO_MATCH_SEARCH` and `fullNameOf`.
- Fixture: the `createAdminContestantsList` page object (`open`, `expectLoaded`, `tab`, `search`, `filter`, `applyFilters`, `rows`, `row`, `fieldCell`, `nameLink`, `cell`, `nominationHeaders`, `previousPage`, `nextPage`, `expectUrl`) and the `adminContestantsList` test fixture. Also `signInToAdminApp`, `accessTokenOf` and `listThroughFunction`.
- Spec: the describe "the contestant list" with 6 tests and 3 scans × light and dark. The spec joins the GATED_FILES of `assert-a11y-scan-wiring.mjs`.

## E2E (commands as run; DB check `tests/e2e-runs/208-db-check.sh`)

- **Covering-commit checks before the first run:**
  - Plan 04: `git log --oneline e74825d71..HEAD -- …508…sql …00014…sql` printed nothing.
  - Plan 08: `git log --oneline 9c5e4e06a..HEAD -- <08's files>` printed only `56f78e77c` and `1b0e4a3d7` (this plan's).
  - Plan 01: `git log --oneline 937809f27..HEAD -- apps/supabase packages/supabase-types scripts/assert-project-scoped-queries.mjs` lists only the commits of 208-03 to 208-08.
- **Red 1:** `flock -o "$HOME/.openvaa-e2e-v2.lock" bash tests/e2e-runs/208-09-red.sh`, run dir `208-09-red`, 02:08Z. Exit 1, 12 failed and 4 passed. **Not a valid red.**
  - The scans were declared through Playwright's plain `test` and ran in a second worker, so the describe's `beforeAll` ran in both workers at once.
  - The persona `dataset:` test then failed: the fix candidate already had an editor.
  - Fixed in `de4f2ffe9` (deviation 2).
- **Red 2:** the same script with run dir `208-09-red-2`, 02:14–02:21Z.
  - The script sets `F` = the two route files, the admin home, the four component files and AdminNav, with `FIRST=ca301516c` and `LAST=01a1beb31`. It traps a restore, reverse-applies `git diff FIRST^ LAST -- F`, runs the DB check, then runs `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/208-09-red-2 --no-db-reset --no-watch --project admin-contestants --grep 'dataset:|list:|search:|filters:|refusal:|admin-contestants-list'`.
  - Exit 1: **11 failed, 5 passed.** The failures are every list, search, filters and page-refusal test and all 6 scans (element not found / not visible). The passes are both `dataset:` tests, the function-refusal test, and the base setup and teardown. No void marker.
  - Afterwards `git status --porcelain -- apps packages tests` printed nothing.
- **Green 1:** `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'bash tests/e2e-runs/208-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/208-09-admin-contestants --no-db-reset --no-watch --project admin-contestants'`. Exit 1, 3 failed and 13 passed:
  - Light-theme color contrast of the daisyUI table header, 3.69:1. A real defect, fixed in `f72333266`.
  - The home entry is a `Button`, so its role is `button`, not `link`. Test fixed in `a46dcfae5`.
- **Green 2:** the same command, run dir `208-09-admin-contestants-2`, HEAD `a46dcfae5`, 02:26Z. Exit 0, **16 passed** (14 tests, setup and teardown), 0 failed / did not run, no void marker, restore ok.
- **Covering run** for the home and menu change: `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'bash tests/e2e-runs/208-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/208-09-perm-closed-project --no-db-reset --no-watch --project perm-closed-project'`, HEAD `a46dcfae5`, 02:28–03:15Z.
  - Exit 0, **890 passed**, 0 failed, 0 did not run, no void marker, restore ok.
  - `git grep -lE "AdminNav|AdminAppHome" -- tests/tests` names admin-access, admin-account-flows, contestant-entity-selection and perm-closed-project. All four are in this run's closure. An isolated `admin-access` run pulls the whole perm chain anyway (playwright.config), so one covering run replaces the four (deviation 4).
- **Green 3**, after the identifier rename `be45b7a20`: run dir `208-09-admin-contestants-3`, HEAD `be45b7a20`, 03:19Z. Exit 0, **16 passed**, no void marker. The rename touches only local variable names in the spec, so admin-contestants is the only project affected.

## Test-count deltas

- Baseline `merge-kit3-full` 872; 208-02 `admin-contestants` +2; 208-07 `perm-candidate-editing` +4; 878 at `208-07-perm-closed-project-2`.
- This plan: `admin-contestants` 2 → 14 (**+12**: 6 tests, 3 scans × light and dark). Every other project +0, computed from both `results.json` (136 projects each). 878 + 12 = **890**, matching the covering run.
- Plan 11's full run expects 890 plus plan 10's delta.
- Title pins:
  - `the contestant list › list: the candidates tab shows the reserved contestants with their states and nomination cells`
  - `… › list: the parties tab shows the reserved party with its alliance, and the URL holds the tab`
  - `… › search: name, election symbol and masked identifier find a contestant; party and constituency names do not`
  - `… › filters: state, confirmed and election narrow the list, and query, filters and page are in the URL`
  - `… › refusal: a candidate and another project's admin are refused the list page`
  - `… › refusal: the contestant-admin function answers 401 without a token and 403 to a candidate and to another project's admin`
  - `… › axe accessibility scan — admin-contestants-list-{candidates,parties,no-result}` and each with ` (dark)`

## Gates

- `cd apps/frontend && yarn vitest run`: 379 files passed, 1 skipped; 10585 passed, 33 skipped.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
- `TURBO_ENV_MODE=loose yarn lint:check`: exit 0 after `be45b7a20` (deviation 5).
- `yarn assert:a11y-scan-wiring`: 0 violations. `yarn assert:i18n-catalog-namespaces`: 0 violations. `yarn typecheck:tests`: exit 0.
- `cd tests && npx eslint` on the spec, the fixture and the data module: exit 0.
- Acceptance greps:
  - `scope="col"` in ContestantTable: 1.
  - `role="region"`: 1.
  - `AdminAppContestants` appears in the home page and AdminNav.
  - `export const actions` in the page server file: 0.
- Comment hygiene: `git diff 76a4248e8 -- apps tests scripts packages | grep -E '<plan pattern>'` printed nothing.

## Deviations from Plan

1. **[Rule 3] SvelteKit 3 `GotoOptions` has no `keepFocus` or `noScroll`.** The page uses `goto(…, { reset: false })`, which leaves both the focus and the scroll position alone. The plan's key_link pattern `keepFocus: true` therefore does not occur.
2. **[Rule 1] Scans declared through plain `test` ran in a separate worker.** That worker ran the describe's hooks concurrently with the other tests (red 1). `declareLightAndDarkScans` now takes an optional `on` test type (default unchanged), and the spec passes its own `test`. Commit `de4f2ffe9` (themedAxeScans.ts was outside the file list).
3. **[Rule 1] The daisyUI table header failed color contrast in light (3.69:1).** `<thead class="text-base-content">`. Commit `f72333266`.
4. **One covering `perm-closed-project` run instead of separate `admin-access` and derived-project runs.** Its closure contains admin-access, admin-account-flows, contestant-entity-selection and perm-closed-project, the four projects the grep derived.
5. **[Rule 3] Gates outside the plan's file list:**
   - `pageviewRoutes.ts` lists the new page route; its route-tree test requires it.
   - The no-candidate-app-names guard refused `candidateContext` in the spec, renamed to `contestantContext` in `be45b7a20` and re-run green.
   - `routeConsistency.test.ts`: the `AdminAppContestants` row was removed (hand-off) and the `AdminAppContestant` reason reworded.
6. **[Rule 2] Page-size agreement.** `CONTESTANT_LIST_PAGE_SIZE` and `contestantListPageCount` were added to `listQuery.ts`, with a test reading the Edge Function's `contract.ts`.
7. **[Rule 2] Extra test ids** on field cells (`admin-contestants-cell-<column>`) and nomination headers, so the page object reads columns without text or position heuristics. The spec joins the a11y wiring guard's GATED_FILES.
8. **Refusal test control.** The page-refusal test opens the list as the project admin first, so it fails in red rather than passing on a missing page.
9. **Separate describe.** The list cases are in their own non-serial describe with the same hooks as the serial one, so in the red run each fails on its own instead of being skipped.

## Hand-offs

- **Plan 10:**
  - Delete the `AdminAppContestant` row in `routeConsistency.test.ts` when the page lands; list rows already link to it.
  - Add `ROUTE.AdminAppContestant` to `PAGEVIEW_ROUTES`. Carry `entityType` at most, never `entityId`.
  - Reuse `signInToAdminApp`, `createAdminContestantsList(...).nameLink(...)` and `accessTokenOf`.
  - Pass `test` to `declareLightAndDarkScans` in this spec.
- **Plan 11:** expected full-run total 890 plus plan 10's delta.

## Known Stubs

None.

## Threat Flags

None beyond the register.
- **T-208-36:** layout admission, plus the page load skipping the call for a non-admitted user, plus the Edge gate. E2E proves both refusals.
- **T-208-37:** one page of at most 50 rows plus the query; masked identifiers only; placeholder addresses null.
- **T-208-38:** accepted. Pageviews strip the query, so the search term does not reach analytics.

## TDD Gate Compliance

Task 1: RED `ca301516c` (index missing), then GREEN `1b0e4a3d7`.

## Self-Check: PASSED

- Files exist: both route files, ContestantTable.svelte / .type.ts / .svelte.test.ts, NominationCell.svelte, index.ts.
- Commits are on the branch: `ca301516c`, `1b0e4a3d7`, `56f78e77c`, `01a1beb31`, `f25901214`, `de4f2ffe9`, `f72333266`, `a46dcfae5`, `be45b7a20`.
- Run dirs exist: `208-09-red-2` (exit 1 as designed), `208-09-admin-contestants-2`, `208-09-admin-contestants-3`, `208-09-perm-closed-project` (exit 0).
