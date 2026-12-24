---
phase: 262-tenancy-data-model-and-lifecycle
plan: 03
subsystem: database
tags: [supabase, postgres, rpc, pgtap, multi-tenant, locales]
requires: [262-01, 262-02]
provides:
  - public.projects.locales with projects_locales_check
  - private.project_locales_valid(text[], text)
  - private.project_create(uuid, uuid, text, text, text[], boolean, text)
  - public.create_project(uuid, text, text, text[], text)
affects: [262-04, 265, 266, 269]
key-files:
  created:
    - apps/supabase/supabase/tests/database/81-create-project.test.sql
  modified:
    - apps/supabase/supabase/schema/100-tenancy.sql
    - apps/supabase/supabase/schema/510-tenancy-rpcs.sql
    - apps/supabase/supabase/migrations/00029_tenancy_data_model.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/07-rpc-security.test.sql
    - apps/supabase/supabase/tests/database/09-column-restrictions.test.sql
    - packages/supabase-types/src/database.ts
    - packages/dev-seed/src/template/permittedKeys.ts
requirements: [TEN-04, TEN-06]
---

# Phase 262 Plan 03: Create-project RPC Summary

One RPC call by an account admin or a global admin yields a project a voter and a contestant can use, seeded by the one private function the deployment bootstrap's first-project step also calls, and a project stores an optional, shape-checked locale subset.

## Commits

| Task | Commit | Subject |
|------|--------|---------|
| 1 | `9fd4eb6f8` | feat(262-03): projects.locales and private.project_create, the one project seeding function [db] [package] |
| 2 | `ae6cb1a57` | feat(262-03): create_project, one call from account authority to a usable project [db] [package] |
| fix | `7b38b6279` | style(262-03): format the dev-seed permitted keys of projects [package] |

## As built

`public.projects.locales text[]`, nullable, the last column, with `CONSTRAINT projects_locales_check CHECK (private.project_locales_valid(locales, default_locale))`. It has no UPDATE column grant; `303-column-grants.sql` is unchanged.

`private.project_locales_valid(p_locales text[], p_default_locale text) RETURNS boolean`, `LANGUAGE sql IMMUTABLE SET search_path = ''`, defined before the table in `100-tenancy.sql` (the file gains `CREATE SCHEMA IF NOT EXISTS private`). True for NULL; otherwise one dimension, at least one entry, no NULL entry, no repeat, every entry `^[a-z]{2,3}(-[A-Z]{2})?$` (the pattern of `502-email-helpers.sql`), and the default among them. EXECUTE revoked from `PUBLIC`, granted to `anon`, `authenticated` and `service_role` in `schema/` and in the migration.

