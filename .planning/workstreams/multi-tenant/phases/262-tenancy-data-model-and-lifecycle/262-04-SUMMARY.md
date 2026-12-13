---
phase: 262-tenancy-data-model-and-lifecycle
plan: 04
subsystem: infra
tags: [bootstrap, psql, multi-tenant, deployment-settings, docs]
requires: [262-03]
provides:
  - infra/scripts/bootstrap-deployment.sql, the deployment step
  - infra/scripts/bootstrap-project.sql, the first-project step over private.project_create
  - infra/scripts/bootstrap.sql running both in one transaction
  - check-bootstrap.sh with ten assertions, run by path
affects: [262-05, 263, 264, 265, 273]
key-files:
  created:
    - infra/scripts/bootstrap-deployment.sql
    - infra/scripts/bootstrap-project.sql
  modified:
    - infra/scripts/bootstrap.sql
    - infra/scripts/check-bootstrap.sh
    - .prettierignore
    - apps/frontend/src/lib/server/startup/environmentReference.test.ts
    - scripts/tests/deploymentChecksWiring.test.ts
    - .github/workflows/main.yaml
    - apps/docs/src/routes/(content)/developers-guide/configuration/environmental-variables/+page.md
    - apps/docs/src/routes/(content)/developers-guide/deployment/+page.md
    - infra/README.md
    - .planning/research/multi-tenant/CONFIG-AUDIT.md
requirements: [TEN-04]
---

# Phase 262 Plan 04: Bootstrap split Summary

The deployment bootstrap is two idempotent step scripts, a per-deployment step and a first-project step that makes its one write through `private.project_create`, and `bootstrap.sql` runs both in one transaction, so the one command of a single-project deployment writes the rows it wrote before.

## Commits

| Task | Commit | Subject |
|------|--------|---------|
| 1 | `760b34e43` | feat(262-04): bootstrap as a deployment step and a first-project step, with bootstrap.sql running both |
| fix | `98f0b0640` | fix(262-04): join two header lines of bootstrap-project.sql that the comment-hygiene guard refuses |
| 2 | `a8cf4da8c` | test(262-04): hold both bootstrap steps to the environment reference; docs for the two steps |

No file under `apps/supabase/` changed. Under `apps/frontend/` only `src/lib/server/startup/environmentReference.test.ts` changed.

## As built

`infra/scripts/bootstrap.sql`: `\set ON_ERROR_STOP on`, `SET log_parameter_max_length_on_error = 0`, `\set bootstrap_one_transaction true`, `BEGIN`, `\ir bootstrap-deployment.sql`, `\ir bootstrap-project.sql`, `COMMIT`. It reads no environment variable itself. It must be run with `-f` and a path, because `\ir` resolves beside the file.

Each step sets `ON_ERROR_STOP`, unsets every variable before `\getenv`, and wraps its own `BEGIN` and `COMMIT` in `\if :{?bootstrap_one_transaction} \else ... \endif`, so it commits by itself when run alone and takes part in the caller's transaction under the one command.

`bootstrap-deployment.sql` holds everything per deployment of the former single script, unchanged in behaviour: the checks of its variables, the secret-key shape test, the account insert, the two `storage_config` writes with the bound key, the `service_role_key` clean-up probe, the `deployment_settings` upsert and the `access_caller_max` update. New: one UPDATE each of `tenant_zone`, `reserved_subdomains` and the `candidate` member of `default_served_entity_types`, run only when its variable is set and only when `information_schema.columns` shows the column, otherwise a warning that the value was not written. A malformed zone or label refuses the run before any write. After its writes it warns, with status 0, when a tenant zone is stored and the reserved list is empty.

`bootstrap-project.sql` probes `to_regprocedure('private.project_create(uuid, uuid, text, text, text[], boolean, text)')`, the project row and the account row, then makes one call: `private.project_create(<PUBLIC_PROJECT_ID>::uuid, '00000000-0000-0000-0000-000000000001', <name>, <default locale>, <locale array or NULL>, <open_for_voters>::boolean, <subdomain or NULL>)`, its result taken into a psql variable so that nothing is printed. It holds no `INSERT` of its own. With the function absent it warns and exits 0 when the project exists, and refuses with status 3 when it does not; it refuses with status 3 when the account row is missing.

