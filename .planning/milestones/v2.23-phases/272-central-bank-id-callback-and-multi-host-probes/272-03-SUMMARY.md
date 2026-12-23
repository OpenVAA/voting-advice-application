---
phase: 272-central-bank-id-callback-and-multi-host-probes
plan: 03
subsystem: frontend-auth
tags: [oidc, bank-id, state, host-mode, redirect-uri, tenant-callback]
requires:
  - apps/frontend/src/lib/server/auth/oidcState.ts (signOidcState, verifyOidcState, 272-01)
  - apps/frontend/src/lib/server/auth/oidcRedirectUri.ts (oidcRedirectUri, 272-01)
  - apps/frontend/src/lib/server/project/resolution.ts (projectResolution)
provides:
  - AuthorizeParams.state (the caller-signed state; the provider passes it through)
  - the authorize route signs the state and names oidcRedirectUri
  - the tenant callback checks the signed claims and redeems with oidcRedirectUri
affects: [272-04, 272-05, 272-06, 272-07, 272-15, 272-16]
tech-stack:
  added: []
  patterns:
    - "cookie == state binds the browser; the signed claims bind the tenant origin and the project"
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/api/utils/auth/providers/types.ts
    - apps/frontend/src/lib/api/utils/auth/providers/idura.ts
    - apps/frontend/src/lib/api/utils/auth/providers/idura.test.ts
    - apps/frontend/src/lib/api/utils/auth/providers/index.ts
    - apps/frontend/src/lib/api/utils/auth/providers/authorize-fail-closed.test.ts
    - apps/frontend/src/routes/api/oidc/authorize/+server.ts
    - apps/frontend/src/routes/api/oidc/authorize/server.test.ts
    - apps/frontend/src/routes/api/oidc/callback/+server.ts
    - apps/frontend/src/routes/api/oidc/callback/server.test.ts
decisions:
  - "An unset (empty or whitespace) IDENTITY_CALLBACK_SERVER_SECRET at the tenant callback is configuration_error, checked after the cookie equality and before any signature work or exchange, with the existing log line; not invalid_state (see Deviations 1)"
  - "An unusable project-resolution configuration: authorize answers the existing 500 (thrown inside the try); the callback answers configuration_error with a fixed log line, nothing exchanged"
  - "The Idura provider throws on an empty state rather than starting a flow nothing binds"
metrics:
  duration: ~45 min
  completed: 2026-12-21
  tasks: 2
  files: 9
---

# Phase 272 Plan 03: The tenant's signed state and registered callback Summary

