# `@openvaa/matching`: Matching algorithms for candidates and other entities

The module provides a generic implementation for matching algorithms used in VAAs.

In order to use the algorithms provided, the target entities and questions must fulfil certain requirements defined in the `@openvaa/core` module:

- [`HasAnswers`](/packages/core/src/matching/hasAnswers.type.ts)
- [`MatchableQuestion`](/packages/core/src/matching/matchableQuestion.type.ts)

## Features

- Supports any type of question
  - Sample implementations provided for ordinal questions (including Likert questions of any scale), categorical questions and preference-order questions ([`PreferenceOrderQuestion`](./src/question/preferenceOrderQuestion.ts)), complete or partial
  - For custom question implementations, the only requirement is that answers to can be represented as positions in uni- or multidimensional space
- Manhattan, directional and Euclidean distance metrics
- Assign arbitrary weights to questions
- Computing matches for subgroups of questions, such as for specific themes
- Ordering questions by how much entities differ on them or how far they are from the voter

See also [Future developments](#future-developments)

## Dependencies

`@openvaa/core`: Definitions related to matching space distances, matchable questions and entities having answers to these are shared between this and other `vaa` modules.

## Developing

The module uses [`tsup`](https://tsup.egoist.dev/) for building ESM output with automatic import resolution.

## Quick start

1. Create question objects that implement [`MatchableQuestion`](/packages/core/src/matching/matchableQuestion.type.ts)
2. Create candidate objects and a voter that implement [`HasAnswers`](/packages/core/src/matching/hasAnswers.type.ts). With regard to the matching algorithm, there’s no difference between the voter and candidates
3. Instantiate a [`MatchingAlgorithm`](./src/algorithms/matchingAlgorithm.ts) with suitable options
4. Call the algorithm’s [`match`](./src/algorithms/matchingAlgorithm.ts) method with an object holding the `questions` to match for, the `reference` (the voter), the `targets` (the candidates) and optional [`MatchingOptions`](./src/algorithms/matchingAlgorithm.type.ts) as `options`. The algorithm returns an array of [`Match`](./src/match/match.ts) objects for each candidate ordered by ascending distance
   1. The `Match` objects contain a reference to the `target` they match
   2. You can get submatches for question categories by supplying `questionGroups` in the options. These are objects implementing [`MatchableQuestionGroup`](./src/question/matchableQuestionGroup.ts). The submatches are contained in the [`subMatches`](./src/match/subMatch.ts) array of the [`Match`](./src/match/match.ts) objects
   3. You can weight the questions by supplying `questionWeights` in the options. The weights apply to the overall match and to every question group’s submatch
   4. Only those questions that the voter has answered will be considered in the matching

```ts
import { DISTANCE_METRIC, MatchingAlgorithm, MISSING_VALUE_METHOD } from '@openvaa/matching';

const algorithm = new MatchingAlgorithm({
  distanceMetric: DISTANCE_METRIC.Manhattan,
  missingValueOptions: { method: MISSING_VALUE_METHOD.RelativeMaximum }
});
const matches = algorithm.match({ questions, reference: voter, targets: candidates });
for (const { target, score } of matches) console.info(`${target.id}: ${score} %`);
```

## Trying it out

See [`examples/example.ts`](./examples/example.ts).

Run with `tsx examples/example.ts`.

## Principles

At first glance, it may well seem that the algorithm module is overly complicated for such a simple task as Manhattan matching. This would be true if we were to limit ourselves to using just that algorithm. However, the purpose of the module is to provide a very flexible framework for implementing different matching algorithms.

To that end, the module is built following these principles:

1. Enable mixing of different kinds of questions
2. Provide flexible methods of dealing with missing values
3. Do not expect answers to questions to be inherently numeric
4. Prefer reliability even at the cost of performance
5. Prefer verbosity if it can help avoid confusion

## Paradigm

The general operational paradigm of the algorithm is to treat the voter and the candidate as positions in a multidimensional space. To compute a match we measure the distance between the two in that space and return a value, which is normalized so that it represents the fraction of the maximum possible distance in that space, i.e. 0–100 %.

### Process

The process of computing a match goes roughly as follows. (This is a simplified example that does not use subcategory matching or question weighting.)

1. [`MatchingAlgorithm.match()`](./src/algorithms/matchingAlgorithm.ts) is called and passed `questions`, an array of [`MatchableQuestion`](/packages/core/src/matching/matchableQuestion.type.ts)[^1], a `reference` (usually the voter) and a `targets` array (usually the candidates or parties), which we’ll refer to as entities below. All of these must implement the [`HasAnswers`](/packages/core/src/matching/hasAnswers.type.ts) interface. [Options](./src/algorithms/matchingAlgorithm.type.ts) may also be provided.
2. The `reference` is queried for the questions they have answered by calling the [`answers`](/packages/core/src/matching/hasAnswers.type.ts) getter. The questions they have not answered, whose answer normalises to any missing coordinate or whose optional `isMatchable` is `false`, are removed from matching (the exported [`hasMatchableAnswer`](./src/algorithms/matchingAlgorithm.ts) predicate). If no questions remain, an error will be thrown.
3. Before using the actual answers, we create the [`MatchingSpace`](./src/space/matchingSpace.ts) in which we position the entities. Usually this is simply a space with `N` dimensions of equal weight, where `N` is the number of questions.[^2]
4. To place them in the space, we iterate over each entity and over each question.
   - The position is represented by an `N`-length array of numbers ([`Position`](./src/space/position.ts)) with possible subdimensions.
   - We build that get by getting the entity’s answer to each question by querying their [`answers`](/packages/core/src/matching/hasAnswers.type.ts) record with the question [id](/packages/core/src/id/id.type.ts).
   - The values we have are still of an unknown type, so we pass them to the question’s [`normalizeValue(value: unknown)`](/packages/core/src/matching/matchableQuestion.type.ts) method, which returns either a [`CoordinateOrMissing`](/packages/core/src/matching/distance.type.ts) (`number` or `undefined`) or an array of these.[^3]
5. Now that the entities are positioned in a normalized space, we can finally calculate the matches, that is, the normalized distances of the `targets` to the `reference`.
6. To do that, we iterate over each `target` and calculate their distance to the `reference` in each dimension of the [`MatchingSpace`](./src/space/matchingSpace.ts), sum these up and normalise.[^4]
   - Recall that some coordinates of the `targets`’ positions may be `undefined`. To calculate distances between these and the `reference`’s respective coordinates, we need to impute a value in place of the missing one.[^5]
7. Finally, we use the distances to create a [`Match`](./src/match/match.ts) object for each of the `targets`, which includes a reference to the `target` entity and the distance. The [`Match`es](./src/match/match.ts) also contain getters for presenting the distance as, e.g., a percentage score.[^6]
8. The [`Match`es](./src/match/match.ts) are returned and may be passed on to UI components. They are ordered by ascending match distance.

## Ordering questions

Two functions order questions by how far apart the answers to them are. Both return a new array sorted in descending order:

- [`orderByDifference`](./src/order/order.ts)`({ questions, targets, distanceMetric })`: by the mean of the distances between the answers of each pair of targets;
- [`orderByDistance`](./src/order/order.ts)`({ questions, reference, targets, distanceMetric })`: by the mean distance from the reference's answer to those of the targets.

An entity counts for a question only when [`hasMatchableAnswer`](./src/algorithms/matchingAlgorithm.ts) accepts its answer; no missing values are imputed. A question that cannot be measured, because fewer than two targets have answered it, or the reference or every target has not, comes last. Those questions and ties stay in the order given. The measures of a single question are exported as [`measureMeanDifference`](./src/order/measure.ts) and [`measureMeanDistance`](./src/order/measure.ts), which return `undefined` when there is nothing to measure.

## Ranking questions

A ranking (preference order) answer lists choice ids best first and may rank only some of the choices. [`normalizePreferenceOrder`](/packages/core/src/matching/preferenceOrder.ts) from `@openvaa/core` encodes it as one coordinate per pair of choices, the pairs taken `i < j` in the question's choice order:

| Pair `(c_i, c_j)`                              | Coordinate               |
| ---------------------------------------------- | ------------------------ |
| `c_i` ranked above `c_j`, or only `c_i` ranked | `COORDINATE.Max` (+0.5)  |
| `c_j` ranked above `c_i`, or only `c_j` ranked | `COORDINATE.Min` (−0.5)  |
| neither ranked                                 | `COORDINATE.Neutral` (0) |

A question with `n` choices has `n(n−1)/2` subdimensions, or a single one for two choices. A missing or empty ranking gives all-missing coordinates, so an unanswered ranking is imputed like any other question. Unranked pairs are `Neutral`, not missing: a partial answer is a complete answer about the pairs it orders and a tie about the rest, so a partial reference ranking never fails as a partly missing vector and a partial target is never imputed into disagreement.

Under the Manhattan metric the question's distance is then:

- for two complete rankings, the normalised Kendall tau distance: the share of discordant pairs;
- for partial rankings, Fagin's Kendall distance with penalty ½ (`K^(1/2)`), divided by the number of pairs: a pair one side orders and the other leaves tied costs ½.

Under the directional metric, complete rankings give the same distance, and a pair both sides left unranked costs ½. The question weighs as one question whatever its number of pairs.

### Compressed range of top-k rankings

When both sides rank only their top `k` of `n` choices, the largest distance they can reach is below 1:

| `n` | `k = 1` | `k = 2` | `k = 3` | `k = n − 1` |
| --- | ------- | ------- | ------- | ----------- |
| 5   | 0.400   | 0.700   | 0.900   | 1.000       |
| 10  | 0.200   | 0.378   | 0.533   | 1.000       |

For `k = 1` the maximum is `2/n`, the same range as a categorical question with `n` choices. The distance is deliberately not renormalised per question, which would break the reading of distance as a share of the maximum disagreement. The remedy is a larger weight for the question through the `questionWeights` option of [`MatchingAlgorithm.match`](./src/algorithms/matchingAlgorithm.ts), about `n/2` for `k = 1`, as for categorical questions. The OpenVAA Voter App passes the voter’s own weights when a project enables them (`matching.questionWeights`); the application sets no per-question publisher weights.

## Future developments

1. Distances are now measured using combinatios of [`kernels`](./src/distance/metric.ts) and other helper functions. It seems likely that we could simplify all of these to simple distance measurements in a vector space.
2. Implement Manhattan-directional hybrid and Mahalanobis distance metrics.

[^1]: The questions have to implement a [`normalizeValue()`](/packages/core/src/matching/matchableQuestion.type.ts) method, because otherwise we don’t know how to compare the answer values, whose type is unspecified, to each other.

[^2]: Some question types, such as preference-order questions, create multiple subdimensions with a total weight of 1.

[^3]: [`normalizeValue()`](/packages/core/src/matching/matchableQuestion.type.ts) returns an array of numbers if the question is one that creates multiple subdimensions, such as a [`CategoricalQuestion`](./src/question/categoricalQuestion.ts), which encodes its answers with [`normalizeCategorical`](/packages/core/src/matching/categorical.ts) from `@openvaa/core`

[^4]: To be precise, it’s the average weighted by the weights of the dimensions, which may differ from 1 in case of questions creating subdimensions.

[^5]: There are several methods to this, which are defined in the constructor options to the [`MatchingAlgorithm`](./src/algorithms/matchingAlgorithm.ts).

[^6]: And in case of subcategory matching, they also contain [`subMatches`](./src/match/subMatch.ts) for each category.
