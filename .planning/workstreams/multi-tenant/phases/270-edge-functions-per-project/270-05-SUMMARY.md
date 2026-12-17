---
phase: 270-edge-functions-per-project
plan: 05
subsystem: supabase Edge Functions (send-email, contestant-admin, identity-callback)
tags: [edge-functions, multi-tenant, served-project, mail-identity, structured-log, obs]
requires: [270-04]
provides:
  - send-email serves every served project (decided after the authority check), resolves recipients in it and sends each message as it; send-email/bulkSend.ts, the pure batch send with the identity and one `mail` line per recipient
  - contestant-admin serves every served project (after the authority check), builds every link from its origin, sends as it; one `call` and one `mail` line per call and send
  - identity-callback writes one `call` line per request, with the project once the server credential is checked and the body parsed
  - no function reads PUBLIC_PROJECT_ID, SITE_URL or ADMIN_ORIGIN outside _shared/servedProjectEnv.ts; isDeploymentProject only through servedProject.ts
affects: [270-07, 270-08, 270-09, 270-10]
tech-stack:
  added: []
  patterns:
    - "the served request split into a function of its own (sendForProject, serveOperation) that catches its failures through the bound logger; the handler writes the call line from the returned Response"
key-files:
  created:
    - apps/supabase/supabase/functions/send-email/bulkSend.ts
    - apps/supabase/supabase/functions/send-email/bulkSend.test.ts
  modified:
    - apps/supabase/supabase/functions/send-email/index.ts
    - apps/supabase/supabase/functions/send-email/flowConformance.test.ts
    - apps/supabase/supabase/functions/contestant-admin/index.ts
    - apps/supabase/supabase/functions/contestant-admin/deps.ts
    - apps/supabase/supabase/functions/contestant-admin/operations.ts
    - apps/supabase/supabase/functions/contestant-admin/operations.test.ts
    - apps/supabase/supabase/functions/contestant-admin/flowConformance.test.ts
    - apps/supabase/supabase/functions/_shared/deploymentProject.ts
    - apps/supabase/supabase/functions/identity-callback/index.ts
    - apps/supabase/supabase/functions/identity-callback/flowConformance.test.ts
decisions:
  - "Operator round at its stars; Q11 ★ (identity-callback gains the call line only). No stop item."
  - "send-email's batch send is extracted into a pure send-email/bulkSend.ts so the settings-read failure, a rejecting send and the bound logger are driven by a vitest test, not only pinned in source."
  - "The served decision takes the one service-role client both functions already make after the gate (servedProject(project_id, supabaseAdmin) / (request.projectId, admin)), so `secretClient()` is still called once, after the authority check."
  - "Mail kinds: send-email `bulk`; contestant-admin `adminSentSignIn`, `adminSentRecovery`, `addressChangeNotice`, `requestOutcomeNotice`."
metrics:
  duration: ~70 min
  completed: 2026-12-17
---

# Phase 270 Plan 05: send-email, contestant-admin and identity-callback per project Summary

`send-email` and `contestant-admin` now serve every project the deployment serves. Each decides this after the caller's authority check, through the shared `servedProjectEnv.ts`, and refuses an unserved project with its existing bad-request answer. `contestant-admin` builds every link from the served project's origin. Both functions send with the project's display name and contact, and write one `call` line per served request and one `mail` line per send, with the project on every line. `identity-callback` writes one `call` line per request and leaves its five error lines untouched.

## Operator round

