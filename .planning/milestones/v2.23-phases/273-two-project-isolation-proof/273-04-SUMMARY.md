---
phase: 273-two-project-isolation-proof
plan: 04
subsystem: e2e-harness
tags: [host-mode, multi-tenant, e2e, scratch-spec, admin-app, planted-leaks, RES-05]
requires: ["273-03"]
provides:
  - "a unit `describe` of the protected layout's projectChoices for three admins of two projects in host mode, with two planted controls seen red"
  - "test (6) of two-project-isolation.scratch.spec.ts: the Admin App's landing, admission and bare-404 refusals on the central host for α, β and γ in parallel contexts"
  - "plants/P4-admission-per-user.patch, seen red in one run"
affects: [273-05, 273-06, 274]
tech-stack:
  added: []
  patterns: ["a page's refusal is read at its first answer, before any redirect is followed (walk `request().redirectedFrom()`), so a defence-in-depth redirect cannot pass as the final page's status"]
key-files:
  created:
    - .planning/workstreams/multi-tenant/phases/273-two-project-isolation-proof/plants/P4-admission-per-user.patch
  modified:
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/layout.server.test.ts
    - tests/tests/specs/_scratch/two-project-isolation.scratch.spec.ts
decisions:
  - "A3 holds: under P4 the protected layout's second line answers 307 to /admin/login?errorMessage=userNotAuthorized (and the session is signed out), not a bare 404, so the exact assertion goes red with the handle-only plant. No widened plant was needed."
  - "pageAnswer reads the first answer of the redirect chain. page.goto follows redirects and returns the last response, which under P4 was the login page (200, no location); the first P4 run therefore recorded status 200 rather than the 307 that is the real answer. The helper was changed, committed, and both runs were repeated (-2)."
  - "P4's cache lives in the handle factory's closure, not literally at module level. The handle is built once at module load, so it is equivalent: one map per server process, keyed by the session user's id."
metrics:
  started: 2026-12-21T11:27:00Z
  completed: 2026-12-21T12:12:00Z
  duration: ~45 min
  tasks: 2
  commits: 2
---

# Phase 273 Plan 04: The Admin App gates between two projects Summary

The Admin App keeps admins out of each other's projects at two levels:

- **Server load (unit test).** In host mode, the protected layout's `projectChoices` gives each of three admins of two projects only their own Admin App projects, ordered by name and with the request's project marked `current`.
- **Browser (test (6)).** On the central host, α, β and γ each land in their own first project, and γ reaches both projects. A foreign project answers a bare 404 on both its Admin App page and its jobs API: status 404, an empty body and no `location`. A tenant host's `/admin` also answers 404.

Two planted controls turned the unit cases red. Plant P4, which caches admission per user instead of per project, turned test (6) red at `α at /admin/<e2e-273-b> is answered a bare 404`, with (0)–(5) green.

## Commits

| Task | Commit | Message |
|---|---|---|
| 1 | `37636d55d` | test(273-04): the project choices of three admins in host mode |
| 2 | `0b9a92d48` | test(273-04): the Admin App gates between two projects on the central host |

## Task 1: the project choices of three admins (S3 ★ (b))

**`makeEvent`** now takes an optional trailing `projectId` (default `'proj-1'`). It sets both the URL's `project` param and `locals.projectId`, so every existing call is unchanged.

**The new `describe`**, "the Admin App's protected server load: the project choices of three admins in host mode", uses a host config with a selection registered. Rows are given with B listed before A, so the sort is exercised.

| Case | Rows | Request | Answer |
|---|---|---|---|
| α | B `entity` editor, A `project` admin | A | `[A current]` |
| β | B `project` admin | B | `[B current]` |
| γ on A | B, A `project` admin | A | `[A current, B]` |
| γ on B | B, A `project` admin | B | `[A, B current]` |

In every case `listCallerProjects` is called once, with `locals.projectId` set to the request's project.

