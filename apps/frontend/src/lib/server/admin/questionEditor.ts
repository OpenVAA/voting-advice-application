/**
 * The question editor's server logic, which the page's load and the question Commands call with the admin's own writer.
 *
 * The server never trusts its caller: every question is validated again with the shared form module, its category and scope ids checked against the project's own. A save re-reads the question and the categories, so a stale version is answered with the row as it now is, and reads the answer counts only for a reply that shows them. The database decides whether a save needs a confirmation, because it changes what stored answers mean, and whether a published question stays complete. The `custom_data` a save writes is the re-read object with only the form's own keys set or removed (`changedQuestionFields` builds it with `applyCustomDataPatch`), so a key a job stored is never lost. Every refusal is a code; no database text reaches a reply.
 */

import { log } from '@openvaa/app-shared';
import { fail } from '@sveltejs/kit';
import { choicesForOther, sameChoices } from '#lib/admin/questions/choiceScale.ts';
import {
  buildChoices,
  changedQuestionFields,
  newQuestionFields,
  validateQuestionModel
} from '#lib/admin/questions/questionForm.ts';
import { semanticDiff, wordingChanges } from '#lib/admin/questions/semanticDiff.ts';
import type { AdminQuestionCategoryRow, AdminQuestionEditorRow, AdminQuestionRow } from '@openvaa/app-shared';
import type { ScaleQuestion, SharedQuestion } from '#lib/admin/questions/choiceScale.ts';
import type { QuestionFormModel, QuestionFormOptions } from '#lib/admin/questions/questionForm.ts';
import type { QuestionRefusal } from '#lib/admin/questions/questionRefusals.ts';
import type { EditorScope } from '#lib/admin/questions/scopeFields.ts';
import type {
  AnswerCountsOutcome,
  AnswerTotal,
  createAdminWriter,
  QuestionEdit,
  SaveQuestionOutcome
} from '#lib/api/adminWriter.ts';

/** The writer methods the editor calls. */
export type QuestionEditorWriter = Pick<
  ReturnType<typeof createAdminWriter>,
  | 'getQuestion'
  | 'listQuestionCategories'
  | 'listQuestionsAndCategories'
  | 'getQuestionAnswerCounts'
  | 'nextSortOrder'
  | 'createQuestion'
  | 'saveQuestion'
  | 'saveQuestions'
>;

/** What the editor page is loaded with: for a new question, `question` is `null` and `initialCategoryId` the category to preselect, if any. */
export type EditorLoad =
  | {
      type: 'ok';
      question: AdminQuestionEditorRow | null;
      categories: Array<AdminQuestionCategoryRow>;
      counts: AnswerTotal | null;
      initialCategoryId: string | null;
      /** The project's other scale questions, whose choices can be used in this one or changed with its. */
      scales: Array<ScaleQuestion>;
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
  failure: 500,
  sharedChanged: 409
};

/**
 * Load the editor. A question is read with the project's questions, categories and answer counts at once; a new question without the counts.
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
    const list = await writer.listQuestionsAndCategories();
    if (list.type !== 'success') return loadFailure('load.categories');
    const known = list.categories.some(({ id }) => id === categoryParam);
    return {
      type: 'ok',
      question: null,
      categories: list.categories,
      counts: null,
      initialCategoryId: known ? categoryParam : null,
      scales: scalesOf(list.questions, null, null)
    };
  }

  const [read, list, counts] = await Promise.all([
    writer.getQuestion(questionId),
    writer.listQuestionsAndCategories(),
    writer.getQuestionAnswerCounts()
  ]);
  if (read.type === 'not-found') return { type: 'not-found' };
  if (read.type !== 'success') return loadFailure('load.question');
  if (list.type !== 'success') return loadFailure('load.categories');
  return {
    type: 'ok',
    question: read.question,
    categories: list.categories,
    counts: totalsOf(counts, questionId),
    initialCategoryId: null,
    scales: scalesOf(list.questions, questionId, counts)
  };
}

/**
 * Save an edit of a question.
 *
 * The order: the question and the categories are re-read at once; the contents are validated against the project's categories and scope; a version that differs from the stored one is answered `changed` with nothing written; the changed columns are built over the re-read row; a question moved to another category is placed after every question there; and the changes are written with the given version, together with the choices of the questions named to share them, which must still have the same choices as this one, else `sharedChanged` and nothing is written. The database's refusals are answered `notReady`, for a published question that would lack something it did not lack before, and `confirm`, for a change of what stored answers mean, or of the wording they were given to, that is not `confirmed`. The answer counts are read only for a `changed` or `confirm` reply.
 * @param options - The writer, the question id, its new contents, the version they were edited from, whether a change of meaning was agreed to, the locales and the scope choices.
 * @returns `saved`, or a failure with a body of `QuestionEditorReplyBody`: `invalid` and `notReady` with 422, `changed` and `confirm` with 409, `refused` with its reason's status.
 */
