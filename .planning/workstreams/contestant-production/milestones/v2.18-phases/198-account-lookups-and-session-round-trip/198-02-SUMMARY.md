---
phase: 198-account-lookups-and-session-round-trip
plan: 02
subsystem: frontend-auth
tags: [performance, auth, supabase, adapter, vitest]
requires: []
provides:
  - SupabaseAdapterConfig.verifySession (optional), forwarded from locals.safeGetSession by resolveAdapterConfig's locals arm
  - SupabaseDataWriter._getBasicUserData verifying through the request's memoised safeGetSession on the server
  - getUserRoundTrip.test.ts, a request-level getUser() count over the real memo, writer and loads
affects: [198-03 (targeted E2E for the projects that drive the protected Contestant and Admin layouts)]
tech-stack:
  added: []
  patterns:
    - "Request-level count test inside the adapter-boundary allowlist, so it can use the real createSafeGetSession"
    - "Mutant negative control run and restored inside one locked shell, restoring the fixed file (sha256-checked)"
key-files:
  created:
    - apps/frontend/src/lib/api/adapters/supabase/getUserRoundTrip.test.ts
    - .planning/workstreams/contestant-production/phases/198-account-lookups-and-session-round-trip/evidence/198-02-vitest.md
  modified:
    - apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.type.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts
    - apps/frontend/src/lib/api/dataProvider.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts
    - apps/frontend/src/lib/api/dataProvider.test.ts
decisions:
  - "The server writer verifies through locals.safeGetSession (config-level verifySession), stored by SupabaseDataWriter's own constructor, not the four-adapter mixin"
  - "Callers passing locals without safeGetSession, the client arm and the browser arm keep the writer's own getUser()-then-getSession() verification; there is no unverified fallback"
  - "The count test lives at lib/api/adapters/supabase/getUserRoundTrip.test.ts and drives the hook gate's call directly, not hooks.server.ts handle"
metrics:
  duration: "~1h05m (19:20-20:25 UTC 2026-11-28)"
  completed: 2026-11-28
  tasks: 2
  files: 7
---

# Phase 198 Plan 02: One getUser() round trip per protected request Summary

The server data writer now takes its session and user from the request's memoised `locals.safeGetSession` rather than calling `getUser()` again. A protected Contestant App request (hook gate, session projection, protected layout load) and an Admin App protected request each make **one** `auth.getUser()` round trip instead of two. A test that composes the real memo, writer, provider and loads shows this: it was red at 2 and is now green at 1. Token verification is not weakened: claims are read only from the verified pair, and a mutant that reads the claim from `getSession()` fails three cases. In one of them a forged token in storage resolves as `role: 'admin'`.

## What was done

- **Task 1 (red first, commit 49daeddcd).**
  - `getUserRoundTrip.test.ts` builds one counting fake client and the real `createSafeGetSession`. It runs `locals.safeGetSession()` (the hook gate), `sessionProjectionLoad`, then the real contestant or admin protected `load`. It does not mock `$lib/api/dataWriter` or `$lib/api/dataProvider`.
  - Each case asserts the ungated answer (`{ gate: null, entities: [] }` / `{ admitted: true, gate: null }`) and `getUser` `toHaveBeenCalledTimes(1)`.
  - Three writer cases cover a configured `verifySession` while storage holds a forged global-admin token: (a) no session, (b) a candidate session, and (c) a user without a session.
  - One provider case checks that `config.verifySession` is `toBe(safeGetSession)` on the locals arm and undefined on the other arms.
  - RED on 39a8c4227: `Tests 6 failed | 308 passed (314)`. The 6 failures were exactly the new cases, and the count tests received 2.
- **Task 2 (green, commit b7a324b8e).**
  - Added an optional `verifySession?` to `SupabaseAdapterConfig`.
  - The `AdapterSource` locals arm accepts an optional `safeGetSession` and forwards it as `verifySession`. The TSDoc bullet is updated.
  - The writer stores `#verifySession`. `_getBasicUserData` takes `{ session, user }` from it, or from `#verifyOwnSession()` (the existing `getUser()` then `getSession()`, in that order), and throws `No active session` unless both are present.
  - The long comment is rewritten to describe the code as it is now.
  - GREEN: the quick command passed 354/354, the full frontend unit suite passed 8901 (33 skipped), and `yarn test:unit` gave 27/27 tasks, run under the lock. `yarn workspace @openvaa/frontend check` reported 0 errors and `TURBO_ENV_MODE=loose yarn lint:check` exited 0.
  - MUTANT (claim from `getSession()` on the verifySession path), run under the lock with an EXIT-trap restore of the fixed file: `Tests 3 failed | 302 passed (305)`. Afterwards `sha256sum -c` reported OK.

