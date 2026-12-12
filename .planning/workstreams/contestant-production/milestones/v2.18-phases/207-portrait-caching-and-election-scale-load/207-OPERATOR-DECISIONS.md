# Phase 207 operator decisions (deferred)

Choices an executor made on its own where the operator's judgement may differ. Each is the conservative, reversible
option; none blocks a later plan.

## 207-07-A: the candidate run aborts on page and save errors only, not on refused sign-ins

- **Decided:** `candidate-journey.js` aborts the run when page or save errors stay above 5 % for a minute
  (`http_req_failed{kind:page}` / `{kind:save}`, `abortOnFail`, one-minute delay). A refused sign-in (400 from the form
  action) fails its step (`signin_success`, `http_req_failed{step:<i>}`) but does not abort the run.
- **Alternatives:** abort on the run's overall error rate, as the voter check does (a sign-in throttle at step 2 would
  then end the run before steps 3 to 5); or no abort at all.
- **Why:** the plan wants the higher steps to measure the throttle while the first step measures signed-in latencies
  (review warning 9). Aborting on sign-in refusals would end every staging run at the first throttled step. The page
  and save abort still stops a run that is breaking the stack itself.
- **To reverse:** in `infra/scripts/load-check/candidate-journey.js`, replace the two `http_req_failed{kind:…}` abort
  thresholds with one on `http_req_failed`.

## 207-07-B: the steps of a candidate run overlap by the length of a session

- **Decided:** each step starts when the one before it ends, as in the voter check. A session lasts minutes (about
  5 1/2 at the defaults: 20 moves 15 s apart), so the sessions a step started run on into the next step, under their own
  step's tag (`gracefulStop` is twice the session estimate). A step's figures are those of the sessions it started,
  measured while the next step's sessions are also arriving.
- **Alternatives:** a pause of one session length between steps (each step measured alone, the run about 25 minutes
  longer at five steps); or tagging requests by the minute they were sent rather than by the session's step.
- **Why:** it keeps the voter check's step model and run length, and errs toward the conservative side: a step is
  judged under at least its own load. It is documented in the README and the script header.
- **To reverse:** in `candidate-journey.js`, set each scenario's `startTime` to `index * (STEP_SECONDS + SESSION_SECONDS)`.

## 207-07-C: one account per session, and the wrapper refuses a short accounts file

- **Decided:** sessions take accounts in the order they start, a distinct one each (steps offset by the sessions the
  earlier steps start); the wrapper refuses an accounts file with fewer accounts than `sum(ceil(rate × minutes) + 1)`.
  At the staging defaults that is 830 of the 5,000 accounts.
- **Alternatives:** reuse accounts round-robin (two live sessions on one entity would refuse each other's saves as
  `changed`, which the run counts as a failure).
- **Why:** a correct run must have no OV007; reuse would make the save figure measure contention between synthetic
  sessions, which a launch day does not have.
- **To reverse:** remove the count check from `ACCOUNTS_CHECK_JS` in `candidate-load-check.sh`; the script already
  wraps the index modulo the file's length.

## 207-08-A: the session-1 override also sets the analytics provider to `log`

- **Decided:** step 6 of `evidence/207-session-1.sh` plans `environment_overrides={PUBLIC_PROJECT_ID="<load>",ANALYTICS_PROVIDER="log"}`,
  and step 8's plain apply puts both back.
- **Alternatives:** override `PUBLIC_PROJECT_ID` alone (the candidate session posts no relay event, so the provider
  does not change the figure).
- **Why:** the load-check README states the provider is `log` for a staging run, and the voter pageviews of the
  synthetic sessions' server renders then never reach PostHog. It costs nothing more: the task definition is replaced
  either way, and the step-6 gate is the same two changes.
- **To reverse:** delete `,ANALYTICS_PROVIDER=\"log\"` from the step-6 plan line of the script.

## 207-08-B: the synthetic accounts' password is kept in a mode-600 file of the session directory

- **Decided:** step 5 writes `openssl rand -base64 24` to `<record>.d/password` (mode 600, directory mode 700, outside
  the repository), so that `--from 7` after a stop can still sign the accounts in; step 9 removes the directory and
  records `SESSION_DIR_REMOVED=yes`. The password is never printed, recorded or put on a command line.
