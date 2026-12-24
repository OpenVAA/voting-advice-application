---
phase: 270-edge-functions-per-project
verified: 2026-12-18T00:18:58Z
status: human_needed
score: 8/8 must-haves verified
overrides_applied: 0
human_verification:
  - test: "Run the operations guide's Supabase Logs Explorer query (function_logs, event mail, outcome sent, grouped by project) and the CloudWatch Insights query against a hosted deployment"
    expected: "Rows grouped per project id; no row carries an address or a token"
    why_human: "Never run against a hosted project (270-09 pending review item 35); needs hosted log access"
  - test: "Decide on the hosted Reply-To fallback: either accept that a project without an explicit contact sends no Reply-To on hosted deployments until a Supabase root passes mail_reply_to, or wire mail_reply_to in the Supabase roots (and the downstream copy on its next sync)"
    expected: "Operator ruling recorded (override or follow-up plan)"
    why_human: "EDGE-03/STATIC-01 promise explicit contact, else static admin.email; the code does this when MAIL_REPLY_TO is set, but no hosted root sets it (Q4 note). Accepted by default at the star, never explicitly ruled"
  - test: "Open a host-mode Admin App recovery link (ADMIN_ORIGIN/.../auth/confirm?...&next=/admin) end to end on a host-mode frontend"
    expected: "Confirm page on the central host verifies the link and lands on /admin or /admin/password-reset"
    why_human: "edge-host-mode checks the link's origin and next only; no host-mode frontend harness exists yet, and Phase 273's success criteria do not name this check"
audit_acknowledged:
  milestone: v2.23
  at: 2026-12-23
  status: human_needed
---

# Phase 270: Edge Functions per Project Verification Report

**Phase Goal:** Account and bulk mail work for every project a deployment serves, with links to that project's own site and the project's name and contact on the message.
**Verified:** 2026-12-18T00:18:58Z
**Status:** human_needed
**Re-verification:** No, initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | SC1 / EDGE-01: in `host` mode the three functions serve a project with a verified primary host and refuse any other; in `single` mode they keep the `PUBLIC_PROJECT_ID` pin; tests cover both modes and the refusal | VERIFIED | `_shared/servedProject.ts:61-78` (`readFunctionMode`), `:109-135` (`resolveServedProject`: single uses `isDeploymentProject`, host requires a uuid and a non-null `project_primary_host`); `_shared/servedProjectEnv.ts:41-61` sole wiring. Gate called once per function: `account-access/index.ts:116-123` (before the caller slot, refusal = 400 bad-request), `send-email/index.ts:138-145` (after the authority gate, 400 `Invalid project_id`), `contestant-admin/index.ts:65-72`. SQL `migrations/00046_project_primary_host.sql` (verified, primary, not archived; EXECUTE service_role only), pgTAP 97. Unit tests `_shared/servedProject.test.ts` (single, host, unserved, lookup rejection) plus flowConformance pins in each function. E2E `edge-host-mode` "refuses a project without a verified primary host" (check-code, request-recovery, send-email for project C) green in `270-full-edge-host`. No other reader of `PUBLIC_PROJECT_ID` remains in the functions |
| 2 | SC2 / EDGE-02: every mailed link starts with the project's primary origin, never from the request, and is admitted by the auth redirect check | VERIFIED | Origin is built only from config + the stored host: `projectOrigin` (`servedProject.ts:88-95`) re-checks the host against the `project_domains` shape and takes only scheme/port from `SITE_URL`; no function reads `Host`/`Origin`/`X-Forwarded-*` (only `Authorization`, `cf-connecting-ip`, the server credential). `account-access/linkIssue.ts:150-155` takes `linkOrigin(deps, app)` and refuses to mint when `redirectAdmitted(confirmPage)` is not true; `addressConfirmation.ts:119,153` and `contestant-admin/operations.ts:234-264` use `deps.origin` from the served decision. Admin App links use `ADMIN_ORIGIN` in host mode (operator Q8 (a)). E2E asserts project A's and B's links start with `http://<host>:5173/` and the admin link with `ADMIN_ORIGIN` and `next=%2Fadmin` |
| 3 | SC3 / EDGE-03: account and bulk mail sent from the one deployment sender with the project's display name and resolved admin contact as Reply-To, checked in Mailpit for two projects; Reply-To never an opted-in admin's address | VERIFIED (with warning) | `mailTransport.ts:307-320` `mailIdentity`: address always `SMTP_FROM`'s, name = project `senderName`, Reply-To = explicit contact else `MAIL_REPLY_TO`. `mailer.ts:385-408` used by every account mail (`linkIssue.ts:167`, `addressConfirmation.ts:160`, `contestant-admin/operations.ts:213,277,336`), `send-email/bulkSend.ts:71-88` for bulk. `adminContact` comes only from `account_access_mail_settings` -> `public.project_admin_contact` (`schema/512-project-settings-rpcs.sql:246-256`), which reads `app_settings` alone, never `private.admin_contact_opt_ins`; pinned by pgTAP 95. E2E: A (name + explicit contact) and B (no name, `MAIL_REPLY_TO`) From/Reply-To in Mailpit for recovery and bulk. Warning: on hosted deployments no Supabase root passes `mail_reply_to`, so a project without an explicit contact sends no Reply-To there (human item 2) |
| 4 | SC4 / OBS-01: every mail send, Edge Function call and frontend server log line serving a project carries the project id in a structured field; a test shows a send for each of two projects logged under its own project; the guide names one way to read per-project figures | VERIFIED | `_shared/failureDetail.ts:85-109` `makeLog` writes one JSON object, `project` only when a uuid, every other member only as a short token (no address/token can pass `SAFE_LOG_TOKEN`); `bindLog` binds the served project right after the decision in all three functions, each writes one `call` line; `mail` lines in `linkIssue.ts:169-172`, `bulkSend.ts:89-92`. `identity-callback/index.ts:81-92,136` call line (Q11). Frontend: `apps/frontend/src/lib/server/logging/serverLogSink.ts` wired in `hooks.server.ts`, client-error lines carry `project`; raw-write guard `rawWrites.test.ts`. `270-full/devserver.log` shows `"project":` on server lines. E2E "logs each project's mail under its own id" also asserts no address of A/B/C and not A's contact in the edge log. Guide: `apps/docs/.../deployment/operations/+page.md:128` "Per-project figures" with a Logs Explorer query |
| 5 | Link origin comes only from the stored verified primary host (security) | VERIFIED | See truth 2; `project_primary_host` filters `verified_at IS NOT NULL` and `status <> 'archived'` |
| 6 | Host mode refuses unserved projects before any work; unauthenticated callers cannot probe the served set on send-email/contestant-admin | VERIFIED | Decision placed after authority gate in send-email/contestant-admin, before the caller slot in account-access (account-access always answers bad-request alike) |
| 7 | No address or token in log lines | VERIFIED | `makeLog` filtering; messages are fixed literals (the three interpolations in `contestant-admin/operations.ts:117,439,476` interpolate a parsed closed-set operation/action name). E2E whole-log grep for addresses |
| 8 | Phase closes on a green full E2E run | VERIFIED | `tests/e2e-runs/270-full`: exit 0, wrapper-exit 0, no VOID marker, 1177/0/0/0 on `ae522e69b`; `270-full-consent-free` 7/0/0/0; `270-full-edge-host` 6/0/0/0 (edge_mode host); planted red `270-08-edge-host-red` exit 1 (1 unexpected, 5 did not run) with the plant visible in its `worktree-status.txt`. HEAD `9dcace3d2` differs from `ae522e69b` only in `.planning/` |