The authorize step signs the OIDC `state` with `url.origin` and `locals.projectId`, puts that one string in both the JAR and the host-only `oidc_state` cookie, and names `oidcRedirectUri(...)` (the origin's own callback in `single` mode, `https://<central>/api/oidc/central-callback` in `host` mode); the callback keeps its order (provider error, missing code, cookie == state), then refuses as `invalid_state` any state that does not verify unexpired or names another origin or project, and redeems the code with the same `oidcRedirectUri(...)`.

## Answers applied

All ★; no non-★ box ticked in `272-OPERATOR-ROUND.md`. Q2 ★ (both modes sign the state) is what this plan applies; S1 ★ (tenant exchanges, central host relays).

## Tasks

| # | Task | Commit |
|---|------|--------|
| 1 | The provider takes the state; authorize signs it and names the redirect_uri per mode | `72b3761fc` feat(272-03): the authorize step signs its state and names the registered callback |
| 2 | The callback checks the signed claims and redeems with the registered URI | `a76bb4cff` feat(272-03): the tenant callback checks the signed state and redeems with the registered callback |

Other implementers of `getAuthorizeUrl` (the grep): only `iduraProvider`. Callers updated: the authorize route, `authorize-fail-closed.test.ts` (passes a state), the usage example in `providers/index.ts`.

## Red first, and the planted controls

- **Task 1 red (9):** `idura.test.ts` › puts the state its caller passes in the JAR and returns that same state; produces no state of its own (two calls, one state; only the nonce differs); refuses an empty state. `authorize/server.test.ts` › signs the state with the server secret for the request's origin and project; signs a sign-in's state the same way; answers 500 with an empty / a whitespace server secret, setting no cookie and building no URL; answers 500 … when the project-resolution configuration is unusable; host mode › names the central host's callback as the redirect, and signs the tenant's own origin and project. Green after: 101 in `providers` + `authorize`.
  - Pins that were already green (existing behaviour kept): the cookie equals the JAR's state with `FLOW_COOKIE_OPTIONS` and no `domain`; two requests get two states; host mode keeps the cookie host-only.
- **Task 1 plant:** the authorize `redirectUri` reverted to `new URL('/api/oidc/callback', url.origin).href` → 1 red (the host-mode central-callback case); reverted, file clean.
- **Task 2 red (8):** `callback/server.test.ts` › the signed state › another secret's signature; another tenant's origin (`https://t2.zone` state on a `https://t1.zone` request); another project; accepted at 599 s, refused at 601 s (fake `Date`); a state signed under the empty-string subkey; an empty server secret; host mode exchanges with `https://admin.zone/api/oidc/central-callback`; an unusable resolution. Green-already pins of the order: a missing cookie is `invalid_state` with `verifyOidcState` never called; a provider error with a bad state stays the provider error (`cancelled`).
- **Task 2 planted controls** (each line edit restored from a scratch copy, `git diff --quiet` on `+server.ts` after the commit):
  - origin check removed → 1 red: `refuses a state equal to the cookie that names another tenant's origin`
  - project check removed → 1 red: `refuses a state equal to the cookie that names another project`
  - signature check removed (`if (verified.ok && (…))`) → 3 red: another secret's signature; expired at 601 s; the empty-string-subkey state
  - exchange `redirectUri` reverted to `url.origin + url.pathname` → 1 red: the host-mode exchange case
- Existing cases kept: the three state-binding cases now use states signed in the test (`S1`, `S2`, both authentic, so "a state that differs" still tests the cookie binding); the case "exchanges the code for the callback on the origin it arrived on" is renamed to say single mode and uses a canonical uuid project (`'P'` cannot be signed). Every other existing case is unchanged apart from `'s-1'` → `S1`.

## Gates

- `yarn vitest run src/routes/api/oidc src/lib/server/auth src/lib/api/utils/auth`: 20 files, 592 green.
- `yarn workspace @openvaa/frontend typecheck`: 0 errors (after Task 1 and after Task 2).
- `yarn lint:check` exit 0; `yarn format:check` exit 0; `yarn test:unit` (DENO_CERT set) exit 0, 27/27 tasks.
- `git grep -n randomUUID -- …/providers/idura.ts`: the nonce (`:79`) and the token request's client-assertion `jti` (`:118`); no state generation.

## E2E

None in this plan, as planned. **Targeted run deferred to 272-16** for the single-mode projects `contestant-identity-provider` and `contestant-identity-provider-matrix` (and `bank-auth`, which drives the same authorize/callback routes); the host-mode round trip is 272-07's. Project test-count deltas against the last full run: 0 (no spec or fixture touched).

## Deviations from Plan

**1. [Rule 1 - plan conflict] An unset secret at the callback is `configuration_error`, not `invalid_state`**
- **Found during:** Task 2
- **Issue:** the plan's new case "the secret empty → `invalid_state`" contradicts two existing cases the plan also requires to stay green: `answers an unset server secret as configuration_error, invoking nothing and signing nobody in` and `logs an unset server secret as such` (exact log line). With the signature check alone, an empty secret refuses every state and those cases would turn into `invalid_state`.
- **Fix:** after the cookie equality and before any signature work, an empty or whitespace secret clears the flow cookies, logs the existing fixed line (`configuration_error (IDENTITY_CALLBACK_SERVER_SECRET unset on the frontend server)`) and redirects to `configuration_error`. Nothing is exchanged, so the security property the plan's case guards (a state signed under the empty-string subkey is never redeemed) holds; the case asserts exactly that. A separate case with the secret set shows the empty-subkey state is `invalid_state`. The operator sees the truthful misconfiguration code rather than "session expired".
- **Files:** `apps/frontend/src/routes/api/oidc/callback/+server.ts`, `server.test.ts`; commit `a76bb4cff`.

Beyond the plan (not deviations from intent): the Idura provider refuses an empty state; the callback answers an unusable resolution as `configuration_error` (the plan named only authorize's 500); a 599 s acceptance case sits beside the 601 s refusal.

## Decisions for operator review

- Deviation 1 (`configuration_error` for an unset secret at the callback). If the operator prefers `invalid_state` there, delete the pre-check and change the two existing cases.

## For the next plans

- **272-04 (mock):** the JAR's `state` is now a ~260-character compact JWS; the mock must echo it byte-for-byte (it already does). The token request's `redirect_uri` equals the JAR's in both modes, so `MOCK_OIDC_REDIRECT_URIS` can compare exactly.
- **272-05/06 (harness):** the authorize step now answers 500 when the frontend server has no `IDENTITY_CALLBACK_SERVER_SECRET` (it used to start the flow and fail only at `identity-callback`). The host-mode server must have it, and the same value as the central host, since the relay verifies the same state.
- **272-07 (host-mode round trip):** expected exchange `redirect_uri` is `http://admin.localhost:5173/api/oidc/central-callback`; the tenant callback refuses a state whose `o` is not exactly `url.origin` (scheme and port included) — `http://e2e.localhost:5173`. An expired relayed state lands on `invalid_state` on the tenant's localized error screen.
- **272-15 (docs):** the callback's order is now: provider error → missing code → cookie == state → secret set (`configuration_error`) → signature / origin / project (`invalid_state`) → exchange with `oidcRedirectUri`. `tests/IDURA-TEST-RUNBOOK.md:372` still describes the cookie check correctly; it may add that the state is signed.
- **272-16 (close):** run `contestant-identity-provider`, `contestant-identity-provider-matrix` and `bank-auth` (the last drives the same routes). Any of them red on `invalid_state` or a 500 from `/api/oidc/authorize` points first at the dev server's `IDENTITY_CALLBACK_SERVER_SECRET` (the wrapper sets it) and at `PUBLIC_PROJECT_ID` being canonical lower-case (the state's `p` is compared with `locals.projectId` exactly). No CLAUDE.md text needed from this plan beyond 272-15's Auth sentence (the state is signed in both modes).

## Threat model

T-272-09 (cookie == state kept first, its tests kept), T-272-10 (origin and project checks, planted removals red), T-272-11 (`oidcRedirectUri` at both ends; the host-mode exchange case and its plant), T-272-12 (cookie options unchanged, no `domain`, asserted) mitigated as registered. No new surface.

## Known Stubs

None.

## Self-Check: PASSED
- FOUND: all nine modified files
- FOUND: commits 72b3761fc, a76bb4cff
