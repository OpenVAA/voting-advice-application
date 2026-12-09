# Phase 211: Ranking Answers in the Data Model and Matching - Context

**Gathered:** 2026-12-09
**Status:** Ready for planning
**Source:** `.planning/workstreams/preference-order/v2.19-211-213-DISCUSSION-POINTS.md` §0 and §A. The operator was away and asked for autonomous work; every decision is that document's ★ RECOMMENDED option. Overruling one means editing both files and re-planning.

<domain>
## Phase Boundary

`@openvaa/data` gains `PreferenceOrderQuestion` (`QUESTION_TYPE.PreferenceOrder` = `'preferenceOrder'`, answer `Array<Id>`), whose answers validate, format and match as `research/MATCHING.md` specifies; `@openvaa/matching` gains an example ranked question and the MATCH-04 filter fix; the frontend's party imputation gains a Borda branch. Requirements DATA-01..03, MATCH-01..05. Storage, the database and the provider lift of bounds are Phase 212; the input component and its dispatch are Phase 213.

</domain>

<decisions>
## Implementation Decisions

### Factual baseline
- **D-01:** The discussion document's §0 facts 1–5, 11, 14 and 15 are this phase's baseline: `ensureValue` feeds `normalizeValue`; `MultipleChoiceQuestion._ensureValue` is all-or-nothing; `DataRoot.formatAnswer` throws on an unknown branch; `QuestionInput`'s `INPUT_TYPES` is exhaustive; the matching example classes throw on unknown ids; no phase owned the bounds lift (now 212's, D-03); the `data` skill's "not matchable" line is wrong; the baseline full run is `206-full`, 1018/1018 at `d8666e2dd`, recorded in `.planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-13-full-run.md`.

### Answer validity (A1)
- **D-02:** `PreferenceOrderQuestion._ensureValue` checks shape and uniqueness only: the value must be an array of id-like items; ids not among the current choices are dropped and the rest keep their order; a duplicate or malformed item makes the whole value `MISSING_VALUE`; an empty result is `MISSING_VALUE`. The bounds are checked **only** in an `isAnswered` override, never in `_ensureValue` or `normalizeValue`.

### Bounds (A2, A3)
- **D-03:** New `variants/preferenceOrderQuestion.type.ts` with top-level optional `min`/`max` on the question data (the `NumberQuestionData` pattern). Storage (`custom_data.min/max`) and the Supabase provider lift are Phase 212's — this phase does not touch the provider.
- **D-04:** The constructor throws `DataProvisionError` only for bounds no ranking could meet: a non-integer, a value below 1, or `min > max`. Bounds above n are clamped to n. The class exposes getters for the effective min, the effective max and whether a complete ranking is required. Effective bounds: neither set → exactly n (min = max = n); otherwise `[min ?? 1, max ?? n]`, clamped to n. A complete ranking is required when the effective min equals n. The rule is also exported from `@openvaa/data` as a pure function of `(choiceCount, min?, max?)` named `getEffectiveRankingBounds(choiceCount, min?, max?)`, returning `{ min, max }` that the class getters call, so Phase 213's input and Phase 212's dev-seed use the same rule without a copy.

