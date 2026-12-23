---
phase: 265-request-scoped-project-resolution
plan: 02
subsystem: frontend-server-project-resolution
tags: [multi-tenant, project-resolution, host-lookup, memo, route-table]
requires:
  - "normaliseHost (265-01)"
  - "public.project_for_host (Phase 262)"
provides:
  - "readProjectForHost(client, host, signal?) (apps/frontend/src/lib/api/adapters/supabase/utils/projectForHost.ts), re-exported from #lib/api/dataProvider.ts"
  - "createHostProjectSource, hostProjects, HostProjectAnswer, HostProjectSource, HostProjectSourceOptions (apps/frontend/src/lib/server/project/hostProjectMemo.ts)"
  - "routeHostClass, HostRouteClass (apps/frontend/src/lib/routes/hostRoutes.ts), exported from #lib/routes/index.ts"
affects: [265-04, 265-09]
tech-stack:
  added: []
  patterns: ["host-keyed memo in the shape of createProjectAnalyticsSource", "segment-exact route-id table with a totality walk over src/routes", "live integration test with a psql superuser fixture"]
key-files:
  created:
    - apps/frontend/src/lib/api/adapters/supabase/utils/projectForHost.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/projectForHost.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/projectForHost.integration.test.ts
    - apps/frontend/src/lib/server/project/hostProjectMemo.ts
    - apps/frontend/src/lib/server/project/hostProjectMemo.test.ts
    - apps/frontend/src/lib/routes/hostRoutes.ts
    - apps/frontend/src/lib/routes/hostRoutes.test.ts
  modified:
    - apps/frontend/src/lib/api/dataProvider.ts
    - apps/frontend/src/lib/routes/index.ts
    - scripts/assert-project-scoped-queries.mjs
decisions:
  - "The memo bounds every read (first read and background refresh) at firstReadTimeoutMs (2 s), aborting its signal; a failed first read leaves no entry and answers 'unavailable'"
  - "A stale negative entry is re-read before answering; if that re-read fails, the last good answer (null) is kept"
  - "The memo passes the normalised host to read; the SQL normalises the same way, so the answer is unchanged"
  - "Memo failures are logged once per failing run and never name the host (attacker-chosen string)"
  - "/api/usage, /api/client-error, /api/diagnostics, /api/health and /auth/confirm match their exact route id only; the other entries also cover the ids below them"
  - "The integration test builds its anonymous client with createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY) because createSupabaseAnonClient reads the app's own public env"
metrics:
  duration: "~20 min"
  completed: 2026-12-15
  tasks: 3
  files: 10
---

# Phase 265 Plan 02: Host lookup, host memo and host route table Summary

The three pure building blocks of `host` mode now exist and none is wired into a request yet. `readProjectForHost` reads `project_for_host` and accepts only a canonical uuid, and it is proven live against verified, unverified and archived hosts. `createHostProjectSource`/`hostProjects` is a host-keyed memo holding at most 1024 hosts: positive answers last 60 s, negative answers 10 s, and a first read that fails closed answers `'unavailable'`. A constant-key control of the memo was seen red. `routeHostClass` gives each of the 73 route ids under `src/routes` a class.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | The host lookup reader, its guard dispositions and the live integration test | 4a6f73df3 |
| 2 | The bounded host memo (RES-04) | 227b6a322 |
| 3 | The host route table with a totality test; smoke run | c4c2d686d |

### Task 1 (TDD)
- RED: `projectForHost.test.ts` failed with the module missing. GREEN: 7 cases pass:
  - an uppercase uuid comes back lowercased
  - null, '', a string that is not a uuid, and 42 each answer `null`
  - an error with code 42501 rejects, naming `project_for_host` and the code but not the host
  - the call names `p_host` with the host as given
  - the signal is passed to `.abortSignal`
- `dataProvider.ts` re-exports `readProjectForHost` beside `createSupabaseAnonClient`, with one comment line in the block's form.
- `assert-project-scoped-queries.mjs`:
  - adds `project_for_host: 'scoped-by-identity: the host it is given; answers one project id or NULL and no row'` and one docblock paragraph
  - lists `utils/projectForHost.ts` in `GUARDED_SOURCES` (see Deviations)
  - exits 0 with 26 guarded sources and 26 on disk.
- `assert-rpc-nullability.mjs`: **left untouched.** It exits 0 because it covers only `RETURNS TABLE` RPCs, and `project_for_host` returns a scalar `uuid`.
- Integration test: executed with `PROJECT_FOR_HOST_INTEGRATION_REQUIRED=1`, 7 of 7 passed. The fixture:
  - A: verified, on an active project → that project, as do `IT-…-A.TEST:443.` and `IT-…-A.TEST.:443`
  - B: unverified → `null`
  - C: verified, on an archived project → `null`
  - an unknown host, `''` and `d111111abcdef8.cloudfront.net` → `null`
- Cleanup after the run: both `psql` counts (`project_domains` like `it-%.test`, `accounts` like `it-project-for-host-%`) printed `0`. `afterAll` also checks this itself.
- In the default `yarn test:unit` run the file is skipped (7 skipped).

