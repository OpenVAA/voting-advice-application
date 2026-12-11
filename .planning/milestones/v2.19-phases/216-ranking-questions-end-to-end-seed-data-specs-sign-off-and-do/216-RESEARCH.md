# Phase 216: Ranking Questions End to End — Seed Data, Specs, Sign-off and Docs - Research

**Researched:** 2026-12-11, at HEAD `8af90e08d` (last code commit `4641c76f2`)
**Domain:** dev-seed templates, Playwright E2E (journeys and the axe scan family), docs and skills
**Confidence:** high for the seed, specs and scans (every anchor read in the tree); medium for the visual re-baseline (depends on the pinned image being obtainable on this host)

## User Constraints (from CONTEXT.md)

### Locked Decisions
D-01..D-18 of `216-CONTEXT.md`, in short:
- D-02: base dataset gains `test-e2e-base-qu-info-ranking` (info, complete, 3 choices, `sort_order: 12`, `required: false`), `DEFAULT_INFO_ANSWERS` `['c','a','b']`; no opinion question added; base-9 unchanged.
- D-03/D-04: the demo appends a partial (5 choices, `max: 3`) and a complete (4 choices) opinion ranking and an info category with a complete 4-choice info ranking; the round-robin over opinion categories only; random-valid answers; every pinned count updated; unit tests red first; one `yarn db:reset-with-data` check.
- D-05: visual baselines only in the pinned container, else an operator item.
- D-06: new "ranking matching" describe in `voter-journey.spec.ts` (+1 test).
- D-07: `contestant-journey` info-ranking steps on the profile and preview checks (+0).
- D-08: `voter-journey` info count 14 → 15 with the list asserted.
- D-09: targeted runs of every base-dataset project the seed touches.
- D-10: four scan entries, light + dark (+8 tests).
- D-11/D-12: no new locale gate, no new string expected.
- D-13: `216-VOICEOVER-WALK.md`; INPUT-05 not marked complete; verification `human_needed` for VoiceOver.
- D-14/D-15: docs pages, matching README, `data` and `matching` skills; compressed range with § 3.5's numbers and the `questionWeights` remedy, frontend sets none.
- D-16/D-17: four plans, three waves; expected closing total 1027.

### Claude's Discretion
Labels of the info ranking; demo choice labels; which drawer the voter opinions scan opens; new test ids under `shared.ranking.*`; step numbering in `contestant-journey`.

### Deferred Ideas (OUT OF SCOPE)
Per-subdimension weights and a frontend weight setting; a complete opinion ranking in the base dataset; latent demo rankings; clearing an emptied multiple-choice selection; `countAnswers` validity for every type.

## Phase Requirements

| ID | Description | Research support |
|----|-------------|------------------|
| DEV-01 | dev-seed generates ranking questions and answers in the default template and the E2E base dataset | Findings 1, 2, 3 |
| DEV-02 | E2E specs cover a candidate answering a ranking question and a voter answering one and seeing the comparison | Findings 4, 5, 6 |
| DEV-03 | docs site, `data`/`matching` skills, matching README describe the type, encoding, partial rankings, compressed top-k range | Finding 9 |
| INPUT-05 | axe WCAG 2.1 AA, VoiceOver desktop and touch, localized strings | Findings 7, 8, 10 |

## Summary

1. Base-9 (opinion, partial) already exists and both journeys answer it; the only seed gap in the base dataset is an info ranking, which is also the cheapest way to add a complete ranking: one row, no matching or walk change.
2. The info-tab count in `voter-journey` (14) is the one hard pin the new row breaks; `sort_order: 12` keeps every positional `nth()` of that step valid.
3. A browser proof of score movement does not need a seed change: re-ranking the voter's own answer on a neutral seed shifts every candidate's score by the same amount, which is exactly observable on POLAR_MAX and POLAR_MIN, mirroring "number-scale boundary matching".
4. No scan reaches a ranking input, `RankingCompare` or an opinions-tab ranking today; four entries close it.
5. The demo template assigns categories round-robin over every category, so adding the info category without filtering would move opinion questions into it.
6. VoiceOver cannot be run on Linux; the honest output is a walk script and an open requirement.

