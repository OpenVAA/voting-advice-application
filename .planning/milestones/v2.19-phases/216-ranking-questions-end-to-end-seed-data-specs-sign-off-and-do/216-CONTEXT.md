# Phase 216: Ranking Questions End to End — Seed Data, Specs, Sign-off and Docs - Context

**Gathered:** 2026-12-11
**Status:** Ready for planning
**Source:** `.planning/workstreams/preference-order/v2.19-216-DISCUSSION-POINTS.md` §0 to §E. The operator was away and asked for autonomous work; every decision is that document's ★ RECOMMENDED option. Overruling one means editing both files and re-planning. The VoiceOver walk (D-13) is NOT done by this phase's agents and must never be recorded as passed by them.

<domain>
## Phase Boundary

Ranking questions are part of the data every developer and every test run sees, both apps are proven end to end on them, the input and displays pass the route-level axe gate, a VoiceOver walk is prepared for the operator, and the docs and skills describe the type. Requirements DEV-01, DEV-02, DEV-03, INPUT-05. Depends on Phases 214 and 215 (complete). Its closing full run closes the milestone.

**In scope (files this phase owns):** `packages/dev-seed/src/templates/e2e/base.ts`, `packages/dev-seed/src/templates/default.ts`, `packages/dev-seed/src/templates/defaults/questions-override.ts`, their tests (`packages/dev-seed/tests/templates/base.test.ts`, `default.test.ts`, `tests/integration/default-template.integration.test.ts`, `cli/help` and its test where it pins the mix), `packages/dev-seed/README.md`; `tests/tests/specs/voter/voter-journey.spec.ts`, `tests/tests/specs/contestant/contestant-journey.spec.ts`, `tests/tests/specs/a11y/a11y-smoke.spec.ts`, `tests/tests/specs/a11y/contestant-a11y.spec.ts`, the walkers and page objects under `tests/tests/{utils,pages,fixtures}/` they need, `tests/tests/utils/testIds.ts` (append-only), the two `contestant-preview-*.png` baselines; docs pages under `apps/docs/src/routes/(content)/`, `packages/matching/README.md`, `.claude/skills/data/**`, `.claude/skills/matching/**`; the phase's planning files and `216-VOICEOVER-WALK.md`.

**Out of scope:** production code of both apps, except a defect a new test or scan exposes (fixed under the deviation rules, red first, with a regression test); `@openvaa/data`, `@openvaa/core`, `@openvaa/matching` source; the database schema; per-subdimension weights and the frontend weight setting (Future Requirements).

</domain>

<decisions>
## Implementation Decisions

### Factual baseline (0.1)
- **D-01:** The discussion document's §0 facts hold, in particular:
  - fact 1: the spike route is gone (`f456d2cc4`); ROADMAP's 215 note and STATE's blocker are stale and are corrected with this file;
  - fact 2: base-9 (`test-e2e-base-qu-opin-base-9-ranking`, opinion, 4 choices, `min: 2, max: 3`) has been in `base.ts` since 213 and is matching-neutral (`['a','b']` in every template, and every automated walk ranks `['a','b']`);
  - fact 3: there is no info ranking and no complete ranking in the base dataset;
  - fact 4: every base candidate but `ca-aa-unregistered` carries `DEFAULT_INFO_ANSWERS`;
  - fact 5: `voter-journey` pins 14 info items on CA-AA-Special's info tab (`voter-journey.spec.ts:1188-1189`);
  - fact 9: "number-scale boundary matching" (`voter-journey.spec.ts:1553-1610`) is the template for a score-moving test;
  - fact 10: no route-level scan reaches a ranking input, `RankingCompare` or an opinions-tab ranking;
  - fact 12: the default template has no ranking and no info category, and assigns categories round-robin over all of them (`questions-override.ts:117`);
  - fact 15b: the frontend passes no question weights; `questionWeights` exists only on `MatchingAlgorithm.match`;
  - fact 17: the baseline is `tests/e2e-runs/215-full`, 1018/1018 at `f798cb43a`.

