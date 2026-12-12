---
phase: 210-launch-runbook
plan: 01
subsystem: infra
tags: [psql, postgres, app-settings, contestant-app, ci, isolated-instance]
status: complete

requires:
  - phase: 196
    provides: "bootstrap.sql, check-bootstrap.sh and the isolated-instance harness the check is modelled on"
provides:
  - "infra/scripts/contestant-access.sql: the named settings command (read, or set one of contestantApp, contestantEditing, underMaintenance, candidateRegistrationModes) with a closed vocabulary, a read-back and the database's own readers as validation"
  - "infra/scripts/check-contestant-access.sh: isolated-instance check (instance contestant-access-check, port base 55700), nine numbered assertions, red against four mutants"
  - "a sql-lint step in CI after the bootstrap check, asserted by deploymentChecksWiring and ciStackPortsGate"
affects: [210-03, 210-04, 210-05, 210-06, 210-07]

actuals:
  tokens: 11823
  tasks: 3
  commits: 4
plan_head_before: c6e1ddf6c3aef7a7d07005b13cf3610d20aa8615
plan_head_after: a34396fc55c9dc5b96fb78045245fa5d5dca5bc5
requirements-addressed: [OPS-04]
requirements-completed: []

tech-stack:
  added: []
  patterns:
    - "psql script with every input bound through `\\bind` (none in statement text), flow control by `\\gset` + `\\if`, and no temporary function, so its read form runs under `default_transaction_read_only=on`"
    - "jsonb write that builds each missing parent on the path, then a per-level read-back (members beside the next key unchanged at every level, value equal at the leaf)"

key-files:
  created:
    - infra/scripts/contestant-access.sql
    - infra/scripts/check-contestant-access.sh
  modified:
    - .github/workflows/main.yaml
    - scripts/tests/deploymentChecksWiring.test.ts
    - scripts/tests/ciStackPortsGate.test.ts
    - .prettierignore

key-decisions:
  - "One script with a key argument, inputs from the environment only (`\\unset` + `\\getenv`): PUBLIC_PROJECT_ID required, CONTESTANT_ACCESS_SET `<key>=<value>`; unset or empty is the read-only form"
  - "notifications.contestantApp is not a key (210-Q5)"
  - "The check uses its own isolated instance (contestant-access-check, port base 55700), not a vitest against the shared stack"
  - "After every write the whole new row must pass private.contestant_editing_in, private.contestant_app_served_entity_types_valid and get_public_app_settings, so a row already holding a refused value blocks every set (210-01-A)"
  - "A project with no settings row is refused in the read form too, naming bootstrap.sql"

patterns-established:
  - "An infra psql script that writes a deployment's database gets an isolated-instance check in sql-lint, its ports in ciStackPortsGate, and no package.json key"

duration: 25min
completed: 2026-12-08
---

# Phase 210 Plan 01: The contestant-access settings command Summary

**`infra/scripts/contestant-access.sql` reads, or sets one of four Contestant App access keys of one project, building the `access` member a bootstrap-shaped row lacks, reading the value back and asking the database's own readers to accept the new row; its isolated-instance check fails on all four planned mutants and runs in CI's sql-lint job.**

## Performance

- **Started:** 2026-12-08T22:06:10Z
- **Completed:** 2026-12-08T22:30Z (about 25 minutes of wall time)
- **Tasks:** 3 of 3
- **Files:** 2 created, 4 modified

## Accomplishments

- The command: `PUBLIC_PROJECT_ID=<id> psql -X -f infra/scripts/contestant-access.sql` prints `contestant_app`, `contestant_editing`, `under_maintenance`, `candidate_registration_modes` (each `source=stored|default|invalid`) and `open_for_voters`, writes nothing (`BEGIN READ ONLY`). With `CONTESTANT_ACCESS_SET=<key>=<value>` it sets exactly one key, prints `before_*`, `after_*`, `open_for_voters` and `changed=yes|no`, and exits 3 with nothing written on any refusal or failed read-back. The project id is never printed and travels only as a bound parameter.
- The check: nine assertions on an instance seeded by `bootstrap.sql` (`BOOTSTRAP_CANDIDATE_REGISTRATION_MODES=email`), reading the row itself after every run (`md5(settings::text)`, `updated_at`, the path, the members beside it, `private.project_contestant_editing`, `private.project_contestant_app_closed`, `get_public_app_settings`). About 12 s per run on this workstation.
- CI: a `sql-lint` step `bash infra/scripts/check-contestant-access.sh` after the bootstrap check and before `supabase start`; the job's timeout 20 → 30 minutes; the ports comment names 55700 to 55709.

