---
created: 2026-10-02
title: The protected candidate layout makes a second, unmemoised getUser() round trip through SupabaseDataWriter._getBasicUserData
area: frontend
severity: follow-up
source: Phase 167 (origin/main vestige cleanup), 167-CONTEXT D-01 fact 3, filed per D-02
files:
  - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts (`protected async _getBasicUserData`)
  - apps/frontend/src/routes/candidate/(protected)/+layout.server.ts (`locals.safeGetSession()`, then `dataWriter.getCandidateUserData`)
tags: [contestant, frontend, improvement]
keywords: [get-user, round-trip, data-writer, safe-get-session, performance]
resolves_phase: 198
---

## Problem

The protected candidate layout load first calls `locals.safeGetSession()`, which verifies the
request's access token with one `getUser()` round trip and memoises the result for the request. It
then calls `dataWriter.getCandidateUserData({ loadNominations: true })`. That path reaches
`SupabaseDataWriter._getBasicUserData`, which calls `this.supabase.auth.getUser()` and then
`this.supabase.auth.getSession()` on its own, outside the memo. A single protected candidate request
therefore makes at least two `getUser()` round trips to Supabase Auth for the same token.

The second call is correct (it verifies before it reads the grant claim), only redundant: the
identity it re-verifies is the one `safeGetSession` has already verified for this request.

## Why it was not fixed in Phase 167

167-CONTEXT D-02: making `_getBasicUserData` reuse the identity `locals.safeGetSession` verified is an
auth-path change across the adapter boundary, and the adapter-selection todo is redesigning that
boundary. Phase 167 kept every auth path unchanged; it only pinned `safeGetSession`'s own round trips
(`apps/frontend/src/lib/supabase/safeGetSession.test.ts`, commit `096896f47`).

## What a fix needs

- Reuse the identity `safeGetSession` verified (for example by passing it into the writer, or by the
  writer reading the request's memo) instead of a second `getUser()`; never fall back to an
  unverified `getSession()` read.
- Its own negative controls: a variant that reads the grant claim from an unverified session must
  fail a test.
- A request-level test that pins the number of `getUser` calls per protected candidate request. No
  such test exists today, so nothing pins the current count of 2.
- An E2E walk of the candidate app (login, protected pages, logout) under the cardinal rule.

## Related

- `2026-09-27-adapter-selection-entrypoints.md`: the adapter-boundary redesign this change belongs
  with.

## Resolution

Resolved 2026-11-28 by Phase 198 (PERF-03), plans 198-02 and 198-03.

- **Fix (commit `b7a324b8e`):** on the server, `SupabaseDataWriter._getBasicUserData` takes its session and user from the request's memoised `locals.safeGetSession`. That function is forwarded as the optional `SupabaseAdapterConfig.verifySession` by `resolveAdapterConfig`'s locals arm. The client and browser arms keep the writer's own `getUser()`-then-`getSession()` verification. There is no unverified fallback.
- **Count test:** `apps/frontend/src/lib/api/adapters/supabase/getUserRoundTrip.test.ts`. It composes the real `createSafeGetSession`, the real writer and provider, and the Contestant and Admin protected loads, and pins `getUser` to one call per protected request.
  - **Red** at 2 on the old code (`Tests  6 failed | 308 passed (314)`, the 6 new cases, commit `49daeddcd`).
  - **Green** after the fix (`Tests  354 passed (354)` on the quick command; full frontend suite `8901 passed | 33 skipped`).
- **Negative control:** a mutant that reads the claim from `getSession()` fails three cases (`Tests  3 failed | 302 passed (305)`). In one of them a forged token resolves as `role: 'admin'`.
- Evidence for the red, green and mutant runs: `.planning/workstreams/contestant-production/phases/198-account-lookups-and-session-round-trip/evidence/198-02-vitest.md`.
- **E2E walk of the Contestant and Admin apps:** green on the final code, 750 passed across the 30 affected projects (`evidence/198-03-e2e.md`).
