# Phase 227: Small Ports and Settings - Research

**Researched:** 2026-12-21
**Domain:** Voter App settings (app-shared settings + strict stored schema), matching metric wiring, voter election/constituency selection, results layouts, question heading/info, ranking components
**Confidence:** HIGH (every claim below was read in the tree at 5344d4828 or measured; nothing depends on an external library change)

## Summary

All six ports are small in code but two of them reach further than CONTEXT assumed. PORT-01, PORT-04, PORT-05 and PORT-06 are local: a new setting or customData key read in one or two components, plus the Phase 226 settings pattern (type, default, strict stored member with `.optional().catch(undefined)` and rejection tests, docs rows). PORT-01 needs one structural change: the `MatchingAlgorithm` is a plain object constructed once in a field initializer (`voterContext.svelte.ts:76-81`), so `matchState` must receive it through a getter for the metric to follow the setting.

**The main finding is the risk D-03 asked research to raise:** nominations are NOT loaded where the election and constituency pickers run. The root load (`routes/+layout.ts:35-40`) loads settings, elections and constituencies only; nominations stream from `(voters)/(located)/+layout.ts:117-123`, which runs only after the selection is complete. The pickers, the `elections/+page.ts` and `constituencies/+page.ts` redirects, and `getImpliedElectionIds` therefore cannot tell an empty election from a full one today. PORT-02's picker placement and all of PORT-03's picker behaviour need a new, light nomination-count read. The recommendation is a `getNominationCounts` data-provider method, a project-scoped `select` of four columns from `nominations` under the existing anon RLS policy. It needs no migration and is called only from the two picker loads. A second risk follows: **D-03 breaks an existing canonical E2E test.** `perm-missing-nominations` seeds two elections with one empty and asserts that the voter picks both and then sees the missing-nominations modal. Under D-03 the empty election is disabled and the other one is auto-selected, so the spec's step 2 fails. The plan must rewrite that spec and its template; a throwaway does not cover this.

Everything else reuses existing pieces: `DISTANCE_METRIC.Euclidean` (`packages/matching/src/distance/metric.ts:29`), the `Warning` component (`components/warning/Warning.svelte`, text plus the `warning` icon), `QuestionArguments`, the `small-label` class (`app.css:383`), the `localizeCustomDataLists` pattern for locale-keyed question customData (`supabaseDataProvider.ts:833-843`), and `SelectionInput.elections` ("the elections on offer", `selectionOrder.ts:44-45`). That last one is the natural hook for "only elections with nominations".

**Primary recommendation:** Build the settings layer first (one plan: four settings, defaults, stored schema, tests). Then wire PORT-01, 04, 05 and 06 locally. Then PORT-02/03 on top of a new `getNominationCounts` read and a voter-context `nominationCounts` accessor. Keep the `(located)` load and the results `+layout.ts` guard untouched. Rewrite `perm-missing-nominations` (template to three elections, spec to the new behaviour). Prove the rest with one throwaway on the base dataset (`voter-alliance`) and one on `perm-missing-nominations`.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Settings shape, defaults, stored validation | `@openvaa/app-shared` (settings + zod schema) | Supabase JSONB `app_settings.settings` | Single source shared by frontend and dev-seed; the strict schema guards the stored column |
| Distance metric choice | Frontend voter context (`voterContext.svelte.ts`) | `@openvaa/matching` (already implements Euclidean) | Matching runs only in the browser; no server matching exists (grep of `@openvaa/matching` consumers) |
| Nomination counts for pickers | API / data adapter (Supabase `nominations` select under anon RLS) | Picker `+page.ts` loads | Pickers run before the `(located)` nomination load; RLS already restricts to confirmed, published rows |
| Election auto-select / disable | Frontend route loads (`elections/+page.ts`) via `lib/routes/selectionOrder.ts` | Elections page component | Redirects belong to the load; the shared pure selection module already takes "elections on offer" |
| Few-candidates warning (results) | Frontend results entity-tab layout | Voter context (`nominationCounts`) | Counts must be the shown nominations (after `entities.hideIfMissingAnswers`), which only the voter context knows |
| Question number / arguments in basic info | Frontend components (`QuestionHeading`, `QuestionBasicInfo`) | — | Pure presentation behind settings |
| Ranking range labels | Data adapter (localize `custom_data.rangeLabels`) | Ranking components | Follows the existing per-locale customData resolution in the provider |

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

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

### Deferred Ideas (OUT OF SCOPE)
- Directional metric as a choice (only if a deployment asks).
- Admin App controls for these settings (v2.21 settings editor).
- D12, the contestant app's election-change note (contestant workstream).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| PORT-01 | A project can choose the Euclidean distance metric instead of Manhattan by setting (L12). | § PORT-01: the algorithm becomes a `$derived` read through a getter in `matchState`; measured scores that tell the metrics apart (perm-branding 75 % vs 65 %) |
| PORT-02 | The voter sees a warning when the chosen election has fewer candidates than a set threshold (D9). | § PORT-02: `elections.fewNominationsWarning`, results warning in the entity-tab layout from a new `nominationCounts` accessor, picker warnings from `getNominationCounts` |
| PORT-03 | When only one election has nominations, it is selected automatically (D10). | § PORT-03: "elections on offer" filtered by counts in `elections/+page.ts`; client fallbacks use `electionsWithNominations`; the `(located)` load is untouched; the `perm-missing-nominations` rewrite |
| PORT-04 | A project can always show the overall question number n/N by setting (D11). | § PORT-04: `QuestionHeading.svelte:82-90` branch; no unit test exists, Wave 0 adds one |
| PORT-05 | A project can show the pros and cons in the basic question info as well, by setting (F4). | § PORT-05: an optional `question` prop on `QuestionBasicInfo`, the voter layout condition at `questions/+layout.svelte:287-301`, DUF commit 150545417 |
| PORT-06 | A preference-order question can carry optional, translatable range labels, shown at the top and bottom of the ranked list in the small-label style. | § PORT-06: typed key, provider localization beside `localizeCustomDataLists`, `rangeLabels` prop on RankingInput/Display/Compare, threaded through `OpinionQuestionInput`, plus a seed example |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- **Context Destructuring Rule:** never destructure a reactive accessor (`appSettings`, `dataRoot`, `selectedElections`, `nominationsAvailable`, the new `nominationCounts`/`electionsWithNominations`); read `ctx.X`. Never bind `dataRoot` to an intermediate `$derived` alias. A new voter-context accessor must be added to the accessor list in `.claude/skills/components/context-reactivity.md`.
- **Results Navigation Invariants:** the `(located)` load must not read the URL tracked (`(located)/+layout.ts:43,46` read through `untrack`; guarded by `(located)/layout.tracking.test.ts`). No `view-transition-name` on a new element that can be on screen with a modal open; the results warning gets no transition name.
- **Comment hygiene:** comments describe current code; no phase/plan/D-NN references beyond `see phase N`; nothing addressed to the reviewer.
- **Localization:** every user-facing string in all 7 catalogues (`en fi sv da et fr lb`, `apps/frontend/messages/README.md`); regenerate `src/lib/types/generated/translationKey.ts` with `yarn workspace @openvaa/frontend generate:translation-key-type`. Prefer per-entity-type keys over interpolating an entity noun (grammar differs by locale).
- **WCAG 2.1 AA:** warnings are text + icon (not colour alone); a disabled option keeps a visible text reason; axe gate in E2E.
- **TypeScript strict, no `any`**; `MISSING_VALUE` only in matching contexts.
- **E2E hard rule + standing rule:** no full suite until Phase 229; targeted `--project` runs; a new feature test is a throwaway parked under `throwaway/`. A failing or did-not-run test blocks.
- **Code review checklist** `.agents/code-review-checklist.md`; `[package]` tag on commits touching packages per `openvaa-pr` conventions.

