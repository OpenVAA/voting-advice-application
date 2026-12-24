/**
 * The voter front page's loader: the nomination counts, from which `IntroSteps` lists only the selection steps the voter will meet.
 *
 * They are read only when the page shows the steps (`frontPage.showSteps`) and there is more than one election, because a single election is always on offer. Without counts, as when a read fails, every election counts as on offer. The URL is not read.
 */

import { log } from '@openvaa/app-shared';
import { createDataProvider } from '#lib/api/dataProvider.ts';
import { selectionDataOf } from '#lib/routes/index.ts';
import type { NominationCount } from '#lib/api/base/dataTypes.ts';

export async function load({ fetch, parent }): Promise<{ nominationCounts?: Array<NominationCount> }> {
  const { appSettingsData, constituencyData, electionData, supabaseClient } = await parent();
  const selectionData = selectionDataOf({
    appSettingsData: await appSettingsData,
    electionData: await electionData,
    constituencyData: await constituencyData
  });
  if (!selectionData?.appSettings.frontPage.showSteps || selectionData.dataRoot.elections.length < 2) return {};
  try {
    return { nominationCounts: await createDataProvider({ fetch, client: supabaseClient }).getNominationCounts() };
  } catch (e) {
    log.error('Could not read the nomination counts; the steps are listed for every election.', { err: e });
    return {};
  }
}
