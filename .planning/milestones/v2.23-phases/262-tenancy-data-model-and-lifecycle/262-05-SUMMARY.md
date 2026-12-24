---
phase: 262-tenancy-data-model-and-lifecycle
plan: 05
subsystem: infra
tags: [grants, psql, global-admin, gates, hand-off]
requires: [262-01, 262-02, 262-03, 262-04]
provides:
  - infra/scripts/grant-global-admin.sql
  - assertion 11 of infra/scripts/check-bootstrap.sh
  - the phase's gate record and hand-off
affects: [262-06, 263, 264, 265, 266, 268, 270, 273]
key-files:
  created:
    - infra/scripts/grant-global-admin.sql
  modified:
    - infra/scripts/check-bootstrap.sh
    - .prettierignore
    - infra/README.md
    - apps/docs/src/routes/(content)/developers-guide/deployment/+page.md
requirements: [TEN-06]
---

# Phase 262 Plan 05: First global admin and phase hand-off Summary

`infra/scripts/grant-global-admin.sql` gives one existing user the global `admin` grant, idempotently and without printing the address, and the phase's ten gates are green on its last code commit, `2f7e25824`, with a clean tree.

## Commits

| Task | Commit | Subject |
|------|--------|---------|
| 1 | `2f7e25824` | feat(262-05): grant-global-admin.sql, the first global admin |
| 2 | this commit | docs(262-05): summary and phase hand-off |

All of the phase, oldest first: `f5406f098`, `9dfc48931`, `02133e201`, `975b38887` (plan 01); `398ed5543`, `faac4bfb5`, `b28076639` (plan 02); `9fd4eb6f8`, `ae6cb1a57`, `7b38b6279`, `5eae6e9f9` (plan 03); `760b34e43`, `98f0b0640`, `a8cf4da8c`, `32abe668f` (plan 04); `2f7e25824` and this commit (plan 05). Branch `phase/262-tenancy-data-model`, cut from `feat/multi-tenant-foundations` at `e45ade4dc`. Nothing is pushed.

## Task 1 as built

`grant-global-admin.sql` follows `grant-project-admin.sql` statement for statement with the project removed. It reads `ADMIN_EMAIL` only, finds exactly one user of `auth.users` by a case-insensitive comparison of the bound address, and inserts `(user_id, 'global', NULL, NULL, 'admin')` into `public.grants` with `ON CONFLICT ON CONSTRAINT grants_user_scope_target_role_key DO NOTHING`. It prints one line, `global_admin_grants=<n>`. Exit 0, 2 or 3 as psql gives them; status 3 when the variable is not set or no user or more than one user has the address, with nothing written.

Assertion 11 of `check-bootstrap.sh`, as the check printed it on the gate run:

```
grant_exit=0
grant_output=global_admin_grants=1
grant_rows=global_admin=1 all=1
grant_second_run_exit=0
grant_second_run_rows_unchanged=true
grant_unknown_address_exit=3
grant_unknown_address_rows_unchanged=true
grant_without_address_exit=3
grant_without_address_rows_unchanged=true
grant_two_users_exit=3
grant_two_users_rows_unchanged=true
address_printed_by_grant=false
address_printed_by_grant_again=false
address_printed_by_grant_unknown=false
address_printed_by_grant_no_address=false
address_printed_by_grant_two_users=false
```

The check now copies four scripts into the container, passes `ADMIN_EMAIL` by name and snapshots `public.grants` with the other tables (seven in all).

**Red record.** The check with assertion 11 and no script: exit 2, `FATAL -- the script is not a file: .../infra/scripts/grant-global-admin.sql`.

**Negative controls**, each on a copy of the scripts passed with `--script`, none committed:

| Control | Mutation | Result |
|---------|----------|--------|
| (a) | a plain insert with no `ON CONFLICT` clause | `ASSERTION 11 FAILED -- grant_second_run_exit is '3', expected '0'` (duplicate key on `grants_user_scope_target_role_key`) |
| (b), as the plan wrote it | the exactly-one-user check removed | The check **passed**. With no user found, `\gset` leaves `user_id` unset, the insert is a psql syntax error, and the run still exits 3 with nothing written. The unknown-address run cannot tell the check from that second refusal |
| (b), with the added run | the same mutation, after assertion 11 gained a run with two users who hold the address in different letter cases | `ASSERTION 11 FAILED -- grant_two_users_exit is '0', expected '3'` |

