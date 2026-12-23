---
phase: 270-edge-functions-per-project
plan: 04
subsystem: supabase Edge Functions (account-access, _shared)
tags: [edge-functions, multi-tenant, served-project, mail-identity, structured-log, obs]
requires: [270-01, 270-02, 270-03]
provides:
  - functions/_shared/servedProjectEnv.ts — functionMode(), servedProject(projectId, client): the Deno wiring of resolveServedProject over PROJECT_RESOLUTION, PUBLIC_PROJECT_ID, ADMIN_ORIGIN, SITE_URL and public.project_primary_host
  - account-access serves every served project; Contestant App links on the project's origin, Admin App links on the Admin App's
  - account-access sends with the project's settings (sendMail(mail, settings)); one `call` line per served request, one `mail` line per send; every line of a served request carries `project` (bindLog)
affects: [270-05, 270-07, 270-08, 270-09, 270-10]
tech-stack:
  added: []
  patterns:
    - "the served decision split from the served request: handleRequest decides, binds the logger, awaits serveRequest and writes the one call line from the returned Response, so no answer arm can skip it"
    - "a mail line written after each send, in a try around the send: `failed` then rethrow, `sent` after it"
key-files:
  created:
    - apps/supabase/supabase/functions/_shared/servedProjectEnv.ts
  modified:
    - apps/supabase/supabase/functions/account-access/index.ts
    - apps/supabase/supabase/functions/account-access/linkIssue.ts
    - apps/supabase/supabase/functions/account-access/addressConfirmation.ts
    - apps/supabase/supabase/functions/account-access/flowConformance.test.ts
    - apps/supabase/supabase/functions/account-access/linkIssue.test.ts
    - apps/supabase/supabase/functions/account-access/addressConfirmation.test.ts
decisions:
  - "Operator round at its stars; Q8 (a) confirmed by the operator 2026-12-17 (Admin App links on ADMIN_ORIGIN in host mode). No stop item."
  - "The call line is written once, in handleRequest around `await serveRequest(...)`, from the Response's status, instead of an `answered(request, body, status)` helper at every answer: same guarantee, one site."
  - "Mail kinds: signIn, recovery, adminSignIn, adminRecovery (by the mail and the request's app) and addressConfirmation."
  - "servedProject's unusable-mode error is `ERR_ENV_UNCONFIGURED` with `variable`, so describeFailure logs the variable name."
metrics:
  duration: ~75 min
  completed: 2026-12-17
---

# Phase 270 Plan 04: account-access per project Summary

`account-access` now serves every project the deployment serves. In single mode that is the pinned project, and in host mode any project with a verified primary host. The function decides this right after the body is parsed, through the new `_shared/servedProjectEnv.ts`, and builds Contestant App links on the project's origin and Admin App links on the Admin App's. Every mail goes out with the project's display name and contact. Each served request writes one `call` line and each send one `mail` line, and every line of a served request carries the project.

## Operator round

No box changed; Q8 (a) is confirmed by the operator. This plan applies Q1 ★, Q3 ★ (through `resolveServedProject`), Q4 ★ and Q5 ★ (through `sendMail(mail, settings)`), Q6 ★ (JSON lines) and Q8 ★ (a) (`adminOrigin: served.adminOrigin`). No stop item applies.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | The gate and the origin | `71d14f196` | `_shared/servedProjectEnv.ts` (new), `account-access/index.ts`, `flowConformance.test.ts`, `linkIssue.test.ts`, `addressConfirmation.test.ts` |
| 2 | The sender identity and the call and mail lines | `5ea66886c` | `account-access/{index,linkIssue,addressConfirmation}.ts`, `{linkIssue,addressConfirmation,flowConformance}.test.ts` |

Both commits were pushed fast-forward to `origin/feat/multi-tenant-foundations`.

## What changed in the handler

- `handleRequest` checks the method, parses the body, then calls `servedProject(parsed.projectId, secretClient())`:
  - an unserved project gets `BAD_REQUEST_BODY`, 400;
  - a throw logs `the served project could not be decided; nothing served` with `describeFailure` and answers `INTERNAL_ERROR_BODY`, 500.