| Step | Variable | Required | When not set |
|------|----------|----------|--------------|
| deployment | `BOOTSTRAP_STORAGE_URL` | yes | exit 3 |
| deployment | `SUPABASE_SECRET_KEY` | yes | exit 3 |
| deployment | `BOOTSTRAP_BEHIND_CLOUDFLARE` | yes | exit 3 |
| deployment | `BOOTSTRAP_ACCOUNT_NAME` | no | `Default Account` |
| deployment | `BOOTSTRAP_ACCESS_CALLER_MAX` | no | the current value is kept |
| deployment | `BOOTSTRAP_CANDIDATE_REGISTRATION_MODES` | no | `default_served_entity_types` is kept |
| deployment | `BOOTSTRAP_TENANT_ZONE` (new) | no | `tenant_zone` is kept |
| deployment | `BOOTSTRAP_RESERVED_SUBDOMAINS` (new) | no | `reserved_subdomains` is kept |
| project | `PUBLIC_PROJECT_ID` | yes | exit 3 |
| project | `BOOTSTRAP_PROJECT_NAME` | no | `Default Project` |
| project | `BOOTSTRAP_DEFAULT_LOCALE` | no | `en` |
| project | `BOOTSTRAP_OPEN_FOR_VOTERS` | no | `false` |
| project | `BOOTSTRAP_PROJECT_LOCALES` (new) | no | no subset is stored |
| project | `BOOTSTRAP_PROJECT_SUBDOMAIN` (new) | no | no host is written |

The two list variables are comma-separated, entries trimmed, empty entries dropped, each kept once in the order given. A list variable counts as set when its value is not blank, so a value of only commas writes an empty list.

**The measured `\ir` behaviour the design rests on.** With `ON_ERROR_STOP` on, a statement that fails inside a file included with `\ir` ends the including script with status 3, and the `COMMIT` after the include is never reached. Assertion 2 holds it: the project step refuses `PUBLIC_PROJECT_ID=not-a-uuid` after the deployment step has written, the run exits 3, and every table is as the fresh database had it.

`check-bootstrap.sh` copies the one command and its two steps into `/tmp/bootstrap-check-scripts` of the instance's database container with `docker cp` and runs each by path with `psql -X -q -f`, variables still passed by name with `-e`. `--script <path>` names the one-command script; the steps are taken from its directory. It reads six tables (`public.project_domains` added).

## The ten assertions, as the check printed them

```
refused_run_exit=3
refused_run_rows_unchanged=true
refused_project_run_exit=3
refused_project_run_rows_unchanged=true
first_run_exit=0
account_rows=1
project_rows=1
settings_rows=1
settings={"contestantApp": {"servedEntityTypes": {"candidate": {"registrationModes": []}}}}
project_state=status=active locales_null=t
host_rows=0
supabase_url=http://kong:8000
secret_key_matches=1
behind_cloudflare=t
access_caller_max=30
second_run_exit=0
row_counts=1,1,1,0,2,1
open_for_voters=t
supabase_url_after_second_run=http://kong:8000/bootstrap-check-second-run
kept_rows_unchanged=true
caller_max_run_exit=0
access_caller_max_after_caller_max_run=45
deployment_step_exit=0
deployment_step_row_counts=1,1,1,0,2,1
deployment_step_kept_rows_unchanged=true
project_step_exit=0
project_step_rows=projects=2 settings=2 hosts=0
second_project_settings={"contestantApp": {"servedEntityTypes": {"candidate": {"registrationModes": []}}}}
first_project_rows_unchanged=true
project_step_second_run_exit=0
project_step_second_run_rows_unchanged=true
project_step_without_id_exit=3
project_step_without_id_rows_unchanged=true
zone_only_exit=0
zone_only_warned=true
tenant_zone_after_zone_only_run=vaa.example.org
zone_settings_exit=0
zone_settings_warned=false
zone_settings=vaa.example.org {central,admin2} {"candidate": {"registrationModes": ["email", "code"]}}
zone_kept_exit=0
zone_settings_kept=vaa.example.org {central,admin2} {"candidate": {"registrationModes": ["email", "code"]}}
zone_malformed_exit=3
zone_malformed_rows_unchanged=true
project_with_host_exit=0
third_project_locales={en,fi}
third_project_settings={"contestantApp": {"servedEntityTypes": {"candidate": {"registrationModes": ["email", "code"]}}}}
third_project_host=demo.vaa.example.org subdomain primary=t verified=t
earlier_projects_settings_unchanged=2
project_reserved_exit=3
project_reserved_rows=projects=0 settings=0 hosts=0
bootstrap_check_seconds=16
bootstrap_check=pass
```

