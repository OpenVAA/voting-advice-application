---
phase: 207-portrait-caching-and-election-scale-load
plan: 09
subsystem: operator-session
tags: [staging, load-test, perf-04, load-05, load-06, unattended-sitting]
status: complete
requires: ["207-08"]
provides:
  - "Task 1: the operator's session-1 choices, fixed as the script's flags"
  - "evidence/207-session-1.sh --secrets-file unattended mode, with its self-test and guide section"
  - "Session 1 on staging (2026-12-09): PERF-04 and LOAD-05 shown, LOAD-06 not met at bound auth"
  - "evidence/207-09-session-1.md, the requirement statuses, the LOAD-06 gap route"
affects: ["/gsd-plan-phase 207 --gaps (LOAD-06, session 2)", "210-06 (capacity figure from 207's evidence)"]
key-files:
  created:
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-09-session-1.md
    - packages/dev-seed/src/bulkCalls.ts
    - .planning/todos/pending/2026-12-09-a11y-08-c16-identity-provider-panel-at-phone-width-not-walked-on-staging.md
    - .planning/todos/pending/2026-12-09-a11y-08-c17-ci2-three-classes-not-walked-on-staging.md
    - .planning/todos/pending/2026-12-09-a11y-08-c18-ci1-five-variants-not-walked-on-staging.md
    - .planning/todos/pending/2026-12-09-a11y-08-c19-ci1-use-a-different-address-mis-press-not-walked-on-staging.md
    - .planning/todos/pending/2026-12-09-c20-served-column-walk-name-fallback-unshown-and-sv-served-once.md
  modified:
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-session-1.sh
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-session-1-selftest.sh
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-session-1-guide.md
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-OPERATOR-DECISIONS.md
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-VALIDATION.md
    - .planning/workstreams/contestant-production/REQUIREMENTS.md
    - packages/dev-seed/src/writer.ts
    - packages/dev-seed/src/supabaseAdminClient.ts
    - packages/dev-seed/src/cli/teardown.ts
    - infra/scripts/load-check/candidate-journey.js
    - .planning/todos/completed/2026-11-19-check-whether-candidate-and-party-images-can-be-cached-or-served-via-a-cdn.md (moved from pending)
decisions:
  - "Session 1 takes the override path at the D-83 peak, password sign-in only (operator, Task 1)"
  - "Claude runs the sitting unattended from the secrets file and also approves the staging deploy gate (operator)"
  - "LOAD-06 bound named auth: Supabase Auth's per-address budget of the one frontend task; the binding key is inferred as rate_limit_token_refresh (150 per 5 min), not rate_limit_otp (UNCONFIRMED)"
  - "PERF-04 and LOAD-05 Complete; LOAD-06 Pending, routed to /gsd-plan-phase 207 --gaps and session 2"
  - "Rows C.16-C.19 not walked (environment, operator 2026-12-09): one pending A11Y-08 todo per row"
metrics:
  started: 2026-12-08
  completed: 2026-12-09T08:45Z
  sitting: 2026-12-09T06:08:26Z..08:24:03Z
actuals:
  tokens: 33000
  tasks: 3
  commits: 33
  commits_207_09: 9
plan_head_before: 990f5f4eeb58484de877d5822cf7d54be51cb0ab
plan_head_after: b679206420620c1b71c69e7955a13655ba3898a8
---

# Phase 207 Plan 09: Operator session 1 Summary

**Session 1 on staging (2026-12-09) showed the following.**

- **Portraits (PERF-04).** They are served as 3 KB renditions, `HIT:50` from the CDN on the second pass, and new
  uploads carry `max-age=31536000, immutable`. A voter journey received 1.8 MB, against 188-18's 30.3 MB.
- **Candidate load (LOAD-05).** On the staging copy, sign-in, profile save and answer save held at 25 sessions a minute
  with the D-85 configuration recorded.
- **The peak (LOAD-06).** At 50 a minute, sign-ins were refused at Supabase Auth's per-address budget of the one
  frontend task. LOAD-06 routes to the gap round.

