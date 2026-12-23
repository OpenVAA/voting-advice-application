import { MatchingSpace } from './matchingSpace';
import type { Id, MatchableQuestion } from '@openvaa/core';

/**
 * A utility function to create a subspace for a subset of questions that can be passed to `measureDistance`. The main intended use is in computing submatches for question categories, such as, 'Economy' or 'The Environment'.
 * @param questions - The full set of questions
 * @param subset - The subset of questions for which the subspace is created. The dimensions of the subset's questions keep their base weights and those of the excluded questions have zero weight. Note that if none of the questions overlap, all of the dimensions of the subspace will have zero length.
 * @param questionWeights - Optional base weights by question id, as passed to `MatchingSpace.fromQuestions`. Questions not listed have weight 1.
 */
export function createSubspace({
  questions,
  subset,
  questionWeights
}: {
  questions: ReadonlyArray<MatchableQuestion>;
  subset: ReadonlyArray<MatchableQuestion>;
  questionWeights?: Record<Id, number>;
}): MatchingSpace {
  const subsetIds = new Set(subset.map((q) => q.id));
  return MatchingSpace.fromQuestions({
    questions,
    questionWeights: Object.fromEntries(
      questions.map((q) => [q.id, subsetIds.has(q.id) ? (questionWeights?.[q.id] ?? 1) : 0])
    )
  });
}
