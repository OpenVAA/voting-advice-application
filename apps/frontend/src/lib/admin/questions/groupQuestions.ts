import { bySortOrderThenId } from '@openvaa/app-shared';
import type { AdminQuestionRow } from '@openvaa/app-shared';

/**
 * A project's questions grouped by category id, each group in stored order, `sort_order` with nulls last and then id.
 * @param questions - The questions to group.
 * @returns The groups by category id; a category with no questions has no entry.
 */
export function groupQuestionsByCategory(
  questions: ReadonlyArray<AdminQuestionRow>
): Map<string, Array<AdminQuestionRow>> {
  const byCategory = new Map<string, Array<AdminQuestionRow>>();
  for (const question of [...questions].sort(bySortOrderThenId)) {
    const list = byCategory.get(question.category_id);
    if (list) list.push(question);
    else byCategory.set(question.category_id, [question]);
  }
  return byCategory;
}
