---
phase: 272-central-bank-id-callback-and-multi-host-probes
plan: 01
subsystem: frontend-auth
tags: [oidc, bank-id, state, jws, hkdf, host-mode, redirect-uri]
requires:
  - apps/frontend/src/lib/server/project/resolution.ts (ProjectResolutionConfig, DEPLOYMENT_HOSTS order kept)
  - jose 6.2.18, node:crypto hkdfSync
provides:
  - apps/frontend/src/lib/server/auth/oidcState.ts (signOidcState, verifyOidcState, OidcStateClaims, OidcStateVerification)
  - apps/frontend/src/lib/server/auth/oidcRedirectUri.ts (oidcRedirectUri({ resolution, url }))
  - centralHostOf(config) in resolution.ts
  - ROUTE.ContestantAppIdentityProviderCentralCallback = /api/oidc/central-callback
affects: [272-02, 272-03, 272-07]
tech-stack:
  added: []
  patterns:
    - "HS256 compact JWS keyed by an HKDF-SHA256 subkey of an existing secret (salt `openvaa`, info `oidc-state/v1`)"
    - "an expired authentic state is answered by verifying a second time with currentDate at the token's own iat"
key-files:
  created:
    - apps/frontend/src/lib/server/auth/oidcState.ts
    - apps/frontend/src/lib/server/auth/oidcState.test.ts
    - apps/frontend/src/lib/server/auth/oidcRedirectUri.ts
    - apps/frontend/src/lib/server/auth/oidcRedirectUri.test.ts
  modified:
    - apps/frontend/src/lib/server/project/resolution.ts
    - apps/frontend/src/lib/server/project/resolution.test.ts
    - apps/frontend/src/lib/routes/route.ts
decisions:
  - "A5: jose.jwtVerify with requiredClaims [v,o,p,f,iat,exp]; on JWTExpired with allowExpired, jwtVerify runs again with currentDate = the token's own iat, so the signature is re-checked and nothing unauthenticated is answered"
  - "The flow id is checked as exactly 22 base64url characters (stricter than 'non-empty f')"
  - "signOidcState also refuses claims that are not a bare http(s) origin and a canonical uuid (throws), so the signer can never mint a state the verifier would refuse"
  - "A state without exp is refused, with and without allowExpired"
  - "A8: adapter-node 6.0.5 defaults the protocol to https when PROTOCOL_HEADER is unset (handler.js:160-161); the frontend-service task sets HOST_HEADER=x-forwarded-host and no protocol header, so a host-mode request behind CloudFront has url.protocol https: and no port, and the redirect_uri is https://admin.<zone>/api/oidc/central-callback"
metrics:
  duration: ~25 min
  completed: 2026-12-20
  tasks: 2
  files: 7
---

# Phase 272 Plan 01: Signed OIDC state and the per-mode redirect_uri Summary

An HS256 OIDC `state` (`{ v: 1, o, p, f, iat, exp }`, 600 s) keyed by an HKDF subkey of `IDENTITY_CALLBACK_SERVER_SECRET`, with strict claim checks and an opt-in expired-but-authentic answer; `centralHostOf` (the first `DEPLOYMENT_HOSTS` entry) and `oidcRedirectUri`, which answers today's single-mode callback unchanged and the central host's `/api/oidc/central-callback` in host mode.

## Answers applied

No non-★ box is ticked anywhere in `272-OPERATOR-ROUND.md`, so no stop and no located change applies. Every plan runs at the ★.

| Item | Answer | Applied by |
|------|--------|-----------|
| S1 | ★ (b) tenant exchanges, central host is a stateless signed-state relay (operator, locked) | 272-01 (this plan), 02, 03, 07 |
| S2 | ★ Both: smoke gate + `deploy.yml` re-read, and `probe-hosted.mjs --host` (operator, locked) | 272-11, 12, 13 |
| S3 | ★ Fix the central Admin recovery in 272 (operator, locked) | 272-08, 09, 10 |
| O-1 | ★ 272 builds the host-mode E2E harness (operator, locked) | 272-05, 06 |
| Q1 | ★ compact JWS, HS256, `jose`, HKDF-SHA256 subkey of `IDENTITY_CALLBACK_SERVER_SECRET` | 272-01 Task 1 (done) |
| Q2 | ★ both modes sign the state | 272-03 |
| Q3 | ★ derived central callback (request scheme and port, first `DEPLOYMENT_HOSTS` entry, route path) | 272-01 Task 2 (done) |
| Q4 | ★ separate route `/api/oidc/central-callback`, class `central`, before the `/api/oidc` entry | 272-01 Task 2 (route constant, done), 272-02 |
| Q5 | ★ bare 400 / 503, no body, `no-store`; expired authentic state relayed | 272-02 (`allowExpired` exists for it) |
| Q6 | ★ opt-in `MOCK_OIDC_REDIRECT_URIS` | 272-04 |
| Q7 | ★ nonce comparison not in this phase | — (follow-up) |
| Q8 | ★ run-local `tenant_zone = 'localhost'` | 272-05 |
| Q9 | ★ `PLAYWRIGHT_FRONTEND_HOST_MODE=1`, `e2e.localhost`, `admin.localhost` | 272-05, 06 |
| Q10 | ★ smoke gate only on extra hosts | 272-11 |
| Q11 | ★ `smoke_hosts` in the deployment's tfvars entry | 272-12 |
| Q12 | ★ `project_for_host` plus per-host `rows.read-whole` | 272-13 |
| Q13 | ★ repeated `--journey`/`--base-url`, one scenario per journey | 272-14 |
| Q14 | ★ R-B deployment-scope recovery, migration `00046` | 272-08, 09, 10 |
| Q15 | ★ Admin App grant shapes only | 272-08 |
| Q16 | ★ deployment default texts | 272-09 |
| Q17 | ★ `scope: "deployment"`, no `project` | 272-09 |
| Q18 | ★ nine scoped closing runs, no full run | 272-16 |
| Q19 | ★ local proof only | 272-07, 15, 16 |
| Q20 | ★ operator touchpoints documented, never performed | 272-15, 16 |

