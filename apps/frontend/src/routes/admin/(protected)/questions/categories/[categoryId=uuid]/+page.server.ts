/**
 * Load one question category for the Admin App's category page, and the page's `save` action.
 *
 * The load reads the category with its questions and the project's answer counts through the admin's own row-level security, and the elections and constituencies its scope is chosen from. It answers the category exactly as the writer read it, its `updated_at` the version a save carries back; `answerTotal`, the number of candidate and party answers to its questions, or null when the counts could not be read; and the scope choices. A category this project does not have, or that the admin cannot see, is a 404, and a failed read of the category or of the scope choices is a 500, so the form is never shown without the choices a save is checked against. A user the protected layout did not admit is answered with nothing and no call is made. The load never returns any part of the session.
 *
 * `save` is an `adminFormAction`, which runs the admin gate before the form is read and before a writer is built. It takes `expectedVersion` and the category form, and writes only the columns the form changes, merged over the stored row, with the version the form sent. It answers:
 *
 * - `{ type: 'saved', version }` with the new version, or with the stored one when nothing changed and nothing was written;
 * - `fail(409, { type: 'changed', current })` when the category was written since the page read it, with the category as it now is;
 * - `fail(422, { type: 'invalid', errors, values })` with the field codes and the posted values when the form is refused, and nothing is written;
 * - `fail(404, { type: 'refused', reason: 'not-found' })` for a category the admin cannot see;
 * - `fail(400 | 401 | 403 | 500, { type: 'error', error })` with a fixed text otherwise, 400 for a missing `expectedVersion`.
 */

import { log } from '@openvaa/app-shared';
import { error, fail } from '@sveltejs/kit';
import { changedCategoryFields, parseCategoryForm } from '#lib/admin/questions/categoryForm.ts';
import { projectLocales } from '#lib/admin/questions/readinessMessages.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { t } from '#lib/i18n/index.ts';
import { badInput, forbidden, internalError } from '#lib/server/admin/actionFailures.ts';
import { versionOf } from '#lib/server/admin/formFields.ts';
import { adminFormAction } from '#lib/server/admin/requireAdminAction.ts';
import { readScopeChoices } from '../../scopeChoices.server';
import type { AdminQuestionCategoryRow, AdminQuestionRow } from '@openvaa/app-shared';
import type { AnswerCountsOutcome, VersionedWriteOutcome } from '#lib/api/adminWriter.ts';
import type { QuestionListConstituency, QuestionListElection } from '../../scopeChoices.server';
import type { Actions } from './$types';

/** The prefix of every record this page logs. */
const LOG_PREFIX = '[Admin App question category]';

/** The project's locales, the default first. */
const LOCALES: ReadonlyArray<string> = projectLocales();

/** The admin writer the helpers below take. */
type AdminWriter = ReturnType<typeof createAdminWriter>;

export async function load({ fetch, locals, params, parent }) {
  const { admitted } = await parent();
  if (!admitted)
    return {
      category: null as AdminQuestionCategoryRow | null,
      answerTotal: null as number | null,
      elections: new Array<QuestionListElection>(),
      constituencies: new Array<QuestionListConstituency>()
    };

  const writer = createAdminWriter({ fetch, locals });
  const [read, counts, choices] = await Promise.all([
    writer.getQuestionCategory(params.categoryId),
    writer.getQuestionAnswerCounts(),
    readScopeChoices({ fetch, locals })
  ]);
  if (read.type === 'not-found') error(404, t('error.404'));
  if (read.type !== 'success' || !choices) {
    log.error(`${LOG_PREFIX} The category could not be read.`, { category: read.type, choices: !!choices });
    error(500, t('error.500'));
  }
  return {
    category: read.category as AdminQuestionCategoryRow | null,
    answerTotal: answerTotalOf(read.questions, counts),
    ...choices
  };
}

export const actions = {
  save: adminFormAction(async ({ fetch, locals, params }, form, writer) => {
    const id = params.categoryId;
    const expectedVersion = versionOf(form);
    if (!expectedVersion) return badInput();

    const [stored, choices] = await Promise.all([writer.getQuestionCategory(id), readScopeChoices({ fetch, locals })]);
    if (stored.type === 'not-found') return fail(404, { type: 'refused' as const, reason: 'not-found' as const });
    if (stored.type !== 'success') return internalError(LOG_PREFIX, 'save.read');
    if (!choices) return internalError(LOG_PREFIX, 'save.scopeChoices');

    const parsed = parseCategoryForm(form, {
      locales: LOCALES,
      defaultLocale: LOCALES[0],
      electionIds: choices.elections.map(({ id }) => id),
      constituencyIds: choices.constituencies.map(({ id }) => id)
    });
    if (parsed.type === 'invalid')
      return fail(422, { type: 'invalid' as const, errors: parsed.errors, values: parsed.values });
    if (stored.category.updated_at !== expectedVersion)
      return fail(409, { type: 'changed' as const, current: stored.category });

    const changes = changedCategoryFields(stored.category, parsed.fields, LOCALES);
    if (Object.keys(changes).length === 0) return { type: 'saved' as const, version: stored.category.updated_at };
    return writeAnswer(await writer.updateQuestionCategory(id, changes, expectedVersion), writer, id);
  })
} satisfies Actions;

/**
 * The answer to a category write. `changed` carries the category as it now is, read afresh.
 */
async function writeAnswer(outcome: VersionedWriteOutcome, writer: AdminWriter, id: string) {
  switch (outcome.type) {
    case 'saved':
      return { type: 'saved' as const, version: outcome.version };
    case 'changed': {
      const current = await writer.getQuestionCategory(id);
      if (current.type !== 'success') return internalError(LOG_PREFIX, 'save.reread');
      return fail(409, { type: 'changed' as const, current: current.category });
    }
    case 'forbidden':
      return forbidden();
    case 'failure':
      return internalError(LOG_PREFIX, 'save.write');
  }
}

/** The number of candidate and organization answers to the questions, or null when the counts could not be read. A question with no count has no answers. */
function answerTotalOf(
  questions: ReadonlyArray<Pick<AdminQuestionRow, 'id'>>,
  counts: AnswerCountsOutcome
): number | null {
  if (counts.type !== 'success') return null;
  let total = 0;
  for (const { id } of questions) {
    const count = counts.counts.get(id);
    total += (count?.candidates ?? 0) + (count?.organizations ?? 0);
  }
  return total;
}
