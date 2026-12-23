# Phase 262 plan check: ISSUES FOUND

**Phase:** 262 Tenancy Data Model and Lifecycle (workstream multi-tenant)
**Plans checked:** 6
**Issues:** 3 blockers, 6 warnings

Evidence is from reading the tree, plus three short psql probes against the local database on 54322 (PostgreSQL 17.12). The baseline E2E run was in flight at the time; the probes used only temp objects in a rolled-back transaction, a failing `SELECT 1/0` and catalogue reads, and touched no shared row.

## Blockers (must fix)

### 1. [key_links / single-project path] `projects_locales_check` breaks every `authenticated` and `service_role` write to `public.projects` (262-03, Task 1)

A CHECK runs its function as the role that writes the row, even when the write does not touch the checked column. The plan revokes EXECUTE on `private.project_locales_valid` from every API role.

- **Measured:** a table with such a CHECK, and EXECUTE revoked, gives `ERROR: permission denied for function locales_valid` for `UPDATE ... SET a = 2` as `authenticated` and for an `INSERT` as `service_role`.
- **What breaks:** dev-seed `ensureProject` (`packages/dev-seed/src/supabaseAdminClient.ts:713-731`, service role, at the start of every E2E run); a project admin's update of `name`, `default_locale` or `open_for_voters` (`303-column-grants.sql:244`); and this plan's own pin "`account_admin_a` opens it through the table".
- **Why it may slip through:** pgTAP would catch the `authenticated` half, but I found no `service_role` write of `projects` that the plan pins, so the dev-seed half would first show up in plan 06.

No CHECK in the tree calls a function today, so there is no precedent to copy.

Edits in `262-03-PLAN.md`:

**Edit 1a, `<interfaces>`.**

Old:
```
-- IMMUTABLE, search_path = '', EXECUTE revoked from PUBLIC and every API role.
```
New:
```
-- IMMUTABLE, search_path = ''. EXECUTE revoked from PUBLIC and granted to anon, authenticated and service_role: a CHECK runs its function as the role that writes the row, and authenticated (the projects column grant) and service_role (dev-seed ensureProject) both write public.projects.
```

**Edit 1b, Task 1 `<action>`.**

Old:
```
with EXECUTE revoked from `PUBLIC`, `anon`, `authenticated` and `service_role`. The column gets no UPDATE grant
```
New:
```
with EXECUTE revoked from `PUBLIC` and granted explicitly to `anon`, `authenticated` and `service_role`, in `schema/` and in the migration alike (in `schema/` the blanket `private` grant of `301-auth-functions.sql` gives the same three; the migration must issue the grant itself or `yarn check:schema-equivalence` differs). The column gets no UPDATE grant
```

**Edit 1c, Task 1 `<behavior>`, add a line.**

New:
```
- with the constraint in place: as `admin_a`, `UPDATE projects SET name = ...` on project A is `lives_ok` and changes one row; as `service_role`, an insert of a project row with only `id, account_id, name, default_locale` and an `UPDATE ... SET open_for_voters = true` are `lives_ok` (the two statements of dev-seed's `ensureProject`).
```

**Edit 1d, Task 1 negative controls, add.**

New:
```
revoke EXECUTE on the function from `authenticated` and `service_role`: both assertions go red with 42501.
```

### 2. [task_completeness] `set_project_status` cannot raise the `P0002` the plan pins (262-02, Task 2)

`user_can` returns false for a NULL target at any scope but `global` (`301-auth-functions.sql`, "A NULL target is meaningful only at global scope"). `private.project_account_id` answers NULL for an unknown project, so `user_can('account', NULL, ...)` is false for `super_admin` too. The declared body order gives 42501 to everyone. That contradicts the pinned ``super_admin calling it for a random uuid: throws_ok P0002`` and the must_have truth.

Edits in `262-02-PLAN.md`:

**Edit 2a, `<interfaces>`.**

