---
phase: 272
slug: central-bank-id-callback-and-multi-host-probes
status: planned
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-20
---

# Phase 272 — Validation Strategy

> Per-phase validation contract. Source: `272-RESEARCH.md` § Validation Architecture and § Test strategy, brought in line with plans 272-01 to 272-16 and `272-OPERATOR-ROUND.md` (S1, S2, S3, O-1 answered by the operator on 2026-12-20; every other item at ★).

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (frontend: state, redirect URI, relay, routes, provider, adapter and writer; tests utilities: mock issuer, localhost resolution, mailed-link origins, deployed gate; infra: resolver, workflow, probe, load check; `apps/supabase` function units), pgTAP, Terraform tests (pinned 1.17.2), the load check's `--self-test`, Playwright through `tests/scripts/e2e-run.sh` |
| **Quick run command** | `cd apps/frontend && npx vitest run src/routes/api/oidc src/lib/server/auth src/lib/routes/hostRoutes.test.ts src/lib/server/project` |
| **Full unit command** | `yarn test:unit` (includes `test:unit:tests` and `test:unit:infra`): fully green, no known or inherited failure |
| **Database** | migration `00046_central_admin_recovery.sql` (the phase's one), pgTAP `99a-central-admin-recovery.test.sql`; `yarn db:lint:sql` |
| **Guards** | `yarn lint:check` (cookie names, project-scoped queries, the eslint `locals.supabase` allow-list unchanged), `yarn format:check` |
| **Phase start** | `2b0fb8252` |
| **Estimated runtime** | quick ~10 s; `yarn test:unit` several minutes; each scratch run a few minutes; the `contestant-identity-provider` closing runs pull their setup chain and are long (P13); no full run in this phase |

## Sampling Rate

- **After every task commit:** the quick run (frontend tasks) or the touched workspace's unit command; `yarn test:unit` before each commit.
- **After every plan wave:** `yarn test:unit`, typecheck, lint, format.
- **Before `/gsd:verify-work`:** 272-16's gates and nine scoped runs green.
- **Max feedback latency:** quick run under 30 s.

## Requirement → check map

| Req | Criterion | Check | Type | Negative control | Plan |
|---|---|---|---|---|---|
| INFRA-04 | SC1 | `signOidcState`/`verifyOidcState`: HS256 pinned, HKDF subkey, claim shapes, 600 s expiry, `allowExpired`; an empty or whitespace secret fails closed (sign throws, verify refuses, the central route 404) | unit `oidcState.test.ts`, `central-callback/server.test.ts` | planted signature-skip verify → tamper and wrong-key cases red | 01 |
| INFRA-04 | SC1 | `oidcRedirectUri`: single = today's URI; host = `<scheme>//<first DEPLOYMENT_HOSTS><:port>/api/oidc/central-callback` | unit | — | 01 |
| INFRA-04 | SC1 | `/api/oidc/central-callback` is a `central` route; other OIDC routes stay `tenant` | unit `hostRoutes.test.ts` | entry moved after `/api/oidc` → red | 02 |
| INFRA-04 | SC1, SC2 | the relay: signature, origin shape, not a deployment host, host lookup, host project; 303 with `code`/`state`/`error` only; 404 outside host mode and off deployment hosts | unit `centralRelay.test.ts`, `central-callback/server.test.ts` | **in-suite:** each check removed with the remaining checks passing: four relay, `host-lookup` off answers `host-project`'s 400 instead of 503; each of the five checks removed from the check list → its refusal case relays (SC2 "each check seen failing when disabled", the roadmap's open-redirect control) | 02 |
| INFRA-04 | SC1 | authorize signs the state with origin and project, cookie = JAR state, host-only; `redirect_uri` per mode | unit `authorize/server.test.ts`, `idura.test.ts` | — | 03 |
| INFRA-04 | SC1, SC2 | callback: cookie == state first, then signature, origin, project → `invalid_state`, nothing exchanged; exchange with the registered URI | unit `callback/server.test.ts` | each new check removed → its case red | 03 |
| INFRA-04 | SC3 | the mock registers URIs: unlisted `redirect_uri` refused at authorize; mismatched `redirect_uri` refused at the token step; unset = unchanged | unit `mockOidcIssuer.test.ts` | — | 04 |
| INFRA-04 | harness | the wrapper's host mode: setup, mapping, restore; refusals of bad flag combinations | dry setup on the local stack (psql answers recorded) | `admin` label refused (OV102) | 05 |
| INFRA-04 | harness | guard, scratch projects, tenant/central origins, Node-side `*.localhost` resolution that replaces the env-proxy dispatcher (proven with `NODE_USE_ENV_PROXY=1`), `.localhost` in Playwright's `NO_PROXY`; each scratch project's `--list` closure within its ceiling | unit `localhostResolution.test.ts`, `mailedLink.test.ts`; default `--list` 1199 | guard refuses the flag without `--project` | 06 |
| INFRA-04 | harness | test (0): tenant serves the suite project, central host 404 on `/` and serves `/admin/login`, bare `localhost` 404, Secure `oidc_state` kept on `e2e.localhost` (A1) | scratch E2E `scratch-central-bank-id` | planted single-mode spawn → red run `272-06-host-mode-red` | 06 |
| INFRA-04 | SC1, SC3 | registration and sign-in round trips through the central host; session only on the tenant; a third project mid-spec registers with the mock's URI list unchanged | scratch E2E `scratch-central-bank-id` | R1: authorize naming the tenant's own callback → round trips red (`272-07-central-bank-id-red-1`) | 07 |
| INFRA-04 | SC2 | a validly signed state naming an unmapped host → 400, no `Location`; a tampered state → 400; another browser's code and state → tenant `invalid_state`, nothing registered | scratch E2E `scratch-central-bank-id` | R2: host-project check and cookie binding removed → (4) and (6) red (`272-07-central-bank-id-red-2`) | 07 |
| INFRA-04 | single mode unchanged | the existing identity-provider projects on the tip | E2E existing | — | 16 |
| EDGE-01 (270 Q8) | narrowing lifted | `admin_recovery_link_request`, `admin_recovery_link_release`, `access_caller_take_central`: eligibility shapes, slots, caller limit, definer and grants | pgTAP `99a-` | red before the functions exist | 08 |
| EDGE-01 | narrowing lifted | contract's project-less admin recovery; the central issuer (link on `ADMIN_ORIGIN`, defaults, release on failure, no address in logs); host-mode-only branch | unit (`apps/supabase`), Deno typecheck; local single-mode post → 400 | — | 09 |
| EDGE-01 | narrowing lifted | the projectless writer sends only the Admin recovery without `project_id` | unit `supabaseDataWriter.test.ts`, `supabaseAdapter.test.ts` | — | 10 |
| EDGE-01 | narrowing lifted | on `admin.localhost` forgot-password → one mail on the central origin → `/admin/password-reset` → signed in; a candidate-only address gets nothing | scratch E2E `scratch-central-recovery` (both host-mode flags) | red before the writer change (`272-10-central-recovery-red`) | 10 |
| INFRA-05 | SC4 | `SMOKE_HOSTS` admitted only inside the committed zone or the public origin; per-host build, origin, `project_for_host` checks; central host 404 on `/`; unset = today's gate | unit `deployedTarget.test.ts` (+ `deployedSmokeGuards` unchanged) | — | 11 |
| INFRA-05 | SC4 | optional `smoke_hosts` in the map; resolver's `smoke_hosts=` line; `deploy.yml` passes `SMOKE_HOSTS` and re-reads each host | Terraform test, unit `resolve-deployment.test.ts`, `deploy-workflow.test.ts` | — | 12 |
| INFRA-05 | SC4 | `probe-hosted.mjs --host`: per-host `project_for_host` and `rows.read-whole`, paste-safe lines; unset = today's output | unit `probe-hosted.test.ts` | — | 13 |
| INFRA-05 | SC4 | load check: repeated journeys/bases, weights, `*.localhost` bases with `--add-host`, refusals, one scenario per journey, per-host lines | unit `load-check.test.ts`, `--self-test` | refusal self-test cases | 14 |
| INFRA-05 | SC4 | the multi-project scenario run once locally against two tenants | local dry run (Docker) | — | 14 |
| all | close | gates; `yarn db:reset`; canonical listed counts unchanged (1199); nine scoped runs green, cheapest first; stack restored; ROADMAP SC4 note | E2E (scoped) | — | 16 |

