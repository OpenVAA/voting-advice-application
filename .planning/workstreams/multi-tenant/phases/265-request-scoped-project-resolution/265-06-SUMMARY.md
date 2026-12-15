---
phase: 265-request-scoped-project-resolution
plan: 06
subsystem: frontend-adapter-project-scoping
tags: [multi-tenant, project-resolution, adapter-source, default-locale, oidc, browser-writers]
requires:
  - "AdapterSource arms carrying projectId; root data projectId (265-05)"
  - "App.Locals.projectId (265-04)"
provides:
  - "requirePageProjectId() / pageProjectIdOrNull() reading page.data.projectId at call time (apps/frontend/src/lib/contexts/utils/pageProject.ts)"
  - "projectId required (string | null) on the client and browser arms of AdapterSource"
  - "createProjectDefaultLocaleReader(projectId) and createProjectDefaultLocaleHandle(source, createReader(event)), the seam Phase 268 extends"
  - "init reads the pinned project's default locale in single mode only"
affects: [265-07, 265-08, 265-10, 265-11, 268, 270]
tech-stack:
  added: []
  patterns: ["page project read per call, never cached", "session-only browser writer (projectId null) on projectless pages", "reader chosen per request from event.locals.projectId"]
key-files:
  created:
    - apps/frontend/src/lib/contexts/utils/pageProject.ts
    - apps/frontend/src/lib/contexts/utils/pageProject.test.ts
    - apps/frontend/src/lib/contexts/utils/prepareDataWriter.test.ts
    - apps/frontend/src/hooks.init.test.ts
  modified:
    - apps/frontend/src/lib/api/dataProvider.ts
    - apps/frontend/src/lib/contexts/utils/prepareDataWriter.ts
    - apps/frontend/src/lib/contexts/utils/prepareAdminWriter.ts
    - apps/frontend/src/lib/contexts/app/appContext.svelte.ts
    - apps/frontend/src/lib/contestant/utils/readAnswersLocked.ts
    - apps/frontend/src/lib/server/contestant/registrationGuard.ts
    - apps/frontend/src/routes/api/oidc/authorize/+server.ts
    - apps/frontend/src/routes/api/oidc/callback/+server.ts
    - apps/frontend/src/lib/server/admin/features/condenseArguments.ts
    - apps/frontend/src/lib/server/admin/features/generateQuestionInfo.ts
    - apps/frontend/src/lib/server/analytics/projectAnalytics.ts
    - apps/frontend/src/lib/server/i18n/projectDefaultLocale.ts
    - apps/frontend/src/hooks.server.ts
decisions:
  - "readAnswersLocked rejects with 'No project on this page' (the project read sits before its try), as the plan's behaviour asks; it is never called on a projectless page"
  - "OIDC authorize and callback answer 404 for a request with no project as their first step, before any cookie or provider work"
  - "Admin job features refuse a start with no project right after the job-id guard, before the session lookup"
  - "With the real memo, only the build's base locale is applied, so the interleave case's second project is distinguished by the fallback (its disagreeing column refused) rather than by a second applied locale"
metrics:
  duration: "~135 min (of which the two E2E runs ~68 min)"
  completed: 2026-12-15
  tasks: 3
  files: 36
---

# Phase 265 Plan 06: Every adapter names its project Summary

Every adapter the application builds now names a project, and the compiler enforces it: `projectId` is required (`string | null`) on the `client` and `browser` arms of `AdapterSource`. Browser writers read the page's project at call time. Server sites that build their own client pass the request's project, or the project they are asked about. The default-locale handle reads each request's own project through `createReader(event)`. `init` reads the pinned project in `single` mode and skips the read in `host` mode.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | Browser sites read the page's project; projectless pages keep a session-only writer (TDD) | e0bd55fba |
| 2 | Server sites that build their own client name the project; the request's origin asserted (TDD) | 866351a79 |
| 3 | Default-locale handle per request; `init` per mode; arms required (TDD) | 8463ce116 |

### Task 1
- **RED:** 10 cases failed:
  - `pageProject.test.ts` could not import the module
  - 4 in `prepareDataWriter.test.ts`
  - 5 in `readAnswersLocked.test.ts`
  - the projectless mount/logout case in `adminContext.svelte.test.ts`