## Gates

Run in this order on `2f7e25824`, no E2E process running.

| # | Gate | Result |
|---|------|--------|
| 1 | `yarn build` | exit 0; 14 tasks successful, 13 cached |
| 2 | `yarn db:reset`, then `yarn workspace @openvaa/supabase test:db` | exit 0; **Files=90, Tests=4217, Result: PASS**. Baseline on `e45ade4dc`: Files=87, Tests=3956. The difference is files 80 (92), 81 (76) and 82 (83) and 10 assertions added to 09; 07 keeps its 51, with two census lists changed |
| 3 | `yarn db:types` | exit 0; `git status --short packages/supabase-types` is empty |
| 4 | `yarn db:lint:sql` | exit 0; 0 errors, 3 warnings (foreign keys without indexes on tables this phase did not touch) |
| 5 | `yarn check:schema-equivalence` | exit 0; EQUAL |
| 6 | `yarn test:unit` | exit 1 on the known red only: `apps/frontend/src/lib/components/labelWrap.test.ts` › "is not copied into any component as a utility beside `label`". Frontend: 1 failed, 12368 passed, 33 skipped (441 files, 1 failed). Every other workspace passed. Turbo stops at the frontend failure, so the two chained suites were run by themselves: `yarn test:unit:tests` 24 files, 536 passed; `yarn test:unit:infra` 28 files, 963 passed |
| 7 | `yarn lint:check` | exit 0 |
| 8 | `yarn format:check` | exit 0 |
| 9 | `bash infra/scripts/check-bootstrap.sh` | exit 0; `bootstrap_check=pass`, 17 s, eleven assertions |
| 10 | `node .planning/research/multi-tenant/config-audit-check.mjs` | exit 0; `OK: every enumerated input has a row and no row is stale` |

`git status --short -- apps packages infra tests` is empty after the run.

The one unit failure is the red that was on the base before this phase; it is in a file this phase did not touch and was not fixed here.

## Read-only checks

**Migration number.** `git fetch origin feat/admin-content-editing feat/voter-production-readiness` succeeded. Highest migration on `origin/feat/admin-content-editing` (`872da96a8`): `00029_bulk_import_question_scope_links.sql`. Highest on `origin/feat/voter-production-readiness` (`3a769ef58`): `00026_preference_order_questions.sql`. This branch's base ends at `00028_question_integrity_guards.sql`, so `00029` is free on the base and **taken on `feat/admin-content-editing`**: `00029_tenancy_data_model.sql` and its manifest line must take the next free number at the rebase. The file was not renamed here.

**Scope.** `git diff --stat feat/multi-tenant-foundations...HEAD` before this commit: 37 files, 6482 insertions, 347 deletions. Under `apps/frontend/` only `src/lib/server/startup/environmentReference.test.ts`. Nothing under `tests/`, nothing in `apps/supabase/supabase/seed.sql`, `apps/supabase/supabase/config.toml` or `packages/dev-seed/src/supabaseAdminClient.ts`, and none of ROADMAP.md, STATE.md, REQUIREMENTS.md.

**Reading passes.** Every added or changed comment under `apps/`, `packages/`, `infra/`, `scripts/` and `.github/` was read against the comment-hygiene rule; `assert-comment-hygiene` reports 0 violations. The diff was read against `.agents/code-review-checklist.md`, the Supabase Backend section in particular. One deliberate departure: `public.project_domains` has no anon policy and no anon privilege, where the checklist's standard pattern has an `anon_select` policy, because the table must not be readable by anon; anon asks `project_for_host`.

## Requirements

| Requirement | Held by |
|-------------|---------|
| TEN-01 | `80-project-domains.test.sql` (92): the table, one primary per project, `verified_at`, the four policies and column grants, anon's `42501`, `OV101` to `OV104`, the reserved labels, `project_for_host`. `07-rpc-security.test.sql` censuses |
| TEN-02 | `81-create-project.test.sql` section 3: authority (seven refused identities), creation, the seeded settings, the primary subdomain, and usability by anon and by the registration rule after the admin opens the project |
| TEN-03 | `82-project-status.test.sql` (83): a suspended and an archived project closed to voters and refusing contestant writes, `open_for_voters` overridden, an archived project resolving at no host (also 80), `set_project_status` and its authority. `09-column-restrictions.test.sql` section 9 |
| TEN-04 | `check-bootstrap.sh` assertions 1 to 10; `81-create-project.test.sql` bootstrap-equality assertions (the owner's `private.project_create` call against the RPC's rows); the empty diff of `seed.sql`, `supabaseAdminClient.ts`, the dev-seed templates and `tests/` |
| TEN-06 | `check-bootstrap.sh` assertion 11; the deployment guide's block `**The first global admin.**` |

