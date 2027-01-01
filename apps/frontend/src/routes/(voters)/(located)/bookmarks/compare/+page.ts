/**
 * Lead to the results when the project's settings do not allow the comparison of bookmarks.
 */

import { requireVoterTool } from '#lib/utils/requireVoterTool.ts';

export async function load({ parent, untrack, url }) {
  const { appSettingsData } = await parent();
  await requireVoterTool('comparison', { appSettingsData: await appSettingsData, search: untrack(() => url.search) });
}
