---
phase: 266-authority-queue-and-audit-rpcs
plan: 04
subsystem: infra
tags: [audit-log, operator-scripts, psql, bootstrap-check]
requires:
  - "266-01: private.audit_append and the grant.assign action on rows without an entity"
provides:
  - "grant-global-admin.sql writes one grant.assign audit row (no actor, project or account) per new global grant"
  - "grant-project-admin.sql writes one grant.assign audit row for the project (no actor or account) per new project admin grant"
  - "check-bootstrap.sh assertions 11 (audit row), 12 (grant-project-admin.sql) and 13 (no writer in the database)"
affects: [266-06, 266-07]
tech-stack:
  added: []
  patterns:
    - "psql `\\if` on a to_regprocedure probe taken before BEGIN; the audited branch is one data-modifying CTE whose audit call runs only for the row the insert returned, with its output sent to /dev/null"
key-files:
  created: []
  modified:
    - infra/scripts/grant-global-admin.sql
    - infra/scripts/grant-project-admin.sql
    - infra/scripts/check-bootstrap.sh
    - infra/README.md
key-decisions:
  - "The audited branch discards its output with `\\o /dev/null` rather than a `\\gset`, because `\\gset` with no row (a second run) is a psql error under ON_ERROR_STOP"
  - "Assertion 12 uses a second generated user: after assertion 11 the first address is held by two users"
requirements-completed: [ACC-05]
duration: 8min
completed: 2026-12-13
---

# Phase 266 Plan 04: Operator grant scripts in the audit log Summary

**Both operator grant scripts now record a new grant as one `grant.assign` row in `public.admin_audit_log`. The row is written through `private.audit_append` in the grant's own transaction, has a NULL actor, and has no project for the global grant or the project for a project admin. A `to_regprocedure` probe keeps both scripts granting on a database without the writer. `check-bootstrap.sh` asserts all of this in assertions 11 to 13.**

## Performance

- **Started:** 2026-12-13T22:12:42Z
- **Completed:** 2026-12-13T22:20Z
- **Duration:** about 8 min
- **Tasks:** 1 of 1 (1 commit)
- **Files modified:** 4
- **Plan start:** `14f7ea55700e19f0905f072b08c829206dab0a91`

## Operator round

Every item is at its ★. Q1 is ★ yes, so this plan ran as written.

## Task commits

1. **Task 1: the two grant scripts record `grant.assign`, and `check-bootstrap.sh` asserts it.** Commit `e90a3cb93`.

## What was built

- **`grant-global-admin.sql`**: before `BEGIN` it runs `SELECT to_regprocedure('private.audit_append(uuid,uuid,uuid,text,text[],jsonb,uuid)') IS NOT NULL AS can_audit \gset`. Inside the transaction, `\if :can_audit` runs `WITH inserted AS (INSERT ... ON CONFLICT ... DO NOTHING RETURNING user_id) SELECT private.audit_append(NULL, NULL, NULL, 'grant.assign', '{}', {scope: global, role: admin, target_type: null, target_id: null}, user_id) FROM inserted`, wrapped in `\o /dev/null` / `\o`. The `\else` branch is the original insert, unchanged. The output is still the one line `global_admin_grants=<n>`. One header paragraph was added.
- **`grant-project-admin.sql`**: the same shape, with `p_project_id` set to the project and `details` set to `{scope: project, role: admin, target_type: null, target_id: <project>}`. The output is still `grants_on_project=<n>`.
- **`check-bootstrap.sh`**:
  - The header now says the check runs five scripts and reads `public.admin_audit_log`, and it describes assertions 11, 12 and 13.
  - `PROJECT_GRANT_SCRIPT` sits beside `GRANT_SCRIPT`, and the new script is checked and copied like the others.
  - A new helper, `new_user`, creates the confirmed users the new assertions need.
- **`infra/README.md`**: one clause was added to each of the two script rows. Prettier re-padded the table, so the separator row's dashes changed too. That is formatter output only, and no other row's text changed (`git diff -w`).

## TDD record

**RED** was run with the assertions written and the scripts unchanged. It exited 1:

