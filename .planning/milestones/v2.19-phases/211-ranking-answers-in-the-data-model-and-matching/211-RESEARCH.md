# Phase 211: Ranking Answers in the Data Model and Matching - Research

**Researched:** 2026-12-09
**Domain:** `@openvaa/core` / `@openvaa/data` / `@openvaa/matching` question-type extension, plus one frontend pure function (Borda) and one frontend placeholder (`QuestionInput`)
**Confidence:** HIGH (every code claim read this session; the encoding's numbers re-executed this session against the real `packages/matching/src` and real `@openvaa/data` classes)

## Summary

The phase adds a new matchable question variant to `@openvaa/data` and puts the pairwise (Kendall / penalty-½) encoding in one `@openvaa/core` helper that the data class and a new matching-package example class both call. The matching package's distance, space, imputation and `SubMatch` code needs no change: `distance()` already splits a question's weight across its subdimensions. This session re-ran the encoding against the real matching source. Every worked number in CONTEXT reproduces: 0.1667, 0.6667, 1.0, 0.0833, 0.2083, 0.1944 and a one-`SubMatch` 0.1667. Two property tests also pass with zero error: an exhaustive n = 4 Kendall comparison, and an every-top-k n = 5 K^(½) comparison over 205 lists and 42,025 pairs. The same probe confirmed that today's `MatchingAlgorithm` throws "Missing coordinates in Positions are not allowed." for a `[]` ranking, for a real `MultipleChoiceCategoricalQuestion` `[]` answer, for a stale multiple-choice id and for a stale Likert id. So every D-10 negative control is red before the change.

The data-side registration is mechanical: 11 source edits across `questionTypes.ts`, `answer.type.ts`, a new `.type.ts` and class, `objectTypes.ts`, `typeGuards.ts`, `variants.ts`, `internal.ts`, `index.ts`, `formatAnswer.type.ts` and `dataRoot.ts`, plus one test question in `testData.ts`. The one non-obvious edit is that `CompatibleQuestionVariants<'multipleText'>` (`formatAnswer.type.ts`) must be widened, or D-06's `multipleTextAnswer` branch does not typecheck. Outside `packages/data`, the only compile break from adding the enum value is `QuestionInput.svelte`'s exhaustive `Record<QuestionType, …>`. `OpinionQuestionInput` already falls through to `error.unsupportedQuestion` for any type its guards do not match, and every other `switch (question.type)` in the tree has a `default`. Dev-seed's exhaustive `never` switches are keyed to the **database** enum, so they break only in Phase 212.

Three findings change how the plans are written: (1) D-12 ("in the same commits as the code") and D-13 ("04 … D-12's listings") disagree on when the skill/README listings change. (2) D-13 puts the real-class MATCH-04 frontend test in plan 04, *after* plan 03 lands the filter, so its required red-first run needs a deliberate revert step. (3) Any targeted run of a `perm-*` project pulls the whole `PERM_CHAIN_ANCHOR` plus every earlier perm entry, close to full-suite time.

**Primary recommendation:** Build the core helper first (`normalizePreferenceOrder` + `preferenceOrderDimensions`, a re-export added to `packages/data/src/internal.ts`). Model `PreferenceOrderQuestion` on `MultipleChoiceQuestion` with `_ensureValue` and `isAnswered` overrides and lazy effective-bound getters. Write the matching tests and the filter change red-first in plan 03. In each plan, edit the skill/README listings that the plan's own code makes wrong.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

### Factual baseline
- **D-01:** The discussion document's §0 facts 1–5, 11, 14 and 15 are this phase's baseline: `ensureValue` feeds `normalizeValue`; `MultipleChoiceQuestion._ensureValue` is all-or-nothing; `DataRoot.formatAnswer` throws on an unknown branch; `QuestionInput`'s `INPUT_TYPES` is exhaustive; the matching example classes throw on unknown ids; no phase owned the bounds lift (now 212's, D-03); the `data` skill's "not matchable" line is wrong; the baseline full run is `206-full`, 1018/1018 at `d8666e2dd`, recorded in `.planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-13-full-run.md`.

### Answer validity (A1)
- **D-02:** `PreferenceOrderQuestion._ensureValue` checks shape and uniqueness only: the value must be an array of id-like items; ids not among the current choices are dropped and the rest keep their order; a duplicate or malformed item makes the whole value `MISSING_VALUE`; an empty result is `MISSING_VALUE`. The bounds are checked **only** in an `isAnswered` override, never in `_ensureValue` or `normalizeValue`.

### Bounds (A2, A3)
- **D-03:** New `variants/preferenceOrderQuestion.type.ts` with top-level optional `min`/`max` on the question data (the `NumberQuestionData` pattern). Storage (`custom_data.min/max`) and the Supabase provider lift are Phase 212's — this phase does not touch the provider.
- **D-04:** The constructor throws `DataProvisionError` only for bounds no ranking could meet: a non-integer, a value below 1, or `min > max`. Bounds above n are clamped to n. The class exposes getters for the effective min, the effective max and whether a complete ranking is required. Effective bounds: neither set → exactly n (min = max = n); otherwise `[min ?? 1, max ?? n]`, clamped to n. A complete ranking is required when the effective min equals n.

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

### Claude's Discretion
- Exact file names inside the new test files, helper parameter names, and internal structure of the Borda scorer, as long as D-08–D-11's contracts hold.

