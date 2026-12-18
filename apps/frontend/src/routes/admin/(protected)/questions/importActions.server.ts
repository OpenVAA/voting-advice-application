/**
 * The question list's export and import actions. Each is an `adminFormAction`, so the admin gate runs before the form is read, and each reads and writes on the admin's own session through the writer, whose project is the adapter's and never one the browser names.
 *
 * Nothing the browser sends is trusted: the posted patch is parsed again with `QuestionImportPatchSchema` (at most 5,000 items, references by external id only), the stored rows are read again, and the import is planned again with the same planner the browser runs. A commit writes the server's own plan, never items taken from the posted body. Every refusal reaches the page as a fixed code and is logged by its call alone.
 *
 * - `exportQuestions` reads every category and question of the project, drafts included and whatever the list's filters show, and answers `{ type: 'exported', document, imageCount, unservedLocales, projectName, categories, questions }`: the canonical interchange document, how many rows carry an image the document leaves out, the locales of stored text the document leaves out because the project does not serve them, the project's name (null when it cannot be read) and the two row counts. A stored row the format cannot carry for any other reason, such as a missing external id or an unmapped scope id, refuses the whole export with `fail(422, { type: 'refusedRows', items })`, each item `{ kind, id, code }` naming the row by its id. A failed read answers `fail(500, { type: 'failed' })`.
 * - `checkImport` takes one field, `payload`, the JSON of `{ patch }`. It answers `{ type: 'checked', stored, counts, answersFit }`: the snapshot of the stored rows the browser plans against, without stored text in locales the project does not serve, whose locales it lists in `stored.unservedLocales`, the answer counts by question external id as `{ candidates, organizations }` (null for a question that could not be counted), the database's verdict on whether the stored answers still fit for each answered question whose type, choices or selection bounds the import changes. A payload that is missing, not JSON or not a patch answers `fail(400, { type: 'invalid' })` before any read.
 * - `commitImport` takes one field, `payload`, the JSON of `{ patch, versions, confirmed }`: the patch, the versions the preview recorded and the external ids of the questions whose semantic change the admin confirmed. It reads the rows again, asks the fits check again and plans again. It answers `fail(422, { type: 'invalid', rows })` when the plan has error rows, `fail(400, { type: 'nothing' })` when it would change nothing, and `fail(409, { type: 'stale', count })` when the plan's versions differ from the posted ones or its confirmation set from the posted one, `count` being the number of rows that differ. Otherwise the plan's own commit, with the stored text in locales the project does not serve written back into every localized value it replaces, is sent to `admin_import_questions` in one call, which writes all of it or none of it, and answers `{ type: 'imported', created, updated, autoCategories, drafts }`, `autoCategories` being the number of categories created because a question names them; a row written since the plan answers `fail(409, { type: 'stale', count: 0 })`, an answer the import would invalidate `fail(422, { type: 'refusedAnswers' })`, a value the database does not take `fail(422, { type: 'refusedInvalid' })`, a forbidden write 403 and a failed write `fail(500, { type: 'failed' })`.
 *
 * `checkImport` and `commitImport` answer `fail(422, { type: 'refusedRows', items })` as the export does when a stored row cannot be read in the interchange format, because the import cannot be planned against it, and `fail(500, { type: 'failed' })` for a failed read. Either action, like the export, answers 401 or 403 from the gate.
 */

import {
  QUESTION_IMPORT_MAX_ITEMS,
  QuestionImportPatchSchema,
  questionInterchangeFromStoredRows,
  withStoredUnservedText
} from '@openvaa/app-shared';
import { fail } from '@sveltejs/kit';
import { z } from 'zod';
import { answerFitItems } from '#lib/admin/questions/import/answersFit.ts';
import { planQuestionImport } from '#lib/admin/questions/import/planQuestionImport.ts';
import { projectLocales } from '#lib/admin/utils/localeNames.ts';
import { failed, forbidden } from '#lib/server/admin/actionFailures.ts';
import { jsonFieldOf } from '#lib/server/admin/formFields.ts';
import type { InterchangeIssue, QuestionImportPatch, StoredUnservedText } from '@openvaa/app-shared';
import type { RequestEvent } from '@sveltejs/kit';
import type {
  ImportPlan,
  ImportRowVersion,
  ImportStoredSnapshot
} from '#lib/admin/questions/import/importPlan.type.ts';
import type {
  AnswerTotal,
  createAdminWriter,
  QuestionCategoryInterchangeRow,
  QuestionInterchangeRow
} from '#lib/api/adminWriter.ts';