## Project Constraints (from CLAUDE.md)

- E2E hard rule; targeted runs per plan (one `--project` per wrapper run), the full run only at the phase's end; void runs (exit 8) re-made; did-not-run = failure.
- Run `openvaa-stack-up` before any `yarn db:*` or E2E run; `E2E_SLOW_HOST=1` (3 workers, 180 s).
- Comment hygiene for every touched comment under `packages/`, `tests/`; no planning references in code comments.
- WCAG 2.1 AA; seven locales for any new string.
- Never re-baseline visual PNGs outside the pinned container (`visual-regression.spec.ts` docblock).

## Architectural Responsibility Map

| Concern | Owner | Files |
|---------|-------|-------|
| Base E2E data | dev-seed template | `packages/dev-seed/src/templates/e2e/base.ts`, `tests/templates/base.test.ts` |
| Demo data | dev-seed template + override | `templates/default.ts`, `templates/defaults/questions-override.ts`, `tests/templates/default.test.ts`, `tests/integration/default-template.integration.test.ts`, `cli/help.ts`, `README.md` |
| Voter E2E | voter journey | `tests/tests/specs/voter/voter-journey.spec.ts`, `tests/tests/utils/ranking.ts` |
| Contestant E2E | contestant journey | `tests/tests/specs/contestant/contestant-journey.spec.ts`, `tests/tests/fixtures/contestant/contestant{Profile,Preview}Page.fixture.ts` |
| Route-level axe | scan family | `tests/tests/specs/a11y/a11y-smoke.spec.ts`, `contestant-a11y.spec.ts`, `tests/tests/utils/axeScan.ts`, `scripts/assert-a11y-scan-wiring.mjs` |
| Visual baselines | opt-in project | `tests/tests/specs/visual/__screenshots__/visual-regression.spec.ts/contestant-preview-*.png`, `tests/scripts/visual-container.sh` |
| Docs | docs site, README, skills | `apps/docs/src/routes/(content)/**`, `packages/matching/README.md`, `.claude/skills/{data,matching}/**` |

## Findings

### Finding 1 — the base dataset: one info row, sort order 12
- Info questions occupy sort orders 0–11 (`base.ts:628-754`); the filtered texts are 9–11. CA-AA-Special's info tab renders 4 nomination items, the 8 non-link info questions, the north-only filtered text, and a trailing Links group (`voter-journey.spec.ts:1178-1234`). A row at `sort_order: 12` renders after the north-only item and before Links; the step reads items 0–11 positionally and Links by `.last()`, so only the count changes (14 → 15).
- `DEFAULT_INFO_ANSWERS` (`base.ts:233`) reaches every candidate through `withInfoAnswers` except `ca-aa-unregistered` (`base.ts:1081-1091`). CA-AA-1 (the a11y session, `contestant-a11y.spec.ts`) therefore shows the info ranking ranked on its profile (an `Input` of kind `ranking`, complete, so with "Start over") and in its preview.
- The database accepts a complete ranking with no bounds (212: `validate_question_choices`, answer validation); `['c','a','b']` of choices a, b, c is valid.
- The comment "27 questions = 12 info + 15 opinion" (`base.ts:623-625`) and the header docstring list (`base.ts:19-20`) are the prose pins. `base.test.ts` pins categories (8) and spot ids, not the question total.