### Deferred Ideas (OUT OF SCOPE)
- Storage of bounds and the provider lift → Phase 212
- The ranking input and the `QuestionInput`/`OpinionQuestionInput` dispatch → Phase 213
- `countAnswers` counting a non-null answer that normalises to missing → Phase 215 (voter flow)
- Explanatory docs and the top-k weight advice → Phase 216
- Per-subdimension weights (top-weighting) → Future Requirements
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| DATA-01 | `PreferenceOrderQuestion` (`QUESTION_TYPE.PreferenceOrder`, answer `Array<Id>`) with choices and optional `min`/`max`; neither set → a valid answer ranks every choice | § Data-model registration (11 edits, each with its verbatim anchor); § Pattern 2 (class skeleton, effective bounds, `isAnswered`) |
| DATA-02 | Valid only if ids are unique choices and the count is within bounds; removed ids dropped, order kept; `[]` unanswered | § Pattern 2 `_ensureValue` (shape and uniqueness) plus the `isAnswered` override (bounds); Pitfalls 3 and 4 |
| DATA-03 | A ranking formats as text (ordered list of labels) | § Pattern 3 (the `formatAnswer` branch plus the required `CompatibleQuestionVariants` widening) |
| MATCH-01 | Pairwise subdimensions through one core helper used by data and matching | § Pattern 1 (helper contract, verified behaviour); § Matching example; a parity test in the Validation map |
| MATCH-02 | Kendall equality for complete rankings, penalty-½ for partial ones, worked numbers | § Verified numbers (executed this session); § Property-test approach |
| MATCH-03 | One question in the overall match and one `SubMatch`; no distance/space/weighting change | Verified 0.2083 / 0.1944 / one SubMatch of 0.1667; the "no change" file list |
| MATCH-04 | All-missing voter answer drops the question instead of throwing (also for multiple choice) | § Pattern 4 (the filter); verified red today for `[]` ranking, MC `[]`, MC stale id and Likert stale id; Pitfall 6 (red-first sequencing in plan 04) |
| MATCH-05 | A party with no ranking gets a Borda ranking from its candidates | § Pattern 5 (`borda.ts` contract, worked outputs, the `imputeParentAnswers` branch shape) |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- **E2E hard rule (cardinal):** no task completes while any E2E test is failing. A test that "did not run" counts as failed, there is no flaky exemption, and a void run (exit 8, `VOID-host-suspend.txt`) is not evidence.
- **Targeted within the phase, one full run at the end (operator ruling 2026-11-09):** each plan makes one-project runs (`tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --project <p>`, one run per project, because the wrapper keeps only its last `--project`). These cover every project whose spec or fixture the plan changes and every project whose tests drive a route or helper the plan's source changes serve, each new or rewritten test red first, then green, after the plan's last code commit. Each plan records its test-count deltas and title pins against the last full run. The final plan makes one full run, judged against `206-full` (1018) plus the summed deltas.
- **Comment hygiene** in `apps/`, `packages/`, `tests/`: no historical narrative, no planning references beyond the bare `see phase N`, nothing addressed to the reviewer, and comments only where the code cannot explain itself. TSDoc is still required on exported symbols. `yarn assert:comment-hygiene` gates the reference forms.
- **Data package conventions** (`Skill("data")`): all intra-package imports go through `../internal`; register a new class in `OBJECT_TYPE`, `ObjectTypeMap` and `typeGuards.ts`; type guards instead of `instanceof`; `MISSING_VALUE` only in `normalizeValue`; tests co-located (`foo.test.ts`) and importing `../internal` plus `testUtils`. In `internal.ts` the type file comes before its class file and base types before dependent ones.
- **Matching package conventions** (`Skill("matching")`): tests live in `packages/matching/tests/` (not co-located) and import `../src/...`; each `src/<module>/index.ts` uses named exports; build a `MatchingSpace` only through `fromQuestions`; `normalizedDimensions` must equal the length `normalizeValue` returns.
- **Both skills' own rule:** "Re-check this skill's own files … and update whatever the extension invalidated, in the same commit" (data `extension-patterns.md` step 9, matching `extension-patterns.md` step 8).
- **TypeScript strictly** (no `any`). **Localization:** this phase adds no user-facing string; D-07 reuses `error.unsupportedQuestion`, which exists in all seven locales.
- **Accessibility:** WCAG 2.1 AA. D-07 renders the existing `ErrorMessage` component.
- **Svelte 5 context rule:** never destructure a reactive accessor. `QuestionInput` reads `t` only, a stable reference.
- **Code review checklist:** `.agents/code-review-checklist.md` applies to every change.
- **Stack sharing / concurrency (memory):** never run scans or builds beside a full E2E run. Plans 02 and 03 run in parallel, so their E2E runs must be serialised on the one local stack.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Pairwise encoding (ranking → coordinates, dimension count) | Shared package `@openvaa/core` | — | Both `data` and `matching` depend only on `core`. One implementation is the MATCH-01 contract. |
| Ranking answer validity (shape, uniqueness, stale-id drop) | Shared package `@openvaa/data` (`_ensureValue`) | — | The single source of answer truth both apps read (`isAnswered`, `ensureAnswer`) |
| Bounds (min/max, effective bounds, `isAnswered`) | `@openvaa/data` | DB (Phase 212 mirrors them) | D-02 / D-04: bounds are a validity rule, never a matching rule |
| Answer formatting | `@openvaa/data` (`DataRoot.formatAnswer`) | Frontend formatter overrides (none for arrays today) | Existing formatter pipeline |
| Distance, weighting, SubMatch | `@openvaa/matching` (unchanged) | — | `distance()` already applies `subdimWeight` |
| All-missing reference filter | `@openvaa/matching` (`MatchingAlgorithm.match`) | — | The voter (reference) side decides which questions match |
| Party imputation (Borda) | Frontend (`apps/frontend/src/lib/utils/matching/`) | — | `imputeParentAnswers` lives there; a pure function |
| Placeholder for the info input | Frontend component (`QuestionInput.svelte`) | — | Keeps the frontend typecheck green until Phase 213 |

## Standard Stack

No new dependencies. All work is in existing workspaces.

| Tool | Version (verified) | Purpose |
|------|--------------------|---------|
| Node | v24.21.0 [VERIFIED: `node --version`] | Runtime |
| Yarn | 4.18.1 [VERIFIED: `yarn --version`] | Workspaces |
| Vitest | catalog `^5.1.1` [VERIFIED: `.yarnrc.yml:14`; run banner `RUN v5.1.1`] | Unit tests in every workspace |
| TypeScript | catalog `^6.0.3` [VERIFIED: `.yarnrc.yml:13`] | `tsc --noEmit` per package; `svelte-check` for the frontend |
| Svelte | catalog `^5.57.1` [VERIFIED: `.yarnrc.yml:33`] | `QuestionInput.svelte` |
| tsup | catalog | Package builds (`build` = `tsup && tsc --emitDeclarationOnly`) |
| Turborepo | root `turbo.json` | `test:unit` dependsOn `build`, `build` dependsOn `^build` [VERIFIED: `turbo.json`] |

**Installation:** none.

## Package Legitimacy Audit

No external packages are installed in this phase. **Packages removed:** none. **Packages flagged:** none.

## Architecture Patterns

### System Architecture Diagram

```
 stored Answer.value (Array<Id>)            question.choices order (fixed per question)
            │                                            │
            ▼                                            │
 PreferenceOrderQuestion.ensureValue ──(drops stale ids, │
   (shape + uniqueness; [] → MISSING)   dup → MISSING)   │
            │                                            │
     ┌──────┴───────────────┬───────────────────────┐    │
     ▼                      ▼                       ▼    ▼
 isAnswered            formatAnswer           _normalizeValue ──► @openvaa/core normalizePreferenceOrder
 (+ effective           (labels in rank order        │              (pairs i<j row-major: ±0.5 / 0;
  min/max check)         → multipleTextAnswer)       │               n=2 → scalar; missing → all-missing)
     │                                               ▼
     ▼                                     MatchingAlgorithm.match
 contestant progress /                       ├─ reference filter (NEW: drop if normalises all-missing)
 voter hide-if-missing                       ├─ MatchingSpace.fromQuestions (shape = normalizedDimensions)
                                             ├─ impute target missing (per flat subdimension)
                                             └─ distance(): weight/P per pair ─► Match (+ SubMatch per category)

 Party without own answer:  children's ensured rankings ──► borda.ts (bucket average)
                             ──► top effectiveMax choices ──► MatchingProxy answer ──► MatchingAlgorithm
```

### Recommended file layout (new files marked NEW)

```
packages/core/src/
├── index.ts                                   # + export * from './matching/preferenceOrder'
└── matching/
    ├── preferenceOrder.ts                     # NEW: normalizePreferenceOrder + preferenceOrderDimensions
    └── preferenceOrder.test.ts                # NEW (core tests are co-located, e.g. distance.test.ts)
packages/data/src/
├── internal.ts                                # + re-export the two core helpers; + 2 variant files
├── index.ts                                   # + PreferenceOrderQuestion, PreferenceOrderQuestionData, isPreferenceOrderQuestion
├── core/objectTypes.ts                        # + OBJECT_TYPE.PreferenceOrderQuestion + ObjectTypeMap entry
├── objects/questions/base/questionTypes.ts    # uncomment PreferenceOrder
├── objects/questions/base/answer.type.ts      # uncomment PreferenceOrder: Array<Id>
├── objects/questions/variants/
│   ├── preferenceOrderQuestion.type.ts        # NEW
│   ├── preferenceOrderQuestion.ts             # NEW
│   ├── preferenceOrderQuestion.test.ts        # NEW
│   └── variants.ts                            # 3 maps
├── root/dataRoot.ts                           # formatAnswer ranking branch
├── root/dataRoot.test.ts                      # + ranking format case
├── testUtils/testData.ts                      # + one preferenceOrder question (+ valid answers)
├── utils/formatAnswer.type.ts                 # widen CompatibleQuestionVariants<'multipleText'>
└── utils/typeGuards.ts (+ .test.ts)           # isChoiceQuestion union, isPreferenceOrderQuestion, negative control
packages/matching/
├── src/algorithms/matchingAlgorithm.ts        # D-10 filter
├── src/question/rankedPreferenceQuestion.ts   # NEW
├── src/question/index.ts                      # + named export
├── tests/rankedPreference.test.ts             # NEW: worked numbers, properties, weighting, SubMatch
├── tests/algorithms.test.ts                   # + D-10 controls
├── tests/question.test.ts                     # + RankedPreferenceQuestion unit cases (optional, may live in the new file)
└── README.md                                  # Future developments item 2 / footnote
apps/frontend/src/lib/
├── components/input/QuestionInput.svelte      # D-07
├── components/input/QuestionInput.svelte.test.ts   # NEW: D-07 proof (renders the message, no checkbox)
└── utils/matching/
    ├── borda.ts / borda.test.ts               # NEW
    ├── index.ts                               # + export * from './borda'
    ├── imputeParentAnswers.ts (+ .test.ts)    # ranking branch
    └── allMissingReference.test.ts            # NEW (name at discretion): real-class MATCH-04 test
```

