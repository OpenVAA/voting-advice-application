---
phase: 211-ranking-answers-in-the-data-model-and-matching
verified: 2026-12-10T08:40:00Z
status: passed
score: 5/5 roadmap success criteria verified (29/29 plan must-have truths)
overrides_applied: 0
---

# Phase 211: Ranking Answers in the Data Model and Matching Verification Report

**Phase Goal:** A ranking answer is a first-class value in the shared packages: it validates, formats and matches as `research/MATCHING.md` specifies, and nothing that matches today breaks on it.
**Verified:** 2026-12-10
**Status:** passed
**Re-verification:** No (initial verification)

## Goal Achievement

### Observable Truths (ROADMAP success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | A `preferenceOrder` question loads into a `DataRoot` as a matchable `PreferenceOrderQuestion` with choices and optional `min`/`max`; with neither bound set only a complete ranking is valid; no type-guard consumer treats it as multiple-choice categorical (DATA-01) | VERIFIED | Spot-check on built `dist`: `provideQuestionData` gives `PreferenceOrderQuestion`, `isMatchable` true, 6 dims for n=4, 1 for n=2; no bounds gives effective [4,4] with `requiresCompleteRanking` true, and a 2-item ranking is not answered; `isMultipleChoiceQuestion` false, `isChoiceQuestion`/`isPreferenceOrderQuestion` true (`typeGuards.ts:41-76`). `OpinionQuestionInput` dispatches on `isMultipleChoiceQuestion` only, and its component test asserts the unsupported message and no checkbox. `QuestionInput` maps `PreferenceOrder: undefined` and renders `ErrorMessage` with `error.unsupportedQuestion`. Invalid bounds (0, 1.5, min>max) throw `DataProvisionError` |
| 2 | Ranking is valid only with unique choice ids within bounds; stale ids are dropped in order; `[]` is unanswered; `formatAnswer` gives labels in rank order (DATA-02, DATA-03) | VERIFIED | `_ensureValue` (`preferenceOrderQuestion.ts`): `ensureArray(ensureString)`, then `ensureUnique`, then the unknown ids are dropped and an empty result is missing. Spot-check: `['X','C','Z','A']` gives `['C','A']`, `['A','A']` and `[]` give missing, and `isAnswered([])` is false. The bounds are checked in `isAnswered` only (max:2 question: 2 ranked true, 3 ranked false). `dataRoot.ts:862-871` sends `getChoices(ranking)` labels through `multipleTextAnswer`, which gave `"Delta, Alpha, Gamma, Beta"`, and `[]` gives the missing-answer text |
| 3 | The data class and the matching example both encode through one `@openvaa/core` helper; unit tests reproduce 0.1667 / 1.0 / 0.0833 plus the exhaustive Kendall (n=4) and penalty-1/2 (n=5, every top-k) properties (MATCH-01, MATCH-02) | VERIFIED | `packages/core/src/matching/preferenceOrder.ts` is exported from the core barrel (`index.ts:17`, and in `dist/index.d.ts`). `PreferenceOrderQuestion._normalizeValue` and `RankedPreferenceQuestion.normalizeValue` both call `normalizePreferenceOrder`, and their dims come from `preferenceOrderDimensions`. `rankedPreference.test.ts` has the worked-number table (0.1667, 0.6667, 1.0, 0.0833), the 24x24 Kendall test and the n=5 penalty-1/2 test. Independent spot-check through the real data class and `MatchingAlgorithm` (Manhattan): 0.1667, 1.0, 0.0833 |
| 4 | Likert plus ranking gives 0.2083 (0.1944 weighted); a ranking-only category gives one SubMatch of 0.1667; distance/space/missingValue/match unchanged; an all-missing voter answer drops the question instead of throwing (MATCH-03, MATCH-04) | VERIFIED | `rankedPreference.test.ts:237-260` asserts 0.2083, 0.1944 and the single SubMatch of 0.1667. `git diff --stat 16519672a HEAD -- packages/matching/src/{space,distance,missingValue,match}` is empty. `matchingAlgorithm.ts` filter keeps a question only if `normalizeValue(v)` has a non-missing coordinate. `algorithms.test.ts` adds 4 cases: the empty ranking is dropped, an empty-only voter gets "Reference has no answers…", a partly missing vector still throws, and `normalizeValue` errors propagate. The frontend `allMissingReference.test.ts` runs real `@openvaa/data` multiple-choice `[]`, a stale MC id and a stale Likert id through `MatchingAlgorithm`. Spot-check: `[]`-only voter gives "Reference has no answers matching the questions" |
| 5 | A party with no ranking of its own is matched on the Borda ranking of its candidates (ties by choice order, capped at `max`), shown by `imputeParentAnswers` unit tests (MATCH-05) | VERIFIED | `borda.ts` is a bucket-average Borda over a `Map`, ties broken by choice index and the output sliced to `maxLength`. `imputeParentAnswers.ts:117-125` has a `PreferenceOrderQuestion` branch that ensures child values, keeps the arrays and calls `borda({ maxLength: question.effectiveMax })`. The old TODO is removed. The `imputeParentAnswers.test.ts` describe block has 8 Borda cases: impute and match against a voter, own ranking kept, skipped missing children, nothing when none survive, a stale id dropped, truncation to effectiveMax, and alliance over org proxies. `borda.test.ts` has 7 cases, including the `__proto__` pin |