**Status: complete.** All three tasks are done. The sitting ran unattended (steps 0–11, with resumes) and left staging
restored and torn down. The evidence is `evidence/207-09-session-1.md`.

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

**What was deployed.** The sitting ran at HEAD `1ab5cfb27`. Step 1 could not push it, so the deployed commit is the
snapshot `a04debaf8` (deviation 3 below): `1ab5cfb27`'s tree without `.planning/`. This executor checked both of these:

- `git diff 1ab5cfb27 a04debaf8 -- . ':!.planning'` is empty.
- `git diff d8666e2dd 1ab5cfb27 -- apps/frontend packages` is empty.

So the served application is the tree that went green in `206-full`. Outside `.planning/`, only docs, `infra/scripts`,
`scripts/tests` and `.prettierignore` changed. The dev-seed fix (`31c97cfd9`) was committed after the deploy and ran
from the workstation only.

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
  *Resolved at the sitting:* the deploy (step 1) had already run, at `a04debaf8`. The fixed seed ran from the
  workstation at `--from 5` against that served build (`SEED_EXIT=0`, `ACCOUNTS_CREATED=5000`).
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

## Task 2: the sitting (2026-12-09)

The orchestrator ran `evidence/207-session-1.sh` unattended from the standing secrets file, with
`AWS_PROFILE=openvaa-admin`:

```
--copy override --candidates 5000 --first-hour-share 0.20 --peak-factor 3 --deploy-commit 1ab5cfb27…
```

The sitting ran from 06:08:26Z to 08:24:03Z. It stopped six times, and each stop was resumed with `--from <step>` after
a fix (deviations 2–8 below). It ended with `SESSION_COMPLETE=yes`. The record is outside the repository, and a grep
found no secret in it. Only its `key=value` lines entered the evidence. The first attempt's record holds only the
step-0 `GATE_FAIL` for the expired SSO token.

## Task 3: the evidence and the statuses

- **`evidence/207-09-session-1.md`** holds every key line the acceptance criteria name. All clean-up lines are zero or
  `yes`: `LOAD_USERS_LEFT=0`, `LOAD_CANDIDATES_LEFT=0`, `LOAD_PROJECT_LEFT=0`, `ACCOUNTS_BALANCE_OK=yes`,
  `CHECK_SEED_EXIT=0`, `RESTORE_PLAN=No changes`, `SMOKE_EXIT=0`, `PROBE_REMOVED=1`.
- **The secret grep gate on the evidence:**
  - `grep -cE "sb_secret_|sb_publishable_[A-Za-z0-9]{6}|PGPASSWORD=.+"` = 0;
  - a wider grep for JWTs, `sbp_`, `password=` and AWS key ids = 0.
- **REQUIREMENTS:**
  - PERF-04 is Complete: SC2's header and egress lines are present.
  - LOAD-05 is Complete: the run, the configuration and the date are recorded.
  - LOAD-06 stays Pending, with the bound and "session 2 via `/gsd-plan-phase 207 --gaps`".
  - The A11Y-08 traceability note names the C.16–C.19 todos.
- **The image-caching todo** has moved to `.planning/todos/completed/`, with its `resolved:` line and the evidence.
- **VALIDATION:**
  - rows 207-09-01, -02 and -03 are set;
  - the manual-only table has a result column, with PERF-04, LOAD-05 and the 202 walk done and LOAD-06 pending.
- **Todos filed:**
  - one per row C.16–C.19, each naming A11Y-08 and its row: `2026-12-09-a11y-08-c16-…` to `…-c19-…`;
  - one for the column walk's two open points: `2026-12-09-c20-served-column-walk-name-fallback-unshown-and-sv-served-once.md`.

### The figures

- **PERF-04.**
  - Render URLs: `RENDER_STATUS=200:50`, then `CDN_STATUS_P1=MISS:50` and `CDN_STATUS_P2=HIT:50`.
  - New uploads: `CACHE_CONTROL_NEW_UPLOAD=public, max-age=31536000, immutable`.
  - Egress: `bytes_received_per_journey=1816349`, which is 6.0 % of 30,277,970 B. `storage_bytes_per_journey=158900`.
  - Cost, derived from the 190.1.1-14 prices: about 0.005 USD of cached egress per 1,000 journeys, plus about 25 USD a
    month of transformations at 5,000 portraits.
