import { bySortOrderThenId } from '@openvaa/app-shared';
import { effectiveFiltersApplyToIds } from '@openvaa/data';
import type { AdminQuestionCategoryRow, AdminQuestionRow } from '@openvaa/app-shared';
import type { QuestionFilters } from '@openvaa/data';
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

/**
 * Group, order and filter a project's categories and questions for the list.
 *
 * Categories and questions are in stored order, `sort_order` with nulls last and then id. A question matches an election, constituency or entity type only when its effective scope, the intersection of its own and its category's, admits the value, as `effectiveFiltersApplyToIds` of `@openvaa/data` rules for the `get_questions` RPC; so under any of these filters a question whose scope contradicts its category's matches nothing. Status `visible` matches visible questions, `hidden` every question voters do not see, and `draft` every question whose own flag is set. The category-type filter drops categories; under a question-level filter a category with no matching question is dropped too, unless it holds no questions at all.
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
  const byCategory = groupQuestionsByCategory(questions);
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
  if (
    (election || constituency || entityType) &&
    !effectiveFiltersApplyToIds(
      { category: toFilters(category), question: toFilters(question) },
      {
        electionIds: election ?? undefined,
        constituencyIds: constituency ?? undefined,
        entityType: entityType ?? undefined
      }
    )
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

/** The scope columns of a category or question as `@openvaa/data`'s question filters. */
function toFilters({
  election_ids,
  constituency_ids,
  entity_type
}: Pick<AdminQuestionRow, 'election_ids' | 'constituency_ids' | 'entity_type'>): QuestionFilters {
  return { electionIds: election_ids, constituencyIds: constituency_ids, entityType: entity_type };
}
