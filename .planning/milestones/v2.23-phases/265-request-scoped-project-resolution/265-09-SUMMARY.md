---
phase: 265-request-scoped-project-resolution
plan: 09
subsystem: frontend-admin-routing
tags: [multi-tenant, admin-app, routing, project-resolution]
requires:
  - "projectId required on every adapter source (265-07)"
provides:
  - "admin/[[project=uuid]]/(protected) route tree and api/admin/[[project=uuid]]/jobs endpoints"
  - "'project' in ROUTE_PARAMS; ADMIN_PROT carries the optional segment; AdminAppHome = ADMIN_PROT"
  - "job writer methods and the job poller address the page's project"
  - "root server load tracks params.project and reads no URL"
affects: [265-10, 265-11]
tech-stack:
  added: []
  patterns: ["optional uuid-matched route segment naming the project; absent in single mode", "server actions pass params.project to buildRoute explicitly"]
key-files:
  created:
    - apps/frontend/src/lib/routes/buildRoute.test.ts
  modified:
    - apps/frontend/src/lib/routes/route.ts
    - apps/frontend/src/lib/routes/params.ts
    - apps/frontend/src/lib/api/base/universalApiRoutes.ts
    - apps/frontend/src/lib/api/base/universalDataWriter.ts
    - apps/frontend/src/lib/api/base/dataWriter.type.ts
    - apps/frontend/src/lib/contexts/admin/adminContext.svelte.ts
    - apps/frontend/src/lib/contexts/admin/jobStates.svelte.ts
    - apps/frontend/src/lib/analytics/pageviewRoutes.ts
    - apps/frontend/src/routes/+layout.server.ts
    - apps/frontend/src/routes/layout.server.test.ts
    - "apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/questions/new/+page.server.ts"
    - "apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/questions/categories/new/+page.server.ts"
decisions:
  - "The job project is passed as an option (`project?: string`) to the writer's job methods; the admin context's wrappers fill it from `page.params.project` at call time, so the writer never reads `page`"
  - "The pageview map keys the admin home by `ROUTE.AdminAppHome` (now equal to ADMIN_PROT) and lists `project` on no route: the event already carries the request's project"
metrics:
  duration: "~105 min (of which the E2E run 65 min)"
  completed: 2026-12-15
  tasks: 2
  files: 91
---

# Phase 265 Plan 09: The Admin App's project in the URL Summary

The Admin App's protected pages and the job endpoints now sit under an optional `[[project=uuid]]` segment. `/admin/questions` and `/api/admin/jobs/active` are unchanged, and `/admin/<uuid>/questions` reaches the same page. `project` is a route param, so links built on a named page keep the project. The two create actions carry it in their redirects, the job URLs follow the page's project, and the root server load reruns when the named project changes. It still reads no URL. The grant check for a named project is plan 265-10. Until then `locals.projectId` stays the handle's answer (T-265-39).

Operator round: Q1 ★ and Q8 ★ applied as written.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | Check the route shape, then move the protected tree and the job endpoints | 9c9c435b0 |
| 2 | The root server load tracks the named project; whole-suite run (TDD) | 05ee9bb6d |

### Task 1

**Route-shape check (A3).** After the `git mv` and `svelte-kit sync`, I ran a `vite dev` on port 5173 and stopped it afterwards by its own pid. Answers:

| Request | Answer |
| --- | --- |
| `/admin/login` | `200` (the login page) |
| `/admin/questions` | `307` → `/admin/login?errorMessage=loginFailed` |
| `/admin/00000000-0000-0000-0000-000000000001/questions` | `307` → `/admin/login?errorMessage=loginFailed` |
| `/admin/not-a-uuid/questions` | `404` |
| extra: `/admin` and `/admin/<uuid>` | both `307` to the login page |

**Moves.**
- `git mv` of `routes/admin/(protected)` → `routes/admin/[[project=uuid]]/(protected)`.
- `git mv` of `routes/api/admin/jobs` → `routes/api/admin/[[project=uuid]]/jobs`.
- No relative import inside the moved trees needed changing, because their `../..` imports stay within each tree. Typecheck: 0 errors.

**Server-side builds in the moved tree.** The grep for `buildRoute(` found four files:
- `questions/new/+page.server.ts` and `questions/categories/new/+page.server.ts`: both now pass `project: params.project`.
- The protected `+layout.server.ts` and `+layout.ts`: their targets are `AdminAppLogin` and `ContestantAppHome`, outside the segment, so they are unchanged.

There were no further hits.

**Job URLs.**
- The five `UNIVERSAL_API_ROUTES` job ids now include `/[[project=uuid]]`.
- `UniversalDataWriter`'s job methods resolve with an optional `project`. `abortAllJobs` takes `opts?`.
- The admin context's five job wrappers pass `page.params.project`.
- `jobStates` resolves its two poll URLs with `page.params.project`, read at each poll.

**Tests.**
- `route.test.ts`:
  - `ADMIN_PROT` and `AdminAppHome` are the protected root.
  - The login and password pages are outside the segment.
  - `buildRoute` gives `/admin/questions` and `/admin` with no project, and `/admin/<p>/questions` and `/admin/<p>` with one.