/** The prefix of every record the question list's actions log. */
export const LOG_PREFIX = '[Admin App questions]';

/** The admin writer the gate hands an action. */
type AdminWriter = ReturnType<typeof createAdminWriter>;

/** A stored row the interchange format cannot carry, named by its kind and row id. */
export type RefusedRow = { kind: 'category' | 'question'; id: string; code: string };

/** The answer counts of a check, by question external id. */
export type ImportCheckCounts = Record<string, AnswerTotal | null>;

/** The version of one row a commit touches, as the browser posts it. */
const ImportRowVersionSchema = z.strictObject({
  kind: z.enum(['category', 'question']),
  external_id: z.string().min(1),
  updated_at: z.string().min(1).nullable()
}) satisfies z.ZodType<ImportRowVersion>;

/** The body of a check. */
const CheckPayloadSchema = z.strictObject({ patch: QuestionImportPatchSchema });

/** The body of a commit. */
const CommitPayloadSchema = z.strictObject({
  patch: QuestionImportPatchSchema,
  versions: z.array(ImportRowVersionSchema).max(QUESTION_IMPORT_MAX_ITEMS * 2),
  confirmed: z.array(z.string()).max(QUESTION_IMPORT_MAX_ITEMS)
});

/** The rows an import is planned against, or why they could not be read. */
type SnapshotRead =
  | { type: 'success'; stored: ImportStoredSnapshot; counts: ImportCheckCounts; unservedText: StoredUnservedText }
  | { type: 'refusedRows'; items: Array<RefusedRow> }
  | { type: 'failure' };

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
  if (!read.success) return refusedRows(refusedRowsOf(read.issues, categories, questions));
  return {
    type: 'exported' as const,
    document: read.data,
    imageCount: rows.imageCount,
    unservedLocales: read.unservedLocales,
    projectName,
    categories: read.data.question_categories.length,
    questions: read.data.questions.length
  };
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
  const read = await readSnapshot(writer, locales);
  if (read.type === 'refusedRows') return refusedRows(read.items);
  if (read.type !== 'success') return failed(LOG_PREFIX, 'checkImport.read');
  const answersFit = await answersFitOf(writer, payload.patch, read.stored, read.counts, locales);
  if (!answersFit) return failed(LOG_PREFIX, 'checkImport.answersFit');
  return { type: 'checked' as const, stored: read.stored, counts: read.counts, answersFit };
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
  const read = await readSnapshot(writer, locales);
  if (read.type === 'refusedRows') return refusedRows(read.items);
  if (read.type !== 'success') return failed(LOG_PREFIX, 'commitImport.read');
  const answersFit = await answersFitOf(writer, payload.patch, read.stored, read.counts, locales);
  if (!answersFit) return failed(LOG_PREFIX, 'commitImport.answersFit');
  const plan = planOf(payload.patch, read.stored, read.counts, locales, answersFit);

  if (plan.summary.errors > 0) return fail(422, { type: 'invalid' as const, rows: plan.summary.errors });
  if (!plan.commit) return fail(400, { type: 'nothing' as const });
  const staleVersions = differingVersions(plan.commit.versions, payload.versions);
  if (staleVersions > 0) return stale(staleVersions);
  const staleConfirmations = symmetricDifference(plan.confirmSet, payload.confirmed);
  if (staleConfirmations > 0) return stale(staleConfirmations);

  const outcome = await writer.importQuestions(
    withStoredUnservedText(plan.commit.items, read.unservedText, locales[0]),
    plan.commit.versions
  );
  switch (outcome.type) {
    case 'imported':
      return {
        type: 'imported' as const,
        created: outcome.created,
        updated: outcome.updated,
        autoCategories: plan.summary.autoCategories,
        drafts: newDraftQuestions(plan)
      };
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

/** Read the stored rows, the scope ids and the answer counts, and build the snapshot and the counts by external id an import is planned against. */
async function readSnapshot(writer: AdminWriter, locales: ReadonlyArray<string>): Promise<SnapshotRead> {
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
  if (!read.success) return { type: 'refusedRows', items: refusedRowsOf(read.issues, categories, questions) };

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
  return { type: 'success', stored, counts, unservedText: read.unservedText };
}

/** The stored rows as an interchange document, scope lists mapped to external ids. */
function interchangeOf(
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

/** The rows an export's issues name, once each per code. */
function refusedRowsOf(
  issues: ReadonlyArray<InterchangeIssue>,
  categories: ReadonlyArray<QuestionCategoryInterchangeRow>,
  questions: ReadonlyArray<QuestionInterchangeRow>
): Array<RefusedRow> {
  const items = new Map<string, RefusedRow>();
  for (const { code, path } of issues) {
    if (code === 'image_omitted') continue;
    const [collection, index] = path;
    const row =
      typeof index !== 'number'
        ? undefined
        : collection === 'question_categories'
          ? { kind: 'category' as const, id: categories[index]?.id }
          : collection === 'questions'
            ? { kind: 'question' as const, id: questions[index]?.id }
            : undefined;
    if (!row?.id) continue;
    items.set(`${row.kind}:${row.id}:${code}`, { kind: row.kind, id: row.id, code });
  }
  return [...items.values()];
}

/** Each row's external id by its id, for the rows that have one. */
function idToExternalId(rows: ReadonlyArray<{ id: string; external_id: string | null }>): Map<string, string> {
  return new Map(rows.flatMap(({ id, external_id }) => (external_id === null ? [] : [[id, external_id] as const])));
}

/** Each row's id by its external id, for the rows that have one. */
function externalIdLookup(rows: ReadonlyArray<{ id: string; external_id: string | null }>): Record<string, string> {
  return Object.fromEntries(rows.flatMap(({ id, external_id }) => (external_id === null ? [] : [[external_id, id]])));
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

/**
 * The database's answer-fit verdicts for the import's answered questions whose type, choices or selection bounds change, asked with the items of `answerFitItems`. The fits check is not asked when there is no item.
 * @returns The verdicts by external id, or null when the check failed.
 */
async function answersFitOf(
  writer: AdminWriter,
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

/** How many rows' versions differ between the plan's row versions and the posted ones. */
function differingVersions(planned: ReadonlyArray<ImportRowVersion>, posted: ReadonlyArray<ImportRowVersion>): number {
  function keyOf({ kind, external_id }: ImportRowVersion): string {
    return `${kind}:${external_id}`;
  }
  const plannedVersions = new Map(planned.map((entry) => [keyOf(entry), entry.updated_at]));
  const postedVersions = new Map(posted.map((entry) => [keyOf(entry), entry.updated_at]));
  let count = 0;
  for (const [key, version] of plannedVersions)
    if (!postedVersions.has(key) || postedVersions.get(key) !== version) count++;
  for (const key of postedVersions.keys()) if (!plannedVersions.has(key)) count++;
  return count;
}

/** How many ids are in one list and not the other. */
function symmetricDifference(a: ReadonlyArray<string>, b: ReadonlyArray<string>): number {
  const left = new Set(a);
  const right = new Set(b);
  return [...left].filter((id) => !right.has(id)).length + [...right].filter((id) => !left.has(id)).length;
}

/** How many questions the plan creates as drafts. */
function newDraftQuestions(plan: ImportPlan): number {
  const created = new Set(
    plan.rows.filter((row) => row.kind === 'question' && row.outcome === 'create').map((row) => row.externalId)
  );
  return (plan.commit?.items.questions ?? []).filter((item) => created.has(item.external_id) && item.draft === true)
    .length;
}

/** A 409 for an import whose stored rows or confirmation set changed since the preview. */
function stale(count: number) {
  return fail(409, { type: 'stale' as const, count });
}

/** A 422 naming the stored rows the interchange format cannot carry. */
function refusedRows(items: Array<RefusedRow>) {
  return fail(422, { type: 'refusedRows' as const, items });
}
