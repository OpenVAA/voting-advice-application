---
phase: 266-authority-queue-and-audit-rpcs
fixed_at: 2026-12-14T07:30:00Z
review_path: .planning/workstreams/multi-tenant/phases/266-authority-queue-and-audit-rpcs/266-REVIEW.md
iteration: 1
findings_in_scope: 11
fixed: 10
skipped: 0
deferred: 1
status: all_fixed
---

# Phase 266: Code Review Fix Report

**Fixed at:** 2026-12-14
**Source review:** `266-REVIEW.md`
**Iteration:** 1
**Scope:** all findings (CR, WR, IN), as the operator asked.

**Summary:**
- Findings in scope: 11
- Fixed: 10
- Deferred as decided: 1 (IN-04. The refactor is deferred, and the coverage the finding asked for is added.)
- Skipped: 0

Every schema change is made in both `apps/supabase/supabase/schema/*.sql` and migration `00031_authority_queue_and_audit.sql`. Each changed function body is byte-identical in the two places, which was checked by script. The migration's sha256 in `migrations.manifest.json` is refreshed in the same commit as each change. No change touches the generated types: `yarn db:types` leaves `packages/supabase-types` unchanged.

Every new assertion was run red against the code before the fix, and then green. Each security or audit property also has a negative control, listed per finding below.

## Fixed Issues

### CR-01: An expired, unclaimed invitation blocks a re-invite and cannot be found

**Commit:** 66e0e15c8 `[db] [package]`
**Files:** `511-access-rpcs.sql`, `00031`, manifest, `85-project-people.test.sql`, `projectAdministration.schema.ts` and its test, `supabaseAdminWriter.ts`, `supabaseAdminWriter.integration.test.ts`, `apps/frontend/src/lib/api/README.md`, the Admin App developer guide, and the database skill (`SKILL.md`, `schema-reference.md`).

**Applied fix:**
- `admin_project_people` now lists every unclaimed invitation (`claimed_at IS NULL`), still under the invitation read map.
- Each row carries `expired`, which is `expires_at IS NOT NULL AND expires_at <= now()`.
- `ProjectInvitationRowSchema` gains `expired: z.boolean()`.
- The docs and the writer's TSDoc say "an unclaimed invitation, expired or not". This covers `duplicate` on both invite methods, the 23505 code comment and `deleteInvitation`.

**Tests:**
- pgTAP 85: the fixture's expired row is now listed for every reader. Only that row is flagged `expired: true`, totals go from 4 to 5, and each row has nine keys. Six assertions were red before the fix.
- Unit test: an expired row is accepted, and a row without `expired` is refused.
- The live integration test asserts `expired: false` on a fresh invitation.

### WR-01: Host verification and host moves were not audited

**Commit:** 67509d58c `[db]`

**Applied fix:**
- `record_audit` on `project_domains` now fires on every UPDATE.
- An UPDATE that changes `project_id`, `host` or `kind` is recorded as `domain.delete` on the old row's project plus `domain.insert` on the new row's project.
  - **Choice:** two rows with the existing actions, rather than one `domain.move` row. Each row is read under the existing project arm of the four-arm policy, so both projects see the host leave or arrive, and no fifth arm or cross-project row is needed.
- Any other UPDATE records the following, in this order:
  - `domain.verify` when `verified_at` changes from NULL to a time;
  - `domain.unverify` when it changes from a time back to NULL, which also stops the host resolving;
  - `domain.primary` when `is_primary` changes from false to true, as before.
- `domain.verify` and `domain.unverify` are added to `admin_audit_log_scope_action_check`, which now has fourteen actions.
- The 511 header now says that each trigger names which writes it records.

**Tests:** pgTAP 83 covers verify, unverify, and a move recorded as a delete on project A plus an insert on project B with `is_primary` true. Each also checks that no other row is written. Six assertions were red before the fix.
**Negative control:** changing one verification time to another writes no row.

### WR-02: `grant.claim` was recorded with no grant written, and had no invitation link

