import { hasMatchableAnswer } from '@openvaa/matching';
import type { Answers, AnyQuestionVariant } from '@openvaa/data';

/**
 * Count the `questions` whose answer in `answers` takes part in matching, as `hasMatchableAnswer` decides: an answer that normalises to no missing coordinate. Use for checking whether we can compute matches.
 */
export function countAnswers({
  questions,
  answers
}: {
  questions: Array<AnyQuestionVariant>;
  answers: Answers;
}): number {
  return questions.filter((q) => hasMatchableAnswer(q, answers[q.id]?.value)).length;
}
