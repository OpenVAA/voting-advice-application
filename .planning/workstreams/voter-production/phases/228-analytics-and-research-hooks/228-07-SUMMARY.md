---
phase: 228-analytics-and-research-hooks
plan: 07
subsystem: frontend contexts and root layout
tags: [research, test-conditions, trackingId, survey, settings, app-context]
requires: ["228-05", "228-06"]
provides:
  - "surveyLink({ appSettings, visitId, trackingId }) filling {trackingId}"
  - "AppContext.research: { readonly testCondition; readonly holdsTrackingId } (own-enumerable handle)"
  - "AppContext.applyResearchParams(url: Pick<URL, 'search'>) (arrow field)"
  - "Condition-aware settings initializer (URL only) and re-merge (active condition)"
  - "trackingService({ …, testCondition: () => active, trackingId: () => research.trackingId })"
  - "Root layout afterNavigate → applyResearchParams(page.url) before startPageview"
affects: [228-09, 228-10, 228-11, 228-12, 228-13]
tech-stack:
  added: []
  patterns:
    - "#activeCondition $state initialised from the URL in a field initializer (SSR = hydration), then driven by the research session after hydration"
    - "Re-merge guarded by name change, so a navigation without a change assigns no new settings object"
key-files:
  created:
    - apps/frontend/src/lib/contexts/app/appContext.research.svelte.test.ts
  modified:
    - apps/frontend/src/lib/contexts/app/survey.svelte.ts
    - apps/frontend/src/lib/contexts/app/survey.svelte.test.ts
    - apps/frontend/src/lib/contexts/app/appContext.svelte.ts
    - apps/frontend/src/lib/contexts/app/appContext.type.ts
    - apps/frontend/src/lib/contexts/app/appContext.spread.svelte.test.ts
    - apps/frontend/src/lib/contexts/app/appContext.settingsRemerge.svelte.test.ts
    - apps/frontend/src/lib/contexts/app/appContext.actingAs.svelte.test.ts
    - apps/frontend/src/lib/contexts/app/appContext.dataConsent.svelte.test.ts
    - apps/frontend/src/lib/contexts/app/appContext.popupCountdown.svelte.test.ts
    - apps/frontend/src/lib/contexts/voter/voterContext.svelte.ts
    - apps/frontend/src/lib/contexts/contestant/contestantContext.svelte.ts
    - apps/frontend/src/lib/contexts/admin/adminContext.svelte.ts
    - apps/frontend/src/routes/+layout.svelte
    - apps/frontend/src/routes/layout.tracking.svelte.test.ts
key-decisions:
  - "research.testCondition reads the active condition (the one whose variant the settings hold), not the session's raw read"
  - "applyResearchParams takes Pick<URL, 'search'>: SvelteKit's page.url is a read-only URL whose searchParams is not a URLSearchParams"
  - "The tracking thunk reads the active condition, so batches name the variant actually applied"
metrics:
  duration: ~45 min
  completed: 2026-12-21
requirements: [ANLT-02, ANLT-03]
---

# Phase 228 Plan 07: Research Parameters Wired into the App Summary

