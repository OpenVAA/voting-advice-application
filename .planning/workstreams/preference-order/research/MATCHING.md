# Matching for the Preference-Order Question Type

**Milestone:** v2.19 Preference-Order Question Type (workstream `preference-order`)
**Researched:** 2026-12-09
**Scope:** matching only. How a ranking answer (`Array<Id>`) maps into `@openvaa/matching`'s `MatchingSpace`, how partial rankings and missing answers behave, and what changes in `packages/data` and `packages/matching`. The UI (spikes 041–044) and the operator decisions (opinion + info, min/max ranked counts, "Start over") are settled and not revisited.
**Overall confidence:** HIGH for the code claims and the encoding's behaviour (read from source and **executed against the real `packages/matching/src`**); MEDIUM for the literature (verified from full text where marked).

---

## 0. Verdict

**The operator's hypothesis holds, with two corrections and one addition.**

1. **Holds:** one subdimension per unordered pair of choices `{i, j}` (`n·(n−1)/2` of them), Manhattan distance. The per-question distance then **equals the normalised Kendall tau distance** exactly. The question weighs exactly one Likert question **with no change to `MatchingSpace`, `distance()` or the weights**: `distance()` already divides a question's weight across its subdimensions (`subdimWeight`), as it does for categorical questions today.
2. **Correction 1, values:** the coordinates must be `COORDINATE.Max` (+0.5) / `COORDINATE.Min` (−0.5), not ±1 or 0/1. With ±1 the Manhattan kernel returns up to 2, the normalised distance exceeds `COORDINATE.Extent` and `MatchBase`'s `assertDistance` throws (`packages/matching/src/match/matchBase.ts`, `set distance`). `imputeMissingValue` also calls `assertCoordinate` on the reference coordinate (`packages/matching/src/missingValue/impute.ts`).
3. **Correction 2, partial rankings:** a pair where **both items are unranked** must be `COORDINATE.Neutral` (0), **not `MISSING_VALUE`**. With `MISSING_VALUE` the matching run **throws** for a voter with a partial ranking ("Missing coordinates in Positions are not allowed.", reproduced). For a candidate, it imputes **full disagreement** on pairs nobody ordered. With Neutral the encoding computes **Fagin et al.'s K^(p) with p = ½** (the "neutral" Kendall distance for partial rankings) exactly: 0 differences across 15,275 ranking pairs, checked exhaustively at n = 5 including all top-k partials.
4. **Addition:** harden the reference filter in `MatchingAlgorithm.match()` so a reference answer that normalises to all-missing (an empty `[]`, or an id since removed from the question) drops the question instead of crashing the whole run. This latent crash already affects `MultipleChoiceCategoricalQuestion` today.

**The directional metric needs no special handling.** On ±0.5 coordinates its kernel equals the absolute kernel, so for complete rankings Directional = Manhattan (verified exhaustively). It differs only on pairs left unranked by both sides, where it charges ½: its documented "neutral means unsure" semantics.

**Positional (footrule) encoding rejected.** Under the existing normalisation, a fully reversed ranking can only reach a distance of about 0.56–0.67 (n = 10 … 4), so the question silently weighs less than a Likert question. It is not more explainable, and it is no more sensitive to the top of the list.

---

## 1. How the code represents subdimensions and weighting today

All claims below come from reading the files cited. Where marked "executed", the probe ran the real source with `tsx`.

### 1.1 The contract: `MatchableQuestion`

`packages/core/src/matching/matchableQuestion.type.ts`:

- `normalizedDimensions?: number`: "Set this to more than 1 for questions, **such as preference order**, that produce multidimensional normalized values." It must equal the length of the array `normalizeValue` returns.
- `normalizeValue(value: unknown): CoordinateOrMissing | Array<CoordinateOrMissing>`.

The framework was designed for this from the start. `packages/matching/README.md` § Future developments item 2 reads "Provide an example implementation of a ranked preference question, which involves creating `f(n) / (2 * f(n-2))` subdimensions", which is `n(n−1)/2`, the pairwise encoding. Footnote 2 reads "ranked preference questions create multiple subdimensions with a total weight of 1". `MatchingSpace`'s class comment (`packages/matching/src/space/matchingSpace.ts`) also names "preference order questions" as a subdimension user.

`COORDINATE` (`packages/core/src/matching/distance.ts`): `Extent = 1`, `Min = −0.5`, `Max = +0.5`, `Neutral = 0`.

### 1.2 Space and shape

- `MatchingSpace.fromQuestions` (`space/matchingSpace.ts`) sets `shape[i] = q.normalizedDimensions ?? 1` and `weights[i] = questionWeights?.[q.id] ?? 1`. Weights exist **per question only**. A comment says: "weights for subdimensions cannot be supplied."
- `Position` (`space/position.ts`) rejects coordinates whose shape differs from the space's shape. `coordinatesShape` treats a nested array of length `d` as `d` subdimensions.
- `createSubspace` (`space/createSubspace.ts`) builds a SubMatch space by setting the weight of every question outside the group to 0. The shape is unchanged.

### 1.3 Weighting inside `distance()` (the key mechanism)

`packages/matching/src/distance/metric.ts`, `distance()`:

