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
