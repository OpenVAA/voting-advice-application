# Phase 215: Ranking Questions in the Voter App - Context

**Gathered:** 2026-12-10
**Status:** Ready for planning
**Source:** `.planning/workstreams/preference-order/v2.19-214-215-DISCUSSION-POINTS.md` §0, §B and §C. The operator was away and asked for autonomous work; every decision is that document's ★ RECOMMENDED option. Overruling one means editing both files and re-planning.

<domain>
## Phase Boundary

A voter's ranking counts in their results, and a voter reads a candidate's ranking, and how it compares with their own, on the entity's page; the Contestant App's preview, which renders the same `EntityDetails`, shows a candidate's own rankings. Requirements VOTER-01..04. Depends on Phases 211, 212 and 213; belongs to wave C with Phase 214 and, on this host, runs after it (D-15).

**In scope (files this phase owns):** `apps/frontend/src/lib/components/ranking/` — new `RankingDisplay` and `RankingCompare` and the barrel `index.ts`; `apps/frontend/src/lib/components/infoAnswer/**`; `apps/frontend/src/lib/dynamic-components/entityDetails/**` (`EntityOpinions`, `EntityInfo`, `EntityDetails.svelte.test.ts`); tests under `apps/frontend/src/lib/contexts/voter/`; the `components.*` messages in all seven locales; `tests/tests/specs/voter/voter-journey.spec.ts` and the voter walkers.

**Out of scope (owned elsewhere):** `OpinionQuestionInput`, `RankingInput`, `RankNumber`, `QuestionInput`, `Input` (Phase 213, closed); every route and util under `routes/contestant/**` and `lib/contestant/**`, and `contestant-journey` (Phase 214); `packages/dev-seed/src/templates/e2e/base.ts`, distinct-ranking datasets, E2E of info rankings and of the preview, the route-level axe scan of info rankings and the VoiceOver walk (Phase 216). The voter questions layout is not edited (D-09).

</domain>

<decisions>
## Implementation Decisions

### Factual baseline (0.1)
- **D-01:** The discussion document's §0 facts hold, in particular:
  - fact 1: **the spike route is already gone** (removed in 211, `f456d2cc4`); `RankingCompare.svelte` and `RankingDisplay.svelte` are in `.planning/spikes/044-preference-order-demo/source/`, and this phase copies them from there. The roadmap's "this phase removes `routes/spike/preference-order/`" is void: nothing to remove, and `pageviewRoutes.ts` no longer lists it;
  - fact 2: base-9 (`test-e2e-base-qu-opin-base-9-ranking`, opinion, 4 choices, `min: 2, max: 3`) is in the base dataset; every candidate and every automated voter walk ranks `['a','b']`, so it is matching-neutral and the comparison shows two shared rows;
  - fact 3: the baseline is Phase 214's closing full run (214 itself is judged against `213-full-r2`, 1018/1018 at `703288f33`);
  - fact 10: the voter layout already deletes `[]` and any ranking `OpinionQuestionInput` reports invalid (`routes/(voters)/(located)/questions/+layout.svelte:152-163`), and `countAnswers` counts non-null answers;
  - fact 11: `EntityOpinions` passes the voter's answer as `answer` and the entity's as `otherAnswer` (`EntityOpinions.svelte:74-79`), and 213's display branch draws only `answer`, so today the voter app shows no candidate ranking and the preview shows an empty one;
  - fact 12: a ranking info answer is `InfoAnswer`'s last-branch `<span>` of `formatAnswer`, beside a planning `TODO[preferenceOrder]` comment (`InfoAnswer.svelte:99-115`); `EntityCard` renders `InfoAnswer` in `tag` format;
  - fact 13: `components.ranking.notRanked`, `questions.answers.yourAnswer` and the Likert both-sides form `{yourAnswer} & {otherLabel}` (`QuestionChoices.svelte:378`) exist; no "Rank" header string exists.