## Standard Stack

No new packages. Everything is in-repo.

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@openvaa/matching` | workspace | `DISTANCE_METRIC.Manhattan` / `.Euclidean`, `MatchingAlgorithm` | Already implements both metrics [VERIFIED: packages/matching/src/distance/metric.ts:14-30] |
| `@openvaa/app-shared` | workspace | `DynamicSettings`, `dynamicSettings`, `StoredSettingsSchema` (zod) | The settings pattern Phase 225/226 used [VERIFIED: codebase] |
| zod | repo-pinned | strict stored schema | already used by `storedSettings.schema.ts` |
| Svelte 5 / SvelteKit | repo-pinned | components, loads | — |

## Package Legitimacy Audit

No external packages are installed in this phase; slopcheck not applicable. **Packages removed:** none. **Packages flagged:** none.

## Architecture Patterns

### System Architecture Diagram

```
                 app_settings.settings (JSONB)
                          │  getAppSettings → StoredSettingsSchema (partial preserve)
                          ▼
   root +layout.ts ──► appSettings, elections, constituencies (no nominations)
          │
          ├─► /elections +page.ts ──► getNominationCounts() [NEW, nominations select under RLS]
          │        │                     │
          │        │   offered = elections minus (held ∧ count=0)  (fallback: all if none has any)
          │        ▼
          │   electionsStepOutcome({ elections: offered, ... })
          │        ├─ exactly 1 offered → 307 /constituencies?electionId=<it>  (picker skipped)
          │        └─ else → page: ElectionSelector(disabled empties + note; few-warning if constituency known)
          │
          ├─► /constituencies +page.ts ──► (counts only if showIn has 'picker' and a threshold is set)
          │        └─ page: ConstituencySelector + few-warning line for the chosen constituency
          │
          └─► (located) +layout.ts (UNCHANGED: untracked params, streams questions + nominations)
                   ▼
              dataRoot ─► voterContext
                   ├─ nominationAndQuestionState (hideIfMissingAnswers applied)
                   │     ├─► nominationsAvailable / nominationCounts [NEW] / electionsWithNominations [NEW]
                   │     └─► matchState ◄── algorithm() [$derived from matching.distanceMetric]
                   │                 └─► results list, ResultsPreview (same cells)
                   ▼
              results layouts: tabs = electionsWithNominations; single → active
              entity-tab layout: few-warning for active (election, entityType) when showIn has 'results'
```

### Recommended file touch map
```
packages/app-shared/src/settings/
  dynamicSettings.type.ts      # matching.distanceMetric, elections.fewNominationsWarning, questions.showQuestionNumber, questions.showArgumentsInBasicInfo + const lists
  dynamicSettings.ts           # defaults
  fewNominationsWarning.ts(+.test.ts)  # NEW pure helpers: resolve thresholds, isFew(count, threshold)
packages/app-shared/src/data/
  customData.type.ts           # Question.rangeLabels
  schemas/storedSettings.schema.ts(+.test.ts)
apps/frontend/src/lib/
  api/base/dataProvider.type.ts, dataTypes.ts, getDataOptions.type.ts   # getNominationCounts
  api/adapters/supabase/dataProvider/supabaseDataProvider.ts(+test)    # implementation + rangeLabels localization
  contexts/voter/voterContext.svelte.ts, voterContext.type.ts, matchState.svelte.ts(+tests, testUtils)
  routes/selectionOrder.ts? (no change needed; callers pass `elections`) + a NEW pure helper `electionsWithNominationCounts` in lib/routes or lib/utils
  components/electionSelector/ElectionSelector.svelte(+.type.ts, NEW test)
  components/questions/QuestionBasicInfo.svelte(+.type.ts, NEW test)
  components/ranking/RankingInput|RankingDisplay|RankingCompare(.svelte,.type.ts,+tests)
  components/questions/OpinionQuestionInput.svelte, components/infoAnswer/InfoAnswer.svelte
  dynamic-components/questionHeading/QuestionHeading.svelte (+NEW test)
apps/frontend/src/routes/(voters)/
  elections/+page.ts, +page.svelte; constituencies/+page.ts, +page.svelte
  (located)/questions/+layout.svelte
  (located)/results/[[electionTab]]/+layout.svelte, [[entityTab=etPl]]/+layout.svelte, .../[[id]]/+page.svelte
apps/frontend/messages/{7 locales}/{elections,constituencies,results}.json
packages/dev-seed/src/templates/defaults/questions-override.ts      # rangeLabels example
packages/dev-seed/src/templates/e2e/perm/perm-missing-nominations.ts + tests/tests/specs/perm/perm-missing-nominations.spec.ts
apps/docs/... (see § Settings and docs)
```

### Pattern 1: A setting in the Phase 226 shape
**What:** type in `DynamicSettings` (required, with a shipped default), default in `dynamicSettings.ts`, stored member `.optional().catch(undefined)` so a bad value drops only that member and keeps its siblings (`storedSettings.schema.ts:156`, `:169-179`), rejection tests (`storedSettings.schema.test.ts:522-600`), and the header doc paragraph of the schema that lists the `.catch` exceptions (`storedSettings.schema.ts:72`) and the test file's coverage list (test line 4) updated.
**Note:** `matching.organizationMatching` is a plain `.optional()` (`:155`): a bad value fails the whole `matching` member. D-01 says "a bad stored value falls back to Manhattan", so `distanceMetric` must use `.optional().catch(undefined)`, like `questionWeights`, so `minimumAnswers`/`organizationMatching` survive beside it.
**Merge:** `mergeSettings` merges objects member by member and replaces arrays whole (`packages/app-shared/src/utils/mergeSettings.ts:30-48`). A stored `{ elections: { fewNominationsWarning: { thresholds: { candidate: 6 } } } }` therefore keeps the default `showIn`, and a stored `showIn: []` replaces it (warning nowhere). That is the behaviour D-02 wants.

### Pattern 2: The algorithm through a getter (PORT-01)
```ts
// voterContext.svelte.ts: replaces the field at :76-81
#algorithm = $derived(
  new MatchingAlgorithm({
    distanceMetric: toDistanceMetric(this.#appSettings.matching.distanceMetric),
    missingValueOptions: { method: MISSING_VALUE_METHOD.RelativeMaximum }
  })
);
// :122-130
#matches: MatchState = matchState({ algorithm: () => this.#algorithm, /* … */ });

// matchState.svelte.ts: MatchStateDeps.algorithm: () => MatchingAlgorithm (:34);
// MatchCell #value reads `this.#deps.algorithm().match(...)` inside its $derived (:146), so a metric change recomputes the cell.
```
`toDistanceMetric('euclidean') → DISTANCE_METRIC.Euclidean`, anything else → `DISTANCE_METRIC.Manhattan`. Put the mapping in the frontend (`lib/utils/matching/`), because app-shared must not depend on `@openvaa/matching` just for this (check `packages/app-shared/package.json` deps before choosing otherwise). The `$derived` is lazy, so it may read `#appSettings`, which is declared later (the same rule the file's header states at `:40`).

