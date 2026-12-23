# Phase 266 plan check: ISSUES FOUND

**Phase:** 266 Authority, Queue and Audit RPCs (workstream multi-tenant)
**Plans checked:** 7
**Issues:** 1 blocker, 7 warnings

Evidence is from reading the tree at `bba5926d0` and the baseline run's `results.json`. Docker was not running and nothing was executed: no stack, no SQL, no pgTAP, no unit test. Where a finding is a prediction about a test's outcome, it says what it was read from.

## Blocker (must fix)

### 1. [verification soundness] The audit triggers turn an existing pgTAP assertion red, in a file plan 01 may not touch (266-01, Task 2)

`72-admin-nomination-actions.test.sql` lines 842 to 856 count every audit row of project A and expect 0 (`'ACTIONS: stale rows write no audit row'`). The count has no entity and no action filter.

- **Why it goes red:** the file calls `create_test_data()` (line 25), which inserts project A and its settings row `{"theme":"light"}` as the owner (`00-helpers.test.sql` 485 and 574 to 576). With plan 01's triggers and the operator round's A2 at its ★ (owner writes are recorded), project A holds a `project.create` and a `settings.write` row before the file's first assertion. The file has no `DELETE FROM public.admin_audit_log` before line 842.
- **Why the plan does not cover it:** file 72 is not in `files_modified`, the execution constraints say to stay inside that list, and the plan's verification names `72` among the files that are green. Research Pitfall 4 says the existing audit assertions of 66, 67, 70 and 72 "filter by entity or action"; that holds for 66, 67 and 70 and not for this one.
- **Rebase exposure:** `git diff --stat HEAD...origin/akita-ship-wip` shows about 200 changed lines in file 72, so the same filter is needed again on the base's version.

The other unfiltered count, `70-act-as.test.sql` 1375 to 1480, compares the table's size before and after contestant writes; no audited table is written in between, so it holds and needs no edit.

Edits in `266-01-PLAN.md`:

**Edit 1a, frontmatter `files_modified` and Task 2 `<files>`.** Add:
```
apps/supabase/supabase/tests/database/72-admin-nomination-actions.test.sql
```

**Edit 1b, Task 2 `<action>`.** After Task 2's own sentence ``Write the tests above and see them red.`` (line 261; the same sentence also stands in Task 1 at line 198) add:
```
**An existing assertion the triggers move.** `72-admin-nomination-actions.test.sql` lines 842 to 856 count every audit row of project A and expect 0. `create_test_data()` inserts project A and its settings row as the owner (`00-helpers.test.sql` 485 and 574 to 576), so with the triggers in place the project holds a `project.create` and a `settings.write` row before that assertion. See it red once the triggers exist, then add `AND entity_id IS NOT NULL` to that one count (the assertion is about nomination actions, which write entity rows). Change nothing else in the file; its `plan (97)` stays. For the SUMMARY's rebase notes: `origin/akita-ship-wip` rewrites this file, and the base's version of the assertion needs the same filter.
```

**Edit 1c, Task 2 `<acceptance_criteria>`.** Add:
```
- `git diff <plan start> -- apps/supabase/supabase/tests/database/72-admin-nomination-actions.test.sql` shows one added predicate and nothing else, and the file is green.
```

## Warnings (should fix)

### W1. [threat model] The service role can still write the audit table (266-01, Task 1)

Truth 5 says "No API role can insert, change or delete an audit row", and T-266-05 is marked mitigated. `110-admin-audit-log.sql` revokes the table from `PUBLIC`, `anon` and `authenticated` only, and the repository has no `ALTER DEFAULT PRIVILEGES`; Phase 262's plan check (its W3) records that default privileges give all three API roles every right on a new `public` table; nothing was run here to measure it. So the plan revokes `private.audit_append` from `service_role` by name while `service_role` keeps INSERT, UPDATE, DELETE and TRUNCATE on the table itself. The only pin is `admin_a`. The E2E fixtures read the table as the service role (`tests/tests/fixtures/contestant/perm-candidate-editing.ts`), so SELECT must stay.

Pick one, in Task 1:

- **Close it.** In `schema/` and the migration: `REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.admin_audit_log FROM service_role` (SELECT stays). In file 83: `has_table_privilege('service_role', 'public.admin_audit_log', 'INSERT')` and the same for UPDATE and DELETE are false. Run the seed smoke of Task 2 after it.
- **Or state it.** Reword truth 5 and T-266-05 to "`anon` and `authenticated`", and say in the table's header comment that the service role, which bypasses row-level security, is trusted not to write it.

### W2. [disclosure] The audit log shows a project admin what the people list hides, and the no-address guard is test data only (266-01 Task 2, 266-02 Task 1)

No planned reply or audit row can hold an address or a code hash: every `details` is built from named columns, `fields` holds key names, the people reply names its columns and is parsed by strict schemas, and the adapter logs a call name and a code. Three residues:

1. Operator round Q2 (★) hides an open project-admin invitation from a project admin in `admin_project_people`. The same promise's `invitation.insert`, `invitation.delete` and `grant.claim` rows are project rows, read with `project.manage_editors`, so the project admin reads that the invitation exists, its id, its role and the `actor_id` of the account or global admin who made it. No address is in them. The two rules should agree on purpose: add one sentence to operator round A3 that this is accepted, or the alternative as a located change (the project arm excludes rows whose `details ->> 'role'` is `admin` unless the reader holds `account.manage_admins`).
2. The "no `@`" assertion covers the rows the test wrote. The structural guard is the grep for `to_jsonb(NEW)` and `row_to_json`, which does not see `NEW.email` named in a `jsonb_build_object`. At plan 01's commits `511-access-rpcs.sql` holds only the writer and the triggers, so add to Task 2's acceptance criteria: `grep -n "email" apps/supabase/supabase/schema/511-access-rpcs.sql` matches nothing.
3. `settings.write` and `customization.write` store top-level JSON keys in `fields`. They are the writer's own key names; nothing to change, but say so in the table's header beside "names, never values".

### W3. [task_completeness] One revoke refusal has no pin, and the permission formula differs from `user_can` for one grant shape (266-02)

- **Task 2.** The map's last row, "any other `(scope, role)` of the project: no arm: 42501", has no assertion. `public.grants` admits an `(entity, admin)` grant (`301-auth-functions.sql`, the fall-through arm of the matrix). Add to `86`: as the owner, an `(entity, admin)` grant on `candidate_a`; `admin_a` and `super_admin` revoking it are each refused `42501` and the grant stays.
- **Task 1.** `<interfaces>` gives a reaching entity grant `project.read_structure` unconditionally. `user_can` first asks whether the verb is in the grant's own matrix row (`301-auth-functions.sql`, "Half 1"), which is empty for `(entity, admin)`, so `user_can('project', id, 'project.read_structure')` is false there and the function would report a permission the database refuses. Change the rule to "plus `project.read_structure` for a reaching entity grant whose own row `grant_role_permissions(g.scope, g.role, g.target_type)` holds it", and add a local identity holding only an `(entity, admin)` grant to the equality assertion of `84` (it is listed, with an empty permission set).

### W4. [wave 2] Plans 02 and 04 share no file and no database state; three loose ends

Confirmed by reading: plan 02 writes under `apps/supabase/`, `packages/supabase-types/` and `.claude/skills/database/`; plan 04 writes three files under `infra/scripts/`. Plan 02 uses the shared stack (54321 to 54324) and, for `check:schema-equivalence`, the instances `eq-m` and `eq-s` on 55400 and 55500. Plan 04's `check-bootstrap.sh` builds its own instance `bootstrap-check` on 55600 from the worktree's migrations and reaches it only through `docker exec`. Neither harness stops or prunes anything it did not start.

- **`openvaa-stack-up` in plan 04.** It starts dockerd, the shared Supabase stack and restarts the edge runtime; plan 04 needs only dockerd. If both executors find Docker down, both start it. In plan 04's execution constraints, replace "`openvaa-stack-up` if `docker info` fails" with: "if `docker info` fails, hand back: the orchestrator brings Docker and the stack up before wave 2".
- **Other phases on the shared database.** The guard of plans 01 to 03 and 06 looks for `e2e-run.sh` and `playwright` only. A wave B sibling's executor (267 and 268 may each append a migration) that runs `yarn db:reset` from its own worktree rebuilds the shared database without migration 00031 under a running suite or control. Either the orchestrator runs the database plans of wave B one at a time, or the preflight also refuses when `pgrep -f "supabase (db reset|test db)"` finds a process.
- **Plan 06 reads plan 04's SUMMARY without depending on it.** Add `"266-04"` to plan 06's `depends_on` (drop it again if Q1 is answered "No"), so the skill paragraph on operator rows cannot be skipped by timing. Plan 04 also changes what the two scripts write while `infra/README.md` lines 177 and 178 describe them: add that file to plan 04 with one clause per row.