- **Alternatives:** keep it in the script's environment only (a stop after step 5 then leaves 5,000 accounts nobody
  can sign in as, and the run restarts from step 5 after a teardown).
- **Why:** the accounts are synthetic, staging-only and deleted at step 9; a resumable sitting is the safer sitting.
- **To reverse:** generate the password in step 5 into the environment only and drop the file read in step 7.

## 207-08-C: step 0 refuses a deploy commit other than the checked-out HEAD, and step 1 never force-pushes

- **Decided:** `--deploy-commit` must equal `git rev-parse HEAD` of the clone the script runs from
  (`GATE_FAIL step=0 reason=deploy-commit-not-head`), and step 1 pushes `<sha>:refs/heads/deploy/staging` without
  `--force`; a refused push stops at step 1.
- **Alternatives:** deploy any commit named; force-push when `deploy/staging` has diverged.
- **Why:** the operator must deploy the tree that went green in `evidence/207-08-full-run.md`; a diverged
  `deploy/staging` is something to look at, not to overwrite.
- **To reverse:** drop the HEAD comparison in step 0, or push with `--force-with-lease` in step 1.

## 207-08-D: the render-header passes of step 3 are recorded, not gated

- **Decided:** step 3 records `RENDER_STATUS`, `CDN_STATUS_P1/P2` and every per-URL line and goes on whatever they
  show; only the probe's upload and its removal are gates.
- **Alternatives:** stop the session when a render URL does not answer 200.
- **Why:** PERF-04's verdict is read from the record afterwards; stopping before the load would cost the sitting for a
  measurement that is already recorded.
- **To reverse:** add `[ "$(recall RENDER_STATUS)" = "200:<n>" ] || gate 3 render-not-200` after the passes.

## 207-08-E: the one-account probe is the first account

- **Decided:** step 5 creates account 0 alone (`--count 1 --offset 0`, its own file), then the other
  `--candidates − 1` from `--offset 1`; `ACCOUNTS_CREATED` is their sum, and the load uses the second file (4,999
  accounts at the defaults, against the 830 the steps need).
- **Alternatives:** create the probe and then delete it before the full run.
- **Why:** no extra write or delete, and the teardown's prefix covers both files' accounts.
- **To reverse:** run one `create --count <n>` in step 5.

## 207-09-A: unattended, a step-2 configuration value the API does not give is recorded as unknown

- **Decided:** with `--secrets-file`, `api_or_ask` records `<KEY>=unknown source=api-unset` instead of asking.
  This covers the plan, compute, PostgREST pool and max rows, and the pooler mode, size and client limit. With
  `--first-sign-in` off, `rate_limit_verify` is covered too. A missing `rate_limit_otp` still stops the run as an
  unattended question, because the sign-in budget is computed from it.
- **Alternatives:** stop at step 2 on any such value (`reason=unattended-question`). That is the orchestrator's
  general rule for questions.
- **Why:** step 2 runs after the deploy, and the D-85 configuration block is a record, not a gate. The Management API
  returns `db_pool: null` when the default applies. A stop there would end every unattended sitting after its deploy,
  for a value Task 3 can report as unknown.
- **To reverse:** in `evidence/207-session-1.sh`, delete the `elif [ "$UNATTENDED" = yes ]` branch of `api_or_ask` and
  the unattended `rate_limit_verify` branch.

## 207-09-B: unattended, step 7 records BOUND=unnamed and the bound is named afterwards

- **Decided:** with `--secrets-file`, step 7 records `BOUND=unnamed` and `bound_unattended=deferred` instead of asking.
  Steps 8 and 9 then restore staging and tear down at once. When the peak was not met, step 11 routes
  `LOAD06_ROUTE=name-the-bound-then-rerun-from-11-with-bound`. The new flag `--bound NAME`, accepted only with
  `--from 11`, records the name (`bound_source=flag`) and recomputes the route.