Old (two comment lines):
```
-- 42501 unless user_can('account', private.project_account_id(p_project_id), 'account.manage_projects')
-- P0002 for a project that does not exist, asked after the authority check
```
New:
```
-- v_account_id := private.project_account_id(p_project_id)
-- v_account_id IS NULL (no such project): P0002 when user_can('global', NULL, 'account.manage_projects'), otherwise 42501
-- otherwise 42501 unless user_can('account', v_account_id, 'account.manage_projects')
```

**Edit 2b, Task 2 `<action>`.**

Old:
```
(`private.project_account_id` answers NULL for an unknown project, so a caller without global authority gets `42501` there too); then `P0002` when no row was updated
```
New:
```
(`private.project_account_id` answers NULL for an unknown project, and `user_can` denies a NULL target at account scope for every caller, a global admin included: so for a NULL account ask `user_can('global', NULL, 'account.manage_projects')` and raise `P0002` when it holds and `42501` when it does not)
```

`create_project` is not affected: `user_can('account', <unknown id>, ...)` is true for a global grant.

### 3. [verification soundness] The dev-seed column list is a compile-time assertion, so the planned probe cannot see it (262-01 Task 1, 262-03 Task 1)

`packages/dev-seed/src/template/permittedKeys.ts:303` hard-codes `PASS_THROUGH_COLUMNS.projects`. Line 329, `PASS_THROUGH_COVERAGE_IS_COMPLETE`, stops compiling when a generated column is missing. Adding `status` and `locales` therefore always breaks `tsc`, and `vitest` never reports it. The plans say to run `test:unit` and "if it does not, leave the file out". The typecheck then goes red at the plan gates, where "a gate that fails on a file this plan did not touch is reported ... and not fixed here" applies.

**Edit 3a, `262-01-PLAN.md` Task 1 `<action>`.**

Old (the whole sentence pair, from its first words to its last):
```
Then `yarn workspace @openvaa/dev-seed test:unit`: if `permittedKeys.test.ts` reports `status` as an unknown `projects` column, add `status` to the `projects` key list in `packages/dev-seed/src/template/permittedKeys.ts` (a permitted key only; dev-seed writes no status) and say so in the SUMMARY; if it does not, leave the file out of the commit.
```
New:
```
Then add `status` to `PASS_THROUGH_COLUMNS.projects` in `packages/dev-seed/src/template/permittedKeys.ts` (alphabetical, after `open_for_voters`; a permitted key only, dev-seed writes no status): that file's `PASS_THROUGH_COVERAGE_IS_COMPLETE` line is a compile-time assertion that stops compiling when a generated column is missing, which vitest does not see. `yarn workspace @openvaa/dev-seed typecheck` and `yarn workspace @openvaa/dev-seed test:unit` are green.
```

**Edit 3b, `262-01-PLAN.md` Task 1 `<automated>`.** Append:
```
 && yarn workspace @openvaa/dev-seed typecheck
```

**Edit 3c, `262-03-PLAN.md` Task 1 `<action>`.**

Old:
```
Then `yarn workspace @openvaa/dev-seed test:unit`: if `permittedKeys.test.ts` names `locales` as an unknown `projects` column, add it to the `projects` key list in `packages/dev-seed/src/template/permittedKeys.ts` (a permitted key only) and say so in the SUMMARY; otherwise leave the file out.
```
New:
```
Then add `locales` to `PASS_THROUGH_COLUMNS.projects` in `packages/dev-seed/src/template/permittedKeys.ts` (alphabetical, after `id`; a permitted key only): that file's `PASS_THROUGH_COVERAGE_IS_COMPLETE` line is a compile-time assertion that stops compiling when a generated column is missing, which vitest does not see. `yarn workspace @openvaa/dev-seed typecheck` and `yarn workspace @openvaa/dev-seed test:unit` are green.
```

**Edit 3d, `262-03-PLAN.md` Task 1 `<automated>`.** Append:
```
 && yarn workspace @openvaa/dev-seed typecheck
```

