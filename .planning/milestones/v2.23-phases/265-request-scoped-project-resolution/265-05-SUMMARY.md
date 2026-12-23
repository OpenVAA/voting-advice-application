---
phase: 265-request-scoped-project-resolution
plan: 05
subsystem: frontend-loads-project-scoping
tags: [multi-tenant, project-resolution, adapter-source, universal-load, projectless]
requires:
  - "App.Locals.projectId (265-04)"
provides:
  - "AdapterSource arms carrying projectId; resolveAdapterConfig forwarding it, throwing 'No project for this request' on a locals source without one (apps/frontend/src/lib/api/dataProvider.ts)"
  - "projectOfLoad(projectId): string, 404 on null/absent (apps/frontend/src/lib/utils/loadProject.ts)"
  - "Root data projectId (string | null) and projectless: true payload; App.PageData.projectId / projectless"
  - "Nested universal loads ((located), nominations, admin protected, admin feature pair) build for the request's project"
affects: [265-06, 265-07, 265-10, 268]
tech-stack:
  added: []
  patterns: ["projectOfLoad at every universal-load adapter build", "session-only writer (projectId: null on the client arm) for the refusal sign-out"]
key-files:
  created:
    - apps/frontend/src/lib/utils/loadProject.ts
    - apps/frontend/src/lib/utils/loadProject.test.ts
  modified:
    - apps/frontend/src/lib/api/dataProvider.ts
    - apps/frontend/src/lib/api/dataProvider.test.ts
    - apps/frontend/src/app.d.ts
    - apps/frontend/src/routes/+layout.server.ts
    - apps/frontend/src/routes/+layout.ts
    - apps/frontend/src/routes/+layout.svelte
    - apps/frontend/src/routes/layout.server.test.ts
    - apps/frontend/src/routes/layout.load.test.ts
    - apps/frontend/src/routes/(voters)/(located)/+layout.server.ts
    - apps/frontend/src/routes/(voters)/(located)/+layout.ts
    - apps/frontend/src/routes/(voters)/nominations/+layout.ts
    - apps/frontend/src/routes/(voters)/nominations/layout.load.test.ts
    - apps/frontend/src/routes/admin/(protected)/+layout.ts
    - apps/frontend/src/routes/admin/(protected)/layout.test.ts
    - apps/frontend/src/routes/admin/(protected)/question-info/+layout.server.ts
    - apps/frontend/src/routes/admin/(protected)/question-info/+layout.ts
    - apps/frontend/src/routes/admin/(protected)/argument-condensation/+layout.server.ts
    - apps/frontend/src/routes/admin/(protected)/argument-condensation/+layout.ts
    - apps/frontend/src/routes/admin/(protected)/subtreeCookieFilter.server.test.ts
decisions:
  - "A null project on the client or browser arm is passed to SupabaseAdapterConfig as absent until 265-07 gives the adapter its projectless form; in single mode it never occurs"
  - "The projectless root payload forwards the universal client (building it needs no project) and clears translation overrides"
  - "The Admin App protected load's admitted path builds one source with projectOfLoad(projectId) for both getUserData and the session-gone writer; its refusal writer uses projectId ?? null"
metrics:
  duration: "~85 min (of which the E2E run 68 min)"
  completed: 2026-12-15
  tasks: 2
  files: 26
---

# Phase 265 Plan 05: The request's project in the adapter source and the loads Summary

The request's project now travels from `locals.projectId` into every adapter a load builds. The `locals` arm of `AdapterSource` reads it, and a `locals` source with no project throws `No project for this request` instead of building an adapter. The root server load returns `projectId: locals.projectId ?? null`. The root universal load builds with that project and forwards it. When the project is `null`, it builds no adapter and returns a projectless payload: empty data, the universal client forwarded, overrides cleared. The root layout accepts that empty payload. Nested universal loads build with `projectOfLoad(...)`, which answers 404 on `null`. The one exception is the Admin App's refusal path, which signs the caller out through a session-only writer (`projectId: null`).

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | The project on the adapter source and the root data, with the projectless branch (TDD) | 93bef95a3 |
| 2 | The nested universal loads take the project; whole-suite run (TDD) | 68e4de9e2 |

### Task 1 (TDD)
- **RED:** 8 cases failed: three `resolveAdapterConfig` project cases, three root server-load cases, two root universal-load cases. `loadProject.test.ts` failed to import the module, which did not exist yet.
- **GREEN:** all 32 cases in the four files pass. The cases:
  - `locals`/`client`/`browser` arms with `P`
  - `locals` with no project throws
  - `null` on `client` passed as absent
  - the server load with `P` and with `undefined` (→ `null`)
  - the universal load builds every adapter with `P` and forwards it
  - the projectless payload, exact `toEqual`: no `createDataProvider` call, overrides cleared, the client forwarded by identity
  - `projectOfLoad` with `'P'`, `null` and `undefined`
