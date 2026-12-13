---
phase: 209-admin-nomination-review-and-party-confirmation
plan: 08
subsystem: frontend
tags: [admin, svelte5, sveltekit, i18n, nominations, queue]
requires:
  - phase: 209-05
    provides: AdminTable, AdminColumn<TRow>
  - phase: 209-07
    provides: adminWriter.listPendingTasks, PendingTasksPage, QUEUE_KINDS, NOMINATION_ACTION_OUTCOMES, PENDING_TASKS_PAGE_SIZE
provides:
  - "/admin/pending-tasks (ROUTE.AdminAppPendingTasks): the queue's read side, filtered, searched and paged from the URL on the server"
  - "#lib/admin/pendingTasks/queueQuery.ts: PendingTasksListQuery, parsePendingTasksQuery, serializePendingTasksQuery, writerQueryOf, pendingTasksPageCount, PENDING_TASKS_PAGE_SIZE"
  - "#lib/admin/pendingTasks/columns.ts: QueueColumnId, QueueColumn, QUEUE_COLUMNS, queueColumns"
  - "#lib/admin/pendingTasks/labels.ts: QUEUE_KIND_KEYS, OUTCOME_KEYS, ACCEPT_EFFECT_KEYS, outcomeKey, queueKindKey"
  - "adminApp.pendingTasks catalogue in seven locales, including the outcome keys plans 09/10 show"
  - "Pending tasks nav item and Admin home button after Contestants"
affects: [209-09, 209-10, 209-14, 209-16]
tech-stack:
  added: []
  patterns:
    - "One table over a discriminated row union: per-column snippets branch on row.kind"
key-files:
  created:
    - apps/frontend/src/lib/admin/pendingTasks/queueQuery.ts
    - apps/frontend/src/lib/admin/pendingTasks/queueQuery.test.ts
    - apps/frontend/src/lib/admin/pendingTasks/columns.ts
    - apps/frontend/src/lib/admin/pendingTasks/columns.test.ts
    - apps/frontend/src/lib/admin/pendingTasks/labels.ts
    - apps/frontend/src/lib/admin/pendingTasks/labels.test.ts
    - apps/frontend/src/routes/admin/(protected)/pending-tasks/+page.server.ts
    - apps/frontend/src/routes/admin/(protected)/pending-tasks/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/pending-tasks/page.server.test.ts
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/adminApp.pendingTasks.json
  modified:
    - apps/frontend/src/lib/routes/route.ts
    - apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte
    - apps/frontend/src/routes/admin/(protected)/+page.svelte
    - apps/frontend/src/lib/analytics/pageviewRoutes.ts
    - apps/frontend/src/lib/api/adminWriter.ts
    - apps/frontend/project.inlang/settings.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
key-decisions:
  - "Label 'Pending tasks' (en; the operator's wording), route /admin/pending-tasks, key AdminAppPendingTasks, nav icon list"
  - "No count or badge in the navigation: the protected layout does not rerun between admin pages, so it would go stale"
  - "URL keys kind, election, q, page; defaults dropped; the page size is never in the URL"
  - "Sort: oldest first, as the database answers"
  - "An admin without project.edit_entities sees the load-failure alert (the RPC answers NULL); no ADMIN_GRANTS role lacks it today"
requirements-completed: []
duration: 75min
completed: 2026-12-04
---

# Phase 209 Plan 08: The Pending tasks page (read side) Summary

**The Admin App has a Pending tasks page beside Contestants, in the navigation and on the home page. It lists the five task kinds in one `AdminTable`, with a kind filter, an election filter and a search held in the URL and read on the server, 50 rows a page, oldest first. A requested-party group reads "Uusi Puolue · Eduskuntavaalit 2027 · 7 candidates", lists its candidates with their constituencies and states what Accept would do. A user who may read but not resolve sees a read-only note, from the database's `may_resolve`.**

## Performance