**Score:** 5/5 roadmap truths verified. All 29 plan-frontmatter truths (01: 6, 02: 9, 03: 7, 04: 5, with overlap) also check out against code and tests.

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| `packages/core/src/matching/preferenceOrder.ts` (+ test) | VERIFIED | Emits only `COORDINATE.Max/Min/Neutral`. 11 tests pass |
| `packages/core/src/index.ts` | VERIFIED | `export * from './matching/preferenceOrder';` between missingValue.type and pipelines. The plan said "before missingValue", but alphabetical order puts it here, so this is cosmetic only |
| `packages/data/src/objects/questions/variants/preferenceOrderQuestion.ts` / `.type.ts` / `.test.ts` | VERIFIED | Class, `getEffectiveRankingBounds`, `effectiveMin/Max`, `requiresCompleteRanking`. Registered in `variants.ts`, `objectTypes.ts`, `questionTypes.ts`, `answer.type.ts`, `internal.ts`, `index.ts`, `testData.ts` |
| `packages/data/src/utils/typeGuards.ts`, `formatAnswer.type.ts`, `root/dataRoot.ts` | VERIFIED | Guards, widened `CompatibleQuestionVariants<'multipleText'>`, ranking branch in formatAnswer |
| `apps/frontend/src/lib/components/input/QuestionInput.svelte` (+ test), `OpinionQuestionInput.svelte.test.ts` | VERIFIED | Placeholder renders `error.unsupportedQuestion`, with no cast silencing the key |
| `packages/matching/src/question/rankedPreferenceQuestion.ts`, `question/index.ts`, `tests/rankedPreference.test.ts` | VERIFIED | Exported from the question barrel |
| `packages/matching/src/algorithms/matchingAlgorithm.ts` | VERIFIED | `isMissingValue` filter |
| `apps/frontend/src/lib/utils/matching/{borda.ts,borda.test.ts,index.ts,imputeParentAnswers.ts,imputeParentAnswers.test.ts,allMissingReference.test.ts}` | VERIFIED | Barrel exports `./borda` |
| `evidence/211-04-full-run.md` | VERIFIED | Run artifacts were checked independently (below) |
| Skills/READMEs (D-12/D-16) | VERIFIED | The `object-model.md` "Not matchable" line now reads Text, Image, MultipleText. The PreferenceOrder subdimension line and matching skill listings are present. The data README class diagram includes the class |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| core `index.ts` | `preferenceOrder.ts` | barrel export | WIRED |
| `preferenceOrderQuestion.ts` | core helper | `normalizePreferenceOrder(` / `preferenceOrderDimensions` via `internal.ts` | WIRED |
| `variants.ts` | `PreferenceOrderQuestion` | `[QUESTION_TYPE.PreferenceOrder]: PreferenceOrderQuestion` (3 maps) | WIRED |
| `dataRoot.ts` | `multipleTextAnswer` formatter | widened `CompatibleQuestionVariants` | WIRED |
| `QuestionInput.svelte` | `ErrorMessage` | `t('error.unsupportedQuestion')` | WIRED |
| `rankedPreferenceQuestion.ts` | core helper | `normalizePreferenceOrder(` | WIRED |
| `question/index.ts` | `RankedPreferenceQuestion` | named export | WIRED |
| `matchingAlgorithm.ts` | core `isMissingValue` | reference filter | WIRED |
| `imputeParentAnswers.ts` | `borda.ts` | `borda({ choiceIds, rankings, maxLength: question.effectiveMax })` | WIRED |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|----------|------|--------|-----------|--------|
| `imputeParentAnswers` ranking branch | `proxyAnswers[i][q.id]` | child entity/proxy answers through `question.ensureValue` | Yes, the tests match the imputed proxy against a voter | FLOWING |
| `MatchingAlgorithm` reference filter | `q.normalizeValue(v)` | the reference's real answers | Yes | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Core helper tests | `cd packages/core && yarn vitest run` | 4 files, 19 tests passed (11 in preferenceOrder) | PASS |
| Data package tests | `cd packages/data && yarn vitest run` | 49 files, 325 tests passed | PASS |
| Matching package tests | `cd packages/matching && yarn vitest run` | 6 files, 65 tests passed | PASS |
| Frontend targeted tests | `yarn vitest run src/lib/utils/matching QuestionInput.svelte.test.ts OpinionQuestionInput.svelte.test.ts` | 8 files, 46 tests passed | PASS |
| Built-package behaviour (DataRoot load, guards, bounds, ensureValue, formatAnswer, ctor throws, real-class matching distances, `[]`-only voter) | node script against `packages/data/dist` + `packages/matching/dist` | all as specified (see truths 1–4) | PASS |
| Build | `yarn build --filter=@openvaa/data --filter=@openvaa/matching` | 4/4 tasks | PASS |
| Frontend typecheck | `yarn workspace @openvaa/frontend check` | 0 errors, 2 warnings (spike route only, see Info) | PASS (typecheck) |

