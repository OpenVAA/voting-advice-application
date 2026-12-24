# Phase 227: Small Ports and Settings - Context

**Gathered:** 2026-12-21
**Status:** Ready for research, then planning
**Source:** discussion with Kalle (2026-12-21, seven questions in two rounds); questions prepared from the code at 50a4c8208 and research/FEATURES.md rows L12, D9, D10, D11, F4

<domain>
## Phase Boundary

Six field-proven DUF and Luxembourg behaviours become per-project settings any deployment can turn on (PORT-01..06): the Euclidean distance metric, a few-candidates warning, the treatment of elections without nominations, the overall question number n/N, pros and cons in the basic question info, and range labels on preference-order questions. Every new setting is off (or unchanged behaviour) by default, so a project that sets nothing sees no change. Out of scope: an Admin App control for the settings (v2.21 owns the settings editor), analytics events (Phase 228), the contestant-side D12 note, and any metric beyond Manhattan and Euclidean.

</domain>

<decisions>
## Implementation Decisions

### D-01 Distance metric (PORT-01, L12) — Kalle: Manhattan or Euclidean
`matching.distanceMetric: 'manhattan' | 'euclidean'`, default `'manhattan'` (today's hard-coded `DISTANCE_METRIC.Manhattan` at `apps/frontend/src/lib/contexts/voter/voterContext.svelte.ts:78`). Directional is not offered. The strict `StoredSettingsSchema` gets the member with rejection tests; a bad stored value falls back to Manhattan. The Phase 226 lazy match cells and the results preview read the same metric. Luxembourg's L12b kernel change is not ported (no numeric effect).

### D-02 Few-candidates warning (PORT-02, D9) — Kalle: results and picker, placement is a setting, thresholds per entity type
- **Thresholds per entity type:** each entity type the voter app serves (candidate, organization) gets its own optional threshold. An election (in the voter's constituency) with fewer nominated entities of that type than its threshold is "few". An unset threshold never warns for that type.
- **Placement is a setting:** a list of places the warning is shown, any of `results` (a warning line with an icon above that election's results, DUF's look) and `picker` (beside the election on the election picker and beside the constituency on the constituency picker). An empty list shows the warning nowhere. Default: no thresholds and so no warning anywhere; names and exact shape are the planner's (for example `elections.fewNominationsWarning: { thresholds: { candidate?: number; organization?: number }; showIn: Array<'results' | 'picker'> }`).
- On the constituency picker the count is per constituency of that election; on the election picker it is for the voter's constituency when one is already chosen, else the planner decides with research (likely the whole election, or omit there until a constituency is known).
- Copy in all 7 catalogues; the warning is text plus an icon, not colour alone (WCAG).

### D-03 Elections without nominations (PORT-03, D10) — Kalle: show empty ones disabled
- The election picker lists elections with no nominations (in the voter's constituency) as disabled, with a short "no candidates yet"-style note, and they cannot be selected.
- When exactly one election is selectable (has nominations), it is selected automatically and the picker is skipped, as upstream does today for exactly one election; the results election tabs likewise leave out the empty ones. Upstream's checks are `elections.length === 1` in `apps/frontend/src/routes/(voters)/elections/+page.svelte:89`, `results/[[electionTab]]/+layout.ts:51` and the three results layouts/pages (`:76`, `:68`, `:54`); they become "elections with nominations".
- This is behaviour, not a setting: an election with no nominations offers the voter nothing in any deployment. If research finds a deployment-visible risk (for example nominations loading after the picker), it raises it rather than adding a setting silently.
- The `(located)` load must still not read the URL tracked (CLAUDE.md invariant); `layout.tracking.test.ts` stays green.

### D-04 Overall question number (PORT-04, D11) — Kalle: overall n/N beside the tag
`questions.showQuestionNumber: boolean`, default `false` (no change). With category tags on and the setting on, the category tag drops its in-category `i/k` suffix and "Question {n}/{N}" (today's untagged form) follows it, DUF's "3/20" look (`QuestionHeading.svelte:82–90`). With tags off, today's overall number already shows and the setting changes nothing.

### D-05 Pros and cons in the basic info (PORT-05, F4) — Kalle: basic info and dialog
A setting, default off, adds `QuestionArguments` below the text in `QuestionBasicInfo`; the extended-info dialog keeps showing them as now. Name is the planner's (for example `questions.showArgumentsInBasicInfo`). Applies to the voter question page; whether the contestant question pages (which also render `QuestionBasicInfo`) follow is the planner's call, defaulting to voter-only.

### D-06 Range labels on ranking questions (PORT-06) — Kalle: question customData
Optional localized `customData.rangeLabels?: { top?: LocalizedString; bottom?: LocalizedString }` on preference-order questions (names are the planner's), typed in `packages/app-shared/src/data/customData.type.ts` and validated like the other customData. Shown in the voter's locale in the small-label text style at the top and bottom of the ranked list in the ranking input (and the display/compare views where the list is shown); a question without them looks exactly as before. No DB migration and no data-model field. Seed templates may gain an example.

### Claude's Discretion
- Exact setting names and nesting, and which settings live under `elections`, `results` or `questions`.
- Whether the few-candidates warning on the election picker counts the whole election before a constituency is chosen.
- Whether PORT-05 also applies in the Contestant App.
- Docs: publishers' app-settings and developers' settings table rows for every new setting; feature pages corrected; component docs regenerated where props change.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

- `.planning/workstreams/voter-production/ROADMAP.md` § Phase 227 — goal and five success criteria
- `.planning/workstreams/voter-production/REQUIREMENTS.md` — PORT-01..06
- `.planning/workstreams/voter-production/research/FEATURES.md` — rows L12, L12b, D9, D10, D11, F3, F4 (source commits in the luxemburg and duf-2025/2026 branches)
- `.planning/workstreams/voter-production/phases/226-live-top-results/226-CONTEXT.md` — the settings pattern this phase follows (strict stored member, `.optional().catch(undefined)`, rejection tests, default off, docs rows)
- `.planning/workstreams/voter-production/phases/225-question-weights/` — the most recent `matching.*` setting and how `matchState` receives matching options
- `packages/app-shared/src/settings/dynamicSettings.type.ts`, `dynamicSettings.ts`, `storedSettings.schema.ts` — settings type, defaults, strict stored schema
- `packages/app-shared/src/data/customData.type.ts` — question customData typing
- `packages/matching/src/distance/metric.ts` — `DISTANCE_METRIC`
- `apps/frontend/src/lib/contexts/voter/voterContext.svelte.ts`, `matchState.svelte.ts` — where the metric is chosen
- `apps/frontend/src/lib/dynamic-components/questionHeading/QuestionHeading.svelte` — numbering
- `apps/frontend/src/lib/components/questions/QuestionBasicInfo.svelte`, `QuestionExtendedInfo.svelte`, `QuestionArguments.svelte`
- `apps/frontend/src/lib/components/ranking/` — ranking input, display and compare
- `apps/frontend/src/routes/(voters)/elections/+page.svelte`, `(voters)/constituencies/`, `(voters)/(located)/results/[[electionTab]]/` — pickers and election tabs
- CLAUDE.md § Results Navigation Invariants, § Context Destructuring Rule

</canonical_refs>

<code_context>
## Existing Code Insights

- Matching already implements Euclidean (`DISTANCE_METRIC.Euclidean`); only the hard-coded choice in the voter context changes.
- Untagged headings already show "Question n/N" (`QuestionHeading.svelte:88–89`), so D-04 reuses that markup beside the tag.
- `QuestionArguments` is already a standalone component used by `QuestionExtendedInfo`; D-05 renders it in `QuestionBasicInfo` behind the setting.
- Single-election auto-selection exists in five places keyed on `length === 1`; D-03 changes the predicate to elections with nominations in the voter's constituency.
- No upstream code mentions few candidates (`grep fewCandidates` empty).

</code_context>

<specifics>
## Specific Ideas

- DUF's warning: an icon and one line above the results ("This election has few candidates…"); DUF threshold was 6 candidates.
- DUF's numbering: "3/20" beside the category tag.

</specifics>

<deferred>
## Deferred Ideas

- Directional metric as a choice (only if a deployment asks).
- Admin App controls for these settings (v2.21 settings editor).
- D12, the contestant app's election-change note (contestant workstream).

</deferred>

---

*Phase: 227-small-ports-and-settings*
*Context gathered: 2026-12-21*
