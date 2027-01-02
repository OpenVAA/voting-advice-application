/**
 * Constituency selection loader
 *
 * Possibly redirect to another route. The behaviour depends on `appSettings.elections.startFromConstituencyGroup` and whether we have or can imply the `electionId` and `constituencyId` parameters.
 *
 * | `startFromConstituencyGroup` | `electionId`        | `constituencyId`    | Action                                   |
 * | ---------------------------- | ------------------- | ------------------- | ---------------------------------------- |
 * | Names a group                | Any                 | Any                 | Do nothing (show Constituency selector)  |
 * | Names none                   | Not set nor implied | Any                 | Redirect to Elections                    |
 * | Names none                   | Set or implied      | Implied             | Redirect to Questions                    |
 * | Names none                   | Set or implied      | Not implied         | Do nothing (show Constituency selector)  |
 *
 * Not implied = Set or not set as long as not implied. `startFromConstituencyGroup` names a group when `usesSingleConstituencyGroup` finds it among the constituency groups.
 * If `startFromConstituencyGroup` is set and both ids can be implied, the Election selector route will redirect to Questions, but we leave the decision to that route.
 *
 * The step is read by `readConstituenciesStep`, as it is where a view shows it in its place, and its rows are decided by `constituenciesStepOutcome` of `#lib/routes`, the shared module for the order of the selection. The view controller leads where the outcome says (`leadFromStep`), and this load writes what the address carries along.
 *
 * When the selector is shown and the few-nominations warning is shown on the picker, the load returns the confirmed nomination counts, from which the page warns about an election with few nominations in the constituency chosen for it. The counts are not read otherwise, and a failed read returns none, so the page shows no warning.
 */

import { error } from '@sveltejs/kit';
import { createDataProvider } from '#lib/api/dataProvider.ts';
import { t } from '#lib/i18n/index.ts';
import { buildRoute, researchParamsOf, selectionDataOf } from '#lib/routes/index.ts';
import { projectOfLoad } from '#lib/utils/loadProject.ts';
import { leadFromStep } from '#lib/voterFlow/follow.ts';
import { constituenciesStepOf, readConstituenciesStep } from '#lib/voterFlow/readStep.ts';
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

  const selection = selectionInForce(url, keptSelectionOfLoad(voterSelection));
  leadFromStep('constituencies', constituenciesStepOf({ ...selectionData, selection }), (target) =>
    buildRoute(
      // The research parameters are read after the navigation ends, so every redirect carries them.
      { route: target, ...researchParamsOf(url.searchParams), ...carrySelection(selection) },
      { params, route, url }
    )
  );
  return readConstituenciesStep({
    appSettings: selectionData.appSettings,
    readCounts: async () =>
      createDataProvider({ fetch, client: supabaseClient, projectId: projectOfLoad(projectId) }).getNominationCounts()
  });
}
