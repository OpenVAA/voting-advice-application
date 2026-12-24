# Phase 266: operator round

**Phase:** 266 Authority, Queue and Audit RPCs (workstream `multi-tenant`, v2.22)
**Written:** 2026-12-13, with the plans
**How to answer:** tick one box per item. The ★ box is the research's recommendation, and **every plan is written at the ★**. Leave an item as it is to accept the ★. Each item names the plan and task that change if another box is ticked, so a different answer is a located edit, not a re-plan, unless the item says otherwise.

Plan 266-01's first task reads this file. It stops and hands back only when a non-★ box is ticked whose change is marked **stop** below (a change the plans do not already cover). For every other non-★ box, the executor of the named task applies the named change.

Research references are to `266-RESEARCH.md` (Open Questions 1–7, Assumptions A1–A12).

---

## Open questions

### Q1. Do the operator grant scripts record an audit row? (research Open Question 1)

Under today's maps no API action writes a row with no project; the only writers of an account or global grant are the two operator scripts, which run as `postgres` with no signed-in user.

- [x] ★ **Yes.** `infra/scripts/grant-global-admin.sql` and `grant-project-admin.sql` record a `grant.assign` row through `private.audit_append`, behind a probe so they still run against a database without the function, and `infra/scripts/check-bootstrap.sh` asserts it. The pgTAP proof of rows with no project (plan 266-01) is kept either way.
- [ ] **No.** The capability is proven in pgTAP alone.
  - Change: delete `266-04-PLAN.md` (one plan, one task); remove `266-04` from the `depends_on` of `266-06` and of `266-07` (plan 06 depends on it only so its database-skill paragraph can read the SUMMARY). Plan 266-06 Task 2 already mentions the operator rows only when `266-04-SUMMARY.md` exists. Nothing else moves: the `grant.assign` action stays in the constraint because plan 266-01's pgTAP writes it.

### Q2. Does a project admin see open **project-admin** invitations? (Open Question 2)

ACC-02 says a project admin sees "every grant and open invitation ... other project admins included". The roadmap's criterion 1 says the list follows "the invitation read map", which shows a project-admin promise only to a holder of `account.manage_admins`.

- [x] ★ **Grants: all, admins included. Open invitations: the read map.** A project admin sees open editor and entity invitations, and every project-scope grant including other admins', but not an open invitation that promises a project admin's grant. Account and global admins see that too.
  - **This ★ narrows ACC-02's own words.** ACC-02 reads "A project admin sees every grant and open invitation of the project, other project admins included"; at the ★ a project admin does **not** see an open project-admin invitation in `admin_project_people`. Confirm the narrowing by leaving the ★ ticked, or tick the box below to take ACC-02 literally. The phase's verification records ACC-02 as met at the ★ with this narrowing named.
- [ ] **ACC-02 literally.** A project admin also sees open project-admin invitations.
  - Change: plan 266-02 Task 1, the invitation filter of `admin_project_people` drops the `account.manage_admins` arm (one predicate), and the assertion "a project admin does not see an open project-admin invitation" in `85-project-people.test.sql` flips to "sees it". The negative control is unchanged.

### Q3. Which permission is "may manage a project's people"? (Open Question 3)

- [x] ★ **`project.manage_editors` on the project.** Held by a project admin, an account admin and a global admin; not by a project editor or an entity editor.
- [ ] **`account.manage_admins` on the project's account.** Only account and global admins list people; a project admin is refused.
  - Change: plan 266-02 Task 1, the gate of `admin_project_people` and the `P0002` authority branch; `85` flips the project-admin cases to `42501`. This contradicts ACC-02's "a project admin sees every grant" and roadmap criterion 1: **stop** (a requirement change first).

### Q4. Is a bank-ID registration's grant recorded as a claim? (Open Question 4)

`identity_entity_find_or_create` writes an entity editor's grant with no invitation and no signed-in caller.

- [x] ★ **No.** It is not a claim, and the entity's creation is visible as the entity.
- [ ] **Yes.** Every grant an API path writes is recorded.
  - Change: plan 266-01 Task 3 also re-issues `public.identity_entity_find_or_create` (`506-invitation-rpcs.sql`) with one `private.audit_append(NULL, <project>, NULL, 'grant.claim', '{}', <details>, <user>)` after its grant insert, in `schema/` and in the migration; `83-audit-scope.test.sql` gains one assertion; plan 266-07 Task 1 adds the targeted runs `contestant-identity-provider` and `bank-auth`. Before applying, the executor re-checks that `origin/akita-ship-wip` does not change that function (`git diff HEAD...origin/akita-ship-wip -- apps/supabase/supabase/schema/506-invitation-rpcs.sql`), and stops if it does.

### Q5. How much may the combined queue cost? (Open Question 5)

Not measured yet. `authenticated` runs under an 8 s statement timeout.

