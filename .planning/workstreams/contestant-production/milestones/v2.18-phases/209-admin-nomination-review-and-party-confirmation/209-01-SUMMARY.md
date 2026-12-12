---
phase: 209-admin-nomination-review-and-party-confirmation
plan: 01
subsystem: database
tags: [supabase, postgres, rls, pgtap, triggers, admin, nominations]
requires:
  - phase: 208.1
    provides: private.entity_nominations_projection, admin_get_entity_nominations gate form, audit CHECK swap form
  - phase: 208
    provides: private.admin_account_privileged (508), public.admin_audit_log
provides:
  - public.contestant_requests (pending name requests, decided name and parent notices) with two SELECT policies
  - private.contestant_notice_field_changed and the cleanup_contestant_* AFTER UPDATE triggers
  - private.requested_name_key(text) (NFKC, white space, case)
  - private.nomination_is_placeholder(public.nominations), executable by no API role
  - public.request_entity_name_change, dismiss_contestant_notice, get_entity_notices, admin_get_entity_notices, admin_get_nomination_panel
  - SQLSTATE OV009 (name request for an unconfirmed entity)
  - the eight review audit actions in admin_audit_log_action_check
affects: [209-02, 209-03, 209-07, 209-09, 209-11, 209-12, 209-13, 209-14, 209-15]
tech-stack:
  added: []
  patterns:
    - "Notice table with SELECT-only policies; every write through definer functions or a definer trigger"
    - "A private function defined before 301-auth-functions.sql gets the blanket private EXECUTE grant: revoke it in a later schema file, and mirror the resulting ACL in the migration"
key-files:
  created:
    - apps/supabase/supabase/schema/111-contestant-requests.sql
    - apps/supabase/supabase/schema/509-admin-nomination-review-rpcs.sql
    - apps/supabase/supabase/migrations/00021_contestant_requests.sql
    - apps/supabase/supabase/tests/database/71-contestant-requests.test.sql
  modified:
    - apps/supabase/supabase/schema/110-admin-audit-log.sql
    - apps/supabase/supabase/schema/302-rls.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/07-rpc-security.test.sql
    - packages/supabase-types/src/database.ts
    - scripts/assert-project-scoped-queries.mjs
    - apps/supabase/scripts/lint-schema.mjs
key-decisions:
  - "Storage: a new table public.contestant_requests, SELECT policies only, every write through definer RPCs or definer private helpers"
  - "status is pending (name only), approved, rejected or removed (parent only); details jsonb holds what was asked and decided; reason is a separate column (<= 1000 chars), never audited"
  - "A name request needs the entity confirmed: unconfirmed is refused OV009; locked is refused OV002 before it; nominationsLocked admits it"
  - "The admin panel has its own read, admin_get_nomination_panel, over private.entity_nominations_projection; get_entity_nominations and admin_get_entity_nominations are untouched"
  - "Placeholder = unconfirmed organization or alliance nomination whose created_by is set and is not private.admin_account_privileged on the project; defined once as private.nomination_is_placeholder in 509, revoked from every API role"
  - "details shapes: name of a candidate {first_name,last_name}; of an organization {name:{locale:text}, short_name?:{...}} with a non-blank default-locale name; parent {requested, outcome, parent_entity_type?, parent_entity_id?}"
  - "Changes the field: a later change of a nomination's parent_nomination_id or custom_data.requestedParentOrganization dismisses its decided parent notices; a later change of the entity's name columns dismisses its decided name notices"
  - "requested_name_key keeps NFKC: normalize(text,text) is immutable (provolatile i) on the local PostgreSQL 17"
  - "caller_entity_ids is a named mechanism helper of lint-schema 9001, so the entity editors' SELECT policy reaches the authority model through the editor-grant lookup"
requirements-completed: []
duration: 1h45m
completed: 2026-12-04
---

# Phase 209 Plan 01: Contestant requests and the admin nomination panel read Summary