### Closing full E2E run (checked independently, not re-run)

| Check | Result |
|-------|--------|
| `tests/e2e-runs/211-full/head` | `c858ae1cd…` = last code commit; `git diff --stat c858ae1cd HEAD -- apps packages tests infra` empty; working tree clean in those paths |
| `exit` / `wrapper-exit` | 0 / 0 |
| VOID marker | none (`summary.void` null) |
| `results.json` stats | expected 1018, unexpected 0, flaky 0, skipped 0 |
| Reconciliation | 206-full 1018 + 0 deltas = 1018; matches |

### Probe Execution

Step 7c: SKIPPED. No probes are declared and the phase is not a migration or tooling phase.

### Requirements Coverage

| Requirement | Source Plan | Status | Evidence |
|-------------|-------------|--------|----------|
| DATA-01 | 211-02 | SATISFIED | Truth 1 |
| DATA-02 | 211-02 | SATISFIED | Truth 2 |
| DATA-03 | 211-02 | SATISFIED | Truth 2 (formatAnswer) |
| MATCH-01 | 211-01, 211-02, 211-03 | SATISFIED | Truth 3 |
| MATCH-02 | 211-03 | SATISFIED | Truth 3 |
| MATCH-03 | 211-03 | SATISFIED | Truth 4 |
| MATCH-04 | 211-03 | SATISFIED | Truth 4 |
| MATCH-05 | 211-04 | SATISFIED | Truth 5 |

Every ID in the phase's mapping (REQUIREMENTS.md rows 79–86) is claimed by a plan. There are no orphans.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `packages/data/src/root/dataRoot.ts` | 744 | `TODO: Expand coverage…` | Info | Pre-existing, not introduced by this phase |
| `apps/frontend/src/routes/spike/preference-order/RankingDisplay.svelte` | 2 | mentions `TODO[preferenceOrder]` | Info | Descriptive reference to another file's marker; spike code |
| `apps/frontend/src/routes/spike/preference-order/RankingButtons.svelte` | 59-60 | svelte-check `state_referenced_locally` warnings | Info | Spike route only. Prettier (a5ffa4f35) moved `drag` off the line directly under the `svelte-warning: accepted` comment, so the acceptance comment no longer sits immediately above the warning line. `yarn check` (`--fail-on-warnings`) exits non-zero on this, but it is not in the phase's gate list or CI |

No TBD/FIXME/XXX markers in phase-modified files.

### Advisory review findings (211-REVIEW.md, not must-have failures)

- **WR-01 (needs an operator ruling):** Borda breaks ties by choice order and pads the imputed ranking to `effectiveMax`, which turns pairs the children left tied into strict preferences in matching. This is exactly what D-11 and roadmap SC5 specify ("ties broken by choice order, capped at the question's `max`"), so the must-have is VERIFIED as written. Whether to change the design is for the operator to decide.
- **WR-02:** The inherited `allowDuplicates` reads `data.ordered`, not the overridden `ordered`, so it can report `true`. `_ensureValue` still rejects duplicates, and `formatAnswer` passes ensured values, so no Phase 211 must-have is affected. It is worth fixing before Phases 213/215 call `getChoices` on raw input.
- **WR-03:** The pure `getEffectiveRankingBounds` does not validate, so `(4, 3, 2)` gives `{min:3,max:2}`. The constructor does validate (spot-checked). This matters for Phase 212's dev-seed and provider use.
- **WR-04:** The spike route ships with a literal pageview exception. This is outside the phase goal.

### Human Verification Required

None. The phase is pure logic plus a placeholder message. The placeholder is covered by component tests and by the green targeted and full E2E runs.

### Gaps Summary

No gaps. The core helper, data class, matching example, reference filter and Borda imputation all exist, are substantive and wired, and are proven by passing unit tests. An independent run of the built packages reproduces the worked distances, the validity and bounds rules, the formatting and the all-missing behaviour. The closing full E2E run at the last code commit is green at 1018/1018 with no void marker, so nothing that matched before breaks. WR-01 is a design question for the operator and does not fail a must-have.

---

_Verified: 2026-12-10_
_Verifier: Claude (gsd-verifier)_
