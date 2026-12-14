import { bySortOrderThenId } from '@openvaa/app-shared';
import type { AdminQuestionCategoryRow, AdminQuestionRow, QuestionReorderPayload } from '@openvaa/app-shared';

/**
 * The order the admin's question list is rearranged in: categories, each with its questions. Every move is pure and stays within one zone, the categories or one category's questions; a move that is impossible or changes nothing returns `null`.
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
  const byCategory = new Map<string, Array<string>>();
  for (const question of [...questions].sort(bySortOrderThenId)) {
    const list = byCategory.get(question.category_id);
    if (list) list.push(question.id);
    else byCategory.set(question.category_id, [question.id]);
  }
  return {
    categories: [...categories].sort(bySortOrderThenId).map(({ id }) => ({ id, questionIds: byCategory.get(id) ?? [] }))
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
  const categories = moveItem(a.categories, (c) => c.id === id, toIndex);
  return categories ? { categories } : null;
}

/**
 * Move a category by a number of positions among the categories.
 * @param a - The arrangement, not changed.
 * @param id - The category to move.
 * @param delta - Positions to move, negative towards the start.
 * @returns The new arrangement, or `null` as {@link moveCategory}.
 */
export function moveCategoryBy(a: Arrangement, id: string, delta: number): Arrangement | null {
  const from = a.categories.findIndex((c) => c.id === id);
  return from < 0 ? null : moveCategory(a, id, from + delta);
}

/**
 * Move a question to an index within its own category.
 * @param a - The arrangement, not changed.
 * @param categoryId - The category holding the question.
 * @param questionId - The question to move.
 * @param toIndex - Its index within the category after the move.
 * @returns The new arrangement, or `null` when the category is absent, the question is not in it, the index is out of range or the move changes nothing.
 */
export function moveQuestion(
  a: Arrangement,
  categoryId: string,
  questionId: string,
  toIndex: number
): Arrangement | null {
  const at = a.categories.findIndex((c) => c.id === categoryId);
  if (at < 0) return null;
  const questionIds = moveItem(a.categories[at].questionIds, (id) => id === questionId, toIndex);
  if (!questionIds) return null;
  const categories = [...a.categories];
  categories[at] = { id: categoryId, questionIds };
  return { categories };
}

/**
 * Move a question by a number of positions within its own category.
 * @param a - The arrangement, not changed.
 * @param categoryId - The category holding the question.
 * @param questionId - The question to move.
 * @param delta - Positions to move, negative towards the start.
 * @returns The new arrangement, or `null` as {@link moveQuestion}.
 */
export function moveQuestionBy(
  a: Arrangement,
  categoryId: string,
  questionId: string,
  delta: number
): Arrangement | null {
  const from = a.categories.find((c) => c.id === categoryId)?.questionIds.indexOf(questionId) ?? -1;
  return from < 0 ? null : moveQuestion(a, categoryId, questionId, from + delta);
}

/**
 * Whether an arrangement is the stored one, so there is no order to save.
 * @param a - The current arrangement.
 * @param stored - The stored arrangement.
 * @returns `true` when the categories and every category's questions are in the same order.
 */
export function isUnchanged(a: Arrangement, stored: Arrangement): boolean {
  return (
    a.categories.length === stored.categories.length &&
    a.categories.every((c, i) => {
      const s = stored.categories[i];
      return (
        c.id === s.id &&
        c.questionIds.length === s.questionIds.length &&
        c.questionIds.every((id, j) => id === s.questionIds[j])
      );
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

/** A copy of `items` with the one `match` finds at `toIndex`, or `null` when none matches, the index is out of range or it is already there. */
function moveItem<TItem>(
  items: ReadonlyArray<TItem>,
  match: (item: TItem) => boolean,
  toIndex: number
): Array<TItem> | null {
  const from = items.findIndex(match);
  if (from < 0 || !Number.isInteger(toIndex) || toIndex < 0 || toIndex >= items.length || toIndex === from) return null;
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(toIndex, 0, item);
  return next;
}