- **Duration:** about 75 min (2026-12-04T22:44Z to 23:59Z), of which 53 min was the covering E2E run
- **Tasks:** 2 of 2
- **Files:** 16 created (9 source and test files, 7 catalogues), 7 modified

## Accomplishments

- `queueQuery.ts`: `parsePendingTasksQuery` keeps a known `kind`, an `election` uuid (lower-cased), `q` trimmed and cut to 200 characters, and `page` as a decimal integer from 1 to 10000. Anything else falls back to its default, and unknown parameters are ignored. `serializePendingTasksQuery` leaves out defaults and returns `?` when every key is at its default. `writerQueryOf` maps a query to the writer's `{ kind?, electionId?, search?, page }` and nothing else. `PENDING_TASKS_PAGE_SIZE` (50) is the writer's constant, and a test reads the `LEAST(GREATEST(COALESCE(p_limit, 50), 1), 50)` clamp from `509-admin-nomination-review-rpcs.sql`.
- `columns.ts`: with every kind shown, the columns are kind, subject, election, details and requested. With one kind, the kind column still comes first and the subject and details headers name that kind's content. A name change has no election column.
- `labels.ts`: `QUEUE_KIND_KEYS`, `OUTCOME_KEYS` (the eight `NOMINATION_ACTION_OUTCOMES`) and `ACCEPT_EFFECT_KEYS` (link, create, ambiguous). `outcomeKey` falls back to `failed` and `queueKindKey` to `undefined`, both own-key safe. Parity tests compare the maps with the app-shared unions and check that all seven catalogues have every key and the same key set as English.
- `adminApp.pendingTasks.json` in en, fi, sv, da, et, fr and lb, registered in `project.inlang/settings.json`. It holds the title, description, filters, search, kind names, column headers, the group summary (ICU plural for candidates, or parties for an alliance group), the accept-effect sentences, the parent-required notes, the placeholder's child count (plural), the unconfirmed nomination's symbol and its "contestant not confirmed" note, the empty and no-result states, the total (plural), the pager, the load failure, the read-only note and the outcome keys.
- `ROUTE.AdminAppPendingTasks = ${ADMIN_PROT}/pending-tasks` with a doc comment. A `NavItem` (icon `list`) and a home `Button` follow Contestants. The route is listed in `PAGEVIEW_ROUTES` with no parameters.
- `+page.server.ts`: the parsed query and `parent()` → `admitted` (if not admitted, no call is made). Then `listPendingTasks(writerQueryOf(query))`, answering `{ query, page, mayResolve: page.may_resolve, error }`. A failure answers `{ page: null, mayResolve: false, error: true }`.
- `+page.svelte`: one GET form (`role="search"`) with the kind `select`, the election `select` (from `page.elections`, names in `ctx.locale`) and the search, submitted through `goto(…, { reset: false })`, plus a clear link. It shows a `role="alert"` load failure, a polite total, and the `AdminTable` with `rowId = row.id`, columns from `queueColumns(query.kind)` and cell snippets that branch on `row.kind`:
  - **group:** the summary sentence; its members linked to their Admin App page, each with its constituency; the accept effect; the parent-required note.
  - **placeholder:** the party linked, its constituency, the child count, and the parent-required note.
  - **unconfirmed:** the contestant linked, the constituency, the symbol, and whether the contestant is unconfirmed.
  - **name change:** current names, then the requested names.
  - **every row:** the waiting time as a `<time>`.

  The page also has the empty and no-result states, the pager `nav`, and the read-only note when `mayResolve` is false. Test ids: `admin-pending-tasks-scroll-region`, `-table`, `-row`, plus `-cell-*`, `-filter-kind`, `-filter-election`, `-search-input`, `-apply`, `-clear`, `-total`, `-empty`, `-no-result`, `-load-failed`, `-read-only`, `-pager`, `-previous`, `-next` and `-accept-effect`. No `@html`, and no raw `<table>`.

## Task Commits

