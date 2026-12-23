---
phase: 272-central-bank-id-callback-and-multi-host-probes
plan: 16
subsystem: phase close
tags: [oidc, bank-id, central-callback, multi-host, close, infra-04, infra-05]
requires: [272-01, 272-02, 272-03, 272-04, 272-05, 272-06, 272-07, 272-08, 272-09, 272-10, 272-11, 272-12, 272-13, 272-14, 272-15]
provides:
  - "Phase 272 closed on nine green scoped runs; INFRA-04 and INFRA-05 complete; EDGE-01's Q8 narrowing lifted"
affects: [273, 274]
key-files:
  modified:
    - CLAUDE.md
    - .planning/workstreams/multi-tenant/REQUIREMENTS.md
    - .planning/workstreams/multi-tenant/ROADMAP.md
    - .planning/workstreams/multi-tenant/STATE.md
decisions:
  - "Phase start 2b0fb8252 is an ancestor of the tip; no rebase during the phase"
  - "Titles compared base-vs-tip with --list (an extraction of the base's tests/, apps/frontend, instance, packages/app-shared/src and two apps/supabase files inside the repository, removed after): the only non-scratch spec/config change is tests/playwright.config.ts"
  - "CLAUDE.md: four of 272-15's five proposed passages applied by the orchestrator (912168fd4); the optional Deployment passage was not applied"
  - "No full run (operator E2E policy 2026-12-18): the last full run is still tests/e2e-runs/270.1-full-4, 1199/1199"
metrics:
  completed: 2026-12-21
---

# Phase 272 Plan 16: Phase close

Phase 272 is closed on the tip `912168fd4` (this records commit on top), by gates, pgTAP and nine green scoped runs. No full run was made (operator E2E policy, 2026-12-18). The last full run is still `tests/e2e-runs/270.1-full-4`, 1199/1199.

## Baseline

- Phase start `2b0fb8252`, an ancestor of HEAD. 49 commits since: 26 code/test commits, the rest plan SUMMARYs and docs.
- The only migration added is `00046_central_admin_recovery.sql`. No migration was renumbered.
- Neither `identity-callback` nor `functions/_shared/` changed. `instance/` holds only its README. The deployment map changed only by the `smoke_hosts` key (272-12).
- Sibling branches: `feat/admin-content-editing` goes up to migration 00037 and pgTAP 84, and `feat/voter-production-readiness` up to 00035 and pgTAP 79. Neither collides with 00046 or pgTAP `99a`.

## Gates (on `912168fd4`)

All of these exited 0:
- `yarn db:reset`
- build (14/14 tasks)
- `test:unit` (27/27)
- `lint:check`, `format:check`
- `typecheck`, the frontend typecheck, `typecheck:tests`
- `db:lint:sql`
- `load-check.sh --self-test`
- the docs build

pgTAP passed: 108 files, 5156 tests.

## Listing and titles

- **Default listing** (`--list --grep-invert @probe`): 1199 tests in 167 files. All 148 projects equal `restack/E2E-EXPECTED.json`, and no scratch project appears. `E2E-EXPECTED.json` is unchanged since `2b0fb8252`.
- **Scratch projects** (opt-in, host mode): `scratch-central-bank-id` lists 9 tests in 3 files. `scratch-central-recovery` (both host-mode flags) lists 6 tests in 3 files.
- **Titles, base vs tip** (`tmp/272-16-list/`): equal for these projects, so the canonical delta is 0:

| Project | Listed tests | Own count in `E2E-EXPECTED.json` |
|---|---|---|
| `contestant-password-recovery` | 8 | 6 |
| `invitation-landing` | 13 | 11 |
| `bank-auth` | 16 | 14 |
| `invitation-contract` | 18 | 16 |
| `admin-account-flows` | 27 | 25 |
| `contestant-identity-provider-matrix` | 1054 | 14 (`contestant-identity-provider`: 34) |
| `edge-host-mode` | 6 | no entry |

## Closing runs (all at `912168fd4`)

Every run exited 0, none was void, and none had a failed or did-not-run test. After every run the database showed `tenant_zone` NULL, 0 `localhost` subdomain hosts and 0 test helpers.

| Run dir (`tests/e2e-runs/`) | Project | Result | Posture |
|---|---|---|---|
| `272-close-edge-host` | `edge-host-mode` | 6 passed | edge host, frontend single |
| `272-close-contestant-password-recovery` | `contestant-password-recovery` | 8 passed | single |
| `272-close-central-recovery` | `scratch-central-recovery` | 6 passed (N=6) | edge host, frontend host |
| `272-close-central-bank-id` | `scratch-central-bank-id` | 9 passed (N=9) | edge single, frontend host |
| `272-close-invitation-landing` | `invitation-landing` | 13 passed | single |
| `272-close-bank-auth` | `bank-auth` | 16 passed | single |
| `272-close-invitation-contract` | `invitation-contract` | 18 passed | single |
| `272-close-admin-account-flows` | `admin-account-flows` | 27 passed | single |
| `272-close-idp-matrix` | `contestant-identity-provider-matrix` | 1054 passed (1.1 h); `contestant-identity-provider` 34/34 and the matrix 14/14 inside it | single |

