---
phase: 265-request-scoped-project-resolution
plan: 07
subsystem: frontend-adapter-project-scoping
tags: [multi-tenant, project-resolution, adapter, analytics, admin-jobs, interleave]
requires:
  - "projectId required (string | null) on every AdapterSource arm (265-06)"
  - "App.Locals.projectId (265-04)"
provides:
  - "SupabaseAdapterConfig.projectId required (string | null), with no environment fallback"
  - "the projectless session-only adapter: its project reads throw `No project for this page`"
  - "TEST_PROJECT_ID (apps/frontend/src/lib/testing/testProject.ts)"
  - "requestStamp(projectId, origin); handleUsageRequest / handleClientErrorRequest take the request's project"
  - "RES-04 interleave proofs: admin jobs (jobProject.test.ts) and the analytics memo's read"
affects: [265-08, 265-10, 265-11, 270]
tech-stack:
  added: []
  patterns: ["project read through a throwing getter at call time, never at construction", "drop before settings: a projectless usage request answers 204 after the header checks"]
key-files:
  created:
    - apps/frontend/src/lib/testing/testProject.ts
    - apps/frontend/src/lib/server/admin/features/jobProject.test.ts
  modified:
    - apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.ts
    - apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.type.ts
    - apps/frontend/src/lib/api/dataProvider.ts
    - apps/frontend/src/lib/utils/constants.ts
    - apps/frontend/src/lib/server/analytics/stamp.ts
    - apps/frontend/src/lib/server/analytics/relay.ts
    - apps/frontend/src/lib/server/analytics/runtime.ts
    - apps/frontend/src/lib/server/clientErrors/runtime.ts
    - apps/frontend/src/routes/api/usage/+server.ts
    - apps/frontend/src/routes/api/client-error/+server.ts
decisions:
  - "The `locals` arm of resolveAdapterConfig refuses a null project as well as an absent one (`== null`), so it never yields null"
  - "The relay's projectless drop sits after Sec-GPC and same-origin and before settingsFor; the client-error forward checks the project after the provider check and before building the event"
  - "Task 2 was committed before Task 1, so each commit typechecks: Task 1 removes `constants.PUBLIC_PROJECT_ID`, which the old stamp read"
metrics:
  duration: "~205 min (of which the two E2E runs ~72 min)"
  completed: 2026-12-15
  tasks: 3
  files: 34
---

# Phase 265 Plan 07: No environment path to a project Summary

The Supabase adapter can now be built only for a project it is given. `SupabaseAdapterConfig.projectId` is required (`string | null`), and the env fallback, `DOCUMENTED_DEFAULT_PROJECT_ID`, `PROJECT_ID_REMEDY` and the `constants` key are gone. `null` builds the projectless session-only writer: its project reads throw `No project for this page`, and its session methods still work. Usage and client-error events now carry `locals.projectId`. A request with no project is dropped. The admin jobs and the analytics memo each have an interleave proof, and each proof was shown to fail against a planted unkeyed variant.

Operator round: all ★ (Q8 and P4 applied as written).

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 2 | Analytics and client errors stamped with the request's project; drop with none (TDD) | 7d81eab38 |
| 1 | Remove the environment fallback; name the project in every test; reword messages and comments (TDD) | 8f9770c71 |
| 3 | RES-04 interleave proofs for the admin jobs and the analytics memo | 406e088a2 |

### Task 1
- **RED:** 6 cases failed.
  - `supabaseAdapter.test.ts`, 4 cases: the empty/blank message, the canonical-uuid message without the variable, the projectless getter throw, and the projectless project-scoped rejection.
  - `dataProvider.test.ts`, 2 cases: `null` passed through on the `client`/`browser` arms, and the `locals` arm never yielding `null`.
  - Two cases were green before the change, because they assert behaviour that already held: "does not consult the environment" (a non-empty config already overrode the environment) and "constructs without throwing" (`null` then fell back to the environment).