- `+layout.svelte` reads `data.projectless === true` directly, with no destructuring, in the election and constituency `allowEmpty`.
- Typecheck: 0 errors.

### Task 2 (TDD)
- **RED:** 18 cases failed:
  - the admin subtree server pair: the project, `null`, the empty-jar payload
  - the admin subtree universal pair: built with `P`, 404 on `null`
  - the `(located)` server and universal loads
  - nominations: `P` and 404
  - four Admin App protected-load cases
- **GREEN:** 83/83 in `src/routes/(voters)`, `admin/(protected)/layout.test.ts` and `subtreeCookieFilter.server.test.ts`. `layout.tracking.test.ts` passes; its assertions are unchanged (see deviation 2).
- **Removal control (Q4):** the refusal writer was switched to `projectOfLoad(projectId)`. The projectless refusal case went red (1 failed, 23 passed), and it passed again once the code was restored.
- Both byte-identical pairs (`+layout.server.ts`, `+layout.ts`) still `diff` empty.
- `(located)` adds no URL read.

## Verification

- `yarn test:unit`: 27/27 turbo tasks; frontend 13902 passed, 50 skipped (plan 04: 13875, so +27 new cases).
- `yarn lint:check`, `yarn format:check` and the frontend typecheck all exit 0.

### E2E (whole-suite targeted run)

| Run dir | exit | passed | failed | did not run | void |
| ------- | ---- | ------ | ------ | ----------- | ---- |
| `tests/e2e-runs/265-05-perm-closed-project` | 0 | 1125 | 0 | 0 | no `VOID-host-suspend.txt` |

- **Counts:** 140 projects ran. Each project's count equals `.planning/workstreams/multi-tenant/restack/E2E-EXPECTED.json`, so every delta is 0. The total is 1125, the same as `restack-mt-full`.
- **Title pin:** each project's file+title list equals that of `tests/e2e-runs/restack-mt-full/results.json`, for all 140 projects. Playwright stats: 1125 expected, 0 unexpected, 0 flaky, 0 skipped.
- **Preflight:** 0 failures, 1 success.
- **Stack restore:** ok. The run took 68 min on 3 workers (`E2E_SLOW_HOST=1`).

## Deviations from Plan

**1. [Rule 3 - blocking] Unit specs outside `files_modified` gave their `locals` literal the project.** The `locals` arm now throws without a project. Three files build an `App.Locals` literal by cast, and their cases went red with `No project for this request`. Each was given `projectId: '00000000-0000-0000-0000-000000000001'` literally:
- `apps/frontend/src/lib/server/admin/requireAdminIdentity.test.ts` (30 cases)
- `apps/frontend/src/lib/api/adapters/supabase/getUserRoundTrip.test.ts` (2)
- `apps/frontend/src/routes/api/admin/jobs/adminJobsAuthorization.test.ts` (2)

Commit 93bef95a3.

**2. [Rule 3 - blocking] The `(located)` specs' server data got the project.** These are `apps/frontend/src/routes/(voters)/(located)/layout.tracking.test.ts` and `layout.load.test.ts`. Both drive the universal load with `data: { supabaseCookies: [] }`. Once that load builds with `projectOfLoad(data.projectId)`, it answers 404 for them. The data literal gained `projectId: '00000000-0000-0000-0000-000000000001'`. The tracking spec's assertions and URL cases are unchanged. The `(located)` server- and universal-load project cases also live in `layout.load.test.ts`, which is not in `files_modified`; the directory had no server-load spec of its own. Commit 68e4de9e2.

**3. Additions beyond `<behavior>`:**
- the admin feature-pair universal loads are tested in `subtreeCookieFilter.server.test.ts`: built with `P`, 404 and nothing built on `null`
- an admitted user on a projectless request gets a 404 in the Admin App protected load

**4. Comment hygiene.** The comment above the root `createDataProvider` call was rewritten. It had carried historical narrative ("Before it was forwarded…"), and it now states the current reason only.

## Known Stubs

None. The projectless payload's empty data is intentional (operator round P3).

## Threat Flags

None beyond the plan's register:
- T-265-23: the `locals` arm throws when it has no project; unit case.
- T-265-27: the projectless payload plus the validity branch; unit case.
- T-265-59: the client is forwarded and the refusal writer uses `projectId: null`; the control was seen red.
- T-265-49: `projectOfLoad` answers 404; unit cases in every nested load.

## Self-Check: PASSED

- FOUND: apps/frontend/src/lib/utils/loadProject.ts, loadProject.test.ts
- FOUND commits: 93bef95a3, 68e4de9e2
- FOUND: tests/e2e-runs/265-05-perm-closed-project/exit = 0
