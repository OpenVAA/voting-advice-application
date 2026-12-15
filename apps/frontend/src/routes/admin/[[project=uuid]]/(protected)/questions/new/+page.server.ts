/**
 * Load the Admin App's new-question page, and its `save` action.
 *
 * The load reads the project's categories through the admin's own row-level security, and the elections and constituencies the new question's scope is chosen from. The `category` query names the category to preselect; it is preselected only when it is one of the project's categories, and otherwise nothing is. A failed read of the categories or the scope choices is a 500, so the form is never shown without the choices a save is checked against. A user the protected layout did not admit is answered with empty choices and no call is made.
 *
 * `save` is an `adminFormAction`, which runs the admin gate before the form is read and before a writer is built. The editor's server logic parses the form and creates the question through the admin's own row-level security as a draft, after every question of its category, with an external id it generates. Each choice keeps the id the form generated for it, unless that id is not of the generated shape, when the server generates one instead. It answers:
 *
 * - a 303 redirect to the new question's editor with `?created=1`, which the editor reads to say the question was added;
 * - `fail(400, { type: 'malformed' })` for a post no form of the editor could have sent;
 * - `fail(422, { type: 'invalid', errors, values })` with the field codes and the posted values, and nothing written;
 * - `fail(400 | 403 | 500, { type: 'refused', reason })` when the write was refused, by its reason code;
 * - `fail(401 | 403, { type: 'error', error })` from the admin gate.
 */

import { log } from '@openvaa/app-shared';
import { error, fail, redirect } from '@sveltejs/kit';
import { projectLocales } from '#lib/admin/questions/readinessMessages.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { t } from '#lib/i18n/index.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { buildRoute } from '#lib/routes/index.ts';
import { createQuestionFromForm, loadQuestionEditor } from '#lib/server/admin/questionEditor.ts';
import { adminFormAction } from '#lib/server/admin/requireAdminAction.ts';
import { readScopeChoices } from '../scopeChoices.server';
import type { AdminQuestionCategoryRow } from '@openvaa/app-shared';
import type { QuestionListConstituency, QuestionListElection } from '../scopeChoices.server';
import type { Actions } from './$types';

/** The prefix of every record this page logs. */
const LOG_PREFIX = '[Admin App new question page]';

/** The project's locales, the default first. */
const LOCALES: ReadonlyArray<string> = projectLocales();

export async function load({ fetch, locals, parent, url }) {
  const { admitted } = await parent();
  if (!admitted)
    return {
      categories: new Array<AdminQuestionCategoryRow>(),
      initialCategoryId: null as string | null,
      elections: new Array<QuestionListElection>(),
      constituencies: new Array<QuestionListConstituency>()
    };

  const writer = createAdminWriter({ fetch, locals });
  const [editor, choices] = await Promise.all([
    loadQuestionEditor({ writer, questionId: null, categoryParam: url.searchParams.get('category') }),
    readScopeChoices({ fetch, locals })
  ]);
  if (editor.type !== 'ok' || !choices) {
    log.error(`${LOG_PREFIX} The categories could not be read.`, { categories: editor.type, choices: !!choices });
    error(500, t('error.500'));
  }
  return {
    categories: editor.categories,
    initialCategoryId: editor.initialCategoryId,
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
    const reply = await createQuestionFromForm({
      writer,
      form,
      locales: LOCALES,
      defaultLocale: LOCALES[0],
      scope: choices
    });
    if (reply.status !== 303) return fail(reply.status, reply.body);
    // A server action has no current page to carry params over from, so the project the URL names is passed on by hand.
    const editorPath = buildRoute({
      route: 'AdminAppQuestion',
      questionId: reply.body.id,
      project: params.project,
      locale: getLocale()
    });
    redirect(303, `${editorPath}?created=1`);
  })
} satisfies Actions;
