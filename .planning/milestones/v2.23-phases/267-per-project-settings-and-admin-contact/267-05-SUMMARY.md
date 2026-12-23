---
phase: 267-per-project-settings-and-admin-contact
plan: 05
subsystem: frontend
tags: [analytics, settings, tracking, memo, multi-tenant]
requires:
  - phase: 267-01
    provides: "StoredSettingsSchema.analytics with enabled, consentMode, visitIdMode; DynamicSettings.analytics.enabled (shipped true); the mode vocabularies"
  - phase: 267-04
    provides: "get_public_app_settings answers the four analytics members, each valid, JSON null or \"invalid\""
provides:
  - "effectiveProjection / effectiveModes (apps/frontend/src/lib/analytics/effectiveProjection.ts): the deployment projection with the project's stored modes applied; enabled false switches off, never on"
  - "trackingService's send-policy input passes the projection through effectiveProjection with the project's analytics settings"
  - "SupabaseDataProvider.getPublicAnalyticsSettings(projectId): the named project's validated analytics member ({} when refused); the closed-project answer carries the switch and modes"
  - "createProjectAnalyticsSource / projectAnalytics (apps/frontend/src/lib/server/analytics/projectAnalytics.ts): project-keyed memo, 60 s window, 10 s first-read bound, last good value kept, undefined when never read"
affects: [267-07, 267-08, 267-09, 265]
tech-stack:
  added: []
  patterns:
    - "Server cache keyed by project from its first line: one Map<project, {value, fetchedAt, inFlight, failing}>"
    - "One pure function applied at the one line that feeds the browser's send policy"
key-files:
  created:
    - apps/frontend/src/lib/analytics/effectiveProjection.ts
    - apps/frontend/src/lib/analytics/effectiveProjection.test.ts
    - apps/frontend/src/lib/server/analytics/projectAnalytics.ts
    - apps/frontend/src/lib/server/analytics/projectAnalytics.test.ts
  modified:
    - apps/frontend/src/lib/contexts/app/tracking/trackingService.svelte.ts
    - apps/frontend/src/lib/contexts/app/tracking/trackingService.svelte.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts
decisions:
  - "getPublicAnalyticsSettings parses only the analytics root (`{ analytics: storedPublicSettings(data).analytics }`) with parseWithPartialPreserve and StoredSettingsSchema, so an invalid sibling root (e.g. servedEntityTypes) is not reported by the analytics read; the closed-project branch still parses all seven values."
  - "The first-read bound is an exported constant DEFAULT_FIRST_READ_TIMEOUT_MS = 10_000, so the test can assert the default directly."
  - "The memo's read is wrapped in Promise.resolve().then(...) so a read that throws synchronously is caught; settingsFor never rejects."
requirements-completed: []  # CFG-02, CFG-03, CFG-04: browser and memo halves; plan 07 (relay) and 09 (full run) finish them
metrics:
  duration: "about 2 h 15 min (of which about 1 h 50 min E2E)"
  completed: 2026-12-14
---

# Phase 267 Plan 05: per-project analytics reach the send policy and the server memo Summary

A project's stored analytics switch and consent and visit-id modes now reach both places that decide what is sent. In the browser, `effectiveProjection` applies them at the one line that feeds the send policy. On the server, a memo keyed by project answers them for the relay that plan 07 builds. A closed project's anonymous settings answer carries them too. A project that stores none of them gets exactly the deployment's projection.

Plan start: `efa452ac6`.

## Operator round

Every item is at the ★ except Q2, which carries the operator's answer and is not a stop. A10 (the 10 s first-read bound) and P1 (the read takes the project as an argument) are applied as written.

## Tasks