`projects.locales` and its check are built here because the create-project RPC stores the subset; TEN-05's locale surfaces are Phase 268's.

## Roadmap criteria

1. **Holds.** File 80, with controls (a), (b), (c) and the archived control of plan 01.
2. **Holds, with one limit.** File 81 section 3. The database checks the shape of a locale code and that the default is in the list; membership in `supportedLocales` is not checked by the database (assumption A3).
3. **Holds in the database.** File 82 with its four controls. "Through `projectClosed`" is not built: that adapter member is on a branch this one does not contain, and is deferred to the rebase (below). The database half it rests on, `project_open_for_voters` answering false for a project that is not active, is pinned.
4. **Holds.** `check-bootstrap.sh` assertions 1 to 10 and the equality assertions of file 81; the seeds and E2E datasets are unchanged by diff.
5. **First sentence holds.** Assertion 11 and the guide. The full E2E run of its last sentence is plan 262-06's and was not made here.

## Contracts for later phases

- `public.project_for_host(p_host text) RETURNS uuid`, definer, EXECUTE for `anon` and `authenticated`. NULL for an unknown host, an unverified host and a host of an archived project; a suspended project resolves.
- `public.create_project(p_account_id uuid, p_name text, p_default_locale text, p_locales text[] DEFAULT NULL, p_subdomain text DEFAULT NULL) RETURNS uuid`, definer, `authenticated`. `42501`, `P0002`, then the private function's refusals.
- `public.set_project_status(p_project_id uuid, p_status public.project_status) RETURNS void`, definer, `authenticated`. `22023`, `42501`, `P0002`.
- `private.project_create(p_project_id uuid, p_account_id uuid, p_name text, p_default_locale text, p_locales text[], p_open_for_voters boolean, p_subdomain text) RETURNS uuid`, invoker, no API role.
- `public.project_domains (host PK, project_id, kind, is_primary, verified_at, created_at, updated_at)`; policies `authenticated_select_project_domains`, `admin_insert_project_domains`, `admin_update_project_domains`, `admin_delete_project_domains`; `authenticated` SELECT, DELETE, INSERT `(host, project_id, kind, is_primary)`, UPDATE `(is_primary)`; `service_role` SELECT; anon nothing.
- Codes: `OV101` not one lower-case label under the zone, `OV102` reserved label, `OV103` no tenant zone, `OV104` the primary demoted, moved away or deleted while the project has other hosts.
- `public.projects.status public.project_status NOT NULL DEFAULT 'active'` and `public.projects.locales text[]`, both outside the UPDATE column grant.
- `private.deployment_settings.tenant_zone`, `.reserved_subdomains`, `.default_served_entity_types`.
- Bootstrap variables: the table in `262-04-SUMMARY.md`; `ADMIN_EMAIL` for the grant script.

## Assumptions for the operator to overrule

A1 the tenant zone and the deployment's reserved labels are `private.deployment_settings` columns, and the reserved list must name the central host's label; A2 the deployment's default registration modes are the column `default_served_entity_types`; A3 `projects.locales` is nullable and shape-checked only; A4 the bootstrap is two step files and `bootstrap.sql` runs both; A5 new codes start at `OV101`; A6 one migration file, created in plan 01 and extended in the phase; A7 a project admin reads its project's hosts; A8 authority refusals are `42501` and not-found is `P0002`; A9 every status transition is allowed; A10 the plain index on `project_id` is kept; A11 the E2E projects pull their own setup dependencies. Open-question rulings: `get_public_app_settings` is not changed in this phase; no project-to-primary-host function, the service role gets SELECT; audit rows belong to Phase 266.

