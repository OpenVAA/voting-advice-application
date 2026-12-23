---
phase: 266-authority-queue-and-audit-rpcs
reviewed: 2026-12-14T00:00:00Z
depth: deep
files_reviewed: 30
files_reviewed_list:
  - apps/supabase/supabase/schema/110-admin-audit-log.sql
  - apps/supabase/supabase/schema/302-rls.sql
  - apps/supabase/supabase/schema/506-invitation-rpcs.sql
  - apps/supabase/supabase/schema/511-access-rpcs.sql
  - apps/supabase/supabase/migrations/00031_authority_queue_and_audit.sql
  - apps/supabase/supabase/migrations.manifest.json
  - apps/supabase/supabase/tests/database/07-rpc-security.test.sql
  - apps/supabase/supabase/tests/database/64-admin-audit-log.test.sql
  - apps/supabase/supabase/tests/database/66-admin-entity-writes.test.sql
  - apps/supabase/supabase/tests/database/72-admin-nomination-actions.test.sql
  - apps/supabase/supabase/tests/database/83-audit-scope.test.sql
  - apps/supabase/supabase/tests/database/84-user-projects.test.sql
  - apps/supabase/supabase/tests/database/85-project-people.test.sql
  - apps/supabase/supabase/tests/database/86-revoke-grant.test.sql
  - apps/supabase/supabase/tests/database/87-pending-tasks-across.test.sql
  - apps/supabase/README.md
  - infra/scripts/grant-global-admin.sql
  - infra/scripts/grant-project-admin.sql
  - infra/scripts/check-bootstrap.sh
  - infra/README.md
  - packages/app-shared/src/data/schemas/projectAdministration.schema.ts
  - packages/app-shared/src/data/schemas/projectAdministration.schema.test.ts
  - packages/app-shared/src/data/schemas/nominationReview.schema.ts
  - packages/app-shared/src/data/schemas/index.ts
  - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts
  - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.test.ts
  - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.integration.test.ts
  - apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.type.ts
  - apps/frontend/src/lib/api/README.md
  - apps/docs/src/routes/(content)/developers-guide/admin-app/+page.md
  - scripts/assert-project-scoped-queries.mjs
  - .github/workflows/main.yaml
findings:
  critical: 1
  warning: 4
  info: 6
  total: 11
status: issues_found
---

# Phase 266: Code Review Report

**Reviewed:** 2026-12-14
**Depth:** deep
**Files Reviewed:** 30 (plus the diffs of the skill docs, which are exempt from comment hygiene)
**Status:** issues_found

## Narrative Findings (AI reviewer)

## Summary

I reviewed the phase diff `246c05bfe..HEAD`, excluding `.planning/` and the generated `database.ts`. The SQL security posture is sound:
- Every new SECURITY DEFINER function pins `search_path = ''` and schema-qualifies every reference.
- `private.audit_append` is revoked from PUBLIC, anon, authenticated and service_role.
- The four trigger functions are revoked from the API roles.
- Each new RPC is executable by `authenticated` alone, and the census in `07` was updated.
- The service role loses INSERT, UPDATE, DELETE and TRUNCATE on `admin_audit_log`. The RI cascades still work because they run as the owner of the referencing table. No TS, dev-seed or E2E helper writes the table; they only read it.
- The four arms of the read policy are mutually exclusive and match the operator's choice in A3.
- In `admin_project_people`, the arms of the invitation filter are the same as `admin_select_invitations`, one for one.
- In `admin_revoke_grant`, the arms are the same as `admin_insert_invitations`.
- `admin_pending_tasks_across` differs from `admin_pending_tasks` only in the project-set and election lines I expected (checked by a textual diff).
- Every function in migration 00031 is byte-identical to its `schema/` counterpart, and the manifest sha256 matches the file.
- No new comment cites planning paths, decision ids or phases, and I found no historical narrative.

The defects are in the invitation lifecycle at the boundary between the people list and the invite call, and in the audit trail being less complete or less precise than its own doc-comments claim. Choices the operator made in 266-OPERATOR-ROUND.md (Q2, A3, A5, A7, P2) are not flagged.

## Critical Issues

### CR-01: An expired, unclaimed project invitation blocks re-inviting the address, and nothing in the admin writer can find it to delete it

**Files:**
- `apps/supabase/supabase/schema/511-access-rpcs.sql:486`
- `apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts:1140` and `:1155`
- `apps/docs/src/routes/(content)/developers-guide/admin-app/+page.md:97`
- `apps/frontend/src/lib/api/README.md:45`

