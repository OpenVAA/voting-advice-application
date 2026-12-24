---
phase: 228-analytics-and-research-hooks
verified: 2026-12-21T22:55:00Z
status: human_needed
score: 13/13 must-haves verified
overrides_applied: 0
human_verification:
  - test: "Native review of the da, et, fr and lb texts of privacy.analytics.testCondition and privacy.analytics.trackingId (apps/frontend/messages/{da,et,fr,lb}/privacy.json)"
    expected: "Each line says the same as the English: the visit is in a study group whose name goes with the usage data and is kept until the tab closes; the tab holds a research identifier that goes with every usage event, answer-revealing ones included, and with the survey link"
    why_human: "Translation quality; the four catalogues are best-effort translations"
  - test: "Screen-reader pass (VoiceOver or NVDA) of /privacy?testCondition=<a defined name>&trackingId=r_1"
    expected: "Both lines are read under the Analytics heading, in order, after hydration"
    why_human: "Axe does not judge reading order or announcement"
  - test: "Open a research link (?testCondition=<name>), then reload the page without the parameters"
    expected: "A brief first paint with the base settings, then a single switch to the stored condition's variant; no further flicker, no layout jump that hides content"
    why_human: "Visual judgement of the documented one-time default-to-stored switch after hydration"
  - test: "Optional: start the dev server with ANALYTICS_VISIT_ID_MODE=none and ANALYTICS_PROVIDER=log, open a ?trackingId= link and answer a question"
    expected: "Log records of non-pageview events carry openvaa.trackingId and no session.id"
    why_human: "Needs a server restart in a mode no E2E project runs; proven by unit tests only (relay.test.ts, trackingService.svelte.test.ts)"
---

# Phase 228: Analytics and Research Hooks Verification Report