- **Alternatives:** stop at step 7. The override and the 5,000 accounts would then stay on staging until someone
  resumed with `--from 8`. Step 11 would also print `BOUND=none` for a bound nobody named.
- **Why:** the bound is a judgement over the per-step lines, which are all in the record. Stopping would keep staging
  on the load project for no gain.
- **To reverse:** replace the unattended branch at the end of `step7` with `ask "BOUND:"`. Unattended, that stops with
  `unattended-question`.

## 207-09-C: unattended, the database connection and the smoke contestant are derived

- **Decided:** when the secrets file lacks them, the script derives the following:
  - `PGPASSWORD` from `SUPABASE_DB_PASSWORD`;
  - `PGHOST` from the Management API's pooler config (`database_type` `PRIMARY`, `db_host`, which must have the shape
    `*.pooler.supabase.com`);
  - `PGUSER=postgres.<ref>`, `PGPORT=5432` and `PGDATABASE=postgres`;
  - `PGSSLMODE=verify-full` against `infra/certs/supabase-root-2021-ca.crt`;
  - the smoke contestant from the keychain item `openvaa-staging-smoke-contestant`, waiting at most 30 s.

  Step 0 then makes one `select 1` before any write.
- **Alternatives:** require every `PG*` and `SMOKE_CONTESTANT_*` name in the file itself.
- **Why:** the standing secrets file holds the Supabase keys and `SUPABASE_DB_PASSWORD`, not libpq variables. The
  derivation is the one 190.1.1-16's sitting used, and it was measured as working from a workstation (the direct host
  resolves to IPv6 only). A missing name still stops the run before step 0, named, and `--secrets-check` shows which
  names were derived.
- **To reverse:** delete `derive_secrets`'s pooler and keychain blocks. The missing names are then reported, and the
  operator adds them to the file.

## 207-09-D: the unattended approval wait is bounded at 3600 s from the run's start

- **Decided:** `--approval-timeout` (default 3600 s) bounds the whole wait, including the build before the `staging`
  job asks. The script polls `pending_deployments` every 15 s and prints the `AWAITING_STAGING_APPROVAL` line once.
- **Alternatives:** a separate bound for the build and for the approval; or no bound, as in the attended
  `gh run watch`.
- **Why:** one bound is simple, and an hour covers the 15-20 minutes step 1 takes with room to spare. A run that
  completes before it reaches the environment goes on to `gh run watch`, whose exit status decides.
- **To reverse:** pass `--approval-timeout <seconds>`, or change `APPROVAL_TIMEOUT` in the script.

## 207-10-A: staging's token limit is 600 requests per 5 minutes

- **Decided:** the staging Supabase root sets `auth_rate_limits = { rate_limit_token_refresh = 600 }` in its tracked
  `infra/envs/staging/supabase/terraform.tfvars`, 120 a minute with the source's fixed burst of 30. Session 2 applies
  it through Terraform.
- **Alternatives:** 250, the bare sign-in peak (50 a minute) with no room for refreshes; 450; 750.
- **Why:** the formula in `evidence/207-10-auth-key.md`: 5 × (50 × 2 + 17) = 585 per 5 minutes, rounded up. It counts
  the D-83 peak of 50 sign-ins a minute, a refresh after each first sign-in that claims an invitation, and the hourly
  refreshes of the first hour's 1,000 sessions, all from the frontend task's address. The load test's top step (75 a
  minute, one grant each) stays under it. A higher value widens password guessing per site for no measured need.
- **To reverse:** change or remove the `auth_rate_limits` line in the staging tfvars, then plan, apply and read back the
  Supabase root. Removing it restores the module's 150.

## 207-10-B: the module's default token limit stays 150; only the staging root overrides it

- **Decided:** `infra/modules/supabase/variables.tf` keeps `rate_limit_token_refresh = optional(number, 150)`. The
  override lives in the staging root alone.
- **Alternatives:** raise the module default, so every deployment gets the higher limit.
- **Why:** the module's defaults are the platform's own values and those of the docs table, which
  `infra/scripts/hosted-settings-reference.test.ts` compares. A deployment sizes the limit from its own peak, as the
  hosted-settings docs will describe (plan 207-14).