Assertions 1 to 5 are the one command (lines `refused_run_exit` to `access_caller_max_after_caller_max_run`), 6 and 7 each step alone, 8 the three settings, 9 a project with a locale subset and a host, 10 a reserved label. Exit 0.

## Red records

| Task | Observed before the change |
|------|----------------------------|
| 1 | The reworked check against the unchanged scripts: exit 2, `FATAL -- the step script is not a file: .../infra/scripts/bootstrap-deployment.sql` |
| 2 | `environmentReference.test.ts` on the tree after Task 1: `infra/scripts/bootstrap.sql: has no \getenv line`. After the test read both steps and before the page changed: the four new names, each `is not listed in backticks` |

## Negative controls

Each on a copy of the three scripts in a temporary directory passed with `--script`; none committed.

| Control | Mutation | Failing assertions |
|---------|----------|--------------------|
| (a) | `bootstrap.sql` without `BEGIN`, `COMMIT` and the variable | `ASSERTION 2 FAILED -- refused_project_run_rows_unchanged is 'false', expected 'true'`, and no other |
| (b) | `bootstrap-project.sql` passing NULL as the subdomain | `ASSERTION 9 FAILED -- third_project_host is ''`; `ASSERTION 10 FAILED -- project_reserved_exit is '0'` and `project_reserved_rows is 'projects=1 settings=1 hosts=0'` |
| (c) | `bootstrap-deployment.sql` writing `reserved_subdomains` whether or not its variable is set | `ASSERTION 8 FAILED -- zone_settings_kept is 'vaa.example.org {} ...'`; assertion 10 too, the label being no longer reserved |
| reference test | the `BOOTSTRAP_TENANT_ZONE` row removed from the environment page | `BOOTSTRAP_TENANT_ZONE: is not listed in backticks on apps/docs/.../environmental-variables/+page.md`, 1 failed and 23 passed; 24 passed once restored |

## Gates

| Gate | Result |
|------|--------|
| `bash infra/scripts/check-bootstrap.sh` | exit 0, `bootstrap_check=pass` |
| pgTAP | Files=90, Tests=4217, PASS (unchanged by this plan) |
| `yarn db:lint:sql` | exit 0; 0 errors, 3 warnings |
| `yarn lint:check` | exit 1 at `assert-comment-hygiene` on `bootstrap-project.sql:27` (a description on a second comment line), fixed in `98f0b0640`; exit 0 after it |
| `yarn format:check` | exit 0 |
| `yarn test:unit` | exit 1 on the known `labelWrap.test.ts` red only: frontend 1 failed, 12368 passed, 33 skipped (441 files). `yarn test:unit:tests` 24 files, 536 passed; `yarn test:unit:infra` 28 files, 963 passed |
| config audit | `OK: every enumerated input has a row and no row is stale` |

## Lines changed in the shared files (for the merge with Phase 264)

`infra/README.md`, § Scripts table: the `scripts/bootstrap.sql` row gains the sentence `It runs the two steps below in one transaction.` at the end of its second cell, and two rows are added directly under it, `scripts/bootstrap-deployment.sql` and `scripts/bootstrap-project.sql`. No other line; line 14's sentence is unchanged.

