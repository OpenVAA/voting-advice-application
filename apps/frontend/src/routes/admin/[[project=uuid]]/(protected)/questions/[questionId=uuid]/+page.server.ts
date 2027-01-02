/**
 * Load one question for the Admin App's question editor.
 *
 * The load reads the question, the project's categories and the question's answer counts through the admin's own row-level security; the elections and constituencies its scope is chosen from are the root layout's. It answers the question exactly as the writer read it, its `updated_at` the version a save carries back; the categories in stored order; the candidates' and parties' answers to it, or null when they could not be counted; and the project's other scale questions. A question this project does not have, or that the admin cannot see, is a 404, and a failed read of the question or the categories is a 500. A user the protected layout did not admit is answered with nothing and no call is made. The load never returns any part of the session.
 */

import { log } from '@openvaa/app-shared';
import { error } from '@sveltejs/kit';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { t } from '#lib/i18n/index.ts';
import { loadQuestionEditor } from '#lib/server/admin/questionEditor.ts';
import type { AdminQuestionCategoryRow, AdminQuestionEditorRow } from '@openvaa/app-shared';
import type { ScaleQuestion } from '#lib/admin/questions/choiceScale.ts';
import type { AnswerTotal } from '#lib/api/adminWriter.ts';

/** The prefix of every record this page logs. */
const LOG_PREFIX = '[Admin App question editor page]';

export async function load({ fetch, locals, params, parent }) {
  const { admitted } = await parent();
  if (!admitted)
    return {
      question: null as AdminQuestionEditorRow | null,
      categories: new Array<AdminQuestionCategoryRow>(),
      counts: null as AnswerTotal | null,
      scaleQuestions: new Array<ScaleQuestion>()
    };

  const writer = createAdminWriter({ fetch, locals });
  const editor = await loadQuestionEditor({ writer, questionId: params.questionId, categoryParam: null });
  if (editor.type === 'not-found') error(404, t('error.404'));
  if (editor.type !== 'ok') {
    log.error(`${LOG_PREFIX} The question could not be read.`, { question: editor.type });
    error(500, t('error.500'));
  }
  return {
    question: editor.question,
    categories: editor.categories,
    counts: editor.counts,
    scaleQuestions: editor.scaleQuestions
  };
}