```ts
const weights = space.shape.map((d, i) => {
  let weight = space.weights[i];
  if (d === 1) return weight;
  weight *= subdimWeight(d);           // 1/d (Manhattan, Directional) or 1/√d (Euclidean)
  return Array.from({ length: d }, () => weight);
}).flat();
...
for (let i = 0; i < weights.length; i++) {
  if (isMissingValue(aFlat[i]) || isMissingValue(bFlat[i])) {
    if (!allowMissing) throw new Error('Missing coordinates in Positions are not allowed.');
    continue;                          // dropped from BOTH numerator and denominator
  }
  distances.push(weights[i] * kernel(aFlat[i]!, bFlat[i]!));
  maxima.push(weights[i]);
}
return maximum === 0 ? COORDINATE.Extent / 2 : (COORDINATE.Extent * sum(distances)) / sum(maxima);
```

Consequences for a ranking question with `P = n(n−1)/2` subdimensions:

- Manhattan and Directional give each pair weight `w/P`, so the question's maximum contribution is `w`, the same as a Likert question. Euclidean gives each pair `w/√P`, so the sum of squares again totals `w²`, the same as a Likert question. **No weighting change is needed.**
- A subdimension with a missing coordinate is skipped **and its weight leaves the denominator**. A partly missing vector therefore shrinks the question's effective weight. This is one reason not to use `MISSING_VALUE` for "unknown" pairs (§ 3.2).

### 1.4 Missing values

- **Reference (voter):** `MatchingAlgorithm.match()` (`algorithms/matchingAlgorithm.ts`) keeps a question only if `reference.answers[q.id]?.value` is neither `undefined` nor `MISSING_VALUE`. It **never sets `allowMissingReference`**: `measurementOptions` is `{ metric, missingValueOptions }`. `measureDistance` passes `allowMissing: options.allowMissingReference` (undefined), so **any missing reference coordinate throws** inside `distance()`. The frontend uses `DISTANCE_METRIC.Manhattan` with `MISSING_VALUE_METHOD.RelativeMaximum` (`apps/frontend/src/lib/contexts/voter/voterContext.svelte.ts`) and does not override this.
- **Target (candidate/party):** `imputeMissingPosition` (`missingValue/impute.ts`) replaces each missing coordinate **per flat subdimension**. `Neutral` imputes 0. `RelativeMaximum` imputes the opposite extreme of the reference coordinate; when the reference coordinate is Neutral it uses `bias` (default Positive → Max). If both are missing it imputes Neutral.
- **Latent crash (existing):** the reference filter checks the raw value, so `[]` passes it. `MultipleChoiceCategoricalQuestion._normalizeValue([])` returns all-`MISSING_VALUE` (`packages/data/src/objects/questions/variants/multipleChoiceCategoricalQuestion.ts`), and `distance()` then throws. The same happens when a stored id has been removed from the question: `MultipleChoiceQuestion._ensureValue` → `ensureArray` returns `MISSING_VALUE` for the whole array if any item is invalid (`packages/data/src/utils/ensureValue.ts`). The voter's `answerState.setAnswer(id, [])` stores `[]` verbatim; only `deleteAnswer` (value `undefined`) removes it (`apps/frontend/src/lib/contexts/voter/answerState.svelte.ts`). A ranking question inherits both hazards unless they are guarded (§ 6.3).

### 1.5 How `@openvaa/data` classes implement it

- `Question.normalizeValue(v)` = `this._normalizeValue(this.ensureValue(v))`. The default `normalizedDimensions` is 1 and the default `isMatchable` is false (`packages/data/src/objects/questions/base/question.ts`).
- `SingleChoiceCategoricalQuestion`: n = 2 → one scalar dimension (Min/Max). n > 2 → one-hot, Max for the chosen choice and Min for the others, so the maximum distance in isolation is `2/n` (`variants/singleChoiceCategoricalQuestion.ts`).
- `MultipleChoiceCategoricalQuestion`: one subdimension per choice, Max if selected and Min if not, with no n = 2 shortcut. Missing or `[]` → all `MISSING_VALUE`.
- The matching package carries standalone **example** classes duplicating these (`packages/matching/src/question/ordinalQuestion.ts`, `categoricalQuestion.ts`), used by its tests.
- The stubs for the new type are commented out in `packages/data/src/objects/questions/base/questionTypes.ts` (`MULTIPLE_CHOICE_QUESTION_TYPE.PreferenceOrder`), `base/answer.type.ts` (`Array<Id>`) and `variants/variants.ts`. `packages/app-shared/src/data/extendedData.type.ts` sketches `{ choices, min?, max? }`.

### 1.6 Results and SubMatches

`SubMatch` is **per question category**, not per question (`matchState.svelte.ts` builds `questionGroups` from `questions.map(q => q.category)`). A ranking question contributes to its category's SubMatch exactly as to the total. A per-question explanation ("You: #3") is a display concern, already solved by spike 044's `RankingCompare`.

---

## 2. Pairwise encoding: what each metric computes

### 2.1 Definition

Choices `c_0 … c_{n−1}` in **`question.choices` order** (fixed, the same for every entity). Pairs `(i, j)` with `i < j` in row-major order: `(0,1), (0,2), …, (0,n−1), (1,2), …`. The flat index is `i·n − i(i+1)/2 + (j − i − 1)`. For a ranking `r` (an `Array<Id>`, best first; items not in `r` are *unranked*):