### Finding 2 — the demo template
- `TYPE_PLAN` (`questions-override.ts:41-50`) is 26 entries; `cats[i % cats.length]` (`:117`) assigns every row round-robin over `ctx.refs.question_categories`, which `default.ts:147-175` fills with 4 opinion categories. Adding an info category to `fixed` without filtering the round-robin would give it opinion rows. Filtering to `category_type === 'opinion'` before the modulo, with the info category appended last, leaves rows 0–25 in their current categories.
- Appending to `TYPE_PLAN` keeps rows 0–25's faker draws (names, choice counts) because each row draws in index order; later generators may draw different values afterwards (no test depends on demo names; `_probes/defaultTemplateResults.probe.spec.ts` is excluded from runs).
- Answers: `emitters/latent/project.ts:88-99` routes `preferenceOrder` to `defaultRandomValidEmit` → `pickRanking` (`emitters/answers.ts:141-165`), bounded by `rankingBoundsOf` (`getEffectiveRankingBounds`). The latent emitter iterates every question, info included.
- Pins: `default.test.ts:155-161` (26 rows) and its type-mix tests, `tests/integration/default-template.integration.test.ts:288,308` (needs a DB), `cli/help.ts:39` ("26 questions"; `help.test.ts` does not pin the number), `README.md:94`, `default.ts:8,177`, `questions-override.ts:1-23,97`.
- `TERM_EVERY` (every 5th index) will also tag index 25 and 30 if present; appending 3 rows (26, 27, 28) adds no new term row unless the plan grows past 29.

### Finding 3 — visual baselines
- `contestant-preview-{desktop,mobile}.png` are full-page shots of CA-AA-1's preview (info tab by default): they change. `voter-results-*.png` show cards (`cardContents`: submatches + info text): unchanged.
- `tests/scripts/visual-container.sh` refuses to pull (`:47,55`) the pinned `mcr.microsoft.com/playwright@sha256:eff16c30…` (`:79`). The plan checks `docker image inspect` after `openvaa-stack-up`; if absent, `docker pull` of exactly that digest is tried once; if the proxy refuses the host, the PNGs stay and an operator item is recorded.

### Finding 4 — the voter score proof
- `voter-journey.spec.ts:1553-1610` ("number-scale boundary matching") is the template: `walkUntilQuestionsIntro`, `answerAndAdvanceToResults(page, mode)`, `expectElectionOptionAndSelect` (regional), `readCardMatchScore` on POLAR_MIN / POLAR_MAX cards, `goToLocatedQuestionsViaMenu`, `returnToLocatedResultsViaMenu`. `advanceToNumberSlider` shows how to walk client-side to a given question; a sibling `advanceToRankingQuestion` walks on past base-6, base-7 (multi-choice) and base-8 (exact-one) with `settleAndAdvance`.
- Every walk ranks base-9 `['a','b']` (`expectRankingQuestionAndAdvance`, `:360-399`). Every candidate template ranks `['a','b']`. Re-ranking the voter to `['d','c']` adds 5/6 of one question's weight to every candidate that answered base-9 (pairs ab ½, cd ½, ac ad bc bd 1): every such score drops by the same distance, so POLAR_MAX and POLAR_MIN both drop and keep their order; restoring `['a','b']` returns the exact first values. With about 13 questions in the regional scope the drop is several percentage points, well above the integer readout.
- To re-rank: on base-9 the stored ranking is shown; press each row's "Remove … from the ranking" (both), then the pool's "Rank option D", then "Rank option C". The action button reads Next once two are ranked. Then `returnToLocatedResultsViaMenu`.
- In POLAR_MAX's drawer, the opinions tab's base-9 block then holds `ranking-compare` with no `ranking-compare-shared` cell and two `ranking-compare-row`s.
- Negative control: the voter's matching runs through `matchState`; dropping preference-order questions from the opinion questions passed to it (a local edit of `apps/frontend/src/lib/contexts/voter/matchState.svelte.ts` or its caller, never committed) leaves the scores unchanged, so the test fails at "lower than before".

