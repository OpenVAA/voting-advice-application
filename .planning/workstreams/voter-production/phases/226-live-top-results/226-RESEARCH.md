# Phase 226: Live Top Results - Research

**Researched:** 2026-12-20
**Domain:** voter context matching state (Svelte 5 runes), `@openvaa/app-shared` settings, the question flow layout, the voter app's `DrawerHost`, View Transitions, Paraglide catalogues
**Confidence:** HIGH (every claim about the tree was read at 1014d76a3; the cost numbers and the Svelte tracking rule were measured in this session)

## Summary

The roadmap's research flag is answered with numbers (§ 1). On the largest E2E dataset (`e2e/base`), today's whole-tree recompute costs about **5 ms** per answer change and a single candidate cell costs **0.7 ms** (global score only) or **1.7 ms** (with category submatches). On the contestant-production scale target (`load`: 5000 candidates, 20 questions) the whole tree costs **95–123 ms** and one candidate cell **44–55 ms** (desktop-class core, Node 24). Organization imputation is about half of the whole-tree cost at every scale, and it **does not depend on the voter's answers**, so it can be cached apart from the answers. Once cached, an organization cell costs **under 0.1 ms**. The question flow moves on `DELAY.md` = 350 ms after a confirm, and the recompute runs in the effect flush right after the answer is saved, before that timer fires. So on the E2E data LIVE-02 holds with a wide margin, and no read deferral is needed.

Two findings change the design. First, CONTEXT and Pitfall 7 assume nothing on the question pages reads `matches` today. **That is false whenever exactly one election is selected.** The filter context's constructor `$effect` (created by `initVoterContext`, alive app-wide) reads `#filterGroup` → `currentEntityType()` → `voterCtx.#currentResultsEntityType`, which reads `this.#matches.value[electionId]` to list its keys. A derived chain recomputes its expensive source even when the middle value comes out equal, which I measured with the installed Svelte 5.57.1 (§ 2). So today every answer on a single-election deployment recomputes the whole tree on the question page, though only its keys are used. The split must give `currentResultsEntityType` a keys-only source. Second, **a `$derived` created lazily inside the reaction that first reads it is not tracked by that reaction** (Svelte's `current_sources` rule, non-async mode, verified in this session). So the cells cannot be created on first read in a plain `Map`. They must be built inside a `$derived` keyed on the nomination/question tree (§ 2, verified pattern).

The rest is assembly. Add a setting (`questions.resultsPreview`) following the 225 precedent: full defaults, a strict stored schema with `.optional().catch(undefined)`, and a resolver in app-shared. Add a `ResultsPreview` dynamic component that reads `voterCtx.getMatches(electionId, entityType)` and reuses `Avatar` and `MatchScore`. It also needs an `Expander`-style disclosure, a keyed `{#each}` with `animate:flip` and a sessionStorage choice. `openEntityDrawer` needs an optional options argument (`testId`, `excludeTabs`), and the strip goes in the `note` snippet of `MainContent` in `questions/+layout.svelte`. Nothing touches the `(located)` load or the URL.

**Primary recommendation:** Split `matchState` into cells built in a tree-keyed `$derived`, with answer-independent imputation cells. Add `getMatches()` and a keys-only `entityTypes()` to the voter context and point `currentResultsEntityType` at the keys-only source. The preview then reads one cell through the context, sorted with the results' tie-break, and only while the disclosure is open.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### D-01 Split `matchState` lazily (LIVE-02) — Kalle chose this over a separate lean cell
`matchState` is restructured into lazy per-election, per-entity-type cells, which both the results page and the preview read, so the preview pays only for the cell it reads (one election, one entity type). Whatever `voterCtx.matches` returns today must stay the same: same values, same ranking, same submatches and parent imputation for the results page. Unit tests pin equality with the current whole-tree output. The recompute must not delay the move to the next question. Research measures the current cost, and the cost after the split, on the largest E2E dataset before the design is fixed (roadmap research flag). Deferring the preview's read until after navigation settles is allowed on top of the split if the measurement calls for it.

