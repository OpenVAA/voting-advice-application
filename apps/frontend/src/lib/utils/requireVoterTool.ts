import { dynamicSettings, resolveVoterTools, staticSettings } from '@openvaa/app-shared';
import { redirect } from '@sveltejs/kit';
import { getLocale } from '#lib/paraglide/runtime.js';
import { buildRoute } from '#lib/routes/index.ts';
import { mergeInitialAppSettings } from './settings';
import type { VoterTools } from '@openvaa/app-shared';

/**
 * Lead to the results when the project's settings do not allow a voter tool. For the `load` of the tool's page.
 * @param options.appSettingsData - The stored settings, as the root layout loads them.
 * @param options.search - The search of the page's address, which the results keep.
 */
export async function requireVoterTool(
  tool: keyof VoterTools,
  { appSettingsData, search }: { appSettingsData: Parameters<typeof mergeInitialAppSettings>[2]; search: string }
): Promise<void> {
  const appSettings = mergeInitialAppSettings(staticSettings, dynamicSettings, appSettingsData);
  if (!resolveVoterTools(appSettings)[tool])
    redirect(307, buildRoute({ route: 'Results', locale: getLocale() }, { url: { search } }));
}
