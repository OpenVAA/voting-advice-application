---
phase: 267-per-project-settings-and-admin-contact
plan: 02
subsystem: database
tags: [postgres, pgtap, supabase, feature-list, audit, security-definer]
requires:
  - phase: 267-01
    provides: "FEATURE_KEYWORD_PATTERN (/^[a-z][a-z0-9_-]{0,31}$/) and FEATURE_KEYWORDS (['llm']) in @openvaa/app-shared"
  - phase: 266
    provides: "record_project_audit and its trigger, admin_audit_log_scope_action_check, private.audit_append"
provides:
  - "private.feature_keywords_valid(text[]) (100-tenancy.sql), the CHECK of both columns"
  - "public.projects.features text[] (NULL = deployment default), outside the UPDATE column grant, projects_features_check"
  - "private.deployment_settings.default_features text[] NOT NULL DEFAULT '{llm}'"
  - "public.set_project_features(uuid, text[]) -> void and public.project_features(uuid) -> text[] in the new 512-project-settings-rpcs.sql, authenticated alone executing either"
  - "a project.features audit row (fields {features}, details {from, to}) from the re-issued record_project_audit; trigger AFTER INSERT OR UPDATE OF status, features"
  - "migration 00032_per_project_settings.sql (provisional number) with its manifest line"
  - "pgTAP 88-project-features.test.sql (54 assertions)"
affects: [267-03, 267-04, 267-06, 267-09]
tech-stack:
  added: []
  patterns:
    - "An operator-only project column: outside the UPDATE grant, one definer writer asking account.manage_projects, authority before existence (as set_project_status)"
    - "A definer reader answering COALESCE(project value, deployment default, column-default literal)"
key-files:
  created:
    - apps/supabase/supabase/schema/512-project-settings-rpcs.sql
    - apps/supabase/supabase/migrations/00032_per_project_settings.sql
    - apps/supabase/supabase/tests/database/88-project-features.test.sql
  modified:
    - apps/supabase/supabase/schema/100-tenancy.sql
    - apps/supabase/supabase/schema/109-deployment-settings.sql
    - apps/supabase/supabase/schema/110-admin-audit-log.sql
    - apps/supabase/supabase/schema/511-access-rpcs.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/07-rpc-security.test.sql
    - apps/supabase/supabase/tests/database/81-create-project.test.sql
    - apps/supabase/supabase/tests/database/83-audit-scope.test.sql
    - packages/supabase-types/src/database.ts
    - packages/dev-seed/src/template/permittedKeys.ts
    - .claude/skills/database/schema-reference.md
    - .claude/skills/database/SKILL.md
    - .planning/research/multi-tenant/CONFIG-AUDIT.md
key-decisions:
  - "private.feature_keywords_valid lives in 100-tenancy.sql beside project_locales_valid (109 loads after 100 and uses it); it answers false for a NULL list, so the project column states its own NULL case"
  - "project_features asks user_can('project', id, 'project.read_structure') first and existence second; a global grant reaches every id, so only a global holder meets P0002"
  - "set_project_features and project_features are revoked from PUBLIC, anon and service_role and granted to authenticated"
requirements-completed: []  # CFG-05: the database half here; plan 267-06 gates the LLM actions on the reader
duration: 64min
completed: 2026-12-14
---

# Phase 267 Plan 02: The feature list in the database Summary

**`projects.features` (NULL follows `deployment_settings.default_features`, default `{llm}`), written only by `set_project_features` under `account.manage_projects`, read by any `project.read_structure` holder through `project_features`, every change a `project.features` audit row; pgTAP 88 (54 assertions), migration `00032` created.**

## Performance

- **Started:** 2026-12-14T10:17:54Z
- **Completed:** 2026-12-14T11:22Z (of which 47 min the admin-access run)
- **Duration:** about 64 min
- **Tasks:** 2 of 2
- **Files:** 3 created, 13 modified

## Operator round

Every item at its star. A7: `project.features` is audited by the `record_project_audit` trigger, address-free. A8: anon is refused the reader (no EXECUTE; pinned in 88 and in the 07 census, whose anon list is unchanged). A9: the default is the column `private.deployment_settings.default_features`, no bootstrap input. Plan check N6: the re-stated `admin_audit_log_scope_action_check` in `00032` copies `schema/110` as it stood, `domain.verify` and `domain.unverify` included (15 names, `project.features` appended last).

## Red first