**Commit:** d89e918bd `[db]`

**Applied fix:**
- `claim_invitations` uses `RETURNING id INTO v_grant_id`, and `v_grant_id` is reset for each row.
- The audit row is written only when a grant was written.
- Its `details` add `invitation_id` and `grant_id` to the promised grant's four columns.

**Deviation from the brief:** `grant_id` is recorded instead of a `grant_created` boolean. Because the row is skipped when no grant was written, `grant_created` would always be true. `grant_id` joins the row to the grant, and `invitation_id` joins it to the `invitation.*` rows.

**Tests:** pgTAP 83:
- The claim row names the invitation and the grant.
- A second invitation for a grant the user already holds is claimed and writes no `grant.claim` row. This was red before the fix, and is the negative control.

### WR-03: A project editor got `forbidden` for a grant that was already gone

**Commit:** 5e5d05cb0 `[db]`

**Applied fix:** The not-found branch now answers P0002 to anyone who holds any revoking arm's permission: `project.edit_entities` or `project.manage_editors` on the project, or `account.manage_admins` on its account. Everyone else still gets 42501. The writer's TSDoc and the skill are updated to match.

**Tests:** pgTAP 86: a project editor naming a grant that does not exist gets P0002. This was red before the fix.
**Negative control:** a candidate naming a grant that does not exist still gets 42501.

### WR-04: Every 23514 from project creation was reported as `invalid-locales`

**Commit:** 1fe4ec79d

**Applied fix:**
- `createProject` maps 23514 to `invalid-locales` only when the PostgREST `message` or `details` names `"projects_locales_check"`. Any other 23514 maps to `invalid`.
- The code constant is renamed to `checkViolation`.
- The outcome table in the API README is updated.

**Tests:** Unit tests cover the locales check (`invalid-locales`), the host shape check (`invalid`) and an unnamed constraint (`invalid`). The latter two were red before the fix. Against the live stack, the integration test still gets `invalid-locales` when the default locale is not in the locales.

### IN-01: The cross-project check in 64 was narrowed to project A only

**Commit:** 84ffd6077 `[db]`

**Applied fix:**
- Project B's admin is now asserted to read no row whose `project_id IS DISTINCT FROM project_b`.
- A global admin reading the same filter is the control that such rows exist.
- The stale header of 64 is corrected: an entity row is written only through `audit_record` and `audit_record_as`, and the rows without an entity are covered in 83.

**Negative control:** Under a policy temporarily changed to leak account rows, the new assertion fails (have 4, want 0). The old project-A-only assertion did not catch this. The policy was restored, and the full suite later ran on a fresh reset.

### IN-02: Entity-scope `admin` grants were listed, though no one can revoke them

**Commit:** 8d25bd837 `[db]`

**Applied fix:** The entity arm of the grant list in `admin_project_people` takes only `editor` grants.

**Tests:** pgTAP 85 adds an entity admin of `candidate_a` and asserts that it is not listed. Totals and paging are unchanged. These were red before the fix: seven failures, from the extra row.

### IN-03: `permissions` was typed as free strings

**Commit:** b9faf6dc4 `[package]`

**Applied fix:**
- `GRANT_PERMISSIONS` holds the 23 members of `grant_permission` in the enum's order, and `GrantPermission` is its type. Both are exported from `@openvaa/app-shared`.
- `permissions` is `z.array(z.enum(GRANT_PERMISSIONS))`.
- `@openvaa/app-shared` does not depend on `@openvaa/supabase-types`, so a frontend unit test keeps the list equal to the generated `Constants.public.Enums.grant_permission`. The test checks both directions at the type level, and checks order at run time.

**Tests:** The schema test rejects an unknown permission. This was red before the fix.

### IN-05: The trigger functions kept EXECUTE for `service_role`

**Commit:** b1e18885a `[db]`

**Applied fix:** `service_role` is added to the REVOKE of all four `record_*_audit` functions.

