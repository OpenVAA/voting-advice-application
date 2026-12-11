# Phase 210 operator decisions (deferred)

Choices made on the operator's behalf where the operator's judgement may differ. The operator was away overnight on
2026-12-08 and asked for planning to run without them. Each entry below is the conservative, reversible option, taken
from the recommendation of `210-RESEARCH.md` § Open Questions; none blocks a later plan. Executors append their own
entries here in the same form (`210-NN-A`, `210-NN-B`, …) and mention each in their report.

## 210-Q1: the maintenance page stays the existing setting, and its closed-project limit is documented

- **Decided:** D-92 stands. `access.underMaintenance` is the maintenance page; no new mechanism is built. The runbook
  states the limit the research found: an anonymous visitor of a project closed to voters is answered four stored values
  only (`get_public_app_settings`), and `underMaintenance` is not one of them, so the Contestant App's sign-in and
  registration pages do not show the maintenance page while voters are shut out. For an incident during candidate
  registration the runbook pairs the two settings: `contestantEditing=locked` (the database refuses every contestant
  write at once) with `underMaintenance=true` (signed-in candidates and administrators see the page). The rehearsal
  records staging's `open_for_voters`, so the record says which case it exercised.
- **Alternatives:** a fifth public value, `access.underMaintenance`, answered by `get_public_app_settings` (a migration,
  a frontend change and an E2E test in `perm-closed-project`); an edge-level static page (deferred by D-92).
- **Why:** the limit costs nothing during an incident when the lock is paired with the page, and the fix is a schema and
  frontend change that a gap round can make if the operator wants the sign-in pages covered before launch.
- **To reverse:** ask for a gap round (`/gsd-plan-phase 210 --gaps`) naming the fifth public value; the runbook's
  maintenance section then drops the pairing sentence.

## 210-Q2: the todo's check 3 is recorded as superseded, check 2 is shown locally, and staging's Terraform is not changed