**`public.contestant_requests` holds contestants' pending name-change requests and the decided name and parent notices, read through two SELECT-only policies and five gated definer RPCs. Triggers end a notice when its field changes. The admin nomination panel gets a `requested`/`placeholder`/`linked`/`none` parent status, and the audit CHECK admits the eight review actions. Migration `00021`, pgTAP `71` (75 assertions), all green.**

## Performance

- **Duration:** about 1 h 45 min (17:50 to 19:35 UTC), most of it the two covering E2E runs and the diagnosis between them
- **Started:** 2026-12-04T17:50Z
- **Completed:** 2026-12-04T19:35Z
- **Tasks:** 3
- **Files:** 4 created, 7 modified

## Accomplishments

- A table of name-change requests and outcome notices: one pending name request per entity (unique partial index), cascade with the entity, its nomination or its project, B-tree indexes on `project_id` and every FK, and no write or anon policy.
- `request_entity_name_change` (editor-grant gate 42501, OV002 under `locked`, OV009 for an unconfirmed entity, 22023 on the shape; it replaces the pending request and dismisses the decided name notices), `dismiss_contestant_notice`, and the editor and admin notice reads over one private projection.
- `admin_get_nomination_panel`: the projection's elements plus `parent_status`, `parent_nomination_id`, `parent_confirmed` and `parent_required`, gated on `project.edit_nominations`. `503-entity-rpcs.sql` is unchanged (`git diff a4569c417 -- …503-entity-rpcs.sql | wc -l` = 0).
- The audit CHECK admits `nomination.confirm`, `nomination.unconfirm`, `nomination.symbol`, `nomination.parent`, `nomination.merge`, `nomination.delete`, `entity.create` and `name.reject`.

## Task Commits

1. **Task 1: RED pgTAP 71**: `d197e5a98` (test)
2. **Task 2: Schema (table, policies, triggers, CHECK, name key)**: `de5df3caa` (feat)
3. **Task 3: GREEN RPCs, migration 00021, census, gates**: `5b2a6ee3d` (feat)

## Evidence

**RED (Task 1)**, run as `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'bash tests/e2e-runs/209-db-check.sh && yarn workspace @openvaa/supabase test:db'`:
- `71-contestant-requests`: `ERROR: function public.request_entity_name_change(uuid, unknown, uuid, jsonb) does not exist`, Failed 75/75.
- On that database, which still held an earlier E2E run's audit rows, `66-admin-entity-writes` (test 56) and `67-admin-contestant-reads` (test 78, have 2 want 0, `link.%` rows) also failed. Both depend on the database's state and existed before this plan. They passed on the freshly reset database below. Every other file passed.

**Normalize check:** `select provolatile from pg_proc where proname='normalize'` → `i`, so NFKC is kept (assumption A1 holds).

**Task 2 greps:** `CREATE TABLE public.contestant_requests` 1; `nomination_is_placeholder|admin_account_privileged` in 111: 0; `dismissed_at` in 111: 6; `AFTER UPDATE OF` in 111: 3; `'name.reject'` in 110: 1. Policies on the table in `302-rls.sql`:
```
1569:ALTER TABLE public.contestant_requests ENABLE ROW LEVEL SECURITY;
1572:CREATE POLICY "admin_select_contestant_requests" ON public.contestant_requests FOR SELECT …
1582:CREATE POLICY "entity_select_contestant_requests" ON public.contestant_requests FOR SELECT …
```
The table has no INSERT, UPDATE or DELETE policy. pgTAP 71 also pins that `authenticated` holds no write privilege on it.

**[BLOCKING] local apply**: `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up && yarn db:reset && psql "${DATABASE_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}" -Atc "select version from supabase_migrations.schema_migrations where version = '00021'"'` printed `00021`.

**GREEN (Task 3)**: `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'bash tests/e2e-runs/209-db-check.sh && yarn workspace @openvaa/supabase test:db'`: `Files=79, Tests=3585, Result: PASS`, with 71, 42, 44, 70, 66 and 67 passing. Also green: `yarn db:types`, `yarn db:lint:sql` (0 errors; its 3 FK-index warnings were already there and none is on the new table), `yarn check:schema-equivalence` (EQUAL; schema files and migrations both count CREATE FUNCTION 211, CREATE POLICY 111, CREATE TRIGGER 92), `yarn assert:project-scoped-queries`, `yarn assert:rpc-nullability`, `yarn assert:migrations-frozen` (21 migrations) and `yarn assert:comment-hygiene` (0 violations).