### Seed data (A1–A6)
- **D-02:** `base.ts` gains one info question, `test-e2e-base-qu-info-ranking`: `type: 'preferenceOrder'`, 3 choices (ids `a`, `b`, `c`, distinct English labels not used by any other question), no `min`/`max` (a complete ranking), `required: false`, `allow_open: false`, category `test-e2e-base-qg-info`, `sort_order: 12`, name in the dataset's bracket form (`[qu-info-ranking] …`). `DEFAULT_INFO_ANSWERS` ranks it `['c','a','b']`. The "27 questions = 12 info + 15 opinion" comment and the header docstring are updated. No opinion question is added; base-9 is not changed (A1, A2).
- **D-03:** The default template appends to `TYPE_PLAN` two opinion rankings — a partial one (5 choices, `custom_data: { max: 3 }`) and a complete one (4 choices, no bounds) — and gains one info category holding one info ranking (complete, 4 choices). Opinion questions are assigned round-robin over the opinion categories only; the info ranking goes to the info category. Answers come from the existing random-valid fallback (`pickRanking` / `rankingBoundsOf`) (A3, A4). Every count that pins the mix is updated with it: `default.ts` docstring and comments, `questions-override.ts` docstring and `TERM_EVERY` note, `default.test.ts`, the integration test, `cli/help.ts` and its test if it pins the text, `packages/dev-seed/README.md`.
- **D-04:** The seed change is proven by unit tests, red first (A6): `base.test.ts` (the row's type, choices, absent bounds, category type, and that every seeded answer to a ranking question of the template — base-9 and the info ranking — is a valid ranking by `getEffectiveRankingBounds`) and `default.test.ts` (the new mix, the categories' types, the bounds, generated answers valid). One `yarn db:reset-with-data` on the local stack shows the demo's three rankings stored with answers (a count query recorded in the SUMMARY).
- **D-05:** The opt-in visual baselines `contestant-preview-desktop.png` and `contestant-preview-mobile.png` are regenerated only in the pinned container with `tests/scripts/visual-container.sh --update-snapshots-all`, followed by one green opt-in `visual-regression` run. If the pinned image is not present on this host and cannot be obtained, the PNGs are left untouched and an operator item is recorded in the SUMMARY and VERIFICATION; they are never regenerated on the host (A5).

### Specs (B1–B4)
- **D-06:** A new describe in `voter-journey.spec.ts`, "ranking matching", modelled on "number-scale boundary matching": the located walk, results, the regional election pinned, the Candidates tab; read POLAR_MAX's and POLAR_MIN's scores; back through the in-app menu to base-9, re-rank it `['d','c']` by keyboard, results: both scores lower than before and the ordering unchanged; open POLAR_MAX's drawer, opinions tab: base-9's `RankingCompare` has no shared row (entity A, B; voter D, C); re-rank `['a','b']`: both scores equal their first values. +1 test in `voter-journey`. Red first by negative control: preference-order questions dropped from the voter's matching locally (never committed), the test fails at the score comparison (B1).
- **D-07:** `contestant-journey` gains steps, no new test (B2): on the profile (step 13 or a new 13.x), the unregistered candidate ranks all three choices of the info ranking by keyboard through the pool, moves one up, presses "Start over" (the input offers it because the ranking must be complete), ranks again, saves, reloads and finds the ranking in the order chosen; the profile's visible-question list gains `[qu-info-ranking]`; step 21 asserts on the preview's info tab an ordered list of the three labels with no "Not ranked" line, and on the preview's opinions tab base-9 as the candidate's own `RankingDisplay` in the order step 18.8 left. Red first by negative control (e.g. `InfoAnswer`'s or `EntityOpinions`' ranking branch disabled locally).
- **D-08:** `voter-journey`'s CA-AA-Special info tab (B3): the count becomes 15, and the new item asserts the labels C, A, B in rank order and no "Not ranked" line. Red first: the count assertion fails on the new seed with the old 14.
- **D-09:** After the seed change, every project on `data-setup-base` that reads the info questions, the profile, the preview or an entity's info tab is run targeted and fixed red-first where the meaning changed (B4): `voter-journey`, `voter-journey-mobile`, `cold-entry-dataroot`, `cold-entry-dataroot-contestant`, `voter-results-redraw`, `contestant-journey`, `contestant-a11y-scan`, `a11y-smoke`, `contestant-entry-phone`, `contestant-entry-scan`, `admin-contestants`, `admin-nomination-review`; `voter-alliance` and `voter-portrait-cache` once each to show the matching-dependent projects unchanged. The planner greps every spec, fixture and util for info-question counts, positional `nth()` reads on info items, profile question lists and preview text before relying on this list.

