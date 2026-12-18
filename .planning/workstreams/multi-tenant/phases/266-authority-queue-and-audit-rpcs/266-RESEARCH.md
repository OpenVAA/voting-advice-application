# Phase 266: Authority, Queue and Audit RPCs - Research

**Researched:** 2026-12-13
**Domain:** PostgreSQL definer RPCs, audit triggers and RLS in `apps/supabase/`; typed adapter methods in `apps/frontend/src/lib/api/adapters/supabase/adminWriter/`; reply schemas in `@openvaa/app-shared`
**Confidence:** HIGH for what the tree holds today (read at file:line on `feat/multi-tenant-foundations`, tip `3ef26b78a`); MEDIUM for the recommended design. Nothing was executed: Docker was not running, no stack was started, no SQL, pgTAP, unit test or E2E run was made in this session.

There is no CONTEXT.md for this phase, so nothing below is a locked user decision. The roadmap, the requirements and the operator rulings are the decisions. Every design choice here is a recommendation; the ones the operator should confirm are in the Assumptions Log and Open Questions.

## Summary

The phase is database work plus one adapter class. No route, component or message changes, so the expected E2E delta is 0. Everything it needs is already in the tree as a pattern: `user_can` over `public.grants` for authority, definer RPCs that answer `jsonb`, `private.audit_record` for audit rows, and admin-writer methods that map an SQLSTATE to a discriminated outcome.

Three findings shape the plan more than anything else:

1. **Most ACC-05 actions have no RPC to hook, so the audit must be written by triggers.** App settings and customization are written with a plain table `UPDATE` under RLS (`302-rls.sql:1459`); `project_domains` rows are written through four table policies (`306-project-domains.sql:212-259`); an invitation is created by `create_invitations`, which is `SECURITY INVOKER` and inserts as the caller (`506-invitation-rpcs.sql:413`), or by a direct insert, and deleted by a direct `DELETE` under `admin_delete_invitations` (`305-invitations.sql:339`). There is no delete RPC. An audit recorded only inside RPCs would miss every one of these. Grants are the exception: no API role can write `public.grants` (`300-auth-tables.sql:64-68`), so a claim and a revocation are recorded inside their two definer functions.
2. **`origin/akita-ship-wip`, which this branch is later rebased onto, rewrites the files this phase would most naturally edit.** Measured with `git diff HEAD...origin/akita-ship-wip`: `509-admin-nomination-review-rpcs.sql` 442 lines changed, `supabaseAdminWriter.ts` 513, plus `110-admin-audit-log.sql` (a new action `name.approve` and a third helper), `302-rls.sql`, `305-invitations.sql`, `506-invitation-rpcs.sql`, `507-admin-contestant-rpcs.sql`. A migration here that re-issues one of those functions from today's body would silently undo the base's change at the rebase. The design below therefore adds new files and new functions and re-issues as little as possible (one function, `claim_invitations`).
3. **The audit table's action CHECK is coupled to the frontend.** `apps/frontend/src/lib/admin/contestants/labels.test.ts:18-42` reads the `action IN (...)` list out of `110-admin-audit-log.sql` and requires it to equal `CONTESTANT_AUDIT_ACTIONS` in `@openvaa/app-shared`, each of which has a history label in seven locales. Adding project-level actions to that list would force seven-locale labels for a history screen that never shows them. The new actions go in a second constraint.

A fourth finding is a result, not a risk: under today's matrix **no grant can authorise its own revocation**. Each arm of the invitation insert map asks a permission that the promised grant itself does not confer (an entity editor lacks `project.edit_entities`, a project editor lacks `project.manage_editors`, a project admin lacks `account.manage_admins`: `301-auth-functions.sql:137-269`). So the "cannot revoke the grant that lets them make the call" rule holds by construction today, and the roadmap's research flag about a wider covering grant does not arise: account and global grants have no arm in the map and are not revocable through the RPC at all. The rule is still written as an explicit check so it survives a later change of the matrix.

**Primary recommendation:** widen `public.admin_audit_log` in place (nullable `project_id`, nullable entity pair, three appended columns, a second action constraint, a rewritten read policy); write the new rows through one owner-only `private.audit_append` called by `AFTER` triggers on `projects`, `project_domains`, `invitations` and `app_settings` and by the claim and revoke functions; add four new definer RPCs in a new `511-access-rpcs.sql` without touching `admin_pending_tasks`; and add the typed methods, their zod reply schemas and an integration test against a live stack to the admin writer.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| ACC-01 | A signed-in user lists the projects their grants reach, with effective role and permission set, through one RPC | § Findings 2; Pattern 2; Pitfall 9 |
| ACC-02 | A caller who may manage a project's people lists its grants and open invitations; a project admin sees fellow admins; a project editor sees none | § Findings 3; Open Questions 2, 3 |
| ACC-03 | Revoke a grant through one RPC under the invitation insert map; never the grant that authorises the call | § Findings 4; Pattern 3; Code Examples |
| ACC-04 | One combined page of pending tasks across reachable projects or a given list, each row naming its project, ordered and paged by one query | § Findings 5; Pitfalls 1, 8; Open Question 5 |
| ACC-05 | The audit log records grant claims and revocations, invitation creation and deletion, project creation and status, domain changes, settings and customization writes, including rows with no project | § Findings 1; Pattern 1; Pitfalls 2 to 6; Open Questions 1, 4 |
| ACC-06 | A typed admin-writer method for every TEN and ACC RPC with unit tests; a typed refusal for each `OV` code | § Findings 6; Pattern 4; Pitfalls 10, 11 |
| ACC-07 | Typed methods to invite a project editor or admin through `create_invitations` and to delete an open invitation | § Findings 7; Pitfall 10 |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- **E2E cardinal rule.** No failing E2E test, "did not run" counts as failed, no flaky exemption, a void run (exit 8, `VOID-host-suspend.txt`) is not evidence. Inside the phase, plans make targeted one-project runs only (`tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project <p>`, one run per project); the phase's final plan or its verification makes one complete full run, judged against the last full run with the summed deltas.
- **Cloud environment.** Docker is not started at boot. Run `openvaa-stack-up` from the repo root before any `yarn db:*`, `yarn dev` or E2E command, and again after a `supabase stop --no-backup` or a volume prune. The E2E wrapper restarts the shared stack at its end. `E2E_SLOW_HOST=1` is set (3 workers, 180 s ceiling).
- **Schema change = one commit, three parts** (`apps/supabase/README.md:26-36`): the `schema/` file, a new appended migration opening with `WHAT IT ADDS.` / `WHAT IT LEAVES.`, and its `migrations.manifest.json` line with sha256. Then `yarn check:schema-equivalence`, `yarn db:reset`, `yarn db:types`, `yarn db:lint:sql`, `yarn lint:check`.
- **Commit tags** `[db]` and `[package]` as Phase 262 used them (schema or migration; a `packages/` change such as the regenerated types or a new app-shared schema).
- **Comment hygiene** under `apps/`, `packages/`, `tests/`, `infra/`: no history, no planning references beyond `see phase N`, nothing addressed to the reviewer, concise. Binds every SQL header and TSDoc this phase writes. `yarn assert:comment-hygiene` is in `lint:check`.
- **TypeScript strictly**, no `any`; exported symbols carry TSDoc. Never commit secrets or `.env`.
- **Roadmap standing rules:** at most one migration per phase, written late; new RPCs are `SECURITY DEFINER` only where the authority map needs it, take `p_project_id` or a project list explicitly, and raise coded refusals the admin writer maps; writes go through the caller's own session, never the service role; a new guard counts once seen failing; R2b and R6 are skipped, so nothing here may touch `grant_role_permissions`, `user_can`, the three invitation policies or lint check 9001's lists; **no multi-project UI ships upstream**.
- **Seven-locale strings.** This phase adds none: it changes no route, component or message (see Assumption A9).
- **Code review checklist** (`.agents/code-review-checklist.md`) applies to the adapter work.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Which projects a caller reaches, with role and permissions | Database (definer RPC over `public.grants`) | Adapter method returns the validated list | `grants` is revoked from every API role; the matrix lives in one SQL function and must not be re-derived in TypeScript (`supabaseAdminWriter.ts:259-263`) |
| A project's people (grants, open invitations) | Database (definer RPC; reads `auth.users` for addresses) | Adapter | Same; an address is read only behind the authority check |
| Revoking a grant | Database (definer RPC, in-body map) | Adapter maps refusals | No API role can delete from `grants` |
| Cross-project pending tasks | Database (one definer query) | Adapter | "Ordering and paging are one query" rules out merging pages in TypeScript |
| Audit rows | Database (triggers and two definer functions, one private writer) | none | Must hold for direct PostgREST writers, not only for the adapter |
| Inviting a project editor or admin; deleting an open invitation | Database (existing `create_invitations` and the existing DELETE policy) | Adapter adds the two typed calls | "Under today's authority": no new SQL |
| Typed refusals | Adapter (`SupabaseAdminWriter`) | `@openvaa/app-shared` zod schemas for the replies | ACC-06 |
| Any screen that shows these | Downstream (`vaa-saas`) | none | Boundary ruling |

## Standard Stack

No external package is installed by this phase.

| Tool | Version | Purpose | Source |
|------|---------|---------|--------|
| Supabase CLI | workspace catalog pin; also `/usr/local/bin/supabase` | local stack, `db reset`, `test db`, `db lint`, type generation | [VERIFIED: repo, probed] |
| pgTAP | shipped with the local stack | `apps/supabase/supabase/tests/database/*.test.sql` | [VERIFIED: repo] |
| zod | already a dependency of `@openvaa/app-shared` | reply schemas, as `nominationReview.schema.ts` | [VERIFIED: repo] |
| vitest | workspace catalog | adapter unit tests and the live-stack integration test | [VERIFIED: repo] |
| Playwright via `tests/scripts/e2e-run.sh` | workspace catalog | targeted and full E2E runs | [VERIFIED: repo] |

## Package Legitimacy Audit

Not applicable: the phase installs no package. `slopcheck` and `ctx7` are not installed here and were not needed.

## Findings (what the tree holds, and what to build on it)

### 1. The audit log (ACC-05)

**Today.**

