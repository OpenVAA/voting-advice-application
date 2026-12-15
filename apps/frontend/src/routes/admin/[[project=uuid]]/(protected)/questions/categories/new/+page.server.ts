/**
 * Load the Admin App's new-category page, and its `save` action.
 *
 * The load answers the elections and constituencies the new category's scope is chosen from. A failed read of them is a 500, so the form is never shown without the choices a save is checked against. A user the protected layout did not admit is answered with empty choices and no call is made.
 *
 * `save` is an `adminFormAction`, which runs the admin gate before the form is read and before a writer is built. The category is created through the admin's own row-level security as a draft, after every stored category, with an external id the writer generates; the form names none of these. It answers:
 *
 * - a 303 redirect to the question list with `?created=<id>`, which the list reads to name the new category;
 * - `fail(422, { type: 'invalid', errors, values })` with the field codes and the posted values when the form is refused, and nothing is written;
 * - `fail(401 | 403 | 500, { type: 'error', error })` with a fixed text otherwise.
 */

import { log } from '@openvaa/app-shared';
import { error, fail, redirect } from '@sveltejs/kit';
import { newCategoryFields, parseCategoryForm } from '#lib/admin/questions/categoryForm.ts';
import { projectLocales } from '#lib/admin/questions/readinessMessages.ts';
import { t } from '#lib/i18n/index.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { buildRoute } from '#lib/routes/index.ts';
import { forbidden, internalError } from '#lib/server/admin/actionFailures.ts';
import { adminFormAction } from '#lib/server/admin/requireAdminAction.ts';
import { readScopeChoices } from '../../scopeChoices.server';
import type { QuestionListConstituency, QuestionListElection } from '../../scopeChoices.server';
import type { Actions } from './$types';

/** The prefix of every record this page logs. */
const LOG_PREFIX = '[Admin App new question category]';

/** The project's locales, the default first. */
const LOCALES: ReadonlyArray<string> = projectLocales();

export async function load({ fetch, locals, parent }) {
  const { admitted } = await parent();
  if (!admitted)
    return { elections: new Array<QuestionListElection>(), constituencies: new Array<QuestionListConstituency>() };
  const choices = await readScopeChoices({ fetch, locals });
  if (!choices) {
    log.error(`${LOG_PREFIX} The elections and constituencies could not be read.`);
    error(500, t('error.500'));
  }
  return choices;
}

export const actions = {
  save: adminFormAction(async ({ fetch, locals, params }, form, writer) => {
    const choices = await readScopeChoices({ fetch, locals });
    if (!choices) return internalError(LOG_PREFIX, 'save.scopeChoices');

    const parsed = parseCategoryForm(form, {
      locales: LOCALES,
      defaultLocale: LOCALES[0],
      electionIds: choices.elections.map(({ id }) => id),
      constituencyIds: choices.constituencies.map(({ id }) => id)
    });
    if (parsed.type === 'invalid')
      return fail(422, { type: 'invalid' as const, errors: parsed.errors, values: parsed.values });

    const outcome = await writer.createQuestionCategory(newCategoryFields(parsed.fields, LOCALES));
    if (outcome.type === 'forbidden') return forbidden();
    if (outcome.type === 'failure') return internalError(LOG_PREFIX, 'save.create');
    // A server action has no current page to carry params over from, so the project the URL names is passed on by hand.
    const list = buildRoute({ route: 'AdminAppQuestions', project: params.project, locale: getLocale() });
    redirect(303, `${list}?created=${encodeURIComponent(outcome.id)}`);
  })
} satisfies Actions;