### W5. [negative control] The CI flag that forbids a silent skip is never seen failing (266-06, Task 1)

The standing rule counts a guard once it has been seen failing. `ADMIN_WRITER_INTEGRATION_REQUIRED` is checked only by its text. Add to the task's action and acceptance criteria: one run with `ADMIN_WRITER_INTEGRATION_REQUIRED=1` and `SUPABASE_URL` unset exits non-zero naming the variable, and one run with both unset reports the file skipped.

### W6. [file ownership] Adding `invitations` to the scoped-table union leaves a stale count in a file Phase 265 owns (266-05, Task 3)

`supabaseAdapter.ts:114` says the builder's row type is "the UNION of all fourteen scoped tables". The union becomes fifteen, and plan 05 rightly forbids touching that file. Add it to the SUMMARY's note for Phase 265 (the comment must lose its count). Plan 06 also edits `apps/frontend/src/lib/api/README.md` and `.github/workflows/main.yaml`, which Phase 265 is likely to edit too: keep each edit to an added block. No plan of this phase touches `supabaseAdapter.ts`, `dataProvider.ts`, `hooks.server.ts` or root layout data, and each code plan has an acceptance criterion or constraint saying so.

### W7. [scope and verify] Plan 01 Task 1 is very large, and four small gaps

- **Scope.** Plan 01 lists 15 files; Task 1 alone has 14 and eleven steps in one commit (operator round, baseline, tests, table, policy, writer, migration, coupled checks, control, censuses, docs). Split it into the table with its constraints, indexes and file 64 (one commit), then the policy, the writer and the reader assertions (a second), each still "three parts, one commit".
- **Task 1 `<automated>`** runs `yarn typecheck:tests` and not `yarn typecheck`, which the action relies on for the widened columns. Append `&& yarn typecheck`.
- **Task 1 action** names one TypeScript reader of the table; there are two (`tests/tests/fixtures/contestant/perm-candidate-editing.ts:271` as well). By reading, neither needs a change: both pass `entity_id` as a filter value. Name both.
- **Negative controls, plans 01 to 03.** `yarn db:reset` removes the helpers `00-helpers.test.sql` installs. After a reset, a single-file run fails at `create_test_data()`, which looks red for the wrong reason. Add to the control rule: "after each `yarn db:reset`, run the whole suite once before the next single-file run".
- **Plan 05, `set_project_status`** is given the disposition `requires p_project_id`. Check 4 accepts it (it asks only for the key), but the id is the caller's argument and not the adapter's project, and the guard's own header warns against a disposition that overstates. Use `scoped-by-identity: a project id argument, authorised in the body by user_can on the project's account`, as the plan does for `create_project`.

## Operator-round items that narrow a requirement's own words

Not defects under this project's convention (plans are written at the ★), listed so the operator sees them before execution:

- **Q2** against ACC-02: "A project admin sees every grant and open invitation of the project, other project admins included". At the ★ a project admin does not see an open project-admin invitation.
- **A7** against ACC-06: "Every RPC added in TEN". At the ★ `project_for_host` gets no admin-writer method.
- **Q7:** `listMyProjects` is the call a central host makes before a project is chosen, and the adapter cannot be built without a project today. Left to Phase 265 (RES-06); plan 05 records it.

## Checked and sound

- **Coverage.** ACC-01, ACC-02, ACC-03 (plan 02), ACC-04 (03), ACC-05 (01, 02 for `grant.revoke`, 04 for `grant.assign`), ACC-06 and ACC-07 (05, live in 06), all seven in 07. Each of the five roadmap criteria is reachable from the must_haves. All twelve new actions have a row assertion. Every raised refusal has a `throws_ok` pin except the one in W3.
- **Structure.** `gsd-sdk query verify.plan-structure` is valid for all seven; every task has files, read_first, action, an `<automated>` verify, acceptance criteria and done. Waves 1 to 6 follow the dependencies; no cycle, no forward reference. No stray markup; each file ends at `</output>`.
- **Standing rules.** One migration (`00031`, free on this branch; created in plan 01 and extended in 02 and 03, as Phase 262 did). `301-auth-functions.sql`, `305-invitations.sql`, the 9001 lists, `admin_pending_tasks` and file 509 are untouched, with acceptance criteria for 301, 305 and 509. No route, component, message or locale file. No E2E run inside plans 01 to 06; plan 07 makes nine targeted runs and the full run with the consent-free project, judged against `264-full`. The migration-number re-check is in plan 07 Task 1.
- **Negative controls.** Each new guard in plans 01 to 05 names a control and the assertion it must turn red; W5 is the one guard found without one.
- **Self rule (A6).** `user_can` is `STABLE` plpgsql and reads `public.grants` on every call; `admin_revoke_grant` is `VOLATILE`, so the expression after the `DELETE` runs under a new snapshot and sees it. This is from PostgreSQL's snapshot rules, not from a run.
- **Census tests.** `25-matrix-conformance` section 3: the four-arm policy stops being a discriminating policy, and `admin_delete_alliances` and its siblings name `project.edit_entities` alone at project scope, so the expected row survives. Lint 9001: the table has one SELECT policy, so no read and write sets meet. File `24` compares digests differentially and holds no stored hash. `07-rpc-security`: trigger functions are outside the three censuses, the private pins are by name, and plans 02 and 03 edit the authenticated list.
- **Triggers.** The planned cascade guard follows the pattern of `enforce_project_domain_primary`, and truth 6 (deleting a project that has an invitation, a host and a settings row) pins it. The plan writes `domain.primary` only when `is_primary` goes false to true, so the demotion of the old primary writes no row. `private.project_create` inserts with `ON CONFLICT DO NOTHING` (`510-tenancy-rpcs.sql` 96 and 103). `claim_invitations` has the variables the plan names (`v_uid`, `v_row`, `v_spec`).
- **`labels.test.ts`.** Its regex still reads the 23-name list from the reworded constraint and cannot match the second constraint's name. The dev-seed column lists do not cover `admin_audit_log`.
- **Authority.** People list and project audit rows: `project.manage_editors` (a project editor holds neither it nor a way round). Revoke: the three arms of `admin_insert_invitations` (`305-invitations.sql`, from line 300), authority before existence. Account rows: `account.manage_admins` at account scope; global rows: only a global grant answers `user_can('global', NULL, ...)`. All four new RPCs revoke `PUBLIC`, `anon` and `service_role`.
- **Adapter.** `ADMIN_RPC_CODES`, `rpcRefusalOf`, `reportRpcFailure`, `reportAnswerFailure`, `scopedFrom` and `PENDING_TASKS_PAGE_SIZE` exist as the plan uses them. `create_invitations` returns the nine keys the schema expects. The column grants of `invitations` include `claimed_at`. The scoped-query guard skips `.test.ts` files, so the integration test's own table reads are outside it. `create_project`'s codes match the outcome table (`510-tenancy-rpcs.sql`).
- **Plan 04.** Both scripts, their output lines, exit status 3 and the constraint name are as the plan states; `check-bootstrap.sh` has assertion 11, `run_bootstrap` and the script list the plan extends; CI runs it in `sql-lint`.
- **Plan 07.** All nine Playwright project names exist, as do `analytics-consent-free`, `contestant-identity-provider` and `bank-auth`. All nine baseline counts (16, 25, 17, 6, 47, 47, 3, 3, 3) and all nine title pins match `tests/e2e-runs/264-full/results.json` (1034 expected, 0 unexpected, 0 skipped; `exit` 0; head `363314e97`).
- **Anchors.** Checked and right: migrations end at `00030`; the next pgTAP prefix is 83; the audit policy at `302-rls.sql` 1582 to 1594; `admin_insert_invitations` at `305-invitations.sql` 300; the codes of `510-tenancy-rpcs.sql`; the fixture identities of `00-helpers.test.sql`; the 8 s statement timeout; `--project-id` and the `load` template in dev-seed; `QueueRowSchema` (present, not exported); `dev-seed-integration` at `main.yaml` 448; STATE.md line 45; the docs paths.
- **Not applicable here, by the workstream's convention:** no VALIDATION.md (the Validation Architecture is in the research), no CONTEXT.md, PATTERNS.md or UI-SPEC; the research's open questions are answered by the operator round at the ★.

## Structured issues

```yaml
issues:
  - plan: "266-01"
    dimension: verification_derivation
    severity: blocker
    task: 2
    description: "The audit triggers make 72-admin-nomination-actions.test.sql:842-856 red (unfiltered count of project A's audit rows, expected 0; create_test_data inserts the project and its settings row as the owner). File 72 is outside files_modified and the plan claims it green."
    fix_hint: "Add file 72 to files_modified and Task 2 <files>; in Task 2 add AND entity_id IS NOT NULL to that count after seeing it red; record it in the rebase notes (edits 1a to 1c)."
  - plan: "266-01"
    dimension: key_links_planned
    severity: warning
    task: 1
    description: "service_role keeps INSERT, UPDATE, DELETE and TRUNCATE on public.admin_audit_log, so truth 5 and T-266-05 overstate; only admin_a is pinned."
    fix_hint: "Revoke the four write privileges from service_role in schema/ and the migration and pin with has_table_privilege, or reword the truth and the threat row to anon and authenticated."
  - plan: "266-01"
    dimension: context_compliance
    severity: warning
    task: 2
    description: "A project admin reads the audit rows of a project-admin invitation that operator round Q2 hides from the people list; the no-address guard covers test data only."
    fix_hint: "State the choice in operator round A3 (or exclude admin-role rows from the project arm); add grep 'email' matches nothing in 511-access-rpcs.sql to Task 2's acceptance criteria."
  - plan: "266-02"
    dimension: task_completeness
    severity: warning
    task: 2
    description: "The 'no arm: 42501' refusal has no pgTAP pin, and get_user_projects' permission rule gives project.read_structure to an (entity, admin) grant that user_can denies."
    fix_hint: "Pin the revocation of an (entity, admin) grant as 42501; make the entity rule conditional on the grant's own matrix row and add that identity to the equality assertion of file 84."
  - plan: "266-04"
    dimension: dependency_correctness
    severity: warning
    task: 1
    description: "Plans 02 and 04 share no file and no database state, but plan 04 may start the shared stack with openvaa-stack-up, the shared-database guard sees only E2E runs, and plan 06 reads plan 04's SUMMARY without depending on it; infra/README.md's rows for the two scripts go stale."
    fix_hint: "Plan 04 hands back when Docker is down; serialise wave B database plans or extend the pgrep guard; add 266-04 to plan 06's depends_on; add infra/README.md to plan 04."
  - plan: "266-06"
    dimension: verification_derivation
    severity: warning
    task: 1
    description: "ADMIN_WRITER_INTEGRATION_REQUIRED is never seen failing."
    fix_hint: "One run with the flag set and SUPABASE_URL unset must exit non-zero; record it."
  - plan: "266-05"
    dimension: claude_md_compliance
    severity: warning
    task: 3
    description: "Adding 'invitations' to ProjectScopedTable leaves 'all fourteen scoped tables' stale in supabaseAdapter.ts:114, a file Phase 265 owns."
    fix_hint: "Add it to the SUMMARY's note for Phase 265; keep plan 06's README and workflow edits to added blocks."
  - plan: "266-01"
    dimension: scope_sanity
    severity: warning
    task: 1
    description: "Task 1 has 14 files and eleven steps in one commit; its <automated> omits yarn typecheck; one of two TypeScript readers is named; single-file pgTAP runs after a reset lack the helpers; set_project_status's guard disposition overstates (plan 05)."
    fix_hint: "Split Task 1 in two commits; append yarn typecheck; name perm-candidate-editing.ts; run the suite after each reset before a single-file control; use a scoped-by-identity disposition for set_project_status."