### Accessibility sign-off (C1–C3)
- **D-10:** Four new scan entries, each emitting a light and a `-dark` scan (C1):
  - `a11y-smoke`: the voter's question page at base-9 with one choice ranked, so a ranked row with its buttons and the pool are both present (`contentTestId` a ranking-input id); the voter drawer's opinions tab with `RankingCompare` (`contentTestId` the compare table's id) — the drawer of a candidate who answered base-9;
  - `contestant-a11y-scan`: the Contestant App's question page at base-9, reached through the overview by `goToQuestion(/\[qu-opin-base-9-ranking\]/)`; the preview's opinions tab with the candidate's `RankingDisplay`.
  Each entry declares a data-driven `contentTestId`; the header counts of both spec files are updated; `scripts/assert-a11y-scan-wiring.mjs` stays green. Each new entry is seen red first (a deliberate violation or a removed anchor, locally). The info ranking is reached by the existing `cand-profile`, `cand-preview` and `voter-detail-drawer` once D-02 lands.
- **D-11:** No new locale gate (C3): the existing key-parity and non-copy tests in `apps/frontend/src/lib/i18n/tests/translations.test.ts` and the scans' raw-key verdict. The verification lists every key the ranking input and the two displays render and shows it in all seven locales.
- **D-12:** Strings: this phase adds none unless a scan finding needs one; any added string ships in all seven locales.
- **D-13:** VoiceOver (C2): the phase writes `216-VOICEOVER-WALK.md` in the phase directory — the seeded instance recipe (the demo through `yarn dev:reset-with-data`, and the base dataset's base-9 and info ranking through `yarn db:seed --template e2e/base`), then a walk on macOS Safari + VoiceOver and on iOS Safari + VoiceOver of: ranking from the pool, Move up / Move down, Remove (partial) and Start over (complete), each announcement of INPUT-02 and where focus lands after each action, the comparison table read by row and cell (shared rank names both sides), the info list and its "Not ranked" line; plus 213's real-device touch checks (a ranked row drags by its handle, a tap on a pool item adds it, a swipe that starts on the pool scrolls). It holds an empty result table and the rule that each finding is fixed and pinned by a test or scan. INPUT-05 stays unchecked in REQUIREMENTS; the phase verification is `human_needed` for the VoiceOver clause alone.

### Docs and skills (D1, D2)
- **D-14:** Docs site: `about/features` (preference order available, opinion and info); `publishers-guide/preparing/the-statements-or-questions-posed` (the type, `min`/`max`, partial and complete, Remove and Start over, the comparison on entity pages); `publishers-guide/preparing/matching` (one subdimension per choice pair, ±½, unranked pairs neutral, ranked above unranked, Kendall tau for complete and penalty-½ for partial rankings, parties by Borda count of their candidates); `developers-guide/backend/data-import-and-deletion` (`preferenceOrder`, its choices, `custom_data.min`/`max`, the answer as an array of choice ids). `packages/matching/README.md`: ranking questions in Features and a section with the encoding; its Future-developments item for ranked questions updated. Skills: `data` (bounds, `requiresCompleteRanking`, `ensureValue`, `formatAnswer`) and `matching` (encoding, partial rankings, compressed range, the weight remedy). `yarn workspace @openvaa/docs validate:links` (or the project's link gate) passes.
- **D-15:** The compressed range is stated with the numbers of `research/MATCHING.md` § 3.5 (2/n for k = 1; 0.400 / 0.700 / 0.900 for k = 1 / 2 / 3 of n = 5), the parallel with `SingleChoiceCategoricalQuestion`, and the remedy that exists — a larger weight for the question through `questionWeights` of `MatchingAlgorithm.match` (about n/2 for k = 1) — with the plain statement that the frontend sets no per-question weights today.

### Plans, runs and bookkeeping (E1–E3)
- **D-16:** Four plans in three waves:
  - 216-01 (wave 1): D-02..D-05, D-08, D-09 — the seed changes, their unit tests, the specs the seed turns red, the targeted runs, the visual re-baseline.
  - 216-02 (wave 2): D-06, D-07 — the new voter test and the contestant steps, red first, targeted runs.
  - 216-03 (wave 2): D-14, D-15 — docs and skills; no E2E run, so it cannot collide with 216-02's runs on the shared stack; files disjoint from 216-02.
  - 216-04 (wave 3): D-10..D-13 — the scan entries, the locale inventory, `216-VOICEOVER-WALK.md`, and the phase's closing full run.
- **D-17:** E2E follows the project CLAUDE.md ruling: each plan makes targeted per-project runs (each new or rewritten test red first, then green, plus one targeted green run per affected project after its last code commit) and records its project test-count deltas and title pins against `215-full`; only 216-04 makes the full run. Expected: `voter-journey` +1 (D-06), `a11y-smoke` +4 and `contestant-a11y-scan` +4 (D-10), all else +0; closing total 1027. A void run (exit 8) is re-made under a new `--run-dir`; a red or did-not-run test blocks.
- **D-18:** ROADMAP and STATE stale notes (D-01 facts 1, 2) are corrected in the discussion commit; the closing plan updates ROADMAP's Phase 216 plan list and progress, REQUIREMENTS' DEV-01..03 checkboxes (INPUT-05 left unchecked until the walk), and STATE's last-full-run line.

### Claude's Discretion
- Exact labels and the question name of the info ranking; the demo's faker-generated choice labels; which candidate's drawer the voter opinions scan opens (one whose card is first and who answered base-9); test-id names under `shared.ranking.*` if new ones are needed; the step numbering inside `contestant-journey`.

</decisions>

<specifics>
## Specific Ideas

- The ordering argument for D-06: every candidate ranks base-9 `['a','b']`, so changing the voter's ranking adds the same distance to every candidate who answered it; scores shift together and the order holds — the same argument the base-8 note makes (`base.ts:267-271`).
- `['d','c']` against `['a','b']` (4 choices, partial): pairs ab ½, cd ½, ac ad bc bd 1 each — 5 of 6, a large and visible drop.
- The voter walk ranks pool rows from the first (`tests/tests/utils/ranking.ts`); re-ranking to `['d','c']` needs a helper that ranks by label, not by position.

</specifics>

<canonical_refs>
## Canonical References

- `.planning/workstreams/preference-order/v2.19-216-DISCUSSION-POINTS.md` — §0 to §E
- `.planning/workstreams/preference-order/REQUIREMENTS.md` — DEV-01..03, INPUT-05
- `.planning/workstreams/preference-order/ROADMAP.md` § Phase 216, § Standing rules
- `.planning/workstreams/preference-order/research/MATCHING.md` — § 3.5 (compressed range), the encoding
- `.planning/workstreams/preference-order/phases/215-ranking-questions-in-the-voter-app/215-CONTEXT.md` (D-10, D-11, D-12, deferred), `215-02-SUMMARY.md`, `215-VERIFICATION.md`
- `.planning/workstreams/preference-order/phases/214-ranking-answers-in-the-contestant-app/214-VERIFICATION.md`, `214-02-SUMMARY.md`
- `.planning/workstreams/preference-order/phases/213-shared-ranking-input/213-VERIFICATION.md` (human items), `213-REVIEW-FIX.md` (base-9's origin)
- `.planning/spikes/044-preference-order-demo/README.md` — `probe-compare-a11y.mjs` (VoiceOver read of spanned cells)
- `CLAUDE.md` — E2E hard rule and the targeted-runs ruling, comment hygiene, WCAG 2.1 AA, seven locales
- `tests/README.md` § Run; `tests/tests/specs/visual/visual-regression.spec.ts` § Re-baselining; `packages/dev-seed/README.md`

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `tests/tests/utils/ranking.ts` (`rankingPoolButtons`, `rankedLabels`, `rankSmallestValid`)
- `voter-journey.spec.ts` helpers `goToLocatedQuestionsViaMenu`, `returnToLocatedResultsViaMenu`, `readCardMatchScore`, `expectElectionOptionAndSelect`, `expectRankingComparison`
- `contestantQuestionsOverviewPage.goToQuestion(regex)`, `contestantProfilePage.expectQuestionsVisible`, `contestantPreviewPage.expectInfoAnswer`
- `tests/tests/utils/axeScan.ts` (`assertAxeScan`, `AxeRoute` with required `contentTestId`)
- `emitters/answers.ts` `rankingBoundsOf`, `getEffectiveRankingBounds` from `@openvaa/data`

### Established Patterns
- Base-dataset rows are authored with `test-e2e-base-` ids and `[bracket-id]` names; `withInfoAnswers(...)` gives each candidate the default info answers
- Scans: one entry per surface in the table, light and dark twins generated; `contentTestId` is the last gate
- Score tests read `readCardMatchScore` before and after one re-answer through the in-app menu, never by URL

### Integration Points
- `base.ts` info questions (sort orders 0–11), `DEFAULT_INFO_ANSWERS`
- `questions-override.ts` `TYPE_PLAN` and the category round-robin; `default.ts` `question_categories`
- `voter-journey.spec.ts:1188` (info count); `contestant-journey.spec.ts:641-656` (profile list), `:1042-1062` (preview)
- `a11y-smoke.spec.ts` `AXE_ROUTES`; `contestant-a11y.spec.ts` `CONTESTANT_AXE_ROUTES`

</code_context>

<deferred>
## Deferred Ideas

- Per-subdimension weights; a frontend setting for per-question weights → Future Requirements
- A complete opinion ranking in the base dataset → not needed for coverage (A1 b)
- Latent demo rankings → not needed (A4 b)
- Clearing an emptied multiple-choice selection in the Contestant App; `countAnswers` judging validity for every type → unowned (214–215 discussion)

</deferred>

---

*Phase: 216-ranking-questions-end-to-end-seed-data-specs-sign-off-and-do*
*Context gathered: 2026-12-11*