### Pattern 3: "Elections on offer" for D-03
`SelectionInput.elections` is "the elections on offer … every election of `dataRoot` when absent" (`selectionOrder.ts:44-45`). `electionsStepOutcome` and `getImpliedElectionIds` already decide over that list (`:77-104`, `impliedParams.ts`). The Voter App's `elections/+page.ts:37-44` passes no `elections` today. Pass `elections: offered`, where:

- `offered = dataRoot.elections.filter(e => !(isHeldInScope(e) && count(e) === 0))`
- `count(e)` counts confirmed nominations of the `results.sections` entity types, at `e.round`, in the voter's constituency when one is chosen (or the election's `singleConstituency`), else across the whole election.
- "Held in scope" keeps upstream's deliberate rule (`elections/+page.ts:36` comment): an election not held in the chosen constituency is not "empty", it is "not listed". Only listed elections with zero count drop out.
- **Fallback:** when no election has any nomination, `offered = dataRoot.elections`. This keeps today's path, in which the voter reaches the results and its no-nominations state and modal, instead of a picker where everything is disabled.

### Pattern 4: Disabled option with a note (accessible)
In `ElectionSelector`, add `disabledIds?: Array<Id>` and `notes?: Record<Id, string>` (or one `optionNote` snippet). Each disabled option renders:
- the native checkbox with `disabled` and `aria-describedby="<noteId>"`,
- the visible note text after the name (`text-secondary`, not colour alone), e.g. "No candidates yet".

The label keeps `cursor-default` rather than `cursor-pointer`. The auto-select `$effect` (`ElectionSelector.svelte:36-41`) and the `pointer-events-none`/`disabled` single-option rule (`:53`, `:62`) must count selectable options, not `elections.length`. In `elections/+page.svelte:50-52`, `selected` defaults to the selectable elections only. The `onDisabledPress` focus query already skips `[disabled]` (`:112-113`). A native disabled control is exempt from the 1.4.3 contrast rule; the note text is not, so keep it in a passing token. Under the few-candidates warning, the same option gets a second note with the `warning` icon and per-type text, linked by `aria-describedby`.

### Anti-Patterns to Avoid
- **Fetching counts or implying elections inside the `(located)` load.** The voter context implies elections from the URL with *all* elections (`voterContext.svelte.ts:292-298`). A count-based implication in the load would make it load nominations for one election while `selectedElections` stays `[]`. The load also sits under the tracked-URL invariant. Keep implication in `elections/+page.ts`, which forwards `electionId` explicitly in the URL (`:52-57`).
- **Reading `voterCtx.matches[...]` to count.** Reading the whole tree computes every match cell (see phase 226). Count from the nomination tree (new `nominationCounts`), which computes no matches.
- **Awaiting the nomination stream in `results/[[electionTab]]/+layout.ts`.** That load is URL-only today (`:44-60`); making it depend on the streamed parent data would block the results load. It keeps `available.length === 1`; the client fallbacks pick the single election *with nominations*.
- **Wrapping `{@render children()}` in a new block in the results layouts.** The results-redraw guarantees rest on node identity (`voter-results-redraw`). Add the warning as a sibling *before* the existing children block, without a `view-transition-name`.
- **`{@html}` for range labels.** They are plain text. Render with `{label}`.

## Detailed Findings per Requirement

### PORT-01 Euclidean
- **Where chosen:** `voterContext.svelte.ts:76-81` (`#algorithm = new MatchingAlgorithm({ distanceMetric: DISTANCE_METRIC.Manhattan, … })`), passed as a value into `matchState` at `:122-130`, used at `matchState.svelte.ts:146` inside `MatchCell.#value`. `MatchingAlgorithm.distanceMetric` is a plain public field (`packages/matching/src/algorithms/matchingAlgorithm.ts:18-31`), which is not reactive. → Pattern 2.
- **The results preview** reads `voterCtx.getMatches` (`ResultsPreview.svelte`), which goes through the same `matchState` cells, so it follows automatically.
- **Other hard-codings of Manhattan:** test-only. `matchState.testUtils.ts:233` and `matchState.svelte.test.ts:55,162,215,266` construct algorithms or pass `{ match }` stubs; they change to `algorithm: () => …`. `dev-seed/tests/latent/clustering.integration.test.ts:20` uses Manhattan for its own clustering assertion, which is unrelated and stays. `apps/frontend/src/lib/utils/settings.test.ts` uses a fake `matching.algorithm` key as merge fodder, which is unrelated. **No server-side matching** exists: no Edge Function or `apps/supabase` code imports `@openvaa/matching`. **No analytics** carries the metric (Phase 228 owns events).
- **Docs that state the metric is fixed:** `apps/docs/.../publishers-guide/preparing/matching/+page.md:78` ("changing the metric requires a change to the application's source code") must be rewritten. `about/features/+page.md:102-104` lists the metrics the module supports; add that a project chooses Manhattan or Euclidean by setting.
- **How scores differ (measured with the built package, Likert-5, RelativeMaximum):**

| Voter | Candidate answers | Manhattan | Euclidean |
|-------|-------------------|-----------|-----------|
| Q1=5, Q2=5 | (5,1) / (3,3) | 50 % / 50 % (tie) | 29 % / 50 % |
| Q1=3, Q2=5 | (5,1) / (3,3) | 25 % / 75 % | 21 % / 65 % |

The two metrics agree with one answered question (one dimension), so any assertion needs ≥2 answered questions. **Browser discriminator:** `perm-branding`'s two candidates both answer 3, 3 (225 throwaway header). With the voter at Q1=3, Q2=5, Manhattan gives **75 %** and Euclidean **65 %**. `perm-org-matching` (`ca-1-1a` 5,1,5,5; `ca-2-1a` 3,3,3,3) after Q1=5, Q2=5 gives 50/50 vs 29/50. On the e2e/base dataset the polar candidates score 100 % and 0 % under both metrics, so use an intermediate card's percentage there and record it in the first green run (226-08 precedent). **Unit:** `matchState.svelte.test.ts` gets a case with a real `MatchingAlgorithm` per metric on the two-question fixture above, plus a case where the getter switches the metric and the same cell recomputes.

