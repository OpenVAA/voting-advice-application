---
phase: 265-request-scoped-project-resolution
plan: 10
subsystem: frontend-admin-routing
tags: [multi-tenant, admin-app, grants, project-resolution]
requires:
  - "admin/[[project=uuid]] route tree (265-09)"
provides:
  - "namedProjectHandle: a named project on the central host is admitted only on the caller's accepted grant"
  - "landing redirect from a projectless protected admin page to the caller's first project"
  - "confirm, claim and password login served on a request with no project"
affects: [265-11]
tech-stack:
  added: []
  patterns: ["grant check in a hook before locals.projectId is set", "projectless branch in each auth flow instead of resolveAdapterConfig throwing"]
key-files:
  created:
    - apps/frontend/src/lib/server/project/namedProjectHandle.ts
    - apps/frontend/src/lib/server/project/namedProjectHandle.test.ts
    - apps/frontend/src/lib/server/project/namedProjectGrants.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/userProjects.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/userProjects.test.ts
  modified:
    - apps/frontend/src/hooks.server.ts
    - apps/frontend/src/lib/api/adminWriter.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseAdminWriter.ts
    - "apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/+layout.server.ts"
    - apps/frontend/src/routes/auth/confirm/+page.server.ts
    - apps/frontend/src/lib/server/auth/mailedLink.ts
    - apps/frontend/src/lib/server/auth/passwordLoginAction.ts
    - apps/frontend/src/lib/contexts/app/tracking/relayTransport.test.ts
    - scripts/assert-project-scoped-queries.mjs
    - "apps/docs/src/routes/(content)/developers-guide/frontend/data-api-and-adapters/+page.md"
decisions:
  - "A refused named project answers a bare 404, never 403, so a project's existence is not revealed"
  - "The landing path keeps a prefix only when it is one segment the locale runtime accepts (no open redirect)"
  - "A projectless confirm or login claims nothing; the claim waits for a project (see phase 270)"
metrics:
  completed: 2026-12-16
  tasks: 2
---

# Phase 265 Plan 10: Grant-checked named projects on the central host Summary

On the central host in host mode, `/admin/<uuid>/...` is admitted only when the caller holds an accepted Admin grant in that project. Otherwise the answer is a bare 404, and 503 when the grants cannot be read. A projectless protected admin page redirects a signed-in caller to their first accepted project, sorted by name. Single mode answers 404 to any named project other than the pinned one. The confirm page, the mailed-link claim and password login now work on a request with no project instead of throwing in `resolveAdapterConfig`.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | namedProjectHandle and the caller's project list | 8a16a9f96 |
| 2 | Confirm, claim and login on a request with no project | 8deda8997 |

## Removal controls (each seen red, then reverted)

- Grant check skipped: "refuses with a bare 404" and 4 more cases red.
- Landing path keeps any prefix: 4 landingPath cases red.
- Layout projectless branch removed: "No project for this request" thrown.
- Confirm, mailedLink and passwordLogin projectless branches removed: 4 cases red.
- relayTransport `postKeepalive` catch removed: the rejected-fetch case red.

## Gates

- Targeted vitest: 332/332 (handle, layout, userProjects, adminWriter) and 282/282 (confirm and auth).
- `yarn typecheck` 0 errors; `yarn lint:check` and `yarn format:check` exit 0; `yarn assert:project-scoped-queries` green with `utils/userProjects.ts` guarded.
- `yarn test:unit` green. Cloud-env notes: run it with `DENO_CERT=/root/.ccr/ca-bundle.crt`, and fill `PUBLIC_SUPABASE_PUBLISHABLE_KEY`/`SUPABASE_SECRET_KEY` in `.env` from `supabase status -o env`, or the dev-seed live tests fail on the old key names.
- No new `PUBLIC_PROJECT_ID` read; no migration, schema, spec, fixture or Playwright change.

## E2E

`tests/e2e-runs/265-10-perm-closed-project` (`--project perm-closed-project`): the wrapper ran the whole dependency graph. 1125 passed, 0 failed, 0 did not run, playwright exit 0, no void marker, restore ok. Per-project counts match `restack/E2E-EXPECTED.json` exactly (delta 0 everywhere, total 1125). The title-pin base `tests/e2e-runs/restack-mt-full` is not in this container, so titles were checked by per-project count only.