- [x] ★ **Measure and record; no lever now.** Plan 266-03 Task 2 measures the combined call over several seeded projects. If the reachable-set call takes more than 4 s (half the timeout) on this host, the executor records the figure and hands back before the phase closes, and this item is asked again with the figure.
- [ ] **Cap the list.** A given list longer than 20 projects, or a NULL list when the caller reaches more than 20, is refused with `22023`.
  - Change: plan 266-03 Task 1, one guard at the top of `admin_pending_tasks_across` and two assertions in `87-pending-tasks-across.test.sql`; plan 266-05 Task 2 maps the `22023` to `invalid` in `listPendingTasksAcross`.
- [ ] **Leave archived projects out** of the working set.
  - Change: plan 266-03 Task 1, one predicate on the working set and one assertion in `87`; this also answers A10 differently.

### Q6. Does downstream need adapter methods for `project_domains`? (Open Question 6)

- [x] ★ **Not in this phase.** No requirement names them; the audit triggers record whoever writes the table.
- [ ] **Yes.** List, add, promote and remove methods, with `OV101`–`OV104` mapped.
  - Change: new scope. **stop**: it becomes a requirement first, then a plan.

### Q7. Where does a writer with no project come from on the central host? (Open Question 7)

- [x] ★ **Phase 265's question (RES-06).** This phase's cross-project methods simply never read `this.projectId`.
- [ ] **This phase decides it.**
  - Change: touches `supabaseAdapter.ts`, which Phase 265 owns. **stop**.

---

## Assumptions that are operator choices

### A1. One audit table, widened in place

- [x] ★ `public.admin_audit_log` gains a nullable project, a nullable entity pair, `account_id`, `subject_user_id` and `details`, a second action constraint and a rewritten read policy.
- [ ] A second, project-independent table.
  - Change: rewrites plan 266-01 and the read side of plans 266-02 and 266-06. **stop** (re-plan of plan 266-01).

### A2. Writes with no signed-in actor are recorded

- [x] ★ The triggers record service-role and owner writes (dev-seed, the E2E helpers, the bootstrap) with `actor_id` NULL.
- [ ] Only signed-in writes are recorded.
  - Change: plan 266-01 Task 3, each trigger function returns early when `auth.uid()` is NULL; `83` gains one assertion that an owner write leaves no row. Plan 266-04's operator rows are unaffected (they call the writer directly). The one-predicate narrowing of `72-admin-nomination-actions.test.sql` in plan 266-01 Task 3 is then not needed to keep file 72 green; it stays (it is right either way) and the SUMMARY says it was not seen red.

### A3. Who reads project-level audit rows

- [x] ★ Rows with a project and no entity: `project.manage_editors` (project admin and up). Rows with only an account: `account.manage_admins` on it. Rows with neither: a global admin.
  - **Accepted at the ★: the audit log tells a project admin what the people list hides (Q2).** The `invitation.insert`, `invitation.delete` and `grant.claim` rows of an open project-admin invitation are project rows, read with `project.manage_editors`, so a project admin reads that such an invitation exists, its id, its role and the `actor_id` of the account or global admin who made it. No row holds an address. The ★ accepts this on purpose: the people list keeps the invitation read map, the audit log is a record of what happened in the project, and a project admin already sees every admin's grant once it is claimed. Tick the box below instead to make the two rules agree.
- [ ] Project admins do not read the audit rows of a project-admin invitation.
  - Change: plan 266-01 Task 2, the project arm of the read policy gains `AND (action NOT IN ('invitation.insert', 'invitation.delete') OR details ->> 'role' IS DISTINCT FROM 'admin' OR user_can('account', private.project_account_id(project_id), 'account.manage_admins'))` (each `user_can` in a scalar sub-select); `83` gains two assertions (`admin_a` reads no `invitation.insert` row of a `(project, admin)` invitation; `account_admin_a` reads it) and a control that drops the predicate. Re-run `25-matrix-conformance` (the arm names one more permission).
- [ ] Project editors also read the `settings.write` and `customization.write` rows of their project.
  - Change: plan 266-01 Task 2, one more arm in the read policy, `action IN ('settings.write', 'customization.write') AND user_can('project', project_id, 'project.edit_app_settings')`; `83` gains a project-editor read assertion and its control. Re-run `25-matrix-conformance` (the policy names one more permission).

### A4. The people list is filtered and paged

- [x] ★ `admin_project_people(p_project_id, p_scope, p_offset, p_limit)`: an optional scope filter (`project` or `entity`), offset and limit clamped to 1..200, and a total for each list.
- [ ] One unpaged reply with every grant and invitation.
  - Change: plan 266-02 Task 1 drops the three arguments and the totals; plan 266-05 Tasks 1 and 2 drop them from the schema and the method.

### A5. Grants that reach the project from above are not listed