1. **Task 1 RED:** `9648a9b8b` test(209-08): add failing tests for the pending-tasks query, columns and labels. All 3 files failed to import their modules.
2. **Task 1 GREEN:** `46662a341` feat(209-08): the pending-tasks queue's URL query, columns, labels and catalogues in seven locales. 55 tests pass.
3. **Task 2:** `793f06947` feat(209-08): the Admin App's Pending tasks page with its load, navigation entry and home button. **This is the last code commit.**

## Checks

- `yarn vitest run src/lib/admin/pendingTasks src/lib/routes`: green. The load test (`page.server.test.ts`) passes 5 of 5: not admitted means no call; the parsed query reaches the writer; `mayResolve` comes from the answer; hostile or unknown parameters reach the writer as `{ page: 1 }`; a failure answers `error`.
- Whole frontend unit suite: **392 files passed, 1 skipped; 11070 tests passed, 33 skipped.**
- `yarn workspace @openvaa/frontend check`: **0 errors, 0 warnings**.
- `yarn assert:i18n-catalog-namespaces` 0 violations (1004 keys; adminApp 349). `yarn assert:comment-hygiene` 0. `yarn assert:no-session-in-loads` 0. `yarn assert:adapter-casts` 0. ESLint and Prettier are clean on every touched file.
- Acceptance greps: 7 catalogues; `adminApp.pendingTasks.json` in the inlang settings 1; `AdminAppPendingTasks` in `route.ts` 1 and in `AdminNav.svelte` 1; `<AdminTable` 1, `<table` 0 and `@html` 0 in the page; `listPendingTasks` 1 in the load. `KNOWN_UNBUILT_PROTECTED_ROUTES` is not edited.
- **Render smoke check (extra, not committed):** a temporary jsdom test mounted the page with one row of each of the four row shapes and `mayResolve: false`. It rendered 4 rows, the group summary with count, name and election, "Anna A, Helsinki", the create effect, the parent-required note, the placeholder child count, the symbol and the unconfirmed note, "Old (O)" → "New", and the read-only note. It was written and deleted while the run was in progress, after the wrapper had recorded a clean tree (`worktree-status.txt` lists only `.planning/config.json`). Nothing imports it, so the served application never loaded it.

## Plan 07's served code since its last code commit

`git diff --stat 88c699c01 HEAD -- <209-07's files_modified>`:

```
 .../src/lib/types/generated/translationKey.ts      | 57 ++++++++++++++++++++++
 1 file changed, 57 insertions(+)
```

These are only this plan's `adminApp.pendingTasks.*` keys, added by the generator. Every other file of plan 07 is as plan 07's own tests left it.

## Targeted E2E (also plan 07's browser proof)

Command, on a clean `apps packages tests` tree at HEAD `793f06947`:
`flock "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up; bash tests/e2e-runs/209-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/209-08-perm-closed-project --no-db-reset --no-watch --project perm-closed-project'`

Result: **wrapper exit 0, non-void (no `VOID-host-suspend.txt`), 926 passed in 53.1 min.** 0 failed, 0 flaky, 0 skipped, 0 did not run. Preflight: 1 success, 0 failures. Restore ok.

All 136 projects in the closure ran, and every count equals `208.1-full` (delta 0). The sorted `project | file | title` lists are identical in both directions, so no title changed. The projects this plan's and plan 07's changes serve:

