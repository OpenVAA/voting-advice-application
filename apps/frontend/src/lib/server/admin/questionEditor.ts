/**
 * The question editor's server logic, which the page's load and the question Commands call with the admin's own writer.
 *
 * The server never trusts its caller: every question is validated again with the shared form module, its category and scope ids checked against the project's own. A save re-reads the question, the categories and the answer counts, so a stale version is answered with the row as it now is. The database decides whether a save needs a confirmation, because it changes what stored answers mean, and whether a published question stays complete. The `custom_data` a save writes is the re-read object with only the form's own keys set or removed (`changedQuestionFields` builds it with `applyCustomDataPatch`), so a key a job stored is never lost. Every refusal is a code; no database text reaches a reply.
 */

import { log } from '@openvaa/app-shared';
import { fail } from '@sveltejs/kit';
import { changedQuestionFields, newQuestionFields, validateQuestionModel } from '#lib/admin/questions/questionForm.ts';
import { needsConfirmation, semanticDiff, wordingChanges } from '#lib/admin/questions/semanticDiff.ts';
import type { AdminQuestionCategoryRow, AdminQuestionEditorRow } from '@openvaa/app-shared';
import type { QuestionFormModel, QuestionFormOptions } from '#lib/admin/questions/questionForm.ts';
import type { QuestionRefusal } from '#lib/admin/questions/questionRefusals.ts';
import type { EditorScope } from '#lib/admin/questions/scopeFields.ts';
import type { AnswerCountsOutcome, AnswerTotal, createAdminWriter, SaveQuestionOutcome } from '#lib/api/adminWriter.ts';

/** The writer methods the editor calls. */
export type QuestionEditorWriter = Pick<
  ReturnType<typeof createAdminWriter>,
  | 'getQuestion'
  | 'listQuestionCategories'
  | 'getQuestionAnswerCounts'
  | 'nextSortOrder'
  | 'createQuestion'
  | 'saveQuestion'
>;

/** What the editor page is loaded with: for a new question, `question` is `null` and `initialCategoryId` the category to preselect, if any. */
export type EditorLoad =
  | {
      type: 'ok';
      question: AdminQuestionEditorRow | null;
      categories: Array<AdminQuestionCategoryRow>;
      counts: AnswerTotal | null;
      initialCategoryId: string | null;
    }
  | { type: 'not-found' }
  | { type: 'failure' };

/** What a save and a create are made with. */
interface WriteOptions {
  /** The admin's own writer. */
  writer: QuestionEditorWriter;
  /** The question's contents. */
  question: QuestionFormModel;
  /** The project's locales, the default first, which the name and each choice label are required in. */
  locales: ReadonlyArray<string>;
  /** The project's elections and constituencies, or null when they could not be read, which refuses the write. */
  scope: EditorScope | null;
}

/** The prefix of every record this module logs. */
const LOG_PREFIX = '[Admin App question editor]';

/** The status each refusal is sent with. */
const REFUSAL_STATUS: Readonly<Record<QuestionRefusal, number>> = {
  answersInvalidated: 409,
  invalid: 400,
  forbidden: 403,
  'not-found': 404,
  failure: 500
};

/**
 * Load the editor. A question is read with the categories and the answer counts at once; a new question reads only the categories.
 * @param options.writer - The admin's own writer.
 * @param options.questionId - The question, or `null` for a new one.
 * @param options.categoryParam - The category a new question was asked for; preselected only when it is one of the project's.
 * @returns `ok`; `not-found` for a question the admin cannot see; `failure` for a failed question or category read. A failed count read leaves the counts `null`.
 */