- **GREEN:** 1205/1205 in `src/lib/contexts` and `src/lib/contestant/utils`.
- **Require-form control:** `prepareDataWriter` was switched to `requirePageProjectId()`. Three cases went red: the projectless mount/logout case, the projectless forgot-password case and the session-only-writer case. The code was then restored.
- `adminContext.svelte.test.ts` now runs the **real** `prepareDataWriter`, with `createDataWriter` faked. As a result, the page project mocked in that file is what the writer is built with.
- **Forgot-password pin:** a `requestPasswordRecovery` that rejects with `No project for this page`, sent through `sendEntryLink`, resolves `undefined`. No unhandled rejection is raised. This case was green from the start, because `EntryFlowHolder.send` already catches.
- **Forgot-password on a projectless page:** the page shows its "email sent" page and sends no mail. Today `prepareDataWriter` passes `null` on as absent, so the adapter's environment project stands in, and in `single` mode a projectless page never occurs. From plan 265-07, the projectless adapter refuses before any request. Admin password recovery on the central host is Phase 270's (EDGE-01/02).
- The feedback writer's throw on a projectless page comes from `requirePageProjectId`, which `pageProject.test.ts` covers. It has no case of its own, because no appContext test is in this plan's files.
- Browser-arm grep, `grep -n "browser: true" -r apps/frontend/src --include=*.ts --include=*.svelte | grep -v test | grep -v projectId`: the one remaining line is `dataProvider.ts:87`, the error-message string `Pass { locals }, { client } or { browser: true }.` The type declaration line carries `projectId`.

### Task 2
- **RED:** 15 cases failed:
  - the analytics memo reader
  - the guard: the project read, plus 3 no-project cases
  - 4 job-feature cases
  - authorize: the per-host case, 2 × 404, the provider source
  - callback: the per-host case, the 404
- **GREEN:** 3136/3136 in `src/lib/server` and `src/routes`.
- **Per-host OIDC:** with origin `https://t1.vaalit.example`:
  - authorize gives the JAR a `redirect_uri` of `https://t1.vaalit.example/api/oidc/callback`
  - the callback's token exchange uses the same URI
  - both build for `P`
  - with no project, both answer 404 and build no adapter
- **Identity-provider same-origin check:** with server origin `https://t1.vaalit.example`, it accepts that origin and refuses `https://t2.vaalit.example`. This case pins existing behaviour, as research Finding 7 says. It was green from the start, because the route already passes `url.origin`.
- `loadElectionData` needed no code change, since its `AdapterSource` parameter now carries the job's project. Only its TSDoc changed. `register/+page.server.ts` and `register/code/email/+page.server.ts` pass the whole event and are unchanged.

### Task 3
- **RED** (new tests against the HEAD `projectDefaultLocale.ts`): 3 failed — the reader's project, the interleave case and the no-project case. `hooks.init.test.ts` against the HEAD `hooks.server.ts`: 2 of 3 failed, the `single` read of the pinned project and the `host` skip.
- **GREEN:** 39/39 in `src/lib/server/i18n`, and 12/12 across `hooks.init.test.ts` and `hooks.server.test.ts`.
- **Ignore-the-event control:** in the case `createProjectDefaultLocaleHandle > serves two interleaved requests of two projects their own project's default locale`, the handle was given `() => createProjectDefaultLocaleReader(PROJECT)`. The case failed (1 failed, 38 passed), and passed again once the test was restored.
- **Interleave case:** this runs over the real memo, with `baseLocale: a`. A's column answers `a`, and B's answers `b`. B settles first. Request A sees `a` both on its locals and in its scope. Request B sees the fallback on both, because its disagreeing column is refused. The providers were built for `[A, B]`.
- The follow test's interleave case now reads `event.locals.projectId` instead of a mutable closure, and its constructions pass a project.
- **Arms required:** after the change, typecheck named only test files, listed under deviation 3, and no production site. Typecheck: 0 errors.
- **Greps:**
  - `grep -c "projectId: string | null" dataProvider.ts` → 2
  - `grep -c "event.locals.projectId" projectDefaultLocale.ts` → 3
  - `grep -n "createProjectDefaultLocaleReader()" ... | grep -vc test` → 0
- **Null-site grep** (`projectId: null|projectId ?? null|pageProjectIdOrNull`, excluding tests):
  - Adapter constructions with a possibly-null project:
    - `prepareDataWriter.ts:20` (`pageProjectIdOrNull()`)
    - `admin/(protected)/+layout.ts:71` (the refusal writer, `projectId ?? null`)
  - Other matches, which are data rather than adapter constructions:
    - `pageProject.ts` itself
    - the 265-05 server loads' `projectId: locals.projectId ?? null` (root, `(located)`, both admin feature pairs)
    - the projectless root payload's `projectId: null` in `+layout.ts`