**Issue:** The two halves use different rules for which invitations count:
- `invitations_email_target_key` (305-invitations.sql:151) is a partial unique index on `claimed_at IS NULL` only. The comment there states that "a row that expired unclaimed still holds its address and target … A new invitation for them is refused with 23505 until that row is deleted".
- `admin_project_people` lists only rows where `private.invitation_is_open(i)` is true, which needs `expires_at IS NULL OR expires_at > now()`. Expired rows are never returned.

Here is the sequence that breaks:
1. A project admin calls `inviteProjectMember('editor', x, expiresAt)`.
2. The invitation expires unclaimed.
3. The admin calls `inviteProjectMember('editor', x)` again and gets `duplicate`.
4. `listProjectPeople` does not show the invitation that blocks it.
5. `deleteInvitation(id)` needs the id, which no writer method returns.

The writer's API surface has no way out of this state. The docs make it worse by telling the reader the duplicate is "an open invitation" (`+page.md:97`, `README.md:45`). That is not true for the case that occurs in practice. The same applies to a project editor's invitation and to a project-admin invitation once its expiry passes.

**Fix:** Make the list and the uniqueness rule agree. The minimal change is to list every unclaimed invitation and flag the expired ones:
```sql
-- admin_project_people, invitations CTE
WHERE i.project_id = p_project_id
  AND i.claimed_at IS NULL            -- was: private.invitation_is_open(i)
  ...
-- and add to each row:
'expired', (i.expires_at IS NOT NULL AND i.expires_at <= now())
```
Then:
- add `expired: z.boolean()` to `ProjectInvitationRowSchema`;
- update `85-project-people.test.sql` with an expired-row assertion;
- correct both docs to "an unclaimed invitation, expired or not".

The alternative is for `inviteProjectMember` to return the conflicting row's id on 23505, using a scoped `select` on `invitations` by email and scope, so that the UI can offer to delete it.

## Warnings

### WR-01: Host verification and host reassignment are not audited, contrary to the file's claim that the triggers record every write

**File:** `apps/supabase/supabase/schema/511-access-rpcs.sql:15`, `:158-160`

**Issue:** The header says "The triggers record every write, whichever path it takes … the service role or the owner". However, `record_audit` on `public.project_domains` fires only `AFTER INSERT OR DELETE OR UPDATE OF is_primary`. The following updates produce no audit row:
- an UPDATE of `verified_at`, the column that makes a host resolve to the project (306-project-domains.sql:15-16);
- an UPDATE of `project_id`, which moves a host to another project;
- an UPDATE of `host` or `kind`.

All of these are open to the service role and the owner. A host going live, or moving from one tenant to another, is the most security-relevant change to that table, and the log does not record it.

**Fix:** Change the trigger to `AFTER INSERT OR DELETE OR UPDATE ON public.project_domains`. In the function:
- record a `domain.verify` when `OLD.verified_at IS NULL AND NEW.verified_at IS NOT NULL`;
- record a `domain.delete` on the old project plus a `domain.insert` on the new one when `OLD.project_id IS DISTINCT FROM NEW.project_id`.

Add the new action to `admin_audit_log_scope_action_check`. Otherwise, narrow the header comment so it says exactly which writes are recorded.

### WR-02: `grant.claim` is recorded even when no grant was written, and the row cannot be tied to its invitation

**File:** `apps/supabase/supabase/schema/506-invitation-rpcs.sql:1709-1711`, `:1729`

**Issue:**
- **No grant written:** the grant insert is `ON CONFLICT … DO NOTHING`. If the claimer already holds the promised grant (for example, an operator script or another invitation gave it earlier), nothing is inserted. The function still writes a `grant.claim` row, which states that a grant was given.
- **No link to the invitation:** `details` is `v_spec` (scope, target_type, target_id, role) and has no `invitation_id`. The `invitation.insert` and `invitation.delete` rows carry `invitation_id`, so the claim row cannot be joined to the invitation that produced it.

**Fix:** Add `RETURNING id INTO v_grant_id` to the insert, and include `'invitation_id', v_row.id` and `'grant_created', v_grant_id IS NOT NULL` in the audit details. You can also skip the audit row when no grant was created. Add one assertion to `83-audit-scope.test.sql`.

### WR-03: A project editor revoking a grant that is already gone gets `forbidden` rather than `not-found`

**File:** `apps/supabase/supabase/schema/511-access-rpcs.sql:584`, `apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts:1072`

**Issue:** The not-found branch of `admin_revoke_grant` reports P0002 only to holders of `project.manage_editors`. But a project editor is authorised to revoke entity editors' grants, through the `project.edit_entities` arm. If two people revoke concurrently, or a list is stale, the project editor gets 42501, and the writer maps that to `{ type: 'forbidden' }`. A UI would tell an authorised user "you may not", when the real answer is "already removed". Refusing a caller who has no authority over the project with 42501 is correct. Refusing a caller who could have revoked a grant of that kind is not.