| Project | 208.1-full | 209-08-perm-closed-project | Delta |
|---|---|---|---|
| perm-closed-project (Admin home buttons) | 22 | 22 | 0 |
| admin-access | 17 | 17 | 0 |
| admin-account-flows | 25 | 25 | 0 |
| admin-contestants (07's history labels, admin writer) | 46 | 46 | 0 |
| contestant-entity-selection (link to AdminAppHome) | 48 | 48 | 0 |
| contestant-entry-phone | 28 | 28 | 0 |
| invitation-landing | 8 | 8 | 0 |
| perm-candidate-editing (07's data writer) | 36 | 36 | 0 |
| perm-contestant-nominations (07's data writer) | 164 | 164 | 0 |
| admin-nomination-review | 0 | 0 (not yet created) | 0 |
| **all projects** | 926 | 926 | 0 |

The deferred `admin-account-flows.spec.ts:161` item did not recur: 25 of 25 passed.

## Decisions Made

The plan's four recorded decisions are in the frontmatter. The executor's choices are logged with alternatives and how to reverse each in `209-OPERATOR-DECISIONS.md` § 209-08. They cover: the admin without `project.edit_entities` (no such role in `ADMIN_GRANTS` today), the "Any" option and the fr "Pagination", the group member line, the waiting-time format and catalogue quality. fi and sv join Phase 206's native-review list.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] The queue's query module imported the Supabase adapter directly**
- **Issue:** `no-restricted-imports` forbids `#lib/api/adapters/**` outside the selectors.
- **Fix:** `#lib/api/adminWriter.ts` re-exports `PENDING_TASKS_PAGE_SIZE` and `type PendingTasksQuery`, and `queueQuery.ts` imports from there.
- **Commit:** `46662a341`

**2. [Rule 3 - Blocking] `PAGEVIEW_ROUTES` must list every page route**
- **Issue:** `pageviewRoutes.test.ts` failed for `/admin/(protected)/pending-tasks`.
- **Fix:** the route is listed with `NO_PARAMS` in `src/lib/analytics/pageviewRoutes.ts` (a file not in `files_modified`).
- **Commit:** `793f06947`

**3. [Rule 1] Two catalogue strings equalled English**
- **Issue:** `translations.test.ts` refused fr `pager.label` "Pages" and lb `filters.all` "All".
- **Fix:** fr uses "Pagination", as its contestant list does. The English option is "Any", as on the contestant list, so lb "All" now differs.
- **Commit:** `46662a341`

**4. Commit split:** the route constant, the nav item and the home button were committed with the page (Task 2) rather than with Task 1. Committed alone, `routeConsistency.test.ts` C2 would have failed on Task 1's commit. Every commit is green.

**5. Compiled messages:** `compiledMessages.test.ts` failed for plan 07's and this plan's new keys until `yarn workspace @openvaa/frontend paraglide:compile` ran. The output is generated and untracked, so no change was committed.

## Issues Encountered

None beyond the deviations. The covering run was green on its first attempt.

## Known Stubs

None. The page is read-only by design: the actions arrive in plans 09 and 10. The outcome keys are already in the catalogues for them.

## Threat Flags

None. T-209-32: the protected layout's admission, plus the RPC's own gate. T-209-33: `parsePendingTasksQuery` with `writerQueryOf`, tested so that hostile parameters never reach the writer. T-209-34: text rendering only, with `@html` 0. T-209-35: `assert:no-session-in-loads` 0, and the load returns only the query, the page, `mayResolve` and `error`.

## TDD Gate Compliance

RED `9648a9b8b` (`test(209-08)`) precedes GREEN `46662a341` (`feat(209-08)`). Task 2 is `type="auto"`. Its load test was written with the code and passed on its first run.

## Notes for Later Plans

- **Plans 09/10 (actions):** the page's data holds `mayResolve`. Gate every action control on it. Show `t(outcomeKey(result.outcome))` per row. `QueueRow` ids are stable (`group:…`, a nomination id, a request id), so they can be `AdminTable` selection ids. Members carry `nomination_id` and `version` for `MembersSchema`. The group details snippet lives in `+page.svelte`. If the action UI grows, extract the per-kind snippets into `#lib/admin/pendingTasks/components/`.
- **Plan 14 (E2E):** use the test ids above, for example `admin-pending-tasks-row` and `admin-pending-tasks-cell-subject`. The nav item and the home button have the accessible name "Pending tasks". The project needs `PAGEVIEW_ROUTES` already, so no analytics change is needed.
- **Plan 16 (docs/skills):** document the new route and the `adminApp.pendingTasks` namespace.
- `adminApp.pendingTasks.filters.all` reads "Any" in English.

## Self-Check: PASSED
