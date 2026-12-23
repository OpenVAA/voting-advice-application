---
phase: 266-authority-queue-and-audit-rpcs
verified: 2026-12-14T00:26:11Z
status: passed
score: 5/5 roadmap success criteria verified (7/7 requirements satisfied)
overrides_applied: 0
operator_narrowings:
  - requirement: ACC-02
    item: "266-OPERATOR-ROUND.md Q2 (star)"
    effect: "A project admin sees every project-scope grant (other admins included) but not an open invitation promising a project admin's grant; that follows the invitation read map (account.manage_admins). Accepted operator decision, not a gap."
  - requirement: ACC-06
    item: "266-OPERATOR-ROUND.md A7 (star)"
    effect: "project_for_host (added by TEN) has no admin-writer method; it is the frontend server's host lookup and left to Phase 265. Accepted operator decision, not a gap."
---

# Phase 266: Authority, Queue and Audit RPCs Verification Report

**Phase Goal:** A downstream multi-project admin UI has every database call it needs (who reaches what, who is in a project, revoking, one combined task page) and every such action is audited, under today's authority maps.
**Verified:** 2026-12-14T00:26:11Z
**Status:** passed
**Re-verification:** No (initial verification)

## Goal Achievement

### Observable Truths (roadmap success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | A signed-in user lists the projects their grants reach with role and permission set; a caller who may manage a project's people lists its grants and open invitations under the invitation read map; anyone else is refused | VERIFIED | `public.get_user_projects()` and `public.admin_project_people(...)` in `schema/511-access-rpcs.sql` (and migration 00031). People list gated on `project.manage_editors` (42501 otherwise; P0002 only to a global holder); invitation filter mirrors the 305 read map (project-admin promise only with `account.manage_admins`). pgTAP `84-user-projects` (permissions pinned equal to `user_can`) and `85-project-people` pass in my run. Q2 narrowing recorded. |
| 2 | A project admin revokes project-editor and entity-editor grants but not a project admin's; account/global admins also revoke project admins; no caller revokes the grant that authorises the call; each refusal pinned by pgTAP | VERIFIED | `public.admin_revoke_grant` mirrors `admin_insert_invitations`; OV106 re-asks `user_can` after the DELETE and rolls back. `86-revoke-grant.test.sql` pins: project admin vs another project admin 42501; account admin and global admin revoke a project admin; account/global grants P0002; project editor revoking own sole editor grant OV106; refused grants still present; grant.revoke row per allowed revoke. Passes in my run. |
| 3 | One page of pending tasks across all reached projects or a given list, each row naming its project, ordered and paged by one query; a project lacking `project.edit_entities` contributes no rows | VERIFIED | `public.admin_pending_tasks_across` computes the working set with `user_can(..., 'project.edit_entities')`, one ordered/paged query, rows `{project_id, task}`. `87-pending-tasks-across.test.sql` (equality with per-project `admin_pending_tasks`, project editor sees only own project, candidate empty page) passes. |
| 4 | The audit log records grant claims/revocations, invitation creation/deletion, project creation/status, domain changes, settings and customization writes, including account/global-scope actions with no project; pgTAP checks a row per action | VERIFIED | `private.audit_append`, four `record_audit` triggers (projects, project_domains, invitations, app_settings), `grant.claim` in `claim_invitations`, `grant.revoke` in revoke. `83-audit-scope.test.sql` has one assertion per action (project.create, project.status, domain.insert/primary/delete, invitation.insert/delete, grant.claim, settings.write, customization.write) plus rows with neither project nor account and with only an account; 86 covers grant.revoke. Operator scripts write `grant.assign` (Q1 star). Live DB confirms the rows are written under E2E traffic. |
| 5 | `SupabaseAdminWriter` has a typed method per TEN and ACC RPC with unit tests and typed refusals for each OV code; typed methods to invite a project editor/admin and delete an open invitation; phase closes on a green full E2E run | VERIFIED | `supabaseAdminWriter.ts` 977-1170: `createProject` (OV101/102/103, 23505, 23514), `setProjectStatus`, `listMyProjects`, `listProjectPeople`, `revokeGrant` (OV106 -> `own-authority`), `listPendingTasksAcross`, `inviteProjectMember` (via `create_invitations`), `deleteInvitation`. OV104/OV105 are raised by table triggers, not by any TEN/ACC RPC. Unit tests: 96 passed; live integration test (9 tests) passed against the running stack in my run. `tests/e2e-runs/266-full`: 1034 expected, 0 unexpected, 0 flaky, 0 skipped, wrapper exit 0, at `487fa2765` (HEAD differs only in planning docs). A7 narrowing recorded. |