| Case for pair (c_i, c_j) | Coordinate |
|---|---|
| both ranked, `c_i` above `c_j` | `COORDINATE.Max` (+0.5) |
| both ranked, `c_j` above `c_i` | `COORDINATE.Min` (−0.5) |
| only `c_i` ranked (so `c_i` above `c_j`) | `COORDINATE.Max` |
| only `c_j` ranked | `COORDINATE.Min` |
| neither ranked (tied in the bottom bucket) | `COORDINATE.Neutral` (0) |

### 2.2 Manhattan = normalised Kendall tau distance (complete rankings)

For complete rankings every coordinate is ±0.5. The absolute kernel gives `|a − b| ∈ {0, 1}`: 0 when the pair is concordant and 1 when it is discordant. Each pair has weight `w/P`, so the question's weighted distance is `w · D/P`, where `D` is the number of discordant pairs, which is the Kendall tau distance (bubble-sort distance). Divided by the question's maximum `w`, the per-question distance is `D/P ∈ [0, 1]`: 0 for an identical ranking, 1 for an exactly reversed one. The global distance is the weight-averaged mean with Likert questions, as for every other question.

**Executed:** voter `A>B>C>D`, Manhattan. `B>A>C>D` → 0.1667 (1/6). `A>C>B>D` → 0.1667. `C>D>A>B` → 0.6667 (4/6). `D>C>B>A` → 1.0000. All equal `D/6`.

### 2.3 Euclidean

`euclideanSum` is `√Σ(w_k·k_k)²` with pair weight `w/√P`. A question's contribution to the sum of squares is `w²·D/P`, so it behaves like a Likert dimension with `|Δ| = √(D/P)`. That is still monotone in Kendall distance, and it is the Euclidean distance between the pair-sign vectors (∝ √D). It is harsher on small disagreements in isolation. **Executed:** one adjacent swap at n = 4 → 0.4082 (√(1/6)), against 0.1667 under Manhattan. This is the same convention the codebase already applies to categorical subdimensions (`euclideanSubdimWeight`), so no change is needed. Document it.

### 2.4 Directional

`directionalKernel(a, b) = 0.5·Extent − 2(a − 0)(b − 0)/Extent`. On `a, b ∈ {±0.5}`: same sign → 0.5 − 0.5 = 0; opposite sign → 0.5 + 0.5 = 1. This **is** the absolute kernel. **For complete rankings Directional ≡ Manhattan.** Executed: max |difference| = 0 over every complete-vs-complete pair at n = 5.

It differs only where a coordinate is Neutral, which happens only with partial rankings. `kernel(0, x) = 0.5` for any `x`, **including `kernel(0, 0) = 0.5`**. Two respondents who both left C and D unranked are charged ½ on `{C, D}`. Executed: identical top-2 lists `A>B` of 4 items → 0.0833 under Directional (92 %), 0 under Manhattan. This is exactly the metric's documented behaviour ("two identical neutral answers yield 50 %"; see the `DISTANCE_METRIC.Directional` comment in `metric.ts`). It is defensible: "neither of us ranked them" is read as "unsure".

**Verdict:** the directional metric is sensible here and needs no code. Note the behaviour in the class's TSDoc. Do **not** add a ranking-specific metric.

---

## 3. Partial rankings

### 3.1 Literature

- **Fagin, Kumar & Sivakumar (2003), "Comparing top k lists"**, SIAM J. Discrete Math. 17(1):134–160 (verified from the full text). This paper defines K^(p) over the *union* of two top-k lists with four cases. A pair in both lists costs 0 if concordant and 1 if discordant. A pair in one list where only one item appears in the other costs 0 if consistent ("i is ahead of j as far as τ2 is concerned, since i appears in τ2 but j does not") and 1 otherwise. A pair split across the lists costs 1. A pair in one list with neither item in the other costs **p**. "When p = 0, this gives an 'optimistic approach' … When p = 1/2, this gives a 'neutral approach' … we assign a neutral penalty score of 1/2." Proposition 3.4: K_avg = K^(1/2) = K_Haus. In that union-domain setting K_min and K_avg are only near metrics; the footrule with location parameter, F^(ℓ), is a metric (Prop. 3.8).
- **Fagin, Kumar, Mahdian, Sivakumar & Vee (2006), "Comparing partial rankings"**, SIAM J. Discrete Math. 20(3):628–648. This paper works on a **fixed domain** with partial rankings as bucket orders (ties allowed). A top-k list is a bucket order with k singleton buckets followed by one bottom bucket. K^(p) = |discordant pairs| + p·(pairs tied in exactly one of the two); pairs tied in **both** cost 0. The definition is verified as restated in Bansal & Fernández-Baca, "Computing distances between partial rankings". Secondary sources state that K^(p) is a metric for p ∈ [½, 1] and a near metric below ½ (MEDIUM). That K^(1/2) coincides with the paper's "profile" metric K_prof, an L1 distance between pair-profile vectors, is from recollection and not verified against the full text (LOW). Do not cite it as authoritative.
- **Critchlow (1985), *Metric Methods for Analyzing Partially Ranked Data***, Lecture Notes in Statistics 34. Chapter 3 extends the Kendall, Spearman and Hausdorff metrics to "each judge lists his k favourite items out of n". It is the classical source for the top-k-as-coset view (MEDIUM, from the book's abstract and chapter listing).
- **Diaconis & Graham (1977)**, JRSS B: for permutations, `K ≤ F ≤ 2K` (footrule F, Kendall K). The two are equivalent up to a factor of 2 (MEDIUM).

**OpenVAA's setting is the 2006 one:** a fixed domain (the question's choices), and partial answers are top-k bucket orders. The partial input shows an ordered list plus a pool of unranked items, and spike 044's display labels them "Not ranked".