A research link now selects a test condition and keeps a trackingId for the tab, and both reach the batches and the survey link. The app context holds a `researchSession()`; its settings initializer applies the variant `?testCondition=` names in the URL (validated against the payload's `testConditions`, no storage read, so the server and the hydrating client agree); the root layout's `afterNavigate` calls `applyResearchParams(page.url)` first, which stores valid parameters, applies a stored condition on a reload, keeps the stored one for an unknown name (D-12), and re-merges the settings only when the active name changes. The re-merge on a new loader payload keeps the active condition. The tracking service and the survey producer read the trackingId; the context exposes only `research { testCondition, holdsTrackingId }`.

## Tasks

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1+2 | The survey link's `{trackingId}`; the app context's research surface and condition-aware settings | e8e789d13 | survey.svelte.ts (+test), appContext.svelte.ts, appContext.type.ts, five appContext tests, appContext.research.svelte.test.ts (new), voter/contestant/admin context declarations |
| 3 | The root layout applies the parameters after each navigation | bf20f4f2f | +layout.svelte, layout.tracking.svelte.test.ts, appContext(.type).ts signature |

Tasks 1 and 2 are one commit, as the plan allowed: the survey producer's new required input breaks `check` at the app context call site until Task 2 lands.

## Verification

- RED then GREEN: survey 3 red (fill, whitespace, empty); layout 1 red (call and order). For the app context, the implementation was written before the new test file; controls instead: dropping the fourth argument of the initializer and of the re-merge turns "applies the variant the URL names at construction" and "keeps the active condition's variant over a new loader payload" red.
- Counts: `survey.svelte.test.ts` 10 (+4, incl. `{vaaSessionId}` stays literal); `appContext.research.svelte.test.ts` 8 (new: URL variant at construction with no storage write, unknown name, apply + store both keys, reload applies the kept condition, no new settings object without a name change, unknown keeps stored, later valid replaces, payload re-merge keeps the variant); `appContext.spread.svelte.test.ts` +2 (`research` / `applyResearchParams` in the member list and surviving the spread; the held trackingId value appears on no member or member's field, while the tracking and survey producers get it); `layout.tracking.svelte.test.ts` 4 (+1). `src/lib/contexts/app` + `src/routes`: 110 files, 2473 pass.
- `(located)/layout.tracking.test.ts` green (5). No `+*.ts` route file changed since 228-01's plan commit; no `view-transition-name` added.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. ESLint and Prettier clean.
- Full frontend unit suite after the last commit of plans 05, 08 and 07: 545 files passed (1 skipped), 14535 tests passed, 33 skipped (228-06 close: 543 files, 14495 tests; +2 files, +40 tests).

## E2E

No E2E run, delta 0 (browser proof in plan 12).

## Deviations from Plan

**1. [Rule 3 - Blocking] The voter, contestant and admin contexts declare `research` and `applyResearchParams`.** They `implements` their context types, which extend `AppContext`, and declare every inherited member; `inheritContextMembers` already forwards both (a data-property handle and an arrow field).

**2. [Rule 3 - Blocking] Four more appContext test files mock `persistedState` without `sessionStorageState`.** `actingAs`, `dataConsent`, `popupCountdown` and `settingsRemerge` gained an inert `sessionStorageState` stub (nothing kept); the spread test's stub holds a trackingId so the withholding case means something.

**3. [Rule 3 - Blocking] `applyResearchParams(url: Pick<URL, 'search'>)` instead of `URL`.** `page.url` is typed as a read-only URL whose `searchParams` is `ReadonlyURLSearchParams`, which `readTestConditionParam` and `applyParams` (typed `URLSearchParams`) refuse. The context builds `new URLSearchParams(url.search)`; the initializer does the same with `page.url.search`.

**4. New test file** `appContext.research.svelte.test.ts` (the remerge file's persistedState mock and `browser: false` do not fit real sessionStorage).

**5.** In `applyResearchParams`, when the loader payload is absent or an error, the active name is updated but no re-merge is done (there are no conditions then, and a merge without a payload would replace the effective settings with the bare defaults).

## Notes for later plans

- Plan 09 (privacy page): read `ctx.research.testCondition` and `ctx.research.holdsTrackingId` (never destructure `research`). Values are `undefined`/`false` until the first post-hydration `applyResearchParams`, except a URL-selected condition, which is set from construction.
- Plan 10 (docs): the variant applies to page settings only (D-12); a URL condition is applied in the SSR render, a stored one after hydration (a brief base-settings render on a reload without the parameter).
- Plan 12 (E2E): a visit with `?testCondition=B&trackingId=r_1` writes `appContext-testCondition` / `appContext-trackingId` to sessionStorage; visits without them write nothing. The batch carries the fields only when non-pageview events are sent; the survey link fills `{trackingId}`.
- Plan 13: no load changed; `voter-results-redraw` and `cold-entry-dataroot` remain the browser check of T-228-15.

## Self-Check: PASSED