All verbatim outputs and exact commands are in `evidence/198-02-vitest.md`.

## Commits

| Commit | Subject |
|---|---|
| 49daeddcd | test(198-02): add red-first getUser() round-trip count and verified-session cases |
| b7a324b8e | perf(198-02): verify the server writer's session through locals.safeGetSession |
| (this commit) | docs(198-02): complete getUser round-trip plan |

## E2E

This plan makes no E2E run. Per the plan's verification section, plan 198-03 makes the targeted runs after the wave-1 code commits. The source change serves every route that builds a writer with `{ fetch, locals }`: the Contestant and Admin protected layouts, `requireAdminIdentity`, the admin job actions and `api/contestant/identity-provider`. 198-03's project set should therefore include the projects that sign in to the Contestant App and the Admin App. **Test-count deltas:** E2E +0. Unit: frontend +6 cases (2 count, 3 writer, 1 provider); no title renamed.

## Deviations from Plan

1. **[Orchestrator ruling] Lock substitution.** Every lock the plan writes as `flock "$HOME/.openvaa-e2e.lock"` was run as `flock -o "$HOME/.openvaa-e2e-v2.lock"`. This covers the mutant control, plus the dev-seed re-run and `yarn test:unit`, which touch the shared stack.
2. **[Rule 3 - Blocking] `svelte-kit sync` in the worktree.** vitest failed at startup (`Tsconfig not found`, rolldown dependency optimisation) because `apps/frontend/.svelte-kit/` did not exist in this worktree. Running `npx svelte-kit sync` generated it; the directory is ignored by git, so nothing was committed.
3. **[Rule 3 - Blocking] Lint and unit gate environment.**
   - `yarn lint:check` failed only at `@openvaa/supabase#typecheck`. `deno check` hit a TLS error fetching from the registry because turbo's strict env mode strips `DENO_CERT`. The chain passed with `TURBO_ENV_MODE=loose`. No Edge Function was touched.
   - The first `yarn test:unit` failed in dev-seed's default-template integration test while the shared stack was unavailable (it was run without the lock). The same command passed when re-run under the lock.
4. **[Rule 1] Import order.** `getUserRoundTrip.test.ts` imports were re-sorted by `eslint --fix`; the fix is part of commit b7a324b8e.
5. **Plan verify paths.** The plan's `<verify>` commands `cd /home/user/voting-advice-application`. They were run in this worktree instead, as the orchestrator requires.
6. **Writer test cast.** The writer cases build their config with one `as unknown as SupabaseAdapterConfig`, annotated `// reason:`, because the stub's session/user objects are partial. So in the red step the new key failed at runtime rather than at compile time. The provider test passes `safeGetSession` inside `locals`, so it did fail to type-check before Task 2.

## Known Stubs

None.

## Threat Flags

None. The change narrows where claims are read from and adds no endpoint or trust boundary. T-198-08/09/12 are mitigated by cases (a)–(c), the mutant control and the kept forged-token test. T-198-10 is covered by `assert:no-session-in-loads`, which passed.

## Orchestrator record

- REQUIREMENTS.md: tick **PERF-03** (one `getUser()` round trip per protected Contestant page load, and per Admin protected load).
- ROADMAP.md: Phase 198 plan 02 complete (2/3 plans with SUMMARY); success criterion 2 shown at unit level, browser proof pending 198-03.
- STATE.md decisions:
  - "Server writer verifies through locals.safeGetSession via optional SupabaseAdapterConfig.verifySession; other arms keep their own getUser()-then-getSession()."
  - "Lock convention in practice: `flock -o $HOME/.openvaa-e2e-v2.lock`; the old lock file is held by dockerd."
- STATE.md note for 198-03: the projects whose tests drive the Contestant/Admin protected layouts and admin actions must be in its targeted run set.
- Environment notes for other executors:
  - A fresh worktree needs `npx svelte-kit sync` in `apps/frontend` before vitest.
  - Run `yarn lint:check` with `TURBO_ENV_MODE=loose` so that deno sees `DENO_CERT`.

## Self-Check: PASSED

- FOUND: apps/frontend/src/lib/api/adapters/supabase/getUserRoundTrip.test.ts
- FOUND: evidence/198-02-vitest.md (RED, GREEN, MUTANT sections)
- FOUND: commits 49daeddcd, b7a324b8e