- When the project is served, the handler binds `requestLog = bindLog(log, { project: served.projectId })` and awaits `serveRequest(req, parsed, served, requestLog)`. `serveRequest` admits the witness, takes the caller slot and runs the operation. The handler then writes `requestLog('call', { event: 'call', operation, status })`.
- Every function after the decision takes `requestLog`. These are `issueInBackground`, `issueRecoveryInBackground`, `codeSignIn`, `answerAddressConfirmation`, `checkCode`, `linkIssueDeps(served, requestLog)` and `addressConfirmationDeps(served, requestLog)`. The deps set `origin: served.origin`, `adminOrigin: served.adminOrigin` and `log: requestLog`.
- `servesProject`, `configuredSiteUrl` and the `isDeploymentProject`/`requireEnv` imports are gone. `index.ts` reads only `SUPABASE_URL` from its environment. The header describes both modes, `MAIL_REPLY_TO` and the sender identity.

## Red first

- **Task 1:** seven `flowConformance.test.ts` cases failed before the wiring:
  - "reads nothing from its environment but the platform's address…"
  - "serves only a project the shared decision serves…"
  - "answers an unserved project the bad request and an undecidable one the internal error, as before"
  - "builds every link from the served project's origins…"
  - "binds its logger to the served project right after the decision…"
  - "passes only the bound logger to every deps object…"
  - "fails closed on a throw…", repointed to `serveRequest`

  The 19 new `linkIssue`/`addressConfirmation` cases passed at once: single mode (`http://127.0.0.1:5173`), two projects, and "every line of a served request carries its project" across eight link-issue and nine confirmation failure branches. 270-01 had already put the origin into the deps, and both modules log only through `deps.log`. They pin behaviour and were never red.
- **Task 1 scratch control:** `linkIssueDeps` was planted with `origin: Deno.env.get('SITE_URL')!` and the same for `adminOrigin`. Two cases went red: "builds every link from the served project's origins" and "reads nothing from its environment…". After the revert, 496/496 passed.
- **Task 2:** 15 cases failed before the code. In `linkIssue.test.ts`: the identity cases ("hands the transport the project's display name and contact", "… no display name and no contact when the settings cannot be read"), the five mail-kind cases, "writes one failed mail line…" and the two-project case. In `addressConfirmation.test.ts`: the four new send cases. In `flowConformance.test.ts`: "writes one call line per served request…" and "writes one mail line after each send…".
- **Task 2 scratch control:** a link-issue `sent` mail line was written without `project`. Seven cases went red, including "writes each of two projects' mail lines with its own project" and the conformance "cannot carry a value inside the link issue either". After the revert, 513/513 passed.

## Verification

- `DENO_CERT=/root/.ccr/ca-bundle.crt yarn test:unit` exited 0 before each commit. The supabase workspace ran 1973 tests after Task 1 and 1990 after Task 2.
- `yarn workspace @openvaa/supabase typecheck` (`deno check .`), `yarn typecheck`, `yarn lint:check` and `yarn format:check` were all green before each commit.
- The edge guards report 0 violations: `assert:edge-env-defaults` (2 of 2 checks live), `assert:edge-function-env` (`SITE_URL` and `PUBLIC_PROJECT_ID` are still derived from `requireEnv`/other functions, both in the template) and `assert:comment-hygiene`.
- Acceptance greps:
  - `servedProject(` and `bindLog(` are each in `index.ts`.
  - `isDeploymentProject|configuredSiteUrl` prints nothing.
  - `PUBLIC_PROJECT_ID')|'SITE_URL'` prints nothing.
  - Every non-test `sendMail(` call in `account-access` passes `settings`.
- No SQL was touched, so no db gate ran.

## E2E

**Targeted runs skipped per operator ruling 2026-12-17.** The plan named eight: `invitation-contract`, `invitation-landing`, `contestant-password-recovery`, `contestant-email-registration`, `contestant-code-registration`, `admin-account-flows`, `candidate-mail` and `contestant-identity-provider`. 270-10's full run covers them. Delta 0 is expected: no spec or fixture changed, and the E2E edge runtime stays in single mode.

## W6: function log lines reach the served runtime's log (for 270-08)

I checked this without an E2E run, the way `tests/scripts/e2e-run.sh` serves the functions:

1. `npx supabase functions serve --no-verify-jwt --env-file <copy of functions/.env.example>`, run from `apps/supabase/supabase`, with output redirected to a scratch log. This is the wrapper's command without the function name.
2. Three POSTs to `/functions/v1/account-access` with the publishable key:
   - `check-code` for the default project answered 200 `{"status":"unknown"}`.
   - `check-code` for an unserved project answered 400 `{"error":"bad-request"}`.
   - `request-link` for the default project answered 200 `{"accepted":true}`.
3. Then the serve was stopped and the stack restored with `yarn db:stop && yarn db:start`, which is the wrapper's restore. The edge-runtime container came back, and `.env`'s publishable and secret keys still equal `supabase status -o env`'s (compared without printing).

The runtime writes each line as:

```
2026-12-17T21:00:35.160676885Z [Error] {"fn":"account-access","msg":"call","project":"00000000-0000-0000-0000-000000000001","event":"call","operation":"check-code","status":200}
2026-12-17T21:00:35.160696422Z 
```

That is an RFC 3339 timestamp with nanoseconds, a space, the level `[Error]` (`makeLog` writes with `console.error`), a space, then the JSON object, followed by a blank timestamped line. 270-08's parser should take everything from the first `{` of a line holding `"fn":`.

- The 400 for the unserved project wrote no line, as the plan requires.
- The background work of `request-link` wrote no line: the address has no invitation, so it ends silently.
- No `mail` line was observed in this check, because no invitation existed. `mail` lines go through the same logger and the same runtime stream. The live per-project `mail` line is 270-08's test 4.

## Behaviour changes for 270-09 to document

- **An unset `SITE_URL` now answers 500 `internal` on every operation**, not only on link issue. `servedProject` reads it for every request, so `check-code`, `code-sign-in` and `confirm-address` now answer 500 where only link issue failed before.
- **In host mode, an unset or malformed `ADMIN_ORIGIN` answers 500 on every operation.** So does any `PROJECT_RESOLUTION` value other than unset, `single` or `host`.
- **An unreadable secret key now answers 500 even for an unserved project.** `secretClient()` is built for the decision before the project is checked. Before, an unserved project got 400 first. Only a misconfigured deployment sees this.

## Deviations from Plan

### Pending operator review

1. **The call line is written in one place, not through an `answered(...)` helper.** `handleRequest` awaits `serveRequest` and writes the line from `response.status`. Each served request still writes exactly one line, and no branch can skip it. A conformance case pins the order: bind, `serveRequest`, call line, `return response`. A second case pins that only one `requestLog('call',` exists.
2. **The served request moved into `serveRequest`.** The conformance pins that read `handleRequest`'s try/catch around the witness and the caller slot now read `serveRequest`. The pins of `codeSignIn(request)` and `checkCode(request)` now include `requestLog`.
3. **The test harnesses keep `mail` lines apart.** In both harnesses, `recorded.logs` holds every line except the `mail` lines, which go to `recorded.mailLines`. That keeps the existing failure-line assertions as they were. The privacy checks stringify both. New cases pin that no mail line holds `@`, the code, `token_hash`, a token, the witness or the origin.
4. **The deps' log doc comments no longer say "never a locale".** D-14 puts the mail's resolved locale on the `mail` line, so the comments now say that only a `mail` line names a locale.
5. **`contract.test.ts` was not changed.** The bad-request and internal bodies and statuses are unchanged and are pinned in `flowConformance.test.ts`.
6. **The orchestrator's instructions overrode the plan's execution constraints.**
   - Each commit was pushed.
   - STATE/ROADMAP were updated by hand.
   - E2E runs were skipped per the 2026-12-17 ruling.
   - The W6 check ran without E2E.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register. The plan's threats are mitigated as follows:

- **T-270-11:** the origin comes only from the decision.
- **T-270-12:** an unserved project gets the one 400 body.
- **T-270-06:** the mail and call lines carry tokens only, as tested.
- **T-270-11b:** `adminOrigin` comes only from configuration.

## Self-Check: PASSED

- `_shared/servedProjectEnv.ts` exists.
- Commits `71d14f196` and `5ea66886c` are on `origin/feat/multi-tenant-foundations`.
