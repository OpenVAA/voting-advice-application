---
phase: 207-portrait-caching-and-election-scale-load
plan: 09
subsystem: operator-session
tags: [staging, load-test, perf-04, load-05, load-06, unattended-sitting]
status: in progress
requires: ["207-08"]
provides:
  - "Task 1: the operator's session-1 choices, fixed as the script's flags"
  - "evidence/207-session-1.sh --secrets-file unattended mode, with its self-test and guide section"
affects: ["207-09 Task 2 (the sitting)", "207-09 Task 3 (the evidence)"]
key-files:
  modified:
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-session-1.sh
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-session-1-selftest.sh
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-session-1-guide.md
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-OPERATOR-DECISIONS.md
decisions:
  - "Session 1 takes the override path at the D-83 peak, password sign-in only (operator, Task 1)"
  - "Claude runs the sitting unattended from the secrets file and also approves the staging deploy gate (operator)"
---

# Phase 207 Plan 09: Operator session 1 — in progress

**Status: in progress.** Task 1 is answered and recorded. Before the sitting, the session script gained the unattended
`--secrets-file` mode the operator's second answer calls for. Task 2 (the sitting on staging) and Task 3 (the evidence,
requirement statuses and LOAD-06 route) are pending. No hosted call has been made in this plan so far.

## Task 1: the operator's choices (recorded verbatim)

On 2026-12-08, in the main session, the operator answered Task 1:

> Override, D-83 peak (Recommended)

That is option `override-default-peak`: the separate load project with a `PUBLIC_PROJECT_ID` override, at D-83's peak
of 5,000 candidates, 20 % of them in the first hour and a peak factor of 3, or 50 sign-ins a minute. Password sign-in
only.

The session's flags:

```
--copy override --candidates 5000 --first-hour-share 0.20 --peak-factor 3
```

`--first-sign-in` is not given, so the record shows `FIRST_SIGN_IN=off`. The script accepts `--first-hour-share` as a
decimal fraction from 0 to 1 (`0.20`, the documented default) and `--peak-factor` as a number. Those values give
`PEAK_PER_MINUTE=50`. The steps stay at their defaults: `--steps 5,10,25,50,75 --max-rate 75 --step-seconds 300`. In
record form: `copy=override`, `candidates=5000`, `first_hour_share=0.20`, `peak_factor=3`, `first_sign_in=off`.

The operator also answered how the sitting is run, again verbatim:

> 1 - you approve the deploy as well

Claude runs the sitting unattended from the secrets file (`~/.config/openvaa/staging-sitting.env`, the standing
arrangement of 2026-11-29). Claude also approves the GitHub `staging` environment deploy gate for the run that the
sitting's step 1 dispatches. The script itself never approves it. It prints the ids, and the orchestrator approves out
of band.

## The unattended mode (prepared for Task 2)

Commit `9347ecd3c` adds `--secrets-file F` to `evidence/207-session-1.sh`. It follows the shape of `88a8d6513`
(189.1.2-15).

- **The file is checked before it is read.** It must be mode 600 or 400 and lie outside the working tree, unless Git
  ignores it. Otherwise the script refuses with exit 2.
