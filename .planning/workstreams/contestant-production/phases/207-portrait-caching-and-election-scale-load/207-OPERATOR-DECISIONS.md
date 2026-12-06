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
