---
phase: 228-analytics-and-research-hooks
plan: 06
subsystem: frontend contexts and settings
tags: [research, test-conditions, trackingId, sessionStorage, settings]
requires: ["228-03"]
provides:
  - "sessionStorageState(key, default, { persistDefault: false }) (PersistedStateOptions)"
  - "researchSession(): { testCondition, trackingId, applyParams({ searchParams, conditions? }) }; TRACKING_ID_PARAM = 'trackingId'"
  - "mergeInitialAppSettings(static, dynamic, dbData, testCondition?)"
  - "SupabaseDataProvider localises notifications in every testConditions variant"
affects: [228-05, 228-07, 228-09, 228-10, 228-12]
tech-stack:
  added: []
  patterns:
    - "Write-on-demand sessionStorage handle (persistDefault: false): no key on a device without a valid parameter"
    - "Reads gated by an 'applied' $state flag so SSR and hydration agree"
key-files:
  created:
    - apps/frontend/src/lib/contexts/app/researchSession.svelte.ts
    - apps/frontend/src/lib/contexts/app/researchSession.svelte.test.ts
  modified:
    - apps/frontend/src/lib/contexts/utils/persistedState.svelte.ts
    - apps/frontend/src/lib/contexts/utils/persistedState.svelte.test.ts
    - apps/frontend/src/lib/utils/settings.ts
    - apps/frontend/src/lib/utils/settings.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts
key-decisions:
  - "The merged layer's StoredSettingsSchema check leaves out `notifications`: the provider hands them over localised into strings, which the schema's locale objects refuse (validated by the provider before localising)"
  - "researchSession is a closure producer (like resultsPreviewChoice) with an `applied` $state flag and a $state.raw copy of the last conditions"
metrics:
  duration: ~35 min
  completed: 2026-12-21
requirements: [ANLT-02, ANLT-03]
---

# Phase 228 Plan 06: Research Session and Condition-Aware Settings Summary

The parts plan 07 wires into the app context: a write-on-demand option for `sessionStorageState`; the `researchSession()` producer, which keeps a valid `?testCondition=` and `?trackingId=` for the tab under `appContext-testCondition` / `appContext-trackingId` and writes nothing otherwise; `mergeInitialAppSettings` with an optional fourth `testCondition` argument that merges the condition's variant over the stored layer and validates the layer; and per-variant notification localisation in the Supabase provider.

## Tasks

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Write-on-demand session storage and the research-session producer | e168cf484 | persistedState.svelte.ts (+test), researchSession.svelte.ts (+test) |
| 2 | Condition-aware settings merge and per-variant notification localisation | d02e1aa47 | settings.ts (+test), supabaseDataProvider.ts (+test) |

## Behaviour

- `researchSession()`:
  - `testCondition` / `trackingId` read `undefined` until the first `applyParams` (SSR and hydration agree).
  - `applyParams({ searchParams, conditions })`: a `testCondition` naming an own key of `conditions` (via `readTestConditionParam`) replaces the stored one; a `trackingId` matching `ID_PATTERN` replaces the stored one; anything else, or nothing, leaves them (D-06, D-08, D-12). Writes only when the value differs.
  - The last `conditions` passed is kept; a stored name not in it reads as no condition (but stays stored, so it returns if the map does).
  - A stored value that is not a token-shaped string reads as `undefined`.
- `mergeInitialAppSettings(s, d, db, name)`: `mergeAppSettings(base, mergeSettings(db, variant))` when the variant exists and the layer (minus `notifications`) passes `StoredSettingsSchema.safeParse`; otherwise exactly the three-argument result. `selectionData.ts` and the nominations load untouched (D-12; `git diff --exit-code` clean).

## Verification

- RED then GREEN per task: persistedState 1 red case (the default was written on init); researchSession failed to resolve the module; settings 3 red + provider 1 red.
- Counts: `persistedState.svelte.test.ts` 27 (+3), `researchSession.svelte.test.ts` 20 (new), `settings.test.ts` 43 (+11), provider +1. Plan verify set: 5 files, 217 pass; `src/lib/contexts/voter` + persistedState + researchSession: 12 files, 215 pass.
- Control: with the schema check disabled, "does not apply a variant whose merge with the stored layer fails the stored schema" goes red.
- Full frontend unit suite: 543 files passed (1 skipped), 14495 tests passed, 33 skipped.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. ESLint and Prettier clean on touched files.

## E2E

No E2E run, delta 0.

## Deviations from Plan

**1. [Rule 1 - Bug] The merged-layer validation leaves `notifications` out**
- **Found during:** Task 2
- **Issue:** `dbData` reaches `mergeInitialAppSettings` already localised by the provider (`notifications.*.title/content` are strings), but `StoredSettingsSchema` expects locale objects there. Validating the whole layer as the plan wrote would refuse every condition in any deployment with a notification title.
- **Fix:** `withTestCondition` validates the layer without its `notifications` member (the provider already validated them before localising); a test pins a localised root notification plus a variant notification applying.
- **Files:** apps/frontend/src/lib/utils/settings.ts, settings.test.ts. **Commit:** d02e1aa47

**2. Test value:** the plan's example variant `survey: { showIn: ['results'] }` uses a placement that does not exist (`SURVEY_PLACEMENTS` = `frontpage`, `entityDetails`, `navigation`, `resultsPopup`), which would fail for the wrong reason; the tests use `'resultsPopup'`.

**3. Shape:** `researchSession` is a closure (like `resultsPreviewChoice`) with `let applied = $state(false)` instead of a class `#applied` field; same behaviour. The provider helper is the private method `#localizeNotifications` (the class uses `#` privates).

**4. Extra cases:** reload in the same tab, no conditions map, a stored non-JSON value, conditions changing between calls, a complete survey variant applying, `persistDefault: true` explicit.

## Notes for later plans

- Plan 07 (app context wiring): construct `researchSession()` once in `appContext`; call `applyParams({ searchParams: page.url.searchParams, conditions: <stored testConditions of page.data.appSettingsData> })` from the root layout's `afterNavigate`; pass `research.testCondition` as the fourth argument in **both** the initializer and the re-merge `$effect` (any merge site that forgets it drops the variant). Pass the conditions from the DB payload, not from the merged settings.
- For an SSR-rendered landing page in its condition, the initializer can read the URL parameter itself with `readTestConditionParam({ searchParams: page.url.searchParams, conditions })` (no sessionStorage on the server).
- `trackingId` is withheld from the public surface per research (only tracking service and survey read it); expose `holdsTrackingId` to the privacy page.
- Plan 05 (browser batch): the batch fields come from `research.testCondition` / `research.trackingId`, both already token-shaped.
- Docs (plan 10): a variant is validated like a stored row: a variant that sets `survey` must include `survey.linkTemplate`; valid placements are the four above.
- E2E device-state allowlist: no new keys needed for a visit without parameters; a spec that opens a `?trackingId=` / `?testCondition=` link will leave `appContext-trackingId` / `appContext-testCondition` in sessionStorage.

## Self-Check: PASSED