export async function loadQuestionEditor(options: {
  writer: QuestionEditorWriter;
  questionId: string | null;
  categoryParam: string | null;
}): Promise<EditorLoad> {
  const { writer, questionId, categoryParam } = options;
  if (questionId === null) {
    const categories = await writer.listQuestionCategories();
    if (categories.type !== 'success') return loadFailure('load.categories');
    const known = categories.categories.some(({ id }) => id === categoryParam);
    return {
      type: 'ok',
      question: null,
      categories: categories.categories,
      counts: null,
      initialCategoryId: known ? categoryParam : null
    };
  }

  const [read, categories, counts] = await Promise.all([
    writer.getQuestion(questionId),
    writer.listQuestionCategories(),
    writer.getQuestionAnswerCounts()
  ]);
  if (read.type === 'not-found') return { type: 'not-found' };
  if (read.type !== 'success') return loadFailure('load.question');
  if (categories.type !== 'success') return loadFailure('load.categories');
  return {
    type: 'ok',
    question: read.question,
    categories: categories.categories,
    counts: totalsOf(counts, questionId),
    initialCategoryId: null
  };
}

/**
 * Save an edit of a question.
 *
 * The order: the question, the categories and the counts are re-read at once; the contents are validated against the project's categories and scope; a version that differs from the stored one is answered `changed` with nothing written; the changed columns are built over the re-read row; a question moved to another category is placed after every question there; and the changes are written with the given version. The database's refusals are answered `notReady`, for a published question that would lack something it did not lack before, and `confirm`, for a change of what stored answers mean that is not `confirmed`. A new wording of a question that has or may have answers is answered `confirm` before the write.
 * @param options - The writer, the question id, its new contents, the version they were edited from, whether a change of meaning was agreed to, the locales and the scope choices.
 * @returns `saved`, or a failure with a body of `QuestionEditorReplyBody`: `invalid` and `notReady` with 422, `changed` and `confirm` with 409, `refused` with its reason's status.
 */
export async function saveQuestionEdit(
  options: WriteOptions & { id: string; expectedVersion: string; confirmed: boolean }
) {
  const { writer, id, question: model, expectedVersion, confirmed, locales, scope } = options;
  if (!scope) return refusedFailure('save.scopeChoices');

  const [read, categories, counts] = await Promise.all([
    writer.getQuestion(id),
    writer.listQuestionCategories(),
    writer.getQuestionAnswerCounts()
  ]);
  if (read.type === 'not-found') return refused('not-found');
  if (read.type !== 'success') return refusedFailure('save.read');
  if (categories.type !== 'success') return refusedFailure('save.categories');
  const stored = read.question;

  const errors = validateQuestionModel(model, formOptions(options, scope, categories.categories));
  if (errors.length > 0) return fail(422, { type: 'invalid' as const, errors, values: model });
  const totals = totalsOf(counts, id);
  if (stored.updated_at !== expectedVersion)
    return fail(409, { type: 'changed' as const, current: stored, counts: totals });

  const storedCategoryType = categoryTypeOf(categories.categories, stored.category_id);
  const targetCategoryType = categoryTypeOf(categories.categories, model.category_id);
  if (!storedCategoryType || !targetCategoryType) return refusedFailure('save.categoryType');
  const semantic = semanticDiff({ stored, storedCategoryType, model, targetCategoryType, locales });
  const wording = wordingChanges(stored, model, locales);
  const unconfirmed = fail(409, { type: 'confirm' as const, changes: semantic, wording, counts: totals });
  // The database does not refuse a new wording, so an answer that arrived after the page loaded is found here.
  if (
    !confirmed &&
    semantic.length === 0 &&
    needsConfirmation({ changes: semantic, wording }, totals && totals.candidates + totals.organizations)
  )
    return unconfirmed;

  const changes = changedQuestionFields(stored, model, locales);
  if (Object.keys(changes).length === 0) return { type: 'saved' as const, version: stored.updated_at, movedTo: null };
  const moved = model.category_id !== stored.category_id;
  if (moved) {
    const next = await writer.nextSortOrder(model.category_id);
    if (next.type === 'failure') return refusedFailure('save.placement');
    changes.sort_order = next.sortOrder;
  }

  const outcome = await writer.saveQuestion(id, changes, expectedVersion, { confirmed });
  if (outcome.type === 'unconfirmed') return unconfirmed;
  return saveReply(outcome, writer, id, moved ? model.category_id : null);
}

