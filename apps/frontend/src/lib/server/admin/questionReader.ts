/** The stored categories and questions as an export writes them and an import is planned against them, for the question list's file and the project's. */

import { QUESTION_FORMAT, questionInterchangeFromStoredRows } from '@openvaa/app-shared';
import { answerFitItems } from '#lib/admin/questions/import/answersFit.ts';
import { questionSnapshot } from '#lib/admin/questions/import/questionContext.ts';
import { externalIdLookup, idToExternalId, refusedRowsOf } from './collectionImport';
import type { QuestionImportPatch } from '@openvaa/app-shared';
import type { ImportStoredRows } from '#lib/admin/collections/import/importPlan.type.ts';
import type { QuestionImportContext } from '#lib/admin/questions/import/importPlan.type.ts';
import type {
  createAdminWriter,
  QuestionCategoryInterchangeRow,
  QuestionInterchangeRow
} from '#lib/api/adminWriter.ts';
import type { StoredRead, StoredReader, StoredRequest } from './storedRows';

/** The writer's methods that reading the questions uses. */
export type QuestionReadWriter = Pick<
  ReturnType<typeof createAdminWriter>,
  'listQuestionInterchangeRows' | 'listScopeExternalIds' | 'getQuestionAnswerCounts' | 'questionAnswersFit'
>;

/** The read of every stored category and question, drafts included. */
export type QuestionRowsRead = ReturnType<QuestionReadWriter['listQuestionInterchangeRows']>;

/**
 * What reads the stored categories and questions, drafts included. An import also gets the {@link QuestionImportContext} its rules need, with the answer counts and the database's verdict on whether the stored answers still fit the questions the patch changes.
 * @param writer - The admin's writer.
 * @param locales - The project's locales, the default first.
 */
export function questionReader(writer: QuestionReadWriter, locales: ReadonlyArray<string>): StoredReader {
  return (request) => readQuestions(request, writer, locales, writer.listQuestionInterchangeRows());
}

/**
 * Read the stored categories and questions as {@link questionReader} does, from rows that are read already.
 * @param request - What they are read for.
 * @param writer - The admin's writer.
 * @param locales - The project's locales, the default first.
 * @param questionRows - The read of their rows.
 */
export async function readQuestions(
  request: StoredRequest,
  writer: QuestionReadWriter,
  locales: ReadonlyArray<string>,
  questionRows: QuestionRowsRead
): Promise<StoredRead> {
  const patch = 'patch' in request ? (request.patch as QuestionImportPatch) : undefined;
  const [rows, scope, answerCounts] = await Promise.all([
    questionRows,
    writer.listScopeExternalIds(),
    patch && writer.getQuestionAnswerCounts()
  ]);
  if (rows.type !== 'success' || scope.type !== 'success') return { type: 'failure' };
  const { categories } = rows;
  const questions = inCategoryOrder(rows.questions, categories);
  const read = questionInterchangeFromStoredRows({
    categories: categories.map((row) => ({ ...row, image: null })),
    questions: questions.map((row) => ({ ...row, image: null })),
    electionExternalIds: idToExternalId(scope.elections),
    constituencyExternalIds: idToExternalId(scope.constituencies),
    locales,
    unservedLocales: 'drop'
  });
  if (!read.success)
    return {
      type: 'refusedRows',
      items: refusedRowsOf(QUESTION_FORMAT, read.issues, { question_categories: categories, questions })
    };

  const references = {
    elections: externalIdLookup(scope.elections),
    constituencies: externalIdLookup(scope.constituencies)
  };
  const stored: ImportStoredRows = {
    items: {
      question_categories: read.data.question_categories.map((item, index) => ({
        item,
        updated_at: categories[index].updated_at
      })),
      questions: read.data.questions.map((item, index) => ({ item, updated_at: questions[index].updated_at }))
    },
    references,
    unservedLocales: read.unservedLocales
  };
  if (patch) {
    if (answerCounts?.type !== 'success') return { type: 'failure' };
    const context: QuestionImportContext = {
      scope: references,
      counts: Object.fromEntries(
        read.data.questions.map(({ external_id }, index) => [
          external_id,
          answerCounts.counts.get(questions[index].id) ?? null
        ])
      ),
      categories: categories.map(({ id, draft }) => ({ id, draft })),
      editorRows: questions.map(
        ({ color: _color, subtype: _subtype, settings: _settings, election_rounds: _rounds, ...editorRow }) => editorRow
      )
    };
    const answersFit = await answersFitOf(writer, patch, stored, context, locales);
    if (!answersFit) return { type: 'failure' };
    stored.context = { ...context, answersFit };
  }
  return {
    type: 'success',
    document: read.data,
    stored,
    unservedText: read.unservedText,
    imageCount: rows.imageCount
  };
}

/** The questions grouped by their category's position, each category's questions keeping their stored order. */
function inCategoryOrder(
  questions: ReadonlyArray<QuestionInterchangeRow>,
  categories: ReadonlyArray<QuestionCategoryInterchangeRow>
): Array<QuestionInterchangeRow> {
  const position = new Map(categories.map(({ id }, index) => [id, index]));
  function rank(row: QuestionInterchangeRow): number {
    return position.get(row.category_id) ?? categories.length;
  }
  return [...questions].sort((a, b) => rank(a) - rank(b));
}

/**
 * The database's answer-fit verdicts for the import's answered questions whose type, choices or selection bounds change, asked with the items of `answerFitItems`. The fits check is not asked when there is no item.
 * @returns The verdicts by external id, or null when the check failed.
 */
async function answersFitOf(
  writer: QuestionReadWriter,
  patch: QuestionImportPatch,
  stored: ImportStoredRows,
  context: QuestionImportContext,
  locales: ReadonlyArray<string>
): Promise<Record<string, boolean> | null> {
  const items = answerFitItems(patch, questionSnapshot(stored, context, patch), context.counts, locales);
  if (items.length === 0) return {};
  const outcome = await writer.questionAnswersFit(items);
  if (outcome.type !== 'success') return null;
  const asked = new Set(items.map(({ external_id }) => external_id));
  return Object.fromEntries(Object.entries(outcome.fits).filter(([externalId]) => asked.has(externalId)));
}
