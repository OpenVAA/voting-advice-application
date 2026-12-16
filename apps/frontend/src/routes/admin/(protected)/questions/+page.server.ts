/**
 * Load the Admin App's question list: every category and question of the project, drafts included, with each question's answer counts and what the filters choose from.
 *
 * The load reads `url.searchParams` on purpose: the filters are in the URL, so a filtered view can be bookmarked, shared and reloaded. Admin pages are outside the voter app's `(located)` group, so its rule against tracked URL reads does not reach them. The filtering itself happens on the page, over the whole project's rows.
 *
 * Admission is the protected layout's. A user it does not admit is answered with empty lists and no read is made; the tables' row-level security shows drafts only to a caller with `project.edit_questions`, and the answer counts are refused in the database to anyone else.
 *
 * The rows are read from the tables, not through `get_questions`, which leaves drafts out. The rows, the answer counts, and the elections and constituencies are read in parallel. The load returns the parsed query, the rows exactly as the writer read them, the counts keyed by question id, and the elections, each with the ids of its constituencies, and the constituencies, named in the request's locale. When the counts cannot be read, `counts` is null and the list is still returned; when the elections or constituencies cannot be read, both are empty and the list is still returned; when the rows cannot be read, `error` is true. It never returns any part of the session.
 *
 * `created` names the category a create has just redirected here with `?created=<id>`, for the page's banner: the id is honoured only when it is one of the categories this load returned, and answered with the category's default-locale name; otherwise `created` is null.
 *
 * Two form actions publish and unpublish, each an `adminFormAction`, which runs the admin gate before the form is read. Each takes `id` and `draft` (`'true'` or `'false'`), reads the row again, re-checks its readiness before a publish, and writes with the version it has just read, never one the page sent; a write refused as `changed` is retried once after a fresh read. They answer:
 *
 * - `setQuestionDraft`: `{ type: 'done', notice, id }` with `notice` `published`, `publishedHidden` (its category is a draft) or `unpublished`;
 * - `setCategoryDraft`: `{ type: 'done', notice, id, count }` with `notice` `categoryPublished` or `categoryUnpublished` and `count` the category's non-draft questions;
 * - and either of them `fail(400)` for malformed input, `fail(404, { type: 'refused', reason: 'not-found' })`, `fail(422, { type: 'notReady', reasons })` with the readiness reason codes, `fail(409, { type: 'changed' })` after a second `changed`, 401 or 403 from the gate or a forbidden write, and 500 for a failed read or write.
 *
 * The `reorder` form action, an `adminFormAction`, stores a new order of every category and of every category's questions. It takes one field, `order`, the JSON of a reorder payload, which is parsed and checked against `QuestionReorderPayloadSchema` before the writer is called; the database writes it in one transaction or refuses it whole. It answers `{ type: 'reordered' }`, `fail(400, { type: 'invalid' })` for an order that is missing, not JSON, not a payload or refused as malformed by the database, `fail(409, { type: 'stale' })` when the order does not name exactly the stored categories and questions, 401 or 403 from the gate or a forbidden write, and `fail(500, { type: 'failed' })` for a failed write. No database message is passed on.
 *
 * Two form actions delete, each an `adminFormAction` taking `id`. The database decides what a delete takes with it: a question's answers are removed by its delete trigger, and a category's foreign key refuses the delete while questions still belong to it. They answer:
 *
 * - `deleteQuestion`: `{ type: 'done', notice: 'questionDeleted', id }`;
 * - `deleteCategory`: `{ type: 'done', notice: 'categoryDeleted', id }`, or `fail(422, { type: 'refused', reason: 'notEmpty' })` while questions belong to the category;
 * - and either of them `fail(400)` for a malformed id, `fail(404, { type: 'refused', reason: 'not-found' })`, 401 or 403 from the gate or a forbidden delete, and 500 for a failed delete.
 *
 * Three form actions export and import the project's questions, each an `adminFormAction`: `exportQuestions` answers the whole project as an interchange document, `checkImport` re-validates a posted import against the stored rows and their answers, and `commitImport` plans it again and writes it in one transaction. Their handlers and every reply they give are in `importActions.server.ts`.
 */

