---
phase: 266-authority-queue-and-audit-rpcs
plan: 03
subsystem: database
tags: [pending-tasks, cross-project, authority, pgtap, supabase, migration]
requires:
  - phase: 266-02
    provides: "511-access-rpcs.sql with the access RPCs, migration 00031 and its manifest line, the authenticated census at twenty-seven"
provides:
  - "public.admin_pending_tasks_across(uuid[], text, text, integer, integer) -> jsonb, one ordered page of pending tasks over many projects"
  - "87-pending-tasks-across.test.sql, which pins it equal to admin_pending_tasks per project"
affects: [266-05, 266-06, 266-07]
tech-stack:
  added: []
  patterns:
    - "a copied query body pinned equal to its source per project in pgTAP (rows, order, total, every kind, search, two offsets), in place of a shared private function"
    - "working set computed once into a uuid[] under user_can before the query; projects outside it contribute nothing and raise nothing"
key-files:
  created:
    - apps/supabase/supabase/tests/database/87-pending-tasks-across.test.sql
  modified:
    - apps/supabase/supabase/schema/511-access-rpcs.sql
    - apps/supabase/supabase/migrations/00031_authority_queue_and_audit.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/07-rpc-security.test.sql
    - packages/supabase-types/src/database.ts
    - .claude/skills/database/SKILL.md
    - .claude/skills/database/schema-reference.md
key-decisions:
  - "The combined body was derived mechanically from admin_pending_tasks (lines 1372-1592 of 509) by eleven asserted string replacements, so every other byte of the CTE chain is the source's"
  - "Q5 at its star: the reachable-set call over five seeded projects (6508 nominations, 3252 tasks) took 647 ms, under the 4000 ms bound; no lever applied"
requirements-completed: [ACC-04]
duration: 17min
completed: 2026-12-13
---

# Phase 266 Plan 03: Combined Pending-Task Queue Summary

**`public.admin_pending_tasks_across` answers one page of pending tasks over every project the caller reaches, or a given list. Each row is `{ project_id, task }`, where `task` is exactly an `admin_pending_tasks` row. Rows are ordered by `sort_at`, kind and id across projects and paged by one query. A project where the caller lacks `project.edit_entities` contributes nothing and raises nothing. pgTAP pins the function equal to `admin_pending_tasks` per project, and the call over five seeded projects took 647 ms.**

## Performance

- **Duration:** about 17 min
- **Started:** 2026-12-13T22:18Z (plan start `ac2651513`)
- **Completed:** 2026-12-13T22:35Z
- **Tasks:** 2. Task 1 made one commit. Task 2 made none, because the regenerated types matched the committed file.
- **Files modified:** 8

## Operator round

Every item is at its ★, and no alternative change was applied.
- **Q5:** measured and recorded below. The figure is within the bound, so no lever was applied.
- **A10:** there is no election filter and no status filter. Suspended and archived projects contribute like any other.
- **P3:** each row is `{ project_id, task }`.

## Contract as built

**`public.admin_pending_tasks_across(p_project_ids uuid[], p_kind text, p_search text, p_offset integer, p_limit integer) RETURNS jsonb`**: `plpgsql STABLE SECURITY DEFINER`, with `SET search_path = ''`. EXECUTE is revoked from PUBLIC, anon and service_role and granted to authenticated.

1. **Kind check:** a `p_kind` other than NULL or one of the five kinds raises `22023`. This is asked first.
2. **Working set:** `SELECT array_agg(p.id ORDER BY p.id) FROM public.projects p WHERE (p_project_ids IS NULL OR p.id = ANY (p_project_ids)) AND user_can('project', p.id, 'project.edit_entities')`.
   - NULL entries, duplicates and unknown ids drop out on their own.
   - An empty set returns `{"rows": [], "total": 0, "projects": []}`.