`apps/docs/src/routes/(content)/developers-guide/deployment/+page.md`, § The Supabase project: in the paragraph `**The bootstrap.**`, the words `the script writes it only into a settings row it creates` became `it sets the deployment's default, which a project takes into its settings row when it is created`; and one new paragraph, `**The bootstrap's two steps.**`, stands directly after the paragraph that begins `It exits 0 with every row in place` and before `**The first administrator.**`.

`.github/workflows/main.yaml`, job `sql-lint`: the three comment lines above the bootstrap check step and the step's `name:` (`Run the bootstrap check (the one command, each step alone, and their refusals)`). The `run:` line is unchanged.

`apps/docs/src/routes/(content)/developers-guide/configuration/environmental-variables/+page.md`, § Bootstrap: one new paragraph under the opening one (`The script runs two steps in one transaction ...`); the `BOOTSTRAP_CANDIDATE_REGISTRATION_MODES` row reworded, its "When unset" cell now `The current value`; four rows added at the end of the table (`BOOTSTRAP_TENANT_ZONE`, `BOOTSTRAP_RESERVED_SUBDOMAINS`, `BOOTSTRAP_PROJECT_LOCALES`, `BOOTSTRAP_PROJECT_SUBDOMAIN`). § Settings that are not environment variables: one new paragraph at its end.

## Note for the operator

Re-running the bootstrap with `BOOTSTRAP_CANDIDATE_REGISTRATION_MODES` set now rewrites the deployment's default for new projects. Before, the value was read only when the first project's settings row was created. An existing project's settings are untouched either way.

On a database that has not received this phase's migration, the one command still rotates a key when the project exists: the deployment step warns for each new setting it could not write, and the project step warns that nothing was done. With no project yet it refuses with status 3 and says to push the migrations first.

## Deviations from Plan

**1. [Rule 1 - Bug] Comment-hygiene guard.** The header of `bootstrap-project.sql` described two optional variables on a second comment line, which `assert-comment-hygiene` refuses; fixed in its own commit.

Otherwise as written. Two choices the plan left open: the project step checks the shape of `BOOTSTRAP_PROJECT_LOCALES` itself and leaves the subdomain's shape to the trigger of `public.project_domains` (`OV101`), which names the refusal on standard error; and the check also asserts that the warning is absent once labels are reserved.

## Assumptions for the operator to overrule

A1 the tenant zone and the deployment's reserved labels are `private.deployment_settings` columns, and the reserved list must name the central host's label; A2 the deployment's default registration modes are the column `default_served_entity_types`; A3 `projects.locales` is nullable and shape-checked only; A4 the bootstrap is two step files and `bootstrap.sql` runs both; A5 new codes start at `OV101`; A6 one migration file, created in plan 01 and extended in the phase; A7 a project admin reads its project's hosts; A8 authority refusals are `42501` and not-found is `P0002`; A9 every status transition is allowed; A10 the plain index on `project_id` is kept; A11 the E2E projects pull their own setup dependencies. Open questions: `get_public_app_settings` is not changed in this phase; no project-to-primary-host function, the service role gets SELECT; audit rows belong to Phase 266.

Under A4, what was built: two step files plus `bootstrap.sql` running both in one transaction, so the one-command path is unchanged for a single-project deployment. Carried from plan 262-03: a NULL subdomain writes no host; a subdomain with no tenant zone is `OV103`.

Added by this plan: the script cannot set a stored tenant zone back to none (an unset variable keeps the value); the bootstrap writes only the `candidate` member of `default_served_entity_types` and keeps any other member.

## Deferred items

- A way to clear a stored tenant zone, or to set default served entity types other than `candidate`, from the bootstrap: not built; psql as `postgres` does both.
- A check that a newly reserved label is not already a project's host: not built.

## Self-Check: PASSED

Both created scripts exist and the three commits are on `phase/262-tenancy-data-model`.
