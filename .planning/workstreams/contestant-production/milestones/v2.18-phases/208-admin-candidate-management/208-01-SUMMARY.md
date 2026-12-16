---
phase: 208-admin-candidate-management
plan: 01
subsystem: database
tags: [supabase, rls, audit, pgtap, admin, invitations]
requires: []
provides:
  - public.admin_audit_log (append-only, read by project.edit_entities holders)
  - private.audit_record / private.audit_record_as
  - private.is_placeholder_email / private.mask_identity_value
  - public.admin_update_entity (OV007 version guard)
  - public.admin_detach_entity_editor
  - public.admin_replace_invitation / public.admin_create_invitation
affects: [208-02, 208-04, 208-05, 208-08, 208-09, 208-10, 208-11]
tech-stack:
  added: []
  patterns:
    - "Invoker admin RPC + explicit user_can gate + audit row in the same transaction"
    - "Row-version guard: UPDATE ... WHERE updated_at = p_expected_version, OV007 on a newer row"
key-files:
  created:
    - apps/supabase/supabase/schema/110-admin-audit-log.sql
    - apps/supabase/supabase/schema/507-admin-contestant-rpcs.sql
    - apps/supabase/supabase/migrations/00013_admin_contestant_writes.sql
    - apps/supabase/supabase/tests/database/64-admin-audit-log.test.sql
    - apps/supabase/supabase/tests/database/65-identity-mask.test.sql
    - apps/supabase/supabase/tests/database/66-admin-entity-writes.test.sql
  modified:
    - apps/supabase/supabase/schema/302-rls.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/07-rpc-security.test.sql
    - apps/supabase/supabase/functions/_shared/placeholderEmail.test.ts
    - apps/supabase/supabase/functions/_shared/placeholderEmail.ts
    - scripts/assert-project-scoped-queries.mjs
    - packages/supabase-types/src/database.ts
decisions:
  - "Every Phase 208 operation is authorized by project.edit_entities (project admin and project editor both hold it)"
  - "Audit schema: bigint identity id, project_id FK cascade, actor_id FK auth.users ON DELETE SET NULL (own index), entity_type, entity_id without FK, action CHECK over 14 actions (answers.write and nominations.write reserved for 208.1), fields text[] of column names only, created_at; no retention"
  - "Mask spec default { keepStart: 7, keepEnd: 1, mask: '***' }; numbers floored and clamped 0..64, mask max 16 chars, field-by-field fallback"
  - "Invitation creation after a detach is its own RPC admin_create_invitation, beside admin_replace_invitation, each with its own audit action"
  - "The audit read policy lives in 302-rls.sql and the audit helpers in 507: a policy calling user_can cannot precede 301, and functions defined before 301 receive its blanket private-schema EXECUTE grant"
  - "private.audit_record is executable by authenticated (the invoker RPCs call it) and itself refuses a caller without project.edit_entities on the named project; audit_record_as is executable by no role"
  - "admin_update_entity checks the version before writing as well as in the UPDATE's WHERE; a save that changes no value writes and records nothing"
metrics:
  duration: "~15 min"
  completed: 2026-12-02
  tasks: 3
  files: 13
---

# Phase 208 Plan 01: Admin audit log, identifier mask and admin contestant write RPCs Summary

This plan adds the database layer for admin contestant management. `public.admin_audit_log` is append-only and holds column names only. A never-throwing `private.mask_identity_value` (`010190-123X` -> `010190-***X`) and a SQL copy of the placeholder-address rule sit beside four admin write RPCs. Every RPC is gated on `project.edit_entities` and writes its audit row in its own transaction, and `admin_update_entity` refuses a stale save with OV007.

## What was built

