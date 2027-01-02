/**
 * Load the Admin App's new-question page.
 *
 * The load reads the project's categories and its scale questions, whose choices the new one can take, through the admin's own row-level security; the elections and constituencies the new question's scope is chosen from are the root layout's. The `category` query names the category to preselect; it is preselected only when it is one of the project's categories, and otherwise nothing is. A failed read of the categories is a 500. A user the protected layout did not admit is answered with no categories and no call is made.
 */

import { log } from '@openvaa/app-shared';
import { error } from '@sveltejs/kit';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { t } from '#lib/i18n/index.ts';
import { loadQuestionEditor } from '#lib/server/admin/questionEditor.ts';
import type { AdminQuestionCategoryRow } from '@openvaa/app-shared';
import type { ScaleQuestion } from '#lib/admin/questions/choiceScale.ts';

/** The prefix of every record this page logs. */
const LOG_PREFIX = '[Admin App new question page]';

export async function load({ fetch, locals, parent, url }) {
  const { admitted } = await parent();
  if (!admitted)
    return {
      categories: new Array<AdminQuestionCategoryRow>(),
      initialCategoryId: null as string | null,
      scaleQuestions: new Array<ScaleQuestion>()
    };

  const writer = createAdminWriter({ fetch, locals });
  const editor = await loadQuestionEditor({
    writer,
    questionId: null,
    categoryParam: url.searchParams.get('category')
  });
  if (editor.type !== 'ok') {
    log.error(`${LOG_PREFIX} The categories could not be read.`, { categories: editor.type });
    error(500, t('error.500'));
  }
  return {
    categories: editor.categories,
    initialCategoryId: editor.initialCategoryId,
    scaleQuestions: editor.scaleQuestions
  };
}
