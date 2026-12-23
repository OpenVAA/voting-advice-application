---
phase: 272-central-bank-id-callback-and-multi-host-probes
plan: 09
subsystem: edge-functions (account-access)
tags: [admin-recovery, central-host, host-mode, EDGE-01, OBS-01, logging]
requires:
  - "272-08: access_caller_take_central, admin_recovery_link_request, admin_recovery_link_release (migration 00046)"
provides:
  - "contract.ts: DeploymentRecoveryRequest ({ operation: 'request-recovery', scope: 'deployment', email, locale, witness, app: 'admin' }), ParsedRequest, isDeploymentRecovery"
  - "centralRecovery.ts: issueCentralRecoveryLink(request, deps) and deploymentLog(fn, write)"
  - "index.ts: the host-only project-less branch (serveDeploymentRecovery -> recoverForDeployment -> issueCentralRecoveryInBackground -> centralRecoveryDeps)"
affects: [272-10 (frontend writer + scratch-central-recovery spec), 272-14/15 (docs, OBS-01 note), 272-16 (closing runs)]
tech-stack:
  added: []
  patterns: ["deployment-scope twin of a project-scoped issuer with the same order and injected effects", "a scope-bound line writer local to the function, because _shared stays unchanged"]
key-files:
  created:
    - apps/supabase/supabase/functions/account-access/centralRecovery.ts
    - apps/supabase/supabase/functions/account-access/centralRecovery.test.ts
  modified:
    - apps/supabase/supabase/functions/account-access/contract.ts
    - apps/supabase/supabase/functions/account-access/contract.test.ts
    - apps/supabase/supabase/functions/account-access/index.ts
    - apps/supabase/supabase/functions/account-access/flowConformance.test.ts
    - .claude/skills/database/SKILL.md
decisions:
  - "The project-less variant is its own type outside AccountAccessRequest (which keeps meaning 'names a project'); parse returns ParsedRequest = AccountAccessRequest | DeploymentRecoveryRequest"
  - "Only a body with no project_id key qualifies; project_id null, '' or a non-uuid stays malformed"
  - "The central issuer keeps the project path's two deployment checks (sign-up closed, redirect admitted for ADMIN_ORIGIN's confirm page) before asking the database, and the completion witness"
  - "The mail is renderRecoveryMail (the self-service recovery texts) with EMPTY settings, logged as mail kind 'adminRecovery', exactly as the project path does for app 'admin'; the 'adminRecovery' template (from the election administrators) is contestant-admin's and is not used"
  - "Reply-To: the transport gets { senderName: null, adminContact: null }, so mailIdentity falls back to MAIL_REPLY_TO; plain sendMail(mail) with no settings would have sent none"
  - "scope: 'deployment' is written by a local writer (deploymentLog) in centralRecovery.ts, since _shared/failureDetail.ts's makeLog keeps only its own members and _shared must not change"
  - "Single mode and an unusable mode write no call line for a project-less request (like an unserved project); an unusable mode writes one line naming the variable, with the scope"
  - "The host check is fail-closed: `if (mode.mode !== 'host') return bad request` after the unusable arm"
metrics:
  duration: ~1h10m
  completed: 2026-12-21
  tasks: 2
  files: 7
---

# Phase 272 Plan 09: The project-less Admin recovery in account-access Summary

`account-access` serves a `request-recovery` with `app: 'admin'` and no `project_id` as the deployment in host mode only: central caller slot, `{ accepted: true }` before any work, then `admin_recovery_link_request`, a recovery link on `ADMIN_ORIGIN` in the shipped texts from `SMTP_FROM` with `MAIL_REPLY_TO`, and `admin_recovery_link_release` on a failed issue; its lines carry `scope: "deployment"` and no project. Single mode answers it 400, an unusable mode 500.

Operator round: Q14 ★ (R-B), Q16 ★, Q17 ★ in force (R-A not ticked), so the plan was executed.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 | 3530dd7bf | feat(272-09): an Admin recovery that names no project, as a contract variant and a pure issuer |
| 2 | 16a01e20e | feat(272-09): account-access serves a project-less Admin recovery in host mode |
| docs | 1993ea68d | docs(272-09): the database skill names the project-less Admin recovery of account-access |

## What was built

