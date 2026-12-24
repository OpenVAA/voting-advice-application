/**
 * The question list's export and import actions. Each is an `adminFormAction`, so the admin gate runs before the form is read, and each reads and writes on the admin's own session through the writer, whose project is the adapter's and never one the browser names.
 *
 * Nothing the browser sends is trusted: the posted patch is parsed again with the format's import schema (at most 5,000 items, references by external id only), the stored rows are read again, and the import is planned again with the same planner the browser runs. A commit writes the server's own plan, never items taken from the posted body. Every refusal reaches the page as a fixed code and is logged by its call alone.
 *
 * - `exportQuestions` reads every category and question of the project, drafts included and whatever the list's filters show, and answers `{ type: 'exported', document, imageCount, unservedLocales, projectName, categories, questions }`: the canonical interchange document, how many rows carry an image the document leaves out, the locales of stored text the document leaves out because the project does not serve them, the project's name (null when it cannot be read) and the two row counts. A stored row the format cannot carry for any other reason, such as a missing external id or an unmapped scope id, refuses the whole export with `fail(422, { type: 'refusedRows', items })`, each item `{ kind, id, code }` naming the row by its id. A failed read answers `fail(500, { type: 'failed' })`.
 * - `checkImport` takes one field, `payload`, the JSON of `{ patch }`. It answers `{ type: 'checked', stored, counts, answersFit }`: the snapshot of the stored rows the browser plans against, without stored text in locales the project does not serve, whose locales it lists in `stored.unservedLocales`, the answer counts by question external id as `{ candidates, organizations }` (null for a question that could not be counted), the database's verdict on whether the stored answers still fit for each answered question whose type, choices or selection bounds the import changes. A payload that is missing, not JSON or not a patch answers `fail(400, { type: 'invalid' })` before any read.
 * - `commitImport` takes one field, `payload`, the JSON of `{ patch, versions, confirmed }`: the patch, the versions the preview recorded and the external ids of the questions whose semantic change the admin confirmed. It reads the rows again, asks the fits check again and plans again. It answers `fail(422, { type: 'invalid', rows })` when the plan has error rows, `fail(400, { type: 'nothing' })` when it would change nothing, and `fail(409, { type: 'stale', count })` when the plan's versions differ from the posted ones or its confirmation set from the posted one, `count` being the number of rows that differ. Otherwise the plan's own commit, with the stored text in locales the project does not serve written back into every localized value it replaces, is sent to `admin_import_questions` in one call, which writes all of it or none of it, and answers `{ type: 'imported', created, updated, autoCategories, drafts }`, `autoCategories` being the number of categories created because a question names them; a row written since the plan answers `fail(409, { type: 'stale', count: 0 })`, an answer the import would invalidate `fail(422, { type: 'refusedAnswers' })`, a value the database does not take `fail(422, { type: 'refusedInvalid' })`, a forbidden write 403 and a failed write `fail(500, { type: 'failed' })`.
 *
 * `checkImport` and `commitImport` answer `fail(422, { type: 'refusedRows', items })` as the export does when a stored row cannot be read in the interchange format, because the import cannot be planned against it, and `fail(500, { type: 'failed' })` for a failed read. Either action, like the export, answers 401 or 403 from the gate.
 */

import { QUESTION_FORMAT, withStoredUnservedText } from '@openvaa/app-shared';
import { fail } from '@sveltejs/kit';
import { z } from 'zod';
import { planQuestionImport } from '#lib/admin/questions/import/planQuestionImport.ts';
import { projectLocales } from '#lib/admin/utils/localeNames.ts';
import { failed, forbidden } from '#lib/server/admin/actionFailures.ts';
import {
  ConfirmedIdsSchema,
  planRefusal,
  refusedRows,
  rowVersionsSchema,
  stale
} from '#lib/server/admin/collectionImport.ts';
import { jsonFieldOf } from '#lib/server/admin/formFields.ts';
import {
  answersFitOf,
  inCategoryOrder,
  interchangeOf,
  readQuestionSnapshot,
  refusedQuestionRows
} from '#lib/server/admin/questionTransfer.ts';
import type { QuestionImportPatch } from '@openvaa/app-shared';
import type { RequestEvent } from '@sveltejs/kit';
import type {
  CheckedReply,
  ExportedReply,
  ImportedReply,
  ImportPlan,
  ImportStoredSnapshot
} from '#lib/admin/questions/import/importPlan.type.ts';
import type { createAdminWriter } from '#lib/api/adminWriter.ts';
import type { ImportCheckCounts } from '#lib/server/admin/questionTransfer.ts';

/** The prefix of every record the question list's actions log. */
export const LOG_PREFIX = '[Admin App questions]';

/** The admin writer the gate hands an action. */
type AdminWriter = ReturnType<typeof createAdminWriter>;

/** The body of a check. */
const CheckPayloadSchema = z.strictObject({ patch: QUESTION_FORMAT.importSchema });

/** The body of a commit. */
const CommitPayloadSchema = z.strictObject({
  patch: QUESTION_FORMAT.importSchema,
  versions: rowVersionsSchema(QUESTION_FORMAT),
  confirmed: ConfirmedIdsSchema
});