```
ASSERTION 11 FAILED -- grant_audit_rows is 'rows=0 actor_null= project_null= account_null=', expected 'rows=1 actor_null=t project_null=t account_null=t'
ASSERTION 11 FAILED -- grant_audit_rows_after_later_runs is 'rows=0 ...', expected 'rows=1 actor_null=t project_null=t account_null=t'
ASSERTION 12 FAILED -- project_grant_audit_rows is 'rows=0 project= actor_null= account_null=', expected 'rows=1 project=<id> actor_null=t account_null=t'
ASSERTION 12 FAILED -- project_grant_audit_rows_after_second_run is 'rows=0 ...', expected 'rows=1 ...'
ASSERTION 12 FAILED -- project_grant_audit_rows_after_unknown_project is '0', expected '1'
```

Assertion 13 passed trivially in RED, because the unchanged scripts never call the writer. It guards the probe, and control 2 below shows that it can fail.

**GREEN** passed after the script change: `bootstrap_check=pass`, exit 0.

## Controls (made after the commit, restored with `git checkout -- infra/scripts/grant-global-admin.sql`)

1. **No audit call.** The audit branch was changed to `SELECT user_id FROM inserted`, and the check exited 1:
   `ASSERTION 11 FAILED -- grant_audit_rows is 'rows=0 actor_null= project_null= account_null=', expected 'rows=1 actor_null=t project_null=t account_null=t'`, plus the same line for `grant_audit_rows_after_later_runs`.
2. **No probe.** The audit branch was made unconditional, and the check exited 1:
   `ERROR:  function private.audit_append(unknown, unknown, unknown, unknown, unknown, jsonb, uuid) does not exist`
   `ASSERTION 13 FAILED -- grant_without_writer_exit is '3', expected '0'`
   `ASSERTION 13 FAILED -- grant_without_writer_rows is '0', expected '1'`

After both controls `git status --short` was clean, and the last run exited 0.

## Final check output (assertions 11 to 13)

```
grant_exit=0
grant_output=global_admin_grants=1
grant_rows=global_admin=1 all=1
grant_audit_rows=rows=1 actor_null=t project_null=t account_null=t
grant_second_run_exit=0
grant_second_run_rows_unchanged=true
grant_unknown_address_exit=3
grant_unknown_address_rows_unchanged=true
grant_without_address_exit=3
grant_without_address_rows_unchanged=true
grant_two_users_exit=3
grant_two_users_rows_unchanged=true
grant_audit_rows_after_later_runs=rows=1 actor_null=t project_null=t account_null=t
address_printed_by_grant=false
address_printed_by_grant_again=false
address_printed_by_grant_unknown=false
address_printed_by_grant_no_address=false
address_printed_by_grant_two_users=false
project_grant_exit=0
project_grant_output=grants_on_project=1
project_grant_audit_rows=rows=1 project=<first project id> actor_null=t account_null=t
project_grant_second_run_exit=0
project_grant_audit_rows_after_second_run=rows=1 project=<first project id> actor_null=t account_null=t
project_grant_unknown_project_exit=3
project_grant_audit_rows_after_unknown_project=1
address_printed_by_project_grant=false
address_printed_by_project_grant_again=false
address_printed_by_project_grant_unknown=false
grant_without_writer_exit=0
grant_without_writer_rows=1
project_grant_without_writer_exit=0
project_grant_without_writer_rows=1
bootstrap_check_seconds=17
bootstrap_check=pass
```

## Other verification

- `yarn lint:check` exits 0, `yarn format:check` exits 0, and `yarn assert:comment-hygiene` reports 0 violations.
- `vitest --config infra/vitest.config.ts`: 30 files, 990 tests passed. `yarn test:unit:tests`: 24 files, 536 tests passed.
- `grep -c grant.assign` gives 3 in each script, and the `to_regprocedure('private.audit_append` probe appears once in each. No `-v` and no connection URL was added.
- No E2E run and no `yarn db:reset`, as the plan says. The check builds and stops its own `bootstrap-check` instance.
- `shellcheck` is not installed on this host, so it was not run.

## Deviations from Plan

None in behaviour. Two notes:
- The `infra/README.md` separator row changed because Prettier re-padded the column after a cell grew. The plan expects this ("re-pads every row of the table"). The change is dashes, not text.
- In assertion 12 the plan says "`ADMIN_EMAIL` the generated address", but by then assertion 11 has given that address to two users, and the script refuses it. Assertion 12 therefore uses a second generated address, which is never printed either.

## Threat Flags

None. No new surface: the scripts already ran as `postgres`. `details` names only the scope, role and target, and the address is still a bound parameter.

## Self-Check: PASSED

- FOUND: infra/scripts/grant-global-admin.sql, infra/scripts/grant-project-admin.sql, infra/scripts/check-bootstrap.sh, infra/README.md
- FOUND: commit e90a3cb93