- **The file is parsed, never sourced.** Only the names the steps read are exported: `SUPABASE_ACCESS_TOKEN`,
  `SUPABASE_SECRET_KEY`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_DB_PASSWORD`, `SUPABASE_URL`, `PG*` and
  `SMOKE_CONTESTANT_*`. Any other name in the file is ignored and never reaches a child process.
- **Missing names are derived where that is safe:**
  - `SUPABASE_URL` from the staging ref;
  - `PGPASSWORD` from `SUPABASE_DB_PASSWORD`;
  - the session pooler host from the Management API, with user `postgres.<ref>`, port 5432 and `verify-full` against
    the committed root;
  - the smoke contestant from its keychain item, waiting at most 30 s.
- **A name that is still missing stops the run before step 0.** It is named in `SECRETS_MISSING=` (names only), and no
  record is created.
- **The script answers its own confirmations.** Every WRITES confirmation is answered `y` and recorded
  (`stepN_confirmed=y unattended=yes`). Step 0 confirms the peak only when all three peak flags are on the command line
  (`step0_confirmed=y unattended=yes`).
- **It never asks a question or waits on a terminal.** Unattended, the terminal is never opened. Any other question
  gate-fails (`reason=unattended-question`, exit 3), as does every failed gate.
- **The database connection is checked first.** Step 0 makes one `select 1` before any write (`pg_preflight_exit=`).
- **It never approves the deploy.** Step 1 prints `AWAITING_STAGING_APPROVAL run=<id> environment_id=<id>` once the
  run waits on `staging`, to the log and to the record. It then polls every 15 s, bounded by `--approval-timeout`
  (default 3600 s), and gate-fails with `staging-approval-timeout`.
- **`--secrets-check`** prints only `SECRETS_FROM_FILE`, `SECRETS_DERIVED` and `SECRETS_MISSING`.

The self-test covers each new behaviour:

- the whole override path unattended;
- the peak flags missing;
- a file mode other than 600 or 400;
- a file inside the tree, both refused and ignored;
- missing names, named;
- the keychain derivation;
- a non-y/n question that gate-fails without reading an answer;
- the approval wait printed once and timing out;
- the unnamed bound and `--bound`;
- `--bound` without `--from 11`.

It passes: 25 scenarios, 208 checks. AWS SSO and `gh` stay ambient. The step-0 tool, account and run checks are
unchanged.

## Deploy commit check

Step 0 requires `--deploy-commit` to equal `git rev-parse HEAD`. Phase 206's full run,
`../206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-13-full-run.md`
(`tests/e2e-runs/206-full/head`), was made at `d8666e2dd731a2fa742dc4d7246e32eec841fb97`. Both of these were empty at
`990f5f4ee`, the HEAD when this plan started:

- `git diff --stat d8666e2dd731a2fa742dc4d7246e32eec841fb97 HEAD -- . ':!.planning'`
- `git diff --quiet` (exit 0)

The three commits after `d8666e2dd` change `.planning/` only, and so do this plan's commits. The sitting can therefore
deploy the HEAD current at run time: its non-`.planning` tree is the one that went green.

The working tree also holds uncommitted `apps/docs` changes that are not this plan's. The deploy pushes the commit, not
the working tree, so they are not deployed. They were left alone and not staged.

## Deviations from Plan

**1. [Rule 2 - Missing critical functionality] Unattended mode added to the session script before the sitting.** The
operator's second answer and the 2026-11-29 standing arrangement call for an unattended sitting. The script had only
the attended, terminal-driven form. The new mode is described above. The deferred choices inside it are 207-09-A to
207-09-D in `207-OPERATOR-DECISIONS.md`. Commit `9347ecd3c`.

## Deviation: dev-seed chunking (Rule 3, blocking)

**Found during:** Task 2, session step 5 on staging. `yarn db:seed --template load --allow-remote --project-id <load
project>` stopped with `bulkImport failed: canceling statement due to statement timeout`. Locally the same teardown
(`yarn db:seed:teardown --prefix load_ --project-id <p>`), which step 9 runs, already failed with `bulkDelete failed:
canceling statement due to statement timeout`.

**Root cause (measured on the local stack, no hosted call):**

- PostgREST connects as `authenticator` and switches to `service_role` for the secret key. `service_role` has no
  `statement_timeout` of its own, so the session keeps `authenticator`'s `statement_timeout=8s` (with
  `lock_timeout=8s`), the Supabase default. PostgREST 16.6 applies a setting on `service_role` when one exists: with
  `service_role` set to `1s` the old seed failed in 3 s.
- **Seed:** the writer sent all 10,035 `load` rows in one `bulk_import` call, one statement. Locally that call takes
  1.5 s. Staging needed more than 8 s, so hosted ran at least 5.3 times slower than local.
- **Teardown:** `bulk_delete` deletes `questions` before `candidates`. Each question delete fires
  `cascade_question_delete_to_answers`, which rewrites the `answers` of every candidate: 22 x 5,000 row updates, 15.2 s
  locally in that statement alone (nominations 0.9 s, candidates 0.9 s). The row count was not the problem.

**Fix (`31c97cfd9`, `[package]`):** `packages/dev-seed/src/bulkCalls.ts`, `BULK_CALL_MAX_ROWS = 1000`.

- **Small data is unchanged.** A dataset of at most 1,000 rows keeps one `bulk_import` call, which is the same
  payload object (the unit test asserts `toBe`), and one `bulk_delete` call naming all 10 tables by prefix (asserted
  `toEqual` to the former object). That covers every E2E template and `default`: the largest is `default` at 751 rows,
  then `e2e/base` at 180. A unit test runs the pipeline of every built-in template and asserts that only `load`,
  `load-served` and `smoke` (2,016 rows) split.
- **The one added call on the small path:** teardown first reads the prefix's ids, with 10 paged, project-scoped
  `listTeardownRows` GETs. The `bulk_delete` call itself is byte-identical.
- **Seed above the limit:** the elections, constituency groups and constituencies go whole in call 1, because
  `bulk_import` writes their link rows inside the same call. The rest follows in `processing_order` and array order,
  at most 1,000 rows a call. `resolve_external_ref` resolves against the database, so a later call's references
  resolve to rows already committed. The answers (`importAnswers`) and question scopes (`linkQuestionScopes`) were
  already one small statement per row, so they need no change.
- **Teardown above the limit:** rows are deleted by id, at most 1,000 a call, in `SPLIT_DELETE_ORDER`. Nominations
  come first, children before parents, then candidates and the other entities, and questions last. So no question
  delete rewrites an answer.
- **Atomicity:** above the limit each call is its own transaction. The error names the call, for example
  `call 2 of 3; call 1 is committed`. Re-running the seed or the teardown completes it. The writer doc comment, the
  README (_Writes at election scale_ and Troubleshooting) and, in `c3ec90eb3`, the docs seed-data page and the database
  skill say so.
- **Order kept in step with the SQL:** `BULK_IMPORT_ORDER` is held to the SQL `processing_order` by a test.

**Red and green on the local stack:** `service_role` `statement_timeout` was set to `1s` and restored afterwards. 1 s
stands in for staging's 8 s, since the local stack runs at least 5.3 times faster.

| Run | Before the fix (HEAD code) | After the fix |
|---|---|---|
| seed, load project already full | exit 1, `bulkImport failed: … statement timeout`, rows unchanged | exit 0, 24 s |
| seed, empty load project | exit 1, same error, 0 rows written | exit 0, 35 s, 10,036 rows |
| teardown | exit 1, `bulkDelete failed: … statement timeout`, 5,000/5,000/22 left | exit 0, 18 s, 10,035 deleted, 0 left |
| seed and teardown at the stack's own 8 s | teardown exit 1 (9.5 s) | seed exit 0 (30 s), teardown exit 0 (17 s), 0 left |

After the restore, `service_role` holds no setting and `authenticator` holds `statement_timeout=8s` again, both read
back from `pg_roles`.

**Checks:**

- `packages/dev-seed` unit tests: 79 files, 1,282 passed.
- `yarn build --filter=@openvaa/dev-seed`: exit 0. `typecheck`: exit 0. `lint`: 0 errors, and the 15 warnings were
  already there.
- Prettier is clean on the touched files. `yarn assert:comment-hygiene`: 0 violations.
- `typecheck:tests`: the known 11 Buffer errors, none new.

**E2E:** `tests/e2e-runs/207-09-devseed-chunks-voter-journey-3`, `--project voter-journey`, at HEAD `c3ec90eb3`.

- Wrapper exit 0, preflight confirmed, no void marker, `restore: ok`. 4/4 passed: `data-setup-base` 1, `voter-journey`
  2, `data-teardown-base` 1.
- `voter-journey` 2 against 2 in `206-full` (1018): delta +0. The titles are unchanged, since no spec changed.
- Two earlier attempts ran no spec, because this checkout has no root `.env`. In `-voter-journey`, the wrapper exited
  4 before preparing the database, with no `SUPABASE_SECRET_KEY`. In `-voter-journey-2`, the wrapper exited 6: the
  preflight failed because the dev server answered 500 without `PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Run 3 exported the
  local stack's URL and keys from `supabase status`.