A set's output, from a throwaway instance (`ca-sample`, port base 55740, removed afterwards), `CONTESTANT_ACCESS_SET=contestantApp=false` on a fresh bootstrap row:

```
before_contestant_app=true source=default
before_contestant_editing=open source=default
before_under_maintenance=false source=default
before_candidate_registration_modes=identity_provider source=stored
after_contestant_app=false source=stored
after_contestant_editing=open source=default
after_under_maintenance=false source=default
after_candidate_registration_modes=identity_provider source=stored
open_for_voters=false
changed=yes
```

## Task Commits

1. **Task 1: tracer (read form and underMaintenance end to end)** - `a845bd0ff` (feat)
2. **Task 2: the rest of the vocabulary, refusals, readers, idempotence** - `070905892` (feat)
3. **Task 3: the check in CI's sql-lint job** - `19c0b5b2e` (ci)
4. **Comment-hygiene fix of the command's header** - `a34396fc5` (fix)

## Red and green runs (each command as run; no E2E lock on this host: `pgrep -fl 'e2e-run.sh|playwright test'` printed nothing before each)

Task 1, tracer. Mutants made by copying the script into the scratchpad and editing the copy:
- M1, the write replaced by `jsonb_set(s.settings, $2::text[], $3::jsonb)`, read-back kept: `bash infra/scripts/check-contestant-access.sh --script <scratch>/m1.sql` → `check_exit=1`, last line `contestant_access_check=fail`, standard error: `ASSERTION 3 FAILED -- maintenance_on_exit is '3', expected '0'`, `... maintenance_on_stored is 'absent', expected 'true'` (the command itself refused: `contestant-access: the row read back does not hold the value asked for ...`).
- M2, the same write with the read-back gate removed: `check_exit=1`, `contestant_access_check=fail`, `ASSERTION 3 FAILED -- maintenance_on_stored is 'absent', expected 'true'` and `maintenance_off_stored is 'absent', expected 'false'` (the command exited 0; the check's own read of the row caught it).
- Green: `bash -n infra/scripts/check-contestant-access.sh && bash infra/scripts/check-contestant-access.sh; echo "check_exit=$?"` → `contestant_access_check=pass`, `check_exit=0`. Tracer gate: re-run end to end green before expanding.

Task 2, assertions 4 to 9 added to the check first, run against Task 1's command: `check_exit=1`, `contestant_access_check=fail`, failing `ASSERTION 4` (`editing_locked_exit is '3'`, `editing_locked_read_by_database is 'open', expected 'locked'`, …), `ASSERTION 5` (`app_closed_read_by_database is 'f', expected 't'`), `ASSERTION 6` (`modes_identity_provider_public_answer is '["email"]', expected '["identity_provider"]'`, `modes_empty_stored is '["email"]', expected '[]'`), `ASSERTION 7` (`modes_repeated_stored is '["email"]', expected '["identity_provider", "email"]'`) and `ASSERTION 8` (`refused_settings_not_object_says_why is 'false'`: Task 1's command exited 3 on that row with a jsonb_set error, not a `contestant-access:` finding).
- M3, the vocabulary check removed (any key accepted at `{access,<key>}`, any value stored as a JSON string): `check_exit=1`, `contestant_access_check=fail`, `ASSERTION 8 FAILED -- refused_unknown_key_exit is '0', expected '3'`, `refused_unknown_key_row_unchanged is 'false'`, `refused_maintenance_not_boolean_exit is '0'` (the other three bad values were still refused by the database's readers).
- M4, the `IS DISTINCT FROM` guard removed: `check_exit=1`, `contestant_access_check=fail`, `ASSERTION 9 FAILED -- repeat_second_changed is 'changed=yes', expected 'changed=no'`, `repeat_second_row_unchanged is 'false', expected 'true'`.
- M1 and M2 re-made from the final command also fail (`check_exit=1`): M1 on assertions 3, 4, 5 and 9; M2 on 3, 4 (the readers refuse the unstored editing word), 5 and 9.
- Green: `bash infra/scripts/check-contestant-access.sh; echo "check_exit=$?"` → a measurement line for each of assertions 1 to 9, `contestant_access_check=pass`, `check_exit=0`. Final run after the last commit: pass, 0 assertion lines on standard error.

Task 3: `yarn workspace @openvaa/repo-gates vitest run tests/deploymentChecksWiring.test.ts tests/ciStackPortsGate.test.ts` before the workflow step → `wiring_exit=1`, `× runs bash infra/scripts/check-contestant-access.sh in the sql-lint job, after the bootstrap check and before the shared stack starts`, 1 failed | 28 passed. After: the same plus `tests/ciJobTimeoutsGate.test.ts` → `wiring_exit=0`, 45 passed.

## Plan checks

| Check | Result |
|---|---|
| `bash infra/scripts/check-contestant-access.sh` | exit 0, `contestant_access_check=pass` |
| `yarn workspace @openvaa/repo-gates vitest run tests/deploymentChecksWiring.test.ts` (with the two gates beside it) | exit 0, 45/45 |
| `yarn test:unit:infra` | exit 1 with the default macOS `TMPDIR` (one phase-207 case, deferred, see below); `TMPDIR=<scratchpad, no trailing slash> yarn test:unit:infra` exit 0, 963/963 |
| `yarn assert:comment-hygiene` | exit 0 (after `a34396fc5`; it was red on the first header, which is why that commit exists) |
| `TURBO_ENV_MODE=loose yarn lint:check` | exit 1, only from `@openvaa/docs#lint` on `apps/docs/src/lib/navigation.config.ts` (the other agents' uncommitted quote reformat, not this plan's). `yarn turbo run lint --filter='!@openvaa/docs'` exit 0; `eslint tests` exit 0 (1 warning); `yarn typecheck:tests` exit 2 on 11 `Buffer`/`Uint8Array` errors in `packages/dev-seed` and `tests/` files this plan does not touch (deferred); `yarn typecheck` and the 23 `assert:*` links run as one chain, exit 0 |
| `bash -n infra/scripts/check-contestant-access.sh` | exit 0 |
| Acceptance greps | `CONTESTANT_ACCESS_SET` 6, `getenv` 2, `55700` 1, `nominationsLocked` 3, `identity_provider` 5, `contestant_editing_in` 4, `get_public_app_settings` 2, `updated_at` in the check 6, `bash infra/scripts/check-contestant-access.sh` in main.yaml 1, `check-contestant-access.sh` in the wiring test 5, `contestant-access` in package.json 0 |
| E2E | none: no served change (`infra/scripts/`, `.github/`, `scripts/tests/`, `.prettierignore` only) |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `.prettierignore` names the new psql script**
- **Found during:** Task 1
- **Issue:** prettier-plugin-sql cannot parse psql meta-commands; `prettier --check infra/scripts/contestant-access.sql` exited 2, which would redden `format:check`.
- **Fix:** added the file to the named list of psql scripts in `.prettierignore`, beside `grant-project-admin.sql`.
- **Commit:** `a845bd0ff`

**2. [Rule 2 - Missing critical] the CI ports gate covers the new instance's ports**
- **Found during:** Task 3
- **Issue:** `scripts/tests/ciStackPortsGate.test.ts` reads the isolated-instance port bases from a named list of scripts and a `PORT_BASE_[A-Z]+=` pattern; the new check's ports (55700 to 55709) would not have been checked against the job's ephemeral range.
- **Fix:** the check joins `ISOLATED_INSTANCE_SCRIPTS` and `STACK_STARTS`, the pattern admits an underscore (`PORT_BASE_CONTESTANT_ACCESS`), the counts read 40 ports.
- **Commit:** `19c0b5b2e`

**3. [Rule 3 - Blocking] the sql-lint job's timeout 20 → 30**
- **Found during:** Task 3
- **Issue:** the job's timeout comment budgets 10 minutes for the bootstrap check's isolated instance; a second instance start in the same job had no budget.
- **Fix:** 10 more minutes, with the comment saying so; `ciJobTimeoutsGate` stays green.
- **Commit:** `19c0b5b2e`

**4. [Rule 1 - Bug] the command's header broke comment lines mid-sentence**
- **Found during:** plan verification
- **Issue:** `yarn assert:comment-hygiene` refused the aligned key table (4 violations).
- **Fix:** one punctuated line per key.
- **Commit:** `a34396fc5`

**5. Scope additions within the plan's intent (no rule needed):** a `source=invalid` marker for a stored value the database or the screens do not read (the plan names `stored|default`); assertion 8 covers ten cases (the plan's eight, plus `contestantApp=no` and an id that names no project); assertion 3 also checks the `before_`/`after_` lines; the read form runs in `BEGIN READ ONLY`.