### PORT-02 Few-candidates warning
- **Counting in the voter app today:** `nominationAndQuestionState` builds per election → entity type → `{ nominations }` for the selected elections, at `election.getMostSpecificConstituency(selectedConstituencies)` (`nominationAndQuestionState.svelte.ts:47-55`). It applies `entities.hideIfMissingAnswers` (`:66-97`) and includes only `results.sections` types (`voterContext.svelte.ts:196`). `nominationsAvailable` is the boolean projection (`voterContext.svelte.ts:204-212`). `Election.getNominations(type, constituency)` is exact-constituency and current-round (`packages/data/src/objects/election/election.ts:93-103`).
- **New accessor:** `nominationCounts: { [electionId: Id]: Partial<Record<EntityType, number>> }`, a `$derived` over `#nominationsAndQuestions.value` in the shape of `#nominationsAvailable`. It is a reactive accessor: never destructure it, and add it to `voterContext.type.ts` and the skill's accessor list.
- **Results placement (recommended):** `results/[[electionTab]]/[[entityTab=etPl]]/+layout.svelte`, inside the panel `div` (`:104`), *before* the existing `{#if activeEntityType || drawerVisible}` block. Render `<Warning class="mb-md" data-testid="voter-results-few-nominations-warning">{t(\`results.fewNominations.${activeEntityType}\`)}</Warning>` when `showIn.includes('results')`, the active type has a threshold, and `0 < count < threshold` for `(activeElectionId, activeEntityType)`. One line for the tab in view is DUF's "above the results" (DUF read `$matches[activeElectionId].candidate.length`, warned when `n !== 0 && n < 6`, commits cfe6447c0, 3bb53a21b, dfb36f8e0). The count is the *shown* list, after `hideIfMissingAnswers`, as in DUF. With 0 the existing no-nominations states speak, so it is not "few".
- **Election picker before a constituency is chosen → RESOLVED: omit the few-warning there.** In the default (elections-first) flow, warn on the election picker only for an election whose constituency is already known: the constituency-first flow (`startFromConstituencyGroup`), or `election.singleConstituency`. Otherwise the constituency picker shows it. A whole-election count would be misleading: a 30-constituency election has many candidates overall and few in each. Counting the whole election is right only for *emptiness* (D-03), because zero overall means zero everywhere.
- **Constituency picker placement:** the selector is a `Select` (native `<select>` or an autocomplete combobox, `components/select/Select.svelte`), whose options cannot carry an icon. Render one `Warning` line per affected election *below* `ConstituencySelector` for the chosen constituency, e.g. "Only a few candidates are standing in {constituency} in {election}." (`role="status"` so it is announced after a pick). Key the count per `(election, chosen constituency id)` from `selected` (`constituencies/+page.svelte`, the `selected` map).
- **Picker counts are published counts** (confirmed nominations), not shown counts. `hideIfMissingAnswers` can hide some on the results. Document this one-line divergence in the publishers' docs.
- **Reuse:** `components/warning/Warning.svelte` (flex row, `Icon name="warning"`, `text-warning`, passes `role`/`id`/`class`). It is already used with `role="status"` in the nomination editor (`contestant/.../details/+page.svelte:675`). Icon `warning`.
- **Pure helper + tests:** `packages/app-shared/src/settings/fewNominationsWarning.ts` with `isFewNominations(count, threshold?)` (`threshold !== undefined && count > 0 && count < threshold`) and `fewNominationTypes(counts, settings)` returning the warned entity types; unit-tested beside `resultsPreview.test.ts`.

### PORT-03 Elections without nominations
- **Every `length === 1` site:**

| Site | Today | Change |
|------|-------|--------|
| `elections/+page.svelte:89` | ingress text single/multiple | count *selectable* listed elections |
| `elections/+page.svelte:50-52` | `selected` defaults to all listed | default to selectable only |
| `components/electionSelector/ElectionSelector.svelte:38,53,62` | auto-select/disable when one | count selectable |
| `elections/+page.ts:37-44` | `electionsStepOutcome` over all elections | pass `elections: offered` (Pattern 3) → exactly one offered ⇒ `goto` constituencies with `electionId` (picker skipped) |
| `results/[[electionTab]]/+layout.ts:51` | redirect when one *URL* election | **unchanged** (URL-only, no nominations at load) |
| `results/[[electionTab]]/+layout.svelte:76` and `:170` (accordion when `dataRoot.elections.length > 1`), `:173` options | all selected | `activeElectionId = tab ?? (withNoms.length === 1 ? withNoms[0].id : undefined)`; accordion when `withNoms.length > 1`, options `withNoms` |
| `[[entityTab=etPl]]/+layout.svelte:54` | same fallback | `withNoms` |
| `[[entityTab]]/[[entity]]/[[id]]/+page.svelte:68` | same fallback | `withNoms` |
| `voterContext.svelte.ts:180` (`#currentResultsElection` rule 2) | `selectedElections.length === 1` | `electionsWithNominations.length === 1` |
| `lib/routes/impliedParams.ts:30` | `elections.length === 1` | unchanged (callers pass `elections`) |

`withNoms` = new accessor `voterCtx.electionsWithNominations` = `selectedElections.filter(e => nominationsAvailable[e.id])`, in the order of `selectedElections`. The results pages render only after `(located)/+layout.svelte` sets `ready` , so `nominationsAvailable` has settled when they read it (`ready = true` at `:100`, after `awaitNominationsSettled`).
- **Are nominations known? No, not at the pickers and not in the `(located)` load before redirect.** Root `+layout.ts:35-40` loads no nominations. `(located)/+layout.ts:52-101` implies or redirects using elections and constituencies only. Nominations stream from `:117-123` *after* that. → **Recommended:** add `getNominationCounts()` to `DataProvider` (`api/base/dataProvider.type.ts:15-70`). The Supabase implementation runs `this.scopedFrom('nominations').select('election_id, constituency_id, entity_type, election_round').eq('confirmed', true)` through `fetchAllRows` (the `_getElectionData` pattern, `supabaseDataProvider.ts:428-441`) and aggregates client-side into counts. RLS already limits anon to published projects, confirmed rows and confirmed entities (`apps/supabase/supabase/schema/302-rls.sql:1087-1099`). The explicit `confirmed` filter keeps signed-in project admins, who may read unconfirmed rows, on the same counts as anon, mirroring `get_nominations`' `p_include_unconfirmed false` (`503-entity-rpcs.sql:101`). `nominations` is a `ProjectScopedTable` (`supabaseAdapter.type.ts:26`). No migration. Call it from `elections/+page.ts` whenever `dataRoot.elections.length > 1` or the picker warning is on, and from `constituencies/+page.ts` only when the picker warning is on. Build the client as `nominations/+layout.ts:17,30` does (`createDataProvider({ fetch, client: supabaseClient })` from `await parent()`). A failed count read degrades to "no counts" (today's behaviour), logged once.
- **Tracked-URL risk:** none if the `(located)` load is not edited. If a plan ever adds a fetch there, it must sit inside the existing implication branch and read nothing from `url` except through `untrack`, and `layout.tracking.test.ts` must stay green. The recommendation does not touch the file.
- **Deployment-visible risk (raised, not settled by a setting):** (1) one extra `/rest/v1/` request on `/elections` (and on `/constituencies` with the picker warning). The performance budget counts results-route requests only (`specs/perf/performance-budget.spec.ts:52`), which this does not change. (2) **The canonical `perm-missing-nominations` spec breaks** (2 elections, el-2 empty, `nominationsInElectionIndices: [0]`; the spec clicks Continue on `/elections` with both selected and asserts the 'some' modal). → Change the template to `elections: 3, nominationsInElectionIndices: [0, 2]` and rewrite the spec. The rewritten spec asserts (a) `/elections` lists el-2 disabled with the note and el-1/el-3 checked, and axe passes; (b) Continue reaches the questions with no modal; (c) a deep link `/results?electionId=<el-1>&electionId=<el-2>&constituencyId=<co>` still shows the 'some' modal with el-2 "not available". That keeps the modal's coverage, because deep links bypass the picker. Every other multi-election perm dataset nominates in every election × constituency pair the voter can reach (checked: `perm-2e-shared`, `perm-2e-asymmetric`, `perm-disjoint-1co`, `perm-not-located-2e2cg`, `perm-disable-election-1co/2co`, `perm-startfromcg`, `perm-hide-category-tags`/`-election-tags` via `buildMinimal`'s default `nominationsInElectionIndices = all`, `buildMinimal.ts:344`). e2e/base has two elections, both nominated.
- **The 'some' modal stays reachable:** elections-first with a multi-constituency election that has nominations elsewhere but not in the voter's constituency, or deep links.

