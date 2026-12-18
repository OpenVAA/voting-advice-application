---
phase: 266-authority-queue-and-audit-rpcs
plan: 02
subsystem: database
tags: [access-rpcs, grants, invitations, audit-log, pgtap, supabase, migration]
requires:
  - phase: 266-01
    provides: "private.audit_append, the grant.revoke action on rows without an entity, migration 00031, 511-access-rpcs.sql"
provides:
  - "public.get_user_projects() -> jsonb, the projects the caller reaches with role and user_can-equal permissions"
  - "public.admin_project_people(uuid, grant_scope_type, integer, integer) -> jsonb, a project's own grants and open invitations"
  - "public.admin_revoke_grant(uuid, uuid) -> void, under the invitation insert map, OV106 self rule, grant.revoke row"
  - "refusal code OV106"
affects: [266-03, 266-05, 266-06, 266-07]
tech-stack:
  added: []
  patterns:
    - "set-based permission union pinned equal to user_can per identity in pgTAP"
    - "self rule asked after the delete (a STABLE user_can sees the VOLATILE caller's earlier delete), proven under a matrix replaced inside the test transaction"
key-files:
  created:
    - apps/supabase/supabase/tests/database/84-user-projects.test.sql
    - apps/supabase/supabase/tests/database/85-project-people.test.sql
    - apps/supabase/supabase/tests/database/86-revoke-grant.test.sql
  modified:
    - apps/supabase/supabase/schema/511-access-rpcs.sql
    - apps/supabase/supabase/migrations/00031_authority_queue_and_audit.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/07-rpc-security.test.sql
    - packages/supabase-types/src/database.ts
    - .claude/skills/database/SKILL.md
    - .claude/skills/database/schema-reference.md
key-decisions:
  - "A6 held: the post-delete user_can re-check sees the delete, so the private.user_can_without_grant fallback was not needed"
  - "admin_project_people lists invitations under all three arms of the read map (entity arm with project.read_entities), not only the project-admin arm"
requirements-completed: [ACC-01, ACC-02, ACC-03, ACC-05]
duration: 23min
completed: 2026-12-13
---

# Phase 266 Plan 02: Access RPCs Summary

**Three `authenticated`-only definer RPCs in `511-access-rpcs.sql`: `get_user_projects` returns the projects the caller reaches, each with its widest grant and the permissions `user_can` grants there (pgTAP pins the two equal for each identity). `admin_project_people` returns a project's own grants and its open invitations, gated on `project.manage_editors`. `admin_revoke_grant` removes a grant under the invitation insert map, refuses with the new code `OV106` a caller whose own grant is what authorises the revocation, and writes `grant.revoke`.**

## Performance

- **Duration:** about 23 min
- **Started:** 2026-12-13T21:48Z (plan start `4a7f5fbbb`)
- **Completed:** 2026-12-13T22:11Z
- **Tasks:** 3. Tasks 1 and 2 each made one commit. Task 3 made none, because the regenerated types matched the committed file.
- **Files modified:** 10

## Operator round

Every item is at its ★, and no change was applied for a non-★ box:
- **Q2:** a project admin does not see an open project-admin invitation. Account and global admins do.
- **Q3:** the gate is `project.manage_editors`.
- **A4:** filtering and paging.
- **A5:** grants that reach the project from above are not listed.
- **A8:** one new code, `OV106`.

**A6** (informational) **held.** The `OV106` assertion was green on the first run of the real function, so the `private.user_can_without_grant` fallback was not built.

## Contracts as built

All three functions use `SET search_path = ''` and schema-qualified names, take the caller from `(SELECT auth.uid())`, and revoke EXECUTE from PUBLIC, anon and service_role before granting it to authenticated. The probe prints `f|f|f|f` for anon on all three and for service_role on `admin_revoke_grant`. None of them is `RETURNS TABLE`.

**`public.get_user_projects() RETURNS jsonb`**: `LANGUAGE sql STABLE SECURITY DEFINER`.
- **Reply:** `[]`, or an array ordered by `name`, then `project_id`, of entries `{ project_id, account_id, name, status, default_locale, role: { scope, role }, permissions: [grant_permission…] }`.
- **Reach:** `private.grant_reaches_project(g.scope, g.target_type, g.target_id, p.id)`, joined over `public.projects`.
- **Role:** the widest reaching grant. Scopes rank global (0), account (1), project (2), entity (3), and admin (0) ranks above editor (1). The ranks are explicit `CASE` expressions, not the enum order.
- **Permissions:** the `DISTINCT` union in enum order.
  - A global, account or project grant contributes `grant_role_permissions(scope, role, NULL)`.
  - An entity grant contributes `{project.read_structure}` only when `grant_role_permissions(scope, role, target_type)` holds that verb, and `{}` otherwise.
- Archived and suspended projects are listed.