**Score:** 8/8 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `apps/supabase/supabase/functions/_shared/servedProject.ts` | pure mode/served/origin core | VERIFIED | imported by servedProjectEnv, linkIssue; 189-line test |
| `apps/supabase/supabase/functions/_shared/servedProjectEnv.ts` | Deno wiring + `project_primary_host` RPC | VERIFIED | imported by all three mailing functions |
| `apps/supabase/supabase/functions/_shared/mailTransport.ts` (`mailIdentity`, `bareAddress`) | sender identity | VERIFIED | used by mailer.ts and bulkSend.ts |
| `apps/supabase/supabase/functions/_shared/failureDetail.ts` (`makeLog`, `bindLog`) | JSON log line with project | VERIFIED | used by all four functions |
| `apps/supabase/supabase/functions/send-email/bulkSend.ts` | per-project bulk send + mail lines | VERIFIED | used by send-email/index.ts:248 |
| `apps/supabase/supabase/migrations/00046_project_primary_host.sql`, `schema/306-project-domains.sql`, `tests/database/97-project-primary-host.test.sql` | primary-host lookup | VERIFIED | schema and migration bodies identical |
| `apps/frontend/src/lib/server/logging/serverLogSink.ts` | project on server lines | VERIFIED | wired in hooks.server.ts `configureLogger({ sink })` |
| `infra/modules/supabase/function-secrets.tf`, `variables.tf` | PROJECT_RESOLUTION/ADMIN_ORIGIN under tenant_zone; MAIL_REPLY_TO optional | VERIFIED | lines 17-18, 50-54; not applied (Q9 star) |
| `tests/tests/specs/ops/edge-host-mode.spec.ts` | two-project Mailpit + log proof | VERIFIED | 6 tests green in 270-full-edge-host |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| account-access / send-email / contestant-admin | `servedProject()` | single call, refusal on `!served.served` | WIRED |
| `servedProject()` | `public.project_primary_host` | `client.rpc('project_primary_host', { p_project_id })` | WIRED |
| link builders | served origins | `linkIssueDeps`/`addressConfirmationDeps`/`contestantAdminDeps` take `served.origin`/`adminOrigin` | WIRED |
| every account mail | `sendMail(mail, settings)` | settings from `fetchMailSettings` | WIRED |
| bulk mail | `mailIdentity` | `sendBulk` deps from `fetchMailSettings` + `defaultReplyTo()` | WIRED |
| served request lines | `bindLog(log, { project })` | passed as `log` to every deps object | WIRED |
| frontend logger | `createServerLogSink` | `hooks.server.ts` `configureLogger` | WIRED |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|----------|------|--------|-----------|--------|
| Mail From name / Reply-To | `senderName`, `adminContact` | `account_access_mail_settings` -> stored `mail.senderName`, `project_admin_contact` | yes (Mailpit-checked for two projects) | FLOWING |
| Link origin | `served.origin` | `project_domains` via `project_primary_host` | yes (E2E host-mode links) | FLOWING |
| Frontend `attributes.project` | `locals.projectId` | `getRequestEvent()` | yes (434 lines in 270-full devserver.log) | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Edge Function unit suite | `DENO_CERT=/root/.ccr/ca-bundle.crt yarn workspace @openvaa/supabase test:unit` | 46 files, 2026 tests passed | PASS |
| Deno typecheck | `yarn workspace @openvaa/supabase typecheck` (`deno check .`) | exit 0 | PASS |
| Full E2E evidence | read `tests/e2e-runs/270-full*/results.json`, `exit`, `wrapper-exit`, VOID markers | 1177/0/0/0, 7/0/0/0, 6/0/0/0; no VOID | PASS (not rerun, per instruction) |