## Tasks

| # | Task | Commit |
|---|------|--------|
| 1 | Operator round; the signed state | `309c44f8c` feat(272-01): a signed, expiring OIDC state |
| 2 | The central host and the redirect_uri per mode | `d9e70eda4` feat(272-01): the central host and the redirect_uri of a request |

## Red first, and the planted control

- **Task 1 red:** `oidcState.test.ts` failed to load (`Cannot find module './oidcState'`) before the module existed; 41 tests green after.
- **Task 1 planted control** (`jose.jwtVerify(...)` replaced by `payload = jose.decodeJwt(state)`, reverted with sed, the file byte-identical to the commit): 10 red —
  `a state with one signature character changed`, `a state whose header names \`none\`, with an empty signature`, `a state signed HS512 with the derived key`, `a state signed RS256`, `a state signed with another secret`, `a state signed with the raw secret as the key`, `an authentic state without an expiry`, `accepts the state at 599 seconds and refuses it at 601`, `answers an expired, authentic state as expired, with its claims, when expired states are allowed`, `still refuses a tampered expired state when expired states are allowed`. (The one-payload-character case stays green under the plant because the changed character breaks the payload's JSON, so decoding throws; the signature-character case is the one that shows the skipped check.)
- **Task 2 red:** `resolution.test.ts > centralHostOf > answers the first DEPLOYMENT_HOSTS entry` and `> answers the entry normalised` (`centralHostOf is not a function`); `oidcRedirectUri.test.ts` failed to load (`Cannot find module './oidcRedirectUri'`). Green after: 890 tests in `src/lib/server/auth`, `src/lib/server/project`, `src/lib/routes`.

## Gates

Before each commit: `yarn test:unit` exit 0, `yarn workspace @openvaa/frontend typecheck` 0 errors, `yarn typecheck` exit 0, `yarn lint:check` exit 0 (Task 2's first run flagged an unsorted import in `oidcRedirectUri.test.ts`; fixed with `eslint --fix` before the commit), `yarn format:check` exit 0. Baseline `yarn test:unit` at plan start: exit 0. `git grep PUBLIC_PROJECT_ID -- apps/frontend/src/lib/server/auth`: nothing. `git diff --stat 84b760437..HEAD` lists only the seven planned files.

E2E: none in this plan (no route, helper or function another project drives was changed; nothing calls the new modules yet).

## Assumptions settled

- **A5:** `jwtVerify` with `currentDate` does accept an expired authentic token. Used as: normal `jwtVerify`; on `JWTExpired` with `allowExpired`, a second `jwtVerify` with `currentDate` = the token's own `iat`. A tampered or wrongly keyed expired state is still refused (tested).
- **A7 (size, measured):** 259 characters for `http://e2e.localhost:5173`, 272 for `https://vaalikone.vaalit.example.fi`, 573 for a 253-character host.
- **A8:** see decisions above: `https:` with no port behind CloudFront.

## Deviations from Plan

**1. [Rule 1 - Bug in the plan's arithmetic] Size bound**
- **Found during:** Task 1
- **Issue:** the behaviour case "a state for a 253-character host and a uuid is under 400 characters" cannot hold: the origin alone base64url-encodes to about 350 characters, and the measured state is 573.
- **Fix:** the test asserts under 600 for the 253-character host and under 300 for a typical host (272 measured), and the sizes are recorded above for A7. If Idura limits `state` length below ~600, a long-host deployment would need the shorter claim form A7 names (flow id only, origin as host label); typical hosts are well inside the 250–300 range A7 assumed.
- **Files:** `apps/frontend/src/lib/server/auth/oidcState.test.ts`; commit `309c44f8c`.

Additional strictness beyond the plan (not deviations from intent): the signer refuses malformed claims, the flow id must be 22 base64url characters, a state without `exp` is refused.

## For the next plans

- 272-02 (relay): call `verifyOidcState(IDENTITY_CALLBACK_SERVER_SECRET, state, { allowExpired: true })`; `claims.origin` is guaranteed a bare http(s) origin (it equals `new URL(origin).origin`), still compare its protocol and port with the request's own (P8) and check the host against `DEPLOYMENT_HOSTS` and `project_for_host`.
- 272-03 (tenant): sign with `signOidcState(secret, { origin: url.origin, projectId })` — it throws when the secret is empty, so the authorize route must map that to its existing failure answer; use `oidcRedirectUri({ resolution, url })` in both the JAR and the token request. `projectResolution()` can be `unusable`; `oidcRedirectUri` takes only a usable config.
- `oidcRedirectUri` in single mode is byte-identical to today's `new URL(ROUTE.ContestantAppIdentityProviderCallback, url.origin).href`.

## Known Stubs

None. The new modules have no callers yet by design (272-02 and 272-03 wire them).

## Self-Check: PASSED
- FOUND: apps/frontend/src/lib/server/auth/oidcState.ts, oidcState.test.ts, oidcRedirectUri.ts, oidcRedirectUri.test.ts
- FOUND: commits 309c44f8c, d9e70eda4