**`public.admin_project_people(p_project_id uuid, p_scope public.grant_scope_type DEFAULT NULL, p_offset integer DEFAULT 0, p_limit integer DEFAULT 50) RETURNS jsonb`**: `plpgsql STABLE SECURITY DEFINER`.
- **Reply:** `{ grants: { rows, total }, invitations: { rows, total } }`.
  - A grant row is `grant_id, user_id, email, scope, role, target_type, target_id, created_at`. Rows are ordered project before entity, admin before editor, then by `created_at` and `id`. `email` is NULL when `private.is_placeholder_email` holds.
  - An invitation row is `id, scope, role, target_type, target_id, email, expires_at, created_at`, ordered by `created_at` and `id`.
- **Codes:**
  - `22023` for a NULL project, or for a `p_scope` other than NULL, `project` or `entity`.
  - For a project that does not exist: `P0002` when `user_can('global', NULL, 'project.manage_editors')`, otherwise `42501`.
  - `42501` unless the caller has `user_can('project', p, 'project.manage_editors')`.
- **Grants listed:** `scope = 'project' AND target_id = p`, or `scope = 'entity' AND private.entity_project_id(...) = p`.
- **Invitations listed:** open ones (`private.invitation_is_open`), under the three arms of the read map:
  - the entity-editor arm with `project.read_entities`
  - the project-editor arm (the gate already holds `project.manage_editors`)
  - the project-admin arm with `account.manage_admins` on `private.project_account_id(p)`
- **Paging:** the limit is clamped to 1..200 (NULL means 50) and the offset to 0 and above. Each total is counted after the scope filter and before paging.

**`public.admin_revoke_grant(p_project_id uuid, p_grant_id uuid) RETURNS void`**: `plpgsql VOLATILE SECURITY DEFINER`. The checks run in this order:
1. `22023` when either argument is NULL. `42501` when there is no caller.
2. The grant is read with `SELECT … FOR UPDATE`. If it does not exist, or is not of the project: `P0002` when the caller holds `project.manage_editors` on the project, otherwise `42501`.
3. The arm:
   - `(entity, editor)`: `project.edit_entities` on the project
   - `(project, editor)`: `project.manage_editors`
   - `(project, admin)`: `account.manage_admins` on the account
   - any other shape: `42501`

   When the arm's question is false: `42501`.
4. `DELETE`.
5. If the grant was the caller's own and the arm's question is now false: `OV106` ("admin_revoke_grant: the grant is what authorises the caller to revoke it"), which undoes the delete.
6. `private.audit_append(v_uid, p_project_id, NULL, 'grant.revoke', '{}', {scope, role, target_type, target_id}, <holder>)`.

**Migration `00031`:** extended with all three functions and their REVOKE/GRANT statements. WHAT IT ADDS gained two sentences. The manifest sha at the Task 2 commit is `7da8b26aab468abfcc25f49016fa835e8e9461f884f4400633dd195b8721841a`.

## Red records

- **Task 1, before the functions existed:** both files aborted. File 84 failed at line 170 with `ERROR: function "public.get_user_projects()" does not exist` (`planned 21 tests but ran 0`). File 85 failed at line 259 with `function "public.admin_project_people(uuid,public.grant_scope_type,integer,integer)" does not exist` (`planned 32 but ran 0`).
- **Task 1, functions present, census not yet edited:** `07` test 23 failed: "census: the SECURITY DEFINER functions in public that authenticated can execute…". Files 84 and 85 were green on that run.
- **Task 2, before the function existed:** file 86 aborted at line 232 with `function "public.admin_revoke_grant(uuid,uuid)" does not exist` (`planned 48 but ran 0`).
- **Task 2, function present, census not yet edited:** `07` test 23 failed, with `have:` containing `admin_revoke_grant`. File 86 was green, `OV106` included.

## Negative controls

Each mutation was applied as `postgres` to the local database. The named file was then run, followed by `yarn db:reset` and the whole suite.

| Control | Mutation | Red assertion(s) |
|---|---|---|
| T1 (a) people gate | the `project.manage_editors` check replaced by `true` | 85 #2 to #6: the project editor, entity editor, another project's admin, another account's admin and no-grant refusals (`caught: no exception`) |
| T1 (b) permission set | an entity grant contributes `grant_role_permissions('entity','editor',target_type)` | 84 #18 "for every project in the reply of candidate_a, permissions are exactly the verbs user_can answers true for" (`reply {project.read_structure,entity.edit_answers,…}, user_can {project.read_structure}`). Also red: #6, #7, #19 (organization_a) and #20 (entity_admin_a) |
| T1 (c) entity own-row condition | the entity grant's `project.read_structure` made unconditional | 84 #20 "…reply of entity_admin_a…" (`reply {project.read_structure}, user_can {}`) and #7 "an entity admin … receives their entity's project with no permission" |
| T2 (a) revoke map | the `(project, admin)` arm asks `project.manage_editors` on the project | 86 #5 "a project admin revoking another project admin's grant is refused with 42501" (`caught: no exception`) and #6 "…the grant is still there". #37 to #39 cascade, because `admin_a2`'s grant was already gone |
| T2 (b) self rule | step 5 removed | 86 #46 "a project editor revoking the editor grant that alone authorises the call is refused with OV106" (`caught: no exception`), #47 "…still there", and #48 (`have: 7`) |
| T2 (c) no arm | the fall-through arm answers as the `(entity, editor)` arm | 86 #23 "a project admin revoking an entity admin's grant, which no arm admits, is refused with 42501" (`caught: no exception`), #24, #25 (the super_admin case), and #48 (`have: 7`) |