- **Task 1, 88's shape section** (on a database without the columns; `00-helpers` + `88`): tests 1 to 19 failed (`has_column`, nullability, default, the three stored lists `42703: column "features" of relation "projects" does not exist`, the ten refusals `caught: 42703 ... wanted: 23514`), then the file aborted at its unset statement (`planned 22 but ran 19`).
- **Task 1, side effect seen red on the first green attempt:** `81-create-project` #20 and #51 (whole-row `to_jsonb(p)` expectations meeting the new `"features": null` key); `88` #6 died in pgTAP's `_cdi` (`malformed array literal`), a test bug (the default was passed as an SQL text literal rather than `'{llm}'::text[]`). Both fixed; the whole suite then green, 96 files, 4492 tests.
- **Task 2** (on the Task 1 database): `07` #23 (the authenticated definer census lacked `project_features`, `set_project_features`); `83` #17 (`23514 ... violates check constraint "admin_audit_log_scope_action_check"` for a `project.features` row); `88` #23 and #24 (hardening and privileges: the functions do not exist) and #25 (`42883: function public.set_project_features(unknown, unknown) does not exist`), the file aborting after 25 of 54.
- After the functions, one more red of my own expectation text: `88` #24 compared `anon=false` with `format('%s', boolean)`, which writes `f`/`t`; the expected string was corrected. Then green: 96 files, 4525 tests (+33 over the Task 1 count: 88's 32 new assertions and 83's one).

## Controls

- **Authority** (psql as `postgres`: `set_project_features` re-created with the NULL check and the UPDATE only; `00-helpers` + `88`): red at #31 "a project admin of project A cannot write the list of project A", #32 its unchanged-list check, #33 "a project editor of project A cannot write the list of project A", #34, #35 "an admin of account B cannot write the list of project A", #36, #38 (the anon row's unchanged-list check, cascading from the writes before it), #40 "an admin of account A is refused a project that does not exist", #42 "a global admin is told that the project does not exist". `yarn db:reset`, whole suite green (4525).
- **Default** (psql as `postgres`: `UPDATE private.deployment_settings SET default_features = '{}'` outside a transaction): red at #28 "project A then answers the deployment default {llm}", #43 "a project admin of project A reads the deployment default {llm}", #44 "a project editor of project A reads the deployment default {llm}". The readers take the deployment row, not a literal. `yarn db:reset`, whole suite green (4525).

## CONFIG-AUDIT check

- Before the row: `MISSING	deployment-settings	default_features`, `FAIL: 1 finding(s)`, exit 1.
- With the row (class b, Task 1 with Read at `unread`, since nothing read the column before Task 2): `deployment-settings: 7`, `rows: 90 (a 21, b 68, c 1)`, `OK`, exit 0. Task 2 sets Read at to `apps/supabase/supabase/schema/512-project-settings-rpcs.sql:101` (the `project_features` read); still `OK`. The surface table's count in § 7 moves from 6 to 7.

## Gates on the last code commit (`f5a09f850`)

| Gate | Result |
|---|---|
| `yarn db:reset` then `yarn workspace @openvaa/supabase test:db` | PASS, 96 files, 4525 tests (fresh reset) |
| `yarn check:schema-equivalence` | EQUAL (Task 1 and Task 2; census CREATE FUNCTION 244, GRANT 835, CREATE TRIGGER 103) |
| `yarn assert:migrations-frozen` | 32 migrations, match the manifest (`00032` sha `fdadebbd…6f16`) |
| `yarn db:lint:sql` | exit 0, 0 errors, 3 warnings (the pre-existing foreign keys without indexes) |
| `yarn db:types` | `features` on `projects` (Task 1), `project_features` and `set_project_features` (Task 2) |
| `yarn lint:check` (includes `yarn typecheck`, comment hygiene, rpc-nullability, project-scoped-queries) | exit 0 |
| `yarn workspace @openvaa/dev-seed test:unit` | 77 files, 1283 tests |
| `node .planning/research/multi-tenant/config-audit-check.mjs` | OK |
| function bodies `00032` vs `schema/` | byte-identical for all four (`feature_keywords_valid`, `record_project_audit`, `set_project_features`, `project_features`) |

## Migration and manifest

`apps/supabase/supabase/migrations/00032_per_project_settings.sql` (number provisional): the helper and its grants, the two columns with their checks, the scope constraint DROP/ADD, `record_project_audit` re-issued with its REVOKE, `DROP TRIGGER IF EXISTS record_audit ON public.projects` and `CREATE TRIGGER`, then the two functions with REVOKE/GRANT. `WHAT IT ADDS.` and `WHAT IT LEAVES.` cover both tasks. Manifest line added in Task 1 and its sha refreshed in Task 2.

**Rebase note.** `record_project_audit`, its trigger and `admin_audit_log_scope_action_check` are Phase 266's objects (migration `00031`), absent from `origin/akita-ship-wip`; at the rebase they move with 266's migration, and `00032` is renumbered after it.

## Targeted E2E (against `266-full`)

Database reset after the last code commit (`f5a09f850`) and `yarn build`, then one wrapper run per project, sequentially.