- **GREEN:** `yarn vitest run src/lib/api`: 1264 passed, 50 skipped. Typecheck: 0 errors.
- **Constructor-read control:** `void this.projectId;` was added to the mixin constructor. 4 projectless cases went red, including "constructs without throwing and without a client request". The line was then reverted.
- **Project readers.** `grep -n "this.projectId\|#projectId" -r apps/frontend/src/lib/api/adapters/supabase --include=*.ts | grep -v test` gives 42 lines.
  - In the mixin, `#projectId` is written only in the constructor (`this.#projectId = resolveProjectId(config.projectId)`, line 67, which stores the value and makes no getter read). It is read only inside the `projectId` getter (lines 89–90). `scopedFrom` reads `this.projectId` as its first statement when called (line 101).
  - Every other line is inside a method body: the provider's RPCs, the admin writer's RPCs and edge calls, the data writer's `#accountAccess`, its RPCs, and the `getEntityUserData` comparison.
  - The four concrete constructors (`SupabaseDataProvider`, `SupabaseDataWriter`, `SupabaseAdminWriter`, `SupabaseFeedbackWriter`) only call `super(config)`; the data writer also stores `verifySession`. No field initialiser reads the project.
- **Test files changed: 20 constructions gained a project.**
  - `supabaseAdapter.concurrency.test.ts`: 3
  - `adminWriter/supabaseAdminWriter.test.ts`: 1
  - `dataProvider/supabaseDataProvider.colors.test.ts`: 1
  - `dataProvider/supabaseDataProvider.test.ts`: 11
  - `dataWriter/supabaseDataWriter.test.ts`: 3, one of them a cast config
  - `feedbackWriter/supabaseFeedbackWriter.test.ts`: 1, now parametric, with the `constants` mock removed
  - Also changed:
    - `supabaseAdapter.test.ts`: rewritten, with its `build` defaulting to `TEST_PROJECT_ID`
    - `getUserRoundTrip.test.ts`: the locals literal now uses `TEST_PROJECT_ID`
    - `server/admin/requireAdminIdentity.test.ts`: `constants.PUBLIC_PROJECT_ID` replaced by `TEST_PROJECT_ID`
    - `dataProvider.test.ts`: the null cases
  - The adapter specs' `publicEnv` mocks lost their now-unused `PUBLIC_PROJECT_ID` entry.
  - Unchanged:
    - `dataWriter/supabaseDataWriter.integration.test.ts` and `adminWriter/supabaseAdminWriter.integration.test.ts`, which already pass `DEFAULT_PROJECT_ID` or their own project
    - `sessionGone.test.ts`, which builds no adapter
    - `eslint-adapter-singleton-guard.test.ts`, whose fixtures are lint text that the rule matches regardless of the argument
- **Greps:**
  - The `<verify>` `PUBLIC_PROJECT_ID` grep prints nothing.
  - `grep -c PUBLIC_PROJECT_ID constants.ts` → 0
  - `grep -c fourteen supabaseAdapter.ts` → 0
  - `grep -c "WR-03\|162-REVIEW" requireAdminIdentity.ts` → 0
- **Docs:** the `data-api-and-adapters` page has a new "The project" section, and its arms and snippet now name `projectId`.