- **Decided:** check 3 ("with the frontend variable unset, a bank sign-in ends on the provider's error screen with
  `configuration_error`") cannot be observed any more: with an identity provider configured, the server refuses to start
  without `IDENTITY_CALLBACK_SERVER_SECRET` (`hooks.server.ts` throws on a missing required variable; `requiredEnv.ts`
  lists the secret when a provider is set), and the circuit breaker rolls such a task back (rehearsed on staging
  2026-11-13). It is recorded as superseded by that start-up rule, with the unit test that pins it. Check 2 (the
  function secret unset answers `500 {"result":"configuration"}` and the function's log names the variable) is observed
  once on the local stack's default edge runtime, which carries no provider secret, together with the code facts
  (`serverCredential.test.ts`). Plan 210-04 Task 1 makes both observations.
- **Alternatives:** a Supabase-root apply on staging with `identity_provider = null` and its reversal (it removes all six
  identity-provider secrets, and is a hosted-settings apply and a second apply to put them back); running checks 2 and 3
  on the production project before it serves voters, as the todo allows.
- **Why:** the local observation falsifies the same code path for nothing, and the staging alternative is two
  hosted-settings applies for a behaviour the code and its tests already decide.
- **To reverse:** add a step to `evidence/210-session.sh` that plans and applies `infra/envs/staging/supabase` with
  `identity_provider = null`, makes the POST, and applies the original values back; record it in the session.

## 210-Q3: the shared sign-in budget is checked only for the half 207-09 did not settle

- **Decided:** plan 210-06 Task 1 reads `207-09-session-1.md` before the sitting. A half of the budget check (the email
  sign-in through the frontend server, or the code sign-in through `account-access`) counts as settled by 207-09 only if
  its record shows both a rate-limit refusal on that path and a sign-in from a second client address answered during
  the refusal window. Every half that is not settled is run in the sitting (`--budget email|code|both`), attended.
  Plan 210-06 records the halves chosen and why.
- **Alternatives:** run both halves whatever 207-09 shows; skip the budget check and keep the residual open.
- **Why:** the load run drives sign-ins from one generator address through one server, so it shows a limit but not
  whose address the auth service counts. Reading it first avoids repeating a measurement that already settles a half.
- **To reverse:** pass `--budget both` to the staging-auth part of the sitting.

## 210-Q4: closing the production Contestant App before launch is a runbook step, not a sitting step

- **Decided:** a project bootstrapped by `infra/scripts/bootstrap.sql` has no `access` member in its settings, so it
  serves an open Contestant App (`contestantApp` defaults to `true`, editing to `open`). The runbook's first
  launch-preparation step is `contestantApp=false` with the settings command, kept until launch day, run by the
  operator by hand with the production connection, outside the sitting and when the operator chooses. The sitting's
  production part makes no write of any kind (D-97, D-99): it reads the launch state with the settings command's read
  (step 11) and records it, and its self-test asserts that the part issues no write.
- **Alternatives:** a write step in the sitting's production part, attended and after `y`, if the operator overrules
  D-97's read-only rule for that one key; leave the production project as bootstrapped until launch day.
- **Why:** D-97 keeps the sitting's contact with the production project read-only, and the runbook is where an
  operator's production actions are written down. The launch-state read shows whether the step has been taken.
- **To reverse:** overrule D-97 for this key, and add an attended step after step 11 of `210-session.sh` that runs
  `CONTESTANT_ACCESS_SET=contestantApp=false` through the settings command with a read-back, and its self-test case.

## 210-Q5: `notifications.contestantApp` is not a key of the settings command

- **Decided:** the command's vocabulary is closed to four keys whose values are words or a list of words:
  `contestantApp`, `contestantEditing`, `underMaintenance`, `candidateRegistrationModes`. The optional notification of the
  Contestant App is a localised object, so the runbook names it as optional and set in Supabase Studio's table editor, as
  the publishers' guide already advises.
- **Alternatives:** a fifth key that takes a JSON object and validates it against the stored notification schema.
- **Why:** a free-form JSON value cannot be refused by a closed vocabulary, which is the command's safety property.
- **To reverse:** add the key to `infra/scripts/contestant-access.sql` with a shape check, and a refusal case to
  `infra/scripts/check-contestant-access.sh`.

## 210-Q6: the staging rollback rehearsal goes back to the newest image other than the running one

- **Decided:** the sitting records the running digest `R`, then lists the registry's images newest first and takes the
  newest whose digest differs from `R`, unless `--rollback-to <40-hex tag>` names one. Both tags and digests are recorded;
  the step stops if the two digests are equal or not in digest form.
- **Alternatives:** require the operator to name the tag; take the image pushed immediately before the running one by
  push time only.
- **Why:** staging images are built from source-only commits (the build refuses a tree holding `.planning/`), so "the
  previous good commit" is not a commit of this branch; the registry is the record of what can be deployed.
- **To reverse:** pass `--rollback-to <tag>` at the sitting.

## 210-P1: the capacity figure is filled at the start of the operator-session plan, before the approval

- **Decided:** D-96 forbids asking for the approval while the capacity section holds its marked fill-in, and the
  approval is asked at the end of the operator-session plan (210-06). So 210-06 Task 1 fills the capacity section from
  `207-09-session-1.md` (or from session 2's evidence, when 207-09 recorded `LOAD06_NEEDED=yes` and a session 2 has run)
  as soon as that file exists, before the sitting. The closing plan (210-07) re-reads the 207 evidence and, if a later
  207 session changed the figure after the approval, updates the section and reports that the approved page changed.
- **Alternatives:** ask for the approval in the closing plan, after every page edit (moves the approval out of the
  session the roadmap names for it); hold the whole operator plan until 207 closes.
- **Why:** the operator approves the page with its figure in it, in the same sitting the roadmap schedules, and the
  agent plans can run tonight regardless of 207-09.
- **To reverse:** move the capacity edit and the approval checkpoint into 210-07.

## 210-P2: the sitting script copies 207's helpers rather than sharing them

- **Decided:** `evidence/210-session.sh` copies the helper block of `207-session-1.sh` (secrets-file loading, record,
  gates, reads, the digest plan gate) with a header line naming its origin; its self-test sources the same
  `189.1.2-sitting-selftest-lib.sh`.
- **Alternatives:** factor the helpers into a shared file now.
- **Why:** 207-09 runs `207-session-1.sh` next; changing it under that sitting would change a script whose self-test and
  guide the operator depends on. Factoring can follow once 207 closes.
- **To reverse:** after 207 closes, move the shared helpers into one sourced file and point both scripts at it.

## 210-P3: an unattended sitting never applies Terraform after a failed apply

- **Decided:** the exit trap of `210-session.sh` restores staging on any exit: `underMaintenance=false` when the record
  shows it switched on and not off, and the running digest when the record shows a rollback applied and not restored.
  The digest half runs the same gated restore as the step (a plan with the recorded digest that must show exactly the
  task-definition replacement and the service update). After an apply that failed, or a plan that differs, it applies
  nothing, prints the restore command and records `RESTORE_PENDING=yes` (exit 3), for the operator.
- **Alternatives:** always re-apply the recorded digest in the trap.
- **Why:** the standing arrangement for unattended sittings stops at any mismatch, and a rollback after a failed apply
  goes to the operator first.
- **To reverse:** in the trap, call the restore without its plan gate (not recommended).

## 210-01-A: a settings row the database already refuses blocks every set, the maintenance switch included

- **Decided:** after every write, `infra/scripts/contestant-access.sql` asks the database's own readers whether they
  accept the whole new row (`private.contestant_editing_in` for the key it set, `private.contestant_app_served_entity_types_valid`,
  and no `"invalid"` in `public.get_public_app_settings`). A row that already held a value they refuse before the run,
  for example a stray member under `contestantApp` or a non-boolean `analytics.trackEvents`, therefore makes every set
  exit 3 with nothing written, `underMaintenance=true` during an incident included. The read form shows such a value
  as `source=invalid` (for the four values it prints), and the error message points to it.
- **Alternatives:** validate only the value the run sets, so an unrelated refused value never blocks the switch; or
  repair the row as part of the set.
- **Why:** the command never stores a row the screens or the database would refuse, and a production row is written
  only by `bootstrap.sql` and by this command, both of which store valid values. The runbook's first step on
  production is the read form, which would show the problem before launch day.
- **To reverse:** in the command's readers check, ask `get_public_app_settings` and the served-types reader only when
  the key set is one of theirs (`contestantApp`, `contestantEditing`, `candidateRegistrationModes`), and keep the
  read-back; the check's assertions stay green.

## 210-03-A: closing the Contestant App is documented as not refusing a signed-in candidate's write

- **Decided:** the runbook says what the database does with `access.contestantApp = false`, as read in the schema: it
  honours no entity invitation (`private.invitation_mode_allowed`, `506-invitation-rpcs.sql`) and registers nobody
  through the identity provider (`public.identity_provider_entity_types`), and the app shows the maintenance page. No
  row-level policy reads the switch, so a signed-in candidate's write through the data API is not refused by it. The
  planning research had stated that the database enforces `contestantApp=false` on the next write; the page does not
  repeat that. Its § Closing the Contestant App tells the operator to lock editing first (`contestantEditing=locked`)
  when the answers are final, and its § The settings command states the narrower enforcement.
- **Alternatives:** make every contestant-write policy refuse while the app is closed (a schema change with pgTAP and
  E2E tests, a gap round); leave the page silent on it.
- **Why:** the lock already refuses every contestant write, at once and in the database, so pairing the two costs
  nothing at the close; a schema change is the operator's call.
- **To reverse:** ask for a gap round (`/gsd-plan-phase 210 --gaps`) naming the closed-app write refusal; the page's
  closing section then drops the "lock editing first" sentence.

## 210-04-A: the todo's check 2 rests on its unit test; the local runtime could not show `500 configuration`

- **Decided:** 210-Q2 planned one local observation of check 2 on the local stack's default edge runtime, assumed to
  carry no `IDENTITY_CALLBACK_SERVER_SECRET`. It carries one: a POST with a wrong credential header was answered
  `401 {"result":"refused"}` (`evidence/210-04-local-checks.md`, `CHECK2_STATUS=401`). Where the value comes from was not
  looked for, and no local runtime was restarted without it. Check 2 is recorded as established by
  `serverCredential.test.ts` ("throws ERR_ENV_UNCONFIGURED naming the variable when the secret is unset|empty", green)
  and by `identity-callback/index.ts` step 0 and its catch arm, which answers that code as `configuration` (500).
- **Alternatives:** serve `identity-callback` locally with an environment file that lacks the secret (the E2E wrapper's
  function server is the model) and make the POST there; make check 2 on the production project before it serves voters,
  as the todo allows; the staging alternative of 210-Q2 (two hosted-settings applies).
- **Why:** the shared stack's edge runtime is also the E2E suite's, and swapping its environment is the wrapper's job; the
  code path is decided by the unit test, and a wrong-header refusal on the running function shows the other half of step 0.
- **To reverse:** a gap step that serves the function once without the secret (or the production check before voter
  launch), records `500 configuration` and the log line naming the variable, and adds it to the evidence.

## 210-05-A: the budget verdict also takes the operator's optional auth-log answer as proof the limit was reached

- **Decided:** both sign-in paths answer a refusal for the auth service's rate limit as they answer a wrong password:
  the email form with 400 (`passwordLogin` returns `invalidCredentials` for any sign-in error) and the code sign-in of
  `account-access` with `{"result":"invalid-credentials"}` (`codeSignIn` maps every sign-in error to it). So the first
  client's `BUDGET_<HALF>_FIRST_CLIENT` reads 0 even when the 31 attempts reached the limit, and the plan's rule could
  never give `per-client`. Step 5 therefore asks one optional question after the other-network sign-in: whether
  staging's auth log (Supabase dashboard, Logs, Auth) shows rate-limit refusals in the window
  (`BUDGET_<HALF>_AUTH_LOG_429=yes|no|not-read`). The rule: `shared` when the other network was refused for the rate
  limit; `per-client` when it signed in, the 31 were inside 300 s, and the limit was seen reached (a rate-limited
  answer to the first client, or the auth log's yes); otherwise `inconclusive`. Skipping the question leaves the plan's
  rule as it was.
- **Alternatives:** an automated read of the auth log through the Management API's analytics endpoint (its SQL schema
  for auth logs is not confirmed here); a CloudWatch read of the frontend's `Contestant sign-in failed:` lines for the
  email half (needs an AWS session in the staging-auth part); leave the rule as planned and accept that it cannot give
  `per-client`.
- **Why:** the question is attended, optional and a read; it costs the operator one dashboard look and makes the
  `per-client` verdict reachable. A `shared` verdict never depends on it.
- **To reverse:** answer `skip` at the sitting, or remove the question from `budget_half` in `evidence/210-session.sh`
  and the auth-log arm of its rule, with the self-test case `case_staging_auth_per_client_by_the_auth_log`.

## 210-05-B: the production part takes only a publishable key, and the email half needs the smoke contestant's address

- **Decided:** step 6 stops (`publishable-key-not-publishable`) unless `SUPABASE_PUBLISHABLE_KEY` begins
  `sb_publishable_`; a legacy anon JWT, which the probe itself would accept, is refused too. The email half of step 5
  posts for `SMOKE_CONTESTANT_EMAIL` from the shell and records `BUDGET_EMAIL=not-run
  reason=no-smoke-contestant-email` without it, as the code half does without its file.
- **Alternatives:** accept any key the probe accepts; take the address as a flag.
- **Why:** the deployment moved to publishable and secret keys (phase 189.1.2), so a key of another form in the
  operator's shell is more likely the wrong value than the right one, and a stop costs one export. An address on the
  command line would reach the shell history and the process list.
- **To reverse:** widen the `case` on `SUPABASE_PUBLISHABLE_KEY` in `production_safety` to the forms the probe accepts.

## 210-07-A: three prose statements of the approved runbook are corrected from the sitting's evidence, no command or `**When:**` line changed

- **Decided:** the sitting contradicted three statements of the approved page, none of them a command, a fenced block
  or a `**When:**` line, so plan 210-07 corrected them in place beside the dated observations (the fenced-block and
  `**When:**` hash of the page is equal at HEAD and at `APPROVAL_HEAD` `4c6ec4f64`):
  1. § Checks made off production said staging's bank sign-in uses the provider's test environment with a test
     identity; the sitting signed in with the operator's real bank identity (`CHECK4_BANK_SIGN_IN=completed`). The
     bullet now says a bank sign-in reaches the Contestant App on staging, and its dated sentence says real identities
     are accepted there.
  2. The same section said check 2 of the pre-launch todo was observed on the local stack (`500 configuration`); plan
     210-04 recorded `CHECK2_STATUS=401` (the local runtime carries the secret) and decision 210-04-A. The bullet now
     says the unit test pins the behaviour and that the local stack showed a `401 refused` on 2026-12-08.
  3. § Checks on the production project, check 1, expected every probe check to pass; `rows.read-whole` cannot pass
     while the project is closed to voters or holds 1000 or fewer nominations (`infra/scripts/probe/checks.mjs`). A
     paragraph after its Expected line says so and that the check is run again once the project opens. The Expected
     line itself is unchanged.
  The page also gains a sentence after the production checks on how a session-pooler session is made read-only
  (`set default_transaction_read_only = on`, since the pooler drops `PGOPTIONS`), from `849cf22e7`.
- **Alternatives:** leave the approved prose as it was and route each correction to a gap round with a new approval.
- **Why:** each was a false statement of fact on the page the operator will follow, and none changes what the
  operator runs or when; the approval covers the procedure, which is unchanged.
- **To reverse:** revert the three bullets to their text at `4c6ec4f64` (the dated observation sentences can stay),
  or show the corrected page to the operator for a renewed approval.

## 210-07-B: OPS-04 stays Pending until the rehearsal's client error is counted in PostHog; the pre-launch todo stays pending

- **Decided:** success criterion 2 asks for the rehearsal's client error in the hosted log and, where staging forwards
  analytics to PostHog (it does), as an `$exception` event there. The sitting read CloudWatch (`CW_CLIENT_ERRORS=1`)
  but not PostHog (`PH_EXCEPTION_EVENTS=not-read reason=no-key`). SC1, SC3 and SC4 hold. OPS-04's traceability row
  therefore reads Pending with a note naming that one item, and the item stays unticked. The pre-launch todo
  `2026-11-20-189-pre-launch-auth-checks-on-the-production-project.md` stays pending as well: checks 1 to 4 have
  dated results, but neither half of the sign-in budget was run (no `SMOKE_CONTESTANT_EMAIL`, no codes file), so the
  authentication page records the budget as unmeasured and to be treated as shared, not as per-client or shared.
- **Alternatives:** mark OPS-04 Complete by the plan's own rule (the rehearsal's lines exist); waive the PostHog half
  of SC2 as the operator's ruling; close the todo with the budget recorded as not run.
- **Why:** a requirement marked Complete with half of a criterion unread is the failure T-210-24 guards against, and
  a budget not run is not a dated result. Both are reversed by one read each.
- **To reverse:** read the count (todo `2026-12-11-210-staging-posthog-exception-count-not-read.md`) and set OPS-04
  Complete, or rule the PostHog half waived; run the budget halves (`210-session.sh --part staging-auth --from 5
  --budget both`) and close the pre-launch todo with the verdict.
- **Reversed in part (2026-12-11, plan 210-10):** the PostHog half was read, `PH_EXCEPTION_EVENTS=1`
  (`evidence/210-09-posthog-read.md`), and the operator re-approved the corrected runbook (`REAPPROVAL=approved`,
  `evidence/210-10-reapproval.md`), so OPS-04 is ticked and its row reads Complete. The pre-launch todo half stands:
  the budget halves were not run and that todo stays pending.

## 210-07-C: the confirm-page race is fixed in the test fixture; the product's pre-hydration press is a todo

- **Decided:** `invitation-landing.spec.ts:104` failed in two of the three full runs that reached it (`210-full-2`,
  `210-full-4`), both under a host load average above 20. The trace of `210-full-4` shows Continue pressed before
  the confirm page had hydrated: the form posted natively (`POST /auth/confirm` 303, `GET /contestant` 303), the
  next hop `GET /admin/contestants` was cancelled, and the browser was left on `/auth/confirm` with the link spent.
  Diagnosis from that trace alone, not reproduced in isolation. The fixture's `pressContinue` now waits for the
  page's hydration (the post-navigation focus reset) before it presses, as `helpers/navigation.ts` prescribes for a
  press that must be the application's own (`c9e7db150`). The product side, a person who presses before the page
  has hydrated, is recorded as todo `2026-12-11-210-confirm-page-press-before-hydration.md`, not changed.
- **Alternatives:** change the confirm page (disable Continue until it has hydrated, which takes the form's no-script
  path away, or make the action's landing survive the router's start); keep re-running until the test passes.
- **Why:** an auth page's behaviour is not this plan's to change in the phase's last plan, and re-running a red test
  until it passes is what the E2E rule forbids. The fixture change is two lines and is reversed by one revert.
- **To reverse:** revert `c9e7db150`; or settle the product question in the todo and drop the fixture's wait if the
  page itself is made safe to press early.