**Phase Goal:** Research deployments can measure how voters use weights and live results, run test conditions and link surveys to sessions, with every new event privacy-reviewed
**Verified:** 2026-12-21T22:55:00Z
**Status:** human_needed
**Re-verification:** No (initial verification)
**Tree:** HEAD `f5b2699d5`, phase base `08d7ec66d`. The product code is identical at `5c145b5ef` (throwaway greens), `b72e9bcef` (close runs) and HEAD (`git diff --stat 5c145b5ef..HEAD -- apps packages tests infra` is empty)

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | SC1: weight changes and live-results views and opens are events in `events.schema.ts` and the relay allowlist, carry no entity names or ids (the entity-open event carries the match score), and a recorded privacy review approves them | VERIFIED | `events.schema.ts` gains four `z.strictObject` members: `resultsPreview_open {trigger: enum voter/auto}`, `_close` (NO_ATTRIBUTES), `_shown {answerCount: int 0..10000}`, `_entity {entityType: enum, score: int 0..100}`. No name or id field can pass (strict). The relay's allowlist is `parseBatch`, which parses with `EventSchema`. The weight events `answer_setWeight` / `answer_resetWeight` are unchanged (`questionWeightState.svelte.ts` not in the phase diff). `228-PRIVACY-REVIEW.md` records each event, attribute, field and the approval (D-10) |
| 2 | SC2: a deployment defines test conditions, `?testCondition=` selects one as a settings variant, and the condition is recorded in analytics | VERIFIED | `testConditions` stored member (`storedSettings.schema.ts`, variants parsed by the base schema, `.optional().catch(undefined)`); `readTestConditionParam` / `testConditionVariant` (own-key lookups); `mergeInitialAppSettings(..., testCondition)` merges the variant; appContext initializer plus `applyResearchParams`; `trackingService` reads `#activeCondition`; the batch envelope carries `testCondition`; the relay stamps it; log and PostHog map it to `openvaa.testCondition`. Throwaway A tests 2, 4, 5 are green (`228-throwaway`) and were red on the base layout (`228-throwaway-red-3`) |
| 3 | SC3: a `trackingId` URL parameter is kept for the session, and the survey link has `{sessionId}` and `{trackingId}` filled | VERIFIED | `researchSession.svelte.ts` keeps it under `appContext-trackingId` (sessionStorage, `persistDefault: false`); `survey.svelte.ts` replaces `{sessionId}` (visit id, unchanged rule) and `{trackingId}` (held id or `''`); no `{vaaSessionId}` anywhere in product code or ROADMAP/REQUIREMENTS (one test asserts it stays literal). Throwaway A test 6: href `https://survey.example/?s=<UUIDv7>&t=r_1` |
| 4 | D-03: only `resultsPreview_entity` is sensitive | VERIFIED | `SENSITIVE_EVENTS` gains only `resultsPreview_entity`; `infra/scripts/posthog-read.sh` list matches and `posthog-read.test.ts` holds them equal (9/9 passing) |
| 5 | D-01 / D-12: `open` by voter or auto (auto once per page life), `close`, `shown` once per page life when the open strip first lists matches, `entity` with exactly `{entityType, score}`; no list-change event | VERIFIED | `ResultsPreview.svelte` `toggle()`, `openEntity()` and two `$effect`s with `markOnce` latches (`previewEvents.ts`, module-level per document); `shown` checks `open` before `top` so a closed strip computes no matches. `score` is `match.score` (`Math.round` of the fraction ×100), the same as `results_ranked_entity`. Throwaway A test 8: `open{voter}, shown{1}, close, open{voter}, entity{candidate,50}`; auto path `open{auto}, shown{1}`, nothing more |
| 6 | D-04 / D-05: strict stored schema; a variant may override any app setting but not `testConditions`; the merged result is validated | VERIFIED | `StoredSettingsSchema = StoredSettingsBaseSchema.extend({testConditions})`; variants are parsed by the base schema (no `testConditions` member); `withTestCondition` validates the merged layer (minus localised `notifications`, deviation 228-06/1, judged correct) with `StoredSettingsSchema`. The app-shared tests pass (156/156 in the two files) |
| 7 | D-06 / D-12: tab-session lifetime; valid replaces; unknown or empty is ignored and a stored condition is kept | VERIFIED | `applyParams` writes only when `readTestConditionParam` returns a defined name / `ID_PATTERN` matches; the getter drops a stored name the deployment no longer defines. Throwaway A test 5 (unknown name keeps "B", malformed trackingId ignored) |
| 8 | D-12 variant reach: page settings only; election selection and the all-nominations check keep the base settings | VERIFIED | `selectionData.ts:37` and `(voters)/nominations/+layout.ts:18` call `mergeInitialAppSettings` without a condition; the three docs pages state it |
| 9 | D-07 / D-08: `testCondition` and `trackingId` travel in the envelope, are shape-checked by the relay, stamped on every kept non-pageview event, and sent only under `maySendEvents` | VERIFIED | `BatchSchema` optional `regex(ID_PATTERN)` fields (bad token: 400); `relay.ts buildEvent` stamps both outside the pageview branch; `toPostHogBatchItem` drops them on a pageview and never uses them as `distinct_id`; `trackingService` passes them only when `maySendEvents`; `buildBatch` puts them on the envelope only when a non-pageview event remains, maps `''` to absent. Throwaway A test 3: pre-consent pageview batch carried neither field |
| 10 | Approved exceptions honoured exactly: trackingId on sensitive events in consent-free mode and in visit-id mode `none`; score in `resultsPreview_entity`; nothing beyond | VERIFIED | Relay stamps independent of `keptVisitId`; `mayAttachVisitId` is unchanged for the visit id. Throwaway B (`228-throwaway-free`): envelope with `trackingId`, `answer` and `resultsPreview_entity` without `visitId`, non-sensitive preview events with it; log record has `openvaa.trackingId` and no `session.id`. Visit-id mode `none` is unit-proven only (human item 4). No other exception found: `$process_person_profile: false` stays, the fields never enter `attributes`, the exception event omits them by type |
| 11 | D-11: the privacy page shows a line for an active condition and a line for a held trackingId, in all seven catalogues | VERIFIED | `(voters)/privacy/+page.svelte` reads `ctx.research.testCondition` / `ctx.research.holdsTrackingId` (not destructured); keys present in en, fi, sv, da, et, fr, lb; `translationKey.ts` regenerated; component test with axe passes. Throwaway A test 7 green (red without the layout wiring) |
| 12 | SSR / hydration, Results Navigation Invariants and Context Destructuring Rule respected | VERIFIED | The condition initializer reads `page.url.search` identically on server and client; stored values read `undefined` until the first `applyResearchParams` in the root layout's `afterNavigate`; `applyResearchParams` reads `page.data` and research state inside `untrack`. No `(located)` load changed; `(located)/layout.tracking.test.ts` green; `voter-results-redraw` 5/5 and `cold-entry-dataroot` 5/5 at baseline. Destructured members are stable (`applyResearchParams`, `track`); `research` is read as `ctx.research.X` |
| 13 | sessionStorage keys are written only on a valid parameter | VERIFIED | `sessionStorageState(..., { persistDefault: false })` plus guarded `set`; `persistedState.svelte.test.ts` (+3) and `researchSession.svelte.test.ts`; throwaway A test 1: without parameters both keys are null and `expectOnlyAllowedDeviceState` passes with `privacyAllowlists.ts` unchanged |

