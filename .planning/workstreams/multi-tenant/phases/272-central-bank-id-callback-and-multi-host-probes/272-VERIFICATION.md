---
phase: 272-central-bank-id-callback-and-multi-host-probes
verified: 2026-12-21T04:40:00Z
status: human_needed
score: 6/6 must-haves verified (4 roadmap success criteria + INFRA-04 + INFRA-05); EDGE-01's Q8 narrowing lifted and checked; the must_haves of plans 01-16 spot-checked against the code, none contradicted
overrides_applied: 0
deferred:
  - truth: "The phase closes on a green full E2E run, bank-auth and contestant-identity-provider projects included (success criterion 4, last sentence)"
    addressed_in: "Phase 274"
    evidence: "ROADMAP § Phase 272 SC4 dated note (2026-12-21): the full run moved to Phase 274 under the operator's E2E policy of 2026-12-18. Phase 274 SC2: 'One complete full E2E run (tests/scripts/e2e-run.sh, not void) in single mode is green with 0 failed and 0 did-not-run, judged against the last full run with the milestone's summed test-count deltas'. 272's canonical delta is 0 (--list --grep-invert @probe = 1199 on the tip, re-run here). bank-auth (16/16) and contestant-identity-provider (34/34, inside the matrix run) were green in this phase's scoped runs."
  - truth: "The scratch specs scratch-central-bank-id and scratch-central-recovery are part of the canonical suite"
    addressed_in: "Phase 274"
    evidence: "ROADMAP § Phase 274 'Canonical suite (operator E2E policy, 2026-12-18)': 'any other phase's _scratch/ specs are moved out of _scratch/, given their tests/README.md inventory rows and their E2E-EXPECTED.json decision (default or opt-in)'."
human_verification:
  - test: "Register https://<central_host_label>.<tenant_zone>/api/oidc/central-callback with Idura, after the Phase 264 Terraform applies and the hosted push of migration 00046; then sign in by bank ID on a third tenant subdomain of hosted staging"
    expected: "The provider accepts the one registered URI for every tenant (A6: exact redirect_uri match; A7: a state of about 260-275 characters accepted); the browser returns via the central host to the tenant host and is signed in there; no provider or Supabase setting changes for the third subdomain (SC3's hosted proof, Q19)"
    why_human: "Operator touchpoint (hosted provider registration, Terraform applies, hosted database push); real Idura behaviour cannot be exercised locally"
  - test: "On a deployment with smoke_hosts set in infra/bootstrap/deployments.auto.tfvars.json, run the deploy pipeline's smoke and served-build re-read; run node infra/scripts/probe-hosted.mjs --root <dir> --host <tenant host> against hosted staging"
    expected: "The smoke gate prints one host gate per listed host and passes; the re-read checks /api/health on each host; the probe prints PASS hosts.project <host> per host (rows.read-whole per host fails a tenant with 1000 or fewer nominations by design: use --check hosts.project for small tenants)"
    why_human: "Hosted runs; the local proof is unit tests and the workflow's static tests only"
  - test: "A hosted multi-project load run: infra/scripts/load-check.sh with two https tenant --base-url/--confirm-target pairs and a journey recorded on each"
    expected: "Per-host lines host=<h> step=<i> ... for each tenant, a figure for the shared run; only a local dry run against two *.localhost tenants was made (272-14-SUMMARY § Task 3)"
    why_human: "Operator-run load against a hosted deployment"
  - test: "Operator review of the reversible executor choices listed in 272-16-SUMMARY § Pending operator review (272-02 .. 272-15)"
    expected: "Each accepted or sent back, notably: the relay's unlogged 404 refusals; empty IDENTITY_CALLBACK_SERVER_SECRET as configuration_error/500 rather than invalid_state; the central recovery's unreturned day slot and the accepted daily-budget denial of service (272-08/09); the layout hydration fix for projectless constituencyData (272-10); probe-hosted's per-host rows.read-whole threshold failing small tenants (272-13); one constant-arrival-rate scenario per journey and step (272-14)"
    why_human: "Reversible executor choices reserved to the operator"