### PORT-04 Question number
`QuestionHeading.svelte:81-90`: with `showCategoryTags`, the `CategoryTag` `suffix` is the in-block `i/k`; else `t('common.question')` + `<span class="text-secondary">{index+1}/{numQuestions}</span>`. Change: with tags on and `appSettings.questions.showQuestionNumber`, pass `suffix={undefined}` and render the "Question n/N" markup *after* the tag (inside the same `PreHeading` flex row). The component is shared with the Contestant App (`contestant/.../questions/[questionId]/+page.svelte:379-385` passes `questionBlocks`), and it already reads `questions.showCategoryTags` there, so the new setting applies in both apps; document that. **There is no `QuestionHeading` unit test** (grep: only a mock in the contestant page test, `page.svelte.test.ts:241`), so Wave 0 adds `QuestionHeading.svelte.test.ts` covering four cases: tags on/off × setting on/off. Mock `getAppContext`/`getVoterContext` as `ResultsPreview.svelte.test.ts` does. E2E: `perm-hide-category-tags` and `perm-hide-election-tags` assert tag presence/absence only, and the default is off, so they are unchanged.

### PORT-05 Arguments in basic info
- `QuestionBasicInfo.svelte` is an `Expander` titled `common.readMore` around `{@html sanitizeHtml(info)}`, with no question prop. `QuestionArguments.svelte` takes `question`, reads `getCustomData(question).arguments` and renders nothing without them. `QuestionExtendedInfo` uses it in the dialog.
- **Voter render site:** `(located)/questions/+layout.svelte:286-302`. With `interactiveInfo.enabled && hasExtendedInfo(question)` the button and dialog show, else `{:else if info}` shows `QuestionBasicInfo`, and nothing shows when `info` is empty. **Change:** add an optional `question?: AnyQuestionVariant` prop (DUF 150545417 did exactly this). When it is given, render `{#key question.id}<QuestionArguments {question} class="mt-lg" />{/key}` after the info inside the Expander. In the layout pass `question` when `appSettings.questions.showArgumentsInBasicInfo`, and widen the branch to `{:else if info || (showArgs && hasArguments(question))}` so a question with arguments but no info text still gets the expander. The two modes are exclusive, so the dialog and the expander never both render the arguments' test ids on one page.
- **Contestant app → RESOLVED: voter-only in this phase.** DUF also passed `{question}` on the candidate page, but the setting is a `questions.*` (voter) setting, and the Contestant App's question chrome is governed by `contestantApp.questions.*` (`dynamicSettings.ts:100-104`). The contestant call site (`+page.svelte:388-390`) does not pass `question`, so its output is unchanged. A `contestantApp.questions.showArguments…` setting is left to the contestant workstream.
- Tests: `QuestionBasicInfo.svelte.test.ts` (new): no `question` → as before; with a question that has arguments → pros before cons inside the expander; without arguments → nothing extra. `QuestionArguments.svelte.test.ts` exists. E2E: `perm-interactive-info` covers both info modes and per-type arguments, and its default stays off.

