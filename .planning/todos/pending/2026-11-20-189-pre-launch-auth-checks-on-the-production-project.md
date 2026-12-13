---
created: 2026-11-20T00:00:00.000Z
title: Pre-launch auth checks on the production project - the identity-callback secret on both sides and the shared per-address sign-in budget, neither settled by a read
area: deployment / auth
severity: major
source: Phase 189 (G-03)
owner: the operator of the production project, before it goes live
files:
  - apps/docs/src/routes/(content)/developers-guide/backend/authentication/+page.md
  - apps/supabase/supabase/functions/account-access/index.ts
  - apps/supabase/supabase/functions/identity-callback/index.ts
tags: [queued-v2.19, contestant, supabase, infra, improvement]
keywords: [pre-launch, identity-callback, rate-limit, hosted-supabase, auth, sign-in, password-sign-in]
resolves_phase: 210
updated: "2026-12-11, phase 210 (evidence/210-session.md): checks 1 to 4 have dated results; open: both halves of the shared sign-in budget (not run), the rate_limit_verify sizing for the launch's bank sign-in peak, and the Sb-Forwarded-For check"
milestone: v2.19
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "infra"
  app: "contestant"
  type: "security"
  type2: "test"
  size: S
  prod_risk: H
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "must run before any production launch; queued v2.19 phase 210"
---

## Problem

The hosted-auth todo (`.planning/todos/completed/2026-10-07-174-hosted-project-auth-settings-allowlist-and-function-variables.md`)
closed in phase 189. The Terraform module now writes the auth switches, the redirect allowlist and the
functions' variables, and the conformance probe checks them. Plan 189-05's probe run on the
persistent (staging) project passed all 22 checks on 2026-11-20. Two of that todo's asks are about
behaviour, and no probe row reads them, so they move here:

- the `identity-callback` secret beyond the keyless refusal, which staging cannot show today because
  bank authentication is not wired on the AWS task (`2026-11-20-189-bank-authentication-on-the-aws-task.md`);
- whether the server-side password sign-ins share one per-address sign-in budget.

What a read did settle is not repeated here. The Email OTP Length is 10 on the persistent project
(`auth.other-settings` PASS). A keyless POST to `identity-callback` is answered `401 refused`
(`functions.identity-callback-unverified` PASS). Both are probe checks, so one probe run on the production project
(`node infra/scripts/probe-hosted.mjs --root infra/envs/<environment>/supabase`, the conformance
probe of `developers-guide/deployment`) covers them there. The record is
`.planning/workstreams/deployment/phases/189-documentation-and-closure/evidence/189-17-identity-callback-check.md`.

Use test accounts and test codes only, never a real user's address.

## Check: the identity-callback secret on both sides

Needs a deployment where bank authentication is wired. `IDENTITY_CALLBACK_SERVER_SECRET` is one
random value of at least 32 bytes (`openssl rand -hex 32`), set as a function secret of the project
(read by `identity-callback`) and as a private variable of the frontend service (read through
`$lib/server/constants`). It is not a `PUBLIC_` variable. Observe each of these once and record the
result where this todo is closed:

1. A POST to `<project url>/functions/v1/identity-callback` with the anon key and an
   `x-identity-callback-secret` header carrying a wrong value answers `401 {"result":"refused"}`
   (`identity-callback/index.ts`, the second `refused` return).
2. With the function secret unset, a POST that carries any header answers `500 {"result":"configuration"}`,
   and the function's log names `IDENTITY_CALLBACK_SERVER_SECRET`.
3. With the frontend variable unset, a bank sign-in ends on the identity provider's error screen with
   `configuration_error`, and the function is never called.
4. With both set to the same value, a bank sign-in completes.

Checks 2 and 3 are made on a throwaway or not-yet-live project, never on the production project once
it serves voters.

## Check: the shared per-address sign-in budget

The code sign-in (`account-access` `code-sign-in`) calls `signInWithPassword` from the edge runtime,
and the email sign-in calls it from the frontend server. The auth service counts sign-ins per address
of origin (`[auth.rate_limit] sign_in_sign_ups`, 30 per five minutes locally). Every user's attempts
through one server may therefore share that server's budget, as the authentication page states under
§ Known residuals.

1. From one client, send 31 wrong-password code sign-ins inside five minutes. The per-code budget
   stops at ten, so use four test codes.
2. Then, from a client on another network, sign in once with correct credentials by email, and once
   by code.
3. A refusal with the rate-limit answer (`429`, `over_request_rate_limit`) means the budget is
   shared. Success while the first client is refused means the auth service counts the person's
   address.
4. Repeat with the email sign-in as the failing path. The edge runtime and the frontend server reach
   the auth service from different addresses, so one result does not settle the other.

If the budget is shared, the remedies are a trusted forwarded-address header from both servers or a
higher `Rate limit for sign-ups and sign-ins`. The fuller procedure, including the auth-log read, is
in `.planning/todos/pending/2026-10-26-179.1-deployment-measure-the-shared-sign-in-budget-on-a-hosted-project.md`.
Close both todos together, and update the residual on the authentication page.