- **`schema/110-admin-audit-log.sql`**: the table, the `action` CHECK (12 actions plus the reserved `answers.write` and `nominations.write`), the indexes `idx_admin_audit_log_entity` and `idx_admin_audit_log_actor`, and REVOKE ALL followed by GRANT SELECT to `authenticated`.
- **`schema/302-rls.sql`**: RLS is enabled, with one policy, `admin_select_admin_audit_log` (SELECT, `project.edit_entities`). There is no INSERT, UPDATE or DELETE policy.
- **`schema/507-admin-contestant-rpcs.sql`**:
  - `private.audit_record` (definer). The actor is `auth.uid()`. It raises 42501 when no user is signed in or the caller lacks `project.edit_entities`.
  - `private.audit_record_as` (definer). It raises 22023 on a NULL actor and is executable by no role.
  - `private.is_placeholder_email` and `private.mask_identity_value`: pure IMMUTABLE SQL with no `substr` and no EXCEPTION block.
  - `admin_update_entity` (invoker):
    - Each type has a column whitelist, and values are shape-checked (22023).
    - The project is read through RLS, and a caller without the permission gets 42501.
    - The version is checked first, then again by `UPDATE … WHERE updated_at = p_expected_version`. A newer row gets OV007; any other refusal gets 42501.
    - It audits `entity.update`, `entity.image` and `entity.confirm`/`entity.unconfirm`, and returns `{updated_at, changed}`.
  - `admin_detach_entity_editor` (definer with an in-body gate): deletes exactly one editor grant, returns P0002 when there is none, and audits `editor.detach`.
  - `admin_replace_invitation` (invoker): delete plus `create_invitations`. A code is returned once. A claimed invitation, a non-editor invitation, an address on a code invitation, or a placeholder or malformed address gets 22023. It audits `invitation.address` or `invitation.reissue`.
  - `admin_create_invitation` (invoker): audits `invitation.create`.
- **Migration `00013_admin_contestant_writes.sql`**: the WHAT IT ADDS / CHANGES / LEAVES header, then the DDL of the three schema sections as they are. Its manifest line carries the sha256 of the committed file, and `assert-migrations-frozen` is green.
- **pgTAP**:
  - `64-admin-audit-log` (14 assertions)
  - `65-identity-mask` (41): every century sign, the NULL/blank/short/long/multibyte values, the malformed specs, and the placeholder vectors
  - `66-admin-entity-writes` (50)
  - `07-rpc-security`: the authenticated definer census now includes `admin_detach_entity_editor`
- **Guards**:
  - The placeholder agreement spec now holds the SQL literal to the TS domain, making three copies. The module header was updated to match.
  - `assert-project-scoped-queries.mjs` has a disposition for each of the four RPCs.
- **Types**: `packages/supabase-types/src/database.ts` regenerated. It names all four RPCs and `admin_audit_log`.

## Commands run (every locked one as run)

- `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up'`: exit 0
- `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'yarn db:reset'`: the first run failed. plpgsql reads an `IF` condition up to its first `THEN`, so an unparenthesised `IF NOT CASE … END THEN` broke. After the fix the run exited 0.
- `flock -o "$HOME/.openvaa-e2e-v2.lock" bash tests/e2e-runs/208-db-check.sh`: exit 0
- `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'yarn db:reset >/dev/null 2>&1 && bash tests/e2e-runs/208-db-check.sh && yarn workspace @openvaa/supabase test:db'`: PASS, Files=74, Tests=3243. Run twice, once before and once after the helper move.
- Outside the lock:
  - `yarn db:types`: 0
  - `yarn check:schema-equivalence`: EQUAL after the fix (it differed before, see deviations)
  - `yarn db:lint:sql`: 0. There are 3 warnings about FKs without indexes, all on tables this plan does not touch.
  - `yarn workspace @openvaa/supabase test:unit`: 36 files, 1367 tests
  - `node scripts/assert-project-scoped-queries.mjs`: 0 violations
  - `node scripts/assert-migrations-frozen.mjs`: green
  - `node scripts/assert-rpc-return-nullability.mjs`: 0 violations
  - `TURBO_ENV_MODE=loose yarn lint:check`: 0, warnings only, none of them in touched files
  - The comment-hygiene grep over the added lines prints nothing.

Applied migrations after the reset: `00001 00002 00003 00004 00005 00006 00007 00008 00009 00010 00011 00012 00013`.

`tests/e2e-runs/208-db-check.sh` (git-ignored, created with the 205 content, name changed):

```bash
#!/usr/bin/env bash
# Exit 0 when supabase_migrations.schema_migrations holds exactly this tree's migrations; otherwise reset the database and restart the stack, then check again.
cd "$(git rev-parse --show-toplevel)" || exit 2
check() { diff <(ls apps/supabase/supabase/migrations/*.sql | xargs -n1 basename | cut -d_ -f1 | sort) <(psql "${DATABASE_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}" -Atc "select version from supabase_migrations.schema_migrations order by version"); }
check && exit 0
echo "208-db-check: applied migrations differ from the tree; yarn db:reset + openvaa-stack-up" >&2
yarn db:reset && openvaa-stack-up && check
```