- [x] ★ Only grants **of** the project (its project-scope grants and its entities' editor grants). Account and global admins who reach the project are not listed, so a project admin does not learn the operator's admins' addresses.
- [ ] They are listed too.
  - Change: plan 266-02 Task 1, one `UNION` arm over account grants on the project's account and global grants; `85` gains the assertion that a project admin sees `account_admin_a` and `super_admin` with their addresses.

### A7. `project_for_host` is not an admin-writer method

- [x] ★ ACC-06's "every TEN RPC" means `create_project` and `set_project_status`; `project_for_host` is the frontend server's host lookup and Phase 265's.
  - **This ★ narrows ACC-06's own words.** ACC-06 reads "Every RPC added in TEN"; at the ★ `project_for_host`, which TEN added, gets **no** admin-writer method in this phase and is left to Phase 265. Confirm the narrowing by leaving the ★ ticked, or tick the box below. The phase's verification records ACC-06 as met at the ★ with this narrowing named.
- [ ] The admin writer also gets a `projectForHost(host)` method.
  - Change: plan 266-05 Task 2, one method, one unit test, one guard disposition (`scoped-by-identity: the host names the project`).

### A8. One new refusal code

- [x] ★ `OV106` (the caller would revoke the grant that authorises the call). Authority stays `42501`, not-found `P0002`, bad arguments `22023`, as in every existing admin RPC.
- [ ] Every new refusal gets its own `OV` code.
  - Change: plans 266-02 Tasks 1 and 2, 266-03 Task 1 (the `RAISE` codes and the `throws_ok` codes), 266-05 Task 2 (the code map). Codes would be `OV107` and up.

### A9. No user-facing string upstream

- [x] ★ The adapter returns typed refusals; the downstream UI owns their wording. No message, no seven-locale text.
- [ ] Upstream ships refusal messages for the new outcomes.
  - Change: a new plan for seven-locale messages with the i18n catalogue guards. **stop**.

### A10. The combined queue has no election and no status filter

- [x] ★ Suspended and archived projects contribute like any other; an election belongs to one project, so there is no election filter.
- [ ] A status filter argument.
  - Change: plan 266-03 Task 1, one argument and its assertions; plan 266-05 Tasks 1 and 2.

### A12. One migration, created in plan 01 and extended in plans 02 and 03

- [x] ★ As Phase 262 did: plan 266-01 creates `00031_authority_queue_and_audit.sql` (number provisional), plans 266-02 and 266-03 extend it, and each extension refreshes its `migrations.manifest.json` sha in the same commit.
- [ ] Written once, at the end.
  - Change: plans 266-01 to 266-03 merge into one plan. **stop** (re-plan).

---

## Choices the plans make that the research left to the planner

These are not research assumptions, but they are visible to downstream and cheap to change now.

### P1. The audit action names

- [x] ★ `grant.claim`, `grant.revoke`, `grant.assign` (an operator script's grant), `invitation.insert`, `invitation.delete`, `project.create`, `project.status`, `domain.insert`, `domain.primary`, `domain.delete`, `settings.write`, `customization.write`. `invitation.create` is not reused: it is already an entity action.
- [ ] Other names (write them here): ______
  - Change: plan 266-01 Tasks 1 and 3 (the second constraint and the trigger bodies), `83`, plan 266-04 if it runs. The names are in no TypeScript list.

### P2. Which project the per-project people methods act on

- [x] ★ `listProjectPeople`, `revokeGrant`, `inviteProjectMember` and `deleteInvitation` act on the adapter's own project (`this.projectId`), like every existing admin-writer method. `createProject`, `setProjectStatus`, `listMyProjects` and `listPendingTasksAcross` take their ids as arguments and never read `this.projectId`.
- [ ] The four per-project methods take a project id argument too.
  - Change: plan 266-05 Tasks 2 and 3, the four signatures, their unit tests, and their guard dispositions (still `requires p_project_id`). Plan 266-06's integration test passes the id.

### P3. The combined queue's row shape

- [x] ★ Each row is `{ "project_id": <uuid>, "task": <the row admin_pending_tasks returns> }`, so the reply schema reuses the per-project row schema unchanged and the pgTAP equality compares `task` with the per-project row byte for byte.
- [ ] Flat rows: `project_id` added beside the per-project row's own keys.
  - Change: plan 266-03 Task 1 (the row builder and the equality, which then strips `project_id`), plan 266-05 Task 1 (each of the five row arms of the queue schema is extended, which needs the arms exported from `nominationReview.schema.ts`).

---

## Informational (no choice)

- **A6** (a `STABLE` `user_can` called after a `DELETE` in the same `VOLATILE` function sees the delete) is proven by pgTAP in plan 266-02 Task 2, which also carries the fallback if it does not hold.
- **A11** was checked while planning: `git diff HEAD...origin/akita-ship-wip -- apps/supabase/supabase/schema/506-invitation-rpcs.sql` has no hunk past line 1415, and `claim_invitations` is at lines 1660–1745 on this branch, so the base does not change it. Plan 266-07 re-checks it on the integrated tip.