## Warnings (should fix)

### W1. [migration mechanics] Private helpers defined before `301` get re-granted in `schema/` (262-01 Task 1)

The blanket `GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA private` (`301-auth-functions.sql:~911`) re-opens any private function defined in an earlier file. That is why the tree revokes `client_address_bucket` again after it. The new label helper in `109` will differ between the two builds, and `301` is not in plan 01's files.

**Edit W1a, `262-01-PLAN.md` frontmatter `files_modified` and Task 1 `<files>`.** Add:
```
apps/supabase/supabase/schema/301-auth-functions.sql
```

**Edit W1b, `262-01-PLAN.md` Task 1 `<action>`.** After the words ``as `106-app-settings.sql` does for its own.`` add:
```
A helper defined before `301-auth-functions.sql` is re-opened by that file's blanket `private` grant: add it to the REVOKE list that follows the grant (the one naming `private.client_address_bucket`), or the equivalence check differs.
```

### W2. [task_completeness] Two expected codes are wrong (262-01 Task 2)

BEFORE ROW triggers fire before CHECK constraints, so a subdomain row `Demo.vaa.example.org` or one with a port raises `OV101`, not `23514`.

**Edit W2a, `262-01-PLAN.md` Task 2 `<behavior>`, "Label rules".**

Old:
```
`Demo.vaa.example.org` and a host with a port are refused by the shape check `23514`; `a.b.vaa.example.org` (two labels),
```
New:
```
`Demo.vaa.example.org`, a host with a port, `a.b.vaa.example.org` (two labels),
```

**Edit W2b, same sentence.** After the words ``are refused `OV101`;`` add:
```
as the owner, a `custom` row with an upper-case host or a port is refused by the shape check `23514`;
```

### W3. [security] The `project_domains` grants are stated on top of default privileges (262-01 `<interfaces>`)

Measured in `pg_default_acl`: `anon`, `authenticated` and `service_role` each get every right on a new `public` table. The column grants mean nothing until those are revoked.

**Edit W3a, `262-01-PLAN.md` `<interfaces>`.**

Old:
```
Privileges: `REVOKE ALL` from `PUBLIC` and `anon`;
```
New:
```
Privileges: `REVOKE ALL` from `PUBLIC`, `anon`, `authenticated` and `service_role` first (default privileges give all three API roles every right on a new `public` table), then:
```

**Edit W3b, `262-01-PLAN.md` Task 2 `<behavior>`, "Shape and privileges".** Add:
```
- `authenticated` has no INSERT privilege on `verified_at`, `created_at` or `updated_at` and no TRUNCATE; `service_role` has no UPDATE and no DELETE.
```

### W4. [suspension coverage] Three contestant write paths and the storage read path have no assertion (262-02 Task 1)

The reach is complete by construction; I traced every caller of the four functions. Only `upsert_answers`, the self-update and `storage_path_can` are pinned.

**Edit W4a, `262-02-PLAN.md` Task 1 `<behavior>`, the not-active block.** Add:
```
- as `candidate_a`: `update_entity_properties`, `set_entity_nominations` and `request_entity_name_change` each raise `OV002`;
- as anon: `storage_path_is_public` answers false for project A's project-level path and for `candidate_a`'s path (asked as `20-storage-authority.test.sql` asks it).
```

**Edit W4b, `262-02-PLAN.md` Task 2 `<action>`, the SUMMARY's known behaviour.** Add:
```
a download from the public bucket (`/object/public/...`) is not gated by RLS, so a suspended project's images stay fetchable by URL, exactly as a closed project's are today.
```

### W5. [reserved list] The central host is covered only if the operator names it (262-04 Task 1)

The fixed six cover it when the central label is `admin` or `auth`. Any other label depends on `BOOTSTRAP_RESERVED_SUBDOMAINS`, which is optional and defaults to empty. The docs say so, and pgTAP and assertion 10 pin `central`, but nothing warns.