audit_acknowledged:
  milestone: v2.23
  at: 2026-12-23
  status: human_needed
---

# Phase 272: Central Bank-ID Callback and Multi-Host Probes Verification Report

**Phase Goal:** Bank-ID sign-in works on any tenant subdomain through one callback registered once with the provider, and the operational checks can look at many hosts.
**Verified:** 2026-12-21
**Status:** human_needed
**Re-verification:** No (initial verification)
**Tree verified:** `5dce15684` (HEAD). The nine closing runs were made at `912168fd4` (each run's `head` file); `git diff --stat 912168fd4..HEAD` touches only `.planning/` (ROADMAP, REQUIREMENTS, STATE, 272-16-SUMMARY), so the run evidence applies to the tree. Phase start `2b0fb8252` is an ancestor of HEAD. The working tree's only change is `.planning/workstreams/multi-tenant/STATE.md` (not the verifier's).

## Goal Achievement

### Observable Truths (roadmap success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | On a tenant host, bank-ID sign-in authorizes with the one central `redirect_uri`, carrying the tenant in a signed, browser-bound `state`; the central callback verifies the state and return host and returns the browser to the tenant host, which exchanges the code, registers the identity in its project and establishes the session on its own origin. The callback lives on the central host (the Admin App's, a reserved name in the tenant zone) | ✓ VERIFIED | **Signed state:** `lib/server/auth/oidcState.ts` — HS256 compact JWS via `jose`, key = HKDF-SHA256 subkey of `IDENTITY_CALLBACK_SERVER_SECRET` (salt `openvaa`, info `oidc-state/v1`), claims `{v,o,p,f}` + `iat`/`exp` 600 s, strict claim shape on verify, empty secret verifies nothing, `allowExpired` re-verifies the signature at `iat`. **Authorize:** `routes/api/oidc/authorize/+server.ts:64-66` signs `{origin: url.origin, projectId}` and names `oidcRedirectUri`; the same string is the JAR state and the host-only `oidc_state` cookie. **One URI:** `oidcRedirectUri.ts` — single mode the origin's own callback; host mode `<scheme>//<centralHostOf()>:<port>/api/oidc/central-callback`, `centralHostOf` = first `DEPLOYMENT_HOSTS` (`resolution.ts`), which Terraform sets to `<central_host_label>.<tenant_zone>` (`infra/modules/frontend-service/main.tf:28`). **Central relay:** `routes/api/oidc/central-callback/+server.ts:23` 404 unless host mode + deployment host + secret; `centralRelay.ts` runs five checks and rebuilds the target from checked parts, relaying only `code`, `state`, `error` (303, `no-store`); route class `central` placed before `/api/oidc` (`hostRoutes.ts:29`). **Tenant callback:** `callback/+server.ts:76-77` cookie == state first (browser binding), `:92` signature unexpired + `origin === url.origin` + `projectId === locals.projectId`, `:104` exchange with the same `oidcRedirectUri`, then `identity-callback` registers in `locals.projectId` and `verifyOtp` sets the session on the tenant's own client. **E2E:** `272-close-central-bank-id` (frontend host mode) 9/9: registration on `e2e.localhost` returns through `admin.localhost` and is signed in on the tenant only; a sign-in in a fresh browser through the central host |
| 2 | A `state` naming a host that is not a verified `project_domains` host, a tampered `state` and a `state` from another browser are each refused (no open redirect); each check seen failing when disabled | ✓ VERIFIED | **Unverified host:** relay `host-project` (`centralRelay.ts:87`) compares `hostProjects.resolve(host)` with the state's project; `project_for_host` (`schema/306-project-domains.sql:291-300`) answers only `verified_at IS NOT NULL` hosts of non-archived projects; plus `origin-shape` (`:77`), `not-deployment-host` (`:81`), `host-lookup` 503 (`:85`). **Tampered:** `signature` (`:72`), and the tenant's own re-verification (`callback/+server.ts:92`). **Other browser:** cookie == state (`callback/+server.ts:77`). **Seen failing when disabled:** `centralRelay.test.ts:194-248` runs the decision with each of the five checks removed and shows the case it refuses passing; 272-03-SUMMARY records planted removals of the tenant's origin, project and signature checks each turning its test red; 272-07-SUMMARY records every scratch test red under its planted control (run dirs `272-07-central-bank-id-red-1`, `-red-1b`, `-red-1-final`, `-red-2`, `-red-2-final` on disk). **E2E (green, close):** "a signed state naming a host no project holds is refused" (bare 400, no Location, empty body, with a positive control relaying the same signing for the suite host), "a state changed in its payload is refused" (400), "a code and state opened in another browser end on invalid_state and register nobody" |
| 3 | A third subdomain project signs in by bank ID with no change to provider or Supabase settings | ✓ VERIFIED (local) / ? hosted proof is an operator item | `central-bank-id.scratch.spec.ts:459-503`: a project created mid-run gets `<label>.localhost` via `test_project_subdomain_set`, serves its own project id, registers by bank ID through the central host with the mock issuer's fixed `MOCK_OIDC_REDIRECT_URIS` list unchanged (`mockOidcIssuer.ts`, opt-in exact match), session on that host only, one candidate in the third project and none in the suite project. Green in `272-close-central-bank-id`. The hosted proof (Idura registration, 264 applies, a third staging subdomain) is a documented operator hand-over (Q19 ★, Q20 ★) — human item 1 |
| 4 | The deployed probe, the smoke run and the load check accept a list of hosts; the load check has a multi-project scenario. ~~Closes on a green full E2E run~~ (moved to 274 by the dated note; closed on scoped runs incl. `bank-auth` and `contestant-identity-provider`) | ✓ VERIFIED | **Smoke:** `tests/tests/utils/deployedTarget.ts:537-580` reads `SMOKE_HOSTS`, admits only the committed `public_origin` host or one label under the entry's `tenant_zone`; `deployed-global-setup.ts:34-42` runs `runHostGates` per host after the base gate. **Deploy wiring:** `infra/bootstrap/variables.tf:53,105-107` (`smoke_hosts`, validated), `resolve-deployment.sh:123-225` prints `smoke_hosts=` (refuses `bad_smoke_hosts`), `.github/workflows/deploy.yml:72,878,897-932` passes it to the smoke step and re-reads `/api/health` on every listed host. **Probe:** `infra/scripts/probe-hosted.mjs --host` (repeatable; `hosts.project` and per-host `rows.read-whole` in `probe/checks.mjs`). **Load check:** `load-check.sh` repeated `--journey <file>[@w]`, `--base-url`, `--confirm-target`; `load-check/scenarios.js` one scenario per journey and step tagged `host`, per-host thresholds; `figure.mjs` prints `host=… step=…` lines; local dry run on two tenants recorded in 272-14-SUMMARY (both hosts 0 errors, t-b served its own project). **Scoped runs:** nine green, see below |

**Score:** 4/4 success criteria verified (SC3's hosted proof is an operator item; SC4's full-run sentence deferred to Phase 274 by the dated ROADMAP note).

### Closing runs (operator E2E policy 2026-12-18: scoped runs at phase close)

Read here from `tests/e2e-runs/272-close-*/` (`exit`, `wrapper-exit`, `head`, `env-posture.txt`, `results.json`, `worktree-status.txt`):

| Run directory | Project | results.json (expected / unexpected / flaky / skipped) | exit / wrapper-exit | edge / frontend mode | Void |
|---|---|---|---|---|---|
| `272-close-edge-host` | `edge-host-mode` | 6 / 0 / 0 / 0 | 0 / 0 | host / single | no |
| `272-close-contestant-password-recovery` | `contestant-password-recovery` | 8 / 0 / 0 / 0 | 0 / 0 | single / single | no |
| `272-close-central-recovery` | `scratch-central-recovery` | 6 / 0 / 0 / 0 | 0 / 0 | host / host | no |
| `272-close-central-bank-id` | `scratch-central-bank-id` | 9 / 0 / 0 / 0 | 0 / 0 | single / host | no |
| `272-close-invitation-landing` | `invitation-landing` | 13 / 0 / 0 / 0 | 0 / 0 | single / single | no |
| `272-close-bank-auth` | `bank-auth` | 16 / 0 / 0 / 0 | 0 / 0 | single / single | no |
| `272-close-invitation-contract` | `invitation-contract` | 18 / 0 / 0 / 0 | 0 / 0 | single / single | no |
| `272-close-admin-account-flows` | `admin-account-flows` | 27 / 0 / 0 / 0 | 0 / 0 | single / single | no |
| `272-close-idp-matrix` | `contestant-identity-provider-matrix` (closure, 127 projects) | 1054 / 0 / 0 / 0; `contestant-identity-provider` 34/34, matrix 14/14 | 0 / 0 | single / single | no |

All at head `912168fd4`, `observed_workers=3`, `observed_retries=0`, empty `worktree-status.txt`, restore `db:stop`/`db:start` exit 0. `272-close-central-bank-id/tenant-zone-before.txt` = `NULL` (zone restored). Listing re-run here: `--list --grep-invert @probe` = **1199 tests in 167 files** (canonical delta 0); `scratch-central-bank-id` (host-mode flag) = **9 in 3 files**; `scratch-central-recovery` (both flags) = **6 in 3 files**.

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|------|-------------|----------|
| 1 | Green full E2E run (SC4 last sentence) | Phase 274 | Dated SC4 note; 274 SC2 |
| 2 | `scratch-central-bank-id` and `scratch-central-recovery` join the canonical suite | Phase 274 | ROADMAP § Phase 274 "Canonical suite" ("any other phase's `_scratch/` specs") |

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `apps/frontend/src/lib/server/auth/oidcState.ts` | Signed, expiring state | ✓ VERIFIED | 139 lines; imported by authorize, callback and central-callback |
| `apps/frontend/src/lib/server/auth/oidcRedirectUri.ts` | One `redirect_uri` per mode | ✓ VERIFIED | Used at both ends (authorize `:66`, callback `:104`) |
| `apps/frontend/src/lib/server/auth/centralRelay.ts` | Five-check relay decision | ✓ VERIFIED | Used by `central-callback/+server.ts` |
| `apps/frontend/src/routes/api/oidc/central-callback/+server.ts` | Central relay route | ✓ VERIFIED | Route constant in `route.ts`, class `central` in `hostRoutes.ts:29` |
| `apps/frontend/src/routes/api/oidc/{authorize,callback}/+server.ts` | Tenant sign + verify + exchange | ✓ VERIFIED | See SC1/SC2 |
| `apps/supabase/supabase/migrations/00046_central_admin_recovery.sql` + manifest + pgTAP `99a-` | Deployment-scope Admin recovery | ✓ VERIFIED | Three SECURITY DEFINER functions, `search_path = ''`, EXECUTE revoked from PUBLIC/anon/authenticated, granted to service_role; eligibility = confirmed address + global/account admin or project admin/editor on a non-archived project; manifest entry present; pgTAP not re-run here (shared stack), 272-16 records 108 files / 5156 tests |
| `apps/supabase/supabase/functions/account-access/{index,centralRecovery,contract}.ts` | Project-less Admin recovery in host mode | ✓ VERIFIED | `serveDeploymentRecovery`: unusable mode 500, single mode 400, host mode central caller slot + `ADMIN_ORIGIN` link, `scope: "deployment"` log lines; E2E `scratch-central-recovery` 6/6 |
| `tests/scripts/e2e-run.sh`, `tests/playwright.config.ts`, `tests/tests/support/localhostResolution.ts`, `apps/supabase/supabase/tests/fixtures/frontend-host-mode.psql` | Host-mode harness | ✓ VERIFIED | Runs with `frontend_mode=host` in env-posture; zone restored |
| `tests/tests/utils/deployedTarget.ts`, `tests/deployed-global-setup.ts` | Smoke over `SMOKE_HOSTS` | ✓ VERIFIED | Wired into the deployed global setup |
| `infra/scripts/probe-hosted.mjs`, `probe/{checks,sources}.mjs` | `--host` | ✓ VERIFIED | Unit tests green |
| `infra/scripts/load-check.sh`, `load-check/{scenarios,voter-journey,figure}.js`, `local-multi-journey-{a,b}.json` | Multi-project load scenario | ✓ VERIFIED | `--self-test` 62/62 here |
| `.github/workflows/deploy.yml`, `infra/scripts/resolve-deployment.sh`, `infra/bootstrap/variables.tf` | `smoke_hosts` wiring | ✓ VERIFIED | Static tests green |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| authorize | provider JAR + `oidc_state` cookie | `signOidcState` → `getAuthorizeUrl({state})` → `cookies.set(COOKIE.oidcState, result.state)` | WIRED |
| provider | central host | registered `oidcRedirectUri` (host mode) | WIRED |
| central-callback | tenant callback | `decideCentralRelay` → 303 with rebuilt origin, `external: [origin]` only | WIRED |
| central relay | `project_domains` | `hostProjects.resolve` → `project_for_host` (verified, non-archived) | WIRED |
| tenant callback | provider token endpoint | `oidcRedirectUri` identical to authorize's | WIRED |
| tenant callback | `identity-callback` / session | `invokeIdentityCallback(projectId)` → `verifyOtp` on `locals.supabase` | WIRED |
| deploy.yml | smoke gate / re-read | `needs.resolve.outputs.smoke_hosts` → `SMOKE_HOSTS` | WIRED |
| Admin forgot-password (central) | `account-access` | projectless writer `request-recovery` `app: 'admin'` → `serveDeploymentRecovery` | WIRED (E2E 6/6) |

### Behavioral Spot-Checks (run by the verifier)

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| State, relay, redirect URI, central/authorize/callback routes, host routes, resolution | `npx vitest run src/lib/server/auth src/routes/api/oidc src/lib/routes/hostRoutes.test.ts src/lib/server/project/resolution.test.ts` (apps/frontend) | 15 files, 531/531 | ✓ PASS |
| Probe, load check, resolver, deploy workflow, errexit | `npx vitest run --config infra/vitest.config.ts` (5 phase files) | 5 files, 569/569 | ✓ PASS |
| Smoke target, mock issuer, localhost resolution, host-mode wrapper | `npx vitest run --config tests/vitest.config.ts` (4 phase files) | 4 files, 268/268 | ✓ PASS |
| account-access deployment recovery | `npx vitest run supabase/functions/account-access` (apps/supabase) | 6 files, 574/574 | ✓ PASS |
| Load check self-test | `bash infra/scripts/load-check.sh --self-test` | cases=62 failed=0, exit 0 | ✓ PASS |
| Default suite unchanged; scratch projects collected | `npx playwright test --list ...` | 1199 / 9 / 6 | ✓ PASS |

Not re-run here (recorded in 272-16-SUMMARY): `yarn build`, full `yarn test:unit`, `lint:check`, `format:check`, the typechecks, `db:lint:sql`, pgTAP, the docs build. No E2E, `db:*` or stack command was run (shared stack).

### Probe Execution

No `scripts/*/tests/probe-*.sh` probes are declared by this phase. `infra/scripts/probe-hosted.mjs` is a hosted probe requiring credentials and a deployed target; its behaviour is covered by `probe-hosted.test.ts` (green above), and its hosted run is human item 2.

### Requirements Coverage

| Requirement | Source Plans | Status | Evidence |
|-------------|--------------|--------|----------|
| INFRA-04 central callback, signed browser-bound state, return host checked against `project_domains`, tenant exchanges and establishes session, central host a reserved name in the zone | 01-07, 15, 16 | ✓ SATISFIED | SC1-SC3. Cookie design decided: code exchange stays on the tenant host (S1 (b)), cookies remain host-only, browser binding proven by the other-browser E2E test |
| INFRA-05 probe, smoke and load check take a host list; multi-project load scenario | 11-14, 15, 16 | ✓ SATISFIED | SC4 |
| EDGE-01 (Phase 270; this phase lifts its Q8 narrowing) | 08-10 | ✓ SATISFIED | A project-less Admin recovery on the central host is served as the deployment in host mode only; refused in single mode |

No orphaned requirements: REQUIREMENTS.md maps INFRA-04 and INFRA-05 to Phase 272; plans' `requirements:` fields name only INFRA-04, INFRA-05 and EDGE-01.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| — | — | No `TBD`/`FIXME`/`XXX`/`TODO`/`HACK` added in the phase's non-planning diff | — | — |
| `oidcState.ts`, `centralRelay.ts`, `central-callback/+server.ts` | 2-3 | "See phase 272." | ℹ️ Info | The permitted bare reference form |
| `infra/scripts/probe/checks.mjs` | 191, 556 | Per-host `rows.read-whole` requires more than 1000 nominations | ⚠️ Warning (documented) | A small tenant FAILs this check under `--host`; `--check hosts.project` avoids it. Recorded as a follow-up in 272-16 and in human item 4 |
| `272-OPERATOR-ROUND.md` | 167-169 | "Answers applied" section left empty | ℹ️ Info | The applied answers are tabled in 272-16-SUMMARY § Operator round as applied; Q1-Q20 boxes unticked mean ★ by the file's own rule |

ℹ️ Info: The id_token's nonce is still not compared with the `oidc_nonce` cookie, and there is no PKCE (Q7 ★, recorded follow-up). Not part of INFRA-04's wording; the browser binding rests on the signed state equal to the host-only cookie.

ℹ️ Info: Phase 264 (the tenant zone Terraform) is unchecked in the ROADMAP; its Terraform for the central host (`central_host_label`, `DEPLOYMENT_HOSTS`, `ADMIN_ORIGIN`) is in the tree, and its applies are the operator's (human item 1).

### Human Verification Required

1. **Idura registration and hosted third-subdomain bank-ID sign-in** — after the 264 applies and the hosted push of `00046`, register `https://<central_host_label>.<tenant_zone>/api/oidc/central-callback` and sign in on a third staging subdomain; settles A6 (exact match) and A7 (state length).
2. **Hosted smoke over `smoke_hosts` and `probe-hosted.mjs --host`** — one host gate and one re-read per listed host; `hosts.project` PASS per host.
3. **Hosted multi-project load run** — two tenant bases, per-host lines.
4. **Operator review of reversible executor choices** — 272-16-SUMMARY § Pending operator review.

### Gaps Summary

No gaps. Bank-ID on a tenant host signs a browser-bound state for its own origin and project, names the one central `redirect_uri`, and the central host relays only a verified state whose bare origin is a verified `project_domains` host of the state's own project; the tenant re-verifies the state against its cookie, origin and project, exchanges with the same URI, registers in its project and sets the session on its own origin. Each relay check is shown refusing its case and passing when removed; each tenant check was planted out and seen red. A third project registered on its own subdomain with no change to the mock provider's URI list. The smoke gate, the deploy re-read, the hosted probe and the load check take host lists, and the load check runs a weighted multi-project scenario tagged per host. Nine scoped runs at `912168fd4`, `bank-auth` and `contestant-identity-provider` included, are green and not void. The full E2E run and the scratch specs' move into the canonical suite are deferred to Phase 274; the hosted proofs are operator hand-overs. Status is `human_needed` for those operator items and the review of executor choices.

---

_Verified: 2026-12-21T04:40:00Z_
_Verifier: Claude (gsd-verifier)_
