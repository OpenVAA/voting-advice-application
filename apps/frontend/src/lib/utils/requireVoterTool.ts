import { dynamicSettings, staticSettings } from '@openvaa/app-shared';
import { getLocale } from '#lib/paraglide/runtime.js';
import { buildRoute } from '#lib/routes/index.ts';
import { leadFromViewNotOffered } from '#lib/voterFlow/follow.ts';
import { settingsOf } from '#lib/voterFlow/readFacts.ts';
import { mergeInitialAppSettings } from './settings';

/**
 * Lead to the results when the project's settings do not allow a voter tool. For the `load` of the tool's page.
 * @param options.appSettingsData - The stored settings, as the root layout loads them.
 * @param options.search - The search of the page's address, which the results keep.
 */
export async function requireVoterTool(
  tool: 'bookmarks' | 'comparison',
  { appSettingsData, search }: { appSettingsData: Parameters<typeof mergeInitialAppSettings>[2]; search: string }
): Promise<void> {
  const appSettings = mergeInitialAppSettings(staticSettings, dynamicSettings, appSettingsData);
  leadFromViewNotOffered(tool, settingsOf(appSettings), (route) =>
    buildRoute({ route, locale: getLocale() }, { url: { search } })
  );
}
