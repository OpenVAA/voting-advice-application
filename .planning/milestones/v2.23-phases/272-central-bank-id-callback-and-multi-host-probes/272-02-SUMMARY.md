---
phase: 272-central-bank-id-callback-and-multi-host-probes
plan: 02
subsystem: frontend-auth
tags: [oidc, bank-id, host-mode, relay, open-redirect]
requires:
  - apps/frontend/src/lib/server/auth/oidcState.ts (verifyOidcState with allowExpired, 272-01)
  - ROUTE.ContestantAppIdentityProviderCentralCallback (272-01)
  - apps/frontend/src/lib/server/project/hostProjectMemo.ts (hostProjects.resolve)
provides:
  - apps/frontend/src/lib/server/auth/centralRelay.ts (decideCentralRelay, CENTRAL_RELAY_CHECKS, CentralRelayInput, CentralRelayDecision, CentralRelayCheckName)
  - GET /api/oidc/central-callback (class central)
  - refuse(400)
affects: [272-03, 272-07, 272-15, 272-16]
tech-stack:
  added: []
  patterns:
    - "a security decision as a list of named checks passed as a parameter, so the suite can remove each one and show it is the one that refuses its case"
    - "SvelteKit 3 external redirect with a one-origin allowlist (`{ external: [origin] }`) after the target has been checked"
key-files:
  created:
    - apps/frontend/src/lib/server/auth/centralRelay.ts
    - apps/frontend/src/lib/server/auth/centralRelay.test.ts
    - apps/frontend/src/routes/api/oidc/central-callback/+server.ts
    - apps/frontend/src/routes/api/oidc/central-callback/server.test.ts
  modified:
    - apps/frontend/src/lib/routes/hostRoutes.ts
    - apps/frontend/src/lib/routes/hostRoutes.test.ts
    - apps/frontend/src/lib/server/http/refuse.ts
decisions:
  - "Log fields: `host` is always the request's own (central) host, `returnHost` the tenant host once the state's origin parsed, `project` the state's once it verified; relay at info, refusal at warn with `reason` and `status`"
  - "With the signature check removed, the decision reads the state's `o` and `p` unverified with jose.decodeJwt (only reachable from the tests' check list); an undecodable state still refuses as `signature`, and an unparseable origin still refuses as `origin-shape` whatever the list, since there is nothing to relay to"
  - "The route redirects with `redirect(303, location, { external: [<that origin>] })`: SvelteKit 3 refuses an external redirect without it"
  - "No log line for the 404 gate (single mode, non-deployment host, no secret): those are not relay decisions"
metrics:
  duration: ~30 min
  completed: 2026-12-21
  tasks: 2
  files: 7
---

# Phase 272 Plan 02: The central relay Summary

`GET /api/oidc/central-callback`, a `central`-class route that, in `host` mode on a deployment host with the server secret set, verifies the signed state (expired authentic states included), checks the return origin's shape against the request's own scheme and port, refuses deployment hosts and any host `project_for_host` does not answer with the state's project, and 303s to `<tenant origin>/api/oidc/callback` with only `code`, `state` and `error`; every refusal is a bare, uncached 400 (503 for an unreadable lookup).

## Answers applied

All ★ (no non-★ box ticked). Q4 ★: separate route, class `central`, entry before `/api/oidc`. Q5 ★: bare 400/503, no body, `no-store`; expired authentic state relayed (`allowExpired: true`).

## Tasks

| # | Task | Commit |
|---|------|--------|
| 1 | The central route class | `f7c0c2075` feat(272-02): the central callback is a central-host route |
| 2 | The relay decision and the route | `14c08947c` feat(272-02): the central callback relays a signed state to its verified tenant host |

## Red first, and the controls

