import { bySortOrderThenId } from '@openvaa/app-shared';
import type { AdminQuestionCategoryRow, AdminQuestionRow } from '@openvaa/app-shared';
import type { QuestionListQuery } from './listQuery.ts';

/**
 * The admin question list as the page renders it: categories in stored order, each with its questions in stored order, narrowed by the list's filters.
 */

/** Whether voters see a question: visible, a draft itself, or published but in a draft category. */
export type EffectiveStatus = 'visible' | 'draft' | 'hiddenByCategory';

/** One category of the list with the questions the filters match, and how many it holds in all. */
export interface QuestionListSection {
  category: AdminQuestionCategoryRow;
  /** The category's questions the filters match, in stored order. */
  questions: Array<AdminQuestionRow>;
  /** Every question in the category, whatever the filters. */
  questionCount: number;
}

/** The list the page renders. */
export interface QuestionList {
  sections: Array<QuestionListSection>;
  /** Every question of the project. */
  total: number;
  /** The questions the filters match. */
  shown: number;
  /** Every category of the project. */
  categoryCount: number;
}

/**
 * Whether voters see a question. A question is public only when neither it nor its category is a draft.
 * @param question - The question's draft flag.
 * @param category - Its category's draft flag.
 * @returns `draft` when the question is a draft, `hiddenByCategory` when only its category is, else `visible`.
 */
export function effectiveStatus(
  question: Pick<AdminQuestionRow, 'draft'>,
  category: Pick<AdminQuestionCategoryRow, 'draft'>
): EffectiveStatus {
  if (question.draft) return 'draft';
  return category.draft ? 'hiddenByCategory' : 'visible';
}

/**
 * Whether a scope list admits a value: a null or empty list means all, as in the `get_questions` scope rule of `505-question-rpcs.sql`.
 * @param list - The election, constituency or entity type list of a category or question.
 * @param value - The value filtered by.
 * @returns `true` when the list is null, empty or contains the value.
 */
export function scopeIncludes(list: ReadonlyArray<string> | null, value: string): boolean {
  return !list?.length || list.includes(value);
}

/**
 * Group, order and filter a project's categories and questions for the list.
 *
 * Categories and questions are in stored order, `sort_order` with nulls last and then id. A question matches an election, constituency or entity type only when both its own scope and its category's admit the value, the scope rule of `get_questions` in `505-question-rpcs.sql`. Status `visible` matches visible questions, `hidden` every question voters do not see, and `draft` every question whose own flag is set. The category-type filter drops categories; under a question-level filter a category with no matching question is dropped too, unless it holds no questions at all.
 * @param input - The project's categories and questions and the list query.
 * @returns The sections to render with the totals the page states.
 */
export function buildQuestionList({
  categories,
  questions,
  query
}: {
  categories: ReadonlyArray<AdminQuestionCategoryRow>;
  questions: ReadonlyArray<AdminQuestionRow>;
  query: QuestionListQuery;
}): QuestionList {
  const byCategory = new Map<string, Array<AdminQuestionRow>>();
  for (const question of [...questions].sort(bySortOrderThenId)) {
    const list = byCategory.get(question.category_id);
    if (list) list.push(question);
    else byCategory.set(question.category_id, [question]);
  }
  const questionFiltered =
    query.election !== null || query.constituency !== null || query.entityType !== null || query.status !== null;

  const sections: Array<QuestionListSection> = [];
  for (const category of [...categories].sort(bySortOrderThenId)) {
    if (query.categoryType && category.category_type !== query.categoryType) continue;
    const all = byCategory.get(category.id) ?? [];
    const matched = all.filter((question) => questionMatches(question, category, query));
    if (questionFiltered && matched.length === 0 && all.length > 0) continue;
    sections.push({ category, questions: matched, questionCount: all.length });
  }
  return {
    sections,
    total: questions.length,
    shown: sections.reduce((sum, { questions }) => sum + questions.length, 0),
    categoryCount: categories.length
  };
}

/** Whether a question passes the question-level filters. */
function questionMatches(
  question: AdminQuestionRow,
  category: AdminQuestionCategoryRow,
  { election, constituency, entityType, status }: QuestionListQuery
): boolean {
  if (election && !(scopeIncludes(question.election_ids, election) && scopeIncludes(category.election_ids, election)))
    return false;
  if (
    constituency &&
    !(scopeIncludes(question.constituency_ids, constituency) && scopeIncludes(category.constituency_ids, constituency))
  )
    return false;
  if (
    entityType &&
    !(scopeIncludes(question.entity_type, entityType) && scopeIncludes(category.entity_type, entityType))
  )
    return false;
  switch (status) {
    case 'visible':
      return effectiveStatus(question, category) === 'visible';
    case 'hidden':
      return effectiveStatus(question, category) !== 'visible';
    case 'draft':
      return question.draft;
    default:
      return true;
  }
}