- **Contract** (`contract.ts`): `DeploymentRecoveryRequest` (TSDoc: an Admin App recovery that names no project, served only in host mode by the deployment; nothing else may omit the project). A body with no `project_id` key parses only when `operation` is `request-recovery` and `app` is exactly `admin`; the locale and the witness are read as for the project variant. `isDeploymentRecovery`, `ParsedRequest`; `admitWitness` accepts either.
- **Issuer** (`centralRecovery.ts`): `issueCentralRecoveryLink` in the project path's order: sign-up check, locale (request's, else `en`), redirect check of `<ADMIN_ORIGIN>/<locale>/auth/confirm`, `eligibility(email)`, recovery token (no account created), link with `next=/admin`, `renderRecoveryMail(locale, link)`, `sendMail(mail)` with one argument, the `mail` line `{ event, mail: 'adminRecovery', locale, outcome }`; on a failed mint or send, `release(email)`; witness completion on every path. Never rejects. `deploymentLog(fn, write)` writes `{ fn, msg, scope: 'deployment', ...}` by the same keep-rule as `makeLog`, never `project`.
- **Handler** (`index.ts`): right after the parse, `if (isDeploymentRecovery(parsed)) return serveDeploymentRecovery(req, parsed);`, which comes before the project decision. It reads `functionMode()`: unusable → 500 and a line naming the variable; anything but `host` → 400; host → `recoverForDeployment`: witness admission, `access_caller_take_central` with `callerAddress(req.headers)` (same 429/`Retry-After` and 500 answers), then the uniform answer and `EdgeRuntime.waitUntil(issueCentralRecoveryInBackground(...))`, then one `call` line via `deploymentScopeLog`. `centralRecoveryDeps(adminOrigin)` wires the three RPCs (secret client), the existing `linkMinter`, the two deployment checks, `sendMail(mail, DEPLOYMENT_MAIL_IDENTITY)` and the witness. The header doc now covers the operation list, the per-caller bucket, the serving paragraph and the logging paragraph.
- Every request that names a project takes the same path as before.

## Verification

- **Red first:**
  - contract: 4 of the new cases failed before the variant existed.
  - central recovery: the suite failed to load (module missing).
  - conformance: 14 new or widened pins failed before the handler change.
  - The one new pin that passed on first run ("cannot carry a value inside the recovery that names no project") pins Task 1's module. A planted control (the address put into the mail line) turned it red, then the file was restored (`git diff` empty).
- **Green:** `account-access` 574/574; `apps/supabase` `yarn test:unit` 49 files / 2203 tests (with `DENO_CERT=/root/.ccr/ca-bundle.crt`). Every existing contract, link-issue and address-confirmation case passed unchanged.
- **Deno typecheck:** `yarn typecheck` (= `cd supabase/functions && deno check .`) exit 0 after each task. Task 1 needed the interim line described under Deviations.
- `yarn lint:check` exit 0, `yarn format:check` exit 0.
- `git diff --name-only aa8003c17..HEAD -- apps/supabase/supabase/functions/_shared` is empty.
- **Local serve** (`supabase functions serve account-access --no-verify-jwt --env-file <scratch env>`; env files are `functions/.env` with the mode variables overridden). Answers are below; the line evidence follows.

  | Mode | Project-less admin recovery | Project-less contestant recovery | Project-less `request-link` | `check-code` on the default project |
  |------|-----------------------------|----------------------------------|-----------------------------|-------------------------------------|
  | single | **400** `{"error":"bad-request"}` | 400 | 400 | 200 `{"status":"unknown"}` |
  | host (`ADMIN_ORIGIN=http://admin.localhost:5173`) | **200** `{"accepted":true}` | 400 | 400 | not posted |
  | unusable (`PROJECT_RESOLUTION=bogus`) | **500** `{"error":"internal"}` | 400 | 400 | 500 |

  - single: no line for the refused requests.
  - host: one `call` line: `{"fn":"account-access","msg":"call","scope":"deployment","event":"call","operation":"request-recovery","status":200}`. No `mail` line, because the address was not an eligible one.
  - unusable: `{"fn":"account-access","msg":"the project mode is unusable; nothing served","scope":"deployment","variable":"PROJECT_RESOLUTION"}`.
  - The first scripted host round got 503 "name resolution failed" from the gateway: the runtime container was still restarting from the previous mode. A manual round with the container up gave the results above.
  - The serve removed the checkout's default edge runtime. It was restored with `yarn db:stop` + `openvaa-stack-up` (account-access, identity-callback and send-email OPTIONS 200). The restored default runtime answers the project-less admin recovery 400 (single mode).

## E2E

None in this plan, as the plan says: 272-10 holds the browser proof of the central recovery. No spec, fixture or route was changed, so no project's test count moved and no title pin changed. **Deferred to 272-16**, because every request now passes the changed parse and handler path: `edge-host-mode`, `admin-account-flows`, `contestant-password-recovery`, `invitation-contract`, `invitation-landing`.

## Accepted consequence (D-18)

The central path shares the `link-address:` key. Anyone can spend a victim address's per-address budget of 20 a day through the central path, at most one every 60 s per `link-central:`, just as they already can through the project path. This is accepted and not mitigated further.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `scope` cannot pass through the shared logger**
- **Found during:** Task 1 design
- **Issue:** the plan wires `bindLog(log, { scope: 'deployment' })`, but `_shared/failureDetail.ts`'s `bindLog` binds only `project`, and `makeLog` drops every member it does not list, `scope` included. `_shared/` must not change.
- **Fix:** `deploymentLog(fn, write)` in `centralRecovery.ts` writes the line itself with the same keep-rule (a local copy of the token regex and member list, kept local for that reason). `index.ts` makes it once: `deploymentLog('account-access', (line) => console.error(line))`. The conformance pin on `console.` now allows exactly that one line.
- **Commits:** 3530dd7bf, 16a01e20e