**Fix:** In the not-found branch, report P0002 to any caller who holds any arm's permission on the project:
```sql
IF COALESCE(public.user_can('project', p_project_id, 'project.manage_editors'), false)
   OR COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
  RAISE EXCEPTION ... USING ERRCODE = 'P0002';
END IF;
```
Add the project-editor case to `86-revoke-grant.test.sql`.

### WR-04: Every 23514 from project creation is reported as `invalid-locales`

**File:** `apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts:127`, `:1004-1005`

**Issue:** `create_project` → `private.project_create` writes three tables. Not every 23514 that path can raise is the locales CHECK. For example, `project_domains_host_shape_check` (`length(host) <= 253`) is a 23514, and the subdomain trigger does not cover it: it checks the label at up to 63 characters plus the zone, not the total length. Any CHECK added later to `projects` or `app_settings` would also arrive as `invalid-locales`. A UI would then point the user at the wrong field.

**Fix:** Map to `invalid-locales` only when the constraint is `projects_locales_check`. Read `error.details` or `error.message` from PostgREST, which names the constraint. Map any other 23514 to `invalid`. You can also have `project_create` validate the locales up front and raise its own SQLSTATE or OV code.

## Info

### IN-01: The cross-project check in file 64 was narrowed to project A only

**File:** `apps/supabase/supabase/tests/database/64-admin-audit-log.test.sql:166-170`

**Issue:** The assertion used to be "another project's admin reads no row" over the whole table. It is now "no row of project A". It had to be narrowed because the triggers now write project B's own rows. Nothing in 64 now proves that admin B cannot read rows with no project or with only an account. 83 covers the four arms, so this is coverage drift rather than a gap.

**Fix:** Assert `count(*) FILTER (WHERE project_id IS DISTINCT FROM test_id('project_b')) = 0` instead.

### IN-02: Entity-scope `admin` grants are listed but no one can revoke them

**File:** `apps/supabase/supabase/schema/511-access-rpcs.sql:382`, `:604-607`

**Issue:** `admin_project_people` documents and returns "the editor and admin grants on its entities". `admin_revoke_grant` refuses every entity `admin` grant with 42501, whoever calls. The matrix gives such grants no permission (`ELSE ARRAY[]`), so they are inert. A UI would still show a revoke control that always fails.

**Fix:** Either exclude entity `admin` grants from the list, or allow `project.edit_entities` holders to revoke them as dead rows.

### IN-03: `permissions` is typed as free strings

**File:** `packages/app-shared/src/data/schemas/projectAdministration.schema.ts:30`

**Issue:** `z.array(z.string())` lets any value through, although the database returns `grant_permission` enum values. This goes against the strict-schema stance the file states at its top.

**Fix:** Use `z.array(z.enum([...]))` built from the generated `Enums<'grant_permission'>` values.

### IN-04: About 250 lines of `admin_pending_tasks` are duplicated in `admin_pending_tasks_across`

**File:** `apps/supabase/supabase/schema/511-access-rpcs.sql:663-935`

**Issue:** The two bodies differ only in the project set, the election filter and the row wrapper (verified by diff). `87` pins the two equal for one project only. Any future fix to one queue must be repeated by hand in the other.

**Fix:** Consider making `admin_pending_tasks` a thin wrapper over the `_across` body, with a single-element project list and an election argument, in a later phase.

### IN-05: Trigger functions keep EXECUTE for `service_role`

**File:** `apps/supabase/supabase/schema/511-access-rpcs.sql:93`, `:151`, `:207`, `:283`

**Issue:** The four `record_*_audit` functions are revoked from PUBLIC, anon and authenticated, but not from service_role. `private.audit_append` is revoked from all four. This is harmless, because a `RETURNS trigger` function cannot be called directly, but it is inconsistent with the "every right is taken away by name" stance elsewhere in the file.

**Fix:** Add `service_role` to the four REVOKE lists, in the schema and in the migration.

### IN-06: `project.create` rows carry `account_id` that no read arm uses

**File:** `apps/supabase/supabase/schema/511-access-rpcs.sql` (record_project_audit), `apps/supabase/supabase/schema/302-rls.sql:1586-1621`

**Issue:** A `project.create` row sets both `project_id` and `account_id`. It is therefore read through the project arm and is deleted along with the project. The account's admins cannot see from the log that a project was ever created in the account and then deleted. The table comment says the column exists for "a project's creation", which suggests account-level visibility was intended.

**Fix:** If account-level history is wanted, also write an account row with no project for `project.create`. Otherwise, reword the column comment.

---

_Reviewed: 2026-12-14_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: deep_