| Task | Commit | What |
|------|--------|------|
| 1 | `0352f0d74` | `effectiveProjection` / `effectiveModes`, and `trackingService`'s `#policyValue` reads `projection: effectiveProjection(this.#projection.current, this.#appSettings.current.analytics)` |
| 2 | `a56d22332` | `storedPublicSettings` copies `enabled`, `consentMode` and `visitIdMode`; adds `getPublicAnalyticsSettings(projectId)` directly after `getProjectDefaultLocale` |
| 3 | `4e319e2b3` | `createProjectAnalyticsSource` (one `Map<string, Entry>`) and the process's `projectAnalytics` memo |

The `trackingService.svelte.ts` diff is 5 changed lines: the import, the comment before and after, and the member before and after. The `supabaseDataProvider.ts` diff touches `storedPublicSettings` and its TSDoc, adds the new method, and changes two comments in `_getAppSettings` (its TSDoc paragraph and the closed-branch `analytics` comment). Its code lines are byte-identical. The constructor, the project-id imports and every `this.projectId` read are unchanged.

## Red-first outputs

- **Task 1:** `effectiveProjection.test.ts` failed to resolve `./effectiveProjection` because the module did not exist yet. In `trackingService.svelte.test.ts`, 3 of the 4 new cases were red: `enabled false makes an active projection inactive` (expected true to be false), `a stored consentMode replaces the deployment's` (expected 'gated' to be 'free') and `follows a change of the settings` (expected true to be false). The fourth case, `the shipped settings leave the projection as it is`, passed before the change, as intended. It pins that nothing changes. After the change: 35 files, 1108 tests green (`vitest run effectiveProjection trackingService tracking analytics`).
- **Task 2:** 9 failed. The 7 `getPublicAnalyticsSettings` cases failed with `is not a function`. `returns the stored analytics switch and modes beside the tracking switch` received `{ trackEvents: true, enabled: true }`. `falls back to the shipped analytics root as a whole when a mode is answered "invalid"` received `{ trackEvents: true, enabled: true }` instead of the shipped default. The null case passed before the change, as intended. After: 141/141.
- **Task 3:** `Cannot find module './projectAnalytics'`. After: 8/8.

## Interleave control

For the control, the working copy's `entryOf` was replaced with a single shared slot (one `value` and one `fetchedAt` for every project), and `vitest run projectAnalytics` was run. Result: `1 failed | 7 passed`, with
`FAIL … answers each project its own value when two reads settle out of order … AssertionError: expected { enabled: false } to deeply equal { enabled: true, consentMode: 'free' }`.
The variant was reverted with `git checkout -- apps/frontend/src/lib/server/analytics/projectAnalytics.ts` and never committed. Afterwards `git status --short` was clean.

## Gates

| Gate | Result |
|------|--------|
| `yarn workspace @openvaa/frontend vitest run effectiveProjection trackingService supabaseDataProvider projectAnalytics` | green |
| `yarn test:unit` | frontend 12458 passed, 1 failed: only `labelWrap.test.ts` (known); every other workspace green |
| `yarn workspace @openvaa/frontend typecheck` | 0 errors, 0 warnings |
| `yarn typecheck` | green |
| `yarn lint:check` (includes the scoped-query guard and comment hygiene) | green after each task |
| `node scripts/assert-project-scoped-queries.mjs` | 0 violations (no guard edit; `get_public_app_settings` already `requires p_project_id`) |
| `yarn format:check` | green |
| `projectAnalytics.ts` greps | `new Map` 1; `PUBLIC_PROJECT_ID\|constants` 0; `.rpc(` 0 |

## Targeted E2E runs (baseline `tests/e2e-runs/266-full`)

| Run dir | Exit | Void | Run total | Project passed / failed / did not run | Baseline | Delta | Title pin |
|---------|------|------|-----------|------------------|----------|-------|-----------|
| `267-05-voter-pageview-only` | 0 | no | 3 passed | 1 / 0 / 0 | 1 | 0 | passed |
| `267-05-voter-prefs-tracking` | 0 | no | 854 passed (the perm chain) | 26 / 0 / 0 | 26 | 0 | passed |
| `267-05-perm-closed-project` | 0 | no | 1034 passed (57.8 m, the whole suite) | 22 / 0 / 0 | 22 | 0 | passed |