## E2E runs (operator E2E policy, 2026-12-18)

The full suite runs only at milestone completion (Phase 274), where new features' tests join the canonical suite. In this phase: throwaway scoped specs under `tests/tests/specs/_scratch/` (collected only under `PLAYWRIGHT_FRONTEND_HOST_MODE`, refused without `--project`, no `tests/README.md` inventory row, no `E2E-EXPECTED.json` entry), each seen red then green; at the close, those specs on the tip plus the existing projects the changes drive. **Both scratch specs are to be integrated into the canonical suite at milestone close (Phase 274)**, as opt-in projects (they need host mode).

Expected default count: `cd tests && npx playwright test --list --grep-invert @probe` → 1199, every project equal to `.planning/workstreams/multi-tenant/restack/E2E-EXPECTED.json`, no `scratch-` project. `E2E-EXPECTED.json` is unchanged by this phase; 272's canonical delta is 0. The last full run stays `tests/e2e-runs/270.1-full-4`, but neither it nor `tests/e2e-runs/270-full-edge-host` is on this host (checked at planning), so the close compares titles with `npx playwright test --list --project <p>` on the phase start `2b0fb8252` (a worktree) and on the tip, and counts with `E2E-EXPECTED.json` (as 271's close did). The scratch projects depend on `data-setup-base` alone; their `--list` closures are at most 10 (`scratch-central-bank-id`) and 8 (`scratch-central-recovery`), only `data-setup-base`, `data-teardown-base` and the project listed. Closures below were measured with `--list` on `af14e34de`.