### Task 2 (TDD)
- RED: the test file failed with the module missing. GREEN: all 10 cases pass:
  - out-of-order interleave of two hosts
  - normalised key: `A.TEST:443` makes no second read
  - three concurrent calls make one read
  - positive window: no read at 59 999 ms; at 60 001 ms the old value is answered with one background read, and the new value afterwards
  - negative window: kept until 9 999 ms, re-read at 10 000 ms
  - a failed first read answers `'unavailable'`, then serves once a read succeeds
  - a first read over 2 s (fake timers) answers `'unavailable'`, its signal aborts at 2 000 ms and not at 1 999 ms
  - a failed refresh keeps the last good value
  - cap of 3 with oldest eviction
  - each read receives an `AbortSignal`
- **Constant-key control:** the key was changed to `normaliseHost("constant")` and the run went **red** with 3 failed of 10. The failures were:
  - `answers each host its own project when two reads settle out of order, and goes on doing so with no further read` (the interleave case)
  - `holds at most maxEntries hosts, evicting the oldest`
  - `passes each read an AbortSignal`
  
  The file was restored from a copy and the run went back to 10/10 green. `grep -c constant hostProjectMemo.ts` = 0.
- `grep -c normaliseHost hostProjectMemo.ts` = 2; `grep -c "\.rpc(" hostProjectMemo.ts` = 0.

### Task 3 (TDD)
- RED: the module was missing. GREEN: 27 cases pass:
  - every listed id in its class
  - `null` → `any`
  - segment-exact refusals: `/administrator`, `/api/healthz`, `/contestantx`, `/api/usage/x`, `/auth/confirmx`, `/auth`, `/api`
  - the planted unlisted `/new-root/x` → `undefined`
  - **totality over 73 route ids** (title: `gives every one of the 73 route ids under src/routes a class`)
- The table is built from `VOTER`, `CONTESTANT`, `ADMIN` and `API_ROOT`. `routeHostClass` and `HostRouteClass` are exported from `#lib/routes/index.ts`.

## Verification

- Frontend vitest for `hostRoutes.test.ts`, `src/lib/server/project`, `projectForHost.test.ts` and `src/lib/routes`: 23 files, 495 tests passed.
- `yarn test:unit`: green. Frontend has 13842 passed / 50 skipped, against 13798 / 43 after 265-01: +44 passed (7 + 10 + 27 new cases) and +7 skipped (the gated integration file). Every workspace is green, and `labelWrap` did not go red.
- `yarn lint:check`, `yarn format:check`, and the frontend `yarn typecheck` (0 errors) all exit 0.
- `yarn assert:project-scoped-queries` and `yarn assert:rpc-nullability` exit 0.

### E2E (targeted smoke)

pgrep checks before the run (`e2e-run.sh`, `playwright`, `supabase (db reset|test db)`) all found no process.

| Run dir | exit | passed | failed | did not run | void |
| ------- | ---- | ------ | ------ | ----------- | ---- |
| `tests/e2e-runs/265-02-voter-journey` | 0 | 5 | 0 | 0 | no `VOID-host-suspend.txt` |

Per project against `E2E-EXPECTED.json`, every delta is 0:

| Project | Count | Expected | Delta |
| ------- | ----- | -------- | ----- |
| `voter-journey` | 3 | 3 | 0 |
| `data-setup-base` | 1 | 1 | 0 |
| `data-teardown-base` | 1 | 1 | 0 |

- **Title pin:** each project's file+title list equals that of `tests/e2e-runs/restack-mt-full/results.json`.
- **Preflight:** 0 failures, 1 success.
- **Stack restore:** ok.

## Deviations from Plan

1. **[Rule 3 - blocking] `utils/projectForHost.ts` added to `GUARDED_SOURCES` in `scripts/assert-project-scoped-queries.mjs`.**
   - The guard's check 5 refuses an adapter source that makes calls and is in neither `GUARDED_SOURCES` nor `DEFERRED_SOURCES`.
   - The fix is one line in a file already in the plan's `files_modified`.
   - Commit 4a6f73df3.
2. **[Rule 2 - correctness] Every memo read is bounded, background refreshes included.**
   - The plan bounds the first read only. An unbounded refresh could hold a host's in-flight slot indefinitely on a hung connection, so the 2 s bound and abort apply to every read. The option keeps its planned name, `firstReadTimeoutMs`, and its TSDoc says it bounds every read.
   - Commit 227b6a322.
3. **Integration client.** `createSupabaseAnonClient` reads the app's `$app/env/public` constants, which unit tests mock, so it could not reach a live stack there. The test therefore builds the same anonymous, session-less client with `createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })`, which the plan allows as "the equivalent".

## Known Stubs

None. `hostProjects` and `routeHostClass` have no caller yet by design; plan 265-04 wires them.

## Threat Flags

None beyond the plan's register:
- T-265-07: the database decides, the result is proven live, and only a canonical uuid is accepted.
- T-265-08: the interleave case passes, with the constant-key control seen red.
- T-265-09: cap and windows hold, with one read in flight per host.
- T-265-11: an unlisted route id is `undefined`, and the totality test covers it.
- T-265-57: a failed cold read answers `'unavailable'` and leaves no negative entry.
- T-265-10: accepted and documented in the memo's docblock.

## Self-Check: PASSED

- FOUND: projectForHost.ts, projectForHost.test.ts, projectForHost.integration.test.ts, hostProjectMemo.ts, hostProjectMemo.test.ts, hostRoutes.ts, hostRoutes.test.ts
- FOUND commits: 4a6f73df3, 227b6a322, c4c2d686d
