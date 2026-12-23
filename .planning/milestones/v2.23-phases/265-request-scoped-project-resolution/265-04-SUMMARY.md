---
phase: 265-request-scoped-project-resolution
plan: 04
subsystem: frontend-server-project-resolution
tags: [multi-tenant, project-resolution, hooks, handle, locals]
requires:
  - "projectResolution, ProjectResolutionConfig, ProjectResolutionUnusable (265-01)"
  - "normaliseHost (265-01)"
  - "hostProjects, createHostProjectSource, HostProjectAnswer (265-02)"
  - "routeHostClass, HostRouteClass (265-02)"
provides:
  - "createProjectResolutionHandle, projectResolutionHandle, HostClass, ProjectResolutionHandleDeps (apps/frontend/src/lib/server/project/projectResolutionHandle.ts)"
  - "App.Locals.projectId and App.Locals.hostClass"
  - "data-project-id published from event.locals.projectId (renderHtmlRoot in hooks.server.ts)"
affects: [265-05, 265-09, 268]
tech-stack:
  added: []
  patterns: ["handle factory with injected dependencies (as createProjectDefaultLocaleHandle)", "locals Proxy that throws on any untouched member, proving a refusal does no session work"]
key-files:
  created:
    - apps/frontend/src/lib/server/project/projectResolutionHandle.ts
    - apps/frontend/src/lib/server/project/projectResolutionHandle.test.ts
  modified:
    - apps/frontend/src/app.d.ts
    - apps/frontend/src/hooks.server.ts
decisions:
  - "Single mode is decided first: every route, /api/health and unlisted route ids included, is served with the pinned project and hostClass 'single'"
  - "The route class is computed before the unusable-configuration throw so /api/health stays served under an unusable configuration"
  - "A deployment host is answered from the configured set with no lookup; only a non-deployment host reaches hostProject"
  - "Refusals are bare Response(null) with status 404 or 503; unknown, unverified and archived hosts answer the same 404"
metrics:
  duration: "~85 min (of which the E2E run 65 min)"
  completed: 2026-12-15
  tasks: 2
  files: 4
---

# Phase 265 Plan 04: Project-resolution handle Summary

Every request is now classified before any session or project work. `projectResolutionHandle` runs second in the hooks sequence. It puts `projectId` and `hostClass` on `event.locals`, or it answers a bare 404 or 503. `data-project-id` on the HTML root is now the request's own `locals.projectId`. In `single` mode this is the pinned id normalised by trim and lower-case, the same value as before. The adapters still read the environment's project until plan 265-05.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | The project-resolution handle and its unit tests (TDD) | 1e7c55585 |
| 2 | Wire the handle and publish the request's project; whole-suite targeted run | 35ba16f07 |

### Task 1 (TDD)
- **RED:** first the test file failed to import the missing module. Then a pass-through stub ran and all 32 cases failed on their assertions.
- **GREEN:** all 32 cases pass, 71 in `src/lib/server/project` overall. They cover:
  - single mode on five routes, including `/api/health`, `/new-root` and `null`
  - host mode, row by row through the decision table, with `A.Z.TEST:443` normalised
  - deployment-host serve and refuse cases
  - unknown, unverified, archived and `*.cloudfront.net` hosts refused on every route but the health check. The `locals` Proxy throws on any member other than `projectId` and `hostClass`.
  - 503 when the lookup answers `'unavailable'`
  - the health check served hostless on three hosts with no lookup
  - the RES-04 interleave through the real `createHostProjectSource`, with B's read settling first
  - an unusable configuration that rejects with its message while still serving the health check
- `grep -c "x-forwarded\|request.headers"` on the handle prints 0.
- **Typecheck:** 0 errors. No test file builds a full `App.Locals` literal, so no test file needed the two new members.

### Task 2
- `projectResolutionHandle` is the second member of `sequence(...)`, between `inFlightHandle` and `basePrefixRedirectHandle`.
- `SERVED_PROJECT_ID` and its comment are deleted. `grep -c SERVED_PROJECT_ID` and `grep -c PUBLIC_PROJECT_ID` on `hooks.server.ts` both print 0.
- `renderHtmlRoot(html, { lang, projectId })` fills `%lang%`, and fills `%projectId%` with `projectId ?? ''`.
- The `constants` import stays because it is still used for `PUBLIC_LOG_LEVEL` and `PUBLIC_DEBUG`. `init` is untouched.

## Verification

- `yarn test:unit`: 27/27 turbo tasks passed (frontend 13875 passed, 50 skipped). `yarn lint:check`, `yarn format:check` and the frontend typecheck exited 0.
- Before the run, `pgrep` found no `e2e-run.sh`, `playwright` or `supabase (db reset|test db)` process.

### E2E (whole-suite targeted run)

| Run dir | exit | passed | failed | did not run | void |
| ------- | ---- | ------ | ------ | ----------- | ---- |
| `tests/e2e-runs/265-04-perm-closed-project` | 0 | 1125 | 0 | 0 | no `VOID-host-suspend.txt` |

- **Counts:** all 140 projects ran. Each project's count equals `.planning/workstreams/multi-tenant/restack/E2E-EXPECTED.json`, so every delta is 0. The total is 1125, equal to `restack-mt-full`'s 1125.
- **Title pin:** each project's file+title list equals that of `tests/e2e-runs/restack-mt-full/results.json`, for all 140 projects.
- **Preflight:** 0 failures, 1 success. It proves that `data-project-id`, now taken from `locals.projectId`, still equals the seeded project.
- **Stack restore:** ok. The run took 65 min on 3 workers (`E2E_SLOW_HOST=1`).

## Deviations from Plan

**1. [Rule 3 - blocking] `Handle` imported from `@sveltejs/kit/hooks`.** SvelteKit 3 exports `Handle` from `@sveltejs/kit/hooks`, not from `@sveltejs/kit`. Both new files import it from there, as `hooks.server.ts` and `hooks.server.test.ts` already do. Commit 1e7c55585.

**2. Extra unit cases beyond `<behavior>`.** These are additions, not changes. There are more host-mode rows than listed: `b.z.test` with `/contestant/login`, `null` on tenant and deployment hosts, and `/admin/login` and `/api/admin/jobs` refused on a tenant host. Single mode also checks `/new-root` and `null`.

**Behaviour note (in the plan, not a deviation):** with an unusable configuration, a page request now fails with the configuration's message, which renders a 500. Before, the page rendered and published an empty `data-project-id`.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register:
- T-265-17: the host comes only from `event.url.host`, and the grep gate prints 0.
- T-265-18: unknown, unverified and archived hosts get one identical bare 404.
- T-265-19 and T-265-22: there is one unit case per table row, and the health check is hostless.
- T-265-20: the handle runs before `supabaseHandle`, and the Proxy case proves no `locals` read.
- T-265-21: the interleave case runs through the real memo, and the handle holds no module-level project.

## Self-Check: PASSED

- FOUND: projectResolutionHandle.ts, projectResolutionHandle.test.ts, app.d.ts, hooks.server.ts
- FOUND commits: 1e7c55585, 35ba16f07
- FOUND: tests/e2e-runs/265-04-perm-closed-project/exit = 0
