/**
 * Load the Admin App's question list: every category and question of the project, drafts included, with each question's answer counts.
 *
 * The load reads no part of the URL. The filters are in the URL, so a filtered view can be bookmarked, shared and reloaded, but the page reads and applies them over the whole project's rows, so a filter change does not run the load again. The elections and constituencies the filters choose from are the root layout's.
 *
 * Admission is the protected layout's. A user it does not admit is answered with empty lists and no read is made; the tables' row-level security shows drafts only to a caller with `project.edit_questions`, and the answer counts are refused in the database to anyone else.
 *
 * `drafts` holds what a language model or a connected program wrote and nobody has approved yet, so that it can be reviewed also in a project without the generation tools; it is undefined when it cannot be read.
 *
 * The rows are read from the tables, not through `get_questions`, which leaves drafts out. The rows and the answer counts are read in parallel. The load returns the rows exactly as the writer read them and the counts keyed by question id. When the counts cannot be read, `counts` is null and the list is still returned; when the rows cannot be read, `error` is true. It never returns any part of the session.
 */

import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { readAiDrafts } from '#lib/server/admin/features/aiDrafts.ts';
import type { AdminQuestionCategoryRow, AdminQuestionRow } from '@openvaa/app-shared';
import type { AnswerCountsOutcome, AnswerTotal } from '#lib/api/adminWriter.ts';
import type { AiDraftGroup } from '#lib/server/admin/features/aiDrafts.ts';

/** The answer counts of the project's questions keyed by question id; a question with no entry has no answers. */
export type QuestionListCounts = Record<string, AnswerTotal>;

export async function load({ fetch, locals, parent }) {
  const empty = {
    categories: new Array<AdminQuestionCategoryRow>(),
    questions: new Array<AdminQuestionRow>(),
    counts: null as QuestionListCounts | null,
    drafts: new Array<AiDraftGroup>() as Array<AiDraftGroup> | undefined,
    error: false
  };
  const { admitted } = await parent();
  if (!admitted) return empty;

  const writer = createAdminWriter({ fetch, locals });
  const [rows, counts, drafts] = await Promise.all([
    writer.listQuestionsAndCategories(),
    writer.getQuestionAnswerCounts(),
    readAiDrafts(writer, getLocale())
  ]);
  if (rows.type !== 'success') return { ...empty, error: true };

  return { categories: rows.categories, questions: rows.questions, counts: countsOf(counts), drafts, error: false };
}

/** The counts as a plain object, which the load's serialization carries, or null when they could not be read. */
function countsOf(outcome: AnswerCountsOutcome): QuestionListCounts | null {
  return outcome.type === 'success' ? Object.fromEntries(outcome.counts) : null;
}