**For resuming step 5:**

- **The failed hosted seed was one transaction, so it rolled back.** The load project should hold only what
  `ensure-project` wrote. This was not read back, because no hosted call was allowed. Step 5 is idempotent:
  ensure-project, then the seed, which upserts by external id.
- **HEAD's tree is no longer 206-full's.** `packages/dev-seed` and one docs page changed. The frontend does not
  depend on `@openvaa/dev-seed`, but the Docker build context copies `packages/`, so a deploy of the new HEAD differs
  from `d8666e2dd` outside the served application. The "Deploy commit check" above no longer holds verbatim. The
  orchestrator decides whether to deploy HEAD or `d8666e2dd`. The seed runs from the working tree either way.
- **The margin is estimated, not measured on staging.** A 1,000-row call takes about 0.15 s locally on import and
  about 0.2 s on delete. Staging is only known to be at least 5.3 times slower. If a call still times out, its error
  names the call: lower `BULK_CALL_MAX_ROWS` and run the same command again.
- **Step 5 takes minutes, not seconds, on staging.** `importAnswers` still makes two sequential requests per candidate,
  10,000 round trips over the internet, each its own small statement. This is slow but not a timeout risk.

## Operator decisions added

- **207-09-A:** a step-2 configuration value the API does not give is recorded as `unknown source=api-unset` instead of
  stopping the unattended run.
- **207-09-B:** step 7 records `BOUND=unnamed` instead of stopping. The bound is named afterwards with
  `--from 11 --bound NAME`.
- **207-09-C:** the database connection and the smoke contestant are derived when the secrets file lacks them, with a
  `select 1` before any write.
- **207-09-D:** the approval wait is bounded at 3600 s from the run's start.

## Pending

- **Task 2:** the unattended sitting. The orchestrator runs the command in the guide's "Unattended run" section and
  approves the `staging` gate when `AWAITING_STAGING_APPROVAL` appears. The C.16–C.19 rows need a human with a screen
  reader. They are walked separately and added as `ROW C.1x=` lines, or recorded as `not walked: environment`.
- **Task 3:** `evidence/207-09-session-1.md`, REQUIREMENTS statuses, the image-caching todo, VALIDATION rows and the
  LOAD-06 route.

## Self-Check: PASSED

- `evidence/207-session-1.sh`, `evidence/207-session-1-selftest.sh` and `evidence/207-session-1-guide.md` are present.
- Commit `9347ecd3c` is an ancestor of HEAD.
- The self-test exits 0 with `ALL 25 SCENARIOS PASSED (208 checks)`.
- `bash -n` is clean on both scripts. shellcheck is not installed on this machine.
