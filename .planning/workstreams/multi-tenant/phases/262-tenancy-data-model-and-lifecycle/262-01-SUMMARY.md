---
phase: 262-tenancy-data-model-and-lifecycle
plan: 01
subsystem: database
tags: [supabase, postgres, rls, pgtap, multi-tenant]
requires: []
provides:
  - public.project_status and public.project_domain_kind
  - public.projects.status
  - private.deployment_settings.tenant_zone, reserved_subdomains, default_served_entity_types
  - public.project_domains with its triggers, policies and grants
  - public.project_for_host(text)
  - refusal codes OV101 to OV104
affects: [262-02, 262-03, 262-04, 265, 266, 270, 272, 273]
key-files:
  created:
    - apps/supabase/supabase/schema/306-project-domains.sql
    - apps/supabase/supabase/migrations/00029_tenancy_data_model.sql
    - apps/supabase/supabase/tests/database/80-project-domains.test.sql
  modified:
    - apps/supabase/supabase/schema/000-enums.sql
    - apps/supabase/supabase/schema/100-tenancy.sql
    - apps/supabase/supabase/schema/109-deployment-settings.sql
    - apps/supabase/supabase/schema/301-auth-functions.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/07-rpc-security.test.sql
    - apps/supabase/supabase/tests/database/09-column-restrictions.test.sql
    - packages/supabase-types/src/database.ts
    - packages/dev-seed/src/template/permittedKeys.ts
requirements: [TEN-01]
---

# Phase 262 Plan 01: Host-to-project map Summary

`public.project_domains` maps a unique lower-case host to one project, with every write rule held by triggers, four policies and column grants, and `public.project_for_host(text)` is the one lookup from a host to its project.

## Commits

| Task | Commit | Subject |
|------|--------|---------|
| 1 | `f5406f098` | feat(262-01): project status column, domain kind and the tenant-zone deployment settings, migration 00029 [db] [package] |
| 2 | `9dfc48931` | feat(262-01): project_domains with label, zone and primary rules, refusals OV101 to OV104 [db] [package] |
| 3 | `02133e201` | feat(262-01): project_for_host, the one host lookup [db] [package] |

## Database baseline

On `e45ade4dcefcef4ceee86dff5591d7846459083f` (the tip of `feat/multi-tenant-foundations` the branch was cut from), after `yarn db:reset`: **Files=87, Tests=3956, Result: PASS**.

After this plan: **Files=88, Tests=4054, PASS** (file 80 adds 92, file 09 adds 6).

## Contracts as built

- `public.project_status` = `active`, `suspended`, `archived`; `public.project_domain_kind` = `subdomain`, `custom`.
- `public.projects.status public.project_status NOT NULL DEFAULT 'active'`, last column, outside the UPDATE column grant.
- `private.deployment_settings`, appended in this order: `tenant_zone text` (constraint `deployment_settings_tenant_zone_check`), `reserved_subdomains text[] NOT NULL DEFAULT '{}'` (`deployment_settings_reserved_subdomains_check`, through `private.dns_labels_valid(text[])`), `default_served_entity_types jsonb NOT NULL DEFAULT '{"candidate": {"registrationModes": []}}'` (`deployment_settings_default_served_entity_types_check`).
- `private.dns_labels_valid(text[])`: IMMUTABLE, owner only; named in the REVOKE list of `301-auth-functions.sql`.
- `public.project_domains (host PK, project_id, kind, is_primary, verified_at, created_at, updated_at)`, `project_domains_host_shape_check`, `project_domains_one_primary_key`, `idx_project_domains_project_id`.
- Triggers: `set_updated_at`; `validate_project_domain` (BEFORE INSERT OR UPDATE, `public.validate_project_domain()`, SECURITY DEFINER); `enforce_project_domain_primary` (BEFORE DELETE, `public.enforce_project_domain_primary()`, SECURITY DEFINER). The fixed reserved labels are `private.project_domain_reserved_labels()`.
- Policies, each `TO authenticated`: `authenticated_select_project_domains`, `admin_insert_project_domains`, `admin_update_project_domains`, `admin_delete_project_domains`, with the predicates of the plan's interfaces block. No anon policy.
- Privileges: `authenticated` SELECT, DELETE, INSERT `(host, project_id, kind, is_primary)`, UPDATE `(is_primary)`; `service_role` SELECT; `anon` nothing (its read raises `42501`).
- `public.project_for_host(p_host text) RETURNS uuid`, `LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''`, EXECUTE for `anon` and `authenticated`.
- Codes: `OV101` not one lower-case label under the zone, `OV102` reserved label, `OV103` no tenant zone, `OV104` primary demoted, moved away or deleted while the project has other hosts; `23505`, `23514`, `42501` reused.

## Red records

| Task | Observed before the change |
|------|----------------------------|
| 1 | File 80: tests 1 to 3 failed (`project_status` and `project_domain_kind` labels, "Column public.projects.status does not exist"), then the file aborted: planned 21, ran 3. File 09: `ERROR: column "status" of relation "projects" does not exist`, planned 38, ran 32 |
| 2 | File 80: `ERROR: relation "public.project_domains" does not exist`; test 22 ("has row-level security enabled") failed; planned 21, ran 22 |
| 3, before the function | File 80: `ERROR: function public.project_for_host(text) does not exist`, tests 73 to 77 failed. File 07 with the census edit: tests 22 and 23 (the anon and authenticated censuses) failed |
| 3, function present, census unedited | The committed file 07 run against the new database: tests 22 and 23 failed |