3. **Body:** the CTE chain of `admin_pending_tasks` (`noms` → `grp` → `tasks` → `matched` → `page`), changed only as follows:
   - `n.project_id = ANY (v_projects)` and `r.project_id = ANY (v_projects)`
   - `project_id` is carried through `noms`, `grp` (where it joins the `GROUP BY`) and each of the four `tasks` arms
   - the name-match lateral asks `o.project_id = grp.project_id` and `a.project_id = grp.project_id`
   - the election filter is removed, in both `noms` and the name-change arm
4. **Paging:** `ORDER BY sort_at, kind, id`, with `LIMIT` clamped to 1..50 (NULL means 50) and `OFFSET` clamped to 0 and above.
5. **Reply:** `{ rows: [{ project_id, task }], total, projects }`.
   - `task` is built by the same expression as the per-project rows: `jsonb_build_object('kind', 'id', 'sort_at') || body`.
   - `total` is `count(*)` of `matched`.
   - `projects` is the working set, ordered by name then id, each entry `{ id, name, default_locale: project_default_locale(id), may_resolve: user_can(project, id, nomination.confirm) }`.

**Migration `00031`:** extended with the function and its REVOKE/GRANT statements, byte-identical to `schema/511`. WHAT IT ADDS gained one sentence, and WHAT IT LEAVES already names `admin_pending_tasks`. The manifest sha is `4d8a9e6ed9b83d7ca42c3912bfb46d673b1b50bb333ccbe6374610fd7ef2afce`.

**Unchanged:** `git diff ac2651513 -- schema/509-admin-nomination-review-rpcs.sql tests/database/73-admin-pending-tasks.test.sql` is empty.

**Generated type:**
```ts
admin_pending_tasks_across: {
  Args: { p_kind: string; p_limit: number; p_offset: number; p_project_ids: string[]; p_search: string };
  Returns: Json;
};
```
The type generator marks no argument optional, because the function declares no defaults. Plan 05 passes `null` explicitly where it means "every project" or "every kind".

## File 87 (`PENDING-ACROSS: `, 38 assertions)

**Fixture:** sixty tasks in total, six of each kind in each of projects A and B. Each task has an explicit `created_at`, one hour apart and alternating A, B, A, B, starting thirty days ago. The first ten carry the search term `zebrafind`. There are two local identities, `project_editor_a` and `account_admin_b`.

**Authority (18 assertions):**
- anon cannot execute the function.
- `admin_a`, with NULL and with `[A, B]`: rows from A only, `projects` is `[A]`, and the total equals A's per-project total.
- `admin_b` with `[A]`, and `candidate_a` with NULL: the empty reply, with no raise.
- `project_editor_a`: rows from A only, the total equals A's, and `may_resolve` is false.
- `admin_a`'s `projects` entry is exact (id, name, default locale) with `may_resolve` true.
- `account_admin_b`: rows from B only.
- `super_admin`: rows from both projects, and the total equals the sum of every project's per-project total.
- `[A, NULL, A]` answers as `[A]`.
- `'bogus'` is refused with 22023.

**Order and paging (7 assertions):**
- The 50-row page is in `(sort_at, kind, id)` order, and its first four rows alternate A, B, A, B.
- `limit 2, offset 1` returns rows 2 and 3 of the full order, one from each project.
- The total is above 50, and `limit 500` returns exactly 50 rows.
- `offset -5` returns the same reply as offset 0.

**Equality (13 assertions):**
- One non-vacuity check: each project holds more than one task of every kind, and the search term finds one of every kind.
- One `is` for each of the 2 projects × 6 kinds (NULL and the five), each comparing five pages: (all, 0, 50), (all, 0, 2), (all, 1, 2), (`zebrafind`, 0, 50) and (`zebrafind`, 1, 2). Each page compares `jsonb_agg(row -> 'task')` and `total` against `admin_pending_tasks(p, kind, NULL, search, offset, limit)`.

## Red records