### Finding 5 — the contestant journey
- Step 13 (`contestant-journey.spec.ts:600-712`) fills the profile; `expectQuestionsVisible` lists 11 regexes (`:641-653`) and `expectQuestionsAbsent` 2. The info ranking joins the visible list.
- The ranking `Input` kind on the profile: a pool of buttons, ranked rows with Move up / Move down, and (complete ranking) `ranking-start-over`. 214 A4: `[]` drafts a deletion; an out-of-bounds ranking blocks Save with `invalidField`; a complete ranking drafts normally. A partial info ranking (1 or 2 of 3) is out of bounds, so Save is blocked until all three are ranked: a step can assert that block before ranking the third (it is already 214's tested behaviour, but seeing it in the browser is cheap).
- Step 21 (`:1042-1062`) uses `contestantPreviewPage.expectInfoAnswer(qName, value)`; the preview fixture switches to the opinions tab inside `expectOpinionAnswer` (`contestantPreviewPage.fixture.ts:141-144`) — the plan adds a fixture method for a ranking on either tab (`expectRankingDisplay(qName, labels, { tab })`).
- Negative control for the preview: `InfoAnswer`'s ranking branch or `EntityOpinions`' contestant branch disabled locally (`&& false`).

### Finding 6 — specs the seed change touches (grep, not assumption)
`grep -rn "qu-info-\|info-item\|infoItem\|toHaveCount(1[0-9]" tests/tests` gives: `voter-journey` (count 14, positional items), `contestant-journey` (profile lists, `INFO_QUESTION_ANSWERS`), `contestant-entry-phone` (`MULTIPLE_TEXT_QUESTION_LABEL`; row-fit checks at 320/390 px on the profile, which now hold a ranking input), `admin-contestants` (act-as profile, one info question), `admin-nomination-review` (`LINK_QUESTION`), `perm-candidate-editing` (own template, unaffected), `contestant-a11y-scan` (`cand-profile`, `cand-preview`), `a11y-smoke` (`voter-detail-drawer` info tab). Projects touching only matching (`voter-alliance`, `voter-portrait-cache`, `voter-results-redraw`, `voter-journey-mobile`, `cold-entry-dataroot*`) see no change in scores; they are run because they open entity drawers or the preview.
Plan-base `--list` totals at `8af90e08d`: voter-journey 4, a11y-smoke 22, contestant-a11y-scan 51, contestant-journey 7, voter-journey-mobile 3, cold-entry-dataroot 5, cold-entry-dataroot-contestant 5, voter-results-redraw 7, contestant-entry-phone 118, contestant-entry-scan 47, admin-contestants 48, admin-nomination-review 49, voter-alliance 3, voter-portrait-cache 3; gate suite 1018.

### Finding 7 — the scan family
- `a11y-smoke.spec.ts` `AXE_ROUTES` (`:77-162`): `raw`, `located` (stops at the intro) and `answered` (results) fixtures; light and dark twins generated per entry. A question-page entry needs `fixture: 'located'` with a `settle` that walks to base-9 (as `advanceToRankingQuestion`) and ranks one choice (so ranked row controls and pool both render), `contentTestId: testIds.shared.ranking.list` (data-driven, mounts with the question). A drawer-opinions entry needs `fixture: 'answered'`, a `settle` that opens the first card's drawer and selects the opinions tab, `contentTestId: testIds.shared.ranking.compare`. The first card of the answered walk is a candidate who ranked base-9 (every one but Special, whose arrangement must be checked); the settle can open POLAR_MAX's card by text instead of `.first()` to be explicit.
- `contestant-a11y.spec.ts` `CONTESTANT_AXE_ROUTES` (`:140-325`): `cand-question` reaches its page through `createContestantQuestionsOverviewPage(page).goToQuestion(0)`; `goToQuestion` takes a regex too (`contestantQuestionsOverviewPage.fixture.ts:370`). `cand-question-ranking`: `goToQuestion(/\[qu-opin-base-9-ranking\]/)`, `contentTestId: testIds.shared.ranking.list`, `postLoginTestId: testIds.contestant.questions.saveButton`. `cand-preview-opinions`: `routeId: 'ContestantAppPreview'`, a `reach` that clicks the opinions tab, `contentTestId: testIds.shared.ranking.display`. CA-AA-1 answers base-9 `['a','b']` (GENERIC).
- File headers count surfaces ("8 voter-app routes (16 surfaces)"; "nineteen surfaces … (38 scans)"); `assert-a11y-scan-wiring.mjs` checks wiring and strictness parity, not counts — run it.
- Red first for a scan entry: a local break of its anchor (a wrong `contentTestId`) shows the entry is wired and gating; a deliberate violation (e.g. a removed `aria-label` on a ranking button) shows axe reads the surface. One of the two per entry, recorded.

### Finding 8 — locales
`translations.test.ts` asserts identical key sets and placeholders in all seven locales (`:84-106`) and that no other locale copies English (`:719-760`). The ranking input and displays render `components.ranking.*` (25 keys incl. plural variants) plus `questions.answers.yourAnswer`; every scan collects raw-key findings before axe. No new gate is needed; the verification lists the keys and their seven translations.

### Finding 9 — docs and skills
- `about/features/+page.md:68` "Preference order (to be added in 0.2 Akita)"; `publishers-guide/preparing/the-statements-or-questions-posed/+page.md:171` (question types); `publishers-guide/preparing/matching/+page.md` (encoding of question types); `developers-guide/backend/data-import-and-deletion/+page.md` (import format; check whether it lists question types).
- `packages/matching/README.md:13` (Features: "ordinal … and categorical questions"), `:84-93` (Future developments item 2 and footnotes 2–3 on ranked preference questions — now implemented).
- `.claude/skills/data/SKILL.md:211-222` (211's note), `object-model.md:43,105,117`; `.claude/skills/matching/algorithm-reference.md:11,189`, `SKILL.md`.
- `research/MATCHING.md` § 3.5 holds the top-k maxima table (n = 5: 0.400 / 0.700 / 0.900 for k = 1 / 2 / 3; n = 10: 0.200 / 0.378 / 0.533); `SingleChoiceCategoricalQuestion`'s TSDoc (`packages/data/src/objects/questions/variants/singleChoiceCategoricalQuestion.ts:48`) states the n/2 weight remedy; `MatchingAlgorithm.match` takes `questionWeights`; the frontend sets none.
- The docs build has `validate:links` (`yarn workspace @openvaa/docs validate:links`).

### Finding 10 — the VoiceOver walk
- No macOS or iOS host is attached; nothing here can drive VoiceOver. Spike 044's `probe-compare-a11y.mjs` recorded that VoiceOver reads a spanned cell by its first header only, which is why `RankingCompare` names both sides in a hidden prefix: the walk must check that.
- 213-VERIFICATION's human items: real-device touch (handle drag, tap adds, swipe on pool scrolls) and VoiceOver; 214/215 carried them to 216.
- Seeded instance: the demo through `yarn dev:reset-with-data` (after 216-01: two opinion rankings and an info ranking); the base dataset's base-9 and info ranking through `yarn db:seed --template e2e/base` into the suite's project and a dev server on that project (`PUBLIC_PROJECT_ID` of the suite) — `tests/scripts/manual-walk-setup.ts` prepares candidate accounts in that project.

## Standard Stack

No new dependency. Playwright (root catalog), vitest, `@axe-core/playwright` through `tests/tests/utils/axeScan.ts`.

## Common Pitfalls

1. **The round-robin** (Finding 2): an unfiltered info category receives opinion questions.
2. **A positional info item**: a `sort_order` below 12 shifts every `nth()` of the CA-AA-Special step.
3. **`--project` runs keep only the last flag** (CLAUDE.md): one project per wrapper run.
4. **Overlapping runs**: never run a build or scan beside an E2E run; `pgrep -fl 'e2e-run.sh|playwright test'` before each.
5. **A reload in the voter flow** bounces to the election selector: the ranking test navigates client-side through the menu.
6. **Matching-neutral by design**: do not "fix" base-9's neutrality in the seed (D-02); the score test relies on it.
7. **Visual baselines on the host** are forbidden.
8. **Claiming VoiceOver**: no artefact may record the walk as done.

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | vitest (dev-seed, frontend), Playwright (E2E) |
| Config | `packages/dev-seed/vitest.config.ts`; `tests/playwright.config.ts` |
| Quick run | `yarn workspace @openvaa/dev-seed test:unit` (or `cd packages/dev-seed && npx vitest run tests/templates`) |
| Full suite | `yarn build && yarn test:unit && yarn lint:check && yarn format:check` |

### Phase Requirements → Test Map

| Req | Behaviour | Type | Command / file | Exists? |
|-----|-----------|------|----------------|---------|
| DEV-01 | base dataset holds the info ranking; every seeded ranking answer valid | unit | `packages/dev-seed/tests/templates/base.test.ts` | new cases |
| DEV-01 | demo mix: 2 opinion + 1 info ranking, categories by type, bounds, answers valid | unit | `packages/dev-seed/tests/templates/default.test.ts` | new/updated cases |
| DEV-01 | demo imports on a local DB | integration / manual query | `yarn db:reset-with-data` + count query (SUMMARY) | new evidence |
| DEV-01 | base projects stay green with updated expectations | E2E | targeted runs (Finding 6) | existing |
| DEV-02 | voter: info ranking on the entity page | E2E | `voter-journey` CA-AA-Special step | updated |
| DEV-02 | voter: a ranking moves the results; comparison without shared rows | E2E | `voter-journey` "ranking matching" | new test |
| DEV-02 | candidate: info ranking ranked, reordered, Start over, saved, found after reload; preview info and opinion rankings | E2E | `contestant-journey` | new steps |
| INPUT-05 | axe on the voter and Contestant App question pages at base-9, the voter drawer's opinions, the preview's opinions | E2E | `a11y-smoke`, `contestant-a11y-scan` | new entries |
| INPUT-05 | seven locales | unit | `apps/frontend/src/lib/i18n/tests/translations.test.ts` | existing |
| INPUT-05 | VoiceOver macOS + iOS, touch | manual | `216-VOICEOVER-WALK.md` | new, operator |
| DEV-03 | docs links | build check | `yarn workspace @openvaa/docs validate:links` | existing |

### Sampling Rate
- After every task commit: the dev-seed quick run or the touched spec's typecheck (`yarn lint:check` covers `tests/` typecheck).
- Per plan: targeted runs of the projects the plan changes, red first then green.
- Phase gate: full run = 1018 + 1 + 4 + 4 = 1027.

### Wave 0 Gaps
None: every framework and helper exists. New helpers (`advanceToRankingQuestion`, a preview ranking assertion) are created inside the tasks that use them.

## Assumptions Log

| # | Claim | Risk if wrong |
|---|-------|---------------|
| A1 | The score drop from re-ranking base-9 is ≥ 1 percentage point on both polar candidates | Low — 5/6 of one of ~13 questions; the test reads the before/after and asserts strict inequality; if equal under rounding the executor widens the change to `['d','c','b']` (3 of 4, still valid) |
| A2 | The first card of the answered walk ranked base-9 | Low — the settle opens POLAR_MAX by text |
| A3 | The pinned Playwright image can be pulled through the proxy | Medium — if not, D-05's fallback applies (operator item) |
| A4 | A complete info ranking on the profile saves through the profile's Save with no new code | Low — 214-02 proved the profile's ranking path in component tests |
| A5 | `contestant-entry-phone`'s row-fit checks pass with a ranking input on the profile at 320 px | Medium — 213's input was built for 320 px; if a check fails it is a real defect fixed at the source, red first |

## Sources

All primary, read in the tree: the files cited in each finding; `v2.19-216-DISCUSSION-POINTS.md`; `216-CONTEXT.md`; 213–215 SUMMARY, REVIEW-FIX and VERIFICATION files; `research/MATCHING.md`; `npx playwright test --list` totals at `8af90e08d`.

## Planning Record (autonomous run, 2026-12-11)

Choices `/gsd-plan-phase 216 --ws preference-order` would have asked for, each taken as the recommended or default option:

- **Research before planning:** "Research first (Recommended)". The Agent tool is unavailable in this session, so the researcher, planner and checker roles were performed in this session against their agents' contracts.
- **UI design contract:** skipped, as the operator instructed (no new UI; the surfaces exist since 213–215).
- **AI-SPEC:** not applicable.
- **Security threat model:** each plan carries a short STRIDE register (seed data, E2E specs and docs; no new trust boundary in production code).
- **Pattern mapper:** not run separately; analogs are named in each plan's `<interfaces>` (number-scale boundary matching, `advanceToNumberSlider`, the existing scan entries, `expectRankingComparison`).
- **Schema push gate:** no schema change.
- **Existing plans:** none.
- **Interpretations of CONTEXT recorded here, not changes to it:**
  - D-06 red-first is a recorded negative control on the voter's matching (production code already right).
  - D-07 red-first is a recorded mutation of the preview's ranking branches, and the Save block on a partial info ranking is observed in the browser as part of the step.
  - D-10 "red first" per entry: a wrong anchor or a deliberate local violation, one per entry, recorded.
  - D-05's container step is in 216-01 because the PNGs change with the seed; if the image is unobtainable, the opt-in project is left stale and named as an operator item.
  - D-17's per-plan targeted runs: 216-03 makes none (docs only).
- **Plan check:** see § Plan check below.

### Plan check

Iteration 1 (self-run against the gsd-plan-checker dimensions):
1. 216-02 Task 1 relied on POLAR_MIN answering base-9; verified: `POLAR_MIN` template (`base.ts:312`) ranks `['a','b']` — holds.
2. 216-04's expected total must not double-count `voter-journey`'s +1 from 216-02: the delta table sums per plan (216-01 +0, 216-02 +1, 216-03 +0, 216-04 +8) = +9 → 1027. Holds.
3. 216-01 originally listed `contestant-journey` edits (profile visible list) and 216-02 also edits `contestant-journey`: both in different waves (1 and 2), so no file conflict within a wave; 216-02 depends on 216-01. Holds.
4. 216-03 (wave 2) shares no file with 216-02 and runs no E2E. Holds.
5. Requirement coverage: DEV-01 (216-01), DEV-02 (216-01 B3 part, 216-02), DEV-03 (216-03), INPUT-05 (216-04, VoiceOver as operator checkpoint). Every CONTEXT decision D-01..D-18 is referenced by at least one plan.
6. Found: 216-04's checkpoint for the VoiceOver walk must not block the closing run — made it a non-blocking deliverable (`216-VOICEOVER-WALK.md` written, requirement left open) instead of a `checkpoint:human-verify` task that would stall an autonomous execution. Fixed in iteration 1.
7. Found: 216-01 needed an explicit `tests/tests/utils/testIds.ts` entry for `ranking-start-over` (used by 216-02 and 216-04); moved to 216-01 so both later plans read it. Fixed.

Iteration 2 (tool gates and HEAD re-greps):
8. Found: `check.decision-coverage-plan` covered 16/18 — D-01 (baseline) and D-16 (plan split) were cited only in prose. Fixed by adding `D-01:` and `D-16:` truths to 216-01's `must_haves`; re-check covered 18/18, passed.
9. Found: 216-01's pin for "26 questions" said HEAD=3; grep at HEAD gives 4. Corrected, and the Task 1 verify rewritten as a direct base-9 count check (HEAD=5).
10. Found: 216-01 said `db:reset-with-data` resets only the default project; it resets the whole local database. Corrected: harmless between runs, never while an E2E run is in flight.
11. Found: 216-02 Task 1's red run (the negative control that drops preference-order questions from matching) can fail other journey assertions besides the new test. Relaxed its verify to failed>=1, with every extra failure to be named and explained in the summary.
12. `frontmatter.validate --schema plan` passes for all four plans.

Iteration 3: no blocker; every task has files, read_first, an automated verify and acceptance criteria with HEAD pins where a grep applies. Verdict: **pass**.