| Run | Command | Expected | Baseline |
|---|---|---|---|
| `272-06-host-mode-red` | `FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/272-06-host-mode-red --no-db-reset --no-watch --project scratch-central-bank-id` with the single-mode spawn plant | test (0) red by name | — |
| `272-06-host-mode` | same, plant reverted | green, `frontend_mode=host` | first of its kind |
| `272-07-central-bank-id-red-1` | same project, authorize naming the tenant's own callback | (1)(2)(3)(5)(6) red, (0)(4) green, none did not run (independent tests, no `describe.serial`) | — |
| `272-07-central-bank-id-red-2` (or `-red-2a`/`-red-2b`) | same project, host-project check and cookie binding removed (together, or one each) | (4)(6) red, the rest green, none did not run | — |
| `272-07-central-bank-id` | same project, plants reverted | N green | `272-06-host-mode` (+ tests 1–6) |
| `272-10-central-recovery-red` | `FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1 PLAYWRIGHT_EDGE_HOST_MODE=1 … --project scratch-central-recovery`, before the writer change | (1)(2) red, (0)(3) green, none did not run | — |
| `272-10-central-recovery` | same, after the writer change | N green, `frontend_mode=host`, `edge_mode=host` | first of its kind |
| `272-close-edge-host` (1) | `FRONTEND_PORT=5173 PLAYWRIGHT_EDGE_HOST_MODE=1 … --project edge-host-mode` | 6 tests, 1 file, all green | titles: `--list` at `2b0fb8252` |
| `272-close-contestant-password-recovery` (2) | `… --project contestant-password-recovery` | 8 tests, 3 files, all green, `frontend_mode=single` | `--list` at `2b0fb8252`; counts `E2E-EXPECTED.json` |
| `272-close-central-recovery` (3) | as `272-10-central-recovery`, on the tip | N ≤ 8 green | `272-10-central-recovery` |
| `272-close-central-bank-id` (4) | as `272-07-central-bank-id`, on the tip after 272-15 | N ≤ 10 green | `272-07-central-bank-id` |
| `272-close-invitation-landing` (5) | `… --project invitation-landing` | 13 tests, 3 files, all green | as (2) |
| `272-close-bank-auth` (6) | `… --project bank-auth` | 16 tests, 3 files, all green; run because it imports the changed mock issuer and SC4 names it | as (2) |
| `272-close-invitation-contract` (7) | `… --project invitation-contract` | 18 tests, 3 files, all green | as (2) |
| `272-close-admin-account-flows` (8) | `… --project admin-account-flows` | 27 tests, 4 files, all green | as (2) |
| `272-close-idp-matrix` (9) | `… --project contestant-identity-provider-matrix` | 1054 tests, 146 files, all green; contains `contestant-identity-provider` (1040), both checked by project name | as (2) |
| full suite | not run in this phase | — | Phase 274, judged against `270.1-full-4` with the milestone's summed deltas (272's canonical delta 0) |

