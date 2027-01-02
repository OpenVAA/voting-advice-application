import { effectiveFiltersApplyToIds, intersectFilters, isFilterNoneApplicable } from '@openvaa/data';
import { translate } from '#lib/i18n/index.ts';
import { toSearchKey } from '#lib/utils/text/toSearchKey.ts';
import { QUESTION_LIST_STATUSES } from './listQuery.ts';
import type { AdminQuestionCategoryRow, AdminQuestionRow, ServedEntityType } from '@openvaa/app-shared';
import type { QuestionFilters } from '@openvaa/data';
import type { AnswerTotal } from '#lib/api/adminWriter.ts';
import type { QuestionListQuery, QuestionListSortColumn } from './listQuery.ts';
import type { Arrangement } from './reorderModel.ts';

/**
 * The admin question list as the page renders it: the questions of every category in the order they are arranged in, narrowed by the list's filters and, when a sort is set, sorted as one list, which the table then lists below the heading of each category.
 */

/** The columns that limit where a category or a question applies. */
const SCOPE_DIMENSIONS = ['election_ids', 'constituency_ids', 'entity_type'] as const;

/** Whether voters see a question: visible, a draft itself, or published but in a draft category. */
export type EffectiveStatus = (typeof QUESTION_LIST_STATUSES)[number];

/** One question of the list. */
export interface QuestionListRow {
  id: string;
  question: AdminQuestionRow;
  /** The category the question is arranged in. */
  category: AdminQuestionCategoryRow;
  status: EffectiveStatus;
  /** How many have answered it, or `null` when that could not be read. */
  answers: AnswerTotal | null;
}

/** The list the page renders. */
export interface QuestionList {
  /** Every category in order. */
  categories: Array<AdminQuestionCategoryRow>;
  /** The questions the query matches. */
  rows: Array<QuestionListRow>;
  /** Every question of the project. */
  total: number;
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
 * Arrange, filter and sort a project's questions for the list.
 *
 * A question matches an election, constituency or entity type only when its effective scope, the intersection of its own and its category's, admits one of the values, as `effectiveFiltersApplyToIds` of `@openvaa/data` rules for the `get_questions` RPC; so under any of these filters a question whose scope contradicts its category's matches nothing.
 * @param input - The project's categories and questions, the order they are in, their answer counts, the list query, the locale the names are sorted in and the name of each question type.
 * @returns The categories, the rows and the total.
 */
export function buildQuestionList({
  categories,
  questions,
  arrangement,
  counts,
  query,
  locale,
  typeName
}: {
  categories: ReadonlyArray<AdminQuestionCategoryRow>;
  questions: ReadonlyArray<AdminQuestionRow>;
  arrangement: Arrangement;
  counts: Readonly<Record<string, AnswerTotal>> | null;
  query: QuestionListQuery;
  locale: string;
  typeName: (type: AdminQuestionRow['type']) => string;
}): QuestionList {
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const questionById = new Map(questions.map((question) => [question.id, question]));
  const ordered = arrangement.categories.flatMap(({ id }) => categoryById.get(id) ?? []);
  const rows = arrangement.categories.flatMap(({ id: categoryId, questionIds }) => {
    const category = categoryById.get(categoryId);
    if (!category) return [];
    return questionIds.flatMap((id): Array<QuestionListRow> => {
      const question = questionById.get(id);
      if (!question) return [];
      const answers = counts && (counts[id] ?? { candidates: 0, organizations: 0 });
      const row = { id, question, category, status: effectiveStatus(question, category), answers };
      return matches(row, query) ? [row] : [];
    });
  });
  if (query.sort) {
    const { column, direction } = query.sort;
    const compare = comparator(column, locale, typeName);
    rows.sort((a, b) => (direction === 'descending' ? compare(b, a) : compare(a, b)));
  }
  return { categories: ordered, rows, total: questions.length };
}

/**
 * The ids a question is limited to in one dimension of its scope: those its own and its category's limit share.
 * @param row - The question with its category.
 * @param dimension - The dimension.
 * @returns The ids, none of them when the two limits share none, or `undefined` when neither limits it.
 */
export function effectiveScope(
  { question, category }: Pick<QuestionListRow, 'question' | 'category'>,
  dimension: (typeof SCOPE_DIMENSIONS)[number]
): Array<string> | undefined {
  const ids = intersectFilters<string>(question[dimension], category[dimension]);
  return isFilterNoneApplicable(ids) ? [] : ids.length ? ids : undefined;
}

/**
 * The questions that would apply to no one in a category: those whose limits share nothing with the category's in some dimension of the scope.
 * @param questions - The questions.
 * @param category - The category they are in, or are to be moved to.
 * @returns Those of the questions whose effective scope is empty.
 */
export function contradictedBy(
  questions: ReadonlyArray<AdminQuestionRow>,
  category: AdminQuestionCategoryRow
): Array<AdminQuestionRow> {
  return questions.filter((question) =>
    SCOPE_DIMENSIONS.some((dimension) => effectiveScope({ question, category }, dimension)?.length === 0)
  );
}

/** Whether a question passes the search and every filter. */
function matches(
  { question, category, status }: QuestionListRow,
  { q, type, election, constituency, entityType, categoryType, status: statuses }: QuestionListQuery
): boolean {
  if (type && !type.includes(question.type)) return false;
  if (categoryType && !categoryType.includes(category.category_type)) return false;
  if (statuses && !statuses.includes(status)) return false;
  if (q) {
    const sought = toSearchKey(q);
    if (!searchedTexts(question).some((text) => toSearchKey(text).includes(sought))) return false;
  }
  if (!election && !constituency && !entityType) return true;
  return effectiveFiltersApplyToIds(
    { category: toFilters(category), question: toFilters(question) },
    { electionIds: election, constituencyIds: constituency, entityType: entityType as Array<ServedEntityType> }
  );
}

/** The texts a search reads: the names in every language and the external id. */
function searchedTexts({ name, short_name, external_id }: AdminQuestionRow): Array<string> {
  return [...Object.values(name ?? {}), ...Object.values(short_name ?? {}), external_id].filter(
    (text) => !!text
  ) as Array<string>;
}

/** The order of two rows by a column. */
function comparator(
  column: QuestionListSortColumn,
  locale: string,
  typeName: (type: AdminQuestionRow['type']) => string
): (a: QuestionListRow, b: QuestionListRow) => number {
  const { compare } = new Intl.Collator(locale, { numeric: true });
  switch (column) {
    case 'name':
      return (a, b) => compare(translate(a.question.name, locale), translate(b.question.name, locale));
    case 'type':
      return (a, b) => compare(typeName(a.question.type), typeName(b.question.type));
    case 'status':
      return (a, b) => QUESTION_LIST_STATUSES.indexOf(a.status) - QUESTION_LIST_STATUSES.indexOf(b.status);
    default:
      return (a, b) => (a.answers?.[column] ?? 0) - (b.answers?.[column] ?? 0);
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