**Tests:**
- pgTAP 83: anon, authenticated and service_role cannot execute any of the four functions. The service_role checks were red before the fix.
- Checked by hand: a service-role UPDATE of `app_settings` still writes its `settings.write` row.

### IN-06: `project.create` rows were invisible to account admins once the project was gone

**Commits:** 6b41075c9 `[db]`, 035304231

**Applied fix:**
- `record_project_audit` writes a second `project.create` row. It has no project, has the account, and carries `{project_id}` in `details`.
- The row is read under the existing account arm, so it does not conflict with the read-policy design, and it survives the project's deletion.
- The `account_id` column comment and the skill now say which rows carry the account.
- The admin-writer integration test's header now says that its runs leave that account row for each project they create. The log is append-only and allows no delete.

**Tests:** pgTAP 83:
- `create_project` writes both rows.
- After the cascade, the account's row remains, and the account admin reads it. Both were red before the fix.
- **Negative control:** a project admin in the same account does not read it.

### Extra: E2E leftovers turned pgTAP 66 and 67 red

**Commit:** a229ed7da `[db]`

The two whole-table audit checks, 66's "every audit field is a column name" and 67's "a link request writes no audit row", now read only the rows of the two fixture projects. Those are the only rows the two files write. The suite therefore stays green on a database that an E2E run has used.

## Deferred

### IN-04: About 250 lines of `admin_pending_tasks` are duplicated in `admin_pending_tasks_across`

**Commit:** b6a3b859e `[db]`, coverage only.

**Decision (operator):** The refactor that would make `admin_pending_tasks` a thin wrapper is deferred. It would re-issue `admin_pending_tasks`, which `origin/akita-ship-wip` rewrites.

**Added instead:** pgTAP 87 now also checks a call that names projects A and B together. For every kind, with and without the search term, the rows of each project in the combined reply must equal that project's own `admin_pending_tasks` queue in order, and the total must be the sum of the two. That adds 10 assertions. They were shown red with the expected sides swapped.

## Gates

| Gate | Result |
| --- | --- |
| `yarn db:reset` and then the full pgTAP suite | PASS: 95 files, 4470 tests |
| `yarn check:schema-equivalence` | EQUAL |
| `yarn assert:migrations-frozen` | 31 migrations match the manifest |
| `yarn db:lint:sql` | exit 0: 0 errors, and 3 warnings for foreign keys without indexes, none on a table this phase changed |
| `yarn db:types` | no diff |
| `yarn lint:check` | exit 0 |
| `yarn format:check` | exit 0 |
| `yarn typecheck` | exit 0 |
| `yarn test:unit` | only the known base failure `labelWrap.test.ts` |
| admin-writer integration test against the live stack | 9 of 9 |
| `bash infra/scripts/check-bootstrap.sh` | pass, because the bootstrap creates a project and IN-06 now writes an account row |

E2E was not run. The orchestrator runs it.

---

_Fixed: 2026-12-14_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_

## Targeted E2E after the fixes

Run after `yarn db:reset` on `1d3ed0d0c`, one `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/266fix-<project> --no-db-reset --no-watch --project <project>` per project. Every run exited 0 with no `VOID-host-suspend.txt`; every count equals `266-full` (delta 0, no title changes).

| Project | Passed | 266-full |
|---|---|---|
| invitation-contract | 16 | 16 |
| admin-account-flows | 25 | 25 |
| contestant-email-registration | 17 | 17 |
| contestant-code-registration | 6 | 6 |
| admin-contestants | 47 | 47 |
| admin-nomination-review | 47 | 47 |
| candidate-mail | 3 | 3 |
| storage-cleanup | 3 | 3 |
| voter-journey | 3 | 3 |
| invitation-landing | 8 | 8 |
| contestant-identity-provider | 48 | 48 |
| bank-auth | 14 | 14 |

The `contestant-identity-provider` run also ran its dependency chain (the contestant, permutation and voter projects), all passing with no failed or skipped test.
