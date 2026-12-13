---
phase: 266-authority-queue-and-audit-rpcs
plan: 01
subsystem: database
tags: [audit-log, rls, triggers, pgtap, supabase, migration]
requires: []
provides:
  - "public.admin_audit_log rows without an entity (project, account and deployment rows)"
  - "private.audit_append(uuid, uuid, uuid, text, text[], jsonb, uuid), the one writer of rows without an entity"
  - "four AFTER triggers record_audit on projects, project_domains, invitations, app_settings"
  - "claim_invitations writes grant.claim"
  - "the four-arm read policy admin_select_admin_audit_log"
  - "migration 00031_authority_queue_and_audit.sql (provisional number), for plans 02 and 03 to extend"
affects: [266-02, 266-03, 266-04, 266-06, 266-07]
tech-stack:
  added: []
  patterns:
    - "AFTER trigger named record_audit, function record_<table>_audit: SECURITY DEFINER in public, search_path '', EXECUTE revoked, gone-project guard"
    - "audit details built with jsonb_build_object from named columns only"
key-files:
  created:
    - apps/supabase/supabase/schema/511-access-rpcs.sql
    - apps/supabase/supabase/migrations/00031_authority_queue_and_audit.sql
    - apps/supabase/supabase/tests/database/83-audit-scope.test.sql
  modified:
    - apps/supabase/supabase/schema/110-admin-audit-log.sql
    - apps/supabase/supabase/schema/302-rls.sql
    - apps/supabase/supabase/schema/506-invitation-rpcs.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/64-admin-audit-log.test.sql
    - apps/supabase/supabase/tests/database/66-admin-entity-writes.test.sql
    - apps/supabase/supabase/tests/database/72-admin-nomination-actions.test.sql
    - packages/supabase-types/src/database.ts
    - apps/supabase/README.md
    - .claude/skills/database/SKILL.md
    - .claude/skills/database/schema-reference.md
    - .claude/skills/database/rls-policy-map.md
key-decisions:
  - "private.audit_append stores an actor who is no auth.users row as NULL, so a session that outlives its user never has a write refused by the log's foreign key"
  - "Audit triggers are named record_audit with functions record_<table>_audit (a fourth trigger-name form beside set_updated_at, validate_ and enforce_)"
  - "Files 64 and 66 each gained one narrowing predicate, like file 72, because create_test_data's owner-written project and settings rows now leave audit rows"
requirements-completed: [ACC-05]
duration: 30min
completed: 2026-12-13
---

# Phase 266 Plan 01: Audit scope Summary

**`admin_audit_log` now also holds project, account and deployment rows. One private writer, `private.audit_append`, writes them, and so do four `record_audit` triggers and `claim_invitations`. The read policy has four arms: project rows need `project.manage_editors`, account rows `account.manage_admins`, and rows with neither a global admin. No API role can write the table.**

## Performance

- **Duration:** about 30 min
- **Started:** 2026-12-13T21:17:52Z
- **Completed:** 2026-12-13T21:47Z
- **Tasks:** 4 (3 commits; Task 4 needed none, because the regenerated types matched what was committed)
- **Files modified:** 15

## Operator round

Every item of `266-OPERATOR-ROUND.md` is at its ★, and no non-★ box is ticked. Nothing stopped the plan and no located change applied. P1's action names are used as written, A2 records owner and service-role writes with a NULL actor, and A3's project arm is `project.manage_editors`.

## Baseline

- Plan start `git rev-parse HEAD`: `246c05bfed03a36237af08c5fa0fd713ce6e7077`
- `yarn db:reset` plus the pgTAP suite on the unchanged tree: **Files=90, Tests=4221, PASS**
- After the plan: **Files=91, Tests=4292, PASS**. That is one file more (`83`, `plan (71)`); file 64 kept 14 assertions, so its net change is 0.

## Contracts as built

- **Table** `public.admin_audit_log`: `project_id`, `entity_type` and `entity_id` are nullable. `account_id uuid → accounts ON DELETE CASCADE`, `subject_user_id uuid → auth.users ON DELETE SET NULL` and `details jsonb NOT NULL DEFAULT '{}'` are appended last.
- **Constraints**:
  - `admin_audit_log_action_check` is a table constraint: `CHECK (action IN (<the 23, in their existing order>) OR entity_id IS NULL)`. The regex in `labels.test.ts` still reads it unchanged.
  - `admin_audit_log_scope_action_check` admits the 12 P1 actions on rows without an entity.
  - `admin_audit_log_shape_check` requires the entity pair to be set or unset together, gives every entity row a project, and requires `details` to be an object.
