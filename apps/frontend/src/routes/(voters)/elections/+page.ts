/**
 * Election selection loader
 *
 * Possibly redirect to another route. The behaviour depends on `appSettings.elections.startFromConstituencyGroup` and whether we have or can imply the `electionId` and `constituencyId` parameters.
 *
 * | `startFromConstituencyGroup` | `electionId`       | `constituencyId`    | Action                               |
 * | ---------------------------- | ------------------ | ------------------- | ------------------------------------ |
 * | Names a group                | Implied            | Set                 | Redirect to Questions                |
 * | Names a group                | Not implied        | Set                 | Do nothing (show Election selector)  |
 * | Names a group                | Any                | Not set             | Redirect to Constituencies           |
 * | Names none                   | Implied            | Any                 | Redirect to Constituencies           |
 * | Names none                   | Not implied        | Any                 | Do nothing (show Election selector)  |
 *
 * Not implied = Set or not set as long as not implied. `startFromConstituencyGroup` names a group when `usesSingleConstituencyGroup` finds it among the constituency groups.
 * If `startFromConstituencyGroup` is not set and both ids can be implied, the Constituency selector route will redirect to Questions, but we leave the decision to that route.
 *
 * An election is implied when it is the only one on offer, or when `elections.disallowSelection` implies every election on offer. The elections on offer are decided by their confirmed nominations (see `electionsOnOfferByNominations` of `#lib/routes`): an election held in the chosen constituency, or any election while none is chosen, that has no nomination of the entity types the results show is left out, so when that leaves one election it is implied and the selector is skipped. An election that is not held in the chosen constituency stays on offer, so the selector can be shown with a single selectable election. When none has nominations, or the counts cannot be read, every election is on offer.
 *
 * When the selector is shown, the load returns the ids of the elections left out of the offer, which the page lists as unavailable, and, when the few-nominations warning is shown on the picker, the entity types each election has few nominations of in the constituency the choice resolves it to.
 *
 * The step is read by `readElectionsStep`, as it is where a view shows it in its place, and its rows are decided by `electionsStepOutcome` of `#lib/routes`, the shared module for the order of the selection. The view controller leads where the outcome says (`leadFromStep`), and this load writes what the address carries along.
 */

import { error } from '@sveltejs/kit';
import { createDataProvider } from '#lib/api/dataProvider.ts';
import { t } from '#lib/i18n/index.ts';
import { buildRoute, researchParamsOf, selectionDataOf } from '#lib/routes/index.ts';
import { projectOfLoad } from '#lib/utils/loadProject.ts';
import { leadFromStep } from '#lib/voterFlow/follow.ts';
import { readElectionsStep } from '#lib/voterFlow/readStep.ts';
import { carrySelection, keptSelectionOfLoad, selectionInForce } from '#lib/voterFlow/selectionCookie.ts';

export async function load({ fetch, parent, params, route, url }) {
  const { appSettingsData, constituencyData, electionData, projectId, supabaseClient, voterSelection } = await parent();
  // A temporary data root we use for implication
  const selectionData = selectionDataOf({
    appSettingsData: await appSettingsData,
    electionData: await electionData,
    constituencyData: await constituencyData
  });
  if (!selectionData) error(500, t('error.default'));

  const { outcome, leaveWith, data } = await readElectionsStep({
    ...selectionData,
    selection: selectionInForce(url, keptSelectionOfLoad(voterSelection)),
    readCounts: async () =>
      createDataProvider({ fetch, client: supabaseClient, projectId: projectOfLoad(projectId) }).getNominationCounts()
  });
  leadFromStep('elections', outcome, (target) =>
    buildRoute(
      // The research parameters are read after the navigation ends, so every redirect carries them.
      { route: target, ...researchParamsOf(url.searchParams), ...carrySelection(leaveWith) },
      { params, route, url }
    )
  );
  return data;
}
