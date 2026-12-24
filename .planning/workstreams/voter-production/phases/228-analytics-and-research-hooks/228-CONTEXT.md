# Phase 228: Analytics and Research Hooks - Context

**Gathered:** 2026-12-21
**Status:** Ready for research, then planning
**Source:** discussion with Kalle (2026-12-21, four areas); questions prepared from the code at af1812893 and research/FEATURES.md rows L3, L4, L5

<domain>
## Phase Boundary

Research deployments can measure how voters use the live-results preview (weights are already tracked since Phase 225), run test conditions selected by `?testCondition=`, and link a panel survey to a VAA session through a `trackingId` URL parameter. Every new event, attribute and batch field is covered by the privacy review Kalle approved inline in this discussion (D-10). Requirements ANLT-01, ANLT-02, ANLT-03.

Out of scope: new analytics providers, consent-model changes, Admin App UI for editing test conditions (they are edited as app settings data), a per-answer "list changed" preview event.
</domain>

<decisions>
## Implementation Decisions

### D-01 Live-results events (ANLT-01, L5) — Kalle: open/close, first shown, entity opened
- `resultsPreview_open {trigger: 'voter' | 'auto'}` — the strip opens; `auto` when it opens itself at the threshold (226 auto-open), `voter` by hand.
- `resultsPreview_close {}` — the voter collapses it.
- `resultsPreview_shown {answerCount}` — once per visit (page lifetime), when the strip first becomes available; `answerCount` a whole number.
- `resultsPreview_entity {entityType, score}` — a chip in the strip opens an entity drawer. `score` is the whole-percentage match score, exactly as `results_ranked_entity` carries it.
- No event when the top list changes after an answer (Luxembourg's `resultsPreview_updated` is not ported).
- Weight events `answer_setWeight {questionId, weight}` / `answer_resetWeight {questionId}` already exist (Phase 225, `questionWeightState.svelte.ts`) and stay as they are; the phase confirms them in the review.

### D-02 Scores in the entity-open event — Kalle's explicit change to the roadmap criterion
ROADMAP success criterion 1 and ANLT-01 say the new events "carry no entity names or scores". Kalle chose `{entityType, score}` for `resultsPreview_entity`, mirroring `results_ranked_entity`. **No entity names or ids**; the score is allowed for this one event. Phase close updates ANLT-01 and criterion 1 wording to "carry no entity names or ids; the entity-open event carries the match score, as `results_ranked_entity` does".

### D-03 Sensitivity — Kalle: only the entity open
`resultsPreview_entity` goes into `SENSITIVE_EVENTS`. `resultsPreview_open`, `_close` and `_shown` are not sensitive. (Weight events are already sensitive.)

### D-04 Test conditions defined in DB app settings (ANLT-02, L3)
A `testConditions` map in the dynamic app settings (`app_settings`), keyed by condition name; each value is a variant. Strict stored schema member like the other settings (`.optional().catch(undefined)` pattern from 226/227), with rejection tests. Off when absent or empty.

### D-05 A variant may override any app setting
A variant is a deep-partial of the dynamic app settings, merged over the merged settings with the existing deep merge (`mergeSettings`, lists replace whole), and the result is validated by the same schema. (A variant must not be able to override `testConditions` itself.)

### D-06 Condition lifetime — Kalle: tab session; unknown value = no condition
`?testCondition=<name>` with a name defined in `testConditions` selects it and stores it in sessionStorage, so it survives navigation and reloads in that tab and ends when the tab closes. A later valid parameter replaces it. An unknown or empty name is ignored (default settings, no condition). No random assignment. Reading the parameter must respect the Results Navigation Invariant (no tracked URL read in the `(located)` load).

### D-07 Condition recorded on every batch
A `testCondition` field in the batch envelope (beside `routeId`/`locale`), validated by the relay, stamped onto every kept event except the pageview. Not a separate event.

### D-08 trackingId (ANLT-03, L4) — Kalle: tab sessionStorage, short token, every batch
- `?trackingId=<token>` is kept in sessionStorage for the tab (survives reloads, gone when the tab closes); a later valid parameter replaces it.
- Accepted format: 1–64 characters of `[A-Za-z0-9_-]`; anything else is ignored.
- Recorded as a `trackingId` batch-envelope field, stamped onto every kept event except the pageview, and only sent when non-pageview events may be sent (provider active, `analytics.trackEvents` on, consent granted or `free` mode, no GPC).
- **Kalle's choice:** unlike `visitId`, `trackingId` also goes on sensitive events in consent-free mode (panel research needs the whole picture per respondent).

### D-09 Survey placeholders — Kalle: keep `{sessionId}`, add `{trackingId}`; no `{vaaSessionId}`
The survey `linkTemplate` keeps `{sessionId}` (the visit id, filled under today's rules) and gains `{trackingId}` (the kept trackingId, or `''`). `{vaaSessionId}` is **not** added. Phase close updates ANLT-03 and ROADMAP criterion 3 wording accordingly.

### D-10 Privacy review — Kalle approved inline (2026-12-21)
The review is this discussion: Kalle approved the event list D-01..D-03, the batch fields D-07/D-08 (with trackingId on all events) and D-11. The phase writes it down as `228-PRIVACY-REVIEW.md` (each event, attribute and batch field: what it reveals, sensitivity, consent gating, approval), with no further sign-off needed. The openvaa-review analytics lens criteria (`anl-*`) still apply in the quality pass.

### D-11 Privacy notice — Kalle: yes, conditionally
The voters' privacy page gains a line when a test condition is active and a line when a trackingId is held, following the existing conditional survey/visit-id notice (`routes/(voters)/privacy/+page.svelte`). All seven catalogues.

### D-12 Research follow-ups — Kalle, 2026-12-21 (after 228-RESEARCH.md)
- **Variant reach:** a condition applies to the page settings only. Route loads that merge settings on their own (election selection, the nominations gate) keep the base settings; the docs say so.
- **Unknown name with a condition stored:** the stored condition is kept; the unknown value is ignored.
- **Visit-id mode `none`:** `trackingId` is still sent whenever events are; the deployer checklist and docs state it.
- **`resultsPreview_shown`:** sent once per visit when the strip first has results (minimum answers reached and matches shown), not when it first renders.

### Claude's Discretion
- Exact names of the batch fields and the sessionStorage keys; the helper that reads the two parameters (outside the `(located)` load's tracked reads).
- Whether `testCondition`/`trackingId` are dropped from the URL after being stored.
- How the relay checks `testCondition` against the deployment's names (it may only check the token shape if the server has no settings at hand; say which in research).
- Publisher and developer docs, skills, and E2E throwaways per the standing E2E rule.
</decisions>

<canonical_refs>
## Canonical References

- `.planning/workstreams/voter-production/ROADMAP.md` § Phase 228 (criteria 1 and 3 change per D-02 and D-09)
- `.planning/workstreams/voter-production/REQUIREMENTS.md` ANLT-01..03
- `.planning/workstreams/voter-production/research/FEATURES.md` rows L3, L4, L5; `research/PITFALLS.md` (live-results analytics); `research/ARCHITECTURE.md` (tracking rows)
- `apps/frontend/src/lib/analytics/events.schema.ts` (vocabulary, `SENSITIVE_EVENTS`), `events.fixtures.ts`, `eventCatalogue.test.ts`
- `apps/frontend/src/lib/analytics/batch.schema.ts`, `modes.ts`; `apps/frontend/src/lib/contexts/app/tracking/` (`trackingService.svelte.ts`, `batchBuilder.ts`, `relayTransport.ts`, `sendPolicy.ts`, `visitId.ts`)
- `apps/frontend/src/routes/api/usage/+server.ts`, `apps/frontend/src/lib/server/analytics/relay.ts`, `config.ts`, `pageviewRoutes.ts`
- `apps/frontend/src/lib/contexts/app/survey.svelte.ts`; `apps/frontend/src/routes/(voters)/privacy/+page.svelte`
- `packages/app-shared/src/settings/dynamicSettings.type.ts`, `packages/app-shared/src/data/schemas/storedSettings.schema.ts`, `packages/app-shared/src/utils/mergeSettings.ts`, `apps/frontend/src/lib/utils/settings.ts`, `apps/frontend/src/lib/contexts/app/appContext.svelte.ts`
- `apps/frontend/src/lib/dynamic-components/resultsPreview/ResultsPreview.svelte`, `apps/frontend/src/lib/contexts/voter/voterContext.svelte.ts`, `resultsPreviewChoice.svelte.ts`, `apps/frontend/src/routes/(voters)/(located)/questions/+layout.svelte`
- `apps/frontend/src/lib/contexts/voter/questionWeightState.svelte.ts` (existing weight events)
- `.claude/skills/openvaa-review/references/lenses/analytics.md`, `.claude/skills/openvaa-review/references/global-principles.md`
- `.planning/workstreams/deployment/phases/182-analytics-relay/182-RESEARCH.md` (relay design)
- CLAUDE.md § Results Navigation Invariants; `apps/frontend/src/routes/(voters)/(located)/layout.tracking.test.ts`
- E2E: `tests/tests/specs/voter/voter-tracking-consent-free.spec.ts`; projects `analytics-consent-free`, `analytics-default-standalone`
</canonical_refs>

<code_context>
## Existing Code Insights

- Every event schema member is a `z.strictObject`; `TrackingEventName` is derived from the schema, so a new event is a schema member plus fixtures. The relay re-parses with the shared `parseBatch` and copies attributes; the kept shape is `{name, time, app, visitId?, attributes}` — the two new batch fields need a place in it.
- The only per-event common member is `ago`; `routeId`/`locale` travel per batch.
- The visit id is a memory-only UUIDv7 (`visitId.ts`) and never persisted; `mayAttachVisitId` drops it from sensitive events in `free` mode. `trackingId` deliberately does not follow that rule (D-08).
- No URL-param settings mechanism exists. `PERSISTENT_SEARCH_PARAMS` carries `constituencyId`/`electionId`. sessionStorage is used via `sessionStorageState`.
- Settings: static ∪ dynamic ∪ DB merged by `mergeInitialAppSettings`; the condition's variant goes over that.
- Survey: `{sessionId}` only (regex in `survey.svelte.ts`), filled with the visit id when `mayFillVisitId`.
- `ResultsPreview.svelte` has no `track` call today.
</code_context>

<specifics>
## Specific Ideas

- Luxembourg reference commits (FEATURES.md L3/L4/L5): `0fa6b49df`, `472be6eff`, `bb6694917`, `382139932`, `2e40e70f7`, `8c8dba9b6` — reimplement on the current stack, do not cherry-pick.
- The E2E device-state allowlist needed new sessionStorage keys in 226 (`24829dd64`); the two new keys will too.
</specifics>

<deferred>
## Deferred Ideas

- Random (weighted) assignment of a condition when no parameter is given.
- An event when the preview's top list changes after an answer.
- Admin App UI for test conditions.
</deferred>

---

*Phase: 228-analytics-and-research-hooks*
*Context gathered: 2026-12-21*
