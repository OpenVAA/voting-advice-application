/**
 * - Check if the nominations route is available
 * - Load the data used by the route
 */

import { dynamicSettings, staticSettings } from '@openvaa/app-shared';
import { createDataProvider } from '#lib/api/dataProvider.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { buildRoute, researchParamsOf } from '#lib/routes/index.ts';
import { projectOfLoad } from '#lib/utils/loadProject.ts';
import { mergeInitialAppSettings } from '#lib/utils/settings.ts';
import { leadFromViewNotOffered } from '#lib/voterFlow/follow.ts';
import { settingsOf } from '#lib/voterFlow/readFacts.ts';

export async function load({ parent, fetch, untrack, url }) {
  const lang = getLocale();

  // 1. Check if the nominations route is available
  const { appSettingsData, supabaseClient, projectId } = await parent();
  const appSettings = mergeInitialAppSettings(staticSettings, dynamicSettings, await appSettingsData);
  leadFromViewNotOffered('nominations', settingsOf(appSettings), (route) =>
    buildRoute({
      route,
      locale: lang,
      // The research parameters are read after the navigation ends, so the redirect carries them. They are read untracked, so that this load does not rerun when the search changes.
      ...untrack(() => researchParamsOf(url.searchParams))
    })
  );

  // 2. Load the data used by the route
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