## Negative controls

Each applied to the local database with psql, the named file run, then `yarn db:reset`.

| Control | Mutation | Red assertions |
|---------|----------|----------------|
| audit | the `tenant_zone` row removed from CONFIG-AUDIT.md | `MISSING deployment-settings tenant_zone`, `FAIL: 1 finding(s)`, exit 1; restored, exit 0 |
| (a) | `ALTER POLICY admin_insert_project_domains ... WITH CHECK (true)` | 35 (project admin inserts) and 39 (account B's admin inserts); 38, 42, 46 follow |
| (b) | `private.project_domain_reserved_labels()` returning an empty array | 56 to 61 (`www`, `admin`, `auth`, `api`, `origin`, `mail`); 69, 70, 72 follow |
| (c) | insert policy without `kind = 'subdomain'` | 42 (account admin inserts a custom host); 46 follows |
| archived | `project_for_host` without `p.status <> 'archived'` | 91 ("an archived project resolves at none of its hosts") |

## Gates on the last commit

| Gate | Result |
|------|--------|
| pgTAP | Files=88, Tests=4054, PASS |
| `yarn db:lint:sql` | exit 0; 0 errors, 3 warnings (three foreign keys without indexes, on tables this plan did not touch); 9001 census: 115 policies, 24 tables |
| `yarn check:schema-equivalence` | EQUAL |
| `yarn lint:check` | exit 0 |
| `yarn format:check` | exit 0 |
| `node .planning/research/multi-tenant/config-audit-check.mjs` | OK, 89 rows (a 21, b 67, c 1) |
| `yarn test:unit` | exit 1 on the known red only: `apps/frontend/src/lib/components/labelWrap.test.ts` › "is not copied into any component as a utility beside `label`" (frontend: 1 failed, 12367 passed, 33 skipped). Turbo stops there, so the two chained suites were run by themselves: `yarn test:unit:infra` 28 files, 963 passed; `yarn test:unit:tests` 1 failed on its first run under load (`tests/utils/tcpForward.test.ts` › "relays empty body (0 bytes) byte-for-byte"), and that file passed 8 of 8 run alone |

## Deviations from Plan

**1. [Rule 2] `default_served_entity_types` must be a JSON object.** The CHECK is `jsonb_typeof(default_served_entity_types) = 'object' AND private.contestant_app_served_entity_types_valid(...)`. The reused validator answers true for a JSON `null` member, which the wrapped expression would have let into a NOT NULL column. Pinned in file 80. Commit `f5406f098`.

**2. Choice within the plan: when the label is validated.** `validate_project_domain` validates the label on insert and when `host` or `kind` changes, and not on an update that only promotes a host, so that a promotion does not fail because the deployment's zone or reserved list changed since the row was written. No API role can update `host` or `kind`.

**3. Choice within the plan: a row moved to another project.** The plan names no rule for an owner's UPDATE of `project_id`. The trigger treats it as a host leaving one project and arriving in another: `OV104` when the primary leaves a project that has other hosts; in the new project the row is forced primary when it is the first, and demotes the current primary when it arrives as primary.

**4. Observation, not changed.** A multi-row `DELETE` of a project's hosts as the owner fails with `OV104` when the primary is met first; delete the other hosts first. The skill reference says so.

**5. Observation, not changed.** `303-column-grants.sql`'s comment lists the protected columns of `projects` without `status`; the plan forbids editing that file's grants and the comment was left with them.

**6. Observation, not changed.** `admin_insert_projects` restricts no column, so an account admin's direct INSERT of a project row can state `status`. The plan's rule is about UPDATE; plan 262-03's RPC is the intended way to create a project.

## Assumptions for the operator to overrule

A1 the tenant zone and the deployment's reserved labels are `private.deployment_settings` columns, and the reserved list must name the central host's label; A2 the deployment's default registration modes are the column `default_served_entity_types`; A3 `projects.locales` is nullable and shape-checked only; A4 the bootstrap is two step files and `bootstrap.sql` runs both; A5 new codes start at `OV101`; A6 one migration file, created here and extended in the phase; A7 a project admin reads its project's hosts; A8 authority refusals are `42501` and not-found is `P0002`; A9 every status transition is allowed; A10 the plain index on `project_id` is kept; A11 the E2E projects pull their own setup dependencies. Open questions: `get_public_app_settings` is not changed in this phase; no project-to-primary-host function, the service role gets SELECT; audit rows belong to Phase 266.

## Deferred items

- Typed adapter methods and the mapping of `OV101` to `OV104`: Phase 266.
- Audit rows for host changes: Phase 266.

## Notes for later phases

- `private.deployment_settings` is closed to the service role, so an E2E harness sets `tenant_zone` through psql or a seed path (Phases 265, 273).
- No adapter reads `project_domains` yet, so `scripts/assert-project-scoped-queries.mjs` needs a disposition for it when one does (Phases 265, 266).
- `yarn db:types` is run after the whole pgTAP suite: the committed types include the fixtures the suite installs (`test_*`, the invitation-link witness functions).

## Self-Check: PASSED

The three created files exist and the three commits are on `phase/262-tenancy-data-model`.