No box changed; Q8 (a) is confirmed. This plan applies Q4 ★ and Q5 ★ (the identity), Q6 ★ (JSON lines) and Q11 ★ (`identity-callback`'s call line only). No stop item applies.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | send-email | `6e4a64a38` | `send-email/index.ts`, `send-email/bulkSend.ts` (new), `send-email/bulkSend.test.ts` (new), `send-email/flowConformance.test.ts` |
| 2 | contestant-admin | `72ebc9ce7` | `contestant-admin/{index,deps,operations}.ts`, `operations.test.ts`, `flowConformance.test.ts`, `_shared/deploymentProject.ts` |
| 3 | identity-callback's call line | `c5ecfa858` | `identity-callback/index.ts`, `identity-callback/flowConformance.test.ts` |

Every commit was pushed fast-forward to `origin/feat/multi-tenant-foundations`.

## What changed

**send-email**
- The order is now: body validation, token, `callerMayOnProject` (403), `const supabaseAdmin = secretClient()`, `servedProject(project_id, supabaseAdmin)`, the `from` check, then `resolve_email_variables` with `p_project_id: projectId`, the served project.
  - An unserved project still gets `{ error: 'Invalid project_id' }`, 400.
  - A throw from the decision logs `the served project could not be decided; nothing sent` and answers `{ error: 'Internal server error' }`, 500.
- A caller's `from` is accepted when it equals `SMTP_FROM` as written or its `bareAddress`, compared trimmed and without case.
- `sendForProject(body, projectId, supabaseAdmin, requestLog)` does the work and catches through `requestLog` (`the bulk send failed`). The handler writes `requestLog('call', { event: 'call', operation: 'bulk' | 'dry-run', status })`.
- `bulkSend.ts` (`sendBulk(projectId, mails, deps)`) composes `mailIdentity` over `fetchMailSettings(supabaseAdmin, projectId)` and `defaultReplyTo()`. A failed settings read is logged and treated as `EMPTY_MAIL_SETTINGS`. Each message goes from `identity.from`, with `replyTo` when there is one, and each recipient gets one `mail` line (`mail: 'bulk'`, its template locale, `sent` or `failed`).
- The address-naming `console.error` and the raw catch-all `console.error('send-email error:', err)` are gone. Every line goes through `makeLog('send-email')`, so `grep -c "console\." index.ts` prints 0.

**contestant-admin**
- The order is now: token, `callerMayOnProject` (`forbidden`), `const admin = secretClient()`, `servedProject(request.projectId, admin)`, then the operation.
  - An unserved project gets `refuse('bad-request')`.
  - A throw from the decision logs `the served project could not be decided; nothing served` and answers `refuse('internal')`.
- `serveOperation(request, callerUser.id, admin, served, requestLog)` runs `runContestantAdminOperation(request, actorId, contestantAdminDeps(admin, served, requestLog))` and catches through `requestLog`. The handler writes the `call` line with `request.operation` and the status.
- `contestantAdminDeps` sets `origin: served.origin` and `log: requestLog`. The module-level `log` writes only the lines before the decision. `requireEnv('SITE_URL')` is gone from `deps.ts`.
- `operations.ts`: every `deps.sendMail` passes `settings`. Each send writes one `mail` line: `adminSentSignIn` or `adminSentRecovery` for `send-link`, `addressChangeNotice` and `requestOutcomeNotice` for the notices, with the locale and `sent` or `failed`. `copy-link` sends nothing and writes no `mail` line.
- `_shared/deploymentProject.ts`'s header names `servedProject.ts` as its one caller.

**identity-callback**
- `Deno.serve(serveRequest)`. The wrapper creates `const call: CallRecord = {}`, awaits `handleRequest(req, call)` and writes `log('call', { event: 'call', project: call.project, status: response.status })` through `makeLog('identity-callback')`.
- `handleRequest` sets `call.project = request.projectId` right after `parseIdentityCallbackRequest`, which comes after the server-credential check. `makeLog` keeps `project` only when it is a uuid.
- No answer arm, no `return respond(` and no `respond()` changed, and no `console.error` line changed. The diff of `index.ts` adds 20 lines and changes 2: the handler signature and `Deno.serve`. `verificationLogPrivacy.test.ts` is unchanged and green.

## Red first

- **Task 1:** the tests were written before the code. `bulkSend.test.ts` failed with `Cannot find module './bulkSend.ts'`. `flowConformance.test.ts` failed at load with `ENOENT … bulkSend.ts`, since it reads the module's source. That red is coarse: the whole file. Once the module existed, five cases were red before the fixes, two of them test bugs I corrected:
  - "sends as the deployment, with no Reply-To, when the settings cannot be read…" (a test bug: `describeFailure` also keeps `name`)
  - "binds bulk send to the served project…" (a test bug: the header prose named `PUBLIC_PROJECT_ID`, so the case now reads code only)
  - "answers a served-project decision that throws…"
  - "binds its logger…"
  - "sends the HTML part…", whose `from:` count matched the interface's `from: MailIdentity['from']`
- **Task 1 scratch control:** `resolve_email_variables` was planted with `p_project_id: Deno.env.get('PUBLIC_PROJECT_ID')!`. "binds bulk send to the served project after the gate, and resolves recipients only in that project" went red. After the revert, 50/50 passed.
- **Task 2:** 13 cases failed before the code.
  - Seven in `flowConformance.test.ts`: the order, the undecidable-project arm, "reads no project, site or Admin App origin itself", the bound logger, the call line, the sends and mail lines, and the actor pin.
  - Six in `operations.test.ts`: three identity and mail-line cases (`send-link`, `change-address`, `notify`), "names the sign-in mail an invitation earns…", "writes a failed mail line…" and the two-project case.
  - These were green from the start: the origin cases (host `http://p1.localhost:5173`, single `http://127.0.0.1:5173`, two projects, `copy-link`'s returned link) and "every line of a served request carries its project" across six failure branches. 270-01 had already put `origin` into the deps, and `operations.ts` logs only through `deps.log`.
- **Task 2 scratch control:** `deps.ts` was planted with `origin: Deno.env.get('SITE_URL')!`. "reads no project, site or Admin App origin itself: every link starts with the served project origin" went red. After the revert, 206/206 passed. The unit host-mode cases drive fakes, so the control reddens through the conformance pin, not through them.
- **Task 3:** three new `flowConformance.test.ts` cases were red before the code: "is written once per request, by the wrapper Deno serves…", "names the project only after the server credential is checked and the body parsed…", and the console-line count.

## Verification

- `DENO_CERT=/root/.ccr/ca-bundle.crt yarn test:unit` exited 0 before Task 1's commit and again before Task 3's, the plan's last code commit. The supabase workspace ran 2026 tests, all green: 1990 at plan start plus 36 new.
- `yarn workspace @openvaa/supabase typecheck` (`deno check .`), `yarn typecheck`, `yarn lint:check` and `yarn format:check` were green before each commit.
- The guards report 0 violations: `assert:edge-env-defaults` (2 of 2 checks live), `assert:edge-function-env` and `assert:comment-hygiene`. The required-env guard now derives 11 names: `PUBLIC_PROJECT_ID` is no longer a `requireEnv` read anywhere. The template still lists it, and the guard only asks required ⊆ template.
- Acceptance:
  - `grep -c "console\." send-email/index.ts` prints 0.
  - `servedProject(` and `fetchMailSettings` are in `send-email/index.ts`, but `mailIdentity` is in `bulkSend.ts`; see deviation 1.
  - `isDeploymentProject` is used in code only by `_shared/servedProject.ts`. The plan's literal `git grep` also lists three conformance tests that assert its absence.
  - `git grep -n "'PUBLIC_PROJECT_ID'\|'SITE_URL'\|'ADMIN_ORIGIN'" -- functions ':!*.test.ts'` lists `_shared/servedProjectEnv.ts` and `_shared/servedProject.ts`. The latter is there because `FunctionMode`'s `unusable` variant names the variable as a string literal type; it reads nothing.
- No SQL was touched, so no db gate ran.

## E2E

**Targeted runs skipped per operator ruling 2026-12-17.** The plan named five: `candidate-mail`, `admin-contestants`, `admin-nomination-review`, `bank-auth` and `contestant-identity-provider`. 270-10's full run covers them. Delta 0 is expected: no spec or fixture changed, and the E2E edge runtime stays in single mode. 270-04's W6 check showed the runtime's log line form (`<RFC 3339 ns> [Error] {"fn":…}`), and these functions write through the same `makeLog`.

## Behaviour changes for 270-09 to document

- **An unset `SITE_URL` now answers the internal error on every authorised request**, in both modes: every `contestant-admin` operation and every `send-email` call, not only those that build a link. `send-email` never read `SITE_URL` before.
- **In host mode, an unset or malformed `ADMIN_ORIGIN` does the same.** So does an unusable `PROJECT_RESOLUTION`.
- **`send-email` now accepts a caller `from` equal to `SMTP_FROM`'s bare address.** Before, only the configured value as written was accepted.
- **`send-email`'s 500 answers moved.** A thrown failure inside the served work answers `Internal server error`, 500, from `sendForProject`'s own catch. The body is the same fixed literal as before.

## Deviations from Plan

### Pending operator review

1. **[Rule 2] New file `send-email/bulkSend.ts`, with its test.** The plan asks for a test that drives the settings-read failure and a rejecting send and asserts every line carries `project`. `send-email/index.ts` imports `nodemailer` through `npm:`, so vitest cannot load it. The batch send therefore moved into a pure module with injected effects, and `index.ts` keeps the transport creation and the response shaping. Consequences:
   - `mailIdentity` is named in `bulkSend.ts`, not `index.ts`.
   - The sender pins of `flowConformance.test.ts` read `bulkSend.ts`: one `from:` there, none in `index.ts`.
2. **`identity-callback` has five `console.error` lines, not six.** The plan and research counted six. The conformance case pins 5, and the diff changes none of them.
3. **`identity-callback` writes a `call` line for every request, preflight included.** An OPTIONS request gets a line with status 200 and no project. That follows "one call line per request" literally. The mailing functions write call lines only for served requests, as 270-04 does.
4. **The served decision uses the service-role client made after the gate.** The plan wrote `servedProject(project_id, secretClient())`, but `secretClient()` is still made once, after the authority check, and a conformance pin asserts that. A deployment whose secret key cannot be read answers 500, as before.
5. **The `copy-link` "project origin cannot carry a link" branch logs the generic `the copy-link operation failed`.** That is `operations.ts`'s existing catch, and the plan's quoted message exists only in `account-access`. The bound-logger case pins that the line carries `project`.
6. **The orchestrator's instructions overrode the plan's execution constraints.**
   - Each commit was pushed.
   - STATE/ROADMAP were updated by hand.
   - E2E runs were skipped per the 2026-12-17 ruling.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register. The plan's threats are mitigated as follows:

- **T-270-14:** the decision stays after `callerMayOnProject` in both functions, pinned by the order tests.
- **T-270-15:** `p_project_id` is the served project, pinned with a planted control.
- **T-270-16:** the address-naming line is gone.
- **T-270-17:** the `identity-callback` line carries `fn`, `msg`, `event`, `project` (uuid only) and `status`.

## Self-Check: PASSED

- `send-email/bulkSend.ts` and `send-email/bulkSend.test.ts` exist.
- Commits `6e4a64a38`, `72ebc9ce7` and `c5ecfa858` are on `origin/feat/multi-tenant-foundations`.