All "existing" paths above were confirmed with `git ls-files` this session.

### Pattern 1: The core helper (D-08)

**Verified anchors:**
- `COORDINATE` [VERIFIED: packages/core/src/matching/distance.ts:11-20]: `Extent: EXTENT,` `Min: 0 - EXTENT / 2,` `Max: 0 + EXTENT / 2,` `Neutral: 0` with `const EXTENT = 1;` (line 6).
- `MISSING_VALUE` [VERIFIED: packages/core/src/matching/missingValue.ts:4]: `export const MISSING_VALUE = undefined;`
- `MissingValue` [VERIFIED: packages/core/src/matching/missingValue.type.ts]: `export type MissingValue = typeof MISSING_VALUE;`
- `CoordinateOrMissing` [VERIFIED: packages/core/src/matching/distance.type.ts:6]: `export type CoordinateOrMissing = Coordinate | typeof MISSING_VALUE;`
- `Id` [VERIFIED: packages/core/src/id/id.type.ts:5]: `export type Id = string;`
- Barrel [VERIFIED: packages/core/src/index.ts:10-16]: `export * from './matching/distance';` … `export * from './matching/missingValue.type';`. Add `export * from './matching/preferenceOrder';` in alphabetical position (after `matchableQuestion.type`, before `missingValue`).

```ts
// packages/core/src/matching/preferenceOrder.ts  (shape; names are Claude's discretion)
import { COORDINATE } from './distance';
import { MISSING_VALUE } from './missingValue';
import type { Id } from '../id/id.type';
import type { CoordinateOrMissing } from './distance.type';
import type { MissingValue } from './missingValue.type';

/** The number of normalized dimensions a ranking of `choiceCount` choices produces: 1 for two choices, otherwise one per pair. */
export function preferenceOrderDimensions(choiceCount: number): number {
  return choiceCount === 2 ? 1 : (choiceCount * (choiceCount - 1)) / 2;
}

/** Encode a ranking (best first; unlisted choices tie below every listed one) as one coordinate per choice pair. */
export function normalizePreferenceOrder({
  choiceIds,
  ranking
}: {
  choiceIds: ReadonlyArray<Id>;
  ranking: ReadonlyArray<Id> | MissingValue;
}): CoordinateOrMissing | Array<CoordinateOrMissing> {
  const n = choiceIds.length;
  if (ranking === MISSING_VALUE || ranking.length === 0)
    return n === 2 ? MISSING_VALUE : Array.from({ length: preferenceOrderDimensions(n) }, () => MISSING_VALUE);
  const rank = new Map(ranking.map((id, i) => [id, i]));
  const out = new Array<CoordinateOrMissing>();
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const ri = rank.get(choiceIds[i]);
      const rj = rank.get(choiceIds[j]);
      if (ri === undefined && rj === undefined) out.push(COORDINATE.Neutral);
      else if (rj === undefined || (ri !== undefined && ri < rj)) out.push(COORDINATE.Max);
      else out.push(COORDINATE.Min);
    }
  return n === 2 ? out[0] : out;
}
```

**Precondition to document in TSDoc:** ranking ids are unique. A duplicate makes the `Map` keep the last index, which silently changes the encoding. The data class guarantees uniqueness through `_ensureValue`, and the matching example class must validate before delegating (see the matching example below). Ids in `ranking` that are not in `choiceIds` are never looked up, so they are ignored and the relative order of the rest is preserved.

**Behaviour verified this session** [VERIFIED: tsx probe against packages/matching/src]: with this exact function as `normalizeValue`, every distance in § Verified numbers reproduced.

### Pattern 2: `PreferenceOrderQuestion` (D-02, D-03, D-04)

**Base-class facts:**
- `MultipleChoiceQuestion._ensureValue` [VERIFIED: packages/data/src/objects/questions/base/multipleChoiceQuestion.ts:50-54]: `const array = ensureArray(value, (v) => this._ensureChoice(v)); if (isMissingValue(array) || this.allowDuplicates) return array; return ensureUnique(array);`. This is all-or-nothing: one unknown id makes the whole array missing (D-01 fact 2), so the ranking class must override it.
- `allowDuplicates` [VERIFIED: same file :26-28]: `return !this.data.ordered && (this.data.allowDuplicates ?? false);`. `ordered` [:33-35]: `return this.data.ordered ?? false;`. **Override `get ordered(): boolean { return true; }`** so `getChoices(ids)` keeps rank order (`if (!this.ordered) choices.sort(...)`, :46) and duplicates are never allowed.
- `ChoiceQuestion._ensureChoice` [VERIFIED: base/choiceQuestion.ts:59-62]: `const id = ensureString(value); return id && this.getChoice(id) ? id : MISSING_VALUE;`. `getChoice` compares `` `${c.id}` === `${id}` `` (:44).
- `ensureString` [VERIFIED: utils/ensureValue.ts:12-14]: string → itself; number → `` `${value}` ``; otherwise `MISSING_VALUE`.
- Choices are validated in the `ChoiceQuestion` constructor: `validateChoices` requires `items.length < 2 → false` plus unique, non-blank ids [VERIFIED: utils/choice.ts:7-17]. So n ≥ 2 always holds for the data class.
- `Question.ensureValue` returns `MISSING_VALUE` for `value == null`, then calls `_ensureValue` [VERIFIED: base/question.ts:119-122]. `normalizeValue(v)` = `this._normalizeValue(this.ensureValue(v))` [:136-138]. `isAnswered` = `ensureAnswer(answer) !== undefined && !isEmptyAnswer(ensured)` [:109-112].
- The constructor-throw precedent: `NumberQuestion` calls `super(...)` and then `if (this.range === 0) throw new DataProvisionError(...)` [VERIFIED: variants/numberQuestion.ts:30-33].

**Recommended `_ensureValue` (D-02):**
1. `if (!Array.isArray(value)) return MISSING_VALUE;`
2. Map each item through `ensureString`. Any `MISSING_VALUE` item is malformed, so return `MISSING_VALUE` for the whole value.
3. Detect duplicates on the stringified ids **before** dropping unknown ones (`ensureUnique` returns `MISSING_VALUE` on a repeat). A duplicated stale id is still a corrupted value.
4. Drop ids for which `this.getChoice(id)` is undefined, and keep order. Return the canonical choice ids (`this.getChoice(id)!.id`), so a numeric item becomes the choice's string id.
5. `return result.length === 0 ? MISSING_VALUE : result;`

**Effective bounds (D-04), computed lazily from the current `choices.length`** (tests mutate `obj.data.choices` on the shared root, as `multipleChoiceCategoricalQuestion.test.ts:33-38` does, and choices may shrink later):

```ts
get min(): number | null { return this.data.min ?? null; }   // raw, smart default null (NumberQuestion pattern)
get max(): number | null { return this.data.max ?? null; }
get effectiveMin(): number { const n = this.choices.length; if (this.min == null && this.max == null) return n; return Math.min(this.min ?? 1, n); }
get effectiveMax(): number { const n = this.choices.length; if (this.min == null && this.max == null) return n; return Math.min(this.max ?? n, n); }
get requiresCompleteRanking(): boolean { return this.effectiveMin === this.choices.length; }
isAnswered(answer?: Answer<unknown> | null): boolean {
  const ensured = this.ensureAnswer(answer);           // stale ids dropped first; [] → undefined
  if (ensured == null || !Array.isArray(ensured.value)) return false;
  const count = ensured.value.length;
  return count >= this.effectiveMin && count <= this.effectiveMax;
}
```