#25, the super_admin no-arm assertion, went red under control (c). The cause was a cascade: #23 had already deleted the grant, so `pg_temp.gid` returned NULL and the call raised `22023`. The project-admin case (#23) is the direct proof of control (c).

## Gate results (final tree)

- `yarn db:reset` and the probe printed `t|t|t`.
- pgTAP: **Files=94, Tests=4393, PASS**. Plan 01 ended at Files=91, Tests=4292, so that is three more files (84: 21, 85: 32, 86: 48, which together make +101). Files `07`, `25` and `60` are green.
- `yarn db:types`, then `git diff --exit-code packages/supabase-types/src/database.ts`: clean. Each task committed its own regenerated types.
- `yarn check:schema-equivalence`: EQUAL.
- `yarn assert:migrations-frozen`: 31 migrations, match.
- `yarn db:lint:sql`: 0 errors. The 3 warnings are the base's unindexed foreign keys.
- `yarn lint:check`: exit 0. It includes `typecheck`, `assert:comment-hygiene` (0 violations) and `assert:rpc-nullability`.
- `yarn format:check`: exit 0.
- `yarn typecheck`: exit 0.
- `yarn test:unit`: the only failure is `labelWrap.test.ts > the label wrap rule > is not copied into any component as a utility beside label`, which is the base's known red. The other 26 tasks passed. Frontend: 439 files passed and 12368 tests passed.
- `git diff --stat 4a7f5fbbb -- schema/301-auth-functions.sql schema/305-invitations.sql` is empty.
- `ERRCODE = 'OV106'` appears once in `511` and once in the migration.
- `RETURNS TABLE` does not appear in `511`.
- I re-read every comment this plan added against CLAUDE.md § Comment Hygiene. None holds history, a plan or requirement id, or text addressed to the reviewer.

## Note for plan 05: the generated argument types

```ts
admin_project_people: {
  Args: {
    p_limit?: number;
    p_offset?: number;
    p_project_id: string;
    p_scope?: Database['public']['Enums']['grant_scope_type'];
  };
  Returns: Json;
};
admin_revoke_grant: { Args: { p_grant_id: string; p_project_id: string }; Returns: undefined };
get_user_projects: { Args: Record<PropertyKey, never>; Returns: Json };
```

The codes to map in `revokeGrant` are `22023` (invalid), `42501` (forbidden), `P0002` (not found) and `OV106` (the self rule). In `listProjectPeople` the codes are `22023`, `42501` and `P0002`.

## Task Commits

1. **Task 1: get_user_projects and admin_project_people.** `c4bdc6dd5` (feat, [db] [package])
2. **Task 2: admin_revoke_grant, OV106.** `a58a6cebe` (feat, [db] [package])
3. **Task 3: gates.** No commit. The types were already current.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Docs accuracy] The authenticated census sentence in `SKILL.md` was rewritten in full**
- **Found during:** Task 1 docs.
- **Issue:** `SKILL.md` said the authenticated census held "fifteen" functions and listed seven extras. The census string in file 07 already held 24 before this plan.
- **Fix:** the sentence now names every function in the census and gives the count, twenty-seven after Task 2.
- **Commits:** `c4bdc6dd5`, `a58a6cebe`

**2. Test-design choices within the plan's behaviour lists, not deviations:**
- File 85 adds three paging assertions beyond the plan's list: a limit below 1, a negative offset, and NULL limit and offset.
- File 86 checks the self rule with `project_editor_a` after that user is re-granted, as the plan asks. A second project editor, `project_editor_a2`, carries the refusals that need an editor's grant still in place. Two more local project admins (`admin_a2` and `admin_a3`) let the account-admin and the global-admin revocations each take a different grant.
- A final assertion in file 86 counts exactly six `grant.revoke` rows. That shows that no refusal and no `OV106` wrote one.

## Known Stubs

None.

## Deferred Issues

None.

## Threat Flags

None beyond the plan's register. Each threat from T-266-10 to T-266-19 marked `mitigate` is pinned by file 84, 85, 86 or 07, or by one of the controls above.

## Self-Check: PASSED

- FOUND: apps/supabase/supabase/tests/database/84-user-projects.test.sql
- FOUND: apps/supabase/supabase/tests/database/85-project-people.test.sql
- FOUND: apps/supabase/supabase/tests/database/86-revoke-grant.test.sql
- FOUND: c4bdc6dd5, a58a6cebe