Final names: the migration is `00013_admin_contestant_writes.sql` and the pgTAP files are `64-`, `65-` and `66-`. No sibling had taken those numbers.

E2E: no run in this plan, as decided in the conventions block. Plans 09 and 10 carry the browser proof, and 11 makes the full run. The E2E test-count delta of this plan is 0. Before 09's run, check `git log --oneline 937809f27..HEAD -- apps/supabase packages/supabase-types scripts/assert-project-scoped-queries.mjs`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] The audit read policy is in `302-rls.sql`, not `110`**
- **Found during:** Task 1
- **Issue:** `CREATE POLICY … user_can(...)` resolves the function when it is created. `user_can` is defined in 301, which comes after 110 in the schema build.
- **Fix:** RLS and the policy sit in `302-rls.sql` beside `admin_jobs`, which is the existing pattern (PATTERNS allowed either file).
- **Commit:** 57287b604

**2. [Rule 1 - Bug] The audit helpers are in `507`, not `110`**
- **Found during:** Task 3 (`check:schema-equivalence` differed)
- **Issue:** `301-auth-functions.sql` runs `GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA private TO anon, authenticated, service_role`, which reaches every private function defined before it. In the schema build that grant reached `audit_record` and `audit_record_as`, so anon could execute them there. The migration build did not have this problem.
- **Fix:** both helpers moved to the start of 507, and the 110 header says why. As a result, 507 has 8 `CREATE OR REPLACE FUNCTION`, not the 6 the acceptance criterion expected, and 110 defines no function. The migration was reassembled and re-hashed before any push.
- **Commit:** 80067e10c

**3. [Rule 1 - Bug] `private.audit_record` is executable by `authenticated`, with its own authority check**
- **Issue:** The plan said to REVOKE both helpers from every role. But `admin_update_entity`, `admin_replace_invitation` and `admin_create_invitation` are SECURITY INVOKER, so their `PERFORM private.audit_record` runs as `authenticated` and needs EXECUTE.
- **Fix:** EXECUTE is granted to `authenticated`, and the helper refuses (42501) a caller without `project.edit_entities` on the named project, so it cannot be used to forge rows elsewhere. PostgREST does not serve `private`. `audit_record_as` stays executable by no role, including service_role. Plan 04's definers call it with owner rights.
- **Commit:** 57287b604

**4. [Rule 1 - Bug] plpgsql_check 42804 on `v_changed text[] := '{}'`**
- **Fix:** changed to `'{}'::text[]`.
- **Commit:** 80067e10c

**5. [Rule 2] The `placeholderEmail.ts` header now says three copies**
- The header said "ONE DOMAIN, TWO COPIES". Once the SQL copy exists that is false, so it was updated together with the spec. The file was not in the plan's list.
- **Commit:** 9d261307b

### Notes

- In pgTAP, `updated_at = now()` keeps the same value inside one transaction. The stale-save vector therefore passes `updated_at - interval '1 second'`.
- The "visible but RLS-refused" arm cannot be reached with today's fixtures. The fixture has no project reader without `project.edit_entities`, and the explicit `user_can` gate comes before the UPDATE. The plan's fallback (a candidate on their own row, current version, `confirmed` change) asserts 42501 and not OV007.

## Known Stubs

None.

## Threat Flags

None. Every new surface is in the plan's threat register (T-208-01 to T-208-07), and each mitigation is implemented and asserted in pgTAP.

## Self-Check: PASSED

- All 6 created files exist, and the 7 modified files are in the commits.
- Commits 57287b604, 9d261307b, 80067e10c and 937809f27 are present in `git log`.

## State bookkeeping notes

- ADMIN-04 is **not** marked complete. `requirements.mark-complete` checked it off, but this plan builds only the database layer; the requirement is met when the phase's last plan is. The change to REQUIREMENTS.md was reverted.
- `roadmap.update-plan-progress` wrote its progress into the requirement-mapping row for 208 (`| 208 | C | ADMIN-04 | 1 |`). That row was restored, and only the plan's `[x]` checkbox was kept.
- `state.advance-plan` could not parse the position in STATE.md, so the position (`current_plan: 208-02`, status `executing`) was set by hand.
