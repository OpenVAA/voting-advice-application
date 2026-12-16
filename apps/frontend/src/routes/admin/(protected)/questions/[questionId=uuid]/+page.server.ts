/**
 * Load one question for the Admin App's question editor, and the page's `save` action.
 *
 * The load reads the question, the project's categories and the question's answer counts through the admin's own row-level security, and the elections and constituencies its scope is chosen from. It answers the question exactly as the writer read it, its `updated_at` the version a save carries back; the categories in stored order; the candidates' and parties' answers to it, or null when they could not be counted; and the scope choices. A question this project does not have, or that the admin cannot see, is a 404, and a failed read of the question, the categories or the scope choices is a 500, so the form is never shown without the choices a save is checked against. A user the protected layout did not admit is answered with nothing and no call is made. The load never returns any part of the session.
 *
 * `save` is an `adminFormAction`, which runs the admin gate before the form is read and before a writer is built. The editor's server logic re-reads the question and parses the form again; this action only maps its reply. It answers:
 *
 * - `{ type: 'saved', version, movedTo }` with the new version, or the stored one when nothing changed, and the category the question was moved to and placed last in, if it was;
 * - `fail(400, { type: 'malformed' })` for a post no form of the editor could have sent, a missing version included;
 * - `fail(422, { type: 'invalid', errors, values })` with the field codes and the posted values, and nothing written;
 * - `fail(409, { type: 'changed', current, counts })` when the question was written since the page read it, with the question and its counts as they now are;
 * - `fail(409, { type: 'confirm', changes, counts })` when the save changes what stored answers mean and was not confirmed;
 * - `fail(400 | 403 | 404 | 409 | 500, { type: 'refused', reason })` when the write was refused, by its reason code;
 * - `fail(401 | 403, { type: 'error', error })` from the admin gate.
 */

import { log } from '@openvaa/app-shared';
import { error, fail } from '@sveltejs/kit';
import { projectLocales } from '#lib/admin/questions/readinessMessages.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { t } from '#lib/i18n/index.ts';
import { loadQuestionEditor, saveQuestionEdit } from '#lib/server/admin/questionEditor.ts';
import { adminFormAction } from '#lib/server/admin/requireAdminAction.ts';
import { readScopeChoices } from '../scopeChoices.server';
import type { AdminQuestionCategoryRow, AdminQuestionEditorRow } from '@openvaa/app-shared';
import type { AnswerTotals } from '#lib/server/admin/questionEditor.ts';
import type { QuestionListConstituency, QuestionListElection } from '../scopeChoices.server';
import type { Actions } from './$types';

/** The prefix of every record this page logs. */
const LOG_PREFIX = '[Admin App question editor page]';

/** The project's locales, the default first. */
const LOCALES: ReadonlyArray<string> = projectLocales();

export async function load({ fetch, locals, params, parent }) {
  const { admitted } = await parent();
  if (!admitted)
    return {
      question: null as AdminQuestionEditorRow | null,
      categories: new Array<AdminQuestionCategoryRow>(),
      counts: null as AnswerTotals,
      elections: new Array<QuestionListElection>(),
      constituencies: new Array<QuestionListConstituency>()
    };

  const writer = createAdminWriter({ fetch, locals });
  const [editor, choices] = await Promise.all([
    loadQuestionEditor({ writer, questionId: params.questionId, categoryParam: null }),
    readScopeChoices({ fetch, locals })
  ]);
  if (editor.type === 'not-found') error(404, t('error.404'));
  if (editor.type !== 'ok' || !choices) {
    log.error(`${LOG_PREFIX} The question could not be read.`, { question: editor.type, choices: !!choices });
    error(500, t('error.500'));
  }
  return {
    question: editor.question,
    categories: editor.categories,
    counts: editor.counts,
    ...choices
  };
}

export const actions = {
  save: adminFormAction(async ({ fetch, locals, params }, form, writer) => {
    const choices = await readScopeChoices({ fetch, locals });
    if (!choices) {
      log.error(`${LOG_PREFIX} An action did not complete.`, { call: 'save.scopeChoices' });
      return fail(500, { type: 'refused' as const, reason: 'failure' as const });
    }
    const reply = await saveQuestionEdit({
      writer,
      id: params.questionId,
      form,
      locales: LOCALES,
      defaultLocale: LOCALES[0],
      scope: choices
    });
    return reply.status === 200 ? reply.body : fail(reply.status, reply.body);
  })
} satisfies Actions;
