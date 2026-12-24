/**
 * The order of the election and constituency selection: which step an address leads to, which elections follow a chosen constituency, whether one constituency group is picked alone, and which of the chosen constituencies an election takes.
 *
 * WHO MAY CALL IT: the loads and pages of a selection of elections and constituencies — the Voter App's and the Contestant App's. Both ask the same functions and differ only in the values they hand over (see `SelectionInput`), so neither holds a rule of its own.
 *
 * CALLER CONTRACT: every function is handed a data root and values, never a context. Inside a reactive scope the caller reads the context's accessors in its own tracking scope and hands the values over. Every function is pure and returns fresh objects.
 *
 * What follows the selection is the caller's. An outcome names a step of the selection or says that nothing is left to choose; the caller maps it to its own routes and parameter names, and carries along whatever else its address holds.
 *
 * An id from the caller's address counts only when it names something: an election id that is not among the elections on offer, and a constituency id the data root does not hold, are left out, and a list that is then empty is no choice.
 *
 * Tested in `selectionOrder.test.ts`.
 */

import { log } from '@openvaa/app-shared';
import { getImpliedConstituencyIds, getImpliedElectionIds } from './impliedParams';
import type { Id } from '@openvaa/core';
import type { Constituency, ConstituencyGroup, DataRoot, Election } from '@openvaa/data';

/** A step of the selection. */
export type SelectionStep = 'elections' | 'constituencies';

/**
 * What the address of a step does.
 *
 * - `show`: the step is shown.
 * - `goto`: the other step is to be chosen first. `electionIds` holds the elections implied on the way, when there are any, for the caller to pass on.
 * - `done`: nothing is left to choose. `electionIds` and `constituencyIds` hold the selection as chosen or implied, each id once. A caller whose address already holds the selection may leave them unread.
 */
export type SelectionOutcome =
  | { action: 'show' }
  | { action: 'goto'; step: SelectionStep; electionIds?: Array<Id> }
  | { action: 'done'; electionIds?: Array<Id>; constituencyIds?: Array<Id> };

/**
 * What an outcome is decided from.
 *
 * The Voter App's election step asks with the elections on offer (see `electionsOnOfferByNominations`) and its constituency step with `elections` absent, both with `honourDisallowSelection: true`, `implyWithinChosenConstituencies: false` and `skipWhenFullyImplied: false`. The Contestant App asks with the elections the entity may stand in, `false`, `true` and `true`.
 */
export type SelectionInput = {
  /** The data root that holds the elections and the constituencies. */
  dataRoot: DataRoot;
  /** The elections on offer, each an election of `dataRoot`. Every election of `dataRoot` when absent. */
  elections?: Array<Election>;
  /** The application settings. `elections.startFromConstituencyGroup` and `elections.disallowSelection` are read. */
  appSettings: AppSettings;
  /** Whether `elections.disallowSelection` implies every election on offer. When `false`, only a single election is implied. */
  honourDisallowSelection: boolean;
  /** Whether, while a constituency group comes first, a single election held in the chosen constituencies counts as implied. When `false`, the election step is shown for it. */
  implyWithinChosenConstituencies: boolean;
  /** Whether a single election on offer that has a single constituency is done at once, before `elections.startFromConstituencyGroup` is read. */
  skipWhenFullyImplied: boolean;
  /** The election ids the caller's address holds. */
  electionIds?: Array<Id>;
  /** The constituency ids the caller's address holds. */
  constituencyIds?: Array<Id>;
};

/**
 * What the address of the election step does.
 *
 * When `skipWhenFullyImplied` is set and the one election on offer has one constituency: `done` with that pair. Otherwise, by whether `startFromConstituencyGroup` names a group of the data root (see `usesSingleConstituencyGroup`):
 *
 * | `startFromConstituencyGroup` | Election    | Constituency | Outcome                                               |
 * | ---------------------------- | ----------- | ------------ | ----------------------------------------------------- |
 * | Names a group                | Implied     | Chosen       | `done`, with the implied elections                    |
 * | Names a group                | Not implied | Chosen       | `show`                                                |
 * | Names a group                | Any         | Not chosen   | `goto` the constituencies                             |
 * | Names none                   | Implied     | Any          | `goto` the constituencies, with the implied elections |
 * | Names none                   | Not implied | Any          | `show`                                                |
 *
 * An election is implied when it is the only one considered, or when `honourDisallowSelection` is set and the settings disallow the selection, which implies every election considered. The elections considered are those on offer; while a constituency group comes first and `implyWithinChosenConstituencies` is set, they are those of them held in the chosen constituencies. The election ids of the address are not read: an election chosen earlier is shown as chosen by the caller's page.
 *
 * @param input - The data root, the settings, the caller's three choices and the ids of its address.
 * @returns The outcome.
 */