- **LOAD-05.** The figure is 25 sessions a minute (step 3).
  - At that step: sign-in p95 315 ms, save p95 96 ms, page p95 430 ms.
  - Across all steps: `save_changed=0` and `dropped=0`.
  - The task's CPU peaked at 44 % and memory at 20 %, on one task of 512 CPU units and 1,024 MB.
- **Sign-in refusals.**
  - Steps 1–3 (5, 10 and 25 a minute) refused nothing.
  - Step 4 (50 a minute) logged 37 `Contestant sign-in failed: Request rate limit reached`. k6 counted about 102
    refusals of 251 sign-ins.
  - Step 5 (75 a minute) logged 0 such lines, although k6 counted about 242 refusals of 375. All 375 sessions started
    (`dropped=0`), and the run was not aborted: it lasted its full 30 min 20 s.
  - Step 5 signed in 133, fewer than step 4's 149. It began on a budget that step 4 had used up. Both throttled steps
    held near 30 sign-ins a minute.
  - Why the log count undercounts is UNCONFIRMED. The candidates are the `awslogs` non-blocking mode dropping lines,
    or a partial Logs Insights result. k6's figure is the count of record.

### The bound, checked against the code

The orchestrator named the bound `auth` (`--from 11 --bound auth`). The per-caller reasoning holds:

- The password sign-in is the frontend server's form action, through `passwordLoginAction` and `passwordLogin`.
- It calls `locals.supabase.auth.signInWithPassword` on the request's server client (`createSupabaseServerClient`),
  which forwards no client-address header.
- In `@supabase/auth-js` 2.119.2, that call is `POST /auth/v1/token?grant_type=password`.
- The task has `assign_public_ip = true`, and one task ran throughout.

So every candidate's sign-in spent one per-address budget, and the refusal text is Auth's own.

**The budget the script computed is not the one that bound.** `AUTH_BUDGET_PER_MINUTE=6` derives from
`rate_limit_otp=30` per 5 minutes, the research's assumption A1. Steps 2 and 3 signed in 10 and 25 a minute with no
refusal, which contradicts it.

The ceiling of about 30 a minute matches `rate_limit_token_refresh=150` per 5 minutes, the per-address limit of the
`/auth/v1/token` endpoint the password grant uses. That attribution is inferred from the measurement and the endpoint,
and is UNCONFIRMED against the Auth server's source.

## Deviations during the sitting

Each of these was found at the sitting, fixed, and resumed. Commits are this plan's unless marked.

**2. [Rule 3 - Blocking] AWS SSO had expired at the first try.** The first attempt's step 0 stopped with
`GATE_FAIL reason=aws-account-not-staging`. The operator signed in again, and the sitting ran with
`AWS_PROFILE=openvaa-admin` in a new record. Nothing ran before the gate. No commit.

**3. [Rule 3 - Blocking] `deploy/staging` cannot fast-forward to HEAD.** The deployment workstream deploys snapshot
commits, so step 1's push was refused (`DEPLOY_PUSH_EXIT=1`).

- The orchestrator built the snapshot `a04debaf82fad82fc99735f670deaa42061f2dc5`. It holds HEAD's tree without
  `.planning/`; its diff outside `.planning/` against HEAD is empty. Its parent is the `deploy/staging` tip
  `2f43993ef`.
- The orchestrator pushed it through the script with `--from 1`. It approved run `48241575306`'s `staging`
  environment, as the operator had authorised.
- The served application tree equals that of the green `206-full` (`d8666e2dd`); see "What was deployed" above.

No repository commit: the snapshot lives only on `deploy/staging`.

