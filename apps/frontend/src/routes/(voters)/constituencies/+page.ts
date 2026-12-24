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
 * An address that names an election or a constituency the application does not hold is first redirected to itself without it.
 *
 * The rows are decided by `constituenciesStepOutcome` of `#lib/routes`, the shared module for the order of the selection; this load maps its outcome to the Voter App's routes.
 *
 * When the selector is shown and the few-nominations warning is shown on the picker, the load returns the confirmed nomination counts, from which the page warns about an election with few nominations in the constituency chosen for it. The counts are not read otherwise, and a failed read returns none, so the page shows no warning.
 */

import { fewNominationsWarningOn, log } from '@openvaa/app-shared';
import { error, redirect } from '@sveltejs/kit';
import { createDataProvider } from '#lib/api/dataProvider.ts';
import { t } from '#lib/i18n/index.ts';
import {
  addressWithoutUnknownIds,
  buildRoute,
  constituenciesStepOutcome,
  parseParams,
  researchParamsOf,
  selectionDataOf
} from '#lib/routes/index.ts';
import { projectOfLoad } from '#lib/utils/loadProject.ts';
import type { NominationCount } from '#lib/api/base/dataTypes.ts';
import type { Route } from '#lib/routes/index.ts';

export async function load({ fetch, parent, params, route, url }) {
  const { appSettingsData, constituencyData, electionData, projectId, supabaseClient } = await parent();
  // A temporary data root we use for implication
  const selectionData = selectionDataOf({
    appSettingsData: await appSettingsData,
    electionData: await electionData,
    constituencyData: await constituencyData
  });
  if (!selectionData) error(500, t('error.default'));
  const { appSettings, dataRoot } = selectionData;

  // The voter context reads the ids from the address, so one that names nothing would leave the page without a selection.
  const known = addressWithoutUnknownIds({ dataRoot, pathname: url.pathname, search: url.search });
  if (known) redirect(307, known);

  // Every election is on offer and `elections.disallowSelection` is honoured. A constituency is never implied while `startFromConstituencyGroup` is set: the constituency must then be selected, and the election selection comes after this page.
  const { electionId } = parseParams({ params, url });
  const outcome = constituenciesStepOutcome({
    dataRoot,
    appSettings,
    honourDisallowSelection: true,
    implyWithinChosenConstituencies: false,
    skipWhenFullyImplied: false,
    electionIds: electionId ? [electionId].flat() : undefined
  });

  // Deferred-target handling: forward the `?next=` target past auto-redirects on this page. `next` is not a persistent search param, so buildRoute strips it unless passed through `extraParams`.
  const nextSearch = url.searchParams.get('next');
  const nextForward: { next?: string } = nextSearch ? { next: nextSearch } : {};

  if (outcome.action === 'done') _redirect('Questions', nextForward);
  if (outcome.action === 'goto') _redirect('Elections', nextForward);
  // Show constituency selector
  let nominationCounts: Array<NominationCount> | undefined;
  if (fewNominationsWarningOn({ setting: appSettings.elections.fewNominationsWarning, place: 'picker' })) {
    try {
      nominationCounts = await createDataProvider({
        fetch,
        client: supabaseClient,
        projectId: projectOfLoad(projectId)
      }).getNominationCounts();
    } catch (e) {
      log.error('Could not read the nomination counts; no few-nominations warning is shown.', { err: e });
    }
  }
  return { nominationCounts };

  function _redirect(target: Route, extraParams?: Record<string, string | Array<string> | undefined>): never {
    // The research parameters are read after the navigation ends, so every redirect carries them.
    redirect(
      307,
      buildRoute(
        { route: target, ...researchParamsOf(url.searchParams), ...(extraParams ?? {}) },
        { params, route, url }
      )
    );
  }
}