## Merged from `2026-10-26-179.1-deployment-measure-the-shared-sign-in-budget-on-a-hosted-project.md` (2026-11-28)

Carry over the auth-log (Logs Explorer) read of which address each sign-in is recorded under, the open question of which forwarded-address header a hosted auth service trusts and that only the deployment's servers may set it, and the instruction to update the docs' Known residuals on closing.

The merged todo is kept at `.planning/todos/completed/2026-10-26-179.1-deployment-measure-the-shared-sign-in-budget-on-a-hosted-project.md`.

## Also decide before launch: sign-in timing (added 2026-12-02, phase 190.1.1)

On staging, over the network, the password sign-in still answers an address with no account about 50 ms faster at the median
than one with an account (phase 190.1.1 plan 23). Decide before launch whether that is accepted or mitigated. The measurement
and the open questions are in `2026-10-15-178-check-whether-password-sign-in-timing-can-be-exploited.md`.

## Measured in phase 207 (2026-12-09)

Nothing above is closed by this section; it corrects the key the check names and routes two findings to phase 210.

- **The limit that counts password sign-ins is the token limit**, `rate_limit_token_refresh` on a hosted project and
  `[auth.rate_limit] token_refresh` locally (150 per five minutes, bursts of 30), not the sign-up and sign-in limit the
  check above names. The auth service applies its token limiter to the password, refresh-token, ID-token and PKCE
  grants. The check's remedy is therefore a higher `rate_limit_token_refresh`, not a higher
  `Rate limit for sign-ups and sign-ins`. Evidence: `.planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-10-auth-key.md`.
- **The email-sign-in half is settled for staging:** one budget per frontend task address. Every candidate's sign-in
  counted against the one frontend task's address, and the refusals were the auth service's
  `Request rate limit reached`. Session 1's evidence:
  `.planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-09-session-1.md`.
  The code-sign-in half (from the edge runtime's address) is not measured.
- **After session 2 the staging value is 600** per five minutes (`infra/envs/staging/supabase/terraform.tfvars`), but
  the burst stays 30, fixed in the auth service. The check's 31 quick wrong sign-ins from one client still reach the
  limit, so the procedure above stands as written.
- **The bank callback and the mailed links verify from the frontend's address and spend `rate_limit_verify`:** 30 per
  five minutes, about 6 a minute after a burst of 30. A launch-day rush of bank sign-ins can meet that. It is not raised
  in phase 207 (operator decision 207-10-C in
  `.planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-OPERATOR-DECISIONS.md`):
  a higher verify limit widens the guessing room of six-digit codes. Phase 210 sizes it against the launch's expected
  bank sign-in peak.
- **The platform's rate-limit page now documents an `Sb-Forwarded-For` header** (`https://supabase.com/docs/guides/auth/rate-limits`).
  It is honoured only on a request made with a secret API key, and only when IP-address forwarding is enabled for the
  project; publishable and legacy keys are not supported, and the frontend server's sign-in client
  (`apps/frontend/src/lib/supabase/server.ts`) uses the publishable key today. Read 2026-12-09 from the page's markdown
  copy. The authentication page's sentence about `GOTRUE_RATE_LIMIT_HEADER` (§ Known residuals) does not yet reflect
  this. Phase 210 checks it before deciding on per-client keying of the token and verify budgets.

## Phase 210 sitting (2026-12-11)

Recorded in `.planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session.md`.

- **Check 1:** done on the production project, 2026-12-11: `CHECK1_STATUS=401`, `CHECK1_RESULT=refused`.
- **Check 2:** not observable on the local stack (its edge runtime carries the secret: `CHECK2_STATUS=401`,
  2026-12-08); established by `serverCredential.test.ts` and the function's step 0 (`CHECK2_UNIT=pass`, operator
  decision 210-04-A).
- **Check 3:** superseded by the start-up rule (`CHECK3=superseded-by-start-up-rule`, `CHECK3_UNIT=pass`,
  2026-12-08; operator decision 210-Q2).
- **Check 4:** done on staging, 2026-12-11: `CHECK4_BANK_SIGN_IN=completed`, with a real bank identity.
- **The budget:** not run, 2026-12-11: `BUDGET_EMAIL=not-run reason=no-smoke-contestant-email`,
  `BUDGET_CODE=not-run reason=no-codes-file`. Neither half was settled by phase 207 either.

What remains before this todo closes:

1. Both halves of the budget check, on staging (`210-session.sh --part staging-auth --from 5 --budget both`, with
   `SMOKE_CONTESTANT_EMAIL` in the shell and the codes file), then the authentication page's residual updated with
   the verdict.
2. The `rate_limit_verify` sizing against the launch's expected bank sign-in peak (routed here by phase 207).
3. The `Sb-Forwarded-For` header of the platform's rate-limit page, checked before deciding on per-client keying,
   and the residual's `GOTRUE_RATE_LIMIT_HEADER` sentence brought up to date with it.

## Queued for v2.19 (operator, 2026-12-12)

Queued for milestone v2.19, the first production release of Akita, from the v2.18 close (`v2.18-MILESTONE-AUDIT.md`).