export function electionsStepOutcome(input: SelectionInput): SelectionOutcome {
  const { appSettings, dataRoot, elections = dataRoot.elections, honourDisallowSelection } = input;

  const impliedPair = input.skipWhenFullyImplied ? fullyImpliedPair(elections) : undefined;
  if (impliedPair) return { action: 'done', ...impliedPair };

  if (usesSingleConstituencyGroup({ appSettings, constituencyGroups: dataRoot.constituencyGroups })) {
    const constituencies = chosenConstituencies(input);
    if (!constituencies.length) return { action: 'goto', step: 'constituencies' };
    const electionIds = getImpliedElectionIds({
      appSettings,
      dataRoot,
      elections: input.implyWithinChosenConstituencies
        ? dataRoot.getElectionsHeldIn(constituencies, elections)
        : elections,
      honourDisallowSelection
    });
    return electionIds
      ? { action: 'done', electionIds, constituencyIds: constituencies.map((c) => c.id) }
      : { action: 'show' };
  }

  const electionIds = getImpliedElectionIds({ appSettings, dataRoot, elections, honourDisallowSelection });
  return electionIds ? { action: 'goto', step: 'constituencies', electionIds } : { action: 'show' };
}

/**
 * What the address of the constituency step does.
 *
 * When `skipWhenFullyImplied` is set and the one election on offer has one constituency: `done` with that pair. Otherwise, by whether `startFromConstituencyGroup` names a group of the data root (see `usesSingleConstituencyGroup`):
 *
 * | `startFromConstituencyGroup` | Election               | Constituency | Outcome              |
 * | ---------------------------- | ---------------------- | ------------ | -------------------- |
 * | Names a group                | Any                    | Any          | `show`               |
 * | Names none                   | Not chosen nor implied | Any          | `goto` the elections |
 * | Names none                   | Chosen or implied      | Implied      | `done`               |
 * | Names none                   | Chosen or implied      | Not implied  | `show`               |
 *
 * An election is implied when it is the only one on offer, or when `honourDisallowSelection` is set and the settings disallow the selection, which implies every election on offer. The constituencies are implied when each of the chosen or implied elections has a single constituency. The constituency ids of the address are not read: a constituency chosen earlier is shown as chosen by the caller's page.
 *
 * @param input - The data root, the settings, the caller's three choices and the ids of its address.
 * @returns The outcome.
 */
export function constituenciesStepOutcome(input: SelectionInput): SelectionOutcome {
  const { appSettings, dataRoot, elections = dataRoot.elections, honourDisallowSelection } = input;

  const impliedPair = input.skipWhenFullyImplied ? fullyImpliedPair(elections) : undefined;
  if (impliedPair) return { action: 'done', ...impliedPair };

  if (usesSingleConstituencyGroup({ appSettings, constituencyGroups: dataRoot.constituencyGroups }))
    return { action: 'show' };

  const chosen = chosenElectionIds(input, elections);
  const electionIds = chosen.length
    ? chosen
    : getImpliedElectionIds({ appSettings, dataRoot, elections, honourDisallowSelection });
  if (!electionIds) return { action: 'goto', step: 'elections' };

  const constituencyIds = getImpliedConstituencyIds({ dataRoot, selectedElectionIds: electionIds });
  return constituencyIds
    ? { action: 'done', electionIds, constituencyIds: [...new Set(constituencyIds)] }
    : { action: 'show' };
}

/**
 * The constituency group that is picked alone, as one selector for every election, instead of one selector per election: the group `elections.startFromConstituencyGroup` names.
 *
 * This is the one reader of `elections.startFromConstituencyGroup`: every caller asks it rather than testing the setting, so an id that names no group leaves the selection election first everywhere.
 *
 * The group is searched for among those given and not fetched by id from a data root, which throws for an id it does not hold: before the constituency data is provided the answer is `undefined`, and a reactive caller gets the group when it asks again. An id that names none of the groups given, when there are any, is logged once.
 *
 * @param appSettings - The application settings.
 * @param constituencyGroups - The constituency groups of the data root.
 * @returns The group, or `undefined` when the settings name none or the group is not among those given.
 */