/**
 * Export every category and question of the project as one interchange document.
 * @param _event - The request event.
 * @param _form - The form, which carries nothing the export reads.
 * @param writer - The admin's writer.
 * @returns The document with its counts, the rows that refuse it, or a failure.
 */
export async function exportQuestions(_event: RequestEvent, _form: FormData, writer: AdminWriter) {
  const [rows, scope, projectName] = await Promise.all([
    writer.listQuestionInterchangeRows(),
    writer.listScopeExternalIds(),
    writer.getProjectName()
  ]);
  if (rows.type !== 'success' || scope.type !== 'success') return failed(LOG_PREFIX, 'exportQuestions.read');
  const categories = rows.categories;
  const questions = inCategoryOrder(rows.questions, categories);
  const read = interchangeOf(categories, questions, scope, projectLocales());
  if (!read.success) return refusedRows(refusedQuestionRows(read.issues, categories, questions));
  return {
    type: 'exported',
    document: read.data,
    imageCount: rows.imageCount,
    unservedLocales: read.unservedLocales,
    projectName,
    categories: read.data.question_categories.length,
    questions: read.data.questions.length
  } satisfies ExportedReply;
}

/**
 * Check an import against the stored rows and their answers before the browser enables its commit.
 * @param _event - The request event.
 * @param form - The form, whose `payload` field holds the JSON of `{ patch }`.
 * @param writer - The admin's writer.
 * @returns The snapshot, the counts and the answer-fit verdicts, or a refusal code.
 */
export async function checkImport(_event: RequestEvent, form: FormData, writer: AdminWriter) {
  const payload = jsonFieldOf(form.get('payload'), CheckPayloadSchema);
  if (!payload) return fail(400, { type: 'invalid' as const });
  const locales = projectLocales();
  const read = await readQuestionSnapshot(writer, locales);
  if (read.type === 'refusedRows') return refusedRows(read.items);
  if (read.type !== 'success') return failed(LOG_PREFIX, 'checkImport.read');
  const answersFit = await answersFitOf(writer, payload.patch, read.stored, read.counts, locales);
  if (!answersFit) return failed(LOG_PREFIX, 'checkImport.answersFit');
  return { type: 'checked', stored: read.stored, counts: read.counts, answersFit } satisfies CheckedReply;
}

/**
 * Commit an import: plan it again on rows read now, compare the plan with what the admin previewed and confirmed, and write the plan's own commit in one transaction.
 * @param _event - The request event.
 * @param form - The form, whose `payload` field holds the JSON of `{ patch, versions, confirmed }`.
 * @param writer - The admin's writer.
 * @returns The counts of what was written, or a refusal code.
 */
export async function commitImport(_event: RequestEvent, form: FormData, writer: AdminWriter) {
  const payload = jsonFieldOf(form.get('payload'), CommitPayloadSchema);
  if (!payload) return fail(400, { type: 'invalid' as const });
  const locales = projectLocales();
  const read = await readQuestionSnapshot(writer, locales);
  if (read.type === 'refusedRows') return refusedRows(read.items);
  if (read.type !== 'success') return failed(LOG_PREFIX, 'commitImport.read');
  const answersFit = await answersFitOf(writer, payload.patch, read.stored, read.counts, locales);
  if (!answersFit) return failed(LOG_PREFIX, 'commitImport.answersFit');
  const plan = planOf(payload.patch, read.stored, read.counts, locales, answersFit);

  const refusal = planRefusal(plan, payload);
  if (refusal) return refusal;
  const { items, versions } = plan.commit!;

  const outcome = await writer.importQuestions(withStoredUnservedText(items, read.unservedText, locales[0]), versions);
  switch (outcome.type) {
    case 'imported':
      return {
        type: 'imported',
        created: outcome.created,
        updated: outcome.updated,
        autoCategories: plan.summary.autoCategories,
        drafts: newDraftQuestions(plan)
      } satisfies ImportedReply;
    case 'changed':
      return stale(0);
    case 'answersInvalidated':
      return fail(422, { type: 'refusedAnswers' as const });
    case 'invalid':
      return fail(422, { type: 'refusedInvalid' as const });
    case 'forbidden':
      return forbidden();
    case 'failure':
      return failed(LOG_PREFIX, 'commitImport.write');
  }
}

/** Plan the import with the project's locales. */
function planOf(
  patch: QuestionImportPatch,
  stored: ImportStoredSnapshot,
  counts: ImportCheckCounts,
  locales: ReadonlyArray<string>,
  answersFit: Record<string, boolean>
): ImportPlan {
  return planQuestionImport({ patch, stored, counts, answersFit, locales, defaultLocale: locales[0] });
}

/** How many questions the plan creates as drafts. */
function newDraftQuestions(plan: ImportPlan): number {
  const created = new Set(
    plan.rows.filter((row) => row.kind === 'question' && row.outcome === 'create').map((row) => row.externalId)
  );
  return (plan.commit?.items.questions ?? []).filter((item) => created.has(item.external_id) && item.draft === true)
    .length;
}