### Probe Execution

Not applicable: no probe declared by the phase.

### Requirements Coverage

| Requirement | Description | Status | Evidence |
|-------------|-------------|--------|----------|
| EDGE-01 | serve every served project, refuse others | SATISFIED | truth 1 |
| EDGE-02 | links from the project's primary origin, redirect-admitted | SATISFIED | truth 2 |
| EDGE-03 | one sender, project name, admin contact as Reply-To, never an opted-in admin | SATISFIED (hosted fallback inert, human item 2) | truth 3 |
| OBS-01 | per-project figures from logs alone | SATISFIED (hosted queries not run, human item 1) | truth 4 |

No orphaned requirements: REQUIREMENTS.md maps exactly these four to Phase 270.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (86 non-planning files touched by 270 commits) | - | no TBD/FIXME/XXX added; no TODO/HACK added; no planning references or historical narrative in added lines | - | clean |
| `apps/supabase/supabase/functions/account-access/index.ts` | 227 | TODO (deployment-wide sign-in budget) | Info | pre-existing, not added in this phase |
| `apps/supabase/supabase/functions/identity-callback/index.ts` | 121, 147, 165, 177, 269 | raw `console.error` without `project` | Info | Q11 star kept these untouched; the function's `call` line carries the project, so SC4's "every Edge Function call" holds |
| `apps/supabase/supabase/functions/_shared/mailer.ts` | 371-375 | `MAIL_REPLY_TO` used unvalidated | Info | operator configuration; the Terraform variable validates a bare address (`variables.tf:100`) |

### Human Verification Required

1. **Hosted per-project log queries** — run the operations guide's Logs Explorer and CloudWatch Insights queries against a hosted deployment. Expected: rows grouped per project, no address or token. Why human: needs hosted log access and was never run (270-09 item 35).
2. **Hosted Reply-To fallback ruling** — no Supabase root passes `mail_reply_to`, so on a hosted deployment a project with no explicit contact sends no Reply-To, short of STATIC-01's "else the static admin.email". Decide: accept (add an override below) or plan wiring the roots. If accepted:
   ```yaml
   overrides:
     - must_have: "Account and bulk mail are sent from the one verified deployment sender with the project's display name and the project's resolved admin contact as reply-to"
       reason: "Code implements explicit contact else MAIL_REPLY_TO; hosted roots wire mail_reply_to in a later change (Q4 note)"
       accepted_by: "<operator>"
       accepted_at: "<ISO timestamp>"
   ```
3. **Central Admin App link end to end** — open a host-mode Admin App recovery link on a host-mode frontend. Expected: confirm on the central host, land on `/admin` or `/admin/password-reset`. Why human: only origin and `next` are asserted; not named by Phase 273's success criteria, so not deferred.

### Gaps Summary

No blocking gap. All four success criteria and the four requirements are carried by substantive, wired code with unit, pgTAP and E2E evidence, including a planted red for the host-mode spec. The security properties asked about hold in code: the origin is the stored verified primary host (shape re-checked, scheme/port from `SITE_URL`, never a request header); host mode refuses an unserved or archived project before any work; the Reply-To is the explicit public contact or `MAIL_REPLY_TO`, never an opted-in admin (pgTAP 95, the SQL reads `app_settings` alone); every served line carries `project` as a uuid and nothing but short tokens. What remains is operator judgement on the hosted Reply-To fallback and checks that need a hosted deployment or a host-mode frontend.

---

_Verified: 2026-12-18T00:18:58Z_
_Verifier: Claude (gsd-verifier)_