- New `buildRoute.test.ts`: with a current page of `{ project }`, admin links keep the project; with none they name none. Login and contestant links never carry it.
- `questions/new/page.server.test.ts`: with `params.project = …0002` the redirect is `303 /admin/00000000-0000-0000-0000-000000000002/questions/<id>?created=1`; without it, `/admin/questions/<id>?created=1`.
- `questions/categories/new/page.server.test.ts`: the same pair, with `/admin/…0002/questions?created=<id>` and `/admin/questions?created=<id>`.
- `hostRoutes.test.ts`: the new ids `/admin/[[project=uuid]]/(protected)`, `…/questions` and `/api/admin/[[project=uuid]]/jobs/active` are `central`. The tree-walk totality case is green.
- `routeConsistency.test.ts` reads the moved protected layout and is green.

**Controls**, each seen red and then reverted:
- Removing `project: params.project` from both actions turned the two new redirect cases red (2 failed).
- Removing `'project'` from `ROUTE_PARAMS` turned 2 cases red: "keeps the project the current page names" and "builds an Admin App page under the project a passed param names".

**Greps:**
- `grep -rn "admin/(protected)" apps/frontend/src … | grep -v "[[project=uuid]]"` prints nothing.
- `'project'` appears in `params.ts`.
- `AdminAppHome: ADMIN_PROT` matches.
- `params.project` appears once in each action.

### Task 2

- **RED:** "reads the project route param, so a switch of the named project reruns it" failed against the old load.
- **GREEN:** `load({ cookies, locals, params })` with `void params.project;` and a one-line comment. The docblock's "The request's project" paragraph has one new sentence. The analytics paragraph now says the load reruns only on a project switch.
- **Controls**, each seen red and then reverted:
  1. Without the `params.project` read, the first case fails (1 failed).
  2. Adding `void url.pathname`: "reads no property of the URL" fails (1 failed). The test's default `url` is a real URL, so only that case fails.
- **Instrument control:** a fourth case confirms that the recording proxy records a read.
- **Return shape:** unchanged (`analytics`, `defaultLocale`, `projectId`, `supabaseCookies`).
- `(voters)/(located)/layout.tracking.test.ts` was re-run and is green, with no voter load changed (T-265-42).
- **Greps:** `params.project` → 1 in `+layout.server.ts`; `url\.` → 0.

## Verification

- Frontend typecheck: 0 errors.
- `yarn test:unit`: 27/27 turbo tasks. Frontend: 13966 passed, 50 skipped.
- `yarn lint:check` exits 0; its project-id-reads guard finds 0 violations.
- `yarn format:check` exits 0.

### E2E

| Run dir | exit | void | run total | projects | baseline | delta | title pin |
| ------- | ---- | ---- | --------- | -------- | -------- | ----- | --------- |
| `tests/e2e-runs/265-09-perm-closed-project` | 0 | no `VOID-host-suspend.txt` | 1125 expected, 0 unexpected, 0 flaky, 0 skipped | all 140 projects green, 0 failed, 0 did not run | `E2E-EXPECTED.json` (1125) | 0 for every project | equal to `restack-mt-full/results.json` for all 140 projects |

- Preflight: 0 failures, 1 success. Stack restore: ok, with all four edge functions answering `OPTIONS 200`.
- Duration: 18:35:51 to 19:40:54 UTC, 3 workers (`E2E_SLOW_HOST=1`).

## Deviations from Plan

**1. [Rule 3 - blocking] Files outside `files_modified`:**
- `apps/frontend/src/lib/api/base/dataWriter.type.ts`: the job option types gained `project?`, and `abortAllJobs` gained `opts?`.
- `apps/frontend/src/lib/contexts/admin/adminContext.svelte.ts`: the job wrappers pass the page's project. The writer has no `page`, so the plan's fallback (a `project` parameter) needed a caller to fill it.
- `apps/frontend/src/lib/server/project/projectResolutionHandle.test.ts`: two route-id strings were updated to the new id.

**2. [Rule 2] Stale docs naming the old directory**, updated to `admin/[[project=uuid]]/(protected)`:
- `apps/docs/…/frontend/routing/+page.md`, `…/frontend/intro/+page.md`, `…/admin-app/+page.md`
- `apps/frontend/src/routes/README.md`
- `apps/frontend/src/lib/server/admin/jobs/README.md`
- `.claude/skills/openvaa-review/references/lenses/routes.md`

The docs workspace's Prettier reformatted two of the tables, and that formatting landed in the Task 2 commit.

**3. Left as is:**
- `tests/tests/specs/admin/admin-access.spec.ts:44`: a comment there still names `routes/admin/(protected)/subtreeCookieFilter.server.test.ts`. This phase forbids E2E spec edits.
- `apps/frontend/scripts/translation-review/keyUsage.test.ts:81` and `scripts/fixtures/assert-admin-kit-markup.input.svelte`: they use the old path as arbitrary fixture text.

**4. `buildRoute.test.ts` did not exist.** It was created for the current-page cases. The passed-param cases are in `route.test.ts`.

**5. One commit per task.** The phase constraint asks for one commit per task, so the TDD task has one commit, with its RED recorded above.

## Known Stubs

None.

## Self-Check: PASSED

- `apps/frontend/src/lib/routes/buildRoute.test.ts`: present.
- `apps/frontend/src/routes/admin/[[project=uuid]]/(protected)` and `apps/frontend/src/routes/api/admin/[[project=uuid]]/jobs`: present.
- Commits 9c9c435b0 and 05ee9bb6d: in `git log`.
- `tests/e2e-runs/265-09-perm-closed-project/exit`: `0`.