import { log, QuestionReorderPayloadSchema } from '@openvaa/app-shared';
import { fail } from '@sveltejs/kit';
import { parseQuestionListQuery } from '#lib/admin/questions/listQuery.ts';
import { categoryReadiness, questionReadiness } from '#lib/admin/questions/readiness.ts';
import { projectLocales } from '#lib/admin/questions/readinessMessages.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { badInput, forbidden, internalError } from '#lib/server/admin/actionFailures.ts';
import { adminFormAction } from '#lib/server/admin/requireAdminAction.ts';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import { checkImport, commitImport, exportQuestions } from './importActions.server';
import { readScopeChoices } from './scopeChoices.server';
import type { AdminQuestionCategoryRow, AdminQuestionRow, QuestionReorderPayload } from '@openvaa/app-shared';
import type { ReadinessReason } from '#lib/admin/questions/readiness.ts';
import type {
  AdminEntityUpdateOutcome,
  AnswerCountsOutcome,
  DeleteCategoryOutcome,
  DeleteOutcome
} from '#lib/api/adminWriter.ts';
import type { QuestionListConstituency, QuestionListElection } from './scopeChoices.server';

/** The prefix of every record this page logs. */
const LOG_PREFIX = '[Admin App questions]';

/** The project's locales, the default first, which readiness requires every name to be written in. */
const LOCALES: ReadonlyArray<string> = projectLocales();

/** How many times a write refused as `changed` is made in all, each after a fresh read. */
const WRITE_ATTEMPTS = 2;

/** The answer counts of the project's questions keyed by question id; a question with no entry has no count available. */
export type QuestionListCounts = Record<string, { candidates: number; organizations: number }>;

export async function load({ fetch, locals, parent, url }) {
  const query = parseQuestionListQuery(url.searchParams);
  const empty = {
    query,
    categories: new Array<AdminQuestionCategoryRow>(),
    questions: new Array<AdminQuestionRow>(),
    counts: null as QuestionListCounts | null,
    elections: new Array<QuestionListElection>(),
    constituencies: new Array<QuestionListConstituency>(),
    created: null as { id: string; name: string } | null,
    error: false
  };
  const { admitted } = await parent();
  if (!admitted) return empty;

  const writer = createAdminWriter({ fetch, locals });
  const [rows, counts, choices] = await Promise.all([
    writer.readQuestionManagement(),
    writer.questionAnswerCounts(),
    readScopeChoices({ fetch, locals })
  ]);
  if (rows.type !== 'success') return { ...empty, error: true };

  return {
    ...empty,
    categories: rows.categories,
    questions: rows.questions,
    counts: countsOf(counts),
    ...choices,
    created: createdOf(url.searchParams.get('created'), rows.categories)
  };
}

export const actions = {
  setQuestionDraft: adminFormAction(async (_event, form, writer) => {
    const id = uuidOf(form.get('id'));
    const draft = booleanOf(form.get('draft'));
    if (!id || draft === null) return badInput();
    for (let attempt = 1; ; attempt++) {
      const stored = await writer.getQuestion(id);
      if (stored.type === 'not-found') return notFound();
      if (stored.type !== 'success') return internalError(LOG_PREFIX, 'setQuestionDraft.read');
      if (!draft) {
        const reasons = questionReadiness(stored.question, LOCALES);
        if (reasons.length > 0) return notReady(reasons);
      }
      const outcome = await writer.setQuestionDraft(id, draft, stored.question.updated_at);
      if (outcome.type === 'saved') {
        const notice = draft ? 'unpublished' : stored.category.draft ? 'publishedHidden' : 'published';
        return { type: 'done' as const, notice, id };
      }
      if (outcome.type !== 'changed' || attempt >= WRITE_ATTEMPTS) return writeRefusal(outcome, 'setQuestionDraft');
    }
  }),

  /**
   * Publish or unpublish a category. Before a publish, readiness is checked on the category's own fields and on its non-draft questions as they are read at the time of the check; only the category row is written, so a question edited between the check and the write is not checked again. The questions keep their own draft flags.
   */
  setCategoryDraft: adminFormAction(async (_event, form, writer) => {
    const id = uuidOf(form.get('id'));
    const draft = booleanOf(form.get('draft'));
    if (!id || draft === null) return badInput();
    for (let attempt = 1; ; attempt++) {
      const stored = await writer.getQuestionCategory(id);
      if (stored.type === 'not-found') return notFound();
      if (stored.type !== 'success') return internalError(LOG_PREFIX, 'setCategoryDraft.read');
      if (!draft) {
        const reasons = categoryReadiness(stored.category, stored.questions, LOCALES);
        if (reasons.length > 0) return notReady(reasons);
      }
      const outcome = await writer.setCategoryDraft(id, draft, stored.category.updated_at);
      if (outcome.type === 'saved') {
        const notice = draft ? 'categoryUnpublished' : 'categoryPublished';
        const count = stored.questions.filter((question) => !question.draft).length;
        return { type: 'done' as const, notice, id, count };
      }
      if (outcome.type !== 'changed' || attempt >= WRITE_ATTEMPTS) return writeRefusal(outcome, 'setCategoryDraft');
    }
  }),

  /**
   * Delete a question. Its answers go with it: the `cascade_question_delete_to_answers` trigger removes them from every candidate and party in the same statement.
   */
  deleteQuestion: adminFormAction(async (_event, form, writer) => {
    const id = uuidOf(form.get('id'));
    if (!id) return badInput();
    const outcome = await writer.deleteQuestion(id);
    if (outcome.type === 'deleted') return { type: 'done' as const, notice: 'questionDeleted' as const, id };
    return deleteRefusal(outcome, 'deleteQuestion');
  }),

  /**
   * Delete a question category. The foreign key from its questions is the authority on whether it is empty: a delete while questions belong to it is refused with `notEmpty`, never checked by a count first.
   */
  deleteCategory: adminFormAction(async (_event, form, writer) => {
    const id = uuidOf(form.get('id'));
    if (!id) return badInput();
    const outcome = await writer.deleteQuestionCategory(id);
    if (outcome.type === 'deleted') return { type: 'done' as const, notice: 'categoryDeleted' as const, id };
    if (outcome.type === 'notEmpty') return fail(422, { type: 'refused' as const, reason: 'notEmpty' as const });
    return deleteRefusal(outcome, 'deleteCategory');
  }),

  /**
   * Store a new order of the project's categories and questions, sent as the JSON of one `order` field.
   */
  reorder: adminFormAction(async (_event, form, writer) => {
    const order = reorderPayloadOf(form.get('order'));
    if (!order) return fail(400, { type: 'invalid' as const });
    const outcome = await writer.reorderQuestions(order);
    if (outcome.type === 'saved') return { type: 'reordered' as const };
    if (outcome.type === 'stale') return fail(409, { type: 'stale' as const });
    if (outcome.type === 'forbidden') return forbidden();
    if (outcome.type === 'invalid') return fail(400, { type: 'invalid' as const });
    log.error(`${LOG_PREFIX} An action did not complete.`, { call: 'reorder' });
    return fail(500, { type: 'failed' as const });
  }),

  exportQuestions: adminFormAction(exportQuestions),
  checkImport: adminFormAction(checkImport),
  commitImport: adminFormAction(commitImport)
};