**Score:** 13/13 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `apps/frontend/src/lib/analytics/events.schema.ts` | four preview events, `_entity` sensitive | VERIFIED | wired through `parseBatch` (browser and relay) |
| `apps/frontend/src/lib/analytics/batch.schema.ts` | envelope fields | VERIFIED | used by `buildBatch` and the relay |
| `apps/frontend/src/lib/server/analytics/relay.ts`, `providers/posthog.ts`, `analytics/mappers/toLogRecord.ts` | stamping and provider keys | VERIFIED | `openvaa.testCondition` / `openvaa.trackingId` |
| `apps/frontend/src/lib/contexts/app/tracking/batchBuilder.ts`, `trackingService.svelte.ts` | fields under the send policy, within the byte cap | VERIFIED | fed by appContext |
| `packages/app-shared/src/settings/testConditions.ts`, `storedSettings.schema.ts`, `dynamicSettings.type.ts` | setting, name rule, lookups | VERIFIED | exported from `index.ts`, used by appContext, researchSession, settings.ts |
| `apps/frontend/src/lib/contexts/app/researchSession.svelte.ts` | tab-kept research state | VERIFIED | constructed in appContext |
| `apps/frontend/src/lib/utils/settings.ts` | condition-aware merge | VERIFIED | called by appContext initializer, re-merge effect, `applyResearchParams` |
| `apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts` | per-variant notification localisation | VERIFIED | `#localizeNotifications` on root and each variant |
| `apps/frontend/src/lib/contexts/app/appContext.svelte.ts`, `appContext.type.ts` | `research`, `applyResearchParams` | VERIFIED | forwarded to voter/contestant/admin contexts |
| `apps/frontend/src/routes/+layout.svelte` | `applyResearchParams(page.url)` before `startPageview` | VERIFIED | order pinned by `layout.tracking.svelte.test.ts` |
| `apps/frontend/src/lib/contexts/app/survey.svelte.ts` | `{trackingId}` placeholder | VERIFIED | fed by `#research.trackingId` |
| `apps/frontend/src/lib/dynamic-components/resultsPreview/ResultsPreview.svelte`, `previewEvents.ts` | preview events | VERIFIED | `track` from voter context |
| `apps/frontend/src/routes/(voters)/privacy/+page.svelte`, `messages/*/privacy.json` | two conditional lines | VERIFIED | seven catalogues |
| docs (developers' analytics and app-settings, publishers' app-settings, what-data-should-be-collected, ResultsPreview page), analytics lens, context-reactivity skill | research hooks documented | VERIFIED | variant reach, visit-id `none`, forwarded-link residual, checklist item present |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| root `+layout.svelte` afterNavigate | `appContext.applyResearchParams` | `page.url` | WIRED |
| `applyResearchParams` | `researchSession.applyParams` → `mergeInitialAppSettings(…, name)` | stored `testConditions` from `page.data.appSettingsData` | WIRED |
| appContext | `trackingService` | `testCondition: () => #activeCondition`, `trackingId: () => #research.trackingId` | WIRED |
| `trackingService.submitAllEvents` | `buildBatch` → relay POST | envelope fields under `maySendEvents` | WIRED |
| relay `parseBatch` | `buildEvent` → log / PostHog | `BuildContext.testCondition/trackingId` | WIRED |
| appContext | `surveyLink` | `trackingId` handle | WIRED |
| appContext `research` | privacy page | `ctx.research.*` | WIRED |
| `ResultsPreview` | tracking service | `voterCtx.track` | WIRED |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|----------|------|--------|-----------|--------|
| privacy lines | `ctx.research.testCondition`, `holdsTrackingId` | URL + sessionStorage via researchSession | yes (throwaway A test 7) | FLOWING |
| survey href | `{trackingId}` | `#research.trackingId` | yes (`t=r_1`) | FLOWING |
| batch envelope | `testCondition`, `trackingId` | research session / active condition | yes (throwaway A 2-5, B 1-4) | FLOWING |
| variant settings | `#appSettingsValue` | DB `testConditions` | yes (throwaway A test 2: SSR start link changes, steps visible after hydration) | FLOWING |