**4. [Rule 1 - Bug] The probe read-back hit the CDN's copy of the deleted object.** On the first attempt at step 3,
`PROBE_READBACK_STATUS=200` led to `GATE_FAIL reason=probe-not-removed`. The origin answered 400 when the cache was
bypassed (`cf-cache-status=BYPASS`), while the plain URL was a CDN `HIT`. The fix sends the read-back with a query the
cache has never seen. Commit `f23a6366c`.

PERF-04 note:

- A deleted immutable object can stay served from the CDN under its old URL. The sitting measured this only seconds
  after the delete. Supabase documents that a delete invalidates the Smart CDN within up to 60 s, and that browser
  caches are not purged.
- The 207 design already guarantees that a replaced portrait gets a new path. `uploadEntityImage` writes
  `<project>/<table>/<id>/<crypto.randomUUID()>.<ext>`, and the dev-seed writer passes `${crypto.randomUUID()}.jpg`.
- So a replacement is never served the old bytes. Only the deleted object lingers, at its own unguessable URL, for
  whoever already holds it.

**5. [Rule 3 - Blocking] The seed's single `bulk_import` hit the hosted 8 s statement timeout.** Step 5 failed twice.
The second attempt recorded `SEED_ERROR=Error: bulkImport failed: canceling statement due to statement timeout`.

- Commit `506bc15e6`: the script records the seed's error line.
- Commits `31c97cfd9` `[package]` and `c3ec90eb3`: dev-seed writes in bounded calls of at most 1,000 rows. See
  "Deviation: dev-seed chunking" above.

The third attempt seeded and created 5,000 accounts.

**6. [Rule 3 - Blocking, operator environment] The x86_64 terraform crashed under Rosetta.** At step 6, the AWS
provider failed (`assertion arm_interval`), so `override_plan_exit=1`. Nothing was applied. The orchestrator used an
arm64 terraform 1.17.2 from the scratchpad, SHA-256 checked against HashiCorp's `SHA256SUMS`, and resumed with
`--from 6`. No commit.

**Operator-environment item:** install a native arm64 terraform on the sitting machine.

**7. [Rule 1 - Bug] k6 was OOMKilled (exit 137): every VU parsed the 5,000-account file.**

- The first try also ran beside three local Supabase stacks. The orchestrator stopped the shared local `openvaa-local`
  stack to free Docker memory, and that stack is still stopped.
- The second try failed the same way.
- The fix makes the accounts and their metadata `SharedArray`s, parsed once. With the same inputs, the old script was
  OOMKilled and the new one used about 535 MiB. The infra suite is green at 966/966. Commit `ef448796e`.

**8. [Unattended mode, by design] The bound was named after the run.** Step 7 recorded `BOUND=unnamed` (207-09-B).
The orchestrator named it `auth` with `--from 11 --bound auth`. Steps 1–3 refused no sign-in, and step 4 logged 37
`Request rate limit reached` refusals. Step 11 then recorded `LOAD06_NEEDED=yes BOUND=auth` and
`LOAD06_ROUTE=gaps-round-and-session-2`. No commit.

**9. [Operator decision] Rows C.16–C.19 were marked not walked.** The operator said "Mark as not walked". The record
has one `ROW C.1x=not walked: environment` line for each row. Each is a pending todo naming A11Y-08 and its row,
committed in `b67920642`.

**E2E for this plan's code commits.** `31c97cfd9` and `c3ec90eb3` (dev-seed) were covered by the targeted green run
`tests/e2e-runs/207-09-devseed-chunks-voter-journey-3`: `voter-journey` 2/2, delta +0 against `206-full`, titles
unchanged.

The other code commits are outside every Playwright project:

- `ef448796e` changes `infra/scripts/load-check/candidate-journey.js`, which no project drives. Its gate is the infra
  suite (966/966).
- `f23a6366c` and `506bc15e6` change the session script under `.planning/`. Its stubbed self-test passes, with
  `ALL 25 SCENARIOS PASSED (208 checks)`, re-run at Task 3.

No E2E project changed. Deltas against the last full run are +0.

## Notes for later plans