The constructor throws `DataProvisionError` when a set bound is not an integer (`!Number.isInteger`), is below 1, or when both are set and `min > max` (raw values). It never throws for bounds above n. The getter names (`effectiveMin`, `effectiveMax`, `requiresCompleteRanking`) are a recommendation [ASSUMED]. Phases 212, 213 and the Borda branch all read them, so plan 02 must pin them.

**Matching interface:** `get isMatchable() { return true; }`; `get normalizedDimensions() { return preferenceOrderDimensions(this.choices.length); }`; `_normalizeValue(value)` → `normalizePreferenceOrder({ choiceIds: this.choices.map((c) => c.id), ranking: value })`. Never check bounds here (research §7; D-02).

**Data type file** (the `NumberQuestionData` pattern [VERIFIED: variants/numberQuestion.type.ts:3, :37-41] `min?: number | null;` `max?: number | null;`):
`export interface PreferenceOrderQuestionData extends MultipleChoiceQuestionData<typeof QUESTION_TYPE.PreferenceOrder, undefined> { min?: number | null; max?: number | null; }`.
`MultipleChoiceQuestionData`'s `TValue` defaults to `number` [VERIFIED: base/multipleChoiceQuestion.type.ts:3-6], so pass `undefined` explicitly, as `MultipleChoiceCategoricalQuestion` does (`MultipleChoiceQuestion<typeof QUESTION_TYPE.MultipleChoiceCategorical, undefined>`, variants/multipleChoiceCategoricalQuestion.ts:28-31).

### Data-model registration: exact anchors (all read this session)