**2. [Rule 3 - Blocking] the Task 1 commit's typecheck**
- **Issue:** widening the parse result made `index.ts` fail `deno check`, because `parsed.projectId` is absent on the new variant.
- **Fix:** Task 1 added an interim `|| isDeploymentRecovery(parsed)` to the bad-request line, which is today's answer for that body. Task 2 replaced it with the branch.
- **Commit:** 3530dd7bf

**3. [Rule 2 - Correctness] deployment checks and witness in the central issuer**
- The plan's deps sketch listed neither the sign-up check nor the redirect check. Both are kept, so a deployment with open sign-up, or one whose auth allowlist does not admit the Admin origin, takes no per-address slot. The completion witness is kept too, so the parsed `witness` field has an effect.
- **Commit:** 3530dd7bf

**4. [Rule 1 - Test weakening avoided] the log-call regex of the conformance test**
- The pins now match multi-line calls, because prettier wraps them. The first version of the regex (`[^;]*?`) silently dropped messages containing `;`. The final regex skips quoted text (`(?:'[^']*'|[^;'])*?`) and captures every log call, so the pins that run over all calls now see more calls than before, not fewer.

**5. [Rule 2 - Docs] database skill**
- `.claude/skills/database/SKILL.md`: the account-access bullet said every body carries `project_id`. One sentence now names the exception. Commit: 1993ea68d.

### Conformance pins widened (Task 2's mandate)

- Header reads: duplicates of `req:Authorization` are allowed; still no header other than `Authorization`.
- `callerAddress(` and `p_address` are counted twice, and `tooManyRequests(` three times.
- The servedProject import also takes `functionMode`.
- The "serves only a project the shared decision serves" pin now reads "for a request that names a project".
- The header-steering pin skips the one literal host check, `if (mode.mode !== 'host')`, before it searches for `'host'`.
- The module-constant pin allows the `deploymentLog(...)` constant.
- The deps-builder pins (origins and SMTP check) now include `centralRecoveryDeps`.
- **New pins:**
  - The host-only branch: it sits before the project decision, `functionMode()` is called once, the unusable arm answers 500 before the host check, and there is no witness, take or `EdgeRuntime` before it.
  - The central take: once, after the witness, before the answer, with no `p_project_id`, and failing closed.
  - The central uniform answer: no `await` after the take, and one return after `waitUntil`.
  - The background function's try/catch.
  - The deployment `call` line.
  - The scope-bound logger only.
  - The central send: no settings, and `DEPLOYMENT_MAIL_IDENTITY` is `{ senderName: null, adminContact: null }`.
  - No account created: recovery minting only, through `mintAccountLink`.
  - The central module's log calls.

## Known Stubs

None.

## Threat Flags

None beyond the register.
- T-272-28: the answer is built before any work.
- T-272-29: central caller slot first, per-address slots in the database.
- T-272-30: single mode answers 400 (unit pin and local serve).
- T-272-31: lines carry scope and outcome only, with tests asserting no address, token or link.

## Notes for later plans

- **272-10:** send exactly `{ operation: 'request-recovery', email, locale, app: 'admin' }` with **no `project_id` key**. `project_id: null` is malformed (400).
  - The central link needs the auth redirect allowlist to admit `http://admin.localhost:5173/<locale>/auth/confirm`. Otherwise the issuer logs "the admin origin is not admitted by the auth redirect allowlist" and sends nothing. 272-05's host-mode run should already admit it for project-path admin links; verify.
  - The mail's subject is the shipped recovery subject with the default app name.
  - In host mode, a project-less `request-link` answers 400, which is the plan's "functions are up" check (0).
- **272-14 / 272-15 (docs, OBS-01):** OBS-01's exception is that a recovery served as the deployment writes `call` and `mail` lines with `scope: "deployment"` and no `project`. An unusable mode writes one line with the scope and the variable. Suggested CLAUDE.md change for the orchestrator, in § Backend → Edge Functions, after "every line of a served request carries its `project`": add "(the one exception: an Admin App recovery that names no project, served as the deployment in host mode, carries `scope: "deployment"` instead)".
  - CLAUDE.md § Auth could add: "in host mode a recovery asked on the central host names no project and is mailed, as the deployment, to an address holding an Admin App grant anywhere".
- **272-16:** run the five projects above. A local `supabase functions serve` replaces the checkout's edge runtime, so after any manual serve, restore with `yarn db:stop` + `openvaa-stack-up` before a wrapper run.
- **Operator review:** the release (272-08) gives back only `link-central:`, not the day slot, so a failed central mail still spends one of the address's 20 daily. This is recorded and unchanged.

## Self-Check: PASSED

- apps/supabase/supabase/functions/account-access/centralRecovery.ts: FOUND
- apps/supabase/supabase/functions/account-access/centralRecovery.test.ts: FOUND
- commits 3530dd7bf, 16a01e20e, 1993ea68d: FOUND