### Behavioral Spot-Checks (run by the verifier)

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| app-shared conditions and stored schema | `npx vitest run src/settings/testConditions.test.ts src/data/schemas/storedSettings.schema.test.ts` | 2 files, 156 tests passed | PASS |
| frontend touched areas (analytics, server analytics, app contexts, persistedState, resultsPreview, settings, data provider, privacy, root layout tracking, `(located)/layout.tracking.test.ts`) | `npx vitest run …` | 40 files, 1474 tests passed | PASS |
| PostHog read list equals `SENSITIVE_EVENTS` | `npx vitest run --config infra/vitest.config.ts infra/scripts/posthog-read.test.ts` | 9 passed | PASS |
| frontend typecheck | `yarn workspace @openvaa/frontend check` | 2965 files, 0 errors, 0 warnings | PASS |

### E2E Evidence (inspected, not re-run)

| Run | Judged with | Result |
|-----|-------------|--------|
| `228-throwaway-red-3` (A red of record) | failed set from `results.json` | exactly tests 2-8 unexpected; control 1 and the 26 canonical tests passed; wrapper exit 1, no VOID marker |
| `228-throwaway-free-red` (B red of record) | same | exactly tests 1, 2, 4 unexpected; control 3 passed |
| `228-throwaway` (A green) | `e2e_check.py green … 227-close-analytics-default-standalone '{"analytics-default-standalone": 34}'` | exit 0, 36 passed, none not passed |
| `228-throwaway-free` (B green) | `e2e_check.py green … 227-close-analytics-consent-free '{"analytics-consent-free": 9}'` | exit 0, 11 passed |
| `228-close-{analytics-default-standalone, analytics-consent-free, a11y-smoke, voter-results-redraw, cold-entry-dataroot, voter-journey-mobile, voter-nominations}` | `e2e_check.py green <run> 227-close-<same>` | each exit 0, wrapper exit 0, no VOID marker |
| `228-close-perm-show-feedback-survey` (chain, 85 projects) | `e2e_check.py green <run> 227-close-perm-contestant-nominations` | 515 passed, none not passed, wrapper exit 0 |

The throwaways are parked under `throwaway/` (not in the suite), per the standing rule; the canonical delta of the phase is 0. Phase 229 owns adopting or discarding them.

### Probe Execution

Step 7c: no probes declared or conventional for this phase (no `scripts/*/tests/probe-*.sh` referenced). SKIPPED.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| ANLT-01 | 01, 02, 08, 11-13 | weight and live-results events in schema and allowlist, no entity names or ids (entity-open carries the score), privacy review | SATISFIED | truths 1, 4, 5, 10 |
| ANLT-02 | 03, 04, 05, 06, 07, 09, 10 | test conditions selected by `?testCondition=` as setting variants, recorded in analytics | SATISFIED | truths 2, 6, 7, 8, 9 |
| ANLT-03 | 04, 05, 06, 07, 09, 10 | `trackingId` kept for the session; `{sessionId}` and `{trackingId}` filled in the survey link | SATISFIED | truths 3, 9, 10, 11, 13 |

No orphaned requirements: REQUIREMENTS.md maps only ANLT-01..03 to Phase 228, and ROADMAP criteria 1 and 3 carry the D-02 / D-09 wording.

### Deviations Judged

