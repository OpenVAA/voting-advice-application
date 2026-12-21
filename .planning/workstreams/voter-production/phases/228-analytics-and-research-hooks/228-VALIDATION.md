---
phase: 228
slug: analytics-and-research-hooks
status: draft
nyquist_compliant: true
wave_0_complete: true
created: 2026-12-21
---

# Phase 228 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Source: 228-RESEARCH.md § Validation Architecture, with Kalle's decisions D-01..D-12 (D-12 overrides research) and the standing E2E rule (no full suite until Phase 229; throwaways red → green → parked; targeted runs at the phase's end).

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (app-shared: node; frontend: jsdom with `mount`, `expectNoAxeViolations`; infra: node); Playwright for the two throwaways and the targeted runs |
| **Config file** | the workspace `vitest.config.ts` files, `infra/vitest.config.ts`; `tests/playwright.config.ts` |
| **Quick run command** | `yarn workspace <ws> vitest run <path>` |
| **Full suite command** | `yarn test:unit` (the full E2E suite is Phase 229's) |
| **Estimated runtime** | quick < 60 s; `yarn test:unit` about 10 min; a standalone analytics run about 5 min; the `perm-show-feedback-survey` chain run about 40 min |

---

## Sampling Rate

- **After every task commit:** the task's vitest files, red first, then green
- **After every plan:** the touched vitest folders and, for frontend plans, `yarn workspace @openvaa/frontend check`; `(located)/layout.tracking.test.ts` in plans 07 and 11
- **Phase gate:** plan 11's build, lint, format, check, asserts and `test:unit`; plan 12's two throwaways red (designed sets) → green on `analytics-default-standalone` and `analytics-consent-free`; plan 13's eight targeted runs at their 227-close baselines; every red and green run judged from `results.json` by `227-small-ports-and-settings/scripts/e2e_check.py`
- **Max feedback latency:** 60 s per task (E2E only in plans 12 and 13)
- **Execution:** sequential, one executor at a time, in one working tree

---

## Per-Requirement Verification Map

| Requirement | Behaviour | Test type | Automated command | Plan | File exists |
|-------------|-----------|-----------|-------------------|------|-------------|
| ANLT-01 | Four strict members; `trigger` enum; `answerCount` whole ≥ 0; `score` int 0-100; no name or id admitted; only `resultsPreview_entity` sensitive | unit | `yarn workspace @openvaa/frontend vitest run src/lib/analytics` | 02 | ✅ extend |
| ANLT-01 | Fixtures for every name; mapper and relay sweeps over `EVENT_NAMES` | unit | `yarn workspace @openvaa/frontend vitest run src/lib/analytics src/lib/server/analytics` | 02 | ✅ extend |
| ANLT-01 | Catalogue rows and the sensitive cell; PostHog read script's sensitive list equals `SENSITIVE_EVENTS` | unit | `yarn workspace @openvaa/frontend vitest run src/lib/analytics/eventCatalogue.test.ts && yarn vitest run --config infra/vitest.config.ts infra/scripts/posthog-read.test.ts` | 02 | ✅ (rows/list needed) |
| ANLT-01 | Page-life latches | unit | `yarn workspace @openvaa/frontend vitest run src/lib/dynamic-components/resultsPreview/previewEvents.test.ts` | 08 | ❌ W-new |
| ANLT-01 | Toggle open/close by voter, auto once, shown once when the open strip first lists matches (none while closed, no match computation then), entity with exactly `{entityType, score}` | component | `yarn workspace @openvaa/frontend vitest run src/lib/dynamic-components/resultsPreview` | 08 | ✅ extend |
| ANLT-01 | Preview events in a browser (gated and consent-free) | throwaway E2E | `--project analytics-default-standalone` / `analytics-consent-free` (widened) | 12 | ❌ throwaway |
| ANLT-01 | Privacy review recorded (D-10) | document | `grep` checks in plan 01 | 01 | ❌ W-new |
| ANLT-02 | `readTestConditionParam`, `testConditionVariant`, name pattern | unit | `yarn workspace @openvaa/app-shared vitest run src/settings/testConditions.test.ts` | 03 | ❌ W-new |
| ANLT-02 | Stored `testConditions`: accept, drop one variant, drop the map, siblings survive, strictness | unit | `yarn workspace @openvaa/app-shared vitest run src/data/schemas/storedSettings.schema.test.ts` | 03 | ✅ extend |
| ANLT-02 | Condition-aware merge (lists whole, unknown/Error ignored, merged stored layer validated with `StoredSettingsSchema` else no condition, loads untouched); per-variant notification localisation | unit | `yarn workspace @openvaa/frontend vitest run src/lib/utils/settings.test.ts src/lib/api/adapters/supabase/dataProvider` | 06 | ✅ extend |
| ANLT-02/03 | Research session: write on demand, valid replaces, invalid/unknown keeps, gated until first apply, stale name reads none | unit | `yarn workspace @openvaa/frontend vitest run src/lib/contexts/app/researchSession.svelte.test.ts src/lib/contexts/utils/persistedState.svelte.test.ts` | 06 | ❌ W-new / ✅ extend |
| ANLT-02/03 | Envelope fields accepted/refused; `parseBatch` returns them | unit | `yarn workspace @openvaa/frontend vitest run src/lib/analytics/batch.schema.test.ts` | 04 | ✅ extend |
| ANLT-02/03 | Relay stamps both on every kept non-pageview event (sensitive in free mode, visit-id `none`), never the pageview; 400 on a malformed token; log and PostHog mappers; no `distinct_id` from trackingId | unit | `yarn workspace @openvaa/frontend vitest run src/lib/server/analytics src/lib/analytics/mappers` | 04 | ✅ extend |
| ANLT-02/03 | Builder: fields only with a non-pageview event, byte budget; service: fields only under `maySendEvents`, also in `free` and `none` | unit | `yarn workspace @openvaa/frontend vitest run src/lib/contexts/app/tracking` | 05 | ✅ extend |
| ANLT-02/03 | App context: SSR initializer from the URL, apply after hydration, re-merge only on a name change, new payload keeps the variant, spread safety, trackingId withheld | unit | `yarn workspace @openvaa/frontend vitest run src/lib/contexts/app` | 07 | ✅ extend |
| ANLT-02/03 | Root layout calls `applyResearchParams(page.url)` before `startPageview` on every navigation; `(located)` load still reads no URL tracked | unit | `yarn workspace @openvaa/frontend vitest run src/routes/layout.tracking.svelte.test.ts "src/routes/(voters)/(located)/layout.tracking.test.ts"` | 07 | ✅ extend / ✅ must stay green |
| ANLT-03 | Survey `{trackingId}` filled or empty; `{sessionId}` unchanged; no `{vaaSessionId}` | unit | `yarn workspace @openvaa/frontend vitest run src/lib/contexts/app/survey.svelte.test.ts` | 07 | ✅ extend |
| ANLT-02/03 | Privacy lines conditional, independent of `trackEvents`, axe | component | `yarn workspace @openvaa/frontend vitest run "src/routes/(voters)/privacy"` | 09 | ✅ extend |
| ANLT-02/03 | Variant applied and stored, fields on event batches and not on a pre-consent pageview batch, reload keeps both, unknown/malformed ignored, survey href, privacy lines + axe, device state | throwaway E2E | `PLAYWRIGHT_ANALYTICS_STANDALONE=1 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/228-throwaway --no-db-reset --no-watch --project analytics-default-standalone` (widened) | 12 | ❌ throwaway |
| ANLT-03 | trackingId on a sensitive event without visit id in consent-free mode | throwaway E2E | `PLAYWRIGHT_ANALYTICS_STANDALONE=1 ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/228-throwaway-free --no-db-reset --no-watch --project analytics-consent-free` (widened) | 12 | ❌ throwaway |
| all | No regression in the projects the phase serves | targeted E2E | `--project` `analytics-default-standalone`, `analytics-consent-free`, `a11y-smoke`, `voter-results-redraw`, `cold-entry-dataroot`, `voter-journey-mobile`, `voter-nominations`, `perm-show-feedback-survey` (chain), each checked with `e2e_check.py green` against `227-close-*` | 13 | ✅ existing |

*Status: ⬜ pending · ✅ green · ❌ red*

---

## Wave 0 Requirements

Every new test file is created red-first by the task that needs it (W-new above): `testConditions.test.ts` (03), `researchSession.svelte.test.ts` (06), `previewEvents.test.ts` (08). The `RelayBatch` type gains the two fields in plan 05, before the throwaways need it. No separate scaffold plan is needed.

---

## Manual-Only Verifications

| Behaviour | Requirement | Why manual | Test instructions |
|-----------|-------------|------------|-------------------|
| Native review of the da, et, fr and lb privacy lines | ANLT-02, ANLT-03 | Translation quality | A native speaker reads `privacy.analytics.testCondition` and `privacy.analytics.trackingId` in each catalogue |
| Screen-reader pass of the two privacy lines | ANLT-02, ANLT-03 | Axe does not judge reading order | Open `/privacy?testCondition=<name>&trackingId=r_1` with VoiceOver or NVDA; both lines are read under Analytics |
| The one-time switch from default to the stored condition on a reload without the parameter | ANLT-02 | Visual judgement | Open a research link, reload without the parameters, watch the first paint |
| Visit-id mode `none` sends the trackingId | ANLT-03 | Needs a server restart with `ANALYTICS_VISIT_ID_MODE=none`; unit-proven in plans 04/05 | Optional: start the dev server with the variable and `ANALYTICS_PROVIDER=log`, open a research link, read the log records |

---

## Validation Sign-Off

- [x] All tasks have an `<automated>` verify
- [x] Sampling continuity: no 3 consecutive tasks without an automated verify
- [x] No watch-mode flags
- [x] Every requirement ANLT-01..03 has at least one automated unit or component check and a browser proof
- [x] `nyquist_compliant: true` set in the frontmatter

**Approval:** planner sign-off 2026-12-21 (every task of 228-01..13 has an automated verify)