**Migration greps:** `contestant_requests` 36, `OV009` 3, `nomination_is_placeholder` 6. `FUNCTION private.nomination_is_placeholder` appears once in 509. `nomination_is_placeholder` and `request_entity_name_change` each appear in 07. `admin_get_nomination_panel` appears once in `assert-project-scoped-queries.mjs`.

**Covering E2E run.** All commands ran inside `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c '…'`, on a clean `git status --porcelain -- apps packages tests`:
1. `openvaa-stack-up; bash tests/e2e-runs/209-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/209-01-perm-closed-project --no-db-reset --no-watch --project perm-closed-project`: **wrapper exit 1, red, non-void.** 392 passed, 1 failed, 533 did not run. The failed test was `[admin-account-flows] admin-account-flows.spec.ts:161`, a Sign in click that produced no request; see Issues below and `deferred-items.md`.
2. `bash tests/e2e-runs/209-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/209-01-admin-account-flows-1 --no-db-reset --no-watch --project admin-account-flows`: 27 passed (`admin-account-flows` 25, plus its closure of 2). This was a diagnostic run.
3. `openvaa-stack-up; bash tests/e2e-runs/209-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/209-01-perm-closed-project-2 --no-db-reset --no-watch --project perm-closed-project`: **wrapper exit 0, 926 passed** in 56.3 min, with 0 failed, 0 flaky, 0 skipped and 0 did not run. No void marker, and the restore was ok.

| Project | 208.1-full | 209-01-perm-closed-project-2 | Delta |
|---|---|---|---|
| admin-contestants | 46 | 46 | 0 |
| perm-candidate-editing | 36 | 36 | 0 |
| perm-contestant-nominations | 164 | 164 | 0 |
| perm-closed-project | 22 | 22 | 0 |
| admin-account-flows | 25 | 25 | 0 |
| admin-access | 17 | 17 | 0 |
| admin-nomination-review | 0 | 0 (not yet created) | 0 |
| **all projects** | 926 | 926 | 0 |

The two runs' per-project count maps are byte-identical (compared programmatically), and no test was renamed.

## Files Created/Modified

- `apps/supabase/supabase/schema/111-contestant-requests.sql`: the table, its indexes and grants, the trigger function, the three `cleanup_contestant_*` triggers and `private.requested_name_key`.
- `apps/supabase/supabase/schema/509-admin-nomination-review-rpcs.sql`: the placeholder predicate, the trigger function's revoke, the notices projection and the five RPCs.
- `apps/supabase/supabase/schema/110-admin-audit-log.sql`: eight actions added to the CHECK.
- `apps/supabase/supabase/schema/302-rls.sql`: RLS and the two SELECT policies.
- `apps/supabase/supabase/migrations/00021_contestant_requests.sql` and `migrations.manifest.json` (sha256 `ebd2bec7…`).
- `apps/supabase/supabase/tests/database/71-contestant-requests.test.sql`: `plan (75)`, 69 `REQUESTS:` lines.
- `apps/supabase/supabase/tests/database/07-rpc-security.test.sql`: the authenticated census and two pins of private definers, `plan (47)` → `plan (49)`.
- `packages/supabase-types/src/database.ts`: regenerated.
- `scripts/assert-project-scoped-queries.mjs`: the five RPCs, each `requires p_project_id`.
- `apps/supabase/scripts/lint-schema.mjs`: `caller_entity_ids` added to `MECHANISM_HELPERS`.

## Decisions Made

