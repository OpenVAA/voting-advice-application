/**
 * Load the data used by the route.
 */

import { createDataProvider } from '#lib/api/dataProvider.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { projectOfLoad } from '#lib/utils/loadProject.ts';

export async function load({ parent, fetch }) {
  const lang = getLocale();

  const { supabaseClient, projectId } = await parent();

  const dataProvider = createDataProvider({ fetch, client: supabaseClient, projectId: projectOfLoad(projectId) });
  return {
    // Both promises below are returned UNAWAITED on purpose: they stream, and SvelteKit resolves them after this load returns. That is safe under per-request instancing because the promise captures THIS request's own adapter, which nothing else can rebind; do not "fix" it by awaiting.
    // Parity with the located layout loader: the all-nominations route is unscoped, so `getQuestionData` is called locale-only — `electionId` is optional in `GetQuestionsOptions`, and with none supplied all categories/questions are returned, which is correct for the unscoped all-nominations view.
    questionData: dataProvider
      .getQuestionData({
        locale: lang
      })
      .catch((e) => e),
    nominationData: dataProvider
      .getNominationData({
        locale: lang
      })
      .catch((e) => e)
  };
}