| Run dir | Exit | Project passed / failed / did not run | 266-full | Delta | Title pin |
|---|---|---|---|---|---|
| `tests/e2e-runs/267-02-storage-cleanup` | 0 | 3 / 0 / 0 (whole run 3 / 0 / 0, 9.7 s) | 3 | 0 | `storage cleanup (committed state) › replacing a candidate image deletes the old object and keeps the new one` passed |
| `tests/e2e-runs/267-02-admin-access` | 0 | 17 / 0 / 0 (whole run, the chain through `voter-prefs-tracking` and `data-setup-admin-auth` included: 873 / 0 / 0, 0 flaky, 47.2 min) | 17 | 0 | `admin-access (D10-C11 / D10-C08 / D10-C12) › an authenticated admin: cold entry, reload, the gate, the endpoint, the payload, and a real job write` passed |

No `VOID-host-suspend.txt` in either directory; both `restore.txt` end `restore: ok`. `admin-access` depends on `data-setup-admin-auth`, which depends on `voter-prefs-tracking`, so a `--project admin-access` run pulls the perm serial chain (873 tests here, 47 minutes): run it in the background.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `81-create-project` whole-row expectations**
- **Found during:** Task 1, the first suite run after the column.
- **Issue:** #20 and #51 compare `to_jsonb(p)` of a new project with a fixed object, which now carries `"features": null`.
- **Fix:** both expectations gain `'features', NULL::text[]`, and their descriptions say the project follows the deployment's feature list (which is what a new project does: `create_project` does not write the column). File outside `files_modified`.
- **Commit:** `ab57f5d19`

**2. [Rule 3 - Blocking] dev-seed's compile-time column coverage**
- **Found during:** Task 2, `yarn lint:check` (`packages/dev-seed/src/template/permittedKeys.ts(339,7): error TS2322: Type 'true' is not assignable to type '"features"'`).
- **Issue:** `PASS_THROUGH_COLUMNS.projects` must name every generated column of `projects`; the Task 1 types added `features`. The Task 1 commit `ab57f5d19` therefore does not typecheck on its own; `f5a09f850` does.
- **Fix:** `'features'` added to the list (as `status` and `locales`, also outside the UPDATE grant, already are). File outside `files_modified`.
- **Commit:** `f5a09f850`

**3. [Formatter] the trigger's column list**
- Prettier writes `AFTER INSERT OR UPDATE OF status,\nfeatures ON public.projects` in `schema/511`, so the acceptance grep `UPDATE OF status, features` counts 0 there (1 in the migration, which Prettier ignores). The built trigger is the same (schema-equivalence EQUAL).

**4. Acceptance grep counts.** `grep -c "FUNCTION public.set_project_features"` and `"FUNCTION public.project_features"` on `512` are 3 each, not 1: one `CREATE OR REPLACE FUNCTION` plus the `REVOKE`/`GRANT ... ON FUNCTION` lines. Each function is defined once.

**5. `512` created in Task 2.** The helper lives in `100`, so `512` would have held only a header in Task 1; it was created with its functions in Task 2, as the plan allows.

### Additions within the plan's files

- `88` also pins both functions' hardening (definer, empty `search_path`) and that `authenticated` alone executes them (anon and the service role not, the latter by the plan's REVOKE), and that one UPDATE changing status and list writes one row of each.
- `109`'s header sentence naming the table's readers gains `project_features`.

## Notes for later plans

- **267-03:** `00032` already DROPs and ADDs `admin_audit_log_scope_action_check` once; append `'contact.opt_in'` inside that ADD (the file is not applied anywhere yet; refresh the manifest sha) rather than a second DROP/ADD, and the same in `schema/110` after `'project.features'`. `07`'s authenticated census now has thirty names (SKILL.md says "thirty").
- **267-06:** `db:types` types `set_project_features` as `{ p_features: string[]; p_project_id: string }`, non-null; passing `null` to reset needs the commented cast the plan foresees. `project_features` returns `string[]`. Refusal codes: 22023, 42501, P0002, 23514 (writer); 22023, 42501, P0002 (reader).
- **267-09:** the 81 and dev-seed edits are outside this plan's file list; `00032` provisional.
- The service role cannot execute either function (plan's REVOKE); a service-role caller would need a definer wrapper.

## Commits

- `ab57f5d19` feat(267-02): project feature-list column and deployment default [db] [package]
- `f5a09f850` feat(267-02): set_project_features and project_features, audited [db] [package]

## Threat Flags

None beyond the plan's threat model (T-267-10 to T-267-15 mitigated as planned: column outside the grant, writer refusals pinned and its control seen red, authority before existence, the keyword CHECK, the audit row, `search_path = ''`).

## Self-Check: PASSED

The three created files exist; commits ab57f5d19 and f5a09f850 are in the log; both run directories hold exit 0 and no void marker.