#### D-02 Setting shape: generic chip contents and own threshold — Kalle: "C, but make it generic in form; score is the only prop now (it could list name etc. in the future)"
`questions.resultsPreview?: { enabled: boolean; entityType: 'candidate' | 'organization'; numResults: number; minAnswers?: number; contents: Array<'score'>; initiallyOpen: boolean }` (names are the planner's to settle). The defaults are `enabled: false` and `contents: ['score']`.
- `contents` is a list of optional chip parts, like `results.cardContents`. Today the only member is `'score'`. An empty list shows rank, avatar and name only, with no percentages (the operator's anti-anchoring option). New parts (for example a party tag) can be added later without a schema break.
- `minAnswers` is the preview's own threshold and defaults to `matching.minimumAnswers`. The effective threshold is `max(minAnswers, matching.minimumAnswers)`, because there are no matches before results are available.
- The strict `StoredSettingsSchema` gets an entry plus rejection tests. A bad stored value parses as absent, which turns the preview off (225 A1 precedent).
- Publishers' docs state the neutrality trade-off (anchoring, steering) next to the setting.

#### D-03 Chip opens an unrouted drawer (LIVE-03)
A chip opens the entity in the voter app's `DrawerHost` through `openEntityDrawer` with local state on the questions layout. The URL does not change, the `(located)` load is not touched, and the open drawer is a modal, so the name-strip class already covers any view transition. The drawer closes with Escape, the close button or the backdrop, not with browser Back. It closes before a question-to-question navigation.

#### D-04 Placement, disclosure and open-state setting — Kalle: "A + C, but make closed/open by default a setting, interacting with min answers"
The preview sits in `questions/+layout.svelte` above the question hero, as a disclosure (a button with `aria-expanded` and a labelled region, "Your top matches so far"). It is not an `aria-live` region, so re-ranking is never announced. Each chip's accessible name gives its rank and name, and the score when `contents` shows it. The strip has its own `view-transition-name` (one name for the strip, none per chip). The chips use a keyed `{#each}` with `animate:flip`, whose duration is 0 under `prefers-reduced-motion`. `initiallyOpen` decides the behaviour:
- **`initiallyOpen: true`**: the disclosure starts collapsed and opens by itself once the threshold is reached.
- **`initiallyOpen: false`**: it starts collapsed and never opens by itself.
- In both modes, a voter who opens it before the threshold sees "Answer {n} more questions to preview your results" (plural forms, every catalogue) in place of the chips.

#### Testing
Standing rule 2026-12-18: no full suite until Phase 229. New feature tests are throwaway E2E tests run through an uncommitted config widening, then parked under `phases/226-live-top-results/throwaway/`. The phase closes on targeted existing projects, which must include the invariant guards (`voter-results-redraw`, `cold-entry-dataroot`) and `a11y-smoke`. Unit tests as usual, including the `matchState` equality test and the setting's rejection tests. The LIVE-02 measurement is recorded in the phase's verification.

### Claude's Discretion
Component and file names (`ResultsPreview` under `lib/dynamic-components/`), the chip component and whether it reuses `Avatar`/`MatchScore`, setting member names, translation keys, the seeded fixture for the throwaway tests, and the large dataset used for the measurement (if no E2E template is large enough, a seeded scale template from dev-seed).

### Assumptions (accepted by Kalle 2026-12-20, "Yes")
- **A1** `initiallyOpen` defaults to `true` (auto-open at the threshold), the first behaviour Kalle listed.
- **A2** The voter's own open or closed choice is remembered for the session (sessionStorage). Once a voter has collapsed an auto-opened strip, it does not open by itself again.
- **A3** Election: `voterCtx.currentResultsElection`, else the first selected election. With several elections, only that one is shown. There is no election switcher in the strip.
- **A4** `numResults` defaults to 3 and is capped at 10, and `entityType` defaults to `'candidate'`.
- **A5** The preview reads matches through the context only. It never destructures `matches`/`selectedElections` and never aliases `dataRoot` (CLAUDE.md § Context Destructuring Rule).

### Deferred Ideas (OUT OF SCOPE)
(From § Phase Boundary.) Analytics events for the preview (Phase 228 decides under its privacy review; this phase sends none), A/B test conditions (Phase 228), an Admin App control for the setting (v2.21 owns the settings editor), and any change to what the results page shows.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| LIVE-01 | With the setting on (off by default) the question flow shows the top N with ranks and percentages once the minimum is met | § 3 settings, § 5 component, § 6 placement |
| LIVE-02 | Live results reflect each answer and weight change without delaying the move to the next question; a measurement on the largest E2E dataset shows it | § 1 measurement, § 2 split, Pitfalls 1–3 |
| LIVE-03 | Each chip has an accessible name and opens the entity drawer; re-ranking not announced, not animated under reduced motion | § 4 drawer, § 5 component |
| LIVE-04 | Using it neither reruns the `(located)` load nor runs a named view transition with a modal open | § 4, § 6, § 8 testing |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- Context Destructuring Rule: never destructure a reactive accessor (`matches`, `selectedElections`, `currentResultsElection`, `appSettings`, …). Never alias `dataRoot` through a `$derived`. A new method `getMatches` declared as a stable arrow field may be destructured, as `getRoute` is.
- Results Navigation Invariants: no named document VT while a modal is open (the strip's name is stripped by `html.vt-no-names *`), and no tracked URL read in the `(located)` load. This phase must not edit `(located)/+layout.ts`; `layout.tracking.test.ts` guards it.
- Comment hygiene: no historical narrative, no `.planning` refs, at most `see phase 226`. The `hygiene-grep-report.sh --assert-clean` gate applies.
- Svelte warning format `// svelte-warning: accepted — …` if any warning is accepted.
- WCAG 2.1 AA; the axe mount gate (`expectNoAxeViolations`) for new components.
- Every user-facing string in all 7 catalogues (`en fi sv da et fr lb`). Plurals use the `declarations/selectors/match` form with `=1` and a trailing `*` (messages/README rule 6). Run `paraglide:compile` and `generate:translation-key-type` after editing catalogues (225 Pitfall 7).
- TS strict, no `any`. `MISSING_VALUE` is not involved here.
- E2E hard rule: no red, flaky or did-not-run test, and void runs are re-run. Targeted runs within the phase and no full suite until Phase 229 (standing rule).
- `.agents/code-review-checklist.md` applies to every plan.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Setting vocabulary, defaults, stored validation, resolver (`resolveResultsPreview`) | `@openvaa/app-shared` | — | Same home as `questionWeights`/`resolveAutoAdvance`. The settings JSONB needs no DB change (225 A10) |
| Lazy per-cell matching, imputation cache, keys-only entity types | Browser: voter context (`contexts/voter/matchState.svelte.ts`, `voterContext.svelte.ts`) | — | Matching runs client-side today. The cells are the shared source for results and preview |
| Top-N selection, tie-break sort, threshold count | Browser: `ResultsPreview` dynamic component | voter context | Reads the context only (A5) |
| Disclosure state (session choice) | Browser: component, `sessionStorageState` | — | A2 |
| Entity drawer (unrouted) | Browser: `openEntityDrawer` + `DrawerHost` in `(voters)/+layout.svelte` | — | D-03. No URL change, so the frontend server and the `(located)` load are not involved |
| Placement, closing the drawer on question change | Route layout `(voters)/(located)/questions/+layout.svelte` | — | The persistent layout across Q→Q |
| Copy | `apps/frontend/messages/*/questions.json` | — | All catalogues |
| Docs | `apps/docs` publishers'/developers' settings pages, generated component page | — | D-02 neutrality note |

## Findings

### 1. LIVE-02 measurement (roadmap research flag)

**Datasets** (counted from `BUILT_IN_TEMPLATES` with tsx) [VERIFIED: packages/dev-seed/src/templates]:

| Template | Elections | Candidates | Orgs | Alliances | Questions | Nominations |
|---|---|---|---|---|---|---|
| `e2e/base` (largest E2E) | 2 | 49 | 10 | 2 | 28 (all types) | 75 |
| largest `perm-*` | ≤3 | ≤14 | ≤5 | ≤2 | ≤8 | ≤28 |
| `default` (demo) | 1 | 327 | 8 | 0 | 29 | 327 |
| `load` (contestant-production scale target, Phase 207) | 1 | 5000 | 8 | 0 | 22 (20 Likert opinion) | 5000 |

**Method:** a throwaway script, `/tmp/claude-0/s/440556014373/scratchpad/bench.mts`, not committed. It runs a real `DataRoot` (`provideFullData`), the same nominations and question tree `nominationAndQuestionState` builds, and the body of `matchState.svelte.ts` reproduced line for line. The real `imputeParentAnswers`/`unwrapProxiedMatch` are imported from the frontend source, with `MatchingAlgorithm` (Manhattan, RelativeMaximum) from the freshly built `@openvaa/matching` (with the 225 weighted submatches). Each run changes one voter answer. The answers are random Likert with 5% missing for entities and every question answered by the voter, which is the worst case. Each cell is timed for 15–40 runs after 3 warm-ups. Host: Node 24.21, 4-CPU cloud VM. Times are medians, with p90 in brackets.

| Scenario | Whole tree today (cand submatches + org impute) | Whole tree, no submatches | Cell: candidate, global only | Cell: candidate + submatches | Org imputation alone (answer-independent) | Cell: org on cached proxies |
|---|---|---|---|---|---|---|
| e2e/base-like, upper bound (49 cand in each of 2 elections, 10 org, 2 alliances, 24 opinion q, 4 cats) | **5.0** (6.4) | 3.0 | **0.66** (0.77) | **1.70** (2.3) | 0.42 | 0.12 |
| default (327 cand, 8 org, 24 q, 4 cats) | 8.9 (9.7) | 6.5 | 3.3 | 6.5 | 2.6 | 0.05 |
| scale (2000 cand, 30 q, 5 cats, 8 org) | **78.8** (92) | 48.8 | **25.9** (28) | **47.3** (51) | 22.9 | 0.06 |
| `load` (5000 cand, 20 q, 1 cat) | 95.3 (111) | 78.8 | 44.4 | 55.1 | 39.8 | 0.04 |
| `load` with 5 cats | 123.4 (146) | 94.4 | 46.7 | 85.5 | 46.4 | 0.04 |

Notes: Data-model getters cost little (plain-object targets: 19.4 ms against 21.9 ms for nominations at 2000). The cost is the algorithm itself, so no cheap win exists inside a cell short of changing `@openvaa/matching` (out of scope). `slice(0, 3)` after `match` is free. In the real `e2e/base`, a located voter sees fewer candidates per election than the upper bound above (49 are spread over 2 elections and 6 constituencies), so the real cost is lower still.

**Budget implications:**
- The order of events after a confirm (`questions/+layout.svelte` `handleConfirm`): `answers.setAnswer` → the effect flush recomputes whatever reads `matches` → paint → `setTimeout(handleJump, DELAY.md = 350)` → `goto` → `onNavigate` → document VT. The recompute runs **before** the navigation timer and never inside the VT, because nothing the cells read changes on a Q→Q navigation (`selectedElections`/`Constituencies` keep their identity through `sameRefs`). It delays the move to the next question only if it exceeds about 350 ms.
- What it does delay is the paint of the selected answer, which shows up in INP. One frame is 16.7 ms. On `e2e/base` a candidate cell (0.7–1.7 ms) fits well inside one frame, so **LIVE-02 holds on the largest E2E dataset with no deferral.**
- At 2000 candidates one candidate cell with submatches costs about 47 ms on desktop, and an estimated 150–250 ms on a low-end phone, assuming a phone is 3–5× slower than this VM [ASSUMED]. That is the INP "needs improvement" band. The whole tree today costs about 79 ms on desktop, and **it already runs on every answer on single-election deployments** (§ 2). So the split plus the imputation cache is a net speed-up for the question flow even with the preview on.
- Recommendation: no read deferral in this phase. Record the table above, and the after-split numbers measured the same way through the new API, in 226-VERIFICATION. Name the deferral (`requestAnimationFrame` then `setTimeout(0)` before reading the cell) as the documented follow-up for deployments above about 1000 candidates. D-01 allows it "if the measurement calls for it", and on the E2E data it does not.

### 2. `matchState` today and the split (D-01)

**Consumers of `voterCtx.matches`** [VERIFIED: grep apps/frontend/src]:

| Reader | What it reads | Where it runs |
|---|---|---|
| `voterContext.#currentResultsEntityType` | `Object.keys(this.#matches.value[electionId])` (keys only) | **Everywhere.** Reached through `filterContext`'s constructor `$effect` (→ `#filterGroup` → `currentEntityType()`), alive for the whole voter app, including the question pages when `currentResultsElection` is defined (one selected election, or an `electionTab`) |
| `results/[[electionTab]]/[[entityTab=etPl]]/+layout.svelte:60-61` | keys of `matches[activeElectionId]` | results |
| `results/.../[[id]]/+page.svelte:87` | `matches[e][t].toSorted(compareMaybeWrappedEntities(locale))` | results list |
| `results/.../[[id]]/+page.svelte:105` | whole tree into `getDrawerEntity` | results drawer |
| `EntityCard.svelte:149,163` | whole tree into `findCandidateNominations`/`findOrganizationNominations` (org/alliance list cards with `children`) | results list |
| `EntityDetails.svelte:100,102` | the same, for the `children` tab | any drawer |

**The hidden cost, measured** [VERIFIED: Svelte 5.57.1 runtime, scratch harness `/tmp/claude-0/s/440556014373/scratchpad/sv/`]. The harness has an effect reading derived C, C reading derived B (keys of A), and B reading an expensive derived A over `answers`. Three answer changes gave A 4 computations and the effect 1 run. Svelte recomputes the dirty chain to decide whether the effect must rerun, even though the middle value comes out equal. So in production, on a question page with one selected election, every answer recomputes the whole tree (5 ms on e2e/base, about 79 ms at 2000 candidates) for nothing. This contradicts the "nothing on the question pages reads it" premise in Pitfall 7 and ARCHITECTURE § 5.

**Lazily created deriveds, measured** [VERIFIED: `node_modules/svelte/src/internal/client/runtime.js` `push_reaction_value`/`current_sources`, plus the harness]:
- A cell class with `#value = $derived.by(...)` created **on first read inside an effect** (`map.get(k) ?? map.set(k, new Cell())`) was **not tracked**: the effect saw `1` and never `2,3,4`. With `async_mode_flag` off (it is off: `kit.config.js` sets only `runes: true`), a signal created while a reaction is updating goes into `current_sources` and is skipped by `get()`. The same cell created beforehand was tracked (`1,2,3,4`).
- Cells built **inside a `$derived` keyed on the tree shape** (`#cells = $derived.by(() => new Map(keys.map(k => [k, new Cell(...)])))`), then read by an effect through `this.#cells.get(k).value`, were tracked (`1,2,3,4`). An unread cell never computed. A cell read outside any reaction computes on demand. Svelte 5.57 deriveds own no child deriveds (`derived()` stores only `parent: active_effect`), so a cell that loses its readers is disconnected and not leaked. Discarded cells go when the tree changes.

**Recommended shape** (names are the planner's):

```ts
// matchState.svelte.ts: sketch, not final code
class MatchCell {            // one per (electionId, entityType)
  #value = $derived.by(() => /* the existing per-type body: count gate, 'none' gate, empty gate,
                                questionGroups, proxies from the imputation cell, algorithm.match, unwrap */);
  get value(): Array<MaybeWrappedEntityVariant> { return this.#value; }
}
class ImputationCell {       // one per (electionId, 'organization' | 'faction' | 'alliance') under 'impute'
  #proxies = $derived.by(() => imputeParentAnswers({ nominations, questions, childProxies? }));  // reads NO answers
}
class MatchStateImpl {
  // Answer-independent: rebuilt only when the nomination/question tree or the method changes.
  #cells = $derived.by(() => buildCells(this.#deps.nominationsAndQuestions(), this.#deps.organizationMatchingMethod()));
  #value = $derived.by(() => /* assemble MatchTree from every cell, same key order as nq */);
  get value(): MatchTree { return this.#value; }                       // unchanged contract
  get(electionId: Id, entityType: EntityType) { return this.#cells.get(key(electionId, entityType))?.value; }
  entityTypes(electionId: Id): Array<EntityType> { /* Object.keys(nq[electionId] ?? {}) — no matching */ }
}
```

- **Voter context:** add `getMatches = (electionId, entityType) => this.#matches.get(electionId, entityType)` as an arrow field. It is a stable reference that reads reactively when called, so A5 holds. Document it in `voterContext.type.ts`. Change `#currentResultsEntityType` to read `this.#matches.entityTypes(id)`. Today's value is `Object.keys(electionMatches)`, which lists every type in `nq[electionId]` in the same order (a type below the threshold still gets its plain nominations), so the result is identical.
- **Equality with today (the D-01 test).** Keep today's body as a reference function inside the test file. Compare `state.value` with it by value (`toEqual` on scores, distances, `subMatches` and order) over this matrix: `organizationMatching` (`impute`, `answersOnly`, `none`) × `calcSubmatches` (`[]`, `['candidate']`, `['candidate','organization']`) × answer count below and at or above `minAnswers` × weights `{}` and `{q: 2}` × section order `[candidate, organization, alliance]` and `[alliance, organization]`.
- **Org-first behaviour to preserve exactly.** Today the alliance pass reads `orgProxiesById` only if the organization pass ran `impute` earlier in the same election, that is `organization` precedes `alliance` in `nq` key order, has nominations and has `countAnswers >= minAns`. Otherwise the alliance imputation sees an empty map. The alliance cell must apply the same condition before reading the organization imputation cell. Otherwise the equality test fails in the reversed-order and below-threshold cases (a behaviour change, even if a better one).
- **Spy tests** (red first): (a) with only `getMatches('e1','candidate')` read inside an `$effect.root`, an answer change calls `algorithm.match` once; (b) reading `entityTypes`/`currentResultsEntityType` calls `algorithm.match` zero times; (c) imputation runs once across several answer changes (`imputeParentAnswers` spied, or counted through a fake nomination's `getAnswer` calls).
- **Weights** (225): every cell reads `questionWeights()` exactly as the whole body does today (`Object.keys(weights).length ? { ...weights } : undefined`, so a weights-off call stays identical). Weight changes then recompute only the cells being read.
- **`resultsAvailable`** stays as it is (every selected election ≥ `matching.minimumAnswers` over its applicable questions). The preview computes its own threshold over the questions of **its cell** (`nq[e][t].opinionQuestions`, the same set the cell's count gate uses). The two can differ (a two-election voter can meet one and not the other), and that is intended.

### 3. Setting (D-02)

Files [VERIFIED: tree]:
- `packages/app-shared/src/settings/dynamicSettings.type.ts`: `questions: { … autoAdvance?: boolean }`. Add `resultsPreview: ResultsPreviewSettings`, required in the app-side type because the defaults ship it whole, or optional with a resolver default. Required is recommended: the frontend merges `staticSettings ∪ dynamicSettings ∪ stored` member by member (`mergeAppSettings`, `apps/frontend/src/lib/utils/settings.ts`), so a stored partial such as `{ enabled: true }` inherits the shipped `entityType`, `numResults`, `contents` and `initiallyOpen`.
- `packages/app-shared/src/settings/dynamicSettings.ts` `questions`: ship `resultsPreview: { enabled: false, entityType: 'candidate', numResults: 3, contents: ['score'], initiallyOpen: true }`, with `minAnswers` left out (absent means `matching.minimumAnswers`).
- `packages/app-shared/src/data/schemas/storedSettings.schema.ts` `questions` strictObject: add `resultsPreview: z.strictObject({ enabled: z.boolean().optional(), entityType: z.enum(['candidate','organization']).optional(), numResults: z.number().int().min(1).optional(), minAnswers: z.number().int().min(0).optional(), contents: z.array(z.string()).optional(), initiallyOpen: z.boolean().optional() }).optional().catch(undefined)`. The `.catch(undefined)` is the 225 A1 precedent (`matching.questionWeights`, `contestantApp.questions`): a bad value parses as absent, the shipped `enabled: false` applies, and the `questions` siblings (`questionsIntro`, `autoAdvance`, …) survive `parseWithPartialPreserve`. `contents` as open strings follows the schema's own documented rule for `cardContents` (lines 32ff): an older reader must not reject a newer part. The resolver drops unknown parts.
- Put a new `packages/app-shared/src/settings/resultsPreview.ts` next to `questionWeights.ts`. It holds `RESULTS_PREVIEW_CONTENTS = ['score'] as const`, `RESULTS_PREVIEW_MAX = 10`, the type, and `resolveResultsPreview({ resultsPreview, minimumAnswers })`. The resolver returns `undefined` when disabled; otherwise `numResults` clamped to 1…10, `minAnswers = max(resultsPreview.minAnswers ?? minimumAnswers, minimumAnswers)`, `contents` filtered to the known parts, `entityType` and `initiallyOpen`. Optionally add a `MutuallyAssignable` parity check like `QuestionWeightsSettingSchemaParity`. Export it from the app-shared barrel.
- Tests in `storedSettings.schema.test.ts`: a new `describe('… questions.resultsPreview')` covering acceptance of a full value; an unknown member, `entityType: 'party'`, `numResults: 0` and `numResults: 2.5` each parsing as absent while `questions.autoAdvance` beside it survives; and the shipped default being `enabled: false`. Update the file's header enumeration, which lists covered members. Resolver tests: clamp at 10, `minAnswers` below `minimumAnswers` lifted, an unknown content part dropped, `contents: []` kept empty.
- Docs (hand-written, no generator for settings): `apps/docs/src/routes/(content)/publishers-guide/app-settings/+page.md` § `questions` with the neutrality trade-off (anchoring after few answers, steering answers toward a favourite; off by default; `contents: []` hides percentages; a higher `minAnswers` reduces early noise). Also the developers' table in `developers-guide/configuration/app-settings/+page.md` (rows like 225's) and a sentence in `publishers-guide/preparing/the-voter-see-when-using/+page.md`. The component page comes from `yarn workspace @openvaa/docs generate:component-docs` (225-09 precedent).

### 4. Drawer (D-03)

- `openEntityDrawer(getEntity, onClose)` (`lib/dynamic-components/entityDetails/openEntityDrawer.svelte.ts`) is a hook called once at component init with a getter. That fits local state: `let previewEntity = $state.raw<MaybeWrappedEntityVariant>()`, then `openEntityDrawer(() => previewEntity, () => (previewEntity = undefined))` [VERIFIED: tree]. It latches the last defined entity, so closing renders safely through the out-animation (spike 034).
- It hard-codes `testId: 'voter-results-drawer'` and takes no `EntityDetails` props beyond `entity`. Add an optional third argument `options?: { testId?: string; excludeTabs?: EntityDetailsProps['excludeTabs'] }`, backward compatible and covered by its existing test file. For the preview, pass `excludeTabs: ['children']`. That avoids (a) `EntityDetails` reading the whole `voterCtx.matches` tree for an organization's children (`findCandidateNominations`), which would compute every cell, and (b) the child cards' default action, a link to the routed `ResultEntity` drawer, which would take the voter out of the question flow (`EntityCard.svelte` `effectiveAction`).
- Closing on question change: follow `QuestionExtendedInfoButton`, an effect that reads `question?.id` and clears the state in its teardown. Better still, clear `previewEntity` in `beforeNavigate` in the layout or component, so the drawer is gone before `onNavigate` starts the VT. Browser Back while the drawer is open is a navigation, so `beforeNavigate` covers it too. The modal makes the question actions inert, so the normal Next and Skip cannot fire while it is open.
- VT interaction: opening and closing from a chip is not a navigation, so no document VT starts (`onNavigate` never fires). The drawer's own `Tabs` start a local VT under the open `<dialog>`, which `startViewTransition` already strips of names (`dialog[open]` check plus `html.vt-no-names *`) [VERIFIED: `lib/utils/viewTransition.ts`, root `+layout.svelte:298-301`]. `isOverlayNavigation` needs no change, because no routed overlay is added.
- `EntityDetails` sends the existing `entityDetails_changeTab` event on a tab switch. That is not a preview event, but Phase 228 should know a drawer opened from the preview can send it (note for 228).

### 5. The `ResultsPreview` component (D-02, D-04, A2–A5)

Place it at `apps/frontend/src/lib/dynamic-components/resultsPreview/` (`ResultsPreview.svelte`, `.type.ts`, `index.ts`, mount test), with an `@component` doc listing the settings it reads.
- **Inputs from the context**, read through `voterCtx.X` with no destructuring: `appSettings.questions.resultsPreview` and `appSettings.matching.minimumAnswers` through `resolveResultsPreview`; `currentResultsElection ?? selectedElections[0]` (A3); `getMatches(e.id, entityType)`; `answers.answers` plus the cell's questions for the count. The cell's question list needs a small context accessor (e.g. `voterCtx.getOpinionQuestions(e, t)` or the preview counting `selectedQuestionBlocks.questions` filtered by `appliesTo({ elections })`). The planner picks one, and the count must use the same question set as the cell's gate.
- **Top N:** `matches.filter(isMatch)` (the `'none'` method and the below-threshold case yield plain nominations, so show the placeholder or nothing). Then take the first N **after the results page's tie-break** (`compareMaybeWrappedEntities(voterCtx.locale)`), or the chips can disagree with `/results` on ties. To avoid sorting 5000 rows, cut at the N-th distance plus everything tied with it, then `toSorted` that small slice.
- **Disclosure:** `Expander` (`lib/components/expander`) is the disclosure pattern already in use (native button, `aria-expanded`, `aria-controls` while open, content not rendered while closed). Its state is uncontrolled (`defaultExpanded` seeds `$state`), so either add an optional `expanded = $bindable()` (backward compatible) or write the disclosure in the component with the same ARIA. Content that is not rendered while closed means **a closed strip costs nothing**: the cell is not read.
- **Open state without effects:** `choice = sessionStorageState<boolean | null>('VoterContext-resultsPreviewOpen', null)` (`contexts/utils/persistedState.svelte.ts`). Then `open = $derived(choice.current ?? (settings.initiallyOpen && reached))`, and the toggle sets `choice.set(!open)`. This gives A1, A2 and both D-04 modes, and an early open shows the placeholder.
- **Region:** `<section aria-labelledby>` with the heading "Your top matches so far", an `<ol>` of chips, never `aria-live`. Each chip is a `<button>` (it opens the drawer) whose text holds the rank (sr-only "1." or a visible numeral), the name and, if `contents` includes `'score'`, `MatchScore` with `showLabel={false}` or the formatted score. `MatchScore` carries `data-testid="match-score"`, which `performance-budget.spec.ts` counts on `/results` only, so it does no harm on the question route. Use `Avatar` with `size="sm"` (or similar) for each entity.
- **Motion:** a keyed `{#each top as m (unwrapEntity(m).nomination?.id ?? unwrapEntity(m).entity.id)}` on the element that carries `animate:flip={{ duration: prefersReducedMotion() ? 0 : DELAY.sm }}` (`lib/utils/motion.ts`; the `AccordionSelect` precedent). `animate:` must sit on the direct child of the keyed each.
- **Placeholder:** `t('questions.resultsPreview.answerMore', { numQuestions })` as a plural message:
  `[{ "declarations": ["input numQuestions"], "selectors": ["numQuestions"], "match": { "numQuestions=1": "Answer 1 more question to preview your results", "numQuestions=*": "Answer {numQuestions} more questions to preview your results" } }]` in all 7 catalogues, with `*` last. Other keys: the title, and possibly an sr-only rank pattern. The project pattern is exact `=1` plus `*` with no CLDR categories (README rule 6, `questions.json` `numQuestions`).
- **Mount tests:** hidden when disabled; the placeholder before the threshold with the right `n`; N chips in tie-break order after it; no `%` when `contents: []`; `aria-expanded` toggling; no `aria-live` anywhere in the subtree; auto-open on `initiallyOpen: true` only; a stored `false` choice wins; a chip click calls the drawer opener; axe clean in both states. Mock the voter context as other dynamic-component tests do (`vi.mock('#lib/contexts/voter/index.ts')`).

### 6. Placement and view transitions (D-04, LIVE-04)

- `questions/+layout.svelte` renders `<MainContent title={text}>` with `hero`, `heading` and `primaryActions` snippets. The `hero` snippet is **not rendered while the question has a video** (`MainContent.svelte`: `{#if !video.hasContent}{#if hero}`), so placing the strip inside `hero` would hide it on video questions. Use MainContent's **`note` snippet**, which renders first in the content and always. Pass `noteRole="none"` (or extend the prop) so the region is not wrapped in `role="note"`, and override `noteClass` (default `text-secondary text-center max-w-xl`).
- Give the strip a single `style="view-transition-name: results-preview"` on its wrapper. Nested names inside `main-content` are fine. Duplicate names abort a VT, so put no names on chips. The `!important` strip rule covers inline styles.
- Nothing is added to `(located)/+layout.ts`, `+layout.ts` or any URL read. The preview reads `page` from `$app/state` only through `currentResultsElection` (`page.params.electionTab`), which is component state and not a load dependency, so the load does not rerun.
- **Layout shift at auto-open:** with `initiallyOpen: true` the strip opens in the same tick as the answer that reaches the threshold. That pushes the question and the answer buttons down during the 350 ms before auto-advance, or under the pointer when auto-advance is off (weights on). Recommendation: latch `reached` at question change (compute the auto-open condition from the answers as they stood when the current question mounted, re-evaluated on `question.id` change). The strip then opens as the next question appears, inside its VT, and the answer buttons never move under the voter's pointer. A manual open is immediate.

### 7. i18n

Catalogues live at `apps/frontend/messages/<locale>/questions.json` (7 locales, same keys). `src/lib/i18n/tests/translations.test.ts` checks key parity and has allowlists. Regenerate `src/lib/types/generated/translationKey.ts` (225-06 touched both). `fr`/`lb`/`et`/`da` copy needs real translations; flag them for native review the way 225 did.

### 8. Testing under the standing rule

- **Unit/mount (committed):** app-shared schema and resolver; `matchState` equality, spy and laziness tests; voter-context `currentResultsEntityType` unchanged and keys-only; `openEntityDrawer` options; `ResultsPreview` mount and axe; a questions-layout test if one exists for the note slot or drawer close (none exists today for the layout; a mount of the component plus the throwaway covers it).
- **Throwaway E2E** (parked under `phases/226-live-top-results/throwaway/`, run once through an uncommitted `PERM_CHAIN` entry widening, `specMatch` plus `workers: 1`, as 225-10 did). Fixture: **`perm-org-matching`**. It has 4 Likert questions, candidate `ca-1-1a` answering 5,1,5,5 and `ca-2-1a` answering 3,3,3,3, plus `MINIMAL_BASE_APP_SETTINGS` (`minimumAnswers: 1`, intros hidden), so the ranking changes as answers change. With voter q1=5: ca-1-1a 100%, ca-2-1a 50%. After q2=5: both 50% (the tie is broken by the results tie-break). After q3=1: ca-2-1a 50% leads ca-1-1a 33%. These numbers are from the Manhattan arithmetic and must be confirmed in the test before asserting. `perm-branding` (225's fixture) has two candidates with identical answers, so it cannot show re-ranking. Running `--project perm-org-matching` pulls the perm chain up to it (224 closed a run of it at 584/584). Write settings with `SupabaseAdminClient.updateAppSettings` and restore in `finally`.
  - Tests: off by default (no strip); on with `minAnswers: 2`, the placeholder text with `n` after opening early; auto-open at the threshold; the chips' order and percentages; `contents: []` shows no `%`; a chip's accessible name contains rank, name and score; a chip click opens `voter-results-drawer` (or the new test id) with the URL unchanged and **no `/rest/v1/` request** during open and close (the load did not rerun); the `voter-questions-heading` node is identical before and after (the redraw spec's node-identity method); Escape closes it.
  - VT: use `viewTransitionLog` (`tests/tests/fixtures/voter/viewTransitionLog.fixture.ts`) as `voter-results-redraw` does, with a positive control first (a Q→Q navigation records a VT), then drawer open and close record none, and a VT recorded with `dialogOpen` carries no names.
  - Reduced motion: `page.emulateMedia({ reducedMotion: 'reduce' })`, then after an answer the chips' `getAnimations()` are empty or `duration === 0`.
  - LIVE-02 in the browser: log, not assert (timing assertions are flake-prone, and the E2E hard rule forbids flakes), the interval from the choice click to the next question's URL with the strip open against `DELAY.md`, plus Event Timing `PerformanceObserver({ type: 'event' })` durations. Record both in VERIFICATION beside § 1.
- **Targeted runs at close** (baseline counts: `223-full`, as at 225 close; delta 0 for each): `voter-results-redraw`, `cold-entry-dataroot`, `a11y-smoke` (required by CONTEXT), plus `voter-journey-mobile` and `voter-alliance` (they drive the question flow and the results drawer the changed `matchState` and `openEntityDrawer` serve), `performance` (results time to matches; `matchState` changed), and `perm-org-matching` with the throwaway (it pulls `voter-journey`, `contestant-journey` and the perm chain).

## Common Pitfalls

1. **Creating cells lazily on first read.** A `$derived` created inside the reaction that first reads it is not tracked (`current_sources`), so the preview would render once and never update, and only in production code paths that create cells inside templates. Build the cells inside a tree-keyed `$derived`. A unit test must read a cell first inside an `$effect.root` and then change an answer.
2. **Leaving `currentResultsEntityType` on `matches.value`.** The split then saves nothing on the question page, because the filter context's always-on effect still pulls every cell. It must read keys only.
3. **Breaking the org-first and below-threshold alliance behaviour** while caching imputation (§ 2). The equality test with section-order and threshold cases catches it.
4. **Destructuring or aliasing** `voterCtx.matches`, `selectedElections` or `currentResultsElection`, or capturing `getMatches(...)` once outside a tracking scope. Call it inside `$derived.by`.
5. **Sorting order mismatch.** A raw cell order breaks ties by arrival order, so the chips would disagree with `/results`. Apply `compareMaybeWrappedEntities`.
6. **`aria-live` on the strip**, or a chip name only in a tooltip (the Luxembourg defect). Use real text with no live region.
7. **Placing the strip in the `hero` snippet.** It disappears on video questions.
8. **Using the routed drawer path or the `children` tab** in the preview drawer. Child links navigate to `/results/...` and leave the flow, and the tab reads the whole tree.
9. **A VT name per chip**: a duplicate or missing name aborts or flickers the VT. Use one name on the strip.
10. **Auto-open layout shift** under the pointer (§ 6).
11. **`numResults` not an integer**, or above 10, reaching `slice`. Clamp in the resolver.
12. **Forgetting `paraglide:compile` and `generate:translation-key-type`**, and the stored-schema header enumeration.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Session-persisted boolean | custom `sessionStorage` code | `sessionStorageState` (`contexts/utils/persistedState.svelte.ts`) | SSR-safe, versioned, and the context's own key convention |
| Drawer | a new dialog | `openEntityDrawer` + `DrawerHost` | Escape ordering (`openDialogs`), the out-animation latch, focus and VT stripping are already solved |
| Reduced-motion check | `matchMedia` inline | `prefersReducedMotion()` (`lib/utils/motion.ts`) | The same gate as the rest of the app |
| Disclosure ARIA | ad-hoc toggles | `Expander` pattern (native button, `aria-expanded`/`aria-controls`) | Already axe-proven |
| Tie-break order | a new comparator | `compareMaybeWrappedEntities(locale)` | Matches `/results` exactly |
| Settings merge and validation | ad-hoc parsing | `mergeAppSettings` + strict schema `.optional().catch(undefined)` + resolver | The partial-preserve blast radius is handled |
| VT capture in E2E | new instrumentation | `viewTransitionLog` fixture | Already has the non-vacuity pattern |

## Code Examples

Lazy cells that stay tracked (pattern verified in this session with the installed Svelte 5.57.1):

```ts
// Built inside a $derived keyed on the tree shape: tracked by later readers.
#cells = $derived.by(() => {
  const nq = this.#deps.nominationsAndQuestions();
  const cells = new Map<string, MatchCell>();
  for (const [electionId, content] of Object.entries(nq))
    for (const entityType of Object.keys(content) as Array<EntityType>)
      cells.set(`${electionId}:${entityType}`, new MatchCell(this.#deps, electionId, entityType, /* imputation cells */));
  return cells;
});
get(electionId: Id, entityType: EntityType) {
  return this.#cells.get(`${electionId}:${entityType}`)?.value;
}
```

Open state with no effect (A1, A2, D-04):

```ts
const choice = sessionStorageState<boolean | null>('VoterContext-resultsPreviewOpen', null);
const open = $derived(choice.current ?? (!!settings?.initiallyOpen && reachedAtQuestionStart));
function toggle() { choice.set(!open); }
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| One `$derived.by` for the whole tree | Per-(election, type) cells plus answer-independent imputation cells | this phase | The preview pays for one cell, and the question flow stops paying for the whole tree through `currentResultsEntityType` |
| Luxembourg `ResultsPreview` (stores, destructured, crossfade, tooltip names, a per-answer analytics event) | Runes, context reads, disclosure, real-text names, no events | this phase | Pitfall 7 mitigations |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | A low-end phone is 3–5× slower than this VM for the matching loop | § 1 | The scale-case INP estimate shifts. It does not affect LIVE-02 on the E2E data |
| A2 | The perm-org-matching scores (100/50, 50/50, 33/50) follow from the Manhattan arithmetic as computed by hand | § 8 | The throwaway's expected numbers need adjusting. Confirm in the first red run |
| A3 | Latching the auto-open condition at question change is acceptable UX under A1 of CONTEXT ("opens by itself once the threshold is reached") | § 6 | If Kalle wants an immediate open, drop the latch. The cost is a layout shift |

## Open Questions (RESOLVED)

1. **Should starting over (`resetVoterData`) clear the remembered open/closed choice?**
   - What we know: A2 says the choice is remembered for the session, and `resetVoterData` clears answers, weights and `firstQuestionId`.
   - Recommendation: clear it too, since start over means a fresh voter. Low risk.
   - RESOLVED: yes. `resetVoterData` sets the stored choice back to `null` (226-04 Task 1).
2. **Which accessor gives the preview its cell's question list** (§ 5)? The planner's choice. It must equal the cell's gate set.
   - RESOLVED: `matchState.answerCount(electionId, entityType)` over the cell's own `opinionQuestions`, exposed as `voterCtx.getMatchAnswerCount` (226-02 Task 2).
3. **Should `EntityCard` and `EntityDetails` (`children`) and the results drawer move to per-cell reads?** It is not required by any LIVE requirement, and results-page cost after the split equals today's minus the imputation cache. Leave it for later.
   - RESOLVED: no. The results page stays on `voterCtx.matches`, whose output the equality tests pin unchanged (226-02 Task 2).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | build, vitest, bench | ✓ | 24.21.0 (`/opt/node24/bin`) | — |
| Yarn | workspace scripts | ✓ | 4.18.1 | — |
| Docker | E2E stack | ✓ (running at research time) | — | `openvaa-stack-up` starts it |
| Supabase CLI / `openvaa-stack-up` | E2E runs | ✓ | — | — |
| Built `@openvaa/matching`, `data`, `app-shared` | bench, frontend | ✓ (rebuilt this session; the matching dist was stale from 12-15, before 225-01) | — | `yarn build --filter=…` |

No new external packages, so no package legitimacy audit is needed: the phase installs nothing.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest (app-shared: node; frontend: jsdom, `mount`, `expectNoAxeViolations`), Playwright (targeted + throwaway only) |
| Config file | existing workspace `vitest.config.ts` files; `tests/playwright.config.ts` |
| Quick run command | `yarn workspace <ws> vitest run <path>` |
| Full suite command | `yarn test:unit` (E2E full suite deferred to Phase 229) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| LIVE-01 | setting off by default; strict schema, bad value → absent; resolver clamps and lifts the threshold | unit | `yarn workspace @openvaa/app-shared vitest run src/data/schemas/storedSettings.schema.test.ts src/settings/resultsPreview.test.ts` | schema ✅ / resolver ❌ (new) |
| LIVE-01 | strip hidden when off; placeholder with n; N chips with rank and % after the threshold; `contents: []` hides % | mount + axe | `yarn workspace @openvaa/frontend vitest run src/lib/dynamic-components/resultsPreview` | ❌ new |
| LIVE-02 | the split equals the whole tree; a single-cell read calls `match` once; keys-only reads call it zero times; imputation cached | unit | `yarn workspace @openvaa/frontend vitest run src/lib/contexts/voter/matchState.svelte.test.ts src/lib/contexts/voter` | ✅ extend |
| LIVE-02 | measurement | bench (scratch, not committed) + throwaway log | the § 1 method through the new API; results in 226-VERIFICATION | — |
| LIVE-03 | accessible names; no `aria-live`; flip duration 0 under reduced motion; chip opens the drawer; `openEntityDrawer` options | mount + unit + throwaway | `yarn workspace @openvaa/frontend vitest run src/lib/dynamic-components/entityDetails/openEntityDrawer.svelte.test.ts src/lib/dynamic-components/resultsPreview` | ✅ extend / ❌ new |
| LIVE-04 | no load rerun (no fetch, node identity), no named VT with the dialog open, `(located)` load untracked | throwaway E2E + existing guards | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/226-throwaway --no-db-reset --no-watch --project perm-org-matching`; `--project voter-results-redraw`, `cold-entry-dataroot`, `a11y-smoke`; unit `src/routes/(voters)/(located)/layout.tracking.test.ts` | guards ✅ / throwaway ❌ |

### Sampling Rate
- **Per task commit:** the task's vitest files (red first).
- **Per plan:** workspace vitest + `yarn workspace @openvaa/frontend check` for frontend plans; lint and format.
- **Phase gate:** `yarn build`, `lint:check`, `format:check`, `test:unit`, the asserts; throwaway green and parked; targeted runs green at `223-full` counts.

### Wave 0 Gaps
None blocking. Each new test file (`resultsPreview.test.ts` in app-shared, the `ResultsPreview` mount test) is created red-first by its task, and the frameworks exist.

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | — |
| V3 Session Management | no | — |
| V4 Access Control | no | settings are written by project admins through the existing paths only |
| V5 Input Validation | yes | strict zod `StoredSettingsSchema` member + `resolveResultsPreview` clamp; the sessionStorage choice accepts only `true`/`false`/`null` |
| V6 Cryptography | no | — |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Stored setting with a huge `numResults`, a negative threshold or an unknown part | Tampering / DoS | schema `.int().min()`, resolver clamp to 10, unknown parts dropped, `.catch(undefined)` → off |
| Entity names rendered in chips | Tampering (XSS) | Svelte text interpolation, never `{@html}` |
| Inferred political preference on screen or sent off-device | Information disclosure | off by default, no analytics events in this phase (Phase 228 review), only a boolean in sessionStorage, nothing in the URL |
| Steering and anchoring (neutrality) | — (integrity of advice) | off by default, its own threshold ≥ `minimumAnswers`, the `contents: []` option, the publishers' docs trade-off note |

## Recommended Plan / Wave Breakdown

| Wave | Plan | Content | Depends |
|------|------|---------|---------|
| 1 | 226-01 app-shared | `resultsPreview.ts` (vocabulary, type, resolver, parity), `dynamicSettings(.type).ts` defaults, stored schema member + tests, barrel | — |
| 1 | 226-02 matchState split | cells in a tree-keyed `$derived`, imputation cells, `get`/`entityTypes`, reference-equality + spy + laziness tests; voter context `getMatches`, keys-only `currentResultsEntityType`, `voterContext.type.ts` docs | — |
| 1 | 226-03 drawer options | `openEntityDrawer(getEntity, onClose, options?)` with `testId`/`excludeTabs` + tests; optionally `Expander` `bind:expanded` | — |
| 2 | 226-04 messages | the title, the plural placeholder and any sr-only rank pattern in 7 catalogues; `translations.test.ts`; regenerate the key type | — |
| 2 | 226-05 `ResultsPreview` | the component, chips (`Avatar`, `MatchScore`), disclosure, session choice, tie-break top N, keyed flip, mount + axe tests | 01, 02, 03, 04 |
| 3 | 226-06 question layout | the `note` snippet placement, `view-transition-name`, drawer state and close in `beforeNavigate`, the auto-open latch at question change | 05 |
| 3 | 226-07 docs | publishers' (neutrality), developers' table, feature page, regenerated component page | 01, 05 |
| 4 | 226-08 close | gates, hygiene, checklist; after-split bench numbers in VERIFICATION; throwaway on `perm-org-matching` (red first, green, parked); targeted runs `voter-results-redraw`, `cold-entry-dataroot`, `a11y-smoke`, `voter-journey-mobile`, `voter-alliance`, `performance`; LIVE-01..04 marked; push | all |

## Sources

### Primary (HIGH confidence)
- Tree at 1014d76a3: `apps/frontend/src/lib/contexts/voter/{matchState,voterContext,nominationAndQuestionState}.svelte.ts`, `contexts/filter/filterContext.svelte.ts`, `utils/matching/imputeParentAnswers.ts`, `utils/matches.ts`, `utils/viewTransition.ts`, `dynamic-components/entityDetails/{openEntityDrawer.svelte.ts,EntityDetails.svelte,EntityDetails.type.ts}`, `dynamic-components/entityCard/EntityCard.svelte`, `components/modal/drawerHost/*`, `components/questions/QuestionExtendedInfoButton.svelte`, `components/expander/Expander.svelte`, `components/matchScore/MatchScore.svelte`, `layouts/main/MainContent.svelte`, `routes/(voters)/+layout.svelte`, `routes/(voters)/(located)/questions/+layout.svelte`, `routes/+layout.svelte`, `packages/app-shared/src/settings/{dynamicSettings,dynamicSettings.type,questionWeights}.ts`, `data/schemas/storedSettings.schema.ts`, `apps/frontend/messages/README.md`, `tests/playwright.config.ts`, `tests/tests/specs/voter/voter-results-redraw.spec.ts`, `tests/tests/specs/perf/performance-budget.spec.ts`, `packages/dev-seed/src/templates/**`.
- Svelte 5.57.1 runtime source: `node_modules/svelte/src/internal/client/reactivity/deriveds.js` (`derived`), `runtime.js` (`push_reaction_value`, `current_sources`, `get`). Behaviour confirmed by compiled-module experiments in the scratchpad.
- Measurements: `/tmp/claude-0/s/440556014373/scratchpad/bench.mts` (Node 24.21, real `@openvaa/data` + `@openvaa/matching` built at 2026-12-20).

### Secondary (MEDIUM confidence)
- research/ARCHITECTURE.md § 5 and research/PITFALLS.md Pitfall 7 (the milestone research). Corrected here on the question-page read of `matches`.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH (no new dependencies; existing helpers read in the tree)
- Architecture: HIGH (the split pattern and the hidden cost are both verified against the installed runtime)
- Pitfalls: HIGH for 1–5, 7–9 (read or measured); MEDIUM for 10 (a UX judgement)

**Research date:** 2026-12-20
**Valid until:** 2027-01-19 (or until the Svelte version changes: the `current_sources` rule is runtime-internal)
