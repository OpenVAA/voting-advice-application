import { resolveVoterTools } from '@openvaa/app-shared';
import { getImpliedConstituencyIds, getImpliedElectionIds, usesSingleConstituencyGroup } from '#lib/routes/index.ts';
import type { Id } from '@openvaa/core';
import type { DataRoot } from '@openvaa/data';
import type { SelectionOutcome } from '#lib/routes/index.ts';
import type { StepFact, VoterFacts, VoterSettings } from './facts';

/** The settings the controller reads, from the project's settings. */
export function settingsOf(appSettings: AppSettings): VoterSettings {
  const { questions, matching, entities, frontPage, answerSaving } = appSettings;
  const tools = resolveVoterTools(appSettings);
  return {
    closed: !!appSettings.projectClosed,
    skipIntro: !!frontPage.skipIntro,
    asksSavingBeforeQuestions: answerSaving.prompt === 'beforeQuestions',
    showQuestionsIntro: !!questions.questionsIntro.show,
    showCategoryIntros: !!questions.categoryIntros?.show,
    allowCategorySkip: !!questions.categoryIntros?.allowSkip,
    minimumAnswers: matching.minimumAnswers,
    bookmarks: tools.bookmarks,
    comparison: tools.comparison,
    showAllNominations: !!entities.showAllNominations
  };
}

/** Settings under which every view is offered, for a caller that asks about the selection alone. */
export const OPEN_SETTINGS: VoterSettings = {
  closed: false,
  skipIntro: false,
  asksSavingBeforeQuestions: false,
  showQuestionsIntro: true,
  showCategoryIntros: false,
  allowCategorySkip: false,
  minimumAnswers: 0,
  bookmarks: true,
  comparison: true,
  showAllNominations: true
};

/** Whether an id parameter names at least one id. An empty list, which both the address parser and the implying functions can answer, names none. */
function named(ids: Array<Id> | undefined): ids is Array<Id> {
  return !!ids?.length;
}

/** The selection as the address states it and the ids it comes to. */
export type ReadSelection = NonNullable<VoterFacts['selection']> & {
  /** The elections chosen or implied; `undefined` while they are the voter's to choose. */
  readonly electionId?: Array<Id>;
  readonly constituencyId?: Array<Id>;
};

/**
 * Reads the selection: what the address names is chosen, and what it leaves out is implied where there is only one choice.
 * @param dataRoot - A data root that holds the project's elections and constituencies.
 * @param electionId - The elections the address names.
 * @param constituencyId - The constituencies the address names.
 */
export function selectionOf({
  appSettings,
  dataRoot,
  electionId,
  constituencyId
}: {
  appSettings: AppSettings;
  dataRoot: DataRoot;
  electionId?: Array<Id>;
  constituencyId?: Array<Id>;
}): ReadSelection {
  const elections = named(electionId)
    ? electionId
    : getImpliedElectionIds({
        appSettings,
        dataRoot,
        selectedConstituencyIds: named(constituencyId) ? constituencyId : undefined
      });
  const constituencies = named(constituencyId)
    ? constituencyId
    : getImpliedConstituencyIds({ dataRoot, selectedElectionIds: named(elections) ? elections : undefined });
  return {
    first: usesSingleConstituencyGroup({ appSettings, constituencyGroups: dataRoot.constituencyGroups })
      ? 'constituencies'
      : 'elections',
    elections: named(electionId) ? 'chosen' : named(elections) ? 'implied' : 'needed',
    constituencies: named(constituencyId) ? 'chosen' : named(constituencies) ? 'implied' : 'needed',
    ...(named(elections) && { electionId: elections }),
    ...(named(constituencies) && { constituencyId: constituencies })
  };
}

/** A selection the address names in full, which needs no data to read. */
export function chosenSelection(electionId: Array<Id>, constituencyId: Array<Id>): ReadSelection {
  return { first: 'elections', elections: 'chosen', constituencies: 'chosen', electionId, constituencyId };
}

/** What the address of a step of the selection does, from the outcome the order of the selection decided. */
export function stepOf({ action }: SelectionOutcome): StepFact {
  return action === 'goto' ? 'other' : action;
}