All three ran at `4e319e2b3`. In the `perm-closed-project` run, `voter-prefs-tracking` (26) and `voter-pageview-only` (1) are also at their baseline counts.

## Deviations from Plan

**1. [Design] `getPublicAnalyticsSettings` parses only the analytics root**
- The method passes `{ analytics: storedPublicSettings(data).analytics }` to `parseWithPartialPreserve(StoredSettingsSchema, …)`. It does not pass the whole copied answer. The validation rule is the same one the browser's closed-project parse applies, but an invalid sibling (for example `servedEntityTypes: "invalid"`) is not reported a second time by the server's analytics read. The return type is written `NonNullable<StoredSettings['analytics']>`, the same type as `ProjectAnalyticsSettings`, so the adapter does not import from `#lib/analytics`.

**2. [Test seam] `DEFAULT_FIRST_READ_TIMEOUT_MS` exported**
- The plan asks the test to assert that the default bound is `10_000`. The interface lists only the factory and the memo, so the default is exported as a named constant with TSDoc. The two bound cases (answered at 9 999 ms; at 10 001 ms `undefined`, then the late value served with no new read) use the default.

**3. [Rule 2 - Robustness] Synchronous throw from `read`**
- `refresh` starts the read with `Promise.resolve().then(() => read(project))`, so a read that throws synchronously is also caught. An extra test case, "never rejects, even when the read throws synchronously", pins it.

**4. [Test literal] `supabaseDataProvider.test.ts` `NOTHING_DECLARED`**
- The fixture for an undeclared project now carries the three new analytics members as null, matching what `get_public_app_settings` answers since plan 04. The test title "copies nothing but the four values" now reads "seven values".

STATE.md is updated by this executor, as the orchestrator instructed. ROADMAP.md and REQUIREMENTS.md are not touched. The requirements stay open, because plans 07 and 09 finish them.

## Known Stubs

None. `projectAnalytics` is exported but nothing reads it yet. That is by design: plan 07's relay and the client-error handler await it.

## Threat Flags

None. The new read is a data-provider method with `p_project_id`. The memo calls no `.rpc()` and does not read the deployment's project.

## Rebase note

The base (`akita-ship-wip`) changes `trackingService.svelte.ts` by +21/-1 elsewhere. At the rebase, the one changed member must survive: `projection: effectiveProjection(this.#projection.current, this.#appSettings.current.analytics)`, together with its import. `supabaseDataProvider.ts` is shared with Phase 265. This plan's hunks are `storedPublicSettings`, the new method after `getProjectDefaultLocale`, and two comments in `_getAppSettings`.

## Notes for later plans

- **267-07 (relay):** `await projectAnalytics.settingsFor(stampedProject)`. `undefined` means the project was never read (or its first read exceeded 10 s): drop the batch, which fails closed. Otherwise apply `effectiveProjection(deploymentProjection, settings)`. Use the same function for the client-error handler's `enabled` check. A first read that exceeds the bound returns `undefined`, and its late value serves the next request with no new read.
- **267-08:** the closed-branch comment in `supabaseDataProvider.ts` now names seven values. The guard's docblock still says "four stored settings values" (plan 04's note) and is plan 08's.
- **Phase 265:** `projectAnalytics.ts` imports `createDataProvider` and `createSupabaseAnonClient` from `#lib/api/dataProvider.ts`, read-only. The memo takes the project as an argument and needs no reroute.

## Self-Check: PASSED

- Files: `effectiveProjection.ts`, `effectiveProjection.test.ts`, `projectAnalytics.ts` and `projectAnalytics.test.ts` exist.
- Commits `0352f0d74`, `a56d22332` and `4e319e2b3` are in `git log`.
- Run directories `267-05-voter-pageview-only`, `267-05-voter-prefs-tracking` and `267-05-perm-closed-project` each have `exit` 0 and no VOID marker.