### 3.2 Candidate encodings for "unknown" pairs

| Option | Ranked vs unranked | Unranked vs unranked | What it computes | Problems |
|---|---|---|---|---|
| **A (recommended)** | ranked above (±0.5) | **Neutral 0** | **K^(1/2)/P** under Manhattan, exactly (executed, 0 error over 15,275 pairs incl. all top-k partials at n = 5) | Directional charges ½ for pairs tied by both (§ 2.4), which is documented metric behaviour |
| B | ranked above | `MISSING_VALUE` | — | **Voter: the run throws** (executed: "Missing coordinates in Positions are not allowed."). Candidate: `RelativeMaximum` imputes the opposite of the voter's pair, so full disagreement on pairs the candidate never claimed to order (executed: complete voter vs candidate top-2 `A>B` → 0.1667 instead of 0.0833). Enabling `allowMissingReference` would instead shrink the question's weight (top-3 of 10 keeps only 24/45 of its weight) |
| C | Neutral | Neutral | "Only the explicitly ordered pairs count" | Discards the top-k meaning the UI gives ("the rest are not ranked", so below). An item ranked #1 would say nothing against unranked items |
| D | ranked above | a coordinate `t ≠ 0` | K^(p) with p ≠ ½ | Impossible symmetrically: the linear kernel gives `|t − 0.5| ≠ |t + 0.5|`, so the penalty depends on which way the other side ordered the pair. p = ½ is the only value the coordinate model expresses, and it is the literature's "neutral" choice and inside the metric range |

**Recommendation: Option A.** It needs no new code paths, every coordinate is non-missing for any answered ranking (so imputation never fires inside an answered question), it computes a named and studied distance, and the question's weight stays exactly one.

### 3.3 The partial-ranking rule (normative)

1. **An answered ranking is a top-k bucket order:** the ranked items in order, then every unranked item tied below all of them. This holds whether k < n is allowed by `min`/`max` or happened by data drift, for example a choice added after the candidate answered.
2. Ranking `n − 1` items is identical to ranking all `n`, because the singleton bottom bucket implies the last item. The encoding gives this for free. Test it.
3. **Matching does not enforce `min`/`max`.** Any non-empty valid ranking is encoded. Validity is enforced by the input, the DB validator and `isAnswered`, not by matching.
4. **Empty `[]` = unanswered,** the same as `MultipleChoiceCategoricalQuestion`: all `MISSING_VALUE`.

### 3.4 Unanswered question (whole-question missing)

- **Voter leaves it unanswered:** the question is excluded from the voter's matching (existing behaviour). With the hardening in § 6.3, `[]` or a ranking that has become invalid is excluded as well instead of crashing.
- **Candidate leaves it unanswered:** all P coordinates are `MISSING_VALUE` and are imputed per pair.
  - `Neutral` imputes 0 everywhere: the distance is `0.5 · (#pairs the voter ordered)/P`. That is 0.5 for a complete voter ranking, the same as a Likert question.
  - `RelativeMaximum` (the frontend default) imputes the opposite of every pair the voter ordered (cost 1), and Max for the voter's tied pairs (cost ½; the bias direction makes no difference). That is **1.0** for a complete voter ranking. For a voter top-2 of 4 it is (5·1 + 1·½)/6 = **0.9167**. The imputed vector is not a valid ranking (it may be intransitive), which is harmless: it is just the farthest point.
- Partially missing target vectors **never occur** under Option A, so imputation is effectively per question, like every scalar question.

### 3.5 Known property: top-k answers have a compressed range

When both sides rank only k of n items, the largest achievable K^(1/2) is below 1 (computed by brute force):

| n | k = 1 | k = 2 | k = 3 | k = n−1 |
|---|---|---|---|---|
| 5 | 0.400 | 0.700 | 0.900 | 1.000 |
| 6 | 0.333 | 0.600 | 0.800 | 1.000 |
| 10 | **0.200** | 0.378 | 0.533 | 1.000 |

**For k = 1 the maximum is exactly 2/n: a "pick your favourite" ranking behaves exactly like `SingleChoiceCategoricalQuestion`'s one-hot encoding.** It is the same limited range, and the codebase already documents it in that class's TSDoc along with the weight remedy (`n/2`). This consistency supports Option A. **Do not renormalise per question.** That would break "distance = fraction of the maximum disagreement" and the metric property, and `distance()` has no per-question maximum anyway. Document the property, and leave `questionWeights` as the operator's remedy, as for categorical questions.

A related scale note: between *random* complete rankings, the normalised Kendall distance has mean 0.5 and standard deviation √((2n+5)/(18n(n−1))). That gives 0.245 at n = 4, 0.204 at n = 5 and 0.124 at n = 10, against ≈ 0.30 for |Δ| between random 5-point Likert answers. A long ranking separates entities a little less than a Likert item. This is acceptable and is not a code issue.

---

## 4. Alternatives compared