- **Indexes**: `idx_admin_audit_log_account (account_id)`, `idx_admin_audit_log_subject (subject_user_id)`, and `idx_admin_audit_log_project_scope (project_id, created_at DESC) WHERE entity_id IS NULL`. The two existing indexes stay.
- **Privileges**: `REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.admin_audit_log FROM service_role`. The probe prints `f|f|f|t`. `authenticated` keeps SELECT only and `anon` holds nothing.
- **Policy** `admin_select_admin_audit_log`, the only policy on the table, has four arms, each with `user_can` in a scalar sub-select:
  - `entity_id IS NOT NULL` with `project.edit_entities`
  - `entity_id IS NULL AND project_id IS NOT NULL` with `project.manage_editors`
  - `project_id IS NULL AND account_id IS NOT NULL` with `account.manage_admins` on the account
  - `project_id IS NULL AND account_id IS NULL` with `user_can('global', NULL::uuid, 'account.manage_admins')`
- **Writer** `private.audit_append(p_actor uuid, p_project_id uuid, p_account_id uuid, p_action text, p_fields text[], p_details jsonb, p_subject_user_id uuid) RETURNS void`:
  - `LANGUAGE sql VOLATILE SECURITY DEFINER`, `search_path = ''`.
  - A NULL fields or details value becomes `'{}'`, and the actor is resolved through `auth.users` (see the deviations).
  - EXECUTE is revoked by name from PUBLIC, anon, authenticated and service_role. The probe prints `f|f`.
- **Trigger functions**, all in `public`, SECURITY DEFINER, with `search_path = ''` and EXECUTE revoked from PUBLIC, anon and authenticated: `record_project_audit()`, `record_project_domain_audit()`, `record_invitation_audit()` and `record_app_settings_audit()`. Each fires as `CREATE TRIGGER record_audit AFTER ... FOR EACH ROW`, on `projects` (INSERT, UPDATE OF status), `project_domains` (INSERT, DELETE, UPDATE OF is_primary), `invitations` (INSERT, DELETE) and `app_settings` (INSERT, UPDATE OF settings, customization). The probe after a reset prints `t|4`.
- **`claim_invitations`** calls `PERFORM private.audit_append(v_uid, v_row.project_id, NULL, 'grant.claim', '{}', v_spec, v_uid);` right after the claimed invitation's UPDATE. Its header's WHAT IT WRITES paragraph gains one sentence, and nothing else in the body changes. The migration re-issues it byte-identical, with its REVOKE and GRANT.
- **Migration** `00031_authority_queue_and_audit.sql` (provisional number) holds all of the above. Its manifest sha is `7fc38690dbab2542a485cd3d48cf1a24f0af622c6b66e6b261ca8d129170f0fc` at the Task 3 commit. Plans 02 and 03 extend it.

## Red records

- **Section 1 (Task 1), before the schema change:** 20 of 32 failed (1–9, 11–20, 31).
  - The nullability and new-column assertions failed outright.
  - The checks caught `23502` (not-null) or `42703` (missing column) instead of `23514`.
  - `has_table_privilege('service_role', …)` returned `true` for INSERT, UPDATE, DELETE and TRUNCATE.
  - Ten assertions already held, as regression pins: an entity row carrying `grant.claim` was already refused with 23514, service_role SELECT, the anon and authenticated privilege lines, and the INSERT and DELETE refusals for `admin_a`.
- **Section 2 (Task 2), before the change:**
  - The whole file aborted at `has_function_privilege` with `function private.audit_append(...) does not exist`.
  - A scratch copy without that block showed six reds. Tests 36–38 died with `42883 function private.audit_append ... does not exist`. Tests 40–42 read only `entity` where `account,entity,global,project`, `account,entity,project` and `entity,project` were wanted.
  - The editor and outsider assertions held only vacuously at this point. The read control below gives them teeth.
