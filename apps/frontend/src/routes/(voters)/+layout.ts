/**
 * Redirect an address that names an election or a constituency the application does not hold, such as an old link's, to the same address without it.
 *
 * The election is named in the search or, on a results page, in the path. The voter context and the loads below this one read the ids from the address, so this holds for every page of the Voter App. A load below that awaits `parent()` waits for this check too.
 */

import { redirect } from '@sveltejs/kit';
import { addressWithoutUnknownIds, parseParams, selectionDataOf } from '#lib/routes/index.ts';

export async function load({ data, params, parent, untrack, url }) {
  // What this load returns is the data of this layout, so the server load's is handed on.
  const handedOn = { voterSelection: data.voterSelection };
  // Read untracked, so that this load does not rerun on every navigation within the Voter App. The application's own pages offer only ids it holds.
  const { electionTab, pathname, search } = untrack(() => ({
    electionTab: params.electionTab,
    pathname: url.pathname,
    search: url.search
  }));
  const { electionId, constituencyId } = parseParams({ url: { search } });
  if (!electionId?.length && !constituencyId?.length && !electionTab) return handedOn;

  const { appSettingsData, constituencyData, electionData } = await parent();
  const selectionData = selectionDataOf({
    appSettingsData: await appSettingsData,
    electionData: await electionData,
    constituencyData: await constituencyData
  });
  // The root layout shows the error of a failed read.
  if (!selectionData) return handedOn;
  const { appSettings, dataRoot } = selectionData;

  // A closed project answers no elections to compare the ids with, so a full selection is kept for when it opens. A single id is still checked, because implying the other one from an unknown id throws.
  if (appSettings.projectClosed && electionId?.length && constituencyId?.length) return handedOn;

  const known = addressWithoutUnknownIds({ dataRoot, pathname, search, electionTab });
  if (known) redirect(307, known);
  return handedOn;
}