**Results on the clean tree:**
- The 4 new cases pass, as they should: the code already exists.
- The file has 32 tests, all green. The path filter also matched the Contestant App's `layout.server.test.ts` (71 tests), and all 103 passed.
- `yarn typecheck` (frontend) has 0 errors.
- `yarn test:unit` passes 27/27 tasks.
- eslint and prettier are clean on the file.

**Planted controls.** Each was a temporary edit of `+layout.server.ts`, reverted with `git checkout --`, after which `git diff --quiet` passed.
1. **Admin-shape `.filter` dropped** (replaced by `.filter(() => true)`): α's case went red. It received `[A, B]`, so B (the candidate-editor row) appeared. The other three cases stayed green.
2. **`current` taken from the first row instead of `locals.projectId`**: α's case and γ-on-A went red, because the first row is B. β and γ-on-B stayed green, because their first row happens to be the request's project.

## Task 2: test (6) and plant P4

**Test (6)** is `two-project isolation: the Admin App admits each admin to their own projects only`. Its steps:
1. A Node `fetch` of `http://e2e-273-a.localhost:5173/admin` must answer 404.
2. Then `Promise.all` runs over three fresh contexts on `admin.localhost:5173`. Each context signs in through `createAdminLoginPage` and opens `/admin`:
   - **α** lands on `/admin/<A>`. It then opens `/admin/<B>` (`page.goto`) and `/api/admin/<B>/jobs/active` (an in-page `fetch` with `redirect: 'manual'`).
   - **β** does the same the other way round.
   - **γ** lands on `/admin/<A>`, then opens `/admin/<B>`. That answers 200, and the URL stays on B's home. Following Revision 2, this check asserts status and URL only.
3. Each refusal must equal `{ status: 404, body: '', location: null }`, with the message `<who> at <path> is answered a bare 404`.
4. The contexts are closed in `finally`.

The header list now has item 6. No `not.toBe(200)` appears, and the spec cites no planning path or plan id.

**P4** is two hunks in `namedProjectHandle.ts`:
- a `Map<userId, grants>` in the handle factory;
- in the named-project branch, the cached grants are used when present, and otherwise the first `readGrants` result is stored.

It passes `git apply --check`.

### Runs

Every run used `FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1 PLAYWRIGHT_EDGE_HOST_MODE=1 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<dir> --no-db-reset --no-watch --project scratch-two-project-isolation`. Before each run, `support-throttle-clear.psql` was applied (`DELETE 0`), and runs were made one at a time. None was void. Every preflight reported 0 failures and 1 success, with `E2E SERVED PROJECT OK …00e2 (host e2e.localhost)`. Every run had `frontend_mode=host` and `edge_mode=host`.

| # | Run dir | Tree | wrapper-exit / exit | Result | Verdict |
|---|---|---|---|---|---|
| 1 | `273-04-two-project` | the spec uncommitted (first `pageAnswer`), no plant | 0 / 0 | **7 passed** (47.7 s); expected 7, unexpected 0, skipped 0 | green; `passed 7, did not run 0` |
| 2 | `273-04-p4-admission-cache-red` | run 1's spec + P4 | 1 / 1 | (6) red: `β at /admin/<e2e-273-a> is answered a bare 404`, received **status 200**, the login page's HTML, no location; (0)–(5) green | the row's command exits 0; `passed 6, failed 1, did not run 0`. Superseded: see below |
| 3 | `273-04-two-project-2` | HEAD `0b9a92d48`, no plant | 0 / 0 | **7 passed** (48.7 s); expected 7, unexpected 0, skipped 0 | green; `passed 7, did not run 0` |
| 4 | `273-04-p4-admission-cache-red-2` | HEAD + P4 | 1 / 1 | (6) red: `α at /admin/<e2e-273-b> is answered a bare 404`, received `{ status: 307, location: "/admin/login?errorMessage=userNotAuthorized", body: "(a redirect, followed to …/admin/login?errorMessage=userNotAuthorized, answered 200)" }`; (0)–(5) green | the row's command exits 0; `passed 6, failed 1, did not run 0` |

**Revert check.** After each P4 run, the plant was reverted right after the wrapper exited (`git apply -R`), and `git diff --quiet -- apps/frontend/src tests/scripts` passed.

