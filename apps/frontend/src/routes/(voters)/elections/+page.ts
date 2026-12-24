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
 * An address that names an election or a constituency the application does not hold is first redirected to itself without it.
 *
 * The rows are decided by `electionsStepOutcome` of `#lib/routes`, the shared module for the order of the selection; this load maps its outcome to the Voter App's routes.
 */

import { fewNominationsWarningOn, log } from '@openvaa/app-shared';
import { error, redirect } from '@sveltejs/kit';
import { createDataProvider } from '#lib/api/dataProvider.ts';
import { t } from '#lib/i18n/index.ts';
import {
  addressWithoutUnknownIds,
  buildRoute,
  chosenConstituencies,
  electionsOnOfferByNominations,
  electionsStepOutcome,
  fewNominationTypesOf,
  parseParams,
  researchParamsOf,
  selectionDataOf
} from '#lib/routes/index.ts';
import { projectOfLoad } from '#lib/utils/loadProject.ts';
import type { FewNominationsEntityType } from '@openvaa/app-shared';
import type { Id } from '@openvaa/core';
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

  // `elections.disallowSelection` is honoured. A single election held in the selected constituencies is not treated as implied: the election selector is shown for it, so that the voter of a multi-election app learns that only that election is held there. A constituency is never implied here either: if `startFromConstituencyGroup` is set, the constituency must be selected.
  const { constituencyId } = parseParams({ params, url });
  const constituencyIds = constituencyId ? [constituencyId].flat() : undefined;
  const constituencies = chosenConstituencies({ dataRoot, constituencyIds });
  const fewNominationsWarning = appSettings.elections.fewNominationsWarning;
  const warnOnPicker = fewNominationsWarningOn({ setting: fewNominationsWarning, place: 'picker' });
  const entityTypes = appSettings.results.sections;

  // The counts are read only when they can change the outcome or the page.
  let counts: Array<NominationCount> | undefined;
  if (dataRoot.elections.length > 1 || warnOnPicker) {
    try {
      counts = await createDataProvider({
        fetch,
        client: supabaseClient,
        projectId: projectOfLoad(projectId)
      }).getNominationCounts();
    } catch (e) {
      log.error('Could not read the nomination counts; every election stays on offer.', { err: e });
    }
  }
  const offered = electionsOnOfferByNominations({
    counts,
    constituencies,
    entityTypes,
    elections: dataRoot.elections
  });

  const outcome = electionsStepOutcome({
    dataRoot,
    elections: offered,
    appSettings,
    honourDisallowSelection: true,
    implyWithinChosenConstituencies: false,
    skipWhenFullyImplied: false,
    constituencyIds
  });

  // Deferred-target handling: a `?next=` target from `(voters)/(located)/+layout.ts` is NOT a persistent search param, so it gets dropped by buildRoute's `filterPersistent` pass. Forward it explicitly so an auto-implied election still chains the deferred target through to /constituencies.
  const nextSearch = url.searchParams.get('next');
  const nextForward: { next?: string } = nextSearch ? { next: nextSearch } : {};

  // When the offer leaves elections out, the implied ones held in the chosen constituencies are named, because the Questions route would otherwise imply them from every election held there. An election on offer that is not held there is not named. At least one is held, because the offer is narrowed only when one is.
  const narrowed = offered.length < dataRoot.elections.length;
  if (outcome.action === 'done')
    _redirect('Questions', {
      ...(narrowed ? { electionId: dataRoot.getElectionsHeldIn(constituencies, offered).map((e) => e.id) } : {}),
      ...nextForward
    });
  // The implied `electionId` is passed forward so that /constituencies and the voter context's `selectedElections` see it without implying it again.
  if (outcome.action === 'goto')
    _redirect('Constituencies', {
      ...(outcome.electionIds ? { electionId: outcome.electionIds } : {}),
      ...nextForward
    });
  // Show election selector
  const offeredIds = new Set(offered.map((e) => e.id));
  const fewNominationTypesByElection: Record<Id, Array<FewNominationsEntityType>> = {};
  if (counts && warnOnPicker) {
    for (const election of offered) {
      const constituency = election.resolveConstituency(constituencies);
      if (!constituency) continue;
      const types = fewNominationTypesOf({
        counts,
        election,
        constituency,
        setting: fewNominationsWarning,
        entityTypes
      });
      if (types.length) fewNominationTypesByElection[election.id] = types;
    }
  }
  return {
    unavailableElectionIds: dataRoot.elections.filter((e) => !offeredIds.has(e.id)).map((e) => e.id),
    fewNominationTypesByElection
  };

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
