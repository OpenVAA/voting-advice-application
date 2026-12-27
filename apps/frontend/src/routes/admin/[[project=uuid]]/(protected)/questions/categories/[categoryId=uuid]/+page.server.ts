/**
 * Load one question category for the Admin App's category page.
 *
 * The load reads the category with its questions and the project's answer counts through the admin's own row-level security; the elections and constituencies its scope is chosen from are the root layout's. It answers the category exactly as the writer read it, its `updated_at` the version a save carries back, and `answerTotal`, the number of candidate and party answers to its questions, or null when the counts could not be read. A category this project does not have, or that the admin cannot see, is a 404, and a failed read of the category is a 500. A user the protected layout did not admit is answered with nothing and no call is made. The load never returns any part of the session.
 */

import { log } from '@openvaa/app-shared';
import { error } from '@sveltejs/kit';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { t } from '#lib/i18n/index.ts';
import { answerTotalOf } from '#lib/server/admin/answerTotal.ts';
import type { AdminQuestionCategoryRow } from '@openvaa/app-shared';

/** The prefix of every record this page logs. */
const LOG_PREFIX = '[Admin App question category]';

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
