---
phase: 262-tenancy-data-model-and-lifecycle
plan: 02
subsystem: database
tags: [supabase, postgres, rls, pgtap, multi-tenant, lifecycle]
requires: [262-01]
provides:
  - the lifecycle status read by project_open_for_voters, private.project_contestant_editing, private.project_contestant_app_closed and storage_path_can
  - public.set_project_status(uuid, public.project_status)
affects: [262-03, 265, 266, 270]
key-files:
  created:
    - apps/supabase/supabase/schema/510-tenancy-rpcs.sql
    - apps/supabase/supabase/tests/database/82-project-status.test.sql
  modified:
    - apps/supabase/supabase/schema/301-auth-functions.sql
    - apps/supabase/supabase/schema/400-storage.sql
    - apps/supabase/supabase/migrations/00029_tenancy_data_model.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/07-rpc-security.test.sql
    - packages/supabase-types/src/database.ts
requirements: [TEN-03]
---

# Phase 262 Plan 02: Lifecycle status Summary

A project whose `status` is not `active` is closed to voters and locked to contestants through the four functions every anon policy and every contestant write already ask, and `public.set_project_status` is the one writer of the column for an API role.

## Commits

| Task | Commit | Subject |
|------|--------|---------|
| 1 | `398ed5543` | feat(262-02): a project that is not active is closed to voters and locked to contestants [db] |
| 2 | `faac4bfb5` | feat(262-02): set_project_status, for account and global admins only [db] [package] |

## As built

| Function | Change |
|----------|--------|
| `public.project_open_for_voters(uuid)` | `SELECT p.open_for_voters AND p.status = 'active'`, COALESCE false |
| `private.project_contestant_editing(uuid)` | the project probe gains `AND p.status = 'active'`, so any other status reads `locked` |
| `private.project_contestant_app_closed(uuid)` | the same term, so any other status reads true |
| `public.storage_path_can(...)` | a second inline refusal of an entity-scope write: `NOT EXISTS (SELECT 1 FROM public.projects p WHERE p.id = v_project_id AND p.status = 'active')`; the project-scope branch is untouched |

No signature, grant or policy changed: `git diff feat/multi-tenant-foundations...HEAD -- apps/supabase/supabase/schema/302-rls.sql apps/supabase/supabase/schema/303-column-grants.sql` is empty. The header of `user_can` names the lifecycle status among the conjuncts policies read through helpers.

`public.set_project_status(p_project_id uuid, p_status public.project_status) RETURNS void`, `LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''`, in `510-tenancy-rpcs.sql`. EXECUTE revoked from `PUBLIC` and `anon`, granted to `authenticated`. Order in the body: `22023` for a NULL argument; `v_account_id := private.project_account_id(p_project_id)`; for a NULL account `P0002` when `user_can('global', NULL, 'account.manage_projects')` and `42501` otherwise; `42501` unless `user_can('account', v_account_id, 'account.manage_projects')`; then one UPDATE of `status`. The NULL-status refusal is pinned as `22023`.

## Red records

| Task | Observed before the change |
|------|----------------------------|
| 1 | File 82 ran 58 and failed 11-12, 14-24, 30-31, 33-43: every not-active assertion of both statuses. The active controls and the admin, editor and project B assertions passed |
| 2 | File 82 failed 59-61, 63, 65, 67, 69, 71-75, 77-80 (the function did not exist). File 07 failed 23 (the authenticated census) |

## Negative controls

Each applied to the local database with psql from the previous body, file 82 run, then `yarn db:reset`.

| Control | Mutation | Red assertions |
|---------|----------|----------------|
| (a) | `project_open_for_voters` without the status term | 11, 15-18, 30, 34-37: the voter assertions of both statuses |
| (b) | `private.project_contestant_editing` without it | 11, 19-23, 30, 38-42: the four `OV002` refusals and the self-update, both statuses. The storage assertions 24 and 43 stayed green |
| (c) | `storage_path_can` without the inline status check | 24 and 43 only, which shows that path does not go through the helper |
| authority | `set_project_status` with the authority check removed | 61-70 (five `42501` and five "still active"), 78, 79, 83 |

## Gates on the last commit

| Gate | Result |
|------|--------|
| pgTAP | Files=89, Tests=4137, PASS (file 82 adds 83). `16`, `20`, `30`, `39d`, `45`, `55`, `56`, `59` green unchanged |
| `yarn db:lint:sql` | exit 0; 0 errors, 3 warnings on tables this phase did not touch |
| `yarn check:schema-equivalence` | EQUAL |
| `yarn lint:check` | exit 0 |
| `yarn format:check` | exit 0 |
| `yarn test:unit` | exit 1 on the known red only (`labelWrap.test.ts`; frontend 1 failed, 12367 passed, 33 skipped). Run by themselves: `yarn test:unit:tests` 24 files, 536 passed; `yarn test:unit:infra` 28 files, 963 passed |

## Deviations from Plan

None. One addition to the behaviour list: the must-have "a project editor of a suspended project still writes" is pinned too, with a project editor built in the file.

## Deferred to the rebase onto XC-4 (not built)

- The literal `projectClosed` adapter member and its check.
- An E2E spec for a suspended project.
- A suspended state shown to signed-in grant holders.
- New locale wording for suspended or archived.

Known behaviour until then: a signed-in grant holder of a suspended project reads the settings row directly and so still sees the voter app as a preview, and a contestant sees editable forms whose save is refused with `OV002`; a download from the public bucket (`/object/public/...`) is not gated by RLS, so a suspended project's images stay fetchable by URL, exactly as a closed project's are today.

`get_public_app_settings` is not changed. No frontend file changed.

## Assumptions for the operator to overrule

A1 the tenant zone and the deployment's reserved labels are `private.deployment_settings` columns, and the reserved list must name the central host's label; A2 the deployment's default registration modes are the column `default_served_entity_types`; A3 `projects.locales` is nullable and shape-checked only; A4 the bootstrap is two step files and `bootstrap.sql` runs both; A5 new codes start at `OV101`; A6 one migration file, created here and extended in the phase; A7 a project admin reads its project's hosts; A8 authority refusals are `42501` and not-found is `P0002`; A9 every status transition is allowed; A10 the plain index on `project_id` is kept; A11 the E2E projects pull their own setup dependencies. Open questions: `get_public_app_settings` is not changed in this phase; no project-to-primary-host function, the service role gets SELECT; audit rows belong to Phase 266.

## Deferred items

- Audit rows for a status change: Phase 266 (the RPC is the single point it will record from).

## Self-Check: PASSED

Both created files exist and both commits are on `phase/262-tenancy-data-model`.