| | **Pairwise (Kendall), Option A** | Positional / Spearman footrule (one dim per item = its rank) | n separate "rank as ordinal score" questions |
|---|---|---|---|
| Subdimensions | n(n−1)/2 (n = 10 → 45; n = 15 → 105) | n | n separate dimensions |
| Full reversal (complete) | **1.0** | **0.667 / 0.6 / 0.556 at n = 4 / 5 / 10** (executed): max footrule ≈ n²/2 against the normaliser n(n−1) | same as positional, per item |
| Weight of the question | exactly 1 | 1 nominally, but range-compressed for **complete** rankings, uncorrectable inside `normalizeValue` (coordinates cannot exceed ±0.5) | **n** (the ranking outweighs everything): wrong |
| Partial rankings | K^(1/2) exactly, no special case | needs a location parameter for unranked items (average of the remaining positions, Fagin 2003 F^(ℓ)), so another arbitrary choice | same as positional |
| Top sensitivity | none (a swap at #1–#2 costs the same as at #9–#10) | none (also uniform; K ≤ F ≤ 2K) | none |
| Directional metric | ≡ Manhattan on complete rankings, interpretable | rank coordinates near the middle are read as "unsure": meaningless for ranks | same |
| Explainability | "you agree on 39 of 45 pairwise comparisons": exact, countable | "your ranks differ by 1.4 places on average" | per-item rows |
| Cost per target | 45 kernel evaluations at n = 10, trivial (2,000 candidates → 90k additions per run) | 10 | 10 |

**Executed comparison (voter `A>B>C>D`, Manhattan):** pairwise and positional agree on single swaps (0.1667) and on `C>D>A>B` (0.6667), but the reversal `D>C>B>A` is **1.0 pairwise against 0.667 positional**. An unanswered candidate under `RelativeMaximum` is 1.0 pairwise against 0.833 positional.

**Top sensitivity is not available in either encoding with the current framework.** Position-weighted Kendall (Kumar & Vassilvitskii 2010, "Generalized distances between rankings", WWW 2010) would need **per-subdimension weights**. `MatchingSpace.weights` is per question, and `distance()` applies one uniform `subdimWeight(d)` per dimension. Encoding weights into coordinate magnitudes would make a pair's coordinate depend on each entity's own ranks and break symmetry. **For v1 the operator's lever for "the top matters" is `max` (top-k):** with top-3, the bottom order is never asked. Record weighted Kendall as a possible future extension that requires a `MatchingSpace` change (per-subdimension weights).

---

## 5. Weighting

- **One ranking question counts as one question with no change.** `MatchingSpace.fromQuestions` gives it weight `questionWeights[id] ?? 1`, and `distance()` splits it over P pairs (`1/P` for Manhattan and Directional, `1/√P` for Euclidean). Executed: Likert (voter 5/5, candidate 4/5) plus ranking (one discordant pair of 6) → (0.25 + 1/6)/2 = **0.2083** under Manhattan. With `questionWeights: { r: 2 }` it is (0.25 + 2·1/6)/3 = **0.1944**.
- **`MatchableQuestionGroup`, `MatchingOptions`, `createSubspace`, `SubMatch`: no change.** A category SubMatch containing only the ranking question equals `K^(1/2)/P` for that question.
- Do not inflate the default weight. Consistency with categorical questions argues for leaving the range-compression remedy to `questionWeights` (§ 3.5).

---

## 6. Recommendation: what to build

### 6.1 Encoding (normative)

- `normalizedDimensions = n(n−1)/2` for n ≥ 3. **For n = 2 return a single scalar coordinate** (`normalizedDimensions = 1`), mirroring `SingleChoiceCategoricalQuestion`'s binary shortcut. A 2-choice ranking is a binary choice.
- Pair order: row-major `(i, j)`, `i < j`, over `question.choices` order. Coordinates per § 2.1. Unranked–unranked pairs are `COORDINATE.Neutral`.
- `MISSING_VALUE`, `[]` or an invalid value → an array of P `MISSING_VALUE` (a scalar for n = 2).
- Metric behaviour: no new metric. Manhattan = Kendall/K^(1/2). Euclidean = √(K/P) per question. Directional = Manhattan on complete rankings, with ½ for pairs both sides left unranked.

### 6.2 One shared helper, in `@openvaa/core`

Both `@openvaa/data` and `@openvaa/matching` depend only on `@openvaa/core`, and `core/src/matching/distance.ts` already hosts `normalizeCoordinate`. Put the encoding in core once rather than duplicating it a third time, as the categorical logic is duplicated today:

```ts
// packages/core/src/matching/preferenceOrder.ts
export function normalizePreferenceOrder({
  choiceIds,
  ranking
}: {
  choiceIds: ReadonlyArray<Id>;
  ranking: ReadonlyArray<Id>;
}): Array<Coordinate> {
  const rank = new Map(ranking.map((id, i) => [id, i]));
  const out = new Array<Coordinate>();
  for (let i = 0; i < choiceIds.length; i++)
    for (let j = i + 1; j < choiceIds.length; j++) {
      const ri = rank.get(choiceIds[i]);
      const rj = rank.get(choiceIds[j]);
      if (ri === undefined && rj === undefined) out.push(COORDINATE.Neutral);
      else if (rj === undefined || (ri !== undefined && ri < rj)) out.push(COORDINATE.Max);
      else out.push(COORDINATE.Min);
    }
  return out;
}
```

The same file can export `preferencePairCount(n)`. An optional `comparePreferenceOrders(a, b) → { concordant, discordant, tiedInOne, total }` would let the entity-detail comparison say "agree on X of Y comparisons" with the same arithmetic as the score. That helper is a differentiator, not required.

### 6.3 Files

**`packages/core`**

| File | New/Mod | Change |
|---|---|---|
| `src/matching/preferenceOrder.ts` | NEW | the helper above (+ pair count) |
| `src/matching/preferenceOrder.test.ts` | NEW | § 6.4 (a) |
| `src/index.ts` | MOD | export it |
| `src/matching/matchableQuestion.type.ts` | MOD (doc) | optional: the comments already name preference order; leave them or point to the helper |

**`packages/data`** (matching-relevant parts only; the input and DB phases add more)

| File | New/Mod | Change |
|---|---|---|
| `src/objects/questions/base/questionTypes.ts` | MOD | uncomment `PreferenceOrder: 'preferenceOrder'` in `MULTIPLE_CHOICE_QUESTION_TYPE` |
| `src/objects/questions/base/answer.type.ts` | MOD | uncomment `[QUESTION_TYPE.PreferenceOrder]: Array<Id>` |
| `src/objects/questions/variants/preferenceOrderQuestion.ts` | NEW | `extends MultipleChoiceQuestion<'preferenceOrder', undefined>`; `isMatchable` → `true`; `ordered` → always `true`; `normalizedDimensions` per § 6.1; `_normalizeValue` → `[]`/missing → all-missing, else `normalizePreferenceOrder({ choiceIds: this.choices.map(c => c.id), ranking: value })`, scalar for n = 2; TSDoc covering K^(1/2), the top-k rule, Directional's ½ and the § 3.5 range note |
| `src/objects/questions/variants/preferenceOrderQuestion.test.ts` | NEW | § 6.4 (b) |
| `src/objects/questions/variants/variants.ts` | MOD | the three maps (class, type, constructor data) |
| `src/core/objectTypes.ts`, `src/internal.ts`, `src/index.ts` | MOD | `OBJECT_TYPE.PreferenceOrderQuestion`, internal load order, export |
| `src/utils/typeGuards.ts` | MOD | `isChoiceQuestion` union; decide whether `isMultipleChoiceQuestion` (today keyed to `MultipleChoiceCategoricalQuestion` only) should include it |
| `src/testUtils/testData.ts` | MOD | one `preferenceOrder` question (the variant tests read it via `getTestData`) |

*Data decision for requirements (affects matching robustness):* the inherited `MultipleChoiceQuestion._ensureValue` makes the **whole** answer `MISSING_VALUE` if any id is unknown, for example a choice deleted after answering. For a ranking, **dropping unknown ids and keeping the rest in order** is truthful (the relative order the respondent gave is unchanged) and avoids an all-missing reference. Duplicates should still give `MISSING_VALUE` (`ensureUnique`). Recommendation: override `_ensureValue` to drop unknown ids. If the operator prefers the inherited behaviour, the § 6.3 matching guard still prevents the crash.

**`packages/matching`**

| File | New/Mod | Change |
|---|---|---|
| `src/question/preferenceOrderQuestion.ts` | NEW | standalone example class (`{ id, values: { id }[] }`, like `CategoricalQuestion`) using the core helper; used by the package's tests and as documentation |
| `src/question/index.ts` | MOD | export it |
| `src/algorithms/matchingAlgorithm.ts` | MOD | **harden the reference filter** (below) |
| `tests/preferenceOrder.test.ts` | NEW | § 6.4 (c) |
| `tests/algorithms.test.ts` | MOD | guard tests § 6.4 (d) |
| `README.md` | MOD | Future developments item 2 is now done; describe the encoding and the partial rule |
| `.claude/skills/matching/algorithm-reference.md`, `extension-patterns.md`, `SKILL.md` | MOD | the question-type list and the subdimension shape statement ("1 for ordinal, N for categorical") gain the ranking case. Required by extension-patterns' own step 8 |
| **No change:** `space/*`, `distance/*`, `missingValue/*`, `match/*`, `question/matchableQuestionGroup.ts`, `algorithms/matchingAlgorithm.type.ts` | — | verified by § 2–§ 5 |

The reference-filter hardening (replaces the raw-value filter in `match()`):

```ts
questions = questions.filter((q) => {
  const v = reference.answers[q.id]?.value;
  if (v === undefined || v === MISSING_VALUE) return false;
  const c = q.normalizeValue(v);
  return Array.isArray(c) ? c.some((x) => !isMissingValue(x)) : !isMissingValue(c);
});
```

This drops a question whose reference answer normalises to all-missing (`[]`, a stale id, an invalid value) instead of throwing. It also fixes the existing `MultipleChoiceCategorical` and stale-Likert-id crash. A *partly* missing reference vector still throws, which is correct because no shipped question produces one.

**Matching-adjacent, outside the packages (name these in requirements so they are not lost):**

- `apps/frontend/src/lib/utils/matching/imputeParentAnswers.ts` already has `// TODO: For preference order questions, use the Borda count`. Without a branch, parties with no own answer get the whole question imputed (`RelativeMaximum` → up to full disagreement). Recommended: a Borda score per item over the children's rankings, with unranked items scoring the average of the remaining positions (the bucket-average convention, consistent with § 3.3). Output the items ordered by score: all of them, or the top `max` if the question caps the count. Ties break by choice order. This is cheap and explainable. A Kemeny aggregate (the true median under Kendall) is NP-hard and not worth it here.
- The voter input must call `deleteAnswer(id)` rather than `setAnswer(id, [])` when a ranking is emptied ("Start over", the last item removed). The guard makes `[]` safe in matching, but `countAnswers` (`contexts/voter/countAnswers.ts`) counts any non-null value, so `[]` would still count toward `minimumAnswers`.

### 6.4 Unit tests that prove it (with expected numbers)

Choices `A, B, C, D` (n = 4, P = 6, pair order AB, AC, AD, BC, BD, CD). Voter `A>B>C>D` unless stated. All numbers below were produced by running the real `MatchingAlgorithm`.

**(a) Core helper**

| ranking | expected coordinates |
|---|---|
| `[A,B,C,D]` | `[+.5, +.5, +.5, +.5, +.5, +.5]` |
| `[D,C,B,A]` | all `−.5` |
| `[B,A]` (top-2) | `[−.5, +.5, +.5, +.5, +.5, 0]` |
| `[D]` (top-1) | `[0, 0, −.5, 0, −.5, −.5]` |
| `[A,B,C]` | equals `[A,B,C,D]` (k = n−1 ≡ complete) |
| `[]` | `[0,0,0,0,0,0]` (helper level; the question class maps `[]` to missing *before* calling it) |
| length | `n(n−1)/2` for n = 3…12 |

**(b) Data class:** `isMatchable === true`. `normalizedDimensions` = 6 for 4 choices and 1 for 2 choices (scalar output, `[A,B]` → `+.5`, `[B,A]` → `−.5`). `normalizeValue(undefined)` and `normalizeValue([])` → six `MISSING_VALUE`. Duplicates → missing. Unknown-id handling per the decision in § 6.3. Output length equals `normalizedDimensions` for every top-k of a 5-choice question.

**(c) Matching** (`tests/preferenceOrder.test.ts`):

| Case | Manhattan | Euclidean | Directional |
|---|---|---|---|
| `B>A>C>D` | 0.1667 | 0.4082 | 0.1667 |
| `A>C>B>D` | 0.1667 | 0.4082 | 0.1667 |
| `C>D>A>B` | 0.6667 | 0.8165 | 0.6667 |
| `D>C>B>A` | **1.0000** | 1.0000 | 1.0000 |
| top-2 `A>B` | 0.0833 | 0.2041 | 0.0833 |
| top-1 `D` | 0.7500 | 0.7906 | 0.7500 |
| unanswered, `Neutral` | 0.5000 | 0.5000 | 0.5000 |
| unanswered, `RelativeMaximum` | 1.0000 | 1.0000 | 1.0000 |

Voter **top-2 `B>A`**: `B>A>C>D` → 0.0833; `A>B` → 0.1667; `A>C>B>D` → 0.4167; `D` → 0.6667; `D>C>B>A` → 0.75; `C>D>A>B` → 0.9167; unanswered → 0.4167 (`Neutral`) / 0.9167 (`RelativeMaximum`). It must **not throw**. The same values hold under Directional except `A>B` → 0.25 and unanswered `Neutral` → 0.5.

Property tests:
- exhaustive n = 4, 24 × 24 complete rankings: Manhattan distance === discordant pairs / 6;
- Directional === Manhattan for complete rankings;
- n = 5, every top-k (k = 1…4) against every top-k: Manhattan === K^(1/2)/10, with an inline reference implementation `|D| + ½·(|R1| + |R2|)`;
- identical top-2 rankings: Manhattan 0, Directional 1/12.

Weighting: Likert(5 vs 4) plus `B>A>C>D` → 0.2083; with `questionWeights: { r: 2 }` → 0.1944.

SubMatch: a group containing only the ranking question → SubMatch distance 0.1667 for `B>A>C>D`.

A range-documentation test (optional): n = 10, two disjoint top-1 answers → 0.2 (= 2/n, the same as a categorical disagreement); disjoint top-3 → 0.5333.

**(d) Guard** (`tests/algorithms.test.ts`): a voter whose ranking answer is `[]`, or whose categorical or Likert answer references an unknown choice, alongside one valid Likert answer. `match()` returns results computed from the Likert question only and does not throw. A voter with only an invalid answer still throws "Reference has no answers matching the questions".

---

## 7. What NOT to do

- **Do not** encode pairs as ±1 or 0/1. It breaks `assertDistance` and `assertCoordinate`.
- **Do not** use `MISSING_VALUE` for pairs both sides left unranked. The voter's run throws, and the candidate is imputed full disagreement on pairs never claimed.
- **Do not** set `allowMissingReference: true` to work around partial rankings. It silently shrinks the ranking's weight and hides genuinely broken data.
- **Do not** model a ranking as n separate questions or ordinal dimensions. It weighs n questions, and full reversal cannot reach 100 %.
- **Do not** add a ranking-specific distance metric or per-question renormalisation. The generic `distance()` already computes Kendall/K^(1/2), and renormalising would diverge from how categorical questions behave.
- **Do not** add top-weighting in v1. It needs per-subdimension weights in `MatchingSpace`, which is a framework change. Use `max` (top-k) instead.
- **Do not** enforce `min`/`max` inside `normalizeValue`. Matching encodes whatever valid ranking exists; validation lives in the input, the DB and `isAnswered`.
- **Do not** derive the pair order from anything but `question.choices` order. It must be identical for every entity at match time. Normalisation happens at match time from the stored `Array<Id>`, so reordering choices later is safe.

---

## 8. Worked example in full (Likert + ranking, frontend defaults)

Questions: Q1 Likert 1–5, R ranking of `A, B, C, D`. Manhattan, `RelativeMaximum`, weights 1.
Voter: Q1 = 5 (→ +0.5), R = `A>B>C>D` (→ six × +0.5).

| Candidate | Q1 coord | R coords | Q1 dist (w 1) | R dist (6 × w 1/6) | Total = Σ/2 | Score |
|---|---|---|---|---|---|---|
| Q1 = 4, R = `B>A>C>D` | +0.25 | −,+,+,+,+,+ | 0.25 | 1 × 1/6 = 0.1667 | **0.2083** | 79 % |
| Q1 = 4, R unanswered | +0.25 | imputed −,−,−,−,−,− | 0.25 | 1.0 | **0.625** | 38 % (`Neutral`: 0.375 → 63 %) |
| Q1 = 1, R = `D>C>B>A` | −0.5 | −,−,−,−,−,− | 1.0 | 1.0 | **1.0** | 0 % |
| Q1 = 5, R = top-2 `A>B` | +0.5 | +,+,+,+,+,0 | 0 | 0.5 × 1/6 = 0.0833 | **0.0417** | 96 % |

---

## 9. Confidence

| Area | Level | Basis |
|---|---|---|
| Current subdimension/weight/missing mechanics | HIGH | read in source; behaviours (throw, weight split, imputation) executed |
| Pairwise = Kendall; Directional ≡ Manhattan on complete rankings; Euclidean = √(K/P) | HIGH | algebra plus exhaustive execution against `packages/matching/src` |
| Neutral-tie encoding = K^(1/2) | HIGH for the equality (executed); MEDIUM for the literature name and definition (Bansal & Fernández-Baca restatement of Fagin et al. 2006, full text read) |
| K^(p) metric for p ∈ [½, 1]; K_prof = K^(1/2) | MEDIUM / LOW | secondary sources / recollection, not read in the 2006 full text |
| Positional range compression | HIGH | executed |
| File list | HIGH for matching and core; MEDIUM for data registration points (found by grep, `internal.ts` ordering not inspected) |

## 10. Open questions for requirements

1. **Unknown ids in a stored ranking:** drop them (recommended) or invalidate the whole answer (inherited)? See § 6.3.
2. **Default weight for top-k questions with small k:** accept the compressed range, consistent with categorical questions (recommended), or advise operators to weight it? This is documentation, not code.
3. **Party imputation (Borda)** in `imputeParentAnswers.ts`: in this milestone's matching phase or a later one? Without it, parties without their own answer are penalised on the question under `RelativeMaximum`.
4. **Pair-agreement helper for the comparison display** ("agree on X of Y"): include it, or leave the display as spike 044 has it?

## Sources

- Code: `packages/core/src/matching/{matchableQuestion.type.ts,distance.ts,missingValue.ts}`; `packages/matching/src/{algorithms/matchingAlgorithm.ts,distance/metric.ts,distance/measure.ts,missingValue/impute.ts,space/*.ts,question/*.ts,match/matchBase.ts}`; `packages/matching/README.md`; `packages/data/src/objects/questions/{base,variants}/*`; `packages/data/src/utils/ensureValue.ts`; `apps/frontend/src/lib/contexts/voter/{voterContext.svelte.ts,matchState.svelte.ts,answerState.svelte.ts,countAnswers.ts}`; `apps/frontend/src/lib/utils/matching/imputeParentAnswers.ts`; `.claude/skills/matching/*`.
- R. Fagin, R. Kumar, D. Sivakumar, "Comparing top k lists", SIAM J. Discrete Math. 17(1):134–160, 2003. Full text: https://www.biz.uiowa.edu/faculty/nstreet/Fagin03.pdf (definitions of K^(p), p = ½ "neutral", Prop. 3.4 read) [MEDIUM, verified]
- R. Fagin, R. Kumar, M. Mahdian, D. Sivakumar, E. Vee, "Comparing partial rankings", SIAM J. Discrete Math. 20(3):628–648, 2006. https://research.ibm.com/publications/comparing-partial-rankings ; https://dblp.dagstuhl.de/rec/journals/siamdm/FaginKMSV06.html [MEDIUM]
- M. S. Bansal, D. Fernández-Baca, "Computing distances between partial rankings" (restates the K^(p) definition on bucket orders): https://compbio.engr.uconn.edu/wp-content/uploads/sites/2447/2018/05/Partial_rankings.pdf [MEDIUM, full text read]
- D. E. Critchlow, *Metric Methods for Analyzing Partially Ranked Data*, Lecture Notes in Statistics 34, Springer, 1985: https://link.springer.com/book/9780387962887 [MEDIUM]
- P. Diaconis, R. L. Graham, "Spearman's footrule as a measure of disarray", JRSS B, 1977; see the weighted generalisation discussion at https://arxiv.org/pdf/1804.05420 [MEDIUM]
- R. Kumar, S. Vassilvitskii, "Generalized distances between rankings", WWW 2010: https://dblp.uni-trier.de/rec/conf/www/KumarV10.html ; https://www.tud.ttu.ee/im/Ants.Torim/www10-metrics.pdf [MEDIUM]
- F. Mendez (2017), the directional metric, as cited in `packages/matching/src/distance/metric.ts`.
