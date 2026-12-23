---
phase: 266-authority-queue-and-audit-rpcs
plan: 05
subsystem: frontend-adapter
tags: [admin-writer, supabase-adapter, zod, invitations, project-scoping, tenancy]
requires:
  - phase: 266-02
    provides: "get_user_projects, admin_project_people, admin_revoke_grant, OV106, regenerated types"
  - phase: 266-03
    provides: "admin_pending_tasks_across and its generated (all-required) argument type"
provides:
  - "@openvaa/app-shared projectAdministration.schema.ts: UserProjectsSchema, ProjectPeoplePageSchema, PendingTasksAcrossPageSchema, ProjectInvitationReplySchema (strict), QueueRowSchema exported"
  - "SupabaseAdminWriter: createProject, setProjectStatus, listMyProjects, listProjectPeople, revokeGrant, listPendingTasksAcross, inviteProjectMember, deleteInvitation with typed outcomes"
  - "ADMIN_RPC_CODES: OV101, OV102, OV103, OV106, 23514"
  - "'invitations' in ProjectScopedTable and PROJECT_SCOPED_TABLES; seven new rpc dispositions in the scoped-query guard"
affects: [266-06, 266-07, 265]
tech-stack:
  added: []
  patterns:
    - "Pattern 4 (SQLSTATE to typed outcome) for every new method; cross-project methods never read this.projectId, asserted by a 'no adapter project in the arguments' test"
    - "address shape and placeholder rule mirrored from SQL in one helper, refused before any call"
key-files:
  created:
    - packages/app-shared/src/data/schemas/projectAdministration.schema.ts
    - packages/app-shared/src/data/schemas/projectAdministration.schema.test.ts
  modified:
    - packages/app-shared/src/data/schemas/nominationReview.schema.ts
    - packages/app-shared/src/data/schemas/index.ts
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.type.ts
    - scripts/assert-project-scoped-queries.mjs
key-decisions:
  - "listProjectPeople takes scope 'project' | 'entity' only (the two the function accepts besides NULL); P0002 from it falls to failure, as the plan's outcome table lists no not-found arm"
  - "set_project_status, create_project, get_user_projects and admin_pending_tasks_across are dispositioned scoped-by-identity; admin_project_people, admin_revoke_grant and create_invitations require p_project_id"
requirements-completed: [ACC-06, ACC-07]
duration: 30min
completed: 2026-12-13
---

# Phase 266 Plan 05: Admin Writer for Tenancy and Access RPCs Summary

**`SupabaseAdminWriter` gains eight typed methods, one per tenancy and access RPC plus a checked project-member invitation and an open-invitation delete through `scopedFrom('invitations')`. Each maps every SQLSTATE the database raises (OV101, OV102, OV103, OV106, 23505, 23514, 42501, P0002 and 22023) to its own outcome arm. Each reply is parsed by a strict schema from `@openvaa/app-shared`.**

## Performance

- **Duration:** about 30 min
- **Started:** 2026-12-13T22:37Z (plan start `240fd3519`)
- **Completed:** 2026-12-13T23:07Z
- **Tasks:** 3, one commit each
- **Files modified:** 8

## Operator round

Every item is at its ★, and no alternative was applied. A9 holds: there are no user-facing strings and no locale files. P2 holds: the per-project methods act on the adapter's project, and the cross-project methods never read it.

## Methods as built