Added by plan 262-03: a NULL subdomain writes no host, so a project can exist with no host; a subdomain with no tenant zone is `OV103`; `create_project` always creates the project closed to voters. Added by plan 262-04: two step files plus `bootstrap.sql` running both in one transaction; the bootstrap cannot set a stored tenant zone back to none; it writes only the `candidate` member of `default_served_entity_types`; re-running it with `BOOTSTRAP_CANDIDATE_REGISTRATION_MODES` set rewrites the deployment default for new projects. Added by this plan: a second global admin is made by running the same script again with another address.

## Deferred to the rebase onto XC-4, not built

- The literal `projectClosed` adapter member and its check.
- An E2E spec for a suspended project.
- The suspended state shown to signed-in grant holders.
- New locale wording for suspended and archived.

## Notes for later phases

- `private.deployment_settings` is closed to the service role, so Phases 265 and 273 need a psql or seed path to set the tenant zone.
- `project_domains` needs a disposition in `scripts/assert-project-scoped-queries.mjs` when an adapter first reads it (Phases 265, 266).
- Audit rows for project creation, status changes and host changes are Phase 266's.
- The typed adapter methods and the mapping of `OV101` to `OV104` are Phase 266's.
- Membership of a locale in `supportedLocales` is checked by the adapter and Phase 269, not by the database.
- `yarn db:types` is run after the whole pgTAP suite: the committed types include the fixtures the suite installs.
- Observations left unchanged from plan 01: the comment of `303-column-grants.sql` lists the protected columns of `projects` without `status` and `locales`; `admin_insert_projects` restricts no column, so an account admin's direct INSERT of a project row can state `status` and `locales`.

## For the orchestrator's E2E runs

- This phase added, renamed and removed no E2E test, and changed no file under `tests/` or `apps/frontend/src` except one unit test (`environmentReference.test.ts`). The expected test-count delta is 0 for every project and no title pin moves.
- No E2E run was made in this phase's plans 01 to 05.
- The local database currently holds this worktree's schema (migration `00029_tenancy_data_model.sql` applied, reset during gate 2 and with the pgTAP fixtures the suite leaves installed). The integrated tip needs `yarn db:reset` before any run.
- The migration-number record above: `00029` collides with `feat/admin-content-editing`.
- No isolated instance is left running: `isolated-instance.sh list` is empty.

## Merge notes for Phases 263 and 264

`infra/README.md`, § Scripts table, three added rows and one changed cell: the `scripts/bootstrap.sql` row's second cell gains `It runs the two steps below in one transaction.`; rows `scripts/bootstrap-deployment.sql` and `scripts/bootstrap-project.sql` are added directly under it; row `scripts/grant-global-admin.sql` is added directly under `scripts/grant-project-admin.sql`. No other line.

`apps/docs/src/routes/(content)/developers-guide/deployment/+page.md`, § The Supabase project: in `**The bootstrap.**`, `the script writes it only into a settings row it creates` became `it sets the deployment's default, which a project takes into its settings row when it is created`; the paragraph `**The bootstrap's two steps.**` is added after the paragraph beginning `It exits 0 with every row in place`; the block `**The first global admin.**` (a paragraph, a two-line `bash` block and a closing paragraph) is added after the paragraph beginning `Observed on staging, 2026-11-11: the administrator signed in with a password` and before `### The two parameters`.

`apps/docs/src/routes/(content)/developers-guide/configuration/environmental-variables/+page.md`, § Bootstrap: one paragraph added under the opening one; the `BOOTSTRAP_CANDIDATE_REGISTRATION_MODES` row reworded; four rows added at the end of the table. § Settings that are not environment variables: one paragraph added at its end.

`.github/workflows/main.yaml`, job `sql-lint`: the three comment lines above the bootstrap check step and its `name:`. The `run:` line is unchanged.

## Deviations from Plan

**1. [Rule 2] Assertion 11 gained a two-users run.** Control (b) as written does not redden the check, for the reason in the table above. The exactly-one-user check is the only guard when more than one user holds the address, so the assertion now creates a second user with the address in another letter case and expects status 3 and an unchanged grants table. Control (b) fails that run.

Otherwise as written.

## Deferred items

- The full E2E run of the phase: plan 262-06.
- The rename of migration `00029`: the rebase.

## Self-Check: PASSED

`infra/scripts/grant-global-admin.sql` exists and `2f7e25824` is on `phase/262-tenancy-data-model`.