**psql after each run** found:
- `tenant_zone` NULL
- 0 `*.localhost` hosts
- 0 `test_project_%` helpers
- 0 `…273a01`/`…273b01` projects
- 0 `e2e-273-%` users

**Gates.** The plan's Task 2 `<automated>` verify passes in full: the latest green run is `-2` and the latest red run is `-red-2`. `yarn typecheck:tests`, `yarn lint:check` and `yarn format:check` all exit 0.

**A3 is settled: it holds.** Run 2's trace was read from `html/data/*.zip`, in the network log of each context:
- `GET /admin` → 303 to the own project.
- `GET /admin/<own>` → 200.
- `GET /admin/<foreign>` → **307** to `/admin/login?errorMessage=userNotAuthorized`, followed by `GET` of the login page → 200, with `session: null` in its data.

So under P4 the handle admits the foreign project. The protected layout, the second line, then refuses, and the universal load signs the admin out. That is a redirect, not a bare 404, so the handle-only plant is enough and no second hunk was needed. γ's foreign-project check is correctly green under P4, because γ is admin of both projects.

**Project test-count deltas against the last full run (`270.1-full-4`):**
- No canonical project changed: delta 0.
- The opt-in `scratch-two-project-isolation` now lists 7 tests, up from 6, against its ceiling of 8 by 273-05.
- The unit file `layout.server.test.ts` grew from 28 to 32 cases.

**Projects whose path this plan changed:** `scratch-two-project-isolation` only, and its targeted green run is `273-04-two-project-2`. No product source change was committed: the only file changed under `apps/frontend/src` is the unit test.

## Deviations from Plan

**1. [Rule 1 - Bug in the new test] `pageAnswer` read the last response of a redirect chain**
- **Found during:** Task 2, run 2 (the first P4 run)
- **Issue:** `page.goto` follows redirects and returns the final response. Under P4 the real answer was a 307 to the login page, but the helper reported the login page's 200 with no `location`. The assertion still went red, but it recorded the wrong answer. A refusal that redirected to a 404 page would also have been misread.
- **Fix:** the helper now walks `request().redirectedFrom()` to the first request. It reports that answer's status and `location`, and describes its body by where the redirects ended.
- **Files modified:** `tests/tests/specs/_scratch/two-project-isolation.scratch.spec.ts`
- **Commit:** `0b9a92d48`. Following W5, the green run (`-2`) and the P4 run (`-red-2`) were both repeated after the commit.

**2. [Minor] P4 is two hunks in one file, not one hunk (D-11).** The map has to be declared outside the per-request closure, and the read is several lines below it. Like P1 in 273-03, it is still one file and one leak, and it applies and reverts cleanly.

**3. [Minor] The task's single commit came after the first green and red pair, not before.** This follows the "one commit per task" order. The green run that counts (`-2`) was made at the committed HEAD.

## Operator items

- **None new.** 273-02's CLAUDE.md sentence naming `scratch-two-project-isolation` still stands, unapplied.
- **For 273-05:**
  - The listing is 7 tests against a ceiling of 8.
  - Under P5, test (6)'s γ check already asserts status and URL only.
  - `pageAnswer`, `apiAnswer`, `expectBare404`, `signedInOnCentralHost` and `adminHomeOf` are in the spec and can be reused.

## Known Stubs

None.

## Threat Flags

None. The unit test runs in-process with every reader mocked. Test (6) only reads the local dev server, through browser contexts on `admin.localhost` and one Node `fetch` to a tenant host. The P4 plant touched `apps/frontend/src` only while its own run was in flight.

## Self-Check: PASSED

- Commits `37636d55d` and `0b9a92d48` are in `git log`.
- `plants/P4-admission-per-user.patch` exists and passes `git apply --check`.
- These run directories exist: `273-04-two-project`, `273-04-p4-admission-cache-red`, `273-04-two-project-2` and `273-04-p4-admission-cache-red-2`.
- `git diff --quiet -- apps/frontend/src tests/scripts` passes.
