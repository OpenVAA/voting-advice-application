/**
 * Load one question category for the Admin App's category page, and the page's `save` action.
 *
 * The load reads the category with its questions and the project's answer counts through the admin's own row-level security; the elections and constituencies its scope is chosen from are the root layout's. It answers the category exactly as the writer read it, its `updated_at` the version a save carries back, and `answerTotal`, the number of candidate and party answers to its questions, or null when the counts could not be read. A category this project does not have, or that the admin cannot see, is a 404, and a failed read of the category is a 500. A user the protected layout did not admit is answered with nothing and no call is made. The load never returns any part of the session.
 *
 * `save` is an `adminFormAction`, which runs the admin gate before the form is read and before a writer is built. It takes `expectedVersion`, the category form and `confirmed`, re-reads the category, the project's answer counts and the elections and constituencies the posted scope is checked against, and writes only the columns the form changes, merged over the stored row, with the version the form sent. The type change is confirmed against the counts read here, because an answer that arrived after the page loaded does not bump the category's version. It answers:
 *
 * - `{ type: 'saved', version }` with the new version, or with the stored one when nothing changed and nothing was written;
 * - `fail(409, { type: 'changed', current })` when the category was written since the page read it, with the category as it now is;
 * - `fail(422, { type: 'invalid', errors, values })` with the field codes and the posted values when the form is refused, and nothing is written;
 * - `fail(422, { type: 'notReady', reasons, questionNames })` when the category is published and the save would leave it lacking what its publish required, with the readiness reason codes and the names of the questions they name;
 * - `fail(409, { type: 'confirm', total })` when the save changes the type of a category whose questions have answers, or whose answers could not be counted (`total` null), and the post does not carry `confirmed=true`;
 * - `fail(404, { type: 'refused', reason: 'not-found' })` for a category the admin cannot see;
 * - `fail(400 | 401 | 403 | 500, { type: 'error', error })` with a fixed text otherwise, 400 for a missing `expectedVersion`.
 */

import { log } from '@openvaa/app-shared';
import { error, fail } from '@sveltejs/kit';
import { changedCategoryFields, parseCategoryForm } from '#lib/admin/questions/categoryForm.ts';
import { categoryReadiness } from '#lib/admin/questions/readiness.ts';
import { projectLocales } from '#lib/admin/utils/localeNames.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { t } from '#lib/i18n/index.ts';
import { badInput, forbidden, internalError } from '#lib/server/admin/actionFailures.ts';
import { versionOf } from '#lib/server/admin/formFields.ts';
import { adminFormAction } from '#lib/server/admin/requireAdminAction.ts';
import { readScopeChoices } from '../../scopeChoices.server';
import type { AdminQuestionCategoryRow, AdminQuestionRow, LocalizedString } from '@openvaa/app-shared';
import type { ReadinessReason } from '#lib/admin/questions/readiness.ts';
import type { AnswerCountsOutcome, VersionedWriteOutcome } from '#lib/api/adminWriter.ts';
import type { Actions } from './$types';

/** The prefix of every record this page logs. */
const LOG_PREFIX = '[Admin App question category]';

/** The admin writer the helpers below take. */
type AdminWriter = ReturnType<typeof createAdminWriter>;

export async function load({ fetch, locals, params, parent }) {
  const { admitted } = await parent();
  if (!admitted)
    return {
      category: null as AdminQuestionCategoryRow | null,
      answerTotal: null as number | null
    };

  const writer = createAdminWriter({ fetch, locals });
  const [read, counts] = await Promise.all([
    writer.getQuestionCategory(params.categoryId),
    writer.getQuestionAnswerCounts()
  ]);
  if (read.type === 'not-found') error(404, t('error.404'));
  if (read.type !== 'success') {
    log.error(`${LOG_PREFIX} The category could not be read.`, { category: read.type });
    error(500, t('error.500'));
  }
  return {
    category: read.category as AdminQuestionCategoryRow | null,
    answerTotal: answerTotalOf(read.questions, counts)
  };
}

export const actions = {
  save: adminFormAction(async ({ fetch, locals, params }, form, writer) => {
    const id = params.categoryId;
    const expectedVersion = versionOf(form);
    if (!expectedVersion) return badInput();

    const [stored, counts, scope] = await Promise.all([
      writer.getQuestionCategory(id),
      writer.getQuestionAnswerCounts(),
      readScopeChoices({ fetch, locals })
    ]);
    if (stored.type === 'not-found') return fail(404, { type: 'refused' as const, reason: 'not-found' as const });
    if (stored.type !== 'success') return internalError(LOG_PREFIX, 'save.read');
    if (!scope) return internalError(LOG_PREFIX, 'save.scopeChoices');

    const locales = projectLocales();
    const parsed = parseCategoryForm(form, {
      locales,
      defaultLocale: locales[0],
      electionIds: choices.elections.map(({ id }) => id),
      constituencyIds: choices.constituencies.map(({ id }) => id)
    });
    if (parsed.type === 'invalid')
      return fail(422, { type: 'invalid' as const, errors: parsed.errors, values: parsed.values });
    if (stored.category.updated_at !== expectedVersion)
      return fail(409, { type: 'changed' as const, current: stored.category });

    const changes = changedCategoryFields(stored.category, parsed.fields, locales);
    if (Object.keys(changes).length === 0) return { type: 'saved' as const, version: stored.category.updated_at };
    if (!stored.category.draft) {
      const reasons = categoryReadiness({ ...stored.category, ...changes }, stored.questions, locales);
      if (reasons.length > 0) return notReady(reasons, stored.questions);
    }
    if (changes.category_type) {
      const total = answerTotalOf(stored.questions, counts);
      if (total !== 0 && form.get('confirmed') !== 'true') return fail(409, { type: 'confirm' as const, total });
    }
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

/** A 422 for a published category the save would leave not ready, with the reasons as codes and the names of the questions they name. */
function notReady(reasons: Array<ReadinessReason>, questions: ReadonlyArray<AdminQuestionRow>) {
  const named = new Set(reasons.flatMap((reason) => (reason.code === 'questionsNotReady' ? reason.questionIds : [])));
  const questionNames: Record<string, LocalizedString | null> = Object.fromEntries(
    questions.filter(({ id }) => named.has(id)).map(({ id, name }) => [id, name])
  );
  return fail(422, { type: 'notReady' as const, reasons, questionNames });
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
