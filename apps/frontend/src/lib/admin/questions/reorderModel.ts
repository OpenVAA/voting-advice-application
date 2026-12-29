import { bySortOrderThenId } from '@openvaa/app-shared';
import { moveItem } from '#lib/utils/moveItem.ts';
import { groupQuestionsByCategory } from './groupQuestions.ts';
import type { AdminQuestionCategoryRow, AdminQuestionRow, QuestionReorderPayload } from '@openvaa/app-shared';
import type { QuestionMove } from '#lib/api/adminWriter.ts';

/**
 * The order the admin's question list is rearranged in: categories, each with its questions. Every move is pure; one that is impossible or changes nothing returns `null`.
 */

/** One category of an arrangement with its questions' ids in order. */
export interface ArrangedCategory {
  id: string;
  questionIds: Array<string>;
}

/** The categories of a project in order, each with its questions in order. */
export interface Arrangement {
  categories: Array<ArrangedCategory>;
}

/**
 * The stored arrangement of a project's categories and questions: both in stored order, `sort_order` with nulls last and then id. A question whose category is not among `categories` is left out.
 * @param categories - The project's categories.
 * @param questions - The project's questions.
 * @returns The arrangement, a category with no questions holding an empty list.
 */
export function arrangementOf(
  categories: ReadonlyArray<AdminQuestionCategoryRow>,
  questions: ReadonlyArray<AdminQuestionRow>
): Arrangement {
  const byCategory = groupQuestionsByCategory(questions);
  return {
    categories: [...categories]
      .sort(bySortOrderThenId)
      .map(({ id }) => ({ id, questionIds: (byCategory.get(id) ?? []).map((question) => question.id) }))
  };
}

/**
 * Move a category to an index among the categories.
 * @param a - The arrangement, not changed.
 * @param id - The category to move.
 * @param toIndex - Its index after the move.
 * @returns The new arrangement, or `null` when the category is absent, the index is out of range or the move changes nothing.
 */
export function moveCategory(a: Arrangement, id: string, toIndex: number): Arrangement | null {
  const categories = moveItem(
    a.categories,
    a.categories.findIndex((c) => c.id === id),
    toIndex
  );
  return categories ? { categories } : null;
}

/**
 * Move questions, next to each other and in the order they are in, to a place among the other questions of a category, their own or another.
 * @param a - The arrangement, not changed.
 * @param ids - The questions to move.
 * @param categoryId - The category to move them to.
 * @param index - Their place among the category's other questions. @default the end
 * @returns The new arrangement, or `null` when the category or every question is absent or the move changes nothing.
 */
export function placeQuestions(
  a: Arrangement,
  ids: ReadonlyArray<string>,
  categoryId: string,
  index = Infinity
): Arrangement | null {
  const moved = a.categories.flatMap(({ questionIds }) => questionIds.filter((id) => ids.includes(id)));
  if (!moved.length || !a.categories.some(({ id }) => id === categoryId)) return null;
  const categories = a.categories.map(({ id, questionIds }) => {
    const others = questionIds.filter((questionId) => !moved.includes(questionId));
    return { id, questionIds: id === categoryId ? others.toSpliced(index, 0, ...moved) : others };
  });
  const isChanged = categories.some(({ questionIds }, at) => `${questionIds}` !== `${a.categories[at].questionIds}`);
  return isChanged ? { categories } : null;
}

/**
 * The questions that an arrangement has in another category than the one they are stored in.
 * @param a - The arrangement.
 * @param questions - The project's questions as stored.
 * @returns Each such question with the category it is stored in.
 */
export function categoryMoves(a: Arrangement, questions: ReadonlyArray<AdminQuestionRow>): Array<QuestionMove> {
  const stored = new Map(questions.map(({ id, category_id }) => [id, category_id]));
  return a.categories.flatMap(({ id: categoryId, questionIds }) =>
    questionIds.flatMap((id) => {
      const from = stored.get(id);
      return from && from !== categoryId ? [{ id, from }] : [];
    })
  );
}

/**
 * The reorder payload of an arrangement: every category in order with its questions' ids in order.
 * @param a - The arrangement.
 * @returns The payload, sharing no array with the arrangement.
 */
export function toReorderPayload(a: Arrangement): QuestionReorderPayload {
  return a.categories.map((c) => ({ category_id: c.id, question_ids: [...c.questionIds] }));
}