| # | File | Current text (verbatim) | Change |
|---|------|-------------------------|--------|
| 1 | `objects/questions/base/questionTypes.ts:34-37` | `MultipleChoiceCategorical: 'multipleChoiceCategorical'` / `// PreferenceOrder: 'preferenceOrder', // TODO: Implement` | uncomment, giving `PreferenceOrder: 'preferenceOrder'`. `CHOICE_QUESTION_TYPE`/`QUESTION_TYPE` spread it automatically |
| 2 | `objects/questions/base/answer.type.ts:31-32` | `[QUESTION_TYPE.MultipleChoiceCategorical]: Array<Id>;` / `// [QUESTION_TYPE.PreferenceOrder]: Array<Id>; // TODO: Implement` | uncomment |
| 3 | `core/objectTypes.ts:42` (and `:75`) | `MultipleChoiceCategoricalQuestion: 'multipleChoiceCategoricalQuestion',` | add `PreferenceOrderQuestion: 'preferenceOrderQuestion',` alphabetically after `OrganizationNomination` (the object is alphabetical), plus an `ObjectTypeMap` entry and the type import |
| 4 | `utils/typeGuards.ts:40-56` | `isChoiceQuestion(...): obj is MultipleChoiceCategoricalQuestion \| SingleChoiceCategoricalQuestion \| SingleChoiceOrdinalQuestion` and `isMultipleChoiceQuestion(obj): obj is MultipleChoiceCategoricalQuestion { … === OBJECT_TYPE.MultipleChoiceCategoricalQuestion }` | widen `isChoiceQuestion` (type plus condition); leave `isMultipleChoiceQuestion` untouched; add `isPreferenceOrderQuestion` |
| 5 | `objects/questions/variants/variants.ts:56-57` | `[QUESTION_TYPE.MultipleChoiceCategorical]: MultipleChoiceCategoricalQuestion` / `// [QUESTION_TYPE.PreferenceOrder]: PreferenceOrderQuestion, // TODO: Implement` | uncomment in `QUESTION_VARIANT`; **also add** entries to `QuestionVariant` (:70-80) and `QuestionVariantData` (:90-100), which have no commented stubs (CONTEXT's "stubs to uncomment together" overstates this: only `QUESTION_VARIANT` has one) |
| 6 | `internal.ts:19` | `export { isValidId, isMissingValue, isEmptyValue, MISSING_VALUE, normalizeCoordinate, COORDINATE } from '@openvaa/core';` | add `normalizePreferenceOrder, preferenceOrderDimensions`. Add `export * from './objects/questions/variants/preferenceOrderQuestion.type';` then `.../preferenceOrderQuestion';` after `numberQuestion` (:72-73) and before `singleChoiceCategoricalQuestion` (:74) |
| 7 | `index.ts` | type block (`NumberQuestionData,` …), class block (`NumberQuestion,` …), guard block (`isNumberQuestion,` …) | add `PreferenceOrderQuestionData`, `PreferenceOrderQuestion`, `isPreferenceOrderQuestion` |
| 8 | `utils/formatAnswer.type.ts:59-65` | `: TType extends typeof QUESTION_TYPE.MultipleText ? MultipleChoiceCategoricalQuestion : never);` | widen to `MultipleChoiceCategoricalQuestion \| PreferenceOrderQuestion` (**not in CONTEXT's list; required for D-06 to typecheck**) |
| 9 | `root/dataRoot.ts:845-860` | `if (isMultipleChoiceQuestion(question)) // The array may be empty … return this.formatters.multipleTextAnswer({ locale, question, value: (answer as Answer<Array<Id>>).value!.map((id) => question.getChoice(id)!.label), ...multipleAnswerArgs });` and later `default: throw new DataTypeError(\`Unsupported question type: ${type}\`);` (:882-883) | add a sibling `if (isPreferenceOrderQuestion(question))` branch before the simple-type switch (Pattern 3) |
| 10 | `testUtils/testData.ts:381-409` | the `question-7a` `MultipleChoiceCategorical` block | add one `QUESTION_TYPE.PreferenceOrder` question (see Pitfall 5 for its answers) |
| 11 | `objects/questions/variants/variants.test.ts:10` | `if (seen.size !== Object.keys(QUESTION_VARIANT).length) throw new Error('Test setup error: Test data does not contain all question variants. …')` | no edit: it enforces #10 |

### Pattern 3: `formatAnswer` branch (D-06)

```ts
// root/dataRoot.ts, beside the isMultipleChoiceQuestion branch
if (isPreferenceOrderQuestion(question))
  return this.formatters.multipleTextAnswer({
    locale,
    question,
    value: question.getChoices((answer as Answer<Array<Id>>).value!).map((c) => c.label),
    ...multipleAnswerArgs
  });
```

`getChoices` drops unknown ids and, with `ordered === true`, keeps rank order [VERIFIED: base/multipleChoiceQuestion.ts:42-48]. That avoids the `getChoice(id)!` crash on an un-ensured value passed straight to `root.formatAnswer`. The default formatter joins with `', '` and trims each item [VERIFIED: utils/formatAnswer.ts:65-77: `value.length === 0 ? empty : value.map((v) => map(v.trim())).join(separator)`]. The frontend overrides only `booleanAnswer` and `missingAnswer` [VERIFIED: apps/frontend/src/lib/contexts/data/dataContext.svelte.ts:84-85], so the ranking prints `"Label 3, Label 1, Label 2"` in the app. Test pattern: `root/dataRoot.test.ts:162-183` ("Should format multiple choice answer correctly", which constructs the question with `root` and `categoryId: 'X'`).

### Pattern 4: MATCH-04 reference filter (D-10)

Current code [VERIFIED: packages/matching/src/algorithms/matchingAlgorithm.ts:67-72]:
```ts
// Filter questions so that only those that the reference has answers for are included
questions = questions.filter((q) => {
  const v = reference.answers[q.id]?.value;
  return v !== undefined && v !== MISSING_VALUE;
});
if (questions.length === 0) throw new Error('Reference has no answers matching the questions');
```
Replacement (research §6.3; add `isMissingValue` to the `@openvaa/core` import on line 1):
```ts
questions = questions.filter((q) => {
  const v = reference.answers[q.id]?.value;
  if (v === undefined || v === MISSING_VALUE) return false;
  const c = q.normalizeValue(v);
  return Array.isArray(c) ? c.some((x) => !isMissingValue(x)) : !isMissingValue(c);
});
```
A partly missing vector is kept, so it still throws later in `distance()` ("Missing coordinates in Positions are not allowed."). A `normalizeValue` throw propagates. Pin both with tests: a `MockQuestion`-style question returning `[Max, MISSING_VALUE]` must still throw, and a `RankedPreferenceQuestion`/`CategoricalQuestion` given an unknown id must still throw.

### Pattern 5: Borda (D-11) and the `imputeParentAnswers` branch

**Scoring (bucket average):** for n choices and a child ranking of length k, the item at 0-based position p scores `n − 1 − p`. Each unranked item scores the mean of the remaining positions, `(n − 1 − k) / 2`. Every ranking contributes the same total `n(n−1)/2`, so each child counts equally. Sort the choices by total score descending, break ties by `question.choices` index ascending, and slice to `effectiveMax`. The output length is always `effectiveMax`, which lies in `[effectiveMin, effectiveMax]`, so the result always satisfies the bounds. Use a `Map<Id, number>`, not an object, for the scores, because choice ids are data (see Security).

**Worked outputs (executed this session with the sketch above)** [VERIFIED: tsx probe], choices `A,B,C,D`:
| Child rankings | effectiveMax | Output |
|---|---|---|
| `A>B>C>D`, `B>A>C>D`, `D` | 4 | `A>B>C>D` (A and B tie on 6 and break by choice order; C and D tie on 3) |
| same | 2 | `A>B` |
| `C`, `C>B` | 4 | `C>B>A>D` |
| `D>B` (one child) | 4 | `D>B>A>C` |

**Branch shape:** the current `imputeParentAnswers` [VERIFIED: apps/frontend/src/lib/utils/matching/imputeParentAnswers.ts:100-117] declares `let value: Id | number | undefined;`, branches on `isObjectType(question, OBJECT_TYPE.SingleChoiceOrdinalQuestion)` / `…SingleChoiceCategoricalQuestion` / `…NumberQuestion`, and ends with `// TODO: For preference order questions, use the Borda count (https://en.wikipedia.org/wiki/Borda_count)`. The changes:
- Widen `value` to `Id | number | Array<Id> | undefined`, and replace the TODO with an `else if (isPreferenceOrderQuestion(question))` branch (or `isObjectType(question, OBJECT_TYPE.PreferenceOrderQuestion)`, matching the neighbours).
- Children's values arrive raw on the proxy path (`proxy.answers[question.id]?.value`, :93) and ensured on the entity path (`c.entity.getAnswer(question)?.value`, :94; `Entity.getAnswer` → `question.ensureAnswer`, packages/data/src/objects/entities/base/entity.ts:96-101). **Run every child value through `question.ensureValue(v)` and keep only arrays**, so stale ids drop and `[]` or malformed values from a raw proxy are skipped.
- Call `borda` only when at least one ranking survives (`median`/`mode` throw on an empty list; follow that convention).
- `MultipleChoiceCategoricalQuestion` has no branch today, and this phase adds none.

Tests: the existing file uses fake `as never` questions carrying `objectType` [VERIFIED: imputeParentAnswers.test.ts:26-43]. The ranking branch calls `ensureValue`, `choices` and `effectiveMax`, so build a **real** `PreferenceOrderQuestion` (`new PreferenceOrderQuestion({ data: {…, categoryId: 'X'}, root: new DataRoot() })`, the `dataRoot.test.ts` pattern) and keep the fake nomination helpers.

### Matching example class (D-09)

Mirror `CategoricalQuestion` [VERIFIED: packages/matching/src/question/categoricalQuestion.ts:17-54]: `readonly id`, `readonly values: ReadonlyArray<{ id: Id }>`, `[key: string]: unknown;`, constructor throws for `values.length < 2`. In `normalizeValue(value: unknown)`:
- `value == null` → helper with `MISSING_VALUE`.
- Not an array of strings → throw.
- An unknown id or a duplicate → throw (consistent with fact 5: `if (choice == null) throw new Error(\`Choice with id ${value} not found in question.\`);`, :49).
- Otherwise call the helper (`[]` → all-missing, via the helper).

`get normalizedDimensions()` → `preferenceOrderDimensions(this.values.length)`. Barrel [VERIFIED: src/question/index.ts]: `export { CategoricalQuestion } from './categoricalQuestion';` … add `export { RankedPreferenceQuestion } from './rankedPreferenceQuestion';`.

### Anti-Patterns to Avoid
- **±1 or 0/1 coordinates:** these trip `assertDistance` and `assertCoordinate` (research §7). Use `COORDINATE.Max/Min/Neutral` only.
- **`MISSING_VALUE` for unranked–unranked pairs:** the voter's run throws, and the candidate is imputed full disagreement.
- **Bounds in `_ensureValue` or `normalizeValue`:** adding one choice would make every stored complete ranking missing.
- **Widening `isMultipleChoiceQuestion`:** the voter's opinion input would render checkboxes (`OpinionQuestionInput.svelte:169`), and the filters package, `QuestionChoices` and the contestant questions page would all change behaviour.
- **Mapping `preferenceOrder` to `'select-multiple'` or casting `INPUT_TYPES`:** forbidden by D-07.
- **A second pairwise loop** anywhere but the core helper: this breaks MATCH-01.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Per-question weight split across pairs | A ranking-specific metric or a per-question renormalisation | Existing `distance()` `subdimWeight` | Already yields Kendall / K^(½) exactly (verified) |
| Unknown-id / duplicate handling | A new array utility | `ensureString`, `ensureUnique`, `getChoice` from `../internal` | Existing semantics (stringified id comparison) |
| Ordered label lookup | `ids.map(getChoice!)` | `MultipleChoiceQuestion.getChoices` with `ordered = true` | Drops unknown ids and keeps order |
| Party aggregate | Kemeny / median ranking | Bucket-average Borda | Kemeny is NP-hard; D-11 locks Borda |
| Answer → text | A numbered formatter | `formatters.multipleTextAnswer` | D-06; separators and `map` keep working |

## Runtime State Inventory

Not a rename/refactor phase. Stored data: none. The DB enum has no `preferenceOrder` until Phase 212, so no stored ranking exists (verified: `packages/dev-seed/src/emitters/answers.ts` switches on `Enums<'question_type'>`, imported from `@openvaa/supabase-types`). Live service config, OS-registered state, secrets, build artifacts: none.

## Common Pitfalls

### Pitfall 1: Data tests see a stale `@openvaa/core`
**What goes wrong:** `packages/data` and `packages/matching` import `@openvaa/core` through its `dist` (package `exports` has only an `import` condition, `./dist/index.js`) [VERIFIED: packages/core/package.json]. A new core export is invisible until core is rebuilt.
**How to avoid:** use `yarn turbo run test:unit --filter=@openvaa/data` (turbo's `test:unit` dependsOn `build`, which dependsOn `^build`), or `yarn build --filter=@openvaa/core` before a bare `vitest`. The frontend resolves all `@openvaa/*` through `dist` as well, so run `yarn build` before frontend tests and `svelte-check`.

### Pitfall 2: `QuestionInput` crashes rather than showing the message
**What goes wrong:** `INPUT_TYPES[question.type]` becomes `undefined`, and `inputProps` calls `type.startsWith('multiple-text')` (QuestionInput.svelte:107) and `type.endsWith('-multilingual')` (:121), which throws.
**How to avoid:** type the record as `Record<QuestionType, InputProps['type'] | undefined>` and make the derivations tolerate `undefined`. Render `{#if type} <Input …/> {:else} <ErrorMessage inline message={t('error.unsupportedQuestion')} /> {/if}`. `QuestionInput` imports neither `ErrorMessage` nor `getComponentContext` today. `Input.svelte` imports them from `#lib/components/errorMessage/index.ts` and `#lib/contexts/component/index.ts` (Input.svelte:97, :100). `isChoiceQuestion(question)` (line 100) becomes true for the ranking question after D-05, so that branch must not run unguarded either.
**Verified anchor** [VERIFIED: apps/frontend/src/lib/components/input/QuestionInput.svelte:46-56]: `const INPUT_TYPES: Record<QuestionType, InputProps['type']> = { [QUESTION_TYPE.Text]: 'text', … [QUESTION_TYPE.MultipleChoiceCategorical]: 'select-multiple', [QUESTION_TYPE.MultipleText]: 'multiple-text' } as const;` and the message key [VERIFIED: apps/frontend/messages/en/error.json:12]: `"unsupportedQuestion": "This question cannot be shown, sorry!",` (present in all seven locales).
**Docs side effect:** `apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/input/QuestionInput/+page.md` is generated from the component's `@component` comment. If plan 02 edits that comment, regenerate it with `yarn docs:components` and format it.

### Pitfall 3: `[]` behaves differently from multiple choice
`MultipleChoiceQuestion.ensureValue([])` returns `[]`. D-02 makes the ranking's `ensureValue([])` return `MISSING_VALUE`, so `ensureAnswer` returns `undefined`, and `getAnswer`, `isAnswered` and `formatAnswer` all treat it as missing. This is intended (DATA-02). Pin it in a test so nobody "aligns" it with multiple choice.

### Pitfall 4: Bounds leak into matching
Matching must encode any non-empty valid ranking, even when it is out of bounds. Pin it with a test: a complete-required question whose answer is a top-2 still normalises to a non-missing vector, and `isAnswered` is false for it.

### Pitfall 5: `testData.ts` answers break `entity.test.ts`
`entity.test.ts:53-57` asserts `getAnswer(q)` is defined whenever the raw value is not `MISSING_VALUE`, for **every** question. A ranking answer of `[]` or one made only of stale ids in `testData.ts` fails this. Give any seeded ranking answers non-empty, valid ids. `variants.test.ts` needs only the question to exist. Put the question in an info category (`questionCategory-1`/`-2`) unless a test needs it matchable from the root; no data test counts questions (verified by grep).

### Pitfall 6: The real-class MATCH-04 frontend test cannot be red in plan 04 by default
D-13 puts the frontend test in plan 04 (wave 3), after plan 03 (wave 2) has landed the filter. A first run of it in plan 04 is green. That run does not count as a negative control (ROADMAP standing rule).
**How to avoid (pick one in planning):** (a) in plan 04, prove red by temporarily reverting the filter hunk, rebuilding `@openvaa/matching`, running the test red, restoring, rebuilding and running green, and record both outputs; or (b) amend the split so plan 03 also adds this frontend test before its filter change. The behaviour the test will see today was verified this session: real `MultipleChoiceCategoricalQuestion` `[]`, a stale multiple-choice id and a stale `SingleChoiceOrdinalQuestion` id, each with one valid Likert answer, all throw "Missing coordinates in Positions are not allowed." [VERIFIED: tsx probe with packages/data/src and packages/matching/src].

### Pitfall 7: Targeted `perm-*` runs pull most of the suite
`PERM_CHAIN_ANCHOR` [VERIFIED: tests/playwright.config.ts:283-302] contains `voter-journey`, `contestant-journey`, `contestant-entity-selection`, … `admin-contestants`, `admin-nomination-review`, … and `contestant-a11y-scan`. Each perm setup waits for the previous entry, so `--project perm-candidate-editing` (the last chain entry, :366) runs the anchor plus the whole chain. The README says the same of `contestant-identity-provider` ("pulls the whole chain transitively and takes full-suite time"). A `206-full` run took 60 min with `E2E_SLOW_HOST=1`.

### Pitfall 8: Parallel plans on one stack
Plans 02 and 03 run in wave 2. Their targeted E2E runs must not overlap: one local Supabase, one dev server port, a strict-port dev server. `flock` is **not** installed on this host [VERIFIED: `command -v flock` printed nothing]; the `flock -o "$HOME/.openvaa-e2e-v2.lock"` wrapper used in 206-13 came from another environment. Serialise the runs by ordering them.

### Pitfall 9: The D-12 / D-13 conflict
D-12 says the listings change "in the same commits as the code", and both skills' own rules say the same. D-13 puts "D-12's listings" in plan 04. **Recommendation:** each plan edits the listings its own code invalidates: core README optional in 01; the data skill and `packages/data/README.md` in 02; the matching skill and `packages/matching/README.md` in 03. Plan 04 then does a read-through check and edits any listing Borda made wrong (none is known). Record this as the reading of D-12 that satisfies both decisions.

## Listings that this phase's code makes wrong (D-12; all read this session)

| File | Verbatim text now wrong | Fix in plan |
|------|-------------------------|-------------|
| `.claude/skills/data/object-model.md:19` | "All 21 concrete types organized by inheritance chain." | 02 (becomes 22; `OBJECT_TYPE` has 21 keys today) |
| `.claude/skills/data/object-model.md:30-42` | tree ends `MultipleChoiceQuestion (abstract)` / `MultipleChoiceCategoricalQuestion ('multipleChoiceCategoricalQuestion')` | 02 (add `PreferenceOrderQuestion ('preferenceOrderQuestion')`) |
| `.claude/skills/data/object-model.md:104` | "**MULTIPLE_CHOICE_QUESTION_TYPE:** MultipleChoiceCategorical" | 02 |
| `.claude/skills/data/object-model.md:108-118` | Matchable list lacks MultipleChoiceCategorical and the new type; "**Not matchable:** Text, Image, MultipleText, MultipleChoiceCategorical (not yet implemented)." and "**Not implemented:** PreferenceOrder (planned, based on MultipleChoiceCategorical)." | 02 |
| `.claude/skills/data/SKILL.md:16` | "…`Nomination` with 21 concrete object types." | 02 |
| `.claude/skills/data/extension-patterns.md` step 5 | "If MultipleChoiceQuestion: add to `isMultipleChoiceQuestion()` condition" | 02 (now false for this type; state that the guard is categorical-only) |
| `packages/data/README.md:63-65` | "`MultipleChoiceCategoricalQuestion` – not matchable yet" / "`PreferenceOrderQuestion` – not implemented at all …" (plus the mermaid class diagram, ~:495-550) | 02 |
| `.claude/skills/matching/SKILL.md:128-130` (Key Source Locations) | lists `OrdinalQuestion` and `CategoricalQuestion` only; "Tests: `packages/matching/tests/` (5 test files + utils.ts)" | 03 |
| `.claude/skills/matching/SKILL.md:153-154` | "Ranked preference question type: creates `f(n)/(2*f(n-2))` subdimensions … (planned, not implemented)" | 03 |
| `.claude/skills/matching/algorithm-reference.md:12, :78` | "(1 for ordinal, N for categorical with N>2 choices)"; "`OrdinalQuestion` contributes `1`, `CategoricalQuestion` with N>2 choices contributes `N`, binary CategoricalQuestion contributes `1`." | 03 |
| `.claude/skills/matching/algorithm-reference.md:163-185` | § Question Types (Matching Side) lists Ordinal and Categorical only (`MatchableQuestionGroup` follows at :186) | 03 |
| `packages/matching/README.md:87` | "2. Provide an example implementation of a ranked preference question, which involves creating `f(n) / (2 * f(n-2))` subdimensions …" | 03 |

Explanatory prose (the encoding, partial rankings, the top-k range) is Phase 216's (D-12). `apps/docs/.../about/features/+page.md:68` ("Preference order (to be added in 0.2 Akita)") is docs-site product text and goes in 216.

## Code Examples

### Verified numbers (executed this session against real `packages/matching/src`)

Choices `A,B,C,D`; voter `A>B>C>D` unless stated. Columns: B>A>C>D, A>C>B>D, C>D>A>B, D>C>B>A, top-2 A>B, top-1 D, unanswered.

```
Manhattan   Neutral 0.1667 0.1667 0.6667 1.0000 0.0833 0.7500 0.5000
Manhattan   RelMax  0.1667 0.1667 0.6667 1.0000 0.0833 0.7500 1.0000
Directional Neutral 0.1667 0.1667 0.6667 1.0000 0.0833 0.7500 0.5000
Euclidean   Neutral 0.4082 0.4082 0.8165 1.0000 0.2041 0.7906 0.5000
voter top-2 B>A, Manhattan RelMax  0.0833 0.4167 0.9167 0.7500 0.1667 0.6667 0.9167
likert(5 vs 4)+ranking(B>A>C>D)           0.2083
same, questionWeights { r: 2 }            0.1944
questionGroups [{ questions: [r] }]       1 SubMatch, 0.1667
[] voter + likert (today)                 throws: Missing coordinates in Positions are not allowed.
[]-only voter (today)                     throws: Missing coordinates in Positions are not allowed.
n=4 exhaustive Kendall   max |Manhattan − D/6| ≈ 0 (rounding only); Directional − Manhattan = 0
n=5 top-k (k=1..4)       205 lists, 42,025 ordered pairs, max |Manhattan − K½/10| = 0
```
[VERIFIED: `node_modules/.bin/tsx` probe; the source is `/private/tmp/claude-501/s/805923645069/scratchpad/probe211.mts`]

Weighting test harness: `OrdinalQuestion.fromLikert({ id: 'l', scale: 5 })` gives ids `choice_1`…`choice_5` [VERIFIED: packages/matching/src/question/ordinalQuestion.ts:58-65: `` id: `choice_${i + 1}` ``]. Voter `choice_5`, candidate `choice_4`. The existing helpers `Candidate`, `createVoter` and `createCandidates` live in `packages/matching/tests/utils.ts` [VERIFIED].

### Property-test approach (plan 03, `packages/matching/tests/rankedPreference.test.ts`)
- Write an inline `permutations()` and an inline reference `kHalf(a, b)`: for each pair, compute the relation in each ranking (+1 if i is above j, −1 if below, 0 if both unranked); add 1 for opposite non-zero relations, ½ when exactly one is 0, and 0 otherwise; divide by P.
- **n = 4:** 24 × 24 complete rankings. Assert `Manhattan === discordant/6` and `Directional === Manhattan`.
- **n = 5:** every top-k list for k = 1..5. That is 5 + 20 + 60 + 120 + 120 = 325 lists. Including k = 5 also exercises "n−1 ≡ n" (research §3.3.2); the 205-list variant (k ≤ 4) was the one executed. One reference against all targets per `match()` call keeps it fast (the 205-list run took well under a second).
- Collect the maximum absolute error and assert it once (`expect(maxErr).toBeLessThan(1e-12)`), plus the list count. This avoids 100k `expect` calls.
- Use `MISSING_VALUE_METHOD.Neutral` (no target ever has missing coordinates here).

### D-10 controls (plan 03, `packages/matching/tests/algorithms.test.ts`)
```ts
// red today, green after: [] ranking + one Likert answer gives the Likert-only distance
// red today ("Missing coordinates…"), green after: []-only voter
expect(() => algorithm.match({ questions: [ranked], reference: voter, targets })).toThrow(
  'Reference has no answers matching the questions'
);
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `PreferenceOrder` commented stubs | First-class variant | This phase | Every exhaustive `Record<QuestionType,…>` must add the key (only `QuestionInput` today) |
| Raw-value reference filter | Normalised-value filter | This phase | Also fixes the multiple-choice `[]` and stale-id crash |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Getter names `effectiveMin` / `effectiveMax` / `requiresCompleteRanking` | Pattern 2 | Phases 212, 213 and Borda read them; renaming later touches three phases |
| A2 | Duplicates are detected before stale ids are dropped | Pattern 2 | A stale duplicate would be accepted as a one-item ranking instead of refused |
| A3 | Malformed means "fails `ensureString`" (non-string, non-number item) | Pattern 2 | Blank-string items are dropped as unknown rather than refusing the value |
| A4 | Borda scores `n−1−p` (vs `n−p`) | Pattern 5 | None for ordering (a constant shift); only the score values in tests change |
| A5 | No CI gate fails on a stale generated component docs page | Pitfall 2 | If one exists, plan 02 must regenerate the docs whenever the `@component` comment changes |
| A6 | Test file names (`rankedPreference.test.ts`, `allMissingReference.test.ts`, `QuestionInput.svelte.test.ts`) | Layout | Cosmetic (Claude's discretion) |

## Open Questions

1. **Which E2E projects does plan 02's targeted run cover?**
   - What we know: `QuestionInput` is rendered only by the contestant profile page [VERIFIED: `git grep QuestionInput` → `routes/contestant/(protected)/…/(nominated)/profile/+page.svelte:438,448,499`]. Specs that drive that page include `contestant-journey`, `contestant-a11y-scan` (`cand-profile` route), `perm-candidate-editing` (`ordered-choices.spec.ts`, `profile-categories.spec.ts`), `perm-organization-editing`, `perm-localisation-positive`, `perm-answers-locked`, `perm-unnominated-entities`, `perm-contestant-nominations`, `contestant-entity-selection`, `admin-contestants`, `admin-nomination-review`.
   - What's unclear: whether a near-full-suite chain run is wanted in plan 02 when plan 04 makes the full run anyway.
   - Recommendation: run `contestant-journey` and `contestant-a11y-scan` (each depends only on base setups), then `perm-candidate-editing`, which transitively runs every project above through the anchor and chain. All three runs are serialised with plan 03's runs.
2. **Does plan 03 need a targeted run?** D-13 names none. CLAUDE.md requires one for every project whose tests drive a route the change serves: the matching filter serves voter results (`voter-journey`; `perm-org-matching` asserts exact scores). Recommendation: one `voter-journey` run in plan 03 (base-only dependency). Leave `perm-org-matching` to plan 04's full run, unless the planner reads the rule strictly.
3. **Expected full-run total:** `tests/` is unchanged since `d8666e2dd` [VERIFIED: `git diff --stat d8666e2dd..HEAD -- tests/` is empty]. If no plan adds an E2E test, the closing run expects **1018/1018** (ROADMAP: "expects no test-count delta").

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node / Yarn / tsx / vitest | all unit work | ✓ | 24.21.0 / 4.18.1 / repo / 5.1.1 | — |
| Docker | E2E (local Supabase) | ✓ | 29.7.2 | — |
| psql | wrapper witness install | ✓ | `/usr/local/opt/postgresql@17/bin/psql` | wrapper falls back to psql in the container |
| python3 | wrapper JWKS server | ✓ | miniconda | — |
| flock | serialising E2E runs | ✗ | — | Order the runs by hand; never overlap plan 02 and plan 03 runs |

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 5.1.1 (every workspace); Playwright through `tests/scripts/e2e-run.sh` |
| Config files | `packages/{core,data,matching}/vitest.config.ts` (empty, project marker); `apps/frontend/vitest.config.ts` (jsdom, `browser` condition, paraglide mocks) |
| Quick run (packages) | `yarn turbo run test:unit --filter=@openvaa/core --filter=@openvaa/data --filter=@openvaa/matching` (about 3 s cached; baseline 8 + 304 + 43 tests, all green [VERIFIED this session]) |
| Quick run (frontend subset) | `yarn build && (cd apps/frontend && npx vitest run src/lib/utils/matching src/lib/components/input/QuestionInput.svelte.test.ts)` (the matching utils subset ran 23 tests in 1.5 s [VERIFIED]) |
| Typecheck | `yarn turbo run typecheck --filter=@openvaa/core --filter=@openvaa/data --filter=@openvaa/matching --filter=@openvaa/frontend` (package `tsconfig`s exclude test files, so vitest does not typecheck tests) |
| Full unit | `yarn test:unit` (needs the local stack running; see memory "Unit gate needs running stack"); the frontend alone is `cd apps/frontend && npx vitest run` (28 s [VERIFIED]) |
| Gates | `yarn assert:comment-hygiene`, `yarn lint:check` (incl. typecheck), `yarn format:check` |
| E2E targeted | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/211-<plan>-<project> --no-db-reset --project <p>` |
| E2E full (plan 04) | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/211-full --no-db-reset` then `node tests/scripts/e2e-evidence.mjs tests/e2e-runs/211-full`; expect 1018 |

### Phase Requirements → Test Map
| Req | Behavior | Type | Command / file | Exists? |
|-----|----------|------|----------------|---------|
| MATCH-01 | Helper vectors (§6.4a), n=2 scalar, `[]`/missing → all-missing, dims for n = 2…12 | unit | `packages/core/src/matching/preferenceOrder.test.ts` | ❌ Wave 0 (plan 01) |
| MATCH-01 | Data class and example class equal the helper's output for every top-k at n=5 (parity) | unit | `preferenceOrderQuestion.test.ts`, `rankedPreference.test.ts` | ❌ |
| DATA-01 | Loads from `testData` into `DataRoot`; `isMatchable`; dims 6 for n=4, 1 for n=2; neither bound → only complete ranking `isAnswered` | unit | `packages/data/src/objects/questions/variants/preferenceOrderQuestion.test.ts`; `variants.test.ts` (guard) | ❌ |
| DATA-01 | Constructor throws on non-integer / <1 / min>max; clamps >n | unit | same | ❌ |
| DATA-01 | `isMultipleChoiceQuestion(ranking) === false` (seen red against a widened guard); `isChoiceQuestion` true; `isPreferenceOrderQuestion` | unit | `packages/data/src/utils/typeGuards.test.ts` | ✅ file exists; cases ❌ |
| DATA-01 | `QuestionInput` shows `error.unsupportedQuestion`, no checkbox (red: throws today) | component | `apps/frontend/src/lib/components/input/QuestionInput.svelte.test.ts` | ❌ |
| DATA-02 | Stale ids dropped, order kept; duplicate / malformed → missing; `[]` → missing; out-of-bounds still normalises; `isAnswered` false out of bounds | unit | `preferenceOrderQuestion.test.ts` | ❌ |
| DATA-03 | `formatAnswer` → labels in rank order, separator/map honoured | unit | `packages/data/src/root/dataRoot.test.ts` | ✅ file; case ❌ |
| MATCH-02 | Worked numbers (Manhattan, plus Euclidean/Directional pins); n=4 exhaustive; n=5 every top-k K^(½) | unit | `packages/matching/tests/rankedPreference.test.ts` | ❌ |
| MATCH-03 | 0.2083, 0.1944 (weight 2), one SubMatch 0.1667; `git diff` shows no change under `space/ distance/ missingValue/ match/` | unit + diff check | same file; `git diff --stat <base>.. -- packages/matching/src/{space,distance,missingValue,match}` empty | ❌ |
| MATCH-04 | `[]` ranking + Likert → Likert-only result; `[]`-only → "Reference has no answers…"; partly missing still throws; `normalizeValue` throw propagates | unit | `packages/matching/tests/algorithms.test.ts` | ✅ file; cases ❌ |
| MATCH-04 | Real data MC `[]` and stale id → results from the other answer | unit | `apps/frontend/src/lib/utils/matching/allMissingReference.test.ts` | ❌ (Pitfall 6 red-first) |
| MATCH-05 | Borda worked outputs, ties by choice order, truncation to effectiveMax, empty children skipped; `imputeParentAnswers` imputes a ranking for an unanswered party, leaves an answered one | unit | `apps/frontend/src/lib/utils/matching/borda.test.ts`, `imputeParentAnswers.test.ts` | ❌ / ✅ file |
| all | No regression in the app | E2E | plan 02 targeted (Open Question 1); plan 04 full run 1018/1018 | ✅ |

### Sampling Rate
- **Per task commit:** the package quick run for the touched package(s), plus `yarn turbo run typecheck --filter=<pkg>`.
- **Per plan close:** package quick run for all three packages, frontend subset, `yarn assert:comment-hygiene`, the plan's targeted E2E.
- **Phase gate:** `yarn test:unit`, `yarn lint:check`, `yarn format:check`, and the full E2E run, green before `/gsd-verify-work`.

### Wave 0 Gaps
- [ ] `packages/core/src/matching/preferenceOrder.test.ts`: MATCH-01
- [ ] `packages/data/src/objects/questions/variants/preferenceOrderQuestion.test.ts`: DATA-01/02
- [ ] `packages/matching/tests/rankedPreference.test.ts`: MATCH-01/02/03
- [ ] `apps/frontend/src/lib/components/input/QuestionInput.svelte.test.ts`: D-07 (mock `#lib/contexts/component/index.ts` as `Input.selectMultiple.svelte.test.ts:15-27` does)
- [ ] `apps/frontend/src/lib/utils/matching/borda.test.ts` and the real-class MATCH-04 test: MATCH-04/05
- No framework installs needed.

## Security Domain

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | — |
| V3 Session Management | no | — |
| V4 Access Control | no | — |
| V5 Input Validation | yes | `PreferenceOrderQuestion._ensureValue` (shape, uniqueness, known ids) on every read of a stored or imported answer; DB-side validation is Phase 212 |
| V6 Cryptography | no | — |

| Pattern | STRIDE | Mitigation |
|---------|--------|-----------|
| A malformed or stale stored answer crashes the voter's results (one bad answer denies everyone's matching) | Denial of service | D-10 filter for the reference; `_ensureValue` for targets (an invalid target value becomes missing and is imputed) |
| A choice id such as `__proto__` used as an object key in scoring | Tampering | Use `Map<Id, number>` in Borda and the helper (the helper already uses `Map`) |
| Unbounded ranking length | Denial of service | `_ensureValue` drops ids outside `choices`, so the length is at most n; encoding cost n(n−1)/2 per entity (research: trivial at n = 10) |

## Sources

### Primary (HIGH confidence)
- Repository source read this session: `packages/core/src/{index.ts,matching/*.ts,id/*.ts}`; `packages/data/src/{internal.ts,index.ts,core/objectTypes.ts,utils/{typeGuards,ensureValue,choice,formatAnswer,formatAnswer.type}.ts,root/dataRoot.ts,objects/questions/{base,variants}/*,testUtils/testData.ts,objects/entities/base/entity.ts}` and their tests; `packages/matching/src/{algorithms/matchingAlgorithm.ts,question/*.ts}`, `packages/matching/tests/{utils,algorithms,question}.test.ts`; `apps/frontend/src/lib/{components/input/QuestionInput.svelte,components/questions/OpinionQuestionInput.svelte,utils/matching/*,contexts/voter/{matchState,voterContext}.svelte.ts,contexts/voter/filters/buildQuestionFilter.ts}`; `tests/playwright.config.ts`; `tests/scripts/e2e-run.sh`; `turbo.json`; `.claude/skills/{data,matching}/*`; `packages/{data,matching}/README.md`
- Executed probes: `/private/tmp/claude-501/s/805923645069/scratchpad/probe211.mts`, `probe211b.mts`
- `.planning/workstreams/preference-order/research/MATCHING.md` (milestone research; its numbers re-confirmed here)
- `.planning/workstreams/contestant-production/phases/206-…/evidence/206-13-full-run.md` (baseline 1018, run command, 60 min)

### Secondary / Tertiary
- None needed. Literature claims (Fagin et al.) are inherited from MATCHING.md at their recorded confidence.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH (no new packages; versions read)
- Architecture / file list: HIGH (every anchor read and quoted)
- Numbers and properties: HIGH (executed this session)
- E2E project scope: MEDIUM (dependency facts verified; the scope choice is a planning judgement)

**Research date:** 2026-12-09
**Valid until:** 2027-01-08 (stable; re-check anchors if `packages/data` changes first)
