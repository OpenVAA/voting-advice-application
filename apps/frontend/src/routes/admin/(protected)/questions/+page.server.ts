/**
 * Load the Admin App's question list: every category and question of the project, drafts included, with each question's answer counts and what the filters choose from.
 *
 * The load reads `url.searchParams` on purpose: the filters are in the URL, so a filtered view can be bookmarked, shared and reloaded. Admin pages are outside the voter app's `(located)` group, so its rule against tracked URL reads does not reach them. The filtering itself happens on the page, over the whole project's rows.
 *
 * Admission is the protected layout's. A user it does not admit is answered with empty lists and no read is made; the tables' row-level security shows drafts only to a caller with `project.edit_questions`, and the answer counts are refused in the database to anyone else.
 *
 * The rows are read from the tables, not through `get_questions`, which leaves drafts out. The rows, the answer counts, and the elections and constituencies are read in parallel. The load returns the parsed query, the rows exactly as the writer read them, the counts keyed by question id, and the elections, each with the ids of its constituencies, and the constituencies, named in the request's locale. When the counts cannot be read, `counts` is null and the list is still returned; when the elections or constituencies cannot be read, both are empty and the list is still returned; when the rows cannot be read, `error` is true. It never returns any part of the session.
 *
 * Two form actions publish and unpublish, each an `adminFormAction`, which runs the admin gate before the form is read. Each takes `id` and `draft` (`'true'` or `'false'`), reads the row again, re-checks its readiness before a publish, and writes with the version it has just read, never one the page sent; a write refused as `changed` is retried once after a fresh read. They answer:
 *
 * - `setQuestionDraft`: `{ type: 'done', notice, id }` with `notice` `published`, `publishedHidden` (its category is a draft) or `unpublished`;
 * - `setCategoryDraft`: `{ type: 'done', notice, id, count }` with `notice` `categoryPublished` or `categoryUnpublished` and `count` the category's non-draft questions;
 * - and either of them `fail(400)` for malformed input, `fail(404, { type: 'refused', reason: 'not-found' })`, `fail(422, { type: 'notReady', reasons })` with the readiness reason codes, `fail(409, { type: 'changed' })` after a second `changed`, 401 or 403 from the gate or a forbidden write, and 500 for a failed read or write.
 *
 * Two form actions delete, each an `adminFormAction` taking `id`. The database decides what a delete takes with it: a question's answers are removed by its delete trigger, and a category's foreign key refuses the delete while questions still belong to it. They answer:
 *
 * - `deleteQuestion`: `{ type: 'done', notice: 'questionDeleted', id }`;
 * - `deleteCategory`: `{ type: 'done', notice: 'categoryDeleted', id }`, or `fail(422, { type: 'refused', reason: 'notEmpty' })` while questions belong to the category;
 * - and either of them `fail(400)` for a malformed id, `fail(404, { type: 'refused', reason: 'not-found' })`, 401 or 403 from the gate or a forbidden delete, and 500 for a failed delete.
 */

import { fail } from '@sveltejs/kit';
import { parseQuestionListQuery } from '#lib/admin/questions/listQuery.ts';
import { categoryReadiness, questionReadiness } from '#lib/admin/questions/readiness.ts';
import { projectLocales } from '#lib/admin/questions/readinessMessages.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { createDataProvider } from '#lib/api/dataProvider.ts';
import { isValidResult } from '#lib/api/utils/isValidResult.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { badInput, forbidden, internalError } from '#lib/server/admin/actionFailures.ts';
import { adminFormAction } from '#lib/server/admin/requireAdminAction.ts';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import type { AdminQuestionCategoryRow, AdminQuestionRow } from '@openvaa/app-shared';
import type { ReadinessReason } from '#lib/admin/questions/readiness.ts';
import type {
  AdminEntityUpdateOutcome,
  AnswerCountsOutcome,
  DeleteCategoryOutcome,
  DeleteOutcome
} from '#lib/api/adminWriter.ts';
import type { DPDataType } from '#lib/api/base/dataTypes.ts';

/** One election the list filters by, with the ids of the constituencies its constituency groups hold. */
export interface QuestionListElection {
  id: string;
  name: string;
  constituencyIds: Array<string>;
}

/** One constituency the list filters by. */
export interface QuestionListConstituency {
  id: string;
  name: string;
}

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
    error: false
  };
  const { admitted } = await parent();
  if (!admitted) return empty;

  const locale = getLocale();
  const writer = createAdminWriter({ fetch, locals });
  const dataProvider = createDataProvider({ fetch, locals });
  const [rows, counts, electionData, constituencyData] = await Promise.all([
    writer.readQuestionManagement(),
    writer.questionAnswerCounts(),
    dataProvider.getElectionData({ locale }).catch(asError),
    dataProvider.getConstituencyData({ locale }).catch(asError)
  ]);
  if (rows.type !== 'success') return { ...empty, error: true };

  return {
    ...empty,
    categories: rows.categories,
    questions: rows.questions,
    counts: countsOf(counts),
    ...filterChoicesOf(electionData, constituencyData)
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
  })
};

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

/** The elections, each with the constituency ids of its groups, and the constituencies; both empty when either read failed. */
function filterChoicesOf(
  electionData: DPDataType['elections'] | Error,
  constituencyData: DPDataType['constituencies'] | Error
): { elections: Array<QuestionListElection>; constituencies: Array<QuestionListConstituency> } {
  if (
    !isValidResult(electionData, { allowEmpty: true, dataKey: 'elections' }) ||
    !isValidResult(constituencyData, { allowEmpty: true, dataKey: 'constituencies' })
  )
    return { elections: [], constituencies: [] };
  const groups = new Map(constituencyData.groups.map((group) => [group.id, group.constituencyIds]));
  return {
    elections: electionData.map((election) => ({
      id: election.id,
      name: election.name ?? '',
      constituencyIds: [...new Set(election.constituencyGroupIds.flatMap((id) => groups.get(id) ?? []))]
    })),
    constituencies: constituencyData.constituencies.map(({ id, name }) => ({ id, name: name ?? '' }))
  };
}

/** A rejected read as an `Error`, which `isValidResult` reports and refuses. */
function asError(reason: unknown): Error {
  return reason instanceof Error ? reason : new Error('Read failed');
}