/**
 * Create a question. The writer makes it a draft placed after every question of its category with a generated external id; only the editor's own columns are passed.
 * @param options - The writer, the question's contents, the locales and the scope choices.
 * @returns `created` with the new question's id, or a failure as {@link saveQuestionEdit} gives it: `invalid`, or `refused` with `forbidden`, `invalid` or `failure`.
 */
export async function createQuestion(options: WriteOptions) {
  const { writer, question: model, locales, scope } = options;
  if (!scope) return refusedFailure('create.scopeChoices');
  const categories = await writer.listQuestionCategories();
  if (categories.type !== 'success') return refusedFailure('create.categories');

  const errors = validateQuestionModel(model, formOptions(options, scope, categories.categories));
  if (errors.length > 0) return fail(422, { type: 'invalid' as const, errors, values: model });

  const outcome = await writer.createQuestion(newQuestionFields(model, locales));
  switch (outcome.type) {
    case 'created':
      return { type: 'created' as const, id: outcome.id };
    case 'failure':
      return refusedFailure('create.write');
    default:
      return refused(outcome.type);
  }
}

/** The reply to a write. `changed` re-reads the question and its counts, so the reply carries the row as it now is. */
async function saveReply(
  outcome: Exclude<SaveQuestionOutcome, { type: 'unconfirmed' }>,
  writer: QuestionEditorWriter,
  id: string,
  movedTo: string | null
) {
  switch (outcome.type) {
    case 'saved':
      return { type: 'saved' as const, version: outcome.version, movedTo };
    case 'changed': {
      const [current, counts] = await Promise.all([writer.getQuestion(id), writer.getQuestionAnswerCounts()]);
      if (current.type === 'not-found') return refused('not-found');
      if (current.type !== 'success') return refusedFailure('save.reread');
      return fail(409, { type: 'changed' as const, current: current.question, counts: totalsOf(counts, id) });
    }
    case 'notReady':
      return fail(422, { type: 'notReady' as const, reasons: outcome.reasons });
    case 'failure':
      return refusedFailure('save.write');
    default:
      return refused(outcome.type);
  }
}

/** What a question is validated against: the project's locales, categories, elections and constituencies. */
function formOptions(
  options: WriteOptions,
  scope: EditorScope,
  categories: ReadonlyArray<AdminQuestionCategoryRow>
): QuestionFormOptions {
  return {
    locales: options.locales,
    categoryIds: categories.map(({ id }) => id),
    scope
  };
}

/** A question's answer totals from a count read: zero when a successful read has no entry for it, `null` when the read failed. */
function totalsOf(counts: AnswerCountsOutcome, questionId: string): AnswerTotal | null {
  if (counts.type !== 'success') return null;
  return counts.counts.get(questionId) ?? { candidates: 0, organizations: 0 };
}

/** The type of one of the project's categories, or `undefined` when the id is not among them. */
function categoryTypeOf(
  categories: ReadonlyArray<AdminQuestionCategoryRow>,
  categoryId: string
): AdminQuestionCategoryRow['category_type'] | undefined {
  return categories.find(({ id }) => id === categoryId)?.category_type;
}

/** A refusal with its status. */
function refused(reason: QuestionRefusal) {
  return fail(REFUSAL_STATUS[reason], { type: 'refused' as const, reason });
}

/** A logged failure. */
function refusedFailure(call: string) {
  log.error(`${LOG_PREFIX} An action did not complete.`, { call });
  return refused('failure');
}

/** A logged load failure. */
function loadFailure(call: string): { type: 'failure' } {
  log.error(`${LOG_PREFIX} The editor could not be loaded.`, { call });
  return { type: 'failure' };
}