- **Section 3 (Task 3), before the triggers:** 13 of 69 failed (49, 50, 52–59, 61, 62, 64; `have: []` or `have: 0`). The same-status, second-claim, neither-column, no-address, cascade and reader assertions held vacuously. Controls (a) to (d) give them teeth.
- **File 72 before its predicate** (with the triggers in place): `# Failed test 13: "ACTIONS: stale rows write no audit row"`, `have: 2`, `want: 0`.

## Negative controls

Each mutation was applied to the local database as `postgres`, then the suite was run and `yarn db:reset` restored the database.

| Control | Mutation | Red assertion(s) |
|---|---|---|
| audit read | project arm asks `project.edit_entities` | 43 "a project editor reads the entity row only" (`have: entity,project`); 44 "a project editor reads zero project rows" (`have: 1`) |
| (a) | `DROP TRIGGER record_audit ON public.project_domains` | 52–56 (the domain rows, `have: []`; demotion count `have: 0, want: 1`) |
| (b) | `record_invitation_audit` with `details = to_jsonb(v_row)` | 57, 58 (details carry `email`, `code_hash`, …); 67 "no row written in this file holds an @" (`have: 3`) |
| (c) | `record_invitation_audit` without the gone-project guard | 68 died `23503 ... admin_audit_log_project_id_fkey`; 69 `have: 4` |
| (d) | `claim_invitations` without the audit call | 59 "claim_invitations writes one grant.claim row" (`have: []`) |
| (e, added) | `audit_append` storing `p_actor` as given | 65 died `23503 ... admin_audit_log_actor_id_fkey`; 66 `have: []`; file 38 aborts the same way |

## Seed smoke

`yarn db:seed --template e2e/base` exited 0, and `yarn db:seed:teardown` exited 0. After the seed, `select action, count(*), count(actor_id) from admin_audit_log where entity_id is null group by 1` printed:

```
project.create|1|0
settings.write|3|0
```

Every row has a NULL actor, because the service role and the owner wrote them. Then `yarn db:reset`.

## Gate results (final tree)

- `yarn db:reset` printed the probe `t|4`. The pgTAP suite: Files=91, Tests=4292, PASS. Files `07`, `24`, `25`, `60`, `64`, `66`, `67`, `70` and `72` are all green.
- `yarn db:types` left `git diff --exit-code packages/supabase-types/src/database.ts` clean. Task 1 committed the nullable columns and the three new ones.
- `yarn check:schema-equivalence`: EQUAL. One run exited 2 with `port 55502 is in use`, a harness failure. The port was free when checked, and the re-run was EQUAL.
- `yarn assert:migrations-frozen`: 31 migrations, match.
- `yarn db:lint:sql`: 0 errors. Its 3 warnings (unindexed foreign keys on `constituency_group_constituencies`, `election_constituency_groups` and `nominations`) are on the base.
- `yarn lint:check`: exit 0. It includes `typecheck`, `typecheck:tests` and `assert:comment-hygiene` (0 violations).
- `yarn format:check`: exit 0.
- `yarn workspace @openvaa/frontend vitest run labels`: green, with `labels.test.ts`, `CONTESTANT_AUDIT_ACTIONS` and every locale file untouched (`git diff --stat -- packages/app-shared apps/frontend/src/lib/i18n` is empty).
- `yarn test:unit`: the only failure is `apps/frontend/src/lib/components/labelWrap.test.ts > the label wrap rule > is not copied into any component as a utility beside label`, the base's known red. The other 26 turbo tasks succeeded. The frontend ran 439 files and 12368 tests, all passing apart from that one.
- The two TypeScript readers, `adminContestants.fixture.ts` and `perm-candidate-editing.ts`, compile unchanged.
- Grep gates:
  - `CREATE TRIGGER record_audit` appears 4 times in `schema/` and 4 times in the migration.
  - No `to_jsonb(NEW)` or `row_to_json` in `511`.
  - No code line of `511` names `email`.
  - `audit_append` appears in `506` exactly once.
  - The diff of file 72 is exactly `+        AND entity_id IS NOT NULL`.

## Task Commits

