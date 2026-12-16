/**
 * The question editor's server logic, which the edit and create routes call with the admin's own writer.
 *
 * The server never trusts the browser: every post is parsed again with the shared form module, its category and scope ids checked against the project's own. A save re-reads the question, the categories and the answer counts, so a stale version is answered with the row as it now is, and a semantic change is checked again against that row and those counts: an answer that arrived after the page loaded does not bump the question's version, and without the re-check a save could change what it means unasked. The `custom_data` a save writes is the re-read object with only the form's own keys set or removed (`changedQuestionFields` builds it with `applyCustomDataPatch`), so a key a job stored is never lost. Every refusal is a code; no database text reaches a reply.
 */

import { keyBetween, log } from '@openvaa/app-shared';
import { changedQuestionFields, newQuestionFields, parseQuestionForm } from '#lib/admin/questions/questionForm.ts';
import { needsConfirmation, semanticDiff } from '#lib/admin/questions/semanticDiff.ts';
import { versionOf } from '#lib/server/admin/formFields.ts';
import type { AdminQuestionCategoryRow, AdminQuestionEditorRow } from '@openvaa/app-shared';
import type { QuestionFormError, QuestionFormModel, QuestionFormOptions } from '#lib/admin/questions/questionForm.ts';
import type { QuestionRefusal } from '#lib/admin/questions/questionRefusals.ts';
import type { SemanticChange } from '#lib/admin/questions/semanticDiff.ts';
import type { AnswerCountsOutcome, createAdminWriter, SaveQuestionOutcome } from '#lib/api/adminWriter.ts';

/** The writer methods the editor calls. */
export type QuestionEditorWriter = Pick<
  ReturnType<typeof createAdminWriter>,
  | 'getQuestionForEditor'
  | 'listQuestionCategories'
  | 'questionAnswerCounts'
  | 'lastQuestionSortOrder'
  | 'createQuestion'
  | 'saveQuestion'
>;

/** The elections and constituencies a question's scope may name. */
export type EditorScope = {
  elections: ReadonlyArray<{ id: string }>;
  constituencies: ReadonlyArray<{ id: string }>;
};

/** The candidates' and parties' answers to a question, or `null` when they could not be counted. */
export type AnswerTotals = { candidates: number; parties: number } | null;

/** What the editor page is loaded with: for a new question, `question` is `null` and `initialCategoryId` the category to preselect, if any. */
export type EditorLoad =
  | {
      type: 'ok';
      question: AdminQuestionEditorRow | null;
      categories: Array<AdminQuestionCategoryRow>;
      counts: AnswerTotals;
      initialCategoryId: string | null;
    }
  | { type: 'not-found' }
  | { type: 'failure' };

/** A refusal reply, with its HTTP status. */
type RefusedReply = { status: 403 | 404 | 409 | 400 | 500; body: { type: 'refused'; reason: QuestionRefusal } };

/**
 * The answer to a save, with the HTTP status it is sent with.
 *
 * - `saved` with the new version, or the stored one when nothing changed, and the category the question moved to, if it did;
 * - `malformed` for a post no form of the editor could have sent, a missing version included;
 * - `invalid` with the field codes and the posted model;
 * - `changed` when the question was written since the page read it, with the row and the counts as they now are;
 * - `confirm` when the save changes what stored answers mean and the post was not confirmed, with the changes and the counts;
 * - `refused` with the reason: `answers` 409, `invalid` 400, `forbidden` 403, `not-found` 404, `failure` 500.
 */
export type EditorReply =
  | { status: 200; body: { type: 'saved'; version: string; movedTo: string | null } }
  | { status: 400; body: { type: 'malformed' } }
  | { status: 422; body: { type: 'invalid'; errors: Array<QuestionFormError>; values: QuestionFormModel } }
  | { status: 409; body: { type: 'changed'; current: AdminQuestionEditorRow; counts: AnswerTotals } }
  | { status: 409; body: { type: 'confirm'; changes: Array<SemanticChange>; counts: AnswerTotals } }
  | RefusedReply;