- **File 87, before the function existed:** the file aborted at line 298 (the anon privilege assertion) with `ERROR: function "public.admin_pending_tasks_across(uuid[], text, text, integer, integer)" does not exist`. Result: `planned 38 tests but ran 0`. All fixture inserts before that line succeeded.
- **File 07, census edited and function not yet applied:** test 23 failed: "census: the SECURITY DEFINER functions in public that authenticated can execute are the same eight plus …, admin_pending_tasks, admin_pending_tasks_across, admin_project_people, …".
- **After `yarn db:reset` with the function:** every assertion of 87 and 07 was green on the first run.

## Negative controls

Each mutation was applied as `postgres` with psql to the local database. File 87 was then run, followed by `yarn db:reset` and the whole suite, which was green each time.

| Control | Mutation | Red assertions |
|---|---|---|
| (a) queue authority | the `user_can(project.edit_entities)` predicate removed from the working set | 87 #2–#11, #13, #14, among them #2 "a project admin asking for every project reads rows of their project alone", #5 "…listing their project and another reads rows of their project alone", #8 "a project admin listing only another project reads an empty page, without a raise", #9 (candidate) and #14 (account admin) |
| (b) queue equality | `AND NOT noms.placeholder` dropped from the `unconfirmed` arm | 87 #31 "asked for project A alone, kind unconfirmed, the rows, order and total equal admin_pending_tasks…" and #37 (project B, unconfirmed), as well as #27 and #33 (kind any) and the totals #4, #7, #11 and #16 |

## Cost (operator round Q5)

**Setup:**
- Five projects were seeded: the default project with `--template default`; "Measure 1" to "Measure 3" with `--template default --project-id 26630000-…-00000000000{1,2,3}`; and "Measure load" with `--template load --project-id …0004`. The four extra project rows were inserted first as the owner under the default account, because the seed refuses a project that does not exist (`elections_project_id_fkey`).
- Every non-default seed imported its data and then failed at its last step, `updateAppSettings` ("Cannot coerce the result to a single JSON object"), because the new projects had no `app_settings` row. A copy of the default project's settings row was inserted for each before measuring. The queue does not read settings.
- **Session:** one psql session as `postgres`, inside one transaction that was rolled back. It created a user with a `(global, admin)` grant and set `confirmed = false` on every second nomination of each project, because the seeds hold no unconfirmed nomination. It then ran `SET LOCAL ROLE authenticated` and set the JWT claims.
- **Timeout caveat:** `SET LOCAL ROLE` does not apply the role's `statement_timeout`, so `SHOW` printed 0. The figures are the bare cost; the 8 s limit was not enforced in this session.
- **Host:** 4 CPUs, with the local Supabase stack in Docker.

| Project | Nominations | Unconfirmed (tasks) |
|---|---|---|
| Default Project | 377 | 188 |
| Measure 1 | 377 | 188 |
| Measure 2 | 377 | 188 |
| Measure 3 | 377 | 188 |
| Measure load | 5000 | 2500 |
| **all** | **6508** | **3252** (the combined `total`) |

| Call | Execution time | Buffers |
|---|---|---|
| `admin_pending_tasks_across(NULL, NULL, NULL, 0, 50)` (the reachable set) | **646.967 ms** | shared hit=2450, temp read=672 written=336 |
| the same, search `'an'` | 594.601 ms | shared hit=2481, temp read=672 written=336 |
| the same, offset 200 | 582.247 ms | shared hit=2450, temp read=672 written=336 |
| `admin_pending_tasks(Default Project, …, 0, 50)` | 43.685 ms | shared hit=2360 |
| `admin_pending_tasks(Measure 1, …)` | 42.305 ms | shared hit=2295 |
| `admin_pending_tasks(Measure 2, …)` | 42.484 ms | shared hit=2340 |
| `admin_pending_tasks(Measure 3, …)` | 42.407 ms | shared hit=2309 |
| `admin_pending_tasks(Measure load, …)` | 448.968 ms | shared hit=1718 |
| **sum of the five per-project calls** | **619.849 ms** | |

The reachable-set call took 647 ms, against a 4000 ms bound (half the 8 s timeout). It ran at about the sum of the per-project calls (620 ms), as the research predicted. The extra cost is the sort spilling to temp: about 2.6 MB read and written for 3252 tasks. Paging and search do not lower the cost, because every page recomputes every task. Operator round Q5 is therefore not asked again.