### PORT-06 Range labels
- **Typing:** add to `CustomData['Question']` (`packages/app-shared/src/data/customData.type.ts:30-120`): `rangeLabels?: { top?: string; bottom?: string }`, documented as "stored as a `LocalizedString` each; the provider resolves the locale the data was read in", matching how `arguments`/`infoSections`/`terms` are documented.
- **Validation and localization:** there is no zod schema for question customData. Values are trusted and resolved in the provider (`supabaseDataProvider.ts:833-843`, `localizeCustomDataLists.ts:6` handles the three list keys). Add a sibling `localizeRangeLabels(customData, locale, defaultLocale)` in `adapters/supabase/utils/`. It takes each of `top`/`bottom` when it is a `LocalizedString` object (`pickLocalized` / `getLocalized`) or a plain string, drops a blank or non-string result, and drops `rangeLabels` when neither survives. Call it for `preferenceOrder` rows only, and unit-test it beside `localizeCustomDataLists.test.ts`. "Validated like the other customData" means this tolerant parse; no DB check (D-06: no migration).
- **Components:** `RankingInput` ranked list `ol` at `:263-330` (empty-hint `<p>` at `:325`; pool label already uses `small-label` at `:346`). `RankingDisplay` `ol` at `RankingDisplay.svelte:35`. `RankingCompare` is a `<table>` with a visually hidden caption (`:87-90`). Add `rangeLabels?: { top?: string; bottom?: string }` to all three. Render `<p class="small-label" id=…>` above and below the ranked list (for Compare, above and below the table). Add the ids to the group's description in `RankingInput` (`groupDescription`, `:113`). Render them only when given, so a question without labels is byte-identical. `small-label` = `text-secondary text-xs font-normal uppercase` (`app.css:383`); `OpinionQuestionInput` hand-rolls the same classes at `:226`.
- **Where the voter sees the list:** answer mode `OpinionQuestionInput.svelte:191-212` (`RankingInput`); display mode `:213-237` (`RankingCompare` when both answers exist, the entity drawer's opinions tab; `RankingDisplay` otherwise); info rankings `InfoAnswer.svelte:110-118` (`RankingDisplay`, non-tag format). Thread `getCustomData(question).rangeLabels` through all of them. Contestant pages use `OpinionQuestionInput` too, so the candidate sees the same labels; that is desirable, document it.
- **Seed example:** `packages/dev-seed/src/templates/defaults/questions-override.ts:174-177` builds ranking `custom_data` from `plan.ranking.customData`. Add `rangeLabels: { top: { en, fi, sv }, bottom: { en, fi, sv } }` to the complete opinion ranking (plan index 27). The locale fan-out does not touch `custom_data` (`dev-seed/src/locales.ts:53-63`), so write the three locales by hand. Leave e2e/base unchanged; the throwaway writes labels on `test-e2e-base-qu-opin-base-9-ranking` and restores them.

### Settings and docs (Claude's discretion → recommendations)

| Setting | Type | Default | Stored schema |
|---------|------|---------|---------------|
| `matching.distanceMetric` | `DistanceMetricName = (typeof DISTANCE_METRIC_NAMES)[number]`, `DISTANCE_METRIC_NAMES = ['manhattan', 'euclidean'] as const` | `'manhattan'` | `z.enum(DISTANCE_METRIC_NAMES).optional().catch(undefined)` |
| `elections.fewNominationsWarning` | `{ thresholds: { candidate?: number; organization?: number }; showIn: Array<FewNominationsPlacement> }`, `FEW_NOMINATIONS_PLACEMENTS = ['results', 'picker'] as const` | `{ thresholds: {}, showIn: ['results', 'picker'] }` (no thresholds ⇒ no warning anywhere) | `z.strictObject({ thresholds: z.strictObject({ candidate: z.number().int().min(1).optional(), organization: … }).optional(), showIn: z.array(z.enum(FEW_NOMINATIONS_PLACEMENTS)).optional() }).optional().catch(undefined)` |
| `questions.showQuestionNumber` | `boolean` | `false` | `z.boolean().optional()` |
| `questions.showArgumentsInBasicInfo` | `boolean` | `false` | `z.boolean().optional()` |

- `fewNominationsWarning` lives under `elections` (CONTEXT's own example). Its doc comment and the `elections` block's sentence "These have no effect if there is just one election" (`dynamicSettings.type.ts:303-305`) must be amended, since the results warning applies with one election. The default `showIn` holds both places because Kalle asked for both. The threshold is "fewer than", as in DUF (6 ⇒ warn at 1-5).
- The two booleans get plain `.optional()`, like their siblings at `storedSettings.schema.ts:166-168` (a non-boolean fails `questions`, as for `showCategoryTags`). If the planner prefers isolation, `.catch(undefined)` on them is also consistent with `autoAdvance`'s neighbour `resultsPreview`. **Recommendation:** plain `.optional()` for the booleans; `.catch(undefined)` for the two structured members.
- Rejection tests (each value parses as absent while a sibling survives): `distanceMetric: 'directional'`, `'Euclidean'`, `1`. For `fewNominationsWarning`: `thresholds.candidate: 0`, `2.5`, `-1`, `'6'`; `thresholds.alliance: 3` (unknown key); `showIn: ['header']`; an unknown member. Accept tests: each full and partial valid value.
- **Docs to touch:**
  - `apps/docs/src/routes/(content)/publishers-guide/app-settings/+page.md`: § `matching` (:121, `distanceMetric`), § `questions` (:138, the two booleans), § `elections` (:188, `fewNominationsWarning` with the published-vs-shown count note).
  - `developers-guide/configuration/app-settings/+page.md`: rows beside `:69-83` for `matching.distanceMetric`, `elections.fewNominationsWarning.thresholds.candidate`, `.thresholds.organization`, `.showIn`, `questions.showArgumentsInBasicInfo`, `questions.showQuestionNumber` (alphabetical as the table is).
  - Feature pages: `publishers-guide/preparing/matching/+page.md:78` (metric now a setting), `about/features/+page.md:~100-108` (metric by setting; few-candidates warning; question number; arguments in basic info), `publishers-guide/preparing/the-voter-see-when-using/+page.md:18` (empty elections disabled; only one with nominations auto-selected), `publishers-guide/preparing/the-statements-or-questions-posed/+page.md:~212` and `developers-guide/backend/data-import-and-deletion/+page.md:38` (the `custom_data.rangeLabels` key).
  - Generated component docs: `yarn workspace @openvaa/docs generate:component-docs` for `ElectionSelector`, `QuestionBasicInfo`, `RankingInput`, `RankingDisplay`, `RankingCompare`, `InfoAnswer` (if its doc changes) and `dynamic-components/questionHeading/QuestionHeading` (its `### Settings` list gains the new setting), plus the generated index page.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Euclidean distance | a new metric/kernel | `DISTANCE_METRIC.Euclidean` | already normalises subdimensions (`euclideanSubdimWeight`) |
| Warning line | a new alert markup | `Warning` component + `Icon name="warning"` | text+icon, existing contrast-checked token |
| "Only one election" logic | a parallel implication path | `electionsStepOutcome({ elections: offered })` | the shared selection module already takes the offer list; contestant app unaffected |
| Locale resolution of customData | ad-hoc `obj[locale]` | `pickLocalized` / `getLocalized` (as `localizeCustomDataLists`) | same fallback chain as every localized value |
| Nomination counting before `(located)` | loading full `getNominationData` on the pickers | four-column `nominations` select | `get_nominations` returns entity answers and images: far heavier |
| Settings merge semantics | custom merging of `showIn` | `mergeSettings` (arrays replace whole) | already the app's rule |

## Runtime State Inventory

Not a rename or migration phase. Stored data note: `app_settings.settings` rows with none of the new keys parse unchanged (all optional), so no data migration is needed. Verified by the schema's optional members.

## Common Pitfalls

### Pitfall 1: Metric set once
**What goes wrong:** the setting changes but the scores stay Manhattan. **Why:** the algorithm is a field initializer and `matchState` holds the object. **Avoid:** Pattern 2; a unit test that switches the getter and sees the cell recompute.

### Pitfall 2: Implying the election in two places
**What goes wrong:** the `(located)` load loads one election while `selectedElections` is `[]`, so results hang on "select election". **Why:** `voterContext.svelte.ts:292-298` implies from the URL over all elections. **Avoid:** imply only in `elections/+page.ts`, which writes `electionId` into the URL.

### Pitfall 3: All elections empty → dead picker
**Avoid:** the fallback in Pattern 3 (no counts or all zero ⇒ upstream behaviour).

### Pitfall 4: Results remount
**What goes wrong:** the warning added around `children` remounts the list on a tab change. **Avoid:** a sibling block; run `voter-results-redraw` and `cold-entry-dataroot`.

### Pitfall 5: The `selected` default including disabled elections
`elections/+page.svelte:50-52` selects every listed election. Left as is, a disabled election is submitted. Filter by selectable.

### Pitfall 6: Counts diverge from the shown list
Picker counts are published; results counts are after `hideIfMissingAnswers`. Document it; don't "fix" it by loading answers on the picker.

### Pitfall 7: Strict schema drops a sibling
A plain `.optional()` enum for `distanceMetric` would make a typo reset `minimumAnswers`. Use `.catch(undefined)`.

### Pitfall 8: Interpolated entity nouns
`{entities}` from `common.candidate.plural` reads badly in inflected languages. Use per-type keys (`results.fewNominations.candidate`/`.organization`, `elections.fewNominations.candidate`/…, `constituencies.fewNominations.candidate`/… with `{election}`/`{constituency}` placeholders, `elections.noNominations`).

## Code Examples

### Count aggregation (provider)
```ts
// Supabase provider; mirrors `_getElectionData`'s paging (supabaseDataProvider.ts:428-441)
const rows = await fetchAllRows(
  (from, to) =>
    this.scopedFrom('nominations')
      .select('election_id, constituency_id, entity_type, election_round')
      .eq('confirmed', true)
      .order('id')
      .range(from, to),
  { pageSize: staticSettings.dataAdapter.pageSize, label: 'getNominationCounts' }
);
// → Array<{ electionId, constituencyId, entityType, electionRound, count }>
```

### Offered elections (pure, unit-tested)
```ts
// lib/routes (or lib/utils): pure, handed values, never a context
export function electionsOnOfferByNominations({
  dataRoot,
  countOf,
  constituencies
}: {
  dataRoot: DataRoot;
  /** Confirmed nominations of the `results.sections` types at the election's round, in the given constituency or, without one, in the whole election. */
  countOf: (election: Election, constituency?: Constituency) => number;
  constituencies: Array<Constituency>;
}): Array<Election> {
  const scopeOf = (e: Election) => e.getMostSpecificConstituency(constituencies) ?? e.singleConstituency;
  const held = (e: Election) => !constituencies.length || dataRoot.getElectionsHeldIn(constituencies, [e]).length > 0;
  const empty = (e: Election) => held(e) && countOf(e, scopeOf(e)) === 0;
  const offered = dataRoot.elections.filter((e) => !empty(e));
  // No election has a nomination (or no counts were read): keep today's behaviour.
  return offered.some((e) => held(e)) ? offered : dataRoot.elections;
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Metric hard-coded Manhattan | `matching.distanceMetric` | this phase | docs `matching/+page.md:78` must change |
| Picker unaware of nominations; modal after selection | counts on the picker; empties disabled; single auto-selected | this phase | `perm-missing-nominations` rewritten |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | The default `showIn` should be `['results', 'picker']` (Kalle chose "results and also at the pickers"; CONTEXT fixes only "no thresholds by default") | Settings | A publisher setting a threshold sees picker notes they did not expect; trivially changed |
| A2 | Rewriting the canonical `perm-missing-nominations` spec and template is allowed under the standing rule (it changes an existing test because the behaviour changed; it adds none) | PORT-03 | If not allowed, the phase cannot close green; the orchestrator should confirm |
| A3 | One extra anon `nominations` read on `/elections` is acceptable for a large election (a select of four columns, paged at `dataAdapter.pageSize`) | PORT-03 | Slower picker on very large deployments; mitigable later with an RPC that aggregates server-side |
| A4 | The copy wording ("No candidates yet", "Only a few candidates…") | PORT-02/03 | Copy only; UI-SPEC or Kalle may reword |

## Open Questions (all RESOLVED)

1. **Election-picker few-warning before a constituency is chosen.** RESOLVED: omit it; warn on the election picker only when the election's constituency is known (constituency-first, or a single-constituency election); the constituency picker warns otherwise. Emptiness (D-03) uses the whole-election count.
2. **Where the nomination counts come from at the pickers.** RESOLVED: new `getNominationCounts` data-provider method, a select of four columns under the existing RLS, called from the picker loads only. No migration. The `(located)` load is not changed.
3. **The `(located)` and results `+layout.ts` single-election checks.** RESOLVED: both stay URL-based; the client fallbacks and `#currentResultsElection` use `electionsWithNominations`.
4. **What happens when every election is empty.** RESOLVED: fall back to all elections on offer (today's behaviour and its no-nominations state).
5. **PORT-05 in the Contestant App.** RESOLVED: voter-only; the contestant call site does not pass `question`.
6. **PORT-04 in the Contestant App.** RESOLVED: follows automatically (shared `QuestionHeading`, same as `showCategoryTags`); documented.
7. **Range labels in the contestant app and the info ranking.** RESOLVED: shown wherever the question's ranking list is shown (shared components); documented.
8. **`perm-missing-nominations` breakage.** RESOLVED: template to 3 elections (`[0, 2]` nominated), spec rewritten as in § PORT-03; it is the D-03 picker proof. The auto-skip proof is a throwaway on the same project that unconfirms el-3's nominations and restores them.
9. **Setting names and nesting.** RESOLVED: the table in § Settings and docs.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | build, unit tests | ✓ | v24.21.0 | — |
| vitest | unit tests | ✓ | 5.1.1 (frontend run) | — |
| Docker + Supabase (`openvaa-stack-up`) | targeted E2E only | not started (cloud box starts it on demand) | — | none; E2E waits for it |

Unit tests confirmed runnable: `apps/frontend` `matchState.svelte.test.ts` + `RankingDisplay.svelte.test.ts` 93 passed; `packages/app-shared` `storedSettings.schema.test.ts` 98 passed (2026-12-21).

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | vitest 5.1.1 (frontend, app-shared, dev-seed); Playwright for targeted E2E |
| Config file | per-workspace `vitest.config.*`; `tests/playwright.config.ts` |
| Quick run command | `cd apps/frontend && npx vitest run <file>` / `cd packages/app-shared && npx vitest run <file>` |
| Full suite command | `yarn test:unit` (unit); E2E full suite is Phase 229's |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| PORT-01 | stored `distanceMetric` accept/reject | unit | `cd packages/app-shared && npx vitest run src/data/schemas/storedSettings.schema.test.ts` | ✅ (extend) |
| PORT-01 | Euclidean scores 29/50 vs Manhattan 50/50; getter switch recomputes the cell | unit | `cd apps/frontend && npx vitest run src/lib/contexts/voter/matchState.svelte.test.ts` | ✅ (extend) |
| PORT-02 | `isFewNominations`, `fewNominationTypes` | unit | `cd packages/app-shared && npx vitest run src/settings/fewNominationsWarning.test.ts` | ❌ Wave 0 |
| PORT-02 | stored `fewNominationsWarning` accept/reject | unit | storedSettings.schema.test.ts | ✅ (extend) |
| PORT-02 | results warning shown/hidden by threshold, showIn, count 0 | unit | `npx vitest run "src/routes/(voters)/(located)/results/[[electionTab]]/layout.svelte.test.ts"` or a new entity-tab layout test | ✅/❌ |
| PORT-02/03 | `getNominationCounts` aggregation, confirmed filter, paging | unit | `npx vitest run src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts` | ✅ (extend) |
| PORT-03 | offered-elections helper (held vs empty, fallback, constituency-first) + `electionsStepOutcome` with offered list | unit | `npx vitest run src/lib/routes/selectionOrder.test.ts` (+ new helper test) | ✅ (extend) |
| PORT-03 | ElectionSelector disabled option + note + describedby; auto-select counts selectable | component | `npx vitest run src/lib/components/electionSelector/ElectionSelector.svelte.test.ts` | ❌ Wave 0 |
| PORT-03 | `(located)` load untracked reads | unit | `npx vitest run "src/routes/(voters)/(located)/layout.tracking.test.ts"` | ✅ (must stay green) |
| PORT-03 | voter context `electionsWithNominations`, `nominationCounts`, `currentResultsElection` | unit | `npx vitest run src/lib/contexts/voter/` (nominationAndQuestionState / a new voterContext projection test) | partial |
| PORT-04 | heading tag/number matrix | component | `npx vitest run src/lib/dynamic-components/questionHeading/QuestionHeading.svelte.test.ts` | ❌ Wave 0 |
| PORT-05 | basic info with/without question and arguments | component | `npx vitest run src/lib/components/questions/QuestionBasicInfo.svelte.test.ts` | ❌ Wave 0 |
| PORT-06 | provider localization of `rangeLabels` | unit | `npx vitest run src/lib/api/adapters/supabase/utils/localizeRangeLabels.test.ts` | ❌ Wave 0 |
| PORT-06 | labels render (and absence is unchanged) in Input/Display/Compare | component | `npx vitest run src/lib/components/ranking/` | ✅ (extend) |
| all | browser proof | E2E throwaway | see below | ❌ (throwaway) |

### E2E: existing projects that exercise these routes (by name, `tests/playwright.config.ts`)
Base-dataset projects (cheap: they depend only on `data-setup-base`):
- `voter-journey`: the full walk through `/elections` (2 elections) and `/constituencies`, questions with the ranking question, results scores.
- `a11y-smoke`: axe on `/elections`, `/elections` unselected, `/constituencies`, the ranking question, the drawer opinions (RankingCompare).
- `voter-results-redraw` and `cold-entry-dataroot`: results-navigation invariants, node identity.
- `voter-journey-mobile`, `voter-alliance`, `voter-nominations`, `performance` (results fetch budget; `matchState` changed).

Perm chain (a `--project <entry>` run pulls the anchor and every earlier entry):
- `perm-missing-nominations` (chain entry 15) includes `perm-2e-shared` (6), `perm-2e-asymmetric` (7), `perm-startfromcg` (8), `perm-disjoint-1co` (9), `perm-disable-election-1co/2co` (10/11) and `perm-not-located-2e2cg` (12), which covers every picker topology.
- `perm-org-matching` (entry 26) additionally covers `perm-hide-election-tags`/`perm-hide-category-tags` (heading), `perm-interactive-info` (info/arguments modes) and exact Manhattan org scores. **Recommended phase-close chain run: one `--project perm-org-matching` run** (it subsumes entry 15). Interim runs use `--project perm-missing-nominations`.

### Throwaways (standing rule; red first, then green, then parked under `throwaway/`)
1. **`227-small-ports.throwaway.spec.ts` on the base dataset, attached to `voter-alliance`.** Uncommitted widening: `testMatch: /(voter-alliance|227-small-ports\.throwaway)\.spec\.ts/`, `fullyParallel: false`, `workers: 1`; file placed in `tests/tests/specs/voter/`. A base project avoids the perm chain altogether. Each test writes settings with `SupabaseAdminClient.updateAppSettings`, and question `custom_data` with `findData` + `update('questions', id, …)`, restoring both in `finally`. Proves:
   - PORT-01: the same voter walk gives a different percentage for a named intermediate card under Euclidean; numbers recorded in the first green run.
   - PORT-02: `thresholds.candidate` high enough to warn on a base election; the results warning on the candidate tab; none on the organization tab without a threshold; `showIn: ['picker']` hides the results line and shows the constituency-picker line after a pick; `showIn: []` shows none; axe on both.
   - PORT-04: "Question n/N" beside the tag, without the in-category suffix.
   - PORT-05: arguments written into one base opinion question appear inside the basic-info expander.
   - PORT-06: `rangeLabels` on `test-e2e-base-qu-opin-base-9-ranking` render above and below the ranked list in answer mode and in the drawer comparison; absent labels leave no element.
2. **`227-elections-nominations.throwaway.spec.ts` attached to `perm-missing-nominations`** (widened `specMatch` plus `workers: 1`). It unconfirms el-3's nominations with the service client (`update('nominations', id, { confirmed: false })`), then asserts that Start lands past `/elections` with `electionId=<el-1>` only and that the results show no election tabs. It restores the nominations in `finally`. The rewritten canonical spec carries the disabled-option proof.

### Sampling Rate
- **Per task commit:** the unit files of the task.
- **Per plan:** its targeted `--project` runs (one per project, the wrapper keeps the last `--project`).
- **Phase gate:** targeted green on `voter-journey`, `a11y-smoke`, `voter-results-redraw`, `cold-entry-dataroot`, `voter-journey-mobile`, `voter-alliance` (plus throwaway 1), `voter-nominations`, `performance`, and the chain run `perm-org-matching` (with throwaway 2 widened on `perm-missing-nominations`, or a separate `--project perm-missing-nominations` run for it). Counts are compared against the last recorded baselines (225-10 and 224-10 SUMMARY tables; `perm-org-matching` 584 in 224-10). No full suite (Phase 229).

### Wave 0 Gaps
- [ ] `packages/app-shared/src/settings/fewNominationsWarning.test.ts`
- [ ] `apps/frontend/src/lib/components/electionSelector/ElectionSelector.svelte.test.ts`
- [ ] `apps/frontend/src/lib/dynamic-components/questionHeading/QuestionHeading.svelte.test.ts`
- [ ] `apps/frontend/src/lib/components/questions/QuestionBasicInfo.svelte.test.ts`
- [ ] `apps/frontend/src/lib/api/adapters/supabase/utils/localizeRangeLabels.test.ts`
- [ ] the offered-elections helper's test (beside `selectionOrder.test.ts`)

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | — |
| V3 Session Management | no | — |
| V4 Access Control | yes | the counts read relies on `anon_select_nominations` RLS (published project, confirmed nomination and entities) plus an explicit `confirmed` filter so signed-in admins see the same counts; `scopedFrom` project scoping |
| V5 Input Validation | yes | zod strict stored schema with `.catch(undefined)`; tolerant `rangeLabels` parse; labels rendered as text, never `{@html}` |
| V6 Cryptography | no | — |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Bad stored setting resets unrelated settings | Tampering/DoS | `.optional().catch(undefined)` per structured member; rejection tests |
| Unpublished candidacies leaked via counts | Information disclosure | RLS + `confirmed` filter; counts carry no identities |
| Script injection via customData labels | Tampering | text interpolation only |
| Test pollution of the shared settings row | Tampering (test) | restore in `finally`, `workers: 1` on the widened project |

## Sources

### Primary (HIGH confidence, read in the tree)
- `apps/frontend/src/lib/contexts/voter/voterContext.svelte.ts` (:76-81, :122-130, :175-212, :285-336), `matchState.svelte.ts`, `nominationAndQuestionState.svelte.ts`
- `packages/matching/src/distance/metric.ts`, `algorithms/matchingAlgorithm.ts`; scores measured with the built package
- `packages/app-shared/src/settings/dynamicSettings(.type).ts`, `data/schemas/storedSettings.schema(.test).ts`, `utils/mergeSettings.ts`, `data/customData.type.ts`
- `apps/frontend/src/routes/+layout.ts`, `(voters)/elections/*`, `(voters)/constituencies/*`, `(voters)/(located)/+layout.ts|svelte`, results layouts/pages
- `apps/frontend/src/lib/routes/selectionOrder.ts`, `impliedParams.ts`
- `apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts`, `utils/localizeCustomDataLists.ts`, `supabaseAdapter.type.ts`
- `apps/supabase/supabase/schema/302-rls.sql:1087-1099`, `503-entity-rpcs.sql:27-112`
- Components: `ElectionSelector`, `ConstituencySelector`, `Select`, `Warning`, `QuestionBasicInfo`, `QuestionArguments`, `QuestionHeading`, ranking/*, `OpinionQuestionInput`, `InfoAnswer`, `app.css:383`
- Dev-seed: `templates/e2e/perm/*.ts`, `_helpers/buildMinimal.ts:96,344`, `defaults/questions-override.ts`, `locales.ts:53-63`
- `tests/playwright.config.ts` (PERM_CHAIN order, `dataTriad`), `tests/tests/specs/perm/perm-missing-nominations.spec.ts`, `tests/scripts/e2e-run.sh`
- DUF/Luxembourg originals: `git show` of 33c46ee90, cfe6447c0, 3bb53a21b, dfb36f8e0 (D9/D10), 859f7517c (D11), 150545417 (F4)

### Secondary / Tertiary
- none (no web sources needed)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH, nothing new.
- Architecture: HIGH for PORT-01/04/05/06; MEDIUM-HIGH for PORT-02/03, where the counts read is a new seam and A2/A3 need confirmation.
- Pitfalls: HIGH, each traced to a line.

**Research date:** 2026-12-21
**Valid until:** 2027-01-20 (or until `voterContext`, the selection loads or `storedSettings.schema.ts` change)