/** The reorder payload a form field holds as JSON, or null when it is missing, not JSON or not a payload. */
function reorderPayloadOf(value: FormDataEntryValue | null): QuestionReorderPayload | null {
  if (typeof value !== 'string') return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }
  const result = QuestionReorderPayloadSchema.safeParse(parsed);
  return result.success ? result.data : null;
}

/** A 404 for a row the admin cannot see in the project. */
function notFound() {
  return fail(404, { type: 'refused' as const, reason: 'not-found' as const });
}

/** A 422 for an item that may not be published yet, with the reasons as codes. */
function notReady(reasons: Array<ReadinessReason>) {
  return fail(422, { type: 'notReady' as const, reasons });
}

/** The answer to a write that did not save. */
function writeRefusal(outcome: Exclude<AdminEntityUpdateOutcome, { type: 'saved' }>, call: string) {
  if (outcome.type === 'changed') return fail(409, { type: 'changed' as const });
  if (outcome.type === 'forbidden') return forbidden();
  return internalError(LOG_PREFIX, call);
}

/** The answer to a delete that did not delete. */
function deleteRefusal(
  outcome: Exclude<DeleteOutcome | DeleteCategoryOutcome, { type: 'deleted' | 'notEmpty' }>,
  call: string
) {
  if (outcome.type === 'not-found') return notFound();
  if (outcome.type === 'forbidden') return forbidden();
  return internalError(LOG_PREFIX, call);
}

/** `true` or `false` from the literal texts, otherwise null. */
function booleanOf(value: FormDataEntryValue | null): boolean | null {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return null;
}

/** A canonical uuid, or null. */
function uuidOf(value: FormDataEntryValue | null): string | null {
  return isCanonicalUuid(value) ? value : null;
}

/** The counts as a plain object, which the load's serialization carries, or null when they could not be read. */
function countsOf(outcome: AnswerCountsOutcome): QuestionListCounts | null {
  return outcome.type === 'success' ? Object.fromEntries(outcome.counts) : null;
}

/** The category `?created=` names, when it is one of the loaded categories, with its default-locale name. */
function createdOf(
  id: string | null,
  categories: ReadonlyArray<AdminQuestionCategoryRow>
): { id: string; name: string } | null {
  if (!isCanonicalUuid(id)) return null;
  const category = categories.find((candidate) => candidate.id === id);
  return category ? { id: category.id, name: category.name?.[LOCALES[0]] ?? '' } : null;
}
