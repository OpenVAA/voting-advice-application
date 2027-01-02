/**
 * What a step of the selection is drawn from and where its address leads, read by the step's own load and by the load of the views that show the step in their place.
 */

import { fewNominationsWarningOn, log } from '@openvaa/app-shared';
import {
  chosenConstituencies,
  constituenciesStepOutcome,
  electionsOnOfferByNominations,
  electionsStepOutcome,
  fewNominationTypesOf
} from '#lib/routes/index.ts';
import type { FewNominationsEntityType } from '@openvaa/app-shared';
import type { Id } from '@openvaa/core';
import type { DataRoot } from '@openvaa/data';
import type { NominationCount } from '#lib/api/base/dataTypes.ts';
import type { SelectionOutcome } from '#lib/routes/index.ts';
import type { ChosenSelection } from './selectionCookie';

export type ElectionsStepData = {
  /** The elections that cannot be chosen, because they have no nominations. */
  unavailableElectionIds: Array<Id>;
  /** The entity types each election has few nominations of, in the constituency the choice resolves it to. */
  fewNominationTypesByElection: Record<Id, Array<FewNominationsEntityType>>;
};

export type ConstituenciesStepData = {
  /** The nomination counts, while the picker shows the few-nominations warning and they could be read. */
  nominationCounts?: Array<NominationCount>;
};

type StepInput = {
  dataRoot: DataRoot;
  appSettings: AppSettings;
  /** The selection so far. */
  selection: ChosenSelection;
  /** Reads the nomination counts. Called only when they can change the outcome or the view. */
  readCounts: () => Promise<Array<NominationCount>>;
};

/** Every caller honours `elections.disallowSelection`, and never implies a constituency while `elections.startFromConstituencyGroup` is set. */
const VOTER_SELECTION = {
  honourDisallowSelection: true,
  implyWithinChosenConstituencies: false,
  skipWhenFullyImplied: false
} as const;

/**
 * Reads the step of the elections.
 *
 * The elections on offer are decided by their confirmed nominations (see `electionsOnOfferByNominations`). When the counts cannot be read, every election is on offer.
 * @returns The outcome, the selection to leave the step with when it is not shown, and what the view is drawn from.
 */
export async function readElectionsStep({
  dataRoot,
  appSettings,
  selection,
  readCounts
}: StepInput): Promise<{ outcome: SelectionOutcome; leaveWith: ChosenSelection; data: ElectionsStepData }> {
  const constituencyIds = selection.constituencyId.length ? [...selection.constituencyId] : undefined;
  const constituencies = chosenConstituencies({ dataRoot, constituencyIds });
  const setting = appSettings.elections.fewNominationsWarning;
  const warnOnPicker = fewNominationsWarningOn({ setting, place: 'picker' });
  const entityTypes = appSettings.results.sections;

  const counts =
    dataRoot.elections.length > 1 || warnOnPicker
      ? await readCounts().catch((err: unknown) => {
          log.error('Could not read the nomination counts; every election stays on offer.', { err });
          return undefined;
        })
      : undefined;
  const offered = electionsOnOfferByNominations({ counts, constituencies, entityTypes, elections: dataRoot.elections });
  // A single election held in the chosen constituencies is not treated as implied: the step is shown for it, so that the voter of an app with several elections learns that only that one is held there.
  const outcome = electionsStepOutcome({
    dataRoot,
    elections: offered,
    appSettings,
    constituencyIds,
    ...VOTER_SELECTION
  });

  // When the offer leaves elections out, the implied ones held in the chosen constituencies are named, because every election held there would otherwise be implied later. At least one is held, because the offer is narrowed only when one is.
  const narrowed = offered.length < dataRoot.elections.length;
  const electionId =
    outcome.action === 'done'
      ? narrowed
        ? dataRoot.getElectionsHeldIn(constituencies, offered).map((e) => e.id)
        : undefined
      : outcome.action === 'goto'
        ? outcome.electionIds
        : undefined;

  const offeredIds = new Set(offered.map((e) => e.id));
  const fewNominationTypesByElection: ElectionsStepData['fewNominationTypesByElection'] = {};
  if (counts && warnOnPicker) {
    for (const election of offered) {
      const constituency = election.resolveConstituency(constituencies);
      if (!constituency) continue;
      const types = fewNominationTypesOf({ counts, election, constituency, setting, entityTypes });
      if (types.length) fewNominationTypesByElection[election.id] = types;
    }
  }
  return {
    outcome,
    leaveWith: { electionId: electionId ?? selection.electionId, constituencyId: selection.constituencyId },
    data: {
      unavailableElectionIds: dataRoot.elections.filter((e) => !offeredIds.has(e.id)).map((e) => e.id),
      fewNominationTypesByElection
    }
  };
}

/** What the address of the constituencies' step does. Every election is on offer there. */
export function constituenciesStepOf({
  dataRoot,
  appSettings,
  selection
}: Omit<StepInput, 'readCounts'>): SelectionOutcome {
  return constituenciesStepOutcome({
    dataRoot,
    appSettings,
    electionIds: selection.electionId.length ? [...selection.electionId] : undefined,
    ...VOTER_SELECTION
  });
}

/** Reads what the step of the constituencies is drawn from. */
export async function readConstituenciesStep({
  appSettings,
  readCounts
}: Pick<StepInput, 'appSettings' | 'readCounts'>): Promise<ConstituenciesStepData> {
  if (!fewNominationsWarningOn({ setting: appSettings.elections.fewNominationsWarning, place: 'picker' }))
    return { nominationCounts: undefined };
  return {
    nominationCounts: await readCounts().catch((err: unknown) => {
      log.error('Could not read the nomination counts; no few-nominations warning is shown.', { err });
      return undefined;
    })
  };
}
