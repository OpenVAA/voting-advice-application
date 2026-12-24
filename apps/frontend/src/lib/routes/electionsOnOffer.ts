/**
 * Which elections the Voter App's election step offers, judged by the confirmed nominations the elections have, which steps of the selection that leaves, and which of the elections have only a few nominations.
 *
 * An election that is held in the chosen constituencies, or any election when none is chosen, and has no nomination of the entity types the results show is left out of the offer. Its count is taken in the constituency the voter's choice resolves it to (see `Election.resolveConstituency`), and over the whole election when the choice resolves it to none, because no nomination overall means none anywhere. When no election so judged has a nomination, or the counts could not be read, every election stays on offer, so that the voter is never left with nothing to choose.
 *
 * CALLER CONTRACT: every function is handed values, never a context, and is pure. Tested in `electionsOnOffer.test.ts`.
 */

import { FEW_NOMINATIONS_ENTITY_TYPES, fewNominationTypes } from '@openvaa/app-shared';
import { usesSingleConstituencyGroup } from './selectionOrder';
import type { FewNominationsEntityType, FewNominationsWarningSettings } from '@openvaa/app-shared';
import type { Constituency, DataRoot, Election, EntityType } from '@openvaa/data';
import type { NominationCount } from '#lib/api/base/dataTypes.ts';

/**
 * The elections on offer at the election step: those given, less any election that is held in the chosen constituencies (or any election when none is chosen) and has no confirmed nomination of `entityTypes` in the constituency the choice resolves it to (see `Election.resolveConstituency`). When none of those so judged has a nomination, or `counts` is absent, every election given is on offer.
 * @param counts - The nomination counts, or `undefined` when they could not be read.
 * @param constituencies - The chosen constituencies.
 * @param entityTypes - The entity types counted, those the results show.
 * @param elections - The elections to choose from.
 * @returns The elections on offer, in the order given.
 */
export function electionsOnOfferByNominations({
  counts,
  constituencies,
  entityTypes,
  elections
}: {
  counts: Array<NominationCount> | undefined;
  constituencies: Array<Constituency>;
  entityTypes: ReadonlyArray<EntityType>;
  elections: Array<Election>;
}): Array<Election> {
  if (!counts) return elections;
  const nominated = counts;
  const offered = elections.filter((e) => !isEmpty(e));
  return offered.some(isHeld) ? offered : elections;

  function isHeld(e: Election): boolean {
    return !constituencies.length || e.isHeldIn(constituencies);
  }

  function isEmpty(e: Election): boolean {
    return (
      isHeld(e) &&
      countNominations({
        counts: nominated,
        election: e,
        constituency: e.resolveConstituency(constituencies),
        entityTypes
      }) === 0
    );
  }
}

/**
 * Which steps of the selection a voter who has chosen nothing yet will meet, for the list of steps shown before it. Judged over the elections on offer, so that an election the selection leaves out adds no step.
 * @param dataRoot - The data root that holds the elections and the constituencies.
 * @param appSettings - The application settings. `elections.disallowSelection`, `elections.startFromConstituencyGroup` and `results.sections` are read.
 * @param counts - The nomination counts, or `undefined` when they were not read; every election is then on offer.
 * @returns `elections`: whether the elections are a choice, which takes more than one on offer and `elections.disallowSelection` off. `constituencies`: whether the constituency step is met. It always is while `elections.startFromConstituencyGroup` names a group of the data root, and otherwise when a constituency is a choice, which takes an election on offer without a single constituency.
 */
export function selectionStepsOf({
  dataRoot,
  appSettings,
  counts
}: {
  dataRoot: DataRoot;
  appSettings: AppSettings;
  counts: Array<NominationCount> | undefined;
}): { elections: boolean; constituencies: boolean } {
  const offered = electionsOnOfferByNominations({
    counts,
    constituencies: [],
    entityTypes: appSettings.results.sections,
    elections: dataRoot.elections
  });
  return {
    elections: offered.length > 1 && !appSettings.elections.disallowSelection,
    constituencies:
      !!usesSingleConstituencyGroup({ appSettings, constituencyGroups: dataRoot.constituencyGroups }) ||
      offered.some((e) => !e.singleConstituency)
  };
}

/**
 * The number of confirmed nominations of the given entity types in an election at its round.
 * @param counts - The nomination counts.
 * @param election - The election.
 * @param constituency - The constituency to count in. The whole election is counted when absent.
 * @param entityTypes - The entity types counted.
 * @returns The number of nominations.
 */
export function countNominations({
  counts,
  election,
  constituency,
  entityTypes
}: {
  counts: Array<NominationCount>;
  election: Election;
  constituency?: Constituency;
  entityTypes: ReadonlyArray<EntityType>;
}): number {
  let total = 0;
  for (const row of counts) {
    if (row.electionId !== election.id || row.electionRound !== election.round) continue;
    if (constituency && row.constituencyId !== constituency.id) continue;
    if (!entityTypes.includes(row.entityType)) continue;
    total += row.count;
  }
  return total;
}

/**
 * The entity types for which the election picker warns that an election has only a few nominations in a constituency.
 * @param counts - The nomination counts.
 * @param election - The election.
 * @param constituency - The constituency the election's nominations are counted in.
 * @param setting - The `elections.fewNominationsWarning` setting.
 * @param entityTypes - The entity types the results show; no other type warns.
 * @returns The warned entity types, candidate before organization.
 */
export function fewNominationTypesOf({
  counts,
  election,
  constituency,
  setting,
  entityTypes
}: {
  counts: Array<NominationCount>;
  election: Election;
  constituency: Constituency;
  setting: FewNominationsWarningSettings;
  entityTypes: ReadonlyArray<EntityType>;
}): Array<FewNominationsEntityType> {
  const typed: Partial<Record<FewNominationsEntityType, number>> = {};
  for (const type of FEW_NOMINATIONS_ENTITY_TYPES) {
    if (entityTypes.includes(type))
      typed[type] = countNominations({ counts, election, constituency, entityTypes: [type] });
  }
  return fewNominationTypes({ counts: typed, setting, place: 'picker' });
}