1. **Task 1: widened table, constraints, indexes, privileges; migration 00031** – `bd934a9dd` (feat, [db] [package])
2. **Task 2: four-arm read policy and private.audit_append** – `6788285fc` (feat, [db])
3. **Task 3: audit triggers and the claim's audit row** – `8f7ca6141` (feat, [db])
4. **Task 4: gates**: no commit (the types were already current)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] The writer resolves its actor through `auth.users`**
- **Found during:** Task 3, in the suite run after the triggers.
- **Issue:** `38-get-public-app-settings.test.sql` aborted with `23503 ... admin_audit_log_actor_id_fkey`. Its session's `sub` names a user who is not in `auth.users`, so `auth.uid()`, which the settings trigger records, broke the log's FK. In production the same thing happens with a JWT that outlives its deleted user: the log would refuse a write that should go through.
- **Fix:** `private.audit_append` stores `(SELECT u.id FROM auth.users u WHERE u.id = p_actor)`, which is NULL when the user does not exist. The header comment, the migration's WHAT IT ADDS, `schema-reference.md` and `SKILL.md` say so. File 83 gained two assertions that pin it, and control (e) shows them red without the fix.
- **Files modified:** `511-access-rpcs.sql`, migration 00031, `83-audit-scope.test.sql`, skill docs.
- **Commit:** `8f7ca6141`

**2. [Rule 3 - Blocking] File 64 #13 and file 66 #56 narrowed by one predicate each, like file 72**
- **Found during:** Task 3.
- **Issue:** Both assertions count or scan every audit row. With the triggers in place, `create_test_data()` leaves owner-written `project.create` and `settings.write` rows (A2 at its ★). Under the new policy `admin_b` reads project B's two rows (`have: 2`), and the `settings.write` row's `fields = {theme}` is not an entity column name (66 #56 red).
- **Fix:**
  - 64 #13 now counts `WHERE project_id = test_id ('project_a')`, with its description `'AUDIT-LOG: another project''s admin reads no row of project A'`. 64 is in the plan's files, and its `plan (14)` is unchanged.
  - 66 #56 wraps its condition in `entity_id IS NOT NULL AND (...)`. Its `plan` is unchanged. **66 is outside the plan's `files_modified`.**
- **Commit:** `8f7ca6141`

**3. [Test fixes during authoring]** These were not deviations from the plan, only fixes to my own first drafts of file 83: `col_default_is` needed `'{}'::jsonb` rather than the expression text, and `string_agg(... ORDER BY 1)` sorted by a constant.

## Notes for the checklist

The audit triggers add a fourth trigger-name form: a trigger named `record_audit` whose function is `record_<table>_audit`. The checklist currently lists `set_updated_at`, `validate_` and `enforce_`, which all guard a row; these triggers record one.

## Notes for the rebase onto `origin/akita-ship-wip`

- In migration 00031, the action constraint's `DROP`/`ADD` (and its `schema/110` text) must gain `name.approve`, giving 24 entity actions. The base's third helper, `private.audit_acting_write`, writes entity rows only, and the scope check leaves those alone.
- The comment of the read policy will conflict in `302-rls.sql`.
- `claim_invitations` is unchanged on the base, as checked while planning (A11). Plan 266-07 re-checks it.
- The base rewrites `72-admin-nomination-actions.test.sql`. Its version of `'ACTIONS: stale rows write no audit row'` needs the same `AND entity_id IS NOT NULL`.
- The same check applies to the base's versions of `64-admin-audit-log.test.sql` #13 (`WHERE project_id = test_id ('project_a')`) and `66-admin-entity-writes.test.sql` #56 (`entity_id IS NOT NULL AND (...)`), if the base changes those files. Any other unfiltered whole-table audit count the base adds will meet the `create_test_data()` rows too.

## Known Stubs

None.

## Deferred Issues

- The header comment of `64-admin-audit-log.test.sql` still says a row is written only through `private.audit_record`. That is true of the entity rows the file tests, but no longer of the table. It was left alone because the plan limits edits of file 64 to assertions. Plan 266-06 (docs) can reword it.

## Threat Flags

None beyond the plan's threat register. Every threat T-266-01 to T-266-09 that it marks `mitigate` is pinned by file 83 or by a control above.

## Self-Check: PASSED

- FOUND: apps/supabase/supabase/schema/511-access-rpcs.sql
- FOUND: apps/supabase/supabase/migrations/00031_authority_queue_and_audit.sql
- FOUND: apps/supabase/supabase/tests/database/83-audit-scope.test.sql
- FOUND: bd934a9dd, 6788285fc, 8f7ca6141