The decisions the plan records are copied into the frontmatter's `key-decisions`. Three more were made during execution:
- The trigger function `private.contestant_notice_field_changed` is defined in 111, so 301's blanket `GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA private` reaches it. It is revoked from every API role in 509. The migration revokes it in the same way and grants `requested_name_key` to `anon`, `authenticated` and `service_role`, so the migrations build has the same ACLs as the schema build (`check:schema-equivalence` EQUAL).
- `private.entity_notices_projection` is pinned in 07 beside `nomination_is_placeholder`, since both are private definers that no API role may execute.
- The dismissal and request RPCs are not refused by any lock beyond the request's `locked` OV002. Dismissal touches no entity or nomination row.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `db:lint:sql` 9001 refused the entity editors' SELECT policy**
- **Found during:** Task 3 (gates)
- **Issue:** `entity_select_contestant_requests` "reaches neither a permission literal nor a named mechanism helper". The plan prescribes `caller_entity_ids` there, not `user_can`, so that a parent organization's editor cannot read its candidates' requests.
- **Fix:** added `caller_entity_ids` to `MECHANISM_HELPERS` in `apps/supabase/scripts/lint-schema.mjs`, with a comment on what it answers and why `user_can` cannot.
- **Commit:** `5b2a6ee3d`

**2. [Rule 1 - Bug] pgTAP 71 could not alter `nominations` with pending deferred trigger events**
- **Found during:** Task 3 (first GREEN run)
- **Issue:** the fixture disables `set_updated_at` to move versions into the past. The deferred `validate_nomination_parent_required` events from the setup inserts blocked `ALTER TABLE`.
- **Fix:** `SET CONSTRAINTS ALL IMMEDIATE;` before the fixture's ALTERs. The test file was changed in the GREEN commit.
- **Commit:** `5b2a6ee3d`

**3. [Rule 2 - Missing critical] Grants of private functions defined before 301**
- **Found during:** Task 2/3
- **Issue:** 301's blanket private grant would leave the definer trigger function executable by API roles, and the migrations and schema builds would differ in ACLs.
- **Fix:** the trigger function is revoked in 509 and in the migration, and `requested_name_key`'s grant is mirrored in the migration. `check:schema-equivalence` is EQUAL.
- **Commit:** `5b2a6ee3d`

**4. Scope:** the plan said only `nomination_is_placeholder` would be pinned in 07, but `private.entity_notices_projection` is pinned too (07 `plan (49)`).

## Issues Encountered

- **The first covering run went red on a test this plan does not touch.** `[admin-account-flows] …:161` failed: the click on an enabled Sign in button sent no request, and 533 dependants did not run. The trace shows no request, no native navigation, no console error, and the `use:enhance` callback never ran. Plan 01 changes no frontend file, and the failure happened in the browser before any request reached the server. The test passed alone (27/27), 26 scripted reproduction attempts against a dev server did not reproduce it, and the second covering run was 926/926 green. **The root cause is not found.** The project's no-flaky rule treats this as a defect to iron out, so it is recorded in `deferred-items.md` with the evidence and the leading hypothesis (the button was disabled again for a moment between Playwright's enabled check and the click). The orchestrator should decide who owns the fix.
- The scripted reproduction seeded the default project (`yarn db:seed --template default`, under the lock) so that a plain dev server could serve `/admin/login`. This does not touch the E2E project, and the second covering run's db-check and preflight passed after it.

## Known Stubs

None.

## Threat Flags

None. Every new surface is in the plan's threat register: T-209-01..07b are mitigated and pinned in pgTAP 71 and 07.

## TDD Gate Compliance

RED `d197e5a98` (`test(209-01)`) precedes GREEN `de5df3caa` and `5b2a6ee3d` (`feat(209-01)`). No refactor commit.

## Next Phase Readiness

- Plans 02 and 03 can call `private.nomination_is_placeholder` from definer code. Plan 02 adds the gated helper for its INVOKER action RPC. Plan 02 must write the nomination or entity first and the notice row after, so that the `cleanup_contestant_*` triggers do not dismiss the notice being written.
- Plan 07 mirrors the eight audit actions in `CONTESTANT_AUDIT_ACTIONS` and `HISTORY_ACTION_KEYS`, and adds `OV009` to `REFUSAL_CODES`.

## Self-Check: PASSED