- **Task 1 red:** `hostRoutes.test.ts > /api/oidc/central-callback is central` failed before the entry existed (29 green, 1 red). Green after (30).
- **Task 1 order control:** the new entry moved after `{ routeId: '/api/oidc', below: true }` → `× /api/oidc/central-callback is central` (1 red); reverted from a scratch copy; `src/lib/routes` + `src/lib/server/project` 145 green, `projectResolutionHandle` tests unchanged.
- **Task 2 red:** both suites failed to load (`Cannot find module './centralRelay'`, `Cannot find module .../central-callback/+server`) before the modules existed. First green run then caught a real defect: SvelteKit 3's `redirect_external_not_allowed` (fixed with the one-origin allowlist).
- **In-suite negative controls (permanent, D-07):** `centralRelay.test.ts` › "with one check removed, the case that check refuses" runs every refusal with `CENTRAL_RELAY_CHECKS.filter(...)` minus that check: `signature` off → relays on the decoded claims of a state signed with another secret; `origin-shape` off → relays to `https://t1.zone:8443/...`; `not-deployment-host` off → relays to `https://admin.zone/...`; `host-project` off → relays for another project and for null; `host-lookup` off → 400 `host-project` instead of 503 (the redirect stays closed).
- **Planted skips (one at a time, `enabled.delete('<check>')` in the module, reverted from a scratch copy):** signature 2 red; origin-shape 10 red; not-deployment-host 4 red; host-lookup 3 red; host-project 6 red — in each case the refusal tests of that check in both suites, plus the in-suite control whose first assertion (the full list refuses) then fails.

## Gates

`yarn vitest run src/lib/server/auth src/routes/api/oidc src/lib/server/http src/lib/routes` 1009 green; `yarn workspace @openvaa/frontend typecheck` 0 errors; `yarn test:unit` (DENO_CERT set) exit 0; `yarn lint:check` exit 0; `yarn format:check` exit 0; `yarn typecheck` exit 0. `grep error_description centralRelay.ts`: one line, the comment saying it is never relayed.

E2E: none in this plan, as planned (the browser proof is 272-07's scratch project and 272-16's close). Project test-count deltas against the last full run: 0 (no spec or fixture touched). The new route is served only in `host` mode on a deployment host, which no current project drives; `hostRoutes`' class change affects only the new route id.

## Deviations from Plan

**1. [Rule 3 - Blocking] SvelteKit 3 external redirect allowlist**
- **Found during:** Task 2 (first green run)
- **Issue:** `redirect(303, '<other origin>')` throws `redirect_external_not_allowed` in SvelteKit 3.
- **Fix:** `redirect(303, decision.location, { external: [new URL(decision.location).origin] })` — only the checked origin is allowed.
- **Files:** `apps/frontend/src/routes/api/oidc/central-callback/+server.ts`; commit `14c08947c`.

Beyond the plan (not deviations from intent): the origin-shape check also refuses a query and a fragment (the plan named credentials and a path); the route's 404 cases assert that neither the verifier nor the host lookup was called; the route test also proves the empty-string-subkey state is 404.

## For the next plans

- **272-03 (tenant callback):** the relay passes `state` through unchanged and drops `error_description`; the tenant callback still does the cookie equality first, then (272-03) the signature, origin = `url.origin`, project = `locals.projectId`. An expired state arrives relayed and must end at `invalid_state`.
- **272-05/06 (harness):** the relay compares the state origin's port with the central request's, so tenant and central must be on the same port (`:5173` both) — already Q9 ★. Vite dev passes `Host` through, so `url.host` is `admin.localhost:5173`.
- **272-07 (scratch E2E):** case (4) (unmapped host) answers 400 with `cache-control: no-store`, empty body, no `location`. The R2 plant is `enabled.delete('host-project')` (or a `CENTRAL_RELAY_CHECKS` edit) in `centralRelay.ts`, which makes it 303 to the unmapped host. Log lines: `host` = central host, `returnHost`, `project`, `outcome`, and for refusals `reason`/`status`.
- **272-15 (docs):** the three refusal classes worth naming: bad/missing signature; origin shape (scheme/port mismatch, credentials, path); return host not a verified host of the state's project (deployment hosts included). 503 for an unreadable lookup.
- **272-16 (close):** T-272-08 (60 s positive memo window) is accepted as planned; no CLAUDE.md text needed from this plan beyond 272-15's proposal (the central callback route and its relay are in that proposal's Auth sentence).

## Threat model

T-272-04/05/06 mitigated as registered (checks, scheme/port equality, three relayed parameters); T-272-07/08 accepted as registered. No new surface beyond the planned route.

## Known Stubs

None.

## Self-Check: PASSED
- FOUND: apps/frontend/src/lib/server/auth/centralRelay.ts, centralRelay.test.ts, apps/frontend/src/routes/api/oidc/central-callback/+server.ts, server.test.ts
- FOUND: commits f7c0c2075, 14c08947c