### Displays (B1, B6)
- **D-02:** `RankingDisplay` and `RankingCompare` live in `apps/frontend/src/lib/components/ranking/` beside `RankingInput` and `RankNumber`, exported from its barrel, each with an `@component` docstring and a co-located `.type.ts`. Both are base components: they take `options: Array<AnyChoice>` and answers as `Array<Id>`, never a question or an entity. Ids not among the options are skipped.
- **D-03:** `RankingDisplay`: an `<ol>` of the ranked labels in rank order, each with its `RankNumber` (the list's own numbering suppressed so the number is read once), then the unranked choices on one line, "Not ranked: …", rendered only when some choice is unranked. The spike's `otherAnswer` badge mode, `otherLabel` and hard-coded English are dropped.
- **D-04:** `RankingCompare` is the spike 044 round-3 table, finished: `<caption>` (the question text, visually hidden), a hidden rank column header, `scope="col"` side headers in the Likert display's label classes — the entity's short name left, `questions.answers.yourAnswer` right — `<th scope="row">` rank cells with `RankNumber`, and a rank both sides gave the same choice as one `colspan="2"` cell whose `headers` lists the rank and both side headers and whose hidden prefix names both sides in the Likert form `{yourAnswer} & {entity}`. The unranked choices of each side follow in a last row. Fixed layout, both sides equal width, cards top-aligned and wrapping.
- **D-05:** New strings under `components.ranking.*` in all seven locales (`da, en, et, fi, fr, lb, sv`), real translations: the hidden rank column header, and the "Not ranked: {options}" line (or `notRanked` plus a list, at the planner's choice). Everything else reuses existing keys (D-01 fact 13).

### Entity page and preview (B2, B3, B4)
- **D-06:** `EntityOpinions` gains a ranking branch (`isPreferenceOrderQuestion`) before `OpinionQuestionInput`, keeping the heading and the "hasn't answered" notices as they are:
  - voter app, both answered: `RankingCompare` with the entity's ranking left and the voter's right, caption the question text;
  - voter app, one answered: `RankingDisplay` of that answer under the existing notice;
  - Contestant App (`appType.current === 'contestant'`, the preview): `RankingDisplay` of the entity's own ranking;
  - the open answer below as for every other question.
  `OpinionQuestionInput` is not edited and no longer receives ranking questions from `EntityOpinions`.
- **D-07:** `InfoAnswer` gains a ranking branch: in the default format, `RankingDisplay`; in `tag` format (entity cards), the ranked labels in rank order as tags through `formatAnswer` with `map`, as the multiple-choice branch does, without the unranked choices. The `TODO[preferenceOrder]` comment is removed. `EntityInfo` lays a ranking question's `InfoItem` out `vertical`.

### Voter flow and results (B5, B7)
- **D-08:** VOTER-01 needs no production change (fact 10). `countAnswers` is not changed.
- **D-09:** `voter-journey` gains an assertion that removing every ranked row of base-9 deletes the answer (Skip shown, delete disabled, the stored answer gone after a reload of the question), seen red by negative control (the layout's `[]` branch disabled locally, never committed).
- **D-10:** VOTER-02 is proven by a `matchState` unit test (`lib/contexts/voter/matchState.svelte.test.ts`) with a Likert and a ranking opinion question: with all else equal, a candidate who ranked as the voter scores higher than one who ranked in reverse; under `organizationMatching: 'impute'` a party with no answer of its own is matched on its candidates' imputed ranking (211's Borda, partial order per WR-01). Red by negative control. The score effect in a browser is Phase 216's (base-9 is matching-neutral by design).

### Browser proof and accessibility (B8, B9)
- **D-11:** One `voter-journey` step, in the existing CA-AA-Special opinions-tab step (`voter-journey.spec.ts` "candidate details show the voter-vs-entity answer matrix"): base-9 renders the `RankingCompare` table with its caption, the two side headings and two shared rows spanning both sides; red first. The preview's ranking (D-06's contestant case) is proven by an `EntityDetails` component test with the contestant app type, not by a `contestant-journey` step (that spec is 214's); its E2E is 216's.
- **D-12:** jsdom axe runs in the new components' tests (table with caption, scopes, `headers` on shared cells; ordered list). Targeted runs reach the new surfaces through base-9: `voter-journey`, `voter-journey-mobile`, `a11y-smoke`, `voter-results-redraw`, `cold-entry-dataroot`, `contestant-journey` (preview) and `contestant-a11y-scan` (preview), with no violation and no raw translation key. The route-level scan of info rankings and the VoiceOver walk stay with Phase 216 (INPUT-05).

### Plan split (B10)
- **D-13:** Two plans.
  - 215-01: `RankingDisplay` and `RankingCompare` into `lib/components/ranking/` (D-02..D-05), their strings in seven locales, component and axe tests.
  - 215-02: the `EntityOpinions`, `InfoAnswer` and `EntityInfo` branches (D-06, D-07), the `EntityDetails` and `InfoAnswer` component tests, the `matchState` test (D-10), the `voter-journey` steps (D-09, D-11), the targeted runs of D-12, and the phase's closing full run judged against Phase 214's with the summed deltas (expected +0 tests: the new assertions sit inside existing tests).
- **D-14:** The phase removes nothing from `apps/frontend/src/routes/` (D-01 fact 1). The spike's stash stays in `.planning/spikes/044-preference-order-demo/source/` as a record.

### Wave C (C1)
- **D-15:** Phase 215 runs after Phase 214 on this host. `tests/tests/utils/testIds.ts` is the only file both may touch, append-only; 215 adds the display ids under `shared.ranking.*` (e.g. `ranking-display`, `ranking-compare`, `ranking-compare-row`, the shared-cell marker the spike used).

### Claude's Discretion
- Whether `RankingCompare` composes `RankingDisplay`'s item card, exact key names under `components.ranking.*`, test file names, and the `InfoItem` layout detail for a ranking.

</decisions>

<specifics>
## Specific Ideas

- Spike 044 round 3 is the binding look of the table: `.planning/spikes/044-preference-order-demo/r3-desktop.png`, `r3-mobile.png`, `probe-compare.mjs`, `probe-compare-a11y.mjs` (VoiceOver read a spanned cell by its first header only, hence D-04's `headers` and hidden prefix).
- The operator's round-3 asks, binding: entity left, voter right; rank numbers on the left only, in a column as wide as the largest rank; headings as the Likert display's; a shared rank as one spanning cell.

</specifics>

<canonical_refs>
## Canonical References

- `.planning/workstreams/preference-order/v2.19-214-215-DISCUSSION-POINTS.md` — §0, §B, §C
- `.planning/workstreams/preference-order/REQUIREMENTS.md` — VOTER-01..04
- `.planning/workstreams/preference-order/ROADMAP.md` § Phase 215 (its spike-route note is void, D-01), § Standing rules
- `.planning/spikes/044-preference-order-demo/README.md` and `source/` — the displays to move
- `.planning/workstreams/preference-order/phases/213-shared-ranking-input/213-CONTEXT.md` — D-13 (the comparison is this phase's, from `EntityOpinions`), D-19
- `.planning/workstreams/preference-order/phases/211-ranking-answers-in-the-data-model-and-matching/211-CONTEXT.md` — Borda imputation, `formatAnswer` (and ROADMAP 211 criterion 5, WR-01)
- `.claude/skills/components/` — runes-era API, `concatClass`, context reactivity, axe gate
- `CLAUDE.md` — E2E hard rule and targeted-runs ruling, comment hygiene, Context Destructuring Rule, WCAG 2.1 AA, seven locales

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `RankNumber` (`lib/components/ranking/RankNumber.svelte`), `components.ranking.notRanked`, `questions.answers.yourAnswer`
- `question.formatAnswer({ answer, separator, map })` (211's ranking branch: labels in rank order)
- `isPreferenceOrderQuestion` from `@openvaa/data`
- `matchState.svelte.test.ts` fixtures; `imputeParentAnswers` + `borda.ts` (`lib/utils/matching/`)

### Established Patterns
- `EntityOpinions` reads `appType`, `appSettings` from `getAppContext()`; `appSettings` via `ctx.appSettings`, never destructured
- Likert display labels and both-sides form in `QuestionChoices.svelte` (`displayLabelClass`, `{yourAnswer} & {otherLabel}`)
- `InfoAnswer` sanitises every `@html`; the multiple-choice tag path uses `formatAnswer` with `map`

### Integration Points
- `lib/dynamic-components/entityDetails/EntityOpinions.svelte:74` (branch before `OpinionQuestionInput`), `EntityInfo.svelte:110` (`vertical`), `lib/components/infoAnswer/InfoAnswer.svelte:99-115`
- `EntityDetails` is rendered by the voter's entity drawer/page and by `routes/contestant/.../preview/+page.svelte:120`
- E2E: `voter-journey` CA-AA-Special opinions step; the voter ranking walkers (`tests/tests/utils/ranking.ts`)

</code_context>

<deferred>
## Deferred Ideas

- `countAnswers` judging validity with `isAnswered` for every type → unowned (B5 b)
- A score-moving E2E (distinct candidate rankings), info rankings in the base dataset, the preview's ranking E2E → Phase 216 (DEV-01, DEV-02)
- An "agree on X of Y pairs" summary, a voter filter on a ranking question → Future Requirements
- Route-level axe of info rankings, VoiceOver walk → Phase 216 (INPUT-05)

</deferred>

---

*Phase: 215-ranking-questions-in-the-voter-app*
*Context gathered: 2026-12-10*