export async function saveQuestionEdit(
  options: WriteOptions & {
    id: string;
    expectedVersion: string;
    confirmed: boolean;
    shareChoicesWith: ReadonlyArray<SharedQuestion>;
  }
) {
  const { writer, id, question: model, expectedVersion, confirmed, locales, scope } = options;
  if (!scope) return refusedFailure('save.scopeChoices');

  const [read, categories] = await Promise.all([writer.getQuestion(id), writer.listQuestionCategories()]);
  if (read.type === 'not-found') return refused('not-found');
  if (read.type !== 'success') return refusedFailure('save.read');
  if (categories.type !== 'success') return refusedFailure('save.categories');
  const stored = read.question;

  const errors = validateQuestionModel(model, formOptions(options, scope, categories.categories));
  if (errors.length > 0) return fail(422, { type: 'invalid' as const, errors, values: model });
  if (stored.updated_at !== expectedVersion) {
    const counts = totalsOf(await writer.getQuestionAnswerCounts(), id);
    return fail(409, { type: 'changed' as const, current: stored, counts });
  }

  const changes = changedQuestionFields(stored, model, locales);
  if (Object.keys(changes).length === 0)
    return { type: 'saved' as const, version: stored.updated_at, movedTo: null, sharedWith: 0 };
  const moved = model.category_id !== stored.category_id;
  if (moved) {
    const next = await writer.nextSortOrder(model.category_id);
    if (next.type === 'failure') return refusedFailure('save.placement');
    changes.sort_order = next.sortOrder;
  }

  let others: Array<QuestionEdit> = [];
  if (options.shareChoicesWith.length > 0 && changes.choices && stored.type === SCALE && model.type === SCALE) {
    const list = await writer.listQuestionsAndCategories();
    if (list.type !== 'success') return refusedFailure('save.shared');
    const edits = sharedEdits(options, stored, list.questions);
    if (!edits) return refused('sharedChanged');
    others = edits;
  }

  const outcome =
    others.length === 0
      ? await writer.saveQuestion(id, changes, expectedVersion, { confirmed })
      : await saveTogether(writer, { id, changes, expectedVersion }, others, confirmed);
  if (outcome.type === 'unconfirmed') {
    const storedCategoryType = categoryTypeOf(categories.categories, stored.category_id);
    const targetCategoryType = categoryTypeOf(categories.categories, model.category_id);
    if (!storedCategoryType || !targetCategoryType) return refusedFailure('save.categoryType');
    return fail(409, {
      type: 'confirm' as const,
      changes: semanticDiff({ stored, storedCategoryType, model, targetCategoryType, locales }),
      wording: wordingChanges(stored, model, locales),
      counts: togetherOf(await writer.getQuestionAnswerCounts(), [id, ...others.map((other) => other.id)]),
      questions: others.length + 1
    });
  }
  return saveReply(outcome, writer, { id, expectedVersion }, moved ? model.category_id : null, others.length);
}

/** The type of the questions whose choices are a scale. */
const SCALE = 'singleChoiceOrdinal';

/** The project's scale questions but `except`, with their answers where `counts` were asked for. */
function scalesOf(
  questions: ReadonlyArray<AdminQuestionRow>,
  except: string | null,
  counts: AnswerCountsOutcome | null
): Array<ScaleQuestion> {
  return questions.flatMap(({ id, name, type, choices, updated_at }) =>
    type === SCALE && choices?.length && id !== except
      ? [{ id, name, choices, updated_at, answers: counts && totalsOf(counts, id) }]
      : []
  );
}

/** The edits that give the new choices to the questions named to share them; null when one of them is gone, was written since it was read or has other choices. */
function sharedEdits(
  { question: model, shareChoicesWith, locales, id }: Parameters<typeof saveQuestionEdit>[0],
  stored: AdminQuestionEditorRow,
  questions: ReadonlyArray<AdminQuestionRow>
): Array<QuestionEdit> | null {
  const edits: Array<QuestionEdit> = [];
  for (const shared of shareChoicesWith) {
    if (shared.id === id) continue;
    const other = questions.find((question) => question.id === shared.id);
    if (
      !other?.choices ||
      !stored.choices ||
      other.type !== SCALE ||
      other.updated_at !== shared.expectedVersion ||
      !sameChoices(stored.choices, other.choices, locales[0])
    )
      return null;
    const choices = buildChoices(
      other.choices,
      { type: SCALE, choices: choicesForOther(stored.choices, other.choices, model.choices) },
      locales
    );
    edits.push({ ...shared, changes: { choices } });
  }
  return edits;
}

/** Save a question with those that share its choices, answered as the save of the one is. */
async function saveTogether(
  writer: QuestionEditorWriter,
  edit: QuestionEdit,
  others: ReadonlyArray<QuestionEdit>,
  confirmed: boolean
): Promise<SaveQuestionOutcome> {
  const outcome = await writer.saveQuestions([edit, ...others], { confirmed });
  return outcome.type === 'saved' ? { type: 'saved', version: outcome.versions[edit.id] } : outcome;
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

/** The reply to a write. `changed` re-reads the question and its counts, so the reply carries the row as it now is; when that has the version the save was made from, a question saved with it is the one that changed. */
async function saveReply(
  outcome: Exclude<SaveQuestionOutcome, { type: 'unconfirmed' }>,
  writer: QuestionEditorWriter,
  { id, expectedVersion }: { id: string; expectedVersion: string },
  movedTo: string | null,
  sharedWith: number
) {
  switch (outcome.type) {
    case 'saved':
      return { type: 'saved' as const, version: outcome.version, movedTo, sharedWith };
    case 'changed': {
      const [current, counts] = await Promise.all([writer.getQuestion(id), writer.getQuestionAnswerCounts()]);
      if (current.type === 'not-found') return refused('not-found');
      if (current.type !== 'success') return refusedFailure('save.reread');
      if (sharedWith > 0 && current.question.updated_at === expectedVersion) return refused('sharedChanged');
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

/** The answers to several questions together, `null` when the read failed. */
function togetherOf(counts: AnswerCountsOutcome, ids: ReadonlyArray<string>): AnswerTotal | null {
  if (counts.type !== 'success') return null;
  const total = { candidates: 0, organizations: 0 };
  for (const id of ids) {
    const own = counts.counts.get(id);
    total.candidates += own?.candidates ?? 0;
    total.organizations += own?.organizations ?? 0;
  }
  return total;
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
