/** The stored categories and questions as an export writes them and an import is planned against them, for the question list's actions and the project's. */

import { QUESTION_FORMAT, questionInterchangeFromStoredRows } from '@openvaa/app-shared';
import { answerFitItems } from '#lib/admin/questions/import/answersFit.ts';
import { externalIdLookup, idToExternalId, refusedRowsOf } from './collectionImport';
import type {
  InterchangeIssue,
  QuestionImportPatch,
  QuestionInterchange,
  StoredUnservedText
} from '@openvaa/app-shared';
import type { ImportStoredSnapshot, RefusedRow } from '#lib/admin/questions/import/importPlan.type.ts';
import type {
  AnswerTotal,
  createAdminWriter,
  QuestionCategoryInterchangeRow,
  QuestionInterchangeRow
} from '#lib/api/adminWriter.ts';

/** The writer's methods that reading the questions uses. */
export type QuestionReadWriter = Pick<
  ReturnType<typeof createAdminWriter>,
  'listQuestionInterchangeRows' | 'listScopeExternalIds' | 'getQuestionAnswerCounts' | 'questionAnswersFit'
>;

/** The answer counts of a check, by question external id. */
export type ImportCheckCounts = Record<string, AnswerTotal | null>;

/** The rows an import is planned against, or why they could not be read. */
export type QuestionSnapshotRead =
  | {
      type: 'success';
      document: QuestionInterchange;
      stored: ImportStoredSnapshot;
      counts: ImportCheckCounts;
      unservedText: StoredUnservedText;
      imageCount: number;
    }
  | { type: 'refusedRows'; items: Array<RefusedRow> }
  | { type: 'failure' };

/** Read the stored rows, the scope ids and the answer counts, and build the snapshot and the counts by external id an import is planned against. */
export async function readQuestionSnapshot(
  writer: QuestionReadWriter,
  locales: ReadonlyArray<string>
): Promise<QuestionSnapshotRead> {
  const [rows, scope, answerCounts] = await Promise.all([
    writer.listQuestionInterchangeRows(),
    writer.listScopeExternalIds(),
    writer.getQuestionAnswerCounts()
  ]);
  if (rows.type !== 'success' || scope.type !== 'success' || answerCounts.type !== 'success')
    return { type: 'failure' };
  const categories = rows.categories;
  const questions = inCategoryOrder(rows.questions, categories);
  const read = interchangeOf(categories, questions, scope, locales);
  if (!read.success) return { type: 'refusedRows', items: refusedQuestionRows(read.issues, categories, questions) };

  const counts: ImportCheckCounts = {};
  const stored: ImportStoredSnapshot = {
    categories: read.data.question_categories.map((item, index) => ({
      item,
      id: categories[index].id,
      updated_at: categories[index].updated_at,
      draft: categories[index].draft
    })),
    questions: read.data.questions.map((item, index) => {
      const {
        color: _color,
        subtype: _subtype,
        settings: _settings,
        election_rounds: _rounds,
        ...editorRow
      } = questions[index];
      counts[item.external_id] = answerCounts.counts.get(editorRow.id) ?? null;
      return { item, editorRow };
    }),
    scope: {
      elections: externalIdLookup(scope.elections),
      constituencies: externalIdLookup(scope.constituencies)
    },
    unservedLocales: read.unservedLocales
  };
  return {
    type: 'success',
    document: read.data,
    stored,
    counts,
    unservedText: read.unservedText,
    imageCount: rows.imageCount
  };
}

/** The stored rows as an interchange document, scope lists mapped to external ids. */
export function interchangeOf(
  categories: ReadonlyArray<QuestionCategoryInterchangeRow>,
  questions: ReadonlyArray<QuestionInterchangeRow>,
  scope: {
    elections: ReadonlyArray<{ id: string; external_id: string | null }>;
    constituencies: ReadonlyArray<{ id: string; external_id: string | null }>;
  },
  locales: ReadonlyArray<string>
) {
  return questionInterchangeFromStoredRows({
    categories: categories.map((row) => ({ ...row, image: null })),
    questions: questions.map((row) => ({ ...row, image: null })),
    electionExternalIds: idToExternalId(scope.elections),
    constituencyExternalIds: idToExternalId(scope.constituencies),
    locales,
    unservedLocales: 'drop'
  });
}

/** The questions grouped by their category's position, each category's questions keeping their stored order. */
export function inCategoryOrder(
  questions: ReadonlyArray<QuestionInterchangeRow>,
  categories: ReadonlyArray<QuestionCategoryInterchangeRow>
): Array<QuestionInterchangeRow> {
  const position = new Map(categories.map(({ id }, index) => [id, index]));
  function rank(row: QuestionInterchangeRow): number {
    return position.get(row.category_id) ?? categories.length;
  }
  return [...questions].sort((a, b) => rank(a) - rank(b));
}

/** The rows an export's issues name, once each per code. */
export function refusedQuestionRows(
  issues: ReadonlyArray<InterchangeIssue>,
  categories: ReadonlyArray<QuestionCategoryInterchangeRow>,
  questions: ReadonlyArray<QuestionInterchangeRow>
): Array<RefusedRow> {
  return refusedRowsOf(QUESTION_FORMAT, issues, { question_categories: categories, questions }) as Array<RefusedRow>;
}

/**
 * The database's answer-fit verdicts for the import's answered questions whose type, choices or selection bounds change, asked with the items of `answerFitItems`. The fits check is not asked when there is no item.
 * @returns The verdicts by external id, or null when the check failed.
 */
export async function answersFitOf(
  writer: QuestionReadWriter,
  patch: QuestionImportPatch,
  stored: ImportStoredSnapshot,
  counts: ImportCheckCounts,
  locales: ReadonlyArray<string>
): Promise<Record<string, boolean> | null> {
  const items = answerFitItems(patch, stored, counts, locales);
  if (items.length === 0) return {};
  const outcome = await writer.questionAnswersFit(items);
  if (outcome.type !== 'success') return null;
  const asked = new Set(items.map(({ external_id }) => external_id));
  return Object.fromEntries(Object.entries(outcome.fits).filter(([externalId]) => asked.has(externalId)));
}