### Task 2
- **RED:** 14 cases failed: the stamp file (6), the relay's projectless drop, the clientErrors per-request stamp, 2 runtime cases, and 2 cases in each endpoint spec.
  - Four cases were green before the change, because they pin existing behaviour: the client-error no-project case (it passed vacuously, since the old forward threw inside the handler's swallow), the Sec-GPC/same-origin-before-project order, and the per-host origin cases for the relay and the client-error handler.
- **GREEN:** 342/342 across `src/lib/server/analytics`, `src/lib/server/clientErrors`, `routes/api/usage` and `routes/api/client-error`.
- **Removal controls**, each seen red and then restored:
  - Relay: deleting `if (project === '') return 204;` failed `relay: the project's analytics switch > drops a request with no project with 204, reading neither its settings nor its body`.
  - Client-error forward: deleting `if (stamp.project === '') return;` failed `handleClientErrorRequest: the request's project > with no project, writes the line, queues nothing and reads no settings`.
- **Per-host cases:**
  - The relay, with server origin `https://t1.vaalit.example`, accepts `Origin: https://t1.vaalit.example` (and reaches `settingsFor`). It answers 403 to `https://t2.vaalit.example` and to `http://localhost:5173`.
  - The client-error handler queues an event for t1 and answers 403 to t2.
- **Two projects:** two usage requests through the real stamp and relay, for A and B, enqueue events whose `project` is A and B respectively.
- **Greps:** `grep -c constants stamp.ts` → 0. `locals.projectId` appears once in each endpoint.

### Task 3
- `jobProject.test.ts` runs three combinations: condensation×2, questionInfo×2, and condensation + questionInfo.
  - Job A's first await (`safeGetSession`) is held on a deferred while job B runs to its end.
  - Asserted:
    - B reads and writes before A
    - the `createAdminWriter` sources are `[B, A]`
    - every `loadElectionData` read and every `updateJobRecord` write carries its own job's project
- **Controls**, each seen red and then reverted:
  1. **Job fixed project:** `projectId: '…000a'` in both features' `jobSource`. All 3 cases of `admin jobs write under their own request's project > two interleaved jobs (…) each build, read and write for their own project` failed.
  2. **Analytics single slot:** `entries.get/set("single-slot")`. 4 failed, among them the existing `answers each project its own value when two reads settle out of order, and goes on doing so with no further read` and the new case.
  3. **Analytics constant read:** `read("pA", …)` in `boundedRead`. 5 failed, among them the new `reads each project the request asked for, A then B, never a constant`.
- The interleave case and its single-slot control are recorded as RES-04 evidence for the analytics memo.

## Verification

- `yarn test:unit`: 27/27 turbo tasks. Frontend: 13952 passed, 50 skipped (plan 06: 13935, so +17).
- `yarn lint:check`, `yarn format:check` and the frontend typecheck all exit 0.

### E2E

| Run dir | exit | void | run total | project passed / failed / did not run | baseline | delta | title pin |
| ------- | ---- | ---- | --------- | ------------------------------------- | -------- | ----- | --------- |
| `tests/e2e-runs/265-07-perm-closed-project` | 0 | no `VOID-host-suspend.txt` | 1125 expected, 0 unexpected, 0 flaky, 0 skipped | all 140 projects green | `E2E-EXPECTED.json` (1125) | 0 for every project | equal to `restack-mt-full/results.json` for all 140 projects |
| `tests/e2e-runs/265-07-analytics-consent-free` (`PLAYWRIGHT_ANALYTICS_STANDALONE=1 ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free`) | 0 | no | 7 expected (with setup and teardown) | 5 / 0 / 0 | `restack-mt-full-consent-free` (7 in the run, 5 in the project) | 0 | equal to `restack-mt-full-consent-free/results.json` (3 projects) |

- **Preflight:** 0 failures and 1 success in each run.
- **Stack restore:** ok in both.
- **Duration:** run 1 took 70 min on 3 workers (`E2E_SLOW_HOST=1`), and run 2 about 50 s.

## Deviations from Plan

**1. Commit order.** Task 2 (7d81eab38) was committed before Task 1 (8f9770c71). Task 1 deletes `constants.PUBLIC_PROJECT_ID`, which the old `stamp.ts` read, so committing Task 1 first would have left a commit that does not typecheck.

**2. [Rule 3 - blocking] Files outside `files_modified`:**
- `apps/frontend/src/lib/api/dataProvider.test.ts`: its "passes null as absent" case became "passes null as null", and the `locals`-arm null case was added. The `publicEnv` mock lost its project.
- `apps/frontend/src/lib/server/admin/requireAdminIdentity.test.ts`: it imported `constants.PUBLIC_PROJECT_ID`, which no longer exists.
- `apps/frontend/src/routes/api/usage/server.test.ts` and `routes/api/client-error/server.test.ts`: the endpoints now read `locals`. Their event proxy admits `locals` and, within it, only `projectId`, and asserts that pass-through.

**3. [Rule 1] The `locals` arm refuses `null`.** `resolveAdapterConfig` compared the project with `=== undefined`. A `null` would have reached the adapter as the projectless form, so the check is now `== null`, as the behaviour "the `locals` arm never yields `null`" requires.

**4. Interleave point.** The jobs are held at their first await (`safeGetSession`), before the writer is built, rather than at the data load. Job A therefore builds its source after job B has run, which is the order in which a fixed or shared project would show.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register:
- T-265-29: the environment-not-consulted case.
- T-265-30: the job interleave test, with its fixed-project control.
- T-265-31: the two-project relay and runtime cases.
- T-265-32: the drop, with its removal control.
- T-265-33: the single-slot and constant-read controls.
- T-265-52: the projectless cases, with the constructor-read control.
- T-265-53: the per-host cases.
- T-265-34: the reworded messages.

## Self-Check: PASSED

- FOUND: apps/frontend/src/lib/testing/testProject.ts, apps/frontend/src/lib/server/admin/features/jobProject.test.ts
- FOUND commits: 7d81eab38, 8f9770c71, 406e088a2
- FOUND: tests/e2e-runs/265-07-perm-closed-project/exit = 0, tests/e2e-runs/265-07-analytics-consent-free/exit = 0