| Fact | Where |
|------|-------|
| `public.admin_audit_log (id, project_id NOT NULL FK cascade, actor_id FK set null, entity_type NOT NULL, entity_id NOT NULL, action, fields text[], created_at)` | `110-admin-audit-log.sql:8-45` |
| 23 actions in `admin_audit_log_action_check`, all about one contestant | `110:16-43` |
| Written only by `private.audit_record` (actor is `auth.uid()`, caller must hold `project.edit_entities`) and `private.audit_record_as` (named actor, for service-role functions); both take an entity | `507-admin-contestant-rpcs.sql:28-78` |
| Callers: the admin RPCs of 507, the three entity writers of 503, `admin_nomination_actions`, and the service-role wrapper `admin_audit_record` | `507:367, 461, 544`; `503:851, 982, 1531`; `508:746` |
| No trigger writes it | grep of `schema/` |
| Read: one SELECT policy, `user_can('project', project_id, 'project.edit_entities')`; `authenticated` holds SELECT only | `302-rls.sql:1587-1594`; `110:59-66` |
| Read by the app only through `admin_contestant_account`, filtered by project, entity type and entity id | `508:513-528` |
| Nothing records a grant, an invitation at project scope, a project, a domain or a settings write | AUDIT § 3.3, confirmed by the action list |

**The answer to the roadmap's flag.** `project_id` is `NOT NULL` today, and so are `entity_type` and `entity_id`, so the table can hold neither a project-level row nor a row with no project. All three must become nullable.

**Under today's authority maps, none of the listed actions lacks a project.** An invitation promises only project and entity grants (`invitations_scope_check`, `305:116`), so every claim is in a project; the revoke map has no account or global arm; a created project, a status change, a domain and a settings row all carry a project id. The one real writer of a no-project grant is the operator script `infra/scripts/grant-global-admin.sql:69`, which runs as `postgres` with no `auth.uid()`. So "account- and global-scope actions with no project are recorded too" is met by making the table and its RLS able to hold and serve such rows, and by having the two operator grant scripts record through the same private writer (Open Question 1).

**Recommended table change** (`110-admin-audit-log.sql`, and the same in the migration):

- `project_id`, `entity_type`, `entity_id` lose `NOT NULL`.
- Three columns appended last, in this order: `account_id uuid REFERENCES public.accounts (id) ON DELETE CASCADE`, `subject_user_id uuid REFERENCES auth.users (id) ON DELETE SET NULL` (whose grant was claimed or revoked), `details jsonb NOT NULL DEFAULT '{}'`.
- `admin_audit_log_action_check` is reworded so that it still binds entity rows to the same 23 actions and its text still begins `CHECK (action IN (`: for example `CHECK (action IN (<the 23>) OR entity_id IS NULL)`. The unit test's regex (`labels.test.ts:23`) reads the list up to its first closing parenthesis, so `CONTESTANT_AUDIT_ACTIONS` and the seven-locale labels stay untouched. Verify that the SQL formatter keeps that opening shape; if it does not, change the regex in `labels.test.ts` in the same commit.
- A second constraint, for example `admin_audit_log_scope_action_check`, lists the new actions and requires them on rows without an entity: `CHECK (entity_id IS NOT NULL OR action IN (...))`.
- A shape constraint: the entity pair is both set or both null; a row with an entity has a project; `details` is a JSON object.
- Indexes for the two new foreign keys (lint advisor 0001, `lint-schema.mjs:123`), and one for the project log read, `(project_id, created_at DESC)`, partial on `entity_id IS NULL`.

**Recommended new actions.** Names are the planner's to settle; they must not reuse `invitation.create`, which is already an entity action written by `admin_create_invitation` (`507:544`).

| Action | Written by | `fields` | `details` (never an address) |
|--------|-----------|----------|------------------------------|
| `grant.claim` | `claim_invitations`, one row per claimed invitation | `{}` | `scope, role, target_type, target_id` |
| `grant.revoke` | the new revoke RPC | `{}` | same four |
| `invitation.insert` | AFTER INSERT trigger on `public.invitations` | `{}` | `invitation_id, scope, role, target_type, target_id` |
| `invitation.delete` | AFTER DELETE trigger on `public.invitations` | `{}` | same five |
| `project.create` | AFTER INSERT trigger on `public.projects` | `{}` | `{}`; `account_id` set |
| `project.status` | AFTER UPDATE OF `status` trigger on `public.projects`, when it changed | `{status}` | `from, to` |
| `domain.insert`, `domain.primary`, `domain.delete` | AFTER triggers on `public.project_domains` | `{}` | `host, kind, is_primary` |
| `settings.write` | AFTER INSERT OR UPDATE trigger on `public.app_settings`, when `settings` changed | the top-level keys that changed | `{}` |
| `customization.write` | same trigger, when `customization` changed | the top-level keys that changed | `{}` |

`fields` keeps its meaning (names, never values). A status word and a host name are not personal fields. An invitation's `email` and `pending_email` are, and must never enter `details`; pgTAP asserts it.

**One private writer.** `private.audit_append(p_actor uuid, p_project_id uuid, p_account_id uuid, p_action text, p_fields text[], p_details jsonb, p_subject_user_id uuid)`: `SECURITY DEFINER`, `search_path = ''`, no authority check, EXECUTE revoked from `PUBLIC, anon, authenticated, service_role` by name (a private function defined after `301-auth-functions.sql` is not reached by its blanket grant, and PostgreSQL gives PUBLIC EXECUTE on every new function: `510-tenancy-rpcs.sql:120-127` is the pattern). The existing `audit_record` and `audit_record_as` are not changed: they keep writing entity rows.

**Trigger functions** follow the tree's pattern for definer triggers (`public.validate_project_domain`, `306:68`): in `public`, `SECURITY DEFINER`, `search_path = ''`, EXECUTE revoked from `PUBLIC, anon, authenticated`. The actor is `auth.uid()`, which is NULL for the service role and for the owner; `actor_id` is already nullable. `07-rpc-security.test.sql`'s censuses exclude trigger functions (`prorettype <> 'trigger'`, `:411`); `60-function-hardening.test.sql` reads every `public` function's `search_path` and every definer trigger's EXECUTE, so the new ones must pass both.

**Why triggers for four tables and not a trigger on `grants`.** `cleanup_grants_on_delete` (`300-auth-tables.sql:80-100`) deletes grants when an entity, a project or an account is deleted, `identity_entity_find_or_create` inserts one for a bank-ID registration (`506:1526`), and three operator scripts and the E2E helpers write the table directly. A grants trigger would double-record `editor.detach` and would fire inside a project delete. Recording in the two functions matches the requirement's words, "grant claims and revocations" (Open Question 4 covers the bank-ID registration grant).

**Recommended read policy** (replaces `admin_select_admin_audit_log`; one policy, several arms):

| Row | Reader |
|-----|--------|
| has an entity | `user_can('project', project_id, 'project.edit_entities')`, unchanged |
| has a project, no entity | `user_can('project', project_id, 'project.manage_editors')`: project admin, account admin, global admin; not a project editor |
| no project, has an account | `user_can('account', account_id, 'account.manage_admins')` |
| no project, no account | `user_can('global', NULL, 'account.manage_admins')`, which only a global grant answers (`301:619-623`) |

Reasons for this shape: a project editor "sees none" of the people list (ACC-02), and the people rows carry user ids, so project-level rows must not be readable with `project.edit_entities`; the table has no write policy, so check 9001's read/write intersection cannot fire; and every arm reaches `user_can`, so no `REACHES_NEITHER_ALLOW` entry is needed. See Pitfall 6 for the matrix-conformance census.

No adapter read method for the log is required by ACC-06 (it covers RPCs); the table is readable through PostgREST under the policy. Do not build an audit screen.

### 2. Projects I reach (ACC-01)

**Today.** `get_user_project_grants(p_project_id)` returns the caller's own grant rows that reach one project (`301:1188-1203`), through `private.grant_reaches_project` (`301:538-557`). The Admin App's gate reads it (`routes/admin/(protected)/+layout.server.ts:43-52`). Nothing lists projects.

**Recommended.** `public.get_user_projects() RETURNS jsonb`, `STABLE SECURITY DEFINER`, EXECUTE for `authenticated` only. One array entry per project reached, ordered by name then id:

```
{ "project_id", "account_id", "name", "status", "default_locale",
  "role": { "scope", "role" },          -- the widest grant that reaches the project
  "permissions": [ "<grant_permission>", ... ] }
```

- **Reach** is `private.grant_reaches_project`, the rule the existing function uses, so the two cannot disagree. A global admin reaches every project; an entity editor reaches its entity's project.
- **Effective role** is the widest reaching grant, in the enum's own order (`global` < `account` < `project` < `entity`, `000-enums.sql:34`), `admin` before `editor`.
- **Permission set** is what `user_can('project', <id>, <verb>)` answers true for: the union of `grant_role_permissions(scope, role, NULL)` over the reaching global, account and project grants, plus `project.read_structure` alone for a reaching entity grant (the named branch at `301:651-655`). Compute it set-based rather than by calling `user_can` 23 times per project, and pin the equality in pgTAP: for every fixture identity and project, the returned set equals the verbs `user_can` answers true for. That assertion is the guard against the function drifting from the matrix, and its negative control is a body that unions an entity grant's whole row.
- **Return `jsonb`, not `RETURNS TABLE`.** A table-returning function must be added to `packages/supabase-types/RPC-NULLABILITY.md`, which `yarn assert:rpc-nullability` gates in `lint:check`.
- Archived and suspended projects are listed with their status: an operator needs to find a project to un-archive it.

### 3. A project's people (ACC-02)

**Today.** No function lists a project's grants. Open invitations are readable from the table under `admin_select_invitations` (`305:261-298`), whose three arms are the read map: entity editor promises with `project.read_entities`, project editor promises with `project.manage_editors`, project admin promises with `account.manage_admins` on the project's account. `authenticated` may not select `code_hash`, `pending_email` or `pending_email_at` (`305:219-236`).

**Recommended.** `public.admin_project_people(p_project_id uuid, ...) RETURNS jsonb`, `STABLE SECURITY DEFINER` (it reads `public.grants` and `auth.users`), EXECUTE for `authenticated` only.