/** The answer to a create, with the HTTP status it is sent with: `created` with the new question's id, or a reply of {@link EditorReply} a create can give. */
export type CreateReply =
  | { status: 303; body: { type: 'created'; id: string } }
  | Exclude<EditorReply, { body: { type: 'saved' | 'changed' | 'confirm' } }>;

/** What a save and a create are made with. */
interface PostOptions {
  /** The admin's own writer. */
  writer: QuestionEditorWriter;
  /** The posted form. */
  form: FormData;
  /** The project's locales. */
  locales: ReadonlyArray<string>;
  /** The locale the name and each choice label are required in. */
  defaultLocale: string;
  /** The project's elections and constituencies. */
  scope: EditorScope;
}

/** The prefix of every record this module logs. */
const LOG_PREFIX = '[Admin App question editor]';

/** The status each refusal is sent with. */
const REFUSAL_STATUS: Readonly<Record<QuestionRefusal, RefusedReply['status']>> = {
  answers: 409,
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
    writer.getQuestionForEditor(questionId),
    writer.listQuestionCategories(),
    writer.questionAnswerCounts()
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
 * The order: the version is read from the post; the question, the categories and the counts are re-read at once; the post is parsed against the project's categories and scope; a version that differs from the stored one is answered `changed` with nothing written; the changed columns are built over the re-read row; a semantic change to a question with answers, or with answers that could not be counted, is answered `confirm` unless the post carries `confirmed=true`; a question moved to another category is placed after every question there; and the changes are written with the posted version.
 * @param options - The writer, the question id, the posted form, the locales and the scope choices.
 * @returns The reply.
 */
export async function saveQuestionEdit(options: PostOptions & { id: string }): Promise<EditorReply> {
  const { writer, id, form, locales } = options;
  const expectedVersion = versionOf(form);
  if (!expectedVersion) return { status: 400, body: { type: 'malformed' } };

  const [read, categories, counts] = await Promise.all([
    writer.getQuestionForEditor(id),
    writer.listQuestionCategories(),
    writer.questionAnswerCounts()
  ]);
  if (read.type === 'not-found') return refused('not-found');
  if (read.type !== 'success') return refusedFailure('save.read');
  if (categories.type !== 'success') return refusedFailure('save.categories');
  const stored = read.question;

  const parsed = parseQuestionForm(form, formOptions(options, categories.categories));
  if (parsed.type === 'malformed') return { status: 400, body: { type: 'malformed' } };
  if (parsed.type === 'invalid')
    return { status: 422, body: { type: 'invalid', errors: parsed.errors, values: parsed.model } };
  const totals = totalsOf(counts, id);
  if (stored.updated_at !== expectedVersion)
    return { status: 409, body: { type: 'changed', current: stored, counts: totals } };

  const { model } = parsed;
  const changes = changedQuestionFields(stored, model, locales);
  if (Object.keys(changes).length === 0)
    return { status: 200, body: { type: 'saved', version: stored.updated_at, movedTo: null } };

  const storedCategoryType = categoryTypeOf(categories.categories, stored.category_id);
  const targetCategoryType = categoryTypeOf(categories.categories, model.category_id);
  if (!storedCategoryType || !targetCategoryType) return refusedFailure('save.categoryType');
  const semantic = semanticDiff({
    stored,
    storedCategoryType,
    model,
    targetCategoryType,
    locales,
    defaultLocale: options.defaultLocale
  });
  const confirmed = form.get('confirmed') === 'true';
  if (!confirmed && needsConfirmation(semantic, answerTotal(totals)))
    return { status: 409, body: { type: 'confirm', changes: semantic, counts: totals } };

  const moved = model.category_id !== stored.category_id;
  if (moved) {
    const last = await writer.lastQuestionSortOrder(model.category_id);
    const sortOrder = last.type === 'success' ? keyBetween(last.sortOrder, undefined) : undefined;
    if (sortOrder === undefined) return refusedFailure('save.placement');
    changes.sort_order = sortOrder;
  }

  const outcome = await writer.saveQuestion(id, changes, expectedVersion);
  return saveReply(outcome, writer, id, moved ? model.category_id : null);
}

/**
 * Create a question from the editor's form. The writer makes it a draft placed after every question of its category with a generated external id; only the form's own columns are passed.
 * @param options - The writer, the posted form, the locales and the scope choices.
 * @returns `created` with the new question's id, or a reply of {@link EditorReply}: `malformed`, `invalid`, or `refused` with `forbidden`, `invalid` or `failure`.
 */
export async function createQuestionFromForm(options: PostOptions): Promise<CreateReply> {
  const { writer, form, locales } = options;
  const categories = await writer.listQuestionCategories();
  if (categories.type !== 'success') return refusedFailure('create.categories');

  const parsed = parseQuestionForm(form, formOptions(options, categories.categories));
  if (parsed.type === 'malformed') return { status: 400, body: { type: 'malformed' } };
  if (parsed.type === 'invalid')
    return { status: 422, body: { type: 'invalid', errors: parsed.errors, values: parsed.model } };

  const outcome = await writer.createQuestion(newQuestionFields(parsed.model, locales));
  switch (outcome.type) {
    case 'created':
      return { status: 303, body: { type: 'created', id: outcome.id } };
    case 'failure':
      return refusedFailure('create.write');
    default:
      return refused(outcome.type);
  }
}

/** The reply to a write. `changed` re-reads the question and its counts, so the reply carries the row as it now is. */
async function saveReply(
  outcome: SaveQuestionOutcome,
  writer: QuestionEditorWriter,
  id: string,
  movedTo: string | null
): Promise<EditorReply> {
  switch (outcome.type) {
    case 'saved':
      return { status: 200, body: { type: 'saved', version: outcome.version, movedTo } };
    case 'changed': {
      const [current, counts] = await Promise.all([writer.getQuestionForEditor(id), writer.questionAnswerCounts()]);
      if (current.type === 'not-found') return refused('not-found');
      if (current.type !== 'success') return refusedFailure('save.reread');
      return { status: 409, body: { type: 'changed', current: current.question, counts: totalsOf(counts, id) } };
    }
    case 'failure':
      return refusedFailure('save.write');
    default:
      return refused(outcome.type);
  }
}

/** The options a post is parsed with: the project's locales, categories, elections and constituencies. */
function formOptions(options: PostOptions, categories: ReadonlyArray<AdminQuestionCategoryRow>): QuestionFormOptions {
  return {
    locales: options.locales,
    defaultLocale: options.defaultLocale,
    categoryIds: categories.map(({ id }) => id),
    electionIds: options.scope.elections.map(({ id }) => id),
    constituencyIds: options.scope.constituencies.map(({ id }) => id)
  };
}

/** A question's answer totals from a count read: zero when a successful read has no entry for it, `null` when the read failed. */
function totalsOf(counts: AnswerCountsOutcome, questionId: string): AnswerTotals {
  if (counts.type !== 'success') return null;
  const count = counts.counts.get(questionId);
  return { candidates: count?.candidates ?? 0, parties: count?.organizations ?? 0 };
}

/** The type of one of the project's categories, or `undefined` when the id is not among them. */
function categoryTypeOf(
  categories: ReadonlyArray<AdminQuestionCategoryRow>,
  categoryId: string
): AdminQuestionCategoryRow['category_type'] | undefined {
  return categories.find(({ id }) => id === categoryId)?.category_type;
}

/** The candidates' and parties' answers together, or `null` when they are unknown. */
function answerTotal(totals: AnswerTotals): number | null {
  return totals === null ? null : totals.candidates + totals.parties;
}

/** A refusal with its status. */
function refused(reason: QuestionRefusal): RefusedReply {
  return { status: REFUSAL_STATUS[reason], body: { type: 'refused', reason } };
}

/** A logged failure. */
function refusedFailure(call: string): RefusedReply {
  log.error(`${LOG_PREFIX} An action did not complete.`, { call });
  return refused('failure');
}

/** A logged load failure. */
function loadFailure(call: string): { type: 'failure' } {
  log.error(`${LOG_PREFIX} The editor could not be loaded.`, { call });
  return { type: 'failure' };
}