Earlier in the phase, after the riskiest plans: `272-03-bank-auth` 16/16 and `272-09-admin-account-flows` 27/27.

## Operator round as applied

| Question | Answer | Applied in |
|---|---|---|
| S1 | (b) The code exchange stays on the tenant host; the central host is a signed-state relay. INFRA-04 bullet 2 and SC1 reworded. | 272-01..03 |
| S2 | Both: the smoke gate and `deploy.yml`'s re-read take a host list (`SMOKE_HOSTS`, `smoke_hosts`), and `probe-hosted.mjs` takes `--host`. | 272-11..13 |
| S3 | The 270 Q8 gap is fixed here: a project-less Admin App recovery on the central host is served as the deployment. | 272-08..10 |
| O-1 | 272 builds the host-mode harness. | 272-05, 272-06 |

## Assumptions as found

| Id | Assumption | Outcome |
|---|---|---|
| A1 | `Secure` cookies work on `http://e2e.localhost` | True. Chromium kept the host-only `oidc_state`, so no product change was needed (272-06/07). |
| A2 | Node resolves `*.localhost` | False, as predicted. Fixed by `localhostResolution.ts`, which delegates through undici with a `Host` header (272-06). |
| A3 | Docker `--add-host <label>.localhost:host-gateway` lets k6 reach a host-mode server | Holds (272-14). |
| A4 | The preflight passes on the mapped tenant host | True (272-06). |
| A5 | `jwtVerify` with `currentDate` accepts an expired but authentic state | True. A unit test re-checks the signature (272-01). |
| A6 | Idura matches `redirect_uri` exactly | Not settled here; the operator's registration and a staging run settle it. |
| A7 | Idura accepts the state's length | Measured: 259–272 characters for typical hosts, 573 for a 253-character host. Not settled against Idura. |
| A8 | adapter-node's default protocol | adapter-node defaults to `https` with no `PROTOCOL_HEADER`, so the central origin is `https:` with no port behind CloudFront (272-01). |

## Hand-overs

- **To 273:**
  - It builds on the host-mode harness: `PLAYWRIGHT_FRONTEND_HOST_MODE`, the run-local `tenant_zone = 'localhost'`, `test_project_subdomain_set`, Node-side `*.localhost` resolution and `centralOriginFromEnv`. 273 adds the host-mode preflight assertions and the two-project spec.
  - The central Admin App link now opens end to end (272-10's layout fix for projectless `constituencyData`).
- **To 274:**
  - `scratch-central-bank-id` and `scratch-central-recovery` join the canonical suite. Each leaves `_scratch/` and gets an inventory row. Its `E2E-EXPECTED.json` treatment must be decided; both are opt-in because they need host mode.
  - 272's canonical delta is 0.
  - The guide's central-callback text needs checking.
- **To the operator:**
  - Register `https://<central_host_label>.<tenant_zone>/api/oidc/central-callback` with Idura.
  - The 264 applies.
  - The hosted push of `00046`.
  - Optional `smoke_hosts`.
  - A hosted bank-ID sign-in on a third subdomain (SC3's hosted proof, Q19).
  - A hosted multi-project load run.
  - A non-default central label goes first in `BOOTSTRAP_RESERVED_SUBDOMAINS`.
- **Follow-ups:**
  - Nonce comparison and PKCE on the tenant callback.
  - Relax `probe-hosted.mjs`'s per-host `rows.read-whole` threshold (more than 1000 rows), which fails small tenants.
  - Wire `--host` into `deploy.yml`'s probe step.

## Pending operator review (reversible executor choices)

- **272-02:** The relay's log fields; its 404 refusals are not logged.
- **272-03:** An empty `IDENTITY_CALLBACK_SERVER_SECRET` gives `configuration_error` on the callback and 500 on authorize, not `invalid_state`.
- **272-05:** Teardown removes the subdomain hosts only; cleanup also runs at the start of every run.
- **272-06:** Node-side resolution goes through an undici delegation with `NO_PROXY`; there is no `E2E_CENTRAL_ORIGIN` override.
- **272-07:** Test (3) stops at the address view; (6) uses registration; (4) has a positive control.
- **272-08:** The release does not return the day slot; the grant check is inline.
- **272-09:** The wording of the recovery mail; the `project_id` key rule; the accepted daily-budget denial of service.
- **272-10:** The layout hydration fix (`constituencyData: { groups: [], constituencies: [] }`); a witness check instead of a wait.
- **272-11:**
  - The zone source and the central label default `admin`.
  - The public-host check and a stricter origin.
  - Hardening choices.
- **272-12:** The order of the resolver's lines; the reason `bad_smoke_hosts`; the re-read always runs.
- **272-13:**
  - The host rules differ from those of the smoke run.
  - Two new usage errors.
  - Both `apikey` and Bearer headers are sent.
  - The more-than-1000-rows threshold fails small tenants, documented as a limitation.
- **272-14:** The scenario shape (one constant-arrival-rate scenario per journey and step); mixed bases.
- **272-15:** The fix to the stale "is refused" on the edge-functions page.