- **Gate:** `user_can('project', p_project_id, 'project.manage_editors')`, else `42501`. A project editor is refused; a project admin, an account admin and a global admin pass. An unknown project is `42501` for everyone but a caller whose authority is global, as `set_project_status` does (`510:28-36`).
- **Grants returned:** the project-scope grants on the project, admins included (operator ruling 3), each with `grant_id, user_id, email, scope, role, target_type, target_id, created_at`. The address is `auth.users.email`, null when it is on the placeholder domain (`private.is_placeholder_email`, as `508:517` does).
- **Open invitations returned:** `id, scope, role, target_type, target_id, email, expires_at, created_at`, never the code hash or a pending address, and only rows that are open (`private.invitation_is_open`, `506:876`).
- **Entity-scope rows** (a candidate's editor grant, an entity invitation) can be thousands in one project. Give the function a scope filter and offset/limit with a total, as `admin_pending_tasks` does, rather than returning everything in one reply (Assumption A4).
- **Grants that reach the project from above** (account and global admins) are not "of the project" and would disclose the operator's people to a project admin. Leave them out (Assumption A5).

The requirement and the roadmap disagree on one point; see Open Question 2.

### 4. Revoking a grant (ACC-03)

**Today.** The only grant delete an API caller can cause is `admin_detach_entity_editor` (`507:330-369`): candidate or organization only, gated on `project.edit_entities`, records `editor.detach`. It stays as it is; the contestant page uses it.

**The map to mirror** is the INSERT policy (`305:300-337`); the roadmap's citation `305-invitations.sql:253` is the comment block above the policies on this branch.

| Target grant | Permission asked | Who holds it |
|--------------|------------------|--------------|
| `(entity, editor)` on an entity of `p_project_id` | `project.edit_entities` on the project | project editor and up |
| `(project, editor)` on `p_project_id` | `project.manage_editors` on the project | project admin and up |
| `(project, admin)` on `p_project_id` | `account.manage_admins` on the project's account | account admin, global admin |
| account or global grant, or a grant of another project | no arm | refused |

**Recommended.** `public.admin_revoke_grant(p_project_id uuid, p_grant_id uuid) RETURNS void`, `SECURITY DEFINER`, EXECUTE for `authenticated` only. Order of checks: null arguments `22023`; read the grant; a grant that is not of `p_project_id` (or does not exist) is `P0002` to a caller who holds `project.manage_editors` there and `42501` to anyone else, so the function is no oracle for grant ids; the arm's permission, else `42501`; delete; the self check; the audit row.

**The self rule, written so it does not depend on today's matrix.** After the delete, when the revoked grant was the caller's own, ask the arm's `user_can` question again; if it is now false, raise a new code. The raise undoes the delete. This is exactly "a caller cannot revoke the grant that lets them make the call", and it answers the research flag: a caller who also holds a wider grant that covers the call keeps the authority, so the revocation of their narrower grant is allowed. It relies on a `STABLE` function seeing the effects of earlier commands of its own transaction, because its snapshot is taken at the start of the calling query [CITED: postgresql.org/docs/current/xfunc-volatility.html]; `user_can` is `STABLE` (`301:584`) and the calling function is `VOLATILE`. pgTAP must prove it (Assumption A6).

Because the rule is unreachable with real grants today, its negative control needs the matrix changed inside the test's transaction: `CREATE OR REPLACE FUNCTION public.grant_role_permissions` so that a project editor holds `project.manage_editors`, then the editor's revocation of their own editor grant must raise the new code, and the whole test rolls back. Without that control the check is a guard never seen failing.

**New refusal code:** one, `OV106` (the next free in the `OV101` block; `OV101` to `OV105` are in use on this branch and no sibling branch uses the block: `OV001` to `OV012` on `origin/feat/admin-content-editing`, `OV001` to `OV010` on `origin/feat/voter-production-readiness` and `origin/akita-ship-wip`).

**Effect.** RLS reads `public.grants`, not the token, so the revoked user's next statement is refused at once (`301:574`); the token's `grants` claim is stale until refresh, which only affects the app-entry gates.

### 5. The combined pending-task page (ACC-04)

**Today.** `public.admin_pending_tasks(p_project_id, p_kind, p_election_id, p_search, p_offset, p_limit) RETURNS jsonb` (`509:1347-1615`), `STABLE SECURITY DEFINER`:

- answers NULL, never a raise, without `project.edit_entities` on the project (`:1363-1365`);
- five kinds: `requested-party`, `requested-alliance`, `placeholder`, `unconfirmed`, `name-change`;
- one CTE chain: `noms` (the project's nominations, ten joins, `private.nomination_is_placeholder` and `private.nomination_writable` per row) → `grp` → `tasks` → `matched` (kind and substring filter) → `page`;
- ordered by `sort_at, kind, id` (`:1590`), paged by `LIMIT/OFFSET` with the limit clamped to 1..50 (`:1358`), `total` is `count(*)` of `matched` (`:1600`);
- the reply also carries `may_resolve`, `default_locale` and the project's `elections`;
- the adapter asks pages of 50 (`supabaseAdminWriter.ts:199, 681-700`); the reply schema is `PendingTasksPageSchema`, strict at every level (`packages/app-shared/src/data/schemas/nominationReview.schema.ts:145`);
- pinned by `73-admin-pending-tasks.test.sql` (2136 lines) and the `admin-nomination-review` E2E project.

**It cannot be merged from per-project calls.** The per-project function clamps its page to 50, so a combined page beyond the first 50 rows cannot be assembled from it, and merging pages client-side is what the requirement rules out.

**Recommended: a new function that leaves `admin_pending_tasks` untouched.** `public.admin_pending_tasks_across(p_project_ids uuid[], p_kind text, p_search text, p_offset integer, p_limit integer) RETURNS jsonb` in the new `511-access-rpcs.sql`:

- `p_project_ids` NULL means every project the caller reaches; otherwise the given list. Either way the working set is the projects where `user_can('project', id, 'project.edit_entities')` is true, computed once into an array before the query. A project outside it contributes no rows and raises nothing, which is today's per-project authority unchanged.
- the same CTE chain with `n.project_id = ANY (v_projects)` and `project_id` carried through; the name-match lateral asks the group's own project (`o.project_id = grp.project_id`), not a single argument (`509:1484, 1492`);
- every row gains `project_id`; the reply is `{ "rows", "total", "projects": [{ "id", "name", "default_locale", "may_resolve" }] }`, with `may_resolve` per project because `nomination.confirm` is a project admin's and not an editor's;
- the same order, `sort_at, kind, id`, which is total across projects (ids are uuids or carry an election uuid);
- no election filter (an election belongs to one project).

Refactoring `admin_pending_tasks` into a wrapper over a shared private function would be the cleaner end state, but it means re-issuing a 270-line body that `akita-ship-wip` rewrites (Pitfall 1). Instead, pin the two bodies together in pgTAP: for each fixture project, the combined function asked for that one project returns the same rows (minus `project_id`), in the same order, with the same total, as `admin_pending_tasks`. That assertion goes red at the rebase if the base changed the queue's rules, which is the signal to re-derive the combined body. Its negative control is one changed predicate in the new function.

**Cost (the roadmap's flag): not measured.** By reading: every page recomputes every task of every project in the set, then sorts, counts and offsets; nothing is indexed beyond `idx_nominations_project_id` (`200-indexes.sql:23`); two definer helpers run per nomination row; `authenticated` runs under an 8 s statement timeout (`001-role-settings.sql`). The single-project call already has this cost for one project, so the combined call costs about the sum. A plan task should measure it (`EXPLAIN (ANALYZE, BUFFERS)` as a signed-in caller over several seeded projects) and record the figure; see Open Question 5 for the levers.

### 6. `SupabaseAdminWriter` (ACC-06)

**Today** (`apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts`, 952 lines; test file 986 lines):

- constructed per request by `createAdminWriter(source)` (`lib/api/adminWriter.ts:18`); the mixin resolves one project id at construction and throws without one (`supabaseAdapter.ts:29-38`);
- methods: `callerMayOnProject`, `updateQuestion`, `insertJobResult`, `sendEmail`, six `contestant-admin` operations, `getContestantEntity`, `updateEntity`, `uploadEntityImage`, `detachEditor`, `replaceInvitation`, `createInvitation` (entity editor only, through `admin_create_invitation`), `listPendingTasks`, `nominationActions`, `notifyOutcome`, `getNominationPanel`, `getContestantNotices`, `listParentEntities`;
- **refusal mapping:** a constant `ADMIN_RPC_CODES` (`:100-111`: `OV007`, `42501`, `22023`, `23505`, `P0002`), matched on `error.code` alone, never on the message; `rpcRefusalOf` (`:917-921`) maps the shared ones; each method returns a discriminated union on `type` (`AdminDetachOutcome` and the others, `:185-234`); a failure is logged by call name and SQLSTATE only (`reportRpcFailure`, `:912`);
- **reply validation:** every jsonb reply is `safeParse`d by a zod schema from `@openvaa/app-shared` and a mismatch is reported by path only (`reportAnswerFailure`, `:883`);
- **unit-test pattern:** a hand-built mock client (`rpc`, `from` chains, `functions.invoke`, `storage`) and `withCapturedLogs` (`supabaseAdminWriter.test.ts:27-120`); each test asserts the exact RPC name and argument object and each outcome arm;
- **no typed method exists for any TEN RPC.** `create_project` and `set_project_status` are the two Phase 262 left for this phase (`262-VERIFICATION.md:17-19`).

**Methods to add.** Names are the planner's; the set is not.

| Method | Call | Typed outcomes beside `ok` and `failure` |
|--------|------|------------------------------------------|
| create a project | `rpc('create_project', { p_account_id, p_name, p_default_locale, p_locales?, p_subdomain? })` | `forbidden` 42501; `not-found` P0002 (account); `invalid` 22023; `invalid-label` OV101; `reserved-label` OV102; `no-tenant-zone` OV103; `host-taken` 23505; `invalid-locales` 23514 |
| set a project's status | `rpc('set_project_status', { p_project_id, p_status })` | `forbidden`, `not-found`, `invalid` |
| list my projects | `rpc('get_user_projects')` | none |
| list a project's people | `rpc('admin_project_people', { p_project_id, ... })` | `forbidden` |
| revoke a grant | `rpc('admin_revoke_grant', { p_project_id, p_grant_id })` | `forbidden`, `not-found`, `invalid`, `own-authority` OV106 |
| combined pending tasks | `rpc('admin_pending_tasks_across', { p_project_ids, ... })` | none (a project without authority is silently absent) |

- **`project_for_host` is not an admin-writer method.** ACC-06 says "every RPC added in TEN", but that function is the frontend server's host lookup, anon-callable, and Phase 265 owns its one caller in the resolution module. Phase 262's verification already reads ACC-06 as the two admin RPCs. Recorded as Assumption A7.
- **`OV104`** (primary host demoted or deleted) is raised only by direct `project_domains` writes, which no RPC and no adapter method makes; **`OV105`** is the feedback writer's. Neither is in this phase's map (Open Question 6 covers domain methods).
- **Reply schemas** go in a new file in `packages/app-shared/src/data/schemas/` (for example `projectAdministration.schema.ts`), exported from that directory's `index.ts`, strict objects as `nominationReview.schema.ts` is, with a schema test beside it.
- **Project argument.** Methods that act on the request's project use the adapter's own `projectId` like every existing method. The cross-project ones (`create a project`, `set a project's status`, `list my projects`, `combined pending tasks`) take ids as arguments: the database decides authority for each, and the class's rule "never a caller-supplied id" (`:261`) is about the request's project, not about these.
- **Guard dispositions.** `scripts/assert-project-scoped-queries.mjs` fails `lint:check` on any `rpc(` literal without an entry in `PROJECT_SCOPED_RPCS` (`:306`, check 4). Add: `set_project_status`, `admin_project_people`, `admin_revoke_grant`, `create_invitations` as `requires p_project_id`; `get_user_projects`, `admin_pending_tasks_across`, `create_project` as `scoped-by-identity: ...` with the written reason the file asks for. There is deliberately no `UNSCOPED` value.
- **Null arguments.** The generated types declare every RPC argument non-null, so a NULL filter is passed with a commented cast, as `listPendingTasks` does (`:684-689`). `yarn assert:adapter-casts` forbids only the `as Json as unknown as` form and four literal casts.
- **The join the unit tests cannot prove.** The mock client accepts any RPC name, argument key and reply. Add `supabaseAdminWriter.integration.test.ts` on the pattern of `dataWriter/supabaseDataWriter.integration.test.ts` (live local stack, `describe.skipIf(!process.env.SUPABASE_URL)`, run by the `dev-seed-integration` CI job, `.github/workflows/main.yaml:448-559`): each new method called through a signed-in user's own session, each `OV` refusal observed as its typed outcome. This is the phase's proof that the adapter and the SQL agree; see Validation Architecture.

### 7. Inviting a project editor or admin, deleting an open invitation (ACC-07)

**Today.**

- `create_invitations(p_project_id, p_invitations jsonb, p_confirm_entity boolean)` (`506:97`), `SECURITY INVOKER`: a project-scope item is `{ "scope": "project", "role": "editor" | "admin", "email", "expires_at"? }`; the INSERT policy decides (`305:300-337`), so a project admin may promise an editor's grant and only an account or global admin an admin's. It returns one object per item with `id`, and `code` null for an email item. It sends nothing.
- The invitee asks for a link on the Admin App's login; `claim_invitations` writes the grant. That flow exists and is covered by the `admin-account-flows` E2E project ("an invited project admin who asks for a link from the Admin App's login...", spec line 137). A project-scope promise is honoured whatever the Contestant App's settings say (`506:854-858`).
- A duplicate open invitation for the same address and target is `23505` on `invitations_email_target_key` (`305:151`). An RLS refusal of the insert is `42501`.
- **Deleting:** there is no RPC. `authenticated` holds `DELETE` on the table (`305:248`) and `admin_delete_invitations` admits an unclaimed row to whoever could have promised it (`305:339-378`). RLS refuses a delete silently: zero rows, no error.
- The adapter's only invitation calls are `createInvitation` and `replaceInvitation`, both entity-scope (`supabaseAdminWriter.ts:623-674`).

**Recommended.**

- *Invite:* `rpc('create_invitations', { p_project_id: this.projectId, p_invitations: [{ scope: 'project', role, email, expires_at? }], p_confirm_entity: false })`; outcomes `ok` with the invitation id, `duplicate` (23505), `forbidden` (42501), `invalid` (22023). Always send an address: an item without one gets a generated code, which nothing in the Admin App can redeem. `create_invitations` does not check the address's shape on this branch (only `admin_create_invitation` does, `507:501`), so the method validates it before the call; after the rebase the base's `prepare_invitation` refuses a malformed or placeholder address with `22023` for every writer.
- *Delete:* a table delete through the scoped facade, `scopedFrom('invitations').delete().eq('id', id).is('claimed_at', null).select('id')`; one returned row is `ok`, none is one outcome (`not-deleted`: absent, claimed, another project's or not the caller's to delete, which RLS does not tell apart). That requires `'invitations'` in the `ProjectScopedTable` union (`supabaseAdapter.type.ts:16-30`) and in `PROJECT_SCOPED_TABLES` of the guard (`assert-project-scoped-queries.mjs:164`), which mirror each other; the table has the `project_id` foreign key the union is defined by. `packages/dev-seed/tests/projectScopingGate.test.ts` holds that guard's fixtures and must be re-run.
- Both are recorded by the invitation triggers of finding 1, with no code in the adapter.

### 8. Migration mechanics

- **One migration.** The highest on this branch is `00030_feedback_refused_when_archived.sql`, so the provisional name is `00031_<name>.sql`. It will be renumbered: `origin/feat/admin-content-editing` (now `405d88855`) has its own `00029_bulk_import_question_scope_links.sql`, `origin/akita-ship-wip` has `00030` to `00032`, and STATE.md already records that this branch's `00029` must move at the next rebase. Phases 267 and 268 may each append one too; numbers are taken at merge in phase order (266, 267, 268) and re-checked against v2.20 and v2.21 before the phase closes.
- **Written once, extended within the phase.** Phase 262 created its migration in the first database plan and extended it in later plans, refreshing the manifest sha in the same commit each time (`262-01-SUMMARY.md`, A6). `yarn assert:migrations-frozen` compares each listed file with its manifest sha, so every extension updates the line. Database plans are therefore sequential.
- **Equivalence rules** (`apps/supabase/scripts/check-schema-equivalence.sh`): a column added by a migration lands last, so the three new audit columns are last in `110-admin-audit-log.sql` and in the migration's order; a re-issued function's body is byte-identical in `schema/` and in the migration, comments inside the body included; a changed policy is `DROP POLICY` then `CREATE POLICY`; a changed CHECK is `DROP CONSTRAINT` then `ADD CONSTRAINT`.
- **New schema file** `511-access-rpcs.sql` (after `510-tenancy-rpcs.sql`) for `private.audit_append`, the trigger functions and their `CREATE TRIGGER` statements, and the four RPCs. A trigger must be created after both its table and its function, and the tables are in files 100, 106, 305 and 306. Keeping it out of `507-admin-contestant-rpcs.sql` and `509-...` avoids the rebase conflicts of Pitfall 1. `claim_invitations` (506) calls `private.audit_append` by name at run time, which plpgsql resolves when it runs, as `cleanup_grants_on_delete` in file 300 already reads `public.invitations` from file 305.
- **After the SQL:** `yarn db:reset`, the whole pgTAP suite, then `yarn db:types` (Phase 262 noted the committed types include the fixtures the suite installs, so types are generated after the suite has run), `yarn db:lint:sql`, `yarn check:schema-equivalence`, `yarn lint:check`.
- **pgTAP conventions** (`apps/supabase/README.md:292-303`, `00-helpers.test.sql`): `BEGIN;` ... `ROLLBACK;`, `SET search_path = public, extensions;`, `DROP TABLE IF EXISTS __tcache__;`, `plan(n)`, `create_test_data()`, `test_seed_fixture_grants()`, `set_test_user('authenticated', test_user_id('admin_a'))`, `reset_role()`, `throws_ok(sql, '<SQLSTATE>', NULL, description)` for a raised refusal, `lives_ok` plus a row count for a silent RLS denial, a file-wide description prefix. Fixture identities: `admin_a`, `admin_b`, `candidate_a`, `candidate_b`, `candidate_a2`, `organization_a`, `super_admin` (global), `account_admin_a` (`00-helpers.test.sql:264-265`). There is **no project editor** and no second account's admin; Phase 262 built those locally with direct grant inserts, and this phase needs a project editor in nearly every file. Next free file prefix: `83`.
- **Censuses to update on purpose:** `07-rpc-security.test.sql:442` (the authenticated definer list gains the four new RPCs; the description string states the names).

## Architecture Patterns

### System Architecture Diagram

```
 downstream admin UI (vaa-saas)            operator scripts (psql, no auth.uid())
        |                                          |
        v                                          | grant-global-admin.sql
 SupabaseAdminWriter (typed methods)               | grant-project-admin.sql
   | parse reply with zod; map SQLSTATE            |
   | to a discriminated outcome                    |
   v                                               |
 PostgREST, the caller's own session               |
   |                                               |
   +-- rpc get_user_projects() ------------------> grants --reach--> projects        (read)
   +-- rpc admin_project_people(project) -- user_can? --no--> 42501
   |        yes --> grants + auth.users.email, open invitations                      (read)
   +-- rpc admin_revoke_grant(project, grant)
   |        arm of the insert map --no--> 42501
   |        delete --> still authorised? --no--> OV106 (delete undone)
   |        yes ------------------------------------------------+
   +-- rpc claim_invitations(project) -- writes grants ---------+
   +-- rpc create_invitations(project, [project-scope item])    |
   |        INSERT policy --no--> 42501                         |
   |        row written --> AFTER INSERT trigger ---------------+
   +-- DELETE invitations (policy) --> AFTER DELETE trigger ----+
   +-- rpc create_project / set_project_status                  |
   |        projects row --> AFTER INSERT / UPDATE OF status ---+
   +-- project_domains writes (policies) --> AFTER triggers ----+
   +-- app_settings UPDATE (policy) --> AFTER trigger ----------+
   |                                                            v
   |                                              private.audit_append  <--- operator scripts
   |                                                            |
   |                                                            v
   |                                   admin_audit_log (project_id / account_id nullable)
   |                                        read by RLS: entity rows -> project.edit_entities
   |                                                     project rows -> project.manage_editors
   |                                                     account rows -> account.manage_admins
   |                                                     global rows  -> global admin
   +-- rpc admin_pending_tasks_across(projects | NULL, kind, search, offset, limit)
            working set = projects where user_can(project.edit_entities)
            one CTE chain over nominations and name requests of the set
            ORDER BY sort_at, kind, id  LIMIT/OFFSET --> { rows[project_id...], total, projects }
```

### Recommended file layout

```
apps/supabase/supabase/
├── schema/
│   ├── 110-admin-audit-log.sql      # nullable columns, three appended columns, second action constraint, indexes
│   ├── 302-rls.sql                  # admin_select_admin_audit_log rewritten (one policy, four arms)
│   ├── 506-invitation-rpcs.sql      # claim_invitations: one audit call per claimed row (the only re-issued function)
│   └── 511-access-rpcs.sql          # NEW: private.audit_append, audit trigger functions and triggers,
│                                    #      get_user_projects, admin_project_people, admin_revoke_grant,
│                                    #      admin_pending_tasks_across
├── migrations/00031_<name>.sql      # NEW, number provisional
├── migrations.manifest.json
└── tests/database/
    ├── 07-rpc-security.test.sql     # census
    ├── 64-admin-audit-log.test.sql  # shape assertions that change
    └── 83- .. 87-*.test.sql         # NEW: audit scope, user projects, project people, revoke, combined queue
packages/app-shared/src/data/schemas/
├── projectAdministration.schema.ts(+.test.ts)   # NEW reply schemas
└── index.ts                                      # export (shared with Phase 267's storedSettings edits)
packages/supabase-types/src/database.ts           # regenerated
apps/frontend/src/lib/api/adapters/supabase/
├── adminWriter/supabaseAdminWriter.ts(+.test.ts) # new methods, outcome types, code map
├── adminWriter/supabaseAdminWriter.integration.test.ts   # NEW, live stack
└── supabaseAdapter.type.ts                       # 'invitations' joins ProjectScopedTable
scripts/assert-project-scoped-queries.mjs         # dispositions
infra/scripts/grant-global-admin.sql, grant-project-admin.sql   # only if Open Question 1 is ruled yes
.claude/skills/database/{SKILL.md,schema-reference.md,rls-policy-map.md}, apps/supabase/README.md,
apps/docs/src/routes/(content)/developers-guide/admin-app/+page.md, apps/frontend/src/lib/api/README.md
```

### Pattern 1: an AFTER trigger that records and survives a cascade
**What:** a `SECURITY DEFINER` trigger function in `public` that calls `private.audit_append`, and returns without recording when the row's project no longer exists.
**When:** every audit trigger on a table whose rows are deleted by a project's cascade (`invitations`, `project_domains`, `app_settings`).
**Example in tree:** `public.enforce_project_domain_primary` passes "when the project row itself is gone, so the cascade of a project's or an account's delete is never refused" (`306-project-domains.sql:160-181`).

### Pattern 2: a definer read that answers jsonb and is censused
**What:** `STABLE SECURITY DEFINER`, `search_path = ''`, `RETURNS jsonb`, `REVOKE ... FROM PUBLIC, anon` then `GRANT ... TO authenticated`, keyed on `(SELECT auth.uid())`.
**Example in tree:** `get_user_project_grants` (`301-auth-functions.sql:1188-1212`).

### Pattern 3: authority before existence
**What:** the function refuses with `42501` before it says whether the named object exists, and reports `P0002` only to a caller whose authority would have admitted them.
**Example in tree:** `set_project_status` (`510-tenancy-rpcs.sql:26-41`), `create_project` (`:148-156`).

### Pattern 4: SQLSTATE to typed outcome
**What:** match `error.code` against a constant map, log the call name and code only, return a `{ type }` union; validate a jsonb reply with a zod schema before reading it.
**Example in tree:** `detachEditor` and `createInvitation` (`supabaseAdminWriter.ts:602-674`).

### Anti-Patterns to Avoid
- **Recording the audit inside the adapter or only inside RPCs:** a direct PostgREST write under the same policy would leave no row.
- **Editing `admin_pending_tasks`, `507-...` or `509-...`:** the base rewrites them; see Pitfall 1.
- **Adding the new actions to the existing `action IN (...)` list:** it drags seven-locale history labels into a database phase (`labels.test.ts:38-42`).
- **A trigger on `public.grants`:** double rows with `editor.detach`, and it fires inside cascades.
- **`RETURNS TABLE` on a new function** without a `RPC-NULLABILITY.md` disposition.
- **A new policy that names one permission at a narrower scope than the census expects** (Pitfall 6).
- **Touching `grant_role_permissions`, `user_can`, the three invitation policies or the 9001 lists:** ruled out (R2b, R6).
- **Any Svelte route, component or message for these calls:** downstream's.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| "Does this grant reach this project" | a new reach expression | `private.grant_reaches_project` (`301:538`) | it is the rule `user_can`, the mail gates and the app-entry gates already share |
| "May the caller do X in this project" | reading `grants` inline in a new function | `public.user_can(...)` | reads the table, not the token; pinned by `12-user-can` and `25-matrix-conformance` |
| The project's account | a join in each function | `private.project_account_id` (`305:71`) | the invitation policies' own helper |
| Is an invitation open | a `claimed_at`/`expires_at` test | `private.invitation_is_open` (`506:876`) | one definition of "open" |
| Hiding a placeholder address | a domain test | `private.is_placeholder_email` (`507:105`) | the SQL copy of the placeholder rule |
| Inviting a project member | a new invitation function | `create_invitations` with a project-scope item | ACC-07 says "through the existing"; the policy is the authority |
| Deleting an invitation | a delete RPC | the table's DELETE policy | today's authority, unchanged |
| A refusal the adapter can tell apart | matching on message text | a dedicated SQLSTATE and `error.code` | the adapter's standing rule (`supabaseAdminWriter.ts:99`) |
| Proving the adapter matches the SQL | more mock tests | the live-stack integration test pattern | a mock accepts any argument name |

**Key insight:** every authority question in this phase already has one function that answers it. The new SQL is four functions that ask those questions and return rows, plus triggers that write one more row.

## Common Pitfalls

### Pitfall 1: re-issuing a function the base branch rewrites
**What goes wrong:** after the rebase onto `akita-ship-wip`, this phase's migration runs after the base's and replaces a function with a body derived from the pre-rebase text, undoing the base's change; or the rebase conflicts across hundreds of lines.
**Why:** `git diff HEAD...origin/akita-ship-wip` shows 442 changed lines in `509-admin-nomination-review-rpcs.sql`, 513 in `supabaseAdminWriter.ts`, and changes in `110`, `302`, `305`, `506`, `507`. The base also adds the action `name.approve` and a helper `private.audit_acting_write`, and moves the adapter's code map to `utils/refusalCodes.ts` (`REFUSAL_CODES`, `isRefusal`).
**How to avoid:** new SQL in a new file; do not touch `admin_pending_tasks`; re-issue only `claim_invitations`, whose body the base's diff does not appear to change (checked by hunk headers only, MEDIUM). Record in the phase summary, for the rebase: the action constraint's `DROP`/`ADD` in the migration must gain `name.approve`; the read policy's comment conflicts in `302-rls.sql`; the adapter's new code map folds into `utils/refusalCodes.ts`.
**Warning signs:** `yarn check:schema-equivalence` naming `admin_audit_log_action_check` or `claim_invitations` after the rebase; the pending-task equality assertion going red.

### Pitfall 2: an audit trigger that breaks a project delete
**What goes wrong:** deleting a project fails with a foreign-key violation on `admin_audit_log.project_id`.
**Why:** the cascade deletes the project's invitations, domains and settings row after the project row is gone; an AFTER DELETE trigger that inserts an audit row for that project references a row that no longer exists.
**How to avoid:** Pattern 1. Pin it: pgTAP deletes a project that has an invitation, a domain and a settings row and expects success; the `storage-cleanup` E2E project, which creates and removes projects through `ensureProject`, is in the targeted runs.

### Pitfall 3: the action CHECK is read by a frontend unit test
**What goes wrong:** `apps/frontend/src/lib/admin/contestants/labels.test.ts` fails, or passes only after labels in seven locales are added for actions no screen shows.
**Why:** it parses `admin_audit_log_action_check ... CHECK ( action IN (` from the schema file and requires the list to equal `CONTESTANT_AUDIT_ACTIONS` (`:18-42`).
**How to avoid:** keep that constraint's list the 23 entity actions and put the new actions in a second constraint; run that test file after the schema edit. `64-admin-audit-log.test.sql` still expects `23514` for an unknown action on an entity row (`:104-110`).

### Pitfall 4: triggers fire for the service role and the owner
**What goes wrong:** seeding fails everywhere, or the log fills with rows that have no actor and a test is surprised by them.
**Why:** dev-seed and the E2E helpers write `app_settings`, `invitations` and `projects` with the service role (`packages/dev-seed/src/supabaseAdminClient.ts:737-839`, `tests/tests/utils/supabaseAdminClient.ts:374, 456`); pgTAP fixtures write as the owner. `auth.uid()` is NULL for both.
**How to avoid:** the triggers must tolerate a NULL actor and record it as NULL (Assumption A2). Existing audit assertions in `66`, `67` and `70` filter by entity or action, so new entity-less rows do not move them; `70-act-as.test.sql` 1375 to 1480 counts the whole table, but before and after contestant writes that touch no audited table, so it holds too. One assertion does not filter: `72-admin-nomination-actions.test.sql` lines 842 to 856 (`'ACTIONS: stale rows write no audit row'`) counts every audit row of project A and expects 0, and `create_test_data()` inserts project A and its settings row as the owner, so with the triggers (and A2 at its recommendation) the project already holds a `project.create` and a `settings.write` row there and the assertion goes red. It needs `AND entity_id IS NOT NULL` (plan 266-01 Task 3), and so does the base's rewritten version of the file at the rebase. In all cases, run the whole suite on a freshly reset database: Phase 262's verification found `66` and `67` red on a database an E2E run had written to.

### Pitfall 5: an address in the audit log
**What goes wrong:** an invitee's address is stored in a table whose documented rule is that it never holds a value of a personal field (`110:3`).
**Why:** `to_jsonb(NEW)` or a careless `details` builder copies `email` or `pending_email`.
**How to avoid:** build `details` from named columns only; pgTAP asserts that no audit row written for an email invitation contains the address anywhere in `details` or `fields`.

### Pitfall 6: the matrix-conformance census picks the audit table
**What goes wrong:** `25-matrix-conformance.test.sql` section 3 turns red.
**Why:** for each permission it takes the first policy that names that permission and no other, ordered by scope breadth, schema, then table name (`:856-895`), and `admin_audit_log` sorts first among `public` tables. Today its policy is the discriminating one for `project.edit_entities` at project scope, as the census expects.
**How to avoid:** one policy with several arms names several permissions, so it stops being discriminating and other project-scope policies take its place for `project.edit_entities`; do not write a separate single-permission policy that asks `account.manage_projects` or any expected member at a scope other than the expected one (`:885-893`). Run file 25 and `yarn db:lint:sql` (check 9001: every policy must reach `user_can` or a listed helper) after the policy change. `24-legacy-removal.test.sql`'s RLS digest covers every table; re-run it.

### Pitfall 7: nullable columns change the generated types
**What goes wrong:** a consumer of `Tables<'admin_audit_log'>` no longer typechecks.
**Why:** `entity_type`, `entity_id` and `project_id` become `| null` in `packages/supabase-types/src/database.ts`.
**How to avoid:** the only TypeScript readers are `tests/tests/fixtures/admin/adminContestants.fixture.ts:480-490` and `perm-candidate-editing.ts` (both filter by `entity_id`); run `yarn typecheck:tests` and `yarn typecheck`. The history read in SQL filters on the entity (`508:521-523`) and is unaffected.

### Pitfall 8: two copies of the queue query drift
**What goes wrong:** the combined page shows a task the per-project page does not, or the reverse, after one of the two is changed.
**How to avoid:** the equality assertion of finding 5, seen failing once. State in the new function's header that its rules are `admin_pending_tasks`'s.

### Pitfall 9: a new definer function becomes a cross-tenant oracle
**What goes wrong:** `admin_project_people` or `admin_revoke_grant` tells a caller which project or grant ids exist, or returns addresses to a project editor.
**How to avoid:** Pattern 3; `REVOKE` from `PUBLIC` and `anon` (Supabase's default privileges make a new `public` function executable by anon); the census in `07-rpc-security.test.sql`; a pgTAP assertion per refused identity: project editor, another project's admin, another account's admin, an entity editor, a caller with no grant.

### Pitfall 10: the scoped-query guard and the adapter's project
**What goes wrong:** `yarn lint:check` fails on an undeclared RPC or table literal; or a method that needs no project cannot be called because the adapter cannot be constructed without one.
**Why:** check 2 and check 4 of `scripts/assert-project-scoped-queries.mjs`; `resolveProjectId` throws on a missing id (`supabaseAdapter.ts:29-38`).
**How to avoid:** add the dispositions in the plan that adds each call. Do not change the constructor or `resolveProjectId`: Phase 265 owns them, and in `single` mode there is always a project. Whether the central host can build a writer before a project is named is Phase 265's question (RES-06); record it for that phase.

### Pitfall 11: `yarn test:unit` is red before this phase starts
**What goes wrong:** a known failure hides a new one, or a new one is waved through as known.
**Why:** `apps/frontend/src/lib/components/labelWrap.test.ts` fails on the unchanged branch (STATE.md); turbo stops there, so Phase 262 ran the chained suites separately.
**How to avoid:** run the adapter's files directly (`yarn workspace @openvaa/frontend vitest run supabaseAdminWriter`), and compare the full unit run's failure list with the base's, by name.

### Pitfall 12: comment hygiene in SQL and TSDoc
**What goes wrong:** `yarn assert:comment-hygiene` or review rejects a header.
**How to avoid:** describe what the object is now; no "previously"; no plan, decision or requirement ids (not `ACC-03`, not `R6`); `see phase 266` is the only reference form.

## Code Examples

### The self check after the delete (shape)

```sql
-- Source: pattern of admin_detach_entity_editor, schema/507-admin-contestant-rpcs.sql:353-365
DELETE FROM public.grants g WHERE g.id = v_grant.id;

IF v_grant.user_id = v_uid AND NOT COALESCE(
     <the same user_can question the arm asked before the delete>, false) THEN
  RAISE EXCEPTION 'admin_revoke_grant: the grant is what authorises the caller to revoke it'
    USING ERRCODE = 'OV106';
END IF;

PERFORM private.audit_append(v_uid, p_project_id, NULL, 'grant.revoke', '{}', <details>, v_grant.user_id);
```

### A project-scope invitation through the existing function

```sql
-- Source: schema/506-invitation-rpcs.sql:65-67 (the item shape) and schema/305-invitations.sql:316-336 (who may)
SELECT public.create_invitations(
  '<project id>',
  '[{"scope": "project", "role": "editor", "email": "person@example.org"}]'::jsonb,
  false
);
```

### A refusal pinned in pgTAP

```sql
-- Source: tests/database/64-admin-audit-log.test.sql:96-102 and 00-helpers.test.sql
SELECT set_test_user ('authenticated', test_user_id ('admin_a'));
SELECT throws_ok (
  $$SELECT public.admin_revoke_grant (test_id ('project_a'), '<another project admin''s grant id>')$$,
  '42501',
  NULL,
  'REVOKE-GRANT: a project admin cannot revoke a project admin'
);
SELECT reset_role ();
```

### A typed outcome in the adapter

```typescript
// Source: apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts:602-612
const { error } = await this.supabase.rpc('admin_revoke_grant', { p_project_id: this.projectId, p_grant_id: grantId });
if (!error) return { type: 'ok' };
reportRpcFailure('admin_revoke_grant', error.code);
if (error.code === ADMIN_RPC_CODES.ownAuthority) return { type: 'own-authority' };
if (error.code === ADMIN_RPC_CODES.notFound) return { type: 'not-found' };
return rpcRefusalOf(error.code);
```

## Recommended plan split

Five plans. The three database plans are sequential because they share one migration file, its manifest line and the regenerated types.

| Wave | Plan | Requirements | Main files |
|------|------|--------------|------------|
| 1 | **01 The wider audit log** | ACC-05 (table, writer, triggers, claim rows, read policy) | `110`, `302`, `506` (`claim_invitations`), new `511`, new migration and manifest, new `83-...`, `64-...`, `labels.test.ts` re-run, `database.ts` |
| 2 | **02 Projects, people, revoke** | ACC-01, ACC-02, ACC-03 (and the `grant.revoke` row) | `511`, migration extended, `07-rpc-security`, new `84-`, `85-`, `86-...`, `database.ts` |
| 3 | **03 The combined queue** | ACC-04 | `511`, migration extended, `07-rpc-security`, new `87-...` with the equality assertion and the cost measurement, `database.ts` |
| 4 | **04 Typed admin-writer methods** | ACC-06, ACC-07 | new app-shared schema file and test, `index.ts`, `supabaseAdminWriter.ts` and its test, new integration test, `supabaseAdapter.type.ts`, `assert-project-scoped-queries.mjs`, docs and skills |
| 5 | **05 Close** | all | targeted E2E runs, migration number re-check against v2.20 and v2.21, the full run (orchestrator) |

The reply schemas of plan 04 can be written while the database plans run, since the reply shapes are fixed by this document; the methods need the regenerated types.

**Files this phase owns, and files it shares with wave B.**

| File | 266 | 265 | 267 | 268 |
|------|-----|-----|-----|-----|
| `schema/511-access-rpcs.sql`, pgTAP `83` to `87` | owns | no | no | no |
| `schema/110-admin-audit-log.sql`, `302-rls.sql` (audit policy), `506` (`claim_invitations`) | owns the named parts | no | 267 may add policies or columns for CFG-05 elsewhere in `302`/`303` | no |
| the migration and `migrations.manifest.json` | appends first | no | appends second | appends third |
| `packages/supabase-types/src/database.ts` | regenerates | no | regenerates if it adds SQL | regenerates if it adds SQL |
| `adminWriter/supabaseAdminWriter.ts` and its test | new methods, types, code map (appended) | constructor and project resolution only | STATIC-01's opt-in may add a method (roadmap flag for 267) | no |
| `supabaseAdapter.type.ts` | one line in the `ProjectScopedTable` union | `SupabaseAdapterConfig.projectId` | no | no |
| `supabaseAdapter.ts`, `dataProvider.ts`, `hooks.server.ts`, root layout data | **not touched** | owns | no | 268 shares `hooks.server.ts` with 265 |
| `scripts/assert-project-scoped-queries.mjs` | new dispositions | may change it for per-request projects | possibly one disposition | no |
| `packages/app-shared/src/data/schemas/index.ts` | one export line | no | `storedSettings.schema.ts` is 267's; the index is shared | no |
| `.claude/skills/database/*`, `apps/supabase/README.md` | audit, RPC and policy text | no | settings text | locale text |

Phases 265, 267 and 268 have no plans yet, so their columns are read from the roadmap's wave table, not from plans.

## State of the Art

| Old Approach | Current Approach | Impact |
|--------------|------------------|--------|
| The audit log is one contestant's history | one log for contestants, people, projects, domains and settings, with rows that need no project | downstream can show who gave whom access |
| A project's people are visible only as raw `grants` rows to the service role | two definer reads and one revoke under the invitation map | no service-role call from an admin screen |
| The pending-task queue is one project's | a second function pages one ordered queue over many | the per-project function is unchanged |
| The adapter invites only an entity's editor | project editor and admin invitations and invitation deletion are typed | no raw PostgREST call in downstream code |

**Arriving by rebase, not to be reimplemented:** `utils/refusalCodes.ts` (`REFUSAL_CODES`, `isRefusal`), the `name.approve` action, `private.audit_acting_write`, and address validation in `prepare_invitation`, all on `origin/akita-ship-wip`.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | The audit log is widened in place (one table) rather than given a second, project-independent table | Findings 1 | A second table avoids every rebase and coupling pitfall of the audit change (1, 3, 6, 7) but gives downstream two sources; the roadmap's flag speaks of a nullable `project_id`, which is why one table is recommended |
| A2 | Audit triggers record writes that have no signed-in actor (service role, owner) with a NULL actor | Findings 1; Pitfall 4 | If only signed-in writes should be recorded, the triggers return early on a NULL `auth.uid()`, the bootstrap's project creation leaves no row, and the E2E database holds far fewer rows |
| A3 | Project-level audit rows are read with `project.manage_editors` (project admin and up), account rows with `account.manage_admins`, global rows by a global admin | Findings 1 | If project editors should read settings rows they write, add an arm with `project.edit_app_settings` for those two actions |
| A4 | `admin_project_people` filters by scope and pages, instead of returning every entity editor of a project in one reply | Findings 3 | If "every grant" means one unpaged reply, drop the paging and accept a reply of thousands of rows |
| A5 | Account and global grants that reach a project are not listed among "the project's grants" | Findings 3 | If a project admin should see them, the function gains an arm and discloses the operator's admins' addresses to every project admin |
| A6 | A `STABLE` function called after a `DELETE` in the same `VOLATILE` plpgsql function sees the delete | Findings 4 | If pgTAP shows otherwise, compute the check before the delete as "authority held through a grant other than the target" in a private helper |
| A7 | ACC-06's "every TEN RPC" means `create_project` and `set_project_status`; `project_for_host` is Phase 265's | Findings 6 | A third method on the admin writer, and two callers of the host lookup |
| A8 | The one new refusal code is `OV106`; authority refusals stay `42501`, not-found `P0002`, bad arguments `22023`, as every existing admin RPC | Findings 4, 6 | If every refusal must be an `OV` code, three more codes and their mappings |
| A9 | No user-facing string is added: the adapter returns typed refusals and the downstream UI owns their wording | Project Constraints | If upstream must ship refusal messages, seven locales of text with no upstream screen to show them, and the i18n catalogue guards apply |
| A10 | The combined queue has no election filter and no status filter (suspended and archived projects contribute like any other) | Findings 5 | A filter argument and its tests |
| A11 | `claim_invitations` is not changed on `origin/akita-ship-wip` | Pitfall 1 | Read from the diff's hunk headers only; if it is, re-derive the re-issued body at the rebase |
| A12 | The migration may be created in plan 01 and extended in plans 02 and 03, as Phase 262 did | Findings 8 | If it must be written once, the three database plans merge into one |

## Open Questions

1. **Which real action writes a row with no project?**
   - What we know: under today's maps every listed action carries a project. The only writers of a no-project grant are the operator scripts.
   - What's unclear: whether the requirement is met by capability alone (schema, RLS and pgTAP over rows written through the private function as the owner), or wants the two grant scripts to record.
   - Recommendation: have `grant-global-admin.sql` and `grant-project-admin.sql` call `private.audit_append` (guarded by a `pg_proc` probe so they still run against an older database, as `bootstrap` scripts do), and extend `infra/scripts/check-bootstrap.sh`'s assertion 11. It adds `infra/` files to a database phase; say no and the capability is still proven in pgTAP.

2. **Does a project admin see open project-admin invitations?**
   - What we know: ACC-02 says a project admin sees "every grant and open invitation of the project, other project admins included". Roadmap criterion 1 says the list is "under the invitation read map", and that map shows a project-admin promise only to a holder of `account.manage_admins` (`305:286-296`). Ruling 3 is about seeing the project's other admins.
   - What's unclear: which wording wins for an open admin invitation.
   - Recommendation: grants are all listed, admins included; open invitations follow the read map, so a project admin sees editor and entity invitations and not an admin invitation. This is the narrower disclosure and matches the criterion; it is one predicate to change if the operator reads ACC-02 literally.

3. **What gate is "may manage a project's people"?**
   - Recommendation: `project.manage_editors` on the project, which a project admin, an account admin and a global admin hold and a project editor does not. Confirm with question 2.

4. **Is a bank-ID registration's grant a "grant claim"?**
   - What we know: `identity_entity_find_or_create` writes an entity editor's grant with no invitation and no signed-in caller (`506:1526`).
   - Recommendation: not recorded in this phase: it is not a claim, the function is re-issued nowhere else here, and the entity's creation is already visible as the entity. If the operator wants every grant recorded, it is one `audit_append` call and the `contestant-identity-provider` and `bank-auth` projects join the targeted runs.

5. **How much may the combined queue cost?**
   - What we know: not measured; the cost is about the sum of the per-project costs, recomputed for every page, under an 8 s statement timeout.
   - Recommendation: plan 03 measures it and records the figure. Levers if it is too slow: a cap on the list length (refused with `22023`), requiring a list beyond some number of reachable projects, or leaving archived projects out. Keyset paging would change the reply contract and is not recommended now.

6. **Does downstream need adapter methods for `project_domains`?**
   - What we know: domains are written through table policies with no RPC (`306:212-259`); ACC-06 and ACC-07 name no domain method; a "Domains page" is on the downstream list; custom domains are a later milestone; a project's subdomain is set by `create_project`.
   - Recommendation: out of this phase. The audit triggers cover whoever writes the table. If the operator wants list, add, promote and remove methods, that is new scope (it brings `OV101` to `OV104` into the adapter's map) and should be a requirement first.

7. **Where does a writer with no project come from on the central host?**
   - What we know: the adapter throws without a project id; "list my projects" needs none.
   - Recommendation: nothing here. Phase 265 (RES-06) decides how the central host builds an adapter before a project is named; this phase's methods must simply not read `this.projectId` where they do not need it.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Docker | local stack, isolated instances for `check:schema-equivalence` | yes; daemon not running until `openvaa-stack-up` | 29.9.3 | none |
| `openvaa-stack-up` | every `yarn db:*` and E2E command here | yes (`/usr/local/bin`) | n/a | none |
| Supabase CLI | reset, test, lint, types | yes (`/usr/local/bin/supabase`, workspace pin) | catalog pin | none |
| psql | `EXPLAIN` for the cost measurement, operator scripts | yes (`/usr/bin/psql`) | not read | `docker exec` psql in the db container |
| Node | scripts, vitest | yes | 24.21.0 | none |
| yarn | workspace commands | yes | 4.18.1 | none |
| Deno | Edge Function typecheck | not on PATH; devDependency of `@openvaa/supabase` | 2.9.6 pin | not needed: no Edge Function is edited |
| `slopcheck`, `ctx7` | research tooling | no | n/a | not needed: no package, no library question |

**Missing dependencies with no fallback:** none.

The host has 4 CPUs. The last full E2E run took about 56 minutes here (`tests/e2e-runs/264-full/results.json`, `duration` 3340 s), and a full run made while other executors loaded the host was red (`262-baseline-2`); make the closing run on a quiet host.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | pgTAP through `supabase test db`; vitest (adapter unit tests, app-shared schema tests, the live-stack integration test); Playwright through `tests/scripts/e2e-run.sh` |
| Config file | `apps/supabase/supabase/config.toml`; `apps/frontend/vitest.config.ts`; `tests/playwright.config.ts` |
| Quick run command | `yarn workspace @openvaa/supabase test:db` (after `openvaa-stack-up` and `yarn db:reset`); `yarn workspace @openvaa/frontend vitest run supabaseAdminWriter` |
| Full suite command | `yarn test:unit`, `yarn lint:check`, `yarn db:lint:sql`, `yarn check:schema-equivalence`, then the full E2E run |

Baseline before this phase: pgTAP `Files=90` on a reset database (Phase 262's last record was `Tests=4217`, before migration `00030` added assertions to file 34; re-read the count before plan 01's first commit). E2E: `tests/e2e-runs/264-full`, 1034 expected, 0 unexpected, 0 skipped, exit 0, wrapper exit 0, head `363314e97` (read from its `results.json`, `exit`, `wrapper-exit` and `head` files in this session).

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| ACC-01 | each fixture identity's project list; role is the widest grant; permission set equals what `user_can` answers; anon cannot execute | pgTAP | `yarn workspace @openvaa/supabase test:db` | no, Wave 0: `84-user-projects.test.sql` |
| ACC-02 | project admin, account admin and global admin read; project editor, entity editor, another project's admin and a caller with no grant are refused; admins are listed; no code hash or pending address is returned; placeholder address is null | pgTAP | same | no, Wave 0: `85-project-people.test.sql` |
| ACC-03 | each arm allowed and each refusal (`42501`, `P0002`, `22023`); a project admin cannot revoke a project admin; an account and a global admin can; an account or global grant is not revocable; the self rule under a matrix changed in the transaction (`OV106`); the caller keeps authority after revoking a narrower own grant | pgTAP | same | no, Wave 0: `86-revoke-grant.test.sql` |
| ACC-04 | rows name their project; one order across two projects; offset and limit page across the project boundary; a project without `project.edit_entities` contributes nothing whether listed or not; equality with `admin_pending_tasks` per project | pgTAP | same | no, Wave 0: `87-pending-tasks-across.test.sql` |
| ACC-05 | one row per action (claim, revoke, invitation insert and delete, project create, status, domain insert, primary, delete, settings, customization); a row with no project and one with only an account; each reader arm and each refused reader; no address in any row; a project delete with dependants succeeds; the table still refuses API writes | pgTAP | same | no, Wave 0: `83-audit-scope.test.sql`; yes, edit `64-admin-audit-log.test.sql` |
| ACC-05 | the entity action list still equals the app's list | vitest | `yarn workspace @openvaa/frontend vitest run labels` | yes |
| ACC-06, ACC-07 | each method sends the exact RPC name and arguments; each SQLSTATE maps to its outcome; a malformed reply is a failure and logs no value | vitest (mock client) | `yarn workspace @openvaa/frontend vitest run supabaseAdminWriter.test` | yes, extend |
| ACC-06, ACC-07 | each method against the real functions through a signed-in session; each `OV` code observed as its typed outcome; a project invitation created and deleted, with its two audit rows | vitest (live stack) | `SUPABASE_URL=... yarn workspace @openvaa/frontend vitest run supabaseAdminWriter.integration` | no, Wave 0 |
| ACC-06 | reply schemas accept the functions' shapes and refuse an extra key | vitest | `yarn workspace @openvaa/app-shared test:unit` | no, Wave 0 |
| all | censuses, hardening, matrix conformance, RLS digest unchanged or updated on purpose | pgTAP | suite (`07`, `60`, `25`, `24`) | yes |
| all | schema and migrations agree; advisors; types; guards | checks | `yarn check:schema-equivalence`, `yarn db:lint:sql`, `yarn lint:check` | yes |
| all | the existing invitation, claim, settings and project paths still work with the triggers in place | E2E, targeted | one wrapper run per project below | yes |

**Negative controls (each new guard seen failing once, then restored):**

| Guard | Mutation | Expected red |
|-------|----------|--------------|
| people gate | the `user_can` check of `admin_project_people` replaced by `true` | the project-editor and other-project refusals in `85` |
| revoke map | the project-admin arm asking `project.manage_editors` | "a project admin cannot revoke a project admin" in `86` |
| self rule | the post-delete check removed | the `OV106` assertion in `86` |
| permission set | an entity grant's whole matrix row unioned in | the `user_can` equality in `84` |
| queue authority | the working-set filter removed | "a project without `project.edit_entities` contributes no rows" in `87` |
| queue equality | one predicate changed in the combined body | the per-project equality in `87` |
| audit triggers | one trigger dropped | that action's row assertion in `83` |
| audit read | the project arm asking `project.edit_entities` | "a project editor reads no people row" in `83` |
| no address | `details` built from the whole row | the address assertion in `83` |
| adapter map | the `OV106` arm removed | the unit test and the integration test for that outcome |

### Sampling Rate
- **Per task commit:** the pgTAP suite and `yarn db:lint:sql` for a database task; the named vitest file for an adapter task.
- **Per plan close:** `yarn check:schema-equivalence`, `yarn lint:check`, `yarn typecheck`; the full unit run compared by failure name with the base (Pitfall 11).
- **Targeted E2E, after the last code commit** (one `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/266-<project> --no-db-reset --no-watch --project <p>` run each, after `openvaa-stack-up` and a `yarn db:reset` that applied the migration). The phase changes no route, so these are the projects whose tests drive what the triggers and the re-issued function serve:

| Project | What it exercises |
|---------|-------------------|
| `invitation-contract` | invitation insert and delete, `claim_invitations` |
| `admin-account-flows` | a project-admin invitation claimed in the Admin App |
| `contestant-email-registration`, `contestant-code-registration` | claims of entity invitations |
| `admin-contestants` | entity invitations created and replaced, the contestant history read |
| `admin-nomination-review` | the pending-tasks page, as the control that the per-project function is untouched |
| `candidate-mail` | writes and restores keys of the settings row |
| `storage-cleanup` | creates and removes projects through `ensureProject` (the cascade) |
| `voter-journey` | the base dataset's seeding through every audited table |

  Phase 262 assumed a `--project` run pulls its own setup dependencies and then covered the projects with the full run instead; that assumption is still unverified here.
- **Phase gate:** one complete full E2E run on a quiet host, judged against `264-full` with delta 0 (no spec added, renamed or removed), before `/gsd:verify-work`.

### Wave 0 Gaps
- [ ] `apps/supabase/supabase/tests/database/83-audit-scope.test.sql` (ACC-05)
- [ ] `apps/supabase/supabase/tests/database/84-user-projects.test.sql` (ACC-01)
- [ ] `apps/supabase/supabase/tests/database/85-project-people.test.sql` (ACC-02)
- [ ] `apps/supabase/supabase/tests/database/86-revoke-grant.test.sql` (ACC-03)
- [ ] `apps/supabase/supabase/tests/database/87-pending-tasks-across.test.sql` (ACC-04)
- [ ] A project editor identity, a second account's admin and a second project with tasks, built inside those files (the shared fixture has none)
- [ ] `apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.integration.test.ts`, and its line in the `dev-seed-integration` CI job
- [ ] `packages/app-shared/src/data/schemas/projectAdministration.schema.test.ts`
- [ ] The pgTAP test count re-read on a reset database before the first commit

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | unchanged |
| V3 Session Management | no | unchanged; a revoked grant is denied at once because RLS reads the table |
| V4 Access Control | yes | `user_can` over `public.grants` in every new function; the invitation insert map restated in the revoke function and pinned arm by arm; RLS arms on the audit log; EXECUTE revoked from `anon` and `PUBLIC` |
| V5 Input Validation | yes | enum-typed arguments; `22023` for null or malformed arguments; zod on every reply; the address validated before a project invitation |
| V6 Cryptography | no | none used |
| V7 Logging | yes | the audit rows themselves; the adapter logs a call name and an SQLSTATE and never a value |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| A project editor lists the project's admins and their addresses | Information disclosure | the people gate asks `project.manage_editors`; project-level audit rows are not readable with `project.edit_entities` |
| A definer function tells a caller which project or grant ids exist | Information disclosure | authority before existence; `P0002` only to an authorised caller |
| A project admin removes a peer admin, or an editor removes an admin | Elevation of privilege | the revoke map mirrors the insert policy; each refusal pinned |
| An admin revokes the grant that authorises them and leaves a project with nobody able to manage it through the call | Denial of service | the post-delete authority check, `OV106` |
| A caller passes another project's id to the combined queue | Information disclosure | the working set is filtered by `user_can` per project; an unauthorised id contributes nothing |
| An invitee's address is copied into the audit log | Information disclosure | `details` built from named columns; asserted |
| An audit row is forged or removed | Repudiation, tampering | no API role holds INSERT, UPDATE or DELETE; the writer is owner-only; the actor is `auth.uid()`, never an argument, in triggers |
| A new `public` function is callable by anon through default privileges | Elevation of privilege | explicit `REVOKE ... FROM PUBLIC, anon`; the `07-rpc-security` censuses |
| A definer function with a mutable search path | Elevation of privilege | `SET search_path = ''` and schema-qualified names; `60-function-hardening` |
| A write path that bypasses the audit | Repudiation | triggers on the tables, not calls in the adapter |
| A project invitation with no address becomes a code nobody holds | Denial of service | the adapter method requires and checks an address |

## Sources

### Primary (HIGH confidence): read in this session
- `.planning/workstreams/multi-tenant/REQUIREMENTS.md`, `ROADMAP.md`, `STATE.md`; `.planning/research/multi-tenant/AUDIT.md` §§ 1, 3, 7, 12, 13
- `.planning/workstreams/multi-tenant/phases/262-tenancy-data-model-and-lifecycle/`: `262-RESEARCH.md`, `262-VERIFICATION.md`, `262-01-SUMMARY.md`, `262-06-SUMMARY.md`, and the gate lines of `262-02` to `262-05-SUMMARY.md`
- `apps/supabase/supabase/schema/`: `000-enums.sql`, `001-role-settings.sql`, `106-app-settings.sql`, `110-admin-audit-log.sql`, `300-auth-tables.sql`, `301-auth-functions.sql` (matrix, `grant_reaches_project`, `user_can`, `get_user_project_grants`), `302-rls.sql` (the audit, settings and projects policies), `305-invitations.sql`, `306-project-domains.sql` (the delete guard), `506-invitation-rpcs.sql` (`create_invitations`, the open and mode helpers, `claim_invitations`), `507-admin-contestant-rpcs.sql`, `508-...` (history read, `admin_audit_record`), `509-...` (`admin_pending_tasks`), `510-tenancy-rpcs.sql`
- `apps/supabase/supabase/tests/database/`: `00-helpers`, `07-rpc-security`, `25-matrix-conformance`, `60-function-hardening`, `64-admin-audit-log`, and the audit reads of `66`, `67`, `70`
- `apps/supabase/scripts/lint-schema.mjs`, `apps/supabase/README.md`, `apps/supabase/package.json`, `migrations.manifest.json`
- `apps/frontend/src/lib/api/adapters/supabase/`: `adminWriter/supabaseAdminWriter.ts` in full and the head of its test, `supabaseAdapter.ts`, `supabaseAdapter.type.ts`, `dataWriter/supabaseDataWriter.ts` (`REFUSAL_CODES`), the header of `supabaseDataWriter.integration.test.ts`; `lib/api/adminWriter.ts`, `lib/api/dataProvider.ts`; `routes/admin/(protected)/+layout.server.ts`, `pending-tasks/+page.server.ts`; `lib/admin/contestants/labels.test.ts`
- `scripts/assert-project-scoped-queries.mjs` (lists and checks), `scripts/assert-adapter-casts.mjs`, root `package.json`; `packages/supabase-types/RPC-NULLABILITY.md`; `packages/app-shared/src/data/schemas/nominationReview.schema.ts`
- `tests/playwright.config.ts` (project names), `tests/e2e-runs/264-full/` (`results.json`, `exit`, `wrapper-exit`, `head`), `.github/workflows/main.yaml` (job names)
- `git ls-tree`, `git diff --stat HEAD...<branch>` and `git show` on `origin/feat/admin-content-editing` (`405d88855`), `origin/feat/voter-production-readiness`, `origin/akita-ship-wip`, fetched in this session
- `.claude/skills/database/SKILL.md`, `schema-reference.md`, `extension-patterns.md` (the audit, definer-nesting and refusal-code passages)

### Secondary (MEDIUM confidence)
- PostgreSQL documentation, function volatility categories (snapshot of `STABLE` functions): https://www.postgresql.org/docs/current/xfunc-volatility.html, cited from memory of the page and not fetched in this session

### Not observed
- No stack was started; no SQL, pgTAP, unit, integration or E2E command was run. The pgTAP test count after migration `00030` was not read.
- The cost of `admin_pending_tasks`, and of a combined query, was not measured.
- Whether the SQL formatter keeps `CHECK (action IN (` as the opening of a reworded constraint.
- Whether `claim_invitations` differs on `origin/akita-ship-wip` beyond what the diff's hunk headers show.
- `packages/dev-seed/tests/projectScopingGate.test.ts` and the body of `assert-rpc-return-nullability.mjs` were not read; whether the latter also enumerates `private` functions is unknown, which is one more reason to return `jsonb`.
- Plans of Phases 265, 267 and 268 (none exist).
- `rls-policy-map.md` and the `ship-review-stack`, `openvaa-pr` skills were not read end to end; the `components`, `data`, `matching` and `filters` skills do not apply to this phase.

## Metadata

**Confidence breakdown:**
- What exists today: HIGH, read at file:line
- Audit design (triggers, table shape, policy): MEDIUM; depends on A1, A2, A3 and on pgTAP for the cascade and census pitfalls
- Projects, people and revoke: MEDIUM-HIGH for the map (it is the existing policy), MEDIUM for the self check until A6 is proven
- Combined queue: MEDIUM for correctness (a second copy pinned to the first), LOW for cost (unmeasured)
- Adapter: HIGH for the pattern, MEDIUM for the exact method set (A7, Open Question 6)
- Rebase exposure: HIGH that the listed files change on the base; MEDIUM on A11

**Research date:** 2026-12-13
**Valid until:** the rebase onto `akita-ship-wip` (migration numbers, `110`, `302`, `506`, `507`, `509` and the admin writer all change under it) or 30 days, whichever comes first