- **To reverse:** change the default in `variables.tf` and the docs table's row together, and drop the staging
  override if it equals the new default.

## 207-10-C: `rate_limit_verify` is not raised in this round

- **Decided:** the staging root leaves `rate_limit_verify` at its default of 30 per 5 minutes.
- **Alternatives:** raise it beside the token limit, for example to the same 600.
- **Why:** session 2 measures the password path only, with `--first-sign-in` off, so no verify request is part of the
  run. A higher verify limit widens the guessing room of six-digit codes. The bank sign-in and the mailed links spend it
  from the frontend's address, about 6 a minute after a burst of 30; plan 207-14 routes that residual to phase 210's
  pre-launch todo with the figures.
- **To reverse:** add `rate_limit_verify = <value>` to the staging root's `auth_rate_limits`, then plan, apply and read
  back.

## 207-11-A: session 2 passes `--skip-steps 3,4,10`

- **Decided:** session 2 runs `evidence/207-session-1.sh` with `--skip-steps 3,4,10`. Steps 3 and 4 (PERF-04, already
  Complete) and step 10 (Phase 202's served column walk, recorded in session 1) are not repeated. Each skipped step
  records `step<N>_skipped=yes reason=flag`. The load test of step 7 is the same command as in session 1 (D-88).
- **Alternatives:** run every step again; skip only step 10.
- **Why:** fewer hosted writes (step 3's probe upload, step 10's temporary election and locale switches) and a shorter
  sitting, with nothing LOAD-06 needs. No later step reads a value those three steps record (step 4 reads only
  `SERVED_BUILD`, which step 1 records).
- **To reverse:** drop `--skip-steps 3,4,10` from the session-2 command; the flag admits only 3, 4 and 10.

## 207-11-B: the sitting script builds the deploy snapshot

- **Decided:** step 1 of `evidence/207-session-1.sh` builds the deploy snapshot itself: the deploy commit's tree
  without `.planning/`, written from a temporary index (`GIT_INDEX_FILE` in the sitting's scratch directory, never the
  real index), committed on the fetched `deploy/staging` tip and pushed without force. It checks the snapshot equals the
  deploy commit outside `.planning/` and holds nothing under it, and gates the served build on the snapshot. A tip that
  already holds the tree is reused with no push.
- **Alternatives:** the orchestrator builds the snapshot by hand before the sitting, as in session 1 (`a04debaf8`).
- **Why:** one script, with no hand step between its gates (the standing rule for operator sittings). The checks the
  orchestrator made by hand in session 1 are now gates.
- **To reverse:** build the snapshot by hand and pass it as the deploy commit with `--from 1`, as session 1 did. Its tree
  holds no `.planning/`, so step 1 reuses it when it is already the tip and otherwise commits the same tree on the tip.

## 207-12-A: two leftovers outside `apps/docs` count as residue for the phase-end gates

- **Decided:** `lint:check` and `format:check` were red on this workstation only from leftovers no commit holds, and
  both were recorded as `GATE_RED_FROM_RESIDUE`, not fixed: the gitignored `tests/node_modules/` (`@types/node`
  20.14.15 of 2024-11-02, shadowing the workspace's 24.19.2 for files under `tests/`: the 11 `typecheck:tests` errors
  207-09 also met) and the untracked root `frontend/` (an older repo layout; 1639 `prettier` warnings under its
  `.svelte-kit/`). With each set aside, the gate's chain was green; `tests/node_modules/` was moved aside only for the
  check and put back, and nothing was deleted. The plan names only the `apps/docs` files as residue.
- **Alternatives:** delete both directories and re-run the gates; treat the reds as gate failures and stop the plan.
- **Why:** neither is in any commit, a clean checkout (CI, and plan 207-13's run) has neither, and deleting files on
  the operator's workstation that no plan made is not reversible from the repository.
- **To reverse:** delete `tests/node_modules/` and the root `frontend/` (and `docs/.svelte-kit/`) on the workstation;
  `yarn lint:check` and `prettier --check .` then run green as they are, without the set-aside.

## 207-12-B: the full run gets the `.env.example` environment without a root `.env`

- **Decided:** this checkout has no root `.env`. The full run was given the environment the documented setup has (a
  `.env` copied from `.env.example` with the local stack's two keys): a runner in the session scratchpad put the
  assignments of `.env.example` into the wrapper's environment and the two keys from `supabase status -o env`,
  printing no value. No `.env` was written. The first attempt without it ran no spec (wrapper exit 4); the second,
  with only the URL and the keys, failed `voter-pageview-only` for lack of `ANALYTICS_PROVIDER=log`.
- **Alternatives:** write a root `.env` from `.env.example` and the local keys (what the cloud setup script does).
- **Why:** a `.env` is the operator's file and holds keys; the environment does the same for one run and leaves nothing
  behind.
- **To reverse:** create the root `.env` (`cp .env.example .env` and fill `PUBLIC_SUPABASE_PUBLISHABLE_KEY` and
  `SUPABASE_SECRET_KEY` from `yarn db:status`); later runs then need no runner.

## 207-13-A: the generated Supabase types are regenerated on a freshly reset database, without the pgTAP helpers

- **Decided:** `packages/supabase-types/src/database.ts` was regenerated with `yarn db:types` right after
  `yarn db:reset` (migrations and `seed.sql`, nothing of the pgTAP suite), which is how CI's `supabase-types-drift`
  job generates it (`supabase start`, then `yarn db:types`). That removed the 15 test-only functions
  (`00-helpers.test.sql` and the `invitation-link-witness.psql` fixture) that `937809f27` had brought in and that
  reddened the job in run 48402901655 (fix `0886c8984`). This contradicts this phase's `EXECUTOR-BRIEF.md` rule
  "When you regenerate types, do it after the suite has installed the pgTAP helpers": that rule, followed, produces
  the file the job rejects. Later plans regenerate types on a reset database, before pgTAP; the brief itself was not
  edited.
- **Alternatives:** (a) keep the helpers in the committed types and make the CI job install the pgTAP helpers before
  generating; (b) generate the types from a dedicated schema dump that excludes test objects by name.
- **Why:** the job is the repository's stated contract for the file, the helpers are not part of any migration or of
  a deployed database, and no TypeScript caller reads their declarations (their callers use untyped clients). (a)
  would publish test-only RPCs as if they were the API and change CI; (b) is new machinery. The chosen fix touches one
  generated file and is undone by one revert.
- **To reverse:** `git revert 0886c8984`, then change `main.yaml`'s `supabase-types-drift` job to run the pgTAP setup
  (`supabase test db`, or `psql` of `00-helpers.test.sql` and the fixture) before `yarn db:types`, so that the job
  generates what the brief's rule generates.

## 207-15-A: the code review and the verification are closed by option A

- **Decided (operator, 2026-12-10):** gap plan 207-15 fixes WR-01 (load-accounts teardown and verify-clean scoped to
  `<prefix>NNNN@<domain>`, the domain required), WR-03 (the shape's measuring script moved to
  `infra/scripts/load-check/`), WR-04 (decision ids out of the dev-seed teardown comments), WR-05 (no fallback saver
  in the autosave; a missing target fails explicitly) and WR-06 (the candidate harness counts silent session ends as
  `journey_failed`). WR-02 is documented on the hosted-settings page and its decision (a shorter lifetime for originals
  or invalidation on delete) routed to phase 210 by a pending todo. The info items IN-01 to IN-10 are not taken in
  phase 207. The verifier's human items are routed to phase 210: C.16 to C.19 and C.20 by their existing pending todos,
  the five D-85 Supabase values by a new one. k6 is not re-run on staging: LOAD-06's measured result stands, and session
  2's figures predate the stricter accounting of WR-06.
- **Alternatives:** (B) fix every warning and the info items; (C) defer all findings to phase 210.
- **Why:** the warnings that can delete real accounts, write to the wrong entity or overstate a figure are fixed where
  they are; the CDN lifetime is a launch-configuration choice phase 210 owns.
- **To reverse:** revert the 207-15 commits; reopen the dispositions in `207-REVIEW-DISPOSITION.md`.