### Type guards and formatting (A4, A10)
- **D-05:** `isMultipleChoiceQuestion` stays categorical-only. The new class joins `isChoiceQuestion`; a new `isPreferenceOrderQuestion` guard is exported. Negative control: a `typeGuards` test asserting `isMultipleChoiceQuestion(ranking) === false`, seen failing against a widened guard.
- **D-06:** `DataRoot.formatAnswer` gets a ranking branch that sends the choice labels, in rank order, through the existing array (`multipleTextAnswer`) formatter, so separators and mapping options keep working. No numbering, no "not ranked" text (Phase 215's display lists unranked choices).

### Keeping the frontend compiling (A5)
- **D-07:** `QuestionInput.svelte`'s `INPUT_TYPES` maps `preferenceOrder` to `undefined`, and a question type with no input renders the existing unsupported-question message (`error.unsupportedQuestion`). Phase 213 replaces this mapping. Never map it to `'select-multiple'` and never silence the key with a cast.

### The encoding helper (A6)
- **D-08:** One helper in `packages/core/src/matching/preferenceOrder.ts`, exported from the core barrel, owns the whole contract: given the choice ids in `question.choices` order and a ranking, it returns one coordinate per pair (i < j, row-major) — `COORDINATE.Max` if the first choice is ranked above the second (a ranked choice is above every unranked one), `COORDINATE.Min` for the reverse, `COORDINATE.Neutral` when neither is ranked; for n = 2 it returns a single scalar; for a missing value or `[]` it returns all-missing. A companion function gives the dimension count: 1 for n = 2, otherwise n(n−1)/2. Both the data class and the matching example delegate to it in one line each. (This differs from research §6.2 only in `[]` → missing rather than Neutral.)

### Matching example (A7)
- **D-09:** `packages/matching/src/question/rankedPreferenceQuestion.ts` exports `RankedPreferenceQuestion` beside `CategoricalQuestion` and `OrdinalQuestion`, using the core helper; the README's "example ranked preference question" item is fulfilled by it.

### MATCH-04 (A8)
- **D-10:** The reference filter in `packages/matching/src/algorithms/matchingAlgorithm.ts` drops a question whose voter answer normalises to all-missing; it keeps the throw for a partly missing vector and the "Reference has no answers matching the questions" throw when nothing remains. Errors thrown by `normalizeValue` still propagate. Negative controls, each red before the change: in the matching package, a `[]` ranking plus one Likert answer, and a `[]`-only voter asserting the "Reference has no answers" message; in the frontend, one unit test that runs a real `@openvaa/data` multiple-choice `[]` answer and a stale-id answer through `MatchingAlgorithm`.

### Borda (A9)
- **D-11:** Bucket-average Borda in a pure `apps/frontend/src/lib/utils/matching/borda.ts` (with tests, beside `median.ts`/`mode.ts`), called from a new ranking branch of `imputeParentAnswers.ts`: unranked choices share the mean of the remaining positions; every non-empty child ranking counts; the output lists choices by score, ties broken by choice order, truncated to the effective max, so it always satisfies the bounds.

### Skills and docs (A11)
- **D-12:** This phase corrects the skill and README listings its code makes wrong — question-type lists, subdimension shapes, file lists, the wrong "not matchable" line in `.claude/skills/data/object-model.md`, the `packages/matching/README.md` future-developments item — in the same commits as the code. Explanatory text (the encoding, partial rankings, the top-k range) is Phase 216's (DEV-03).

### Plan split (A12)
- **D-13:** Four plans in three waves: 01 the core helper and its tests (wave 1); 02 the data class, type file, guards, `formatAnswer`, `testData.ts` and D-07's placeholder, with a targeted run of the Contestant App projects that render `QuestionInput` (wave 2); 03 the matching example, the worked-number, exhaustive-property, weighting and SubMatch tests, and the D-10 filter (wave 2); 04 Borda, the real-class MATCH-04 frontend test, D-12's listings, and the phase's closing full run (wave 3).

### Clarifications from research (2026-12-09)
- **D-14:** The class's bound getters are named `effectiveMin`, `effectiveMax` and `requiresCompleteRanking` (Phases 212 and 213 read these names). `CompatibleQuestionVariants<'multipleText'>` in `packages/data/src/utils/formatAnswer.type.ts` is widened so D-06 typechecks. `QuestionVariant` and `QuestionVariantData` in `variants.ts` gain new entries (only `QUESTION_VARIANT` has a commented stub).
- **D-15:** D-07 also needs `QuestionInput.svelte` to guard its markup on a defined input type (it calls `type.startsWith`/`endsWith`) and render the unsupported-question message through the existing `ErrorMessage` and component-context translation, and its `isChoiceQuestion` branch must not catch the new type before the guard.
- **D-16 (amends D-12, D-13):** Each plan fixes the listings its own code makes wrong, in its own commits: the `data` skill and data README in plan 02, the `matching` skill and `packages/matching/README.md` in plan 03. The real-class MATCH-04 frontend test (D-10) is written in plan 03, before the filter change, so it is seen red; plan 04 keeps Borda and the closing full run.
- **D-17:** Targeted E2E runs: plan 02 runs `contestant-journey`, `contestant-a11y-scan` and `perm-candidate-editing` (which pulls its chain); plan 03 runs `voter-journey`. Plans 02 and 03 run in parallel but share one Supabase stack, so their E2E runs are made one after the other, never at the same time. The closing full run is expected at 1018/1018 (no test changes since `206-full`).

### Claude's Discretion
- Exact file names inside the new test files, helper parameter names, and internal structure of the Borda scorer, as long as D-08–D-11's contracts hold.

</decisions>

<specifics>
## Specific Ideas

- Worked numbers the tests must reproduce (research §6.4, Manhattan): voter A>B>C>D vs B>A>C>D = 0.1667; vs C>D>A>B = 0.6667; vs D>C>B>A = 1.0; vs top-2 A>B = 0.0833; a Likert question plus the ranking = 0.2083 (0.1944 with the ranking weighted 2); a category holding only the ranking gives one SubMatch of 0.1667. Exhaustive Kendall equality at n = 4 and penalty-½ equality over every top-k at n = 5.
- Coordinates are ±0.5 (`COORDINATE.Max`/`Min`), never ±1 or 0/1 — ±1 trips `assertDistance`.

</specifics>

<canonical_refs>
## Canonical References

- `.planning/workstreams/preference-order/research/MATCHING.md` — the encoding, the partial-ranking rule, the worked numbers (§6.4) and the prohibitions (§7)
- `.planning/workstreams/preference-order/REQUIREMENTS.md` — DATA-01..03, MATCH-01..05
- `.planning/workstreams/preference-order/ROADMAP.md` § Phase 211 and § Standing rules
- `.planning/workstreams/preference-order/v2.19-211-213-DISCUSSION-POINTS.md` — §0 baseline and §A decisions
- `.claude/skills/data/` and `.claude/skills/matching/` — object model, algorithm reference, extension patterns (and their same-commit listing rule)
- `CLAUDE.md` — E2E hard rule (targeted runs per plan, one full run at the phase end), comment hygiene

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `packages/core/src/matching/distance.ts` — `COORDINATE`, `normalizeCoordinate` (helper precedent); `missingValue.ts` — `MISSING_VALUE`
- `packages/data/src/objects/questions/base/multipleChoiceQuestion.ts`, `choiceQuestion.ts` (`_ensureChoice` returns missing on unknown id) — base classes
- `packages/data/src/objects/questions/variants/numberQuestion.ts` + `.type.ts` — the top-level min/max and constructor-throw precedent
- `apps/frontend/src/lib/utils/matching/median.ts`, `mode.ts` — the helper-with-tests pattern for Borda

### Established Patterns
- Stubs to uncomment together: `questionTypes.ts:36`, `answer.type.ts:32`, `variants.ts` (QUESTION_VARIANT, QuestionVariant, QuestionVariantData)
- Registration: `objectTypes.ts`, `internal.ts`, `index.ts`, `typeGuards.ts`, `testUtils/testData.ts` (the variant test requires a question of every variant)
- `distance()` already splits a question's weight across its subdimensions; nothing in `space/`, `distance/`, `missingValue/`, `match/` changes

### Integration Points
- `apps/frontend/src/lib/components/input/QuestionInput.svelte` (`INPUT_TYPES`) — D-07 only
- `apps/frontend/src/lib/utils/matching/imputeParentAnswers.ts` — the Borda branch (its TODO)
- `packages/matching/src/algorithms/matchingAlgorithm.ts` — the reference filter

</code_context>

<deferred>
## Deferred Ideas

- Storage of bounds and the provider lift → Phase 212
- The ranking input and the `QuestionInput`/`OpinionQuestionInput` dispatch → Phase 213
- `countAnswers` counting a non-null answer that normalises to missing → Phase 215 (voter flow)
- Explanatory docs and the top-k weight advice → Phase 216
- Per-subdimension weights (top-weighting) → Future Requirements

</deferred>

---

*Phase: 211-ranking-answers-in-the-data-model-and-matching*
*Context gathered: 2026-12-09*