| Method | Call | Outcome arms |
|---|---|---|
| `createProject({ accountId, name, defaultLocale, locales?, subdomain? })` | `create_project`. The two optional keys are sent only when given. | `ok {projectId}` · `forbidden` (42501) · `not-found` (P0002) · `invalid` (22023) · `invalid-label` (OV101) · `reserved-label` (OV102) · `no-tenant-zone` (OV103) · `host-taken` (23505) · `invalid-locales` (23514) · `failure`, also for a reply that is not a string |
| `setProjectStatus(projectId, status: ProjectStatus)` | `set_project_status { p_project_id: projectId, p_status }` | `ok` · `forbidden` · `not-found` · `invalid` · `failure` |
| `listMyProjects()` | `get_user_projects`, with no argument | `ok {projects: UserProject[]}` · `failure` |
| `listProjectPeople({ scope?: 'project' \| 'entity', page })` | `admin_project_people { p_project_id: this.projectId, p_scope?, p_offset, p_limit: PROJECT_PEOPLE_PAGE_SIZE (50) }` | `ok {people}` · `forbidden` · `invalid` · `failure` |
| `revokeGrant(grantId)` | `admin_revoke_grant { p_project_id: this.projectId, p_grant_id }` | `ok` · `forbidden` · `not-found` · `invalid` · `own-authority` (OV106) · `failure` |
| `listPendingTasksAcross({ projectIds?, kind?, search?, page })` | `admin_pending_tasks_across`. `p_project_ids`, `p_kind` and `p_search` are sent as an explicit `null` when absent, each with a `// reason:` cast. `p_offset` is `(page-1)*50` and `p_limit` is 50. | `ok {page}` · `invalid` (22023) · `failure` |
| `inviteProjectMember(role: 'editor' \| 'admin', email, expiresAt?)` | `create_invitations { p_project_id: this.projectId, p_invitations: [{ scope: 'project', role, email, expires_at? }], p_confirm_entity: false }` | `ok {invitationId}` · `duplicate` (23505) · `forbidden` · `invalid`, also returned before any call for an address that fails the check · `failure`, also for a reply of two items or with an extra key |
| `deleteInvitation(invitationId)` | `scopedFrom('invitations').delete().eq('id', …).is('claimed_at', null).select('id')` | `ok` (one row) · `not-deleted` (none) · `failure` |

- **Address check:** `isInvitableAddress` is a module-level helper. It mirrors `admin_create_invitation`'s pattern `^[^@\s]+@[^@\s]+\.[^@\s]+$` and `private.is_placeholder_email`. Its input is trimmed and lower-cased first.
- **Logging:** every failure is logged by the call name and the SQLSTATE, or by the refused schema paths. No argument value is logged.
- **Audit:** no method writes an audit row. The database triggers record invitation writes.

## Red records

- **Task 1:** `projectAdministration.schema.test.ts` failed before the module existed. The import of `./projectAdministration.schema` did not resolve, so 1 file failed and no tests ran. With the module in place, app-shared shows 22 files and 371 tests green.
- **Task 2:** 30 new tests failed before the methods existed, each with `TypeError: writer.createProject is not a function` or the same error for another method. After the methods were added, 82 of 82 passed.
- **Task 3:** 14 new tests failed (`writer.inviteProjectMember` / `writer.deleteInvitation is not a function`). After the methods were added, 96 of 96 passed.

## Negative control (adapter map)

I removed the `ownAuthority` line from `revokeGrant`. One test failed: `revokeGrant > answers OV106 as own-authority`, with expected `own-authority` and received `failure`. The other 81 passed. I then restored the file from a copy, and 82 of 82 passed again.

## Gate results (last commit)