**Edit W5a, `262-04-PLAN.md` Task 1 `<action>`, the `bootstrap-deployment.sql` paragraph.** Add:
```
After its writes, when the stored `tenant_zone` is not NULL and the stored `reserved_subdomains` is empty, warn on standard error that no deployment host is reserved inside the tenant zone and that the central host's label must be listed in `BOOTSTRAP_RESERVED_SUBDOMAINS` unless it is one of the fixed six; the status stays 0.
```

**Edit W5b, `262-04-PLAN.md` Task 1 `<action>`, assertion 8.** Add:
```
a run with `BOOTSTRAP_TENANT_ZONE` set and the reserved list empty exits 0 and its standard error holds that warning.
```

### W6. [verify / context anchors] Three small ones

**Edit W6a, `262-01-PLAN.md` Task 2 `<automated>`.** `git diff --quiet HEAD -- packages/supabase-types/src/database.ts` is always true after the commit.

Old:
```
git diff --quiet HEAD -- packages/supabase-types/src/database.ts
```
New:
```
yarn db:types && git diff --quiet HEAD -- packages/supabase-types/src/database.ts
```

**Edit W6b, `262-01-PLAN.md` `<context>`.** `set_test_user` ends at 336 and `set_test_grants`, which the local identities need, is at 385.

Old:
```
`apps/supabase/supabase/tests/database/00-helpers.test.sql` lines 60 to 300
```
New:
```
`apps/supabase/supabase/tests/database/00-helpers.test.sql` lines 60 to 460
```

**Edit W6c, `262-02-PLAN.md` Task 1 `<behavior>`.** The fixture's `app_settings` rows hold `{"theme":...}` and no `servedEntityTypes`. To the identity-provider and invitation line, add:
```
first store, as the owner, a `contestantApp.servedEntityTypes` that allows the mode, and assert the rule true while the project is active.
```

## Checked and sound

- **Coverage:** TEN-01 (plan 01), TEN-03 (02), TEN-02 (03), TEN-04 (03, 04), TEN-06 (05) and criteria 1 to 5 all have tasks. Dependencies and waves 1 to 6 are consistent.
- **Red-first and controls:** every new refusal has a `throws_ok` or `lives_ok` + `is` pin, a red-first step and a named negative control.
- **Definer security:** `search_path = ''` everywhere; anon is revoked on the two admin RPCs; `private.project_create` is owner-only and callable from the definer wrapper (owner is `postgres`, measured); `project_for_host` returns one uuid and is added to both censuses; `create_project` and the `project_domains` policies ask authority at account scope.
- **Census tests:** `25-matrix-conformance` section 3 agrees with the chosen scopes; lint 9001 read and write permissions are disjoint; `28-storage-table-parity` and `20-storage-authority` source pins are not affected by the `storage_path_can` edit.
- **Bootstrap:** `\ir` under `ON_ERROR_STOP` ends the including script with status 3 and never reaches `COMMIT` (measured). The staging README's `\i infra/scripts/bootstrap.sql` wrapper still resolves the steps. Seeds, `ensureProject` and the E2E datasets are untouched apart from blocker 1.
- **Verify commands:** every script named exists (`test:db`, `check:schema-equivalence`, `assert:migrations-frozen`, `test:unit:infra`, `config-audit-check.mjs`, which exits 0 today).
- **Plan 06:** all eight Playwright project names and all seven title pins exist; wrapper flags are correct.
- **Anchors:** every file and line anchor I spot-checked is right (`301:363/709/736/1160`, `400:168-176`, `503:880`, `509:163`, `07:418/442`, `303:239-245`, bootstrap, the pin tests, `.prettierignore`, `main.yaml`, the README range rows). `00029` is free; the bases end at `00028` and `00026`.
- **Markup:** no stray tool-call markup in any of the six plan files; each ends at its `</output>`.

## Recommendation

3 blockers require revision, all as text edits in plans 01, 02 and 03; no re-planning is needed.