## Verification

- `yarn test:unit`: 27/27 turbo tasks; frontend 13935 passed, 50 skipped (plan 05: 13902, so +33).
- `yarn lint:check`, `yarn format:check` and the frontend typecheck all exit 0.

### E2E

| Run dir | exit | void | run total | project passed / failed / did not run | baseline | delta | title pin |
| ------- | ---- | ---- | --------- | ------------------------------------- | -------- | ----- | --------- |
| `tests/e2e-runs/265-06-perm-closed-project` | 0 | no `VOID-host-suspend.txt` | 1125 expected, 0 unexpected, 0 flaky, 0 skipped | all 140 projects green | `E2E-EXPECTED.json` (1125) | 0 for every project | equal to `restack-mt-full/results.json` for all 140 projects |
| `tests/e2e-runs/265-06-analytics-consent-free` (`PLAYWRIGHT_ANALYTICS_STANDALONE=1 ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free`) | 0 | no | 7 expected (with setup and teardown) | 5 / 0 / 0 | `restack-mt-full-consent-free` (7 in the run, 5 in the project) | 0 | equal to `restack-mt-full-consent-free/results.json` |

- **Preflight:** 0 failures and 1 success in each run.
- **Stack restore:** ok in both.
- **Duration:** run 1 took 67 min on 3 workers (`E2E_SLOW_HOST=1`), and run 2 about 1 min.
- `analytics-consent-free` is not part of the full run, so it has no key in `E2E-EXPECTED.json`. Its baseline is the restack's standalone run.

## Deviations from Plan

**1. [Rule 3 - blocking] Route specs outside `files_modified` gave their `locals` literal the project.** The guard now offers nothing on a request with no project, so these specs' cases went red. Each was given `projectId: '00000000-0000-0000-0000-000000000001'`. The error-page spec's provider assertion also gained the project. Commit 866351a79.
- `apps/frontend/src/routes/contestant/register/page.server.test.ts` (2 cases)
- `.../register/code/sign-in/page.server.test.ts` (25)
- `.../register/identity-provider/error/page.server.test.ts` (3)

**2. [Rule 2 - must_have proof] New `apps/frontend/src/hooks.init.test.ts`.** The must_have "init reads the pinned project in `single` and skips in `host`" had no test home in `files_modified`. The new file mocks `$app/env` (production) and the start-up, shutdown, resolution and memo seams. It holds three cases: the `single` read of the pinned project, the `single` refusal on disagreement, and the `host` skip. Commit 8463ce116.

**3. [Rule 3 - blocking] Test constructions given the project once the arms became required.** Each got the literal project (`PROJECT` in `dataProvider.test.ts`, which is the same literal). Commit 8463ce116.
- `apps/frontend/src/lib/api/dataProvider.test.ts` (10 constructions)
- `apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.concurrency.test.ts` (2)
- `apps/frontend/src/lib/server/analytics/relay.test.ts` (1)

**4. Interleave values.** The plan's example pair (`fi`/`sv`) cannot both be applied by the real memo, which accepts only the build's base locale; Phase 268 changes that rule. The case instead distinguishes the two projects by an applied locale (A) and the fallback (B). The ignore-the-event control turns B's answer into A's, so it still fails.

**5. Two cases green before implementation.** The forgot-password rejection pin (Task 1) and the identity-provider per-host origin case (Task 2) were green before any implementation. Both assert behaviour that already held, which is what the plan asks of them. Every other `<behavior>` case was seen red first.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register:
- T-265-58: the arms are required, which the compiler checks.
- T-265-24: interleave case plus the ignore-the-event control, seen red.
- T-265-25: the per-call read case.
- T-265-28: the guard's no-project cases.
- T-265-50: the projectless mount and logout case, with the require-form control seen red.
- T-265-51: the per-host OIDC and origin cases.

## Self-Check: PASSED

- FOUND: apps/frontend/src/lib/contexts/utils/pageProject.ts, pageProject.test.ts, prepareDataWriter.test.ts, apps/frontend/src/hooks.init.test.ts
- FOUND commits: e0bd55fba, 866351a79, 8463ce116
- FOUND: tests/e2e-runs/265-06-perm-closed-project/exit = 0, tests/e2e-runs/265-06-analytics-consent-free/exit = 0