- 228-05/1 (empty string treated as absent in `buildBatch`): correct; a `''` field would refuse the whole batch.
- 228-06/1 (merged-layer validation leaves out the localised `notifications`): correct; otherwise any deployment with a notification would lose every condition. The provider validated them before localising.
- 228-07/1-5 (contexts declare the new members; `Pick<URL,'search'>`; no re-merge without a payload): sound, type-driven.
- 228-12/1-2 (SSR mark moved to the start link; focus wait removed): spec defects, red repeated after each fix, red of record is `-3`; acceptable.
- 228-13 chain judged against `227-close-perm-contestant-nominations`: the chain's projects are a prefix of that run and no spec in them changed; verified with `e2e_check.py`.
- Planning decisions beyond CONTEXT (no URL stripping, shape-only relay check, privacy lines independent of `trackEvents`, write-on-demand keys superseding the expected allowlist entries) are all recorded in `228-PRIVACY-REVIEW.md` as accepted residuals or decisions.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (phase diff) | - | TBD/FIXME/XXX/TODO | none found | - |
| `apps/frontend/src/lib/server/analytics/relay.ts`, `apps/frontend/src/lib/utils/settings.ts` | - | `see phase 228` | Info | the permitted bare form |
| `apps/frontend/src/lib/contexts/app/appContext.svelte.ts` | `applyResearchParams`, initializer | `#activeCondition` is set to the name even when `withTestCondition` refuses the merged layer, so analytics and the privacy line would report a condition whose variant did not apply | Info | practically unreachable: every variant is already validated alone by the stored schema and the base schema has no cross-member rule a merge can break; noted for completeness |
| `apps/frontend/src/lib/utils/settings.ts` | `withTestCondition` | the variant is merged over the stored layer with `mergeSettings`, so a variant's `contestantApp.servedEntityTypes` adds to the stored map rather than replacing it | Info | consistent with D-05's wording ("the existing deep merge"); contestant-side only; a docs note in Phase 229 could make it explicit **Corrected 2026-12-22: wrong. `contestantApp.servedEntityTypes` is in `SETTINGS_REPLACED_WHOLE`, so the variant's map replaces the stored one.** |

### Human Verification Required

### 1. Native review of the da, et, fr and lb privacy texts

**Test:** A native speaker reads `privacy.analytics.testCondition` and `privacy.analytics.trackingId` in `apps/frontend/messages/{da,et,fr,lb}/privacy.json`.
**Expected:** The meaning matches the English, in the catalogue's voice.
**Why human:** Translation quality.

### 2. Screen-reader pass of the two privacy lines

**Test:** Open `/privacy?testCondition=<a defined name>&trackingId=r_1` with VoiceOver or NVDA.
**Expected:** Both lines are announced under the Analytics heading.
**Why human:** Axe does not judge reading order.

### 3. One-time default-to-stored-condition switch on reload

**Test:** Open a research link, then reload without the parameters and watch the first paint.
**Expected:** A brief base-settings paint, then one switch to the variant.
**Why human:** Visual judgement of a documented hydration trade-off.

### 4. (Optional) visit-id mode `none` sends the trackingId

**Test:** Dev server with `ANALYTICS_VISIT_ID_MODE=none ANALYTICS_PROVIDER=log`, open a `?trackingId=` link, answer a question, read the log.
**Expected:** `openvaa.trackingId` present, no `session.id`.
**Why human:** No E2E project runs that mode; unit-proven only.

### Gaps Summary

No gaps. Every roadmap success criterion, requirement and locked decision D-01..D-12 is present in the code, wired end to end (stored schema, merge, app context and root layout `afterNavigate`; browser batch builder and tracking service; relay; log and PostHog providers; survey; privacy page; docs), unit-tested, and proven in a browser by the two throwaways (red of record, then green at baseline). The approved exceptions (trackingId on sensitive events in consent-free mode and in visit-id mode `none`; the score in `resultsPreview_entity`) are implemented exactly as recorded and nothing beyond them was found. The eight targeted close runs are green at their 227-close baselines. Status is `human_needed` for the four manual items above.

---

_Verified: 2026-12-21T22:55:00Z_
_Verifier: Claude (gsd-verifier)_