`private.project_create(p_project_id uuid, p_account_id uuid, p_name text, p_default_locale text, p_locales text[], p_open_for_voters boolean, p_subdomain text) RETURNS uuid`, `LANGUAGE plpgsql SET search_path = ''`, security invoker, in `510-tenancy-rpcs.sql`. EXECUTE revoked from `PUBLIC`, `anon`, `authenticated` and `service_role`. Plan 262-04 calls it by this signature. Body: `22023` for a NULL id, a NULL account or a blank name; reads `tenant_zone` and `default_served_entity_types` from `private.deployment_settings`; inserts the project `ON CONFLICT (id) DO NOTHING` with `COALESCE(p_open_for_voters, false)`; inserts the settings row `{"contestantApp": {"servedEntityTypes": <default>}}` `ON CONFLICT (project_id) DO NOTHING`; with a subdomain, inserts `<label>.<zone>` as a primary `subdomain` host unless that host already belongs to this project (with no zone the bare label is inserted, so the table's trigger raises `OV103`); returns the id.

`public.create_project(p_account_id uuid, p_name text, p_default_locale text, p_locales text[] DEFAULT NULL, p_subdomain text DEFAULT NULL) RETURNS uuid`, `LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''`. EXECUTE revoked from `PUBLIC` and `anon`, granted to `authenticated`. Body: `42501` unless `user_can('account', p_account_id, 'account.manage_projects')`; `P0002` when the account does not exist; then one call of `private.project_create(gen_random_uuid(), ..., false, p_subdomain)`.

`81-create-project.test.sql` holds 76 assertions in three sections (the column and its check, the private function, the RPC). `09-column-restrictions.test.sql` gains section 10 (4 assertions, plan 42). The authenticated census of `07-rpc-security.test.sql` names `create_project`; the anon census is unchanged.

## Red records

| Task | Observed before the change |
|------|----------------------------|
| 1 | File 81 stopped at `column p.locales does not exist` with 0 assertions run; file 09 aborted on `locales` after 38 of 42 |
| 2 | File 81 (plan 76) failed 39-48, 50-53, 55-59, 61-62, 64-68, 70-74: every assertion that needs the RPC. File 07 failed 23 (the authenticated census) |

## Negative controls

Each applied to the local database with psql, file 81 run, then `yarn db:reset`.

| Control | Mutation | Red assertions |
|---------|----------|----------------|
| locale | `private.project_locales_valid` returning true always | 2-8, 11, 32-35, 37 of the 37 the file then held: every `23514` refusal |
| execute grant | EXECUTE on the check function revoked from `authenticated` and `service_role` | 13-16: the privilege assertion, the project admin's update and its row, the service role's insert, each on `permission denied for function project_locales_valid` |
| (a) | `create_project` without the authority check | 41-47 (the seven `42501` refusals) and 49 (the project count) |
| (b) | `private.project_create` writing `{}` as the settings | 21, 66, 71, 72: the two exact-settings pins, anon's read of the default and the registration rule. The seed-against-RPC equality (65) stayed green, because both sides call the mutated function; 66 pins the value |

## Gates

Run on `ae6cb1a57` with the first files of plan 262-04 already in the working tree.

| Gate | Result |
|------|--------|
| pgTAP | Files=90, Tests=4217, PASS (file 81 adds 76, file 09 adds 4) |
| `yarn db:lint:sql` | exit 0; 0 errors, 3 warnings on tables this phase did not touch |
| `yarn check:schema-equivalence` | EQUAL |
| `yarn lint:check` | exit 0 |
| `yarn format:check` | exit 1 on `packages/dev-seed/src/template/permittedKeys.ts`, fixed in `7b38b6279`; exit 0 after it |
| `yarn test:unit` | exit 1: the known `labelWrap.test.ts` red, and `environmentReference.test.ts` reporting `infra/scripts/bootstrap.sql: has no \getenv line`, which is plan 262-04's uncommitted split in the tree and that plan's red record. `yarn test:unit:tests` 24 files, 536 passed; `yarn test:unit:infra` 28 files, 963 passed |
| dev-seed | `yarn workspace @openvaa/dev-seed typecheck` exit 0; its unit tests 77 files, 1283 passed |
| config audit | `OK: every enumerated input has a row and no row is stale` (89 rows) |

`git diff --name-only feat/multi-tenant-foundations...HEAD -- apps/supabase/supabase/seed.sql packages/dev-seed/src/supabaseAdminClient.ts packages/dev-seed/src/templates tests` is empty.

## Deviations from Plan

**1. [Rule 1 - Bug] The project admin's update is asserted as `lives_ok` plus a read of the row.** The first form counted affected rows inside a helper, and with the execute grant revoked the helper's error aborted the file instead of failing one assertion. The control then showed 13-16 red as intended.

**2. [Rule 1 - Bug] Formatting of `permittedKeys.ts`.** The first commit left the `projects` line longer than prettier allows; fixed in its own `style` commit.

**3. Control (b) cannot redden the equality assertion.** The plan lists the equality assertions among those control (b) reddens. Both projects are seeded by the mutated function, so they stay equal; the exact-value pin beside them is what fails.

## Assumptions for the operator to overrule

A1 the tenant zone and the deployment's reserved labels are `private.deployment_settings` columns, and the reserved list must name the central host's label; A2 the deployment's default registration modes are the column `default_served_entity_types`; A3 `projects.locales` is nullable and shape-checked only; A4 the bootstrap is two step files and `bootstrap.sql` runs both; A5 new codes start at `OV101`; A6 one migration file, created in plan 01 and extended in the phase; A7 a project admin reads its project's hosts; A8 authority refusals are `42501` and not-found is `P0002`; A9 every status transition is allowed; A10 the plain index on `project_id` is kept; A11 the E2E projects pull their own setup dependencies. Open questions: `get_public_app_settings` is not changed in this phase; no project-to-primary-host function, the service role gets SELECT; audit rows belong to Phase 266.

Added by this plan: a NULL `p_subdomain` writes no host, so a project can exist with no host; a subdomain given while the deployment has no tenant zone is refused with `OV103`; `create_project` always creates the project closed to voters; a NULL `p_open_for_voters` of the private function is false.

## Deferred items

- Audit rows for project creation: Phase 266.
- Membership of a locale in the application's supported locales: checked by the adapter and Phase 269, not by the database.
- A typed adapter method for `create_project`: Phase 266.

## Self-Check: PASSED

The created file exists and the three commits are on `phase/262-tenancy-data-model`.