- `yarn workspace @openvaa/app-shared test:unit`: 22 files and 371 tests passed.
- `yarn workspace @openvaa/frontend vitest run supabaseAdminWriter.test`: 96 tests passed, 44 of them new.
- `yarn workspace @openvaa/dev-seed vitest run projectScopingGate`: 121 tests passed. The spec does not pin the lists' contents or lengths, so it is unchanged.
- `yarn assert:project-scoped-queries`: 0 violations, and the self-test matched. `yarn assert:adapter-casts`: 0 violations. `yarn assert:comment-hygiene`: 0 violations.
- `yarn lint:check`, `yarn format:check` and `yarn typecheck`: each exited 0.
- `yarn test:unit`: the only failure is `labelWrap.test.ts > the label wrap rule > is not copied into any component as a utility beside label`, which is the base's known red. Frontend: 1 failed, 12412 passed. The base had 12368 passed, so the difference is the 44 new adapter tests.
- `git diff --stat 240fd3519 -- supabaseAdapter.ts dataProvider.ts hooks.server.ts` is empty, so no Phase 265 file changed. Of `supabaseAdapter.type.ts`, only the `ProjectScopedTable` union changed.
- The `nominationReview.schema.ts` diff contains only the `export` keyword and its TSDoc line.
- I re-read every comment and TSDoc this plan added against CLAUDE.md § Comment Hygiene and the checklist. None holds history, a plan id or a note to the reviewer. While checking them against the SQL, I corrected four outcome descriptions in Task 3's commit: `invalid-locales` is the `projects_locales_check` CHECK; `set_project_status`'s `not-found` is told only to a global-scope holder; and `duplicate` is any unclaimed project invitation of the address, whatever its role, per `invitations_email_target_key`.

## Notes for Phase 265

- **(RES-06)** The four cross-project methods (`createProject`, `setProjectStatus`, `listMyProjects` and `listPendingTasksAcross`) need no project and never read `this.projectId`. The adapter still cannot be constructed without one today.
- **The comment in `apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.ts` near line 114 must lose its count.** It says the builder's row type is "the UNION of all fourteen scoped tables". `'invitations'` makes the count fifteen. This plan does not edit that file, which belongs to Phase 265.

## For the rebase onto `origin/akita-ship-wip`

- The new `ADMIN_RPC_CODES` keys fold into the base's `utils/refusalCodes.ts` (`REFUSAL_CODES`, `isRefusal`). The keys are `invalidLabel` (OV101), `reservedLabel` (OV102), `noTenantZone` (OV103), `ownAuthority` (OV106) and `invalidLocales` (23514).
- `PROJECT_SCOPED_RPCS` in the guard already lists `get_caller_account_state` twice. That predates this plan and was left as it is.

## Task Commits

1. **Task 1: reply schemas.** `26e83119b` (feat, [package])
2. **Task 2: six methods, the code map and the guard dispositions.** `b526472c2` (feat)
3. **Task 3: inviteProjectMember, deleteInvitation, and `invitations` as a scoped table.** `ff0623cef` (feat). `packages/dev-seed` was not changed, so the commit carries no `[package]` tag.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Docs accuracy] Three outcome TSDocs from Task 2 were corrected in Task 3's commit**
- **Found during:** the Task 3 comment review against the SQL.
- **Issue:** the Task 2 wording described 23514 as an "unsupported locale", `set_project_status`'s `not-found` as told to "a caller whose authority reaches it", and the plan's `duplicate` as "the same role".
- **Fix:** each description now states what the database actually checks. See the gate results above.
- **Commit:** `ff0623cef`

**2. Test-design choices within the plan's behaviour lists, not deviations:**
- `setProjectStatus`'s `failure` case uses OV106, a code that function never raises.
- The extra-key log tests seed a sentinel value and assert that it is absent from the captured records.
- The invalid-address cases include a blank address.

## Known Stubs

None.

## Deferred Issues

None.

## Threat Flags

None beyond the plan's register.
- T-266-41 is pinned by the log assertions.
- T-266-42 is pinned by the strict schemas and their extra-key tests.
- T-266-43 is pinned by the `JSON.stringify` "no adapter project" assertions.
- T-266-44 is covered by `scopedFrom` plus the mirrored lists.
- T-266-45 is pinned by the invalid-address tests, which assert that `rpc` was not called.

## Self-Check: PASSED

- FOUND: packages/app-shared/src/data/schemas/projectAdministration.schema.ts
- FOUND: packages/app-shared/src/data/schemas/projectAdministration.schema.test.ts
- FOUND: 26e83119b, b526472c2, ff0623cef