## Wave 0 Requirements

- [ ] `apps/frontend/src/lib/server/auth/oidcState.test.ts` — 272-01
- [ ] `apps/frontend/src/lib/server/auth/oidcRedirectUri.test.ts` — 272-01
- [ ] `apps/frontend/src/lib/server/auth/centralRelay.test.ts`, `routes/api/oidc/central-callback/server.test.ts` — 272-02
- [ ] the mock issuer's registered-URI cases — 272-04
- [ ] `tests/tests/utils/localhostResolution.test.ts` and the scratch spec's opt-in project — 272-06
- [ ] `apps/supabase/supabase/tests/database/99a-central-admin-recovery.test.sql` — 272-08
- [ ] `apps/supabase/supabase/functions/account-access/centralRecovery.test.ts` — 272-09
- [ ] `tests/tests/specs/_scratch/central-recovery.scratch.spec.ts` — 272-10

Each is written by the task that needs it, red first.

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| The Idura client accepts the central `redirect_uri` and matches it exactly (A6), and a ~300-character `state` (A7) | INFRA-04 SC1, SC3 | provider dashboard and a real bank ID; operator touchpoint | register the URI (guide § Bank-ID sign-in in host mode), then sign in by bank ID on a third staging subdomain after the 264 applies |
| A hosted smoke run and probe over a host list; a hosted multi-project load run | INFRA-05 SC4 | needs a deployed host-mode stack | set `smoke_hosts`, deploy; `probe-hosted.mjs --host …`; `load-check.sh` with two journeys and confirms |

## Assumptions to settle in execution

| Id | Assumption | Settled by | Fallback |
|---|---|---|---|
| A1 | Chromium keeps a `Secure` cookie set on `http://e2e.localhost:5173` | 272-06 test (0) | hand back: relaxing `secure` in dev is a product change for the operator |
| A2 | Node resolves `*.localhost` | **false at planning** (`getent` exit 2, `dns.lookup` `ENOTFOUND`) | 272-06's `localhostResolution.ts`, installed only under the flag; it replaces the env-proxy agent (`NODE_USE_ENV_PROXY=1`, `NO_PROXY` without `.localhost`), and 272-05 adds `.localhost` to Playwright's `NO_PROXY` as a second layer |
| A3 | Docker `--add-host <label>.localhost:host-gateway` lets k6 reach the host-mode dev server | 272-14 Task 3, judged only with the dev server bound to `0.0.0.0` (the load-check README's Linux rule) | a `Host` header per request with `host.docker.internal` as the connection target |
| A4 | The existing preflight passes in host mode when the wrapper maps the suite's tenant host first | 272-06 green run | hand back to coordinate with Phase 273 |
| A5 | `jose.jwtVerify` with `currentDate` accepts an expired authentic state | 272-01 Task 1 | `compactVerify` plus a manual `exp` check |
| A6 | Idura matches `redirect_uri` exactly at authorize and token | operator's registration and a staging sign-in | none needed for the design |
| A7 | Idura accepts a ~300-character `state` | 272-01 records the length; staging sign-in | shorten the claims (flow id only, host label) |
| A8 | adapter-node gives `url.protocol` `https:` with neither `ORIGIN` nor `PROTOCOL_HEADER` (host mode behind CloudFront) | 272-01 Task 2 (source read) | set `PROTOCOL_HEADER` in the frontend-service module (a module change, recorded for the operator) |

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or a recorded dry run
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 30 s for the quick run
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending execution