## Operator decisions

- **210-01-A** (appended to `210-OPERATOR-DECISIONS.md`): a settings row the database already refuses blocks every set, the maintenance switch included. Reversible by narrowing the readers check to the key's own reader.

## Deferred Issues

- `yarn test:unit:infra` is red on macOS when `TMPDIR` ends with `/`: phase 207's `candidate-load-check.sh --self-test` case `accounts-mounted-read-only` compares a `…/T//…` path with a normalised one. Logged in `deferred-items.md`; no file of this plan touches it.
- `yarn typecheck:tests` is red in this tree (11 `Buffer` → `Uint8Array<ArrayBufferLike>` errors, TypeScript 6.0.3 with `@types/node` 24.19.2), in files this plan does not touch. Logged in `deferred-items.md`.

## Notes for later plans

- **210-03 (runbook, infra README rows):** the run form is `PUBLIC_PROJECT_ID=<id> psql -X -f infra/scripts/contestant-access.sql` for the read and `PUBLIC_PROJECT_ID=<id> CONTESTANT_ACCESS_SET=<key>=<value> psql -X -f infra/scripts/contestant-access.sql` for a set, with the libpq `PG*` variables as `postgres` through a direct or session-pooler connection. Keys and words: `contestantApp=true|false`, `contestantEditing=open|nominationsLocked|locked`, `underMaintenance=true|false`, `candidateRegistrationModes=<comma list of identity_provider,email,code, or empty>`. Exit 0 done, 2 connection, 3 finding (message begins `contestant-access:`, nothing written). Output lines are listed above; `source=invalid` flags a stored value the database refuses.
- **210-04/05 (sitting):** the read form works under `PGOPTIONS='-c default_transaction_read_only=on'` (measured on the throwaway instance: exit 0, the five lines), so the production checks can run it read-only by construction. A set under that option exits 3 (`cannot execute SELECT FOR UPDATE in a read-only transaction`) and writes nothing. The sitting can assert `changed=yes|no` and the `after_<name>=… source=stored` line instead of parsing the row.
- The command refuses a project with no settings row in the read form as well (message names `infra/scripts/bootstrap.sql`).
- The check needs Docker and `yarn install` only; it takes about 12 s here with the images present. Port base 55700 is now taken; a next isolated-instance check should use 55800 or above (the instance `ca-sample` at 55740 was a throwaway and is removed).
- `yarn lint:check` stays red in this tree while `apps/docs/src/lib/navigation.config.ts` holds the other agents' uncommitted reformat; 210-03 should expect it.
- OPS-04 is not marked complete here: 210-07 closes it.

## Self-Check: PASSED

- Files: `infra/scripts/contestant-access.sql`, `infra/scripts/check-contestant-access.sh`, `.github/workflows/main.yaml`, `scripts/tests/deploymentChecksWiring.test.ts`, `scripts/tests/ciStackPortsGate.test.ts`, `.prettierignore`: all FOUND.
- Commits `a845bd0ff`, `070905892`, `19c0b5b2e`, `a34396fc5`: all FOUND as ancestors of HEAD; none deletes a file.
- `git rev-list --count c6e1ddf6c..a34396fc5` = 4, the `commits:` above.
- The working tree holds no uncommitted change of this plan's code files; the other agents' `apps/docs` changes were never staged (`git diff --cached --name-only` checked before each commit).
