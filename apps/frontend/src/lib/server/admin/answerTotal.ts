import type { AdminQuestionRow } from '@openvaa/app-shared';
import type { AnswerCountsOutcome } from '#lib/api/adminWriter.ts';

/**
 * The number of candidate and organization answers to some questions.
 * @param questions - The questions. One with no count has no answers.
 * @param counts - The answer counts as read.
 * @returns The number, or null when the counts could not be read.
 */
export function answerTotalOf(
  questions: ReadonlyArray<Pick<AdminQuestionRow, 'id'>>,
  counts: AnswerCountsOutcome
): number | null {
  if (counts.type !== 'success') return null;
  let total = 0;
  for (const { id } of questions) {
    const count = counts.counts.get(id);
    total += (count?.candidates ?? 0) + (count?.organizations ?? 0);
  }
  return total;
}