After `yarn db:reset`, `select count(*) from projects` printed 1, the same count as before seeding.

## Gate results (final tree)

- `yarn db:reset`, then the probe printed `t`.
- pgTAP: **Files=95, Tests=4431, PASS.** Plan 02 ended at Files=94, Tests=4393, so this plan adds one file and 38 assertions. Files 07, 25, 60 and 73 are green, and 73 is unchanged.
- `yarn db:types`, then `git diff --exit-code packages/supabase-types/src/database.ts`: clean. The regenerated file was committed with Task 1.
- `yarn check:schema-equivalence`: EQUAL.
- `yarn assert:migrations-frozen`: 31 migrations, match.
- `yarn db:lint:sql`: 0 errors. The 3 warnings are the base's unindexed foreign keys.
- `yarn lint:check`, which includes the comment-hygiene and RPC-nullability asserts: exit 0. `yarn format:check`: exit 0. `yarn typecheck`: exit 0.
- `yarn test:unit`: the only failure is `labelWrap.test.ts > the label wrap rule > is not copied into any component as a utility beside label`, the base's known red. The other 26 tasks passed. Frontend: 439 files and 12368 tests passed.
- I re-read every comment this plan added (the function header, the 87 file header and the fixture comments). None holds history, a plan or requirement id, or text addressed to the reviewer.

## For the rebase onto `origin/akita-ship-wip` (research Pitfall 1)

The base rewrites `509-admin-nomination-review-rpcs.sql` (442 changed lines). If it changed `admin_pending_tasks`' rules, the equality assertions of file 87 (#27 to #38) go red at the rebase. That is the signal to re-derive the combined body from the base's `admin_pending_tasks`, applying the same changes listed under "Contract as built", step 3. The derivation is mechanical, so re-running the same string replacements against the base's body is the quickest route: each replacement asserts that it matched exactly once, so one that no longer matches names the hunk the base changed.

## Task Commits

1. **Task 1: admin_pending_tasks_across, file 87, census, types, docs.** `6591f0012` (feat, [db] [package])
2. **Task 2: apply, measure, gates.** No commit. The types were already current.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] The seeds into fresh project ids needed a project row and a settings row**
- **Found during:** Task 2, the measurement.
- **Issue:** `yarn db:seed --project-id <new uuid>` fails on `elections_project_id_fkey` when the project does not exist. With the row present, the seed imports everything and then fails in `updateAppSettings`, because no `app_settings` row exists for the project.
- **Fix:** inserted the four project rows (as the plan allows), then one `app_settings` row per project copied from the default project's. The data the queue reads was complete before the settings step. A final `yarn db:reset` removed all of it.
- **Commit:** none (local database only).

**2. Test-design choices within the plan's behaviour list, not deviations:**
- File 87 adds an `account_admin_b` assertion (rows from B only).
- It adds a non-vacuity check before the equality pins.
- It builds sixty tasks rather than one per kind, so that a page holds more than 50 rows and "limit 500 returns 50" is a real check.
- `admin_a`'s `projects` entry is pinned whole, which also covers `default_locale` and `name`.

## Known Stubs

None.

## Deferred Issues

None.

## Threat Flags

None beyond the plan's register.
- T-266-20 and T-266-21 are pinned by 87 #2 to #11 and #14, and by control (a).
- T-266-22 is pinned by 87 #26 to #38 and control (b).
- T-266-23 is covered by the cost table.
- T-266-24 is pinned by 87 #12 and #13.
- T-266-25 is pinned by 87 #1, the 07 census and `60-function-hardening`, which is green.

## Self-Check: PASSED

- FOUND: apps/supabase/supabase/tests/database/87-pending-tasks-across.test.sql
- FOUND: `FUNCTION public.admin_pending_tasks_across` in schema/511 and migration 00031
- FOUND: 6591f0012
