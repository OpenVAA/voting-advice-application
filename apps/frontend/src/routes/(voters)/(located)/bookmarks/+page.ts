/**
 * Lead to the results when the project's settings do not allow bookmarks.
 */

import { requireVoterTool } from '#lib/utils/requireVoterTool.ts';

export async function load({ parent, untrack, url }) {
  const { appSettingsData } = await parent();
  await requireVoterTool('bookmarks', { appSettingsData: await appSettingsData, search: untrack(() => url.search) });
}