- **Gap round (LOAD-06).**
  - Confirm which hosted key governs `/auth/v1/token?grant_type=password` before choosing a value. The measurement
    points to `rate_limit_token_refresh`, not `rate_limit_otp`.
  - Make step 2's `AUTH_BUDGET_PER_MINUTE` come from that key, so that session 2's record states the budget that
    binds.
  - Count refusals from k6 rather than from CloudWatch, or find out why the log count undercounts.
  - Fix the monitor's container match: `generator_k6_cpu_max_pct=0` means no container named k6 was found.
- **210-06.** The capacity figure is 25 candidate sign-ins a minute on one task at the default Auth limits. The voter
  figure is still 188-18's.
- **Operator environment.**
  - Install a native arm64 terraform.
  - The shared local Supabase stack is stopped. Run `yarn db:start` (or `openvaa-stack-up`) before the next local unit
    gate or E2E run.

## Gap statement for the orchestrator (`LOAD06_NEEDED=yes`)

- **Bound:** `auth`. Supabase Auth's per-address budget is spent by the one frontend task: every password sign-in is
  the server's `POST /auth/v1/token?grant_type=password`, from the task's single public address.
- **Measured figure:** 25 candidate sessions a minute (step 3, every threshold met), against D-83's peak of 50 a
  minute. The assumptions are 5,000 candidates, 20 % in the first hour and a peak factor of 3.
  - At 50 a minute: `signin_success=0.5936`, with 37 `Contestant sign-in failed: Request rate limit reached` lines
    logged and about 102 refusals counted by k6.
  - At 75 a minute: `signin_success=0.3547`, with 0 lines logged and about 242 refusals counted by k6.
  - Both throttled steps held near 30 sign-ins a minute.
- **Mitigation candidates.** Each is a hosted Auth limit changed only through Terraform:
  `auth_rate_limits = { … }` in `infra/envs/staging/supabase/terraform.tfvars`, planned and applied by hand and read
  back through `GET /v1/projects/{ref}/config/auth`. Never the dashboard or `supabase config push`.
  - `rate_limit_token_refresh` (now 150 per 5 minutes) is the key the measurement points to. Its 30 a minute is the
    ceiling observed. It needs at least 250 per 5 minutes for the peak, plus the sessions' own refreshes.
  - `rate_limit_otp` and `rate_limit_verify` (now 30 per 5 minutes) are the research's candidates. The run shows that
    `rate_limit_otp=30` did not bind the password sign-in. `rate_limit_verify` matters only for the `--first-sign-in`
    variant.
  - The gap round confirms the key before choosing the value.
- **Session 2** re-runs the same command:
  `207-session-1.sh --copy override --candidates 5000 --first-hour-share 0.20 --peak-factor 3` from a new HEAD, after
  the Terraform change.
- **Route:** `/gsd-plan-phase 207 --gaps`. **The phase must not close with LOAD-06 Pending.**


## Self-Check: PASSED

- **Files.** All of these are present:
  - `evidence/207-09-session-1.md`;
  - the session script, its self-test and its guide;
  - `packages/dev-seed/src/bulkCalls.ts`;
  - the five new pending todos.
- **The image-caching todo** is in `todos/completed/` and no longer in `todos/pending/`.
- **Commits.** `9347ecd3c`, `43545de15`, `f23a6366c`, `506bc15e6`, `31c97cfd9`, `c3ec90eb3`, `a3afeafca`, `ef448796e`
  and `b67920642` are ancestors of HEAD.
- **Counts.** `commits: 33` is measured from the ledger as `990f5f4ee..b67920642`. It includes 24 interleaved Phase
  210 commits. This plan's own commits number 9 before the metadata commit.
- **Plan verify.**
  - `grep -E "LOAD06_NEEDED=(yes|no)"` on the evidence matches `LOAD06_NEEDED=yes BOUND=auth`.
  - Every acceptance key is present in the evidence. The served-path `SERVED_SETTINGS_UNCHANGED` does not apply to the
    override path.
  - The secret grep gate is 0.
- **The session script.** The self-test passes at Task 3 with `ALL 25 SCENARIOS PASSED (208 checks)`, and `bash -n` is
  clean.