export function usesSingleConstituencyGroup({
  appSettings,
  constituencyGroups
}: {
  appSettings: AppSettings;
  constituencyGroups: Array<ConstituencyGroup>;
}): ConstituencyGroup | undefined {
  const id = appSettings.elections.startFromConstituencyGroup;
  if (!id) return undefined;
  const group = constituencyGroups.find((g) => g.id === id);
  if (!group && constituencyGroups.length && !reportedGroupIds.has(id)) {
    reportedGroupIds.add(id);
    log.warn(`Unknown elections.startFromConstituencyGroup value "${id}", selecting elections first.`);
  }
  return group;
}

/**
 * The route the Voter App takes the voter to from `/intro`, and from the front page when it skips `/intro`: the constituency step while a constituency group comes first (see `usesSingleConstituencyGroup`), otherwise the election step. The step's own outcome then sends the voter on when nothing is left to choose there.
 * @param appSettings - The application settings.
 * @param constituencyGroups - The constituency groups of the data root.
 * @returns `'Constituencies'` or `'Elections'`.
 */
export function introContinueRoute({
  appSettings,
  constituencyGroups
}: {
  appSettings: AppSettings;
  constituencyGroups: Array<ConstituencyGroup>;
}): 'Constituencies' | 'Elections' {
  return usesSingleConstituencyGroup({ appSettings, constituencyGroups }) ? 'Constituencies' : 'Elections';
}

/**
 * The elections a step of the selection lists: while a constituency group is chosen first, those of the elections given that are held in the chosen constituencies, and otherwise every election given.
 * @param appSettings - The application settings.
 * @param dataRoot - The data root.
 * @param constituencies - The chosen constituencies.
 * @param elections - The elections on offer. Defaults to every election of the data root.
 * @returns The elections, in the order given.
 */
export function listedElections({
  appSettings,
  dataRoot,
  constituencies,
  elections = dataRoot.elections
}: {
  appSettings: AppSettings;
  dataRoot: DataRoot;
  constituencies: Array<Constituency>;
  elections?: Array<Election>;
}): Array<Election> {
  return usesSingleConstituencyGroup({ appSettings, constituencyGroups: dataRoot.constituencyGroups })
    ? dataRoot.getElectionsHeldIn(constituencies, elections)
    : elections;
}

/**
 * The unknown `elections.startFromConstituencyGroup` ids already logged, so each is logged once rather than on every recomputation.
 */
const reportedGroupIds = new Set<Id>();

/**
 * The election ids of the address that name an election on offer, each once, in the order of the address.
 */
function chosenElectionIds(
  { electionIds }: Pick<SelectionInput, 'electionIds'>,
  elections: Array<Election>
): Array<Id> {
  const onOffer = new Set(elections.map((e) => e.id));
  return [...new Set(electionIds ?? [])].filter((id) => onOffer.has(id));
}

/**
 * The constituencies of the data root that the address names, each once, in the order of the address.
 * @param dataRoot - The data root that holds the constituencies.
 * @param constituencyIds - The constituency ids the caller's address holds.
 * @returns The constituencies. Empty when the address holds no id or none that the data root holds.
 */
export function chosenConstituencies({
  dataRoot,
  constituencyIds
}: Pick<SelectionInput, 'dataRoot' | 'constituencyIds'>): Array<Constituency> {
  if (!constituencyIds?.length) return [];
  const held = new Map(dataRoot.constituencies.map((c) => [c.id, c]));
  return [...new Set(constituencyIds)].map((id) => held.get(id)).filter((c): c is Constituency => c !== undefined);
}

/**
 * The one election and its one constituency, when a single election is given and it has a single constituency.
 */
function fullyImpliedPair(
  elections: Array<Election>
): { electionIds: Array<Id>; constituencyIds: Array<Id> } | undefined {
  if (elections.length !== 1) return undefined;
  const constituency = elections[0].singleConstituency;
  return constituency ? { electionIds: [elections[0].id], constituencyIds: [constituency.id] } : undefined;
}