**Score:** 5/5 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `apps/supabase/supabase/schema/511-access-rpcs.sql` | audit writer, triggers, 4 RPCs | VERIFIED | 944 lines, substantive bodies |
| `apps/supabase/supabase/migrations/00031_authority_queue_and_audit.sql` | migration + manifest entry | VERIFIED | `yarn assert:migrations-frozen`: 31 migrations match manifest |
| `schema/110-admin-audit-log.sql`, `302-rls.sql`, `506-invitation-rpcs.sql` | widened log, four-arm policy, claim row | VERIFIED | pgTAP 64/83 green |
| pgTAP 83-87 | refusal and audit proofs | VERIFIED | all pass |
| `supabaseAdminWriter.ts` + `.test.ts` + `.integration.test.ts` | typed methods and tests | VERIFIED | wired to live RPCs (integration green) |
| `packages/app-shared/src/data/schemas/projectAdministration.schema.ts` | reply schemas | VERIFIED | used by `listMyProjects`, `listProjectPeople`, `listPendingTasksAcross` |
| `infra/scripts/grant-*.sql`, `check-bootstrap.sh` | `grant.assign` rows | VERIFIED | probe-guarded `private.audit_append` call, asserted in check 11/12 |
| `packages/supabase-types/src/database.ts` | regenerated types | VERIFIED | RPC names type-check in the writer |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| `SupabaseAdminWriter` methods | `get_user_projects`, `admin_project_people`, `admin_revoke_grant`, `admin_pending_tasks_across`, `create_project`, `set_project_status`, `create_invitations` | `supabase.rpc(...)` + zod parse | WIRED (live integration test 9/9) |
| `deleteInvitation` | `public.invitations` DELETE | `scopedFrom('invitations')` under RLS | WIRED |
| Table writes | `admin_audit_log` | `record_audit` AFTER triggers -> `private.audit_append` | WIRED (rows observed in live DB) |
| `claim_invitations` / `admin_revoke_grant` | `admin_audit_log` | `PERFORM private.audit_append` | WIRED |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| pgTAP suite | `cd apps/supabase && supabase test db` | 95 files, 4431 tests; 83-87, 07, 25, 64, 72 ok; 66 #56 and 67 #78 failed (see Anti-Patterns) | PASS for phase files |
| 66 and 67 with residual E2E audit rows removed | `BEGIN; CREATE EXTENSION pgtap; DELETE FROM admin_audit_log; <file>` (rolled back) | 56/56 and 103/103 ok | PASS |
| Admin-writer unit tests | `npx vitest run src/lib/api/adapters/supabase/adminWriter` | 96 passed, 9 skipped (integration) | PASS |
| Admin-writer live integration | same file with `SUPABASE_URL` set, `ADMIN_WRITER_INTEGRATION_REQUIRED=1` | 9/9 passed (self-cleaning) | PASS |
| SQL lint | `yarn db:lint:sql` | exit 0; 0 errors; 3 pre-existing FK-index warnings unrelated to this phase | PASS |

### Probe Execution

No probe declared by the phase. E2E was not re-run (instructed); the record was read from `results.json`:

| Run | Expected | Unexpected | Flaky | Void marker |
|-----|----------|-----------|-------|-------------|
| 266-full | 1034 | 0 | 0 | none |
| 9 targeted runs + 266-full-consent-free | all expected | 0 | 0 | none |

Baseline 264-full 1034; delta 0.

### Requirements Coverage

| Requirement | Source Plan | Status | Evidence |
|-------------|-------------|--------|----------|
| ACC-01 | 266-02 | SATISFIED | `get_user_projects`, pgTAP 84, `listMyProjects` |
| ACC-02 | 266-02 | SATISFIED (Q2 narrowing) | `admin_project_people`, pgTAP 85; open project-admin invitations hidden from a project admin by the operator's Q2 star |
| ACC-03 | 266-02 | SATISFIED | `admin_revoke_grant`, OV106, pgTAP 86 |
| ACC-04 | 266-03 | SATISFIED | `admin_pending_tasks_across`, pgTAP 87 |
| ACC-05 | 266-01, 266-04 | SATISFIED | triggers + claim/revoke rows, pgTAP 83/86, operator `grant.assign` |
| ACC-06 | 266-05, 266-06 | SATISFIED (A7 narrowing) | typed methods for `create_project`, `set_project_status` and all ACC RPCs; `project_for_host` left to Phase 265 by A7 star |
| ACC-07 | 266-05, 266-06 | SATISFIED | `inviteProjectMember`, `deleteInvitation`, unit + integration tests |

All seven IDs are claimed by plans; REQUIREMENTS.md maps no other ID to Phase 266. No orphans.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `tests/database/66-admin-entity-writes.test.sql` | ~880 (#56) | whole-table audit scan, not scoped to the fixture | Warning | Fails on a database that E2E runs have written to (residual `answers.write`/`nomination.*` rows whose `fields` hold question ids). The rows are written by pre-existing entity actions, not by this phase; passes 56/56 with residue removed. |
| `tests/database/67-admin-contestant-reads.test.sql` | 1482 (#78) | whole-table `link.%` count | Warning | Same cause (4 residual `link.copy` rows from the Edge Function under E2E). Not touched by this phase; passes 103/103 with residue removed. |
| `tests/database/64-admin-audit-log.test.sql` | header | stale comment (rows only through `private.audit_record`) | Info | Already carried forward in 266-07-SUMMARY. |

No TBD/FIXME/XXX/TODO/HACK markers and no planning-reference comments in any file the phase touched.

### Human Verification Required

None. The phase ships database and adapter work only; no UI surface is added.

### Gaps Summary

No gaps. Every roadmap criterion is observable in the code and proven by tests I ran (pgTAP 83-87, unit and live integration tests) plus the recorded green full E2E run. The two pgTAP failures in a run against the current, E2E-polluted local database are non-hermetic whole-table assertions in pre-existing files, independent of this phase's code; they pass on a clean audit table. A follow-up worth making is to scope 66 #56 and 67 #78 to the fixture project so `supabase test db` is green without a reset after E2E.

---

_Verified: 2026-12-14T00:26:11Z_
_Verifier: Claude (gsd-verifier)_