```

## Recommendation

1 blocker requires revision, as three text edits in plan 01; no re-planning is needed. The warnings are text edits in plans 01, 02, 04, 05 and 06.

## Second check

**Result: VERIFICATION PASSED.** Plans checked: 7, at `612ccb6ce` (the revision; `git diff f68481226 HEAD` over the phase directory). 0 blockers, 0 warnings, 5 notes that need no planner revision.

Evidence is from reading the revised plans and the tree. Docker was not running: no stack, no SQL, no pgTAP and no unit test was run. Two things were executed: `gsd-sdk query verify.plan-structure` on each plan, and the two `pgrep` patterns in a shell (note N4).

### The eight earlier issues

| Issue | Closed | What was checked |
|---|---|---|
| Blocker 1, file 72 | yes | `72-admin-nomination-actions.test.sql` 846 to 857 is the count `WHERE project_id = test_id ('project_a')` expecting 0, so `AND entity_id IS NOT NULL` fits; `plan (97)` at line 22. The file is in plan 01's `files_modified`, in Task 3's `<files>`, `<read_first>`, `<behavior>`, action (red first, one predicate, rebase note) and acceptance criteria, in truth 8, in Task 4's SUMMARY list, and in research Pitfall 4. The edit sits in Task 3 and not Task 2 because the split moved the triggers there. Operator round A2's other box says the predicate stays and was then not seen red. |
| W1, service role | yes (closed, not reworded) | `REVOKE INSERT, UPDATE, DELETE, TRUNCATE ... FROM service_role` in `schema/` and the migration, pinned by `has_table_privilege` for all three roles with SELECT kept; truth 5, T-266-05 and a new trust boundary agree. Precedent in the tree: `306-project-domains.sql` 278 to 280 with its pin at `80-project-domains.test.sql` 449. The only TypeScript uses of the table are the two readers (`adminContestants.fixture.ts:481`, `perm-candidate-editing.ts:271`), both `entity_id` filters, both read-only. No pgTAP file writes the table while the role is `service_role` (the spans of file 66 at 530 and 646 only read it after `reset_role`; 70:1061 and 71:295 run as the owner). `private.audit_record` and `audit_record_as` are `SECURITY DEFINER`, and a cascade's delete runs as the referencing table's owner, as the plan says. |
| W2, disclosure | yes | Operator round A3 states the acceptance and offers a located box; `private.project_account_id` exists and `authenticated` may execute it (`305-invitations.sql` 71 and 84). The `email` grep gate is in Task 3's acceptance criteria, reads code lines only, and truth 3 carries it. The header text for `fields` on settings rows is in Task 1. |
| W3, revoke pin and permission rule | yes | `user_can` reads the grant's own matrix row first (`301-auth-functions.sql` 607 to 609) and the row for `(entity, admin)` is the empty fall-through (271); `private.grant_reaches_project` reaches a project from any entity grant (548), so `entity_admin_a` is listed with an empty set, which is what the revised rule, the new assertion and control (c) of Task 1 say. `grants` admits the shape (`300-auth-tables.sql` 27 to 40). The no-arm refusal is pinned for `admin_a` and `super_admin`, with control (c) of Task 2. |
| W4, wave 2 | yes | Plan 04 hands back when Docker is down and may not run `openvaa-stack-up`. The second `pgrep` is in plan 01's constraints, which plans 02 and 03 take over by reference (02:82, 03:71), and in plan 06. `yarn db:reset` runs `supabase db reset` and `test:db` runs `supabase test db` (`apps/supabase/package.json` 9 and 16), so the pattern matches them; neither `check-bootstrap.sh` nor `check-schema-equivalence.sh` holds either string, so plan 04 in parallel does not trip plan 02's guard. Plan 06 depends on `266-04`. `infra/README.md` is in plan 04 (rows at 175 and 176; no test pins those rows). |
| W5, flag control | yes | Both runs are in plan 06's action and acceptance criteria. The data writer's file reads `process.env.SUPABASE_URL` directly (41 to 46) and `vitest.config.ts` loads no `.env`, so `env -u` does unset it. |
| W6, file ownership | yes | `supabaseAdapter.ts:114` says "all fourteen scoped tables"; the note is in plan 05's SUMMARY list. Plan 06 limits its README and workflow edits to added blocks, with an acceptance criterion for `main.yaml`. |
| W7, scope and verify | yes | Task 1 is split (table, constraints, indexes, privileges; then policy and writer); `yarn typecheck` is in Task 1's `<automated>`; both readers are named; the after-reset rule is in the control constraint; `set_project_status` has a `scoped-by-identity` disposition, which the guard's check 4 does not hold to a key (`assert-project-scoped-queries.mjs` 202 to 205). |

### What the revision changed, checked for new defects

- **Plan 01, four tasks.** Each intermediate commit is coherent: after Task 1 the old one-arm policy still stands over nullable columns and denies a row with no project; the three indexes that advisor 0001 wants come with their foreign keys in Task 1; file 83 grows by section and its `plan(n)` with it; file 72 first goes red in Task 3, where it is edited. Renumbered references inside plan 01 (objective, the operator-round paragraph, "Task 3's grep gate", "SUMMARY contents listed in Task 4", the threat register's controls) and every plan 01 reference in the operator round (Q4, A2, A3 twice, P1) and in the research name the right task.
- **Plan 06's dependency.** `["266-04", "266-05"]`, wave 5 = max(2, 4) + 1. Q1 "No" is the same instruction in three places (operator round Q1, plan 04's objective, plan 06 Task 2 `<read_first>`): delete plan 04 and remove it from the `depends_on` of 06 and 07. Plan 07 depends on `266-04` and `266-06`.
- **Structure.** `verify.plan-structure` is valid for all seven, with no errors or warnings; task counts 4, 3, 2, 1, 3, 2, 2; every task has files, action, verify and done; each file ends at `</output>`. Waves 1, 2, 3, 2, 4, 5, 6 follow the dependencies. The seven requirement ids are in the frontmatter as before.
- **Requirement narrowings.** Q2 and A7 now say in the operator round that their ★ narrows ACC-02 and ACC-06, and plan 07 writes both into REQUIREMENTS.md and the SUMMARY.

### Notes (no revision needed; each can go to the executor as one line)

- **N1, plan 02 Task 1, the equality assertion for `entity_admin_a`.** The pinned right-hand side, `SELECT array_agg(v ORDER BY v) ... WHERE public.user_can(...)`, is NULL when no verb holds, while the reply's `permissions` is `[]`. Written literally the assertion is red after the function exists. Wrap the aggregate in `COALESCE(..., '{}')`. Control (c) is red either way.
- **N2, operator round, plan 02's task numbers.** Lines 30, 36, 97 and 103 place `admin_project_people` in "plan 266-02 Task 2" (it is Task 1), line 116 says "Tasks 2 and 3" for the `RAISE` codes (Tasks 1 and 2), and line 164 says A6 is proven in "Task 3" (Task 2). These predate the revision and bind only if a non-★ box is ticked; each change also names its function and file.
- **N3, plan 05 Task 2.** The new disposition is written `'... the project''s account'`. In the `.mjs` file that is two adjacent string literals; the file's own form is double quotes (line 309). The "(quote as the file does)" remark stands only after the `get_user_projects` entry.
- **N4, the first `pgrep`.** Measured here: `pgrep -f "supabase (db reset|test db)"` does not match the shell that runs it (exit 1 with nothing running). `pgrep -f e2e-run.sh` and `pgrep -f playwright`, run inside a compound command, match that command's own shell, so the guard reports a run that does not exist. The plans already tell the executor to name the process with `ps -o pid,args -p <pid>`, which shows it; run each `pgrep` as its own command. This text predates the revision.
- **N5, plan 01's size.** Four tasks and 17 listed files (10, 10, 9 and 1 per task, mostly the same migration, manifest, test, types and docs files recurring; three of the 17 are expected to stay untouched). That is the split the first check asked for, and Task 4 is gates only. The red records and control outputs of Tasks 1 to 3 are all needed in Task 4's SUMMARY: the executor should write each into the SUMMARY file as it is produced rather than carry it.

### Coverage

| Requirement | Plans | Status |
|---|---|---|
| ACC-01 | 02, 06, 07 | covered |
| ACC-02 | 02, 06, 07 | covered at the ★ (Q2 narrowing named) |
| ACC-03 | 02, 06, 07 | covered |
| ACC-04 | 03, 06, 07 | covered |
| ACC-05 | 01, 02, 04, 06, 07 | covered |
| ACC-06 | 05, 06, 07 | covered at the ★ (A7 narrowing named) |
| ACC-07 | 05, 06, 07 | covered |

| Plan | Tasks | Files | Wave | Status |
|---|---|---|---|---|
| 01 | 4 | 17 | 1 | valid |
| 02 | 3 | 10 | 2 | valid |
| 03 | 2 | 8 | 3 | valid |
| 04 | 1 | 4 | 2 | valid |
| 05 | 3 | 9 | 4 | valid |
| 06 | 2 | 5 | 5 | valid |
| 07 | 2 | 4 | 6 | valid |

```yaml
issues: []
```
