/**
 * @file scans.spec.ts — perm-chain spec, one surface of the `perm-contestant-nominations` project.
 *
 * Scans: thirty-one states of the editor's three steps and of the nominations view, each in the light and the dark theme, declared through `declareScans` of `tests/tests/utils/contestantAxeScan.ts` and so through the one shared gate. They are here and not in the scan project because only this dataset holds what the states need: an entity with no nomination, several elections of several nomination shapes, parties and alliances to stand under, and a lock or an election's nomination shape that is changed for the whole project.
 *
 * Each entry's `reach` sets its state through the state steps, walks to the state through the fixtures' steps — a full page load after every state step — and ends on the steps that assert the state, before the reach proof and the scan. The describe that declares a session's entries puts back, after each scan, the contestant-editing setting, the nomination shape of each election an entry changes, and the entity's answers and nominations. A state of the details step is scanned under one entity type, but for a failed check and removed cards, which are scanned under both: the other type's cards are the same markup with other sentences and other options, asserted by the editor's other specs. Before it restores anything, the describe lets go of any request a reach held, aborting a held save so that it never lands on the restored rows.
 *
 * The dataset, the sessions, the order of the tests and the rigidity contract every spec of this folder keeps are described in `helpers.ts`.
 */

import {
  ALLIANCE_OPTIONS,
  candidateToOpenCard,
  CHANGED_SYMBOL,
  CONFIRMED_KEPT_NOTES,
  continueToDetails,
  EDIT_CANDIDATE_LIST_CARD,
  EDIT_CANDIDATE_TYPED_PARTY_NOMINATION_EXTERNAL_ID,
  EDIT_ORGANIZATION_LIST_CARD,
  EDIT_ORGANIZATION_OPEN_CARD,
  ELECTIONS_THAT_ADMIT_A_CANDIDATE,
  ELECTIONS_THAT_ADMIT_A_PARTY,
  EVERYTHING_ANSWERED,
  LIST_PARTY_OPTIONS,
  NEW_LIST_CARD,
  NEW_OPEN_CARD,
  NOTHING_ANSWERED,
  OPEN_PARTY_OPTIONS,
  REMOVED_NOTES,
  TYPED_PARTY_NAME,
  VIEW_SENTENCE
} from './helpers';
import {
  addNomination,
  chooseConstituencyFirst,
  clearWrittenNominations,
  contestantNominationsPagesOf,
  expect,
  restoreConstituencyFirst,
  setAnswers,
  setContestantEditing,
  setElectionHeldInGroup,
  setEntityConfirmed,
  setNominations,
  setNominationShape,
  startFrom,
  test
} from '../../../fixtures/contestant/perm-contestant-nominations';
import { createHeaderLogout } from '../../../fixtures/shared/headerLogout.fixture';
import { declareScans } from '../../../utils/contestantAxeScan';
import {
  CANDIDATE_ONLY_ELECTION_NAME,
  CHILD_CANDIDATE,
  CONTESTANT_NOMINATIONS_PREFIX,
  EDIT_CANDIDATE_EDITOR,
  EDIT_CANDIDATE_ELECTION_SYMBOL,
  EDIT_ORGANIZATION_EDITOR,
  EDIT_ORGANIZATION_ELECTION_SYMBOL,
  GREEN_ORGANIZATION,
  GREEN_ORGANIZATION_NAME,
  LIST_ELECTION_EXTERNAL_ID,
  LIST_ELECTION_NAME,
  LIST_SOUTH_CONTEST,
  LONG_ORGANIZATION,
  LONG_ORGANIZATION_NAME,
  NATION_CONSTITUENCY_EXTERNAL_ID,
  NATION_CONSTITUENCY_NAME,
  NEW_CANDIDATE_EDITOR,
  NEW_ORGANIZATION_EDITOR,
  NEW_ORGANIZATION_NAME,
  NORTH_CONSTITUENCY_NAME,
  OPEN_ELECTION_EXTERNAL_ID,
  OPEN_ELECTION_NAME,
  OPEN_NATION_CONTEST,
  SEEDED_NOMINATION_SHAPES,
  SOUTH_CONSTITUENCY_NAME
} from '../../../utils/permContestantNominationsData';
import { testIds } from '../../../utils/testIds';
import type { Page } from '@playwright/test';
import type { ContestantNominationEditorFixture } from '../../../fixtures/contestant/contestantNominationEditor.fixture';
import type { NominationsState } from '../../../fixtures/contestant/perm-contestant-nominations';
import type { ContestantAxeRoute } from '../../../utils/contestantAxeScan';
import type { NominationEntityTarget } from '../../../utils/permContestantNominationsData';
import type { EntityGrantTarget } from '../../../utils/supabaseAdminClient';

/** The dataset's group of the two regions, and its group of the whole country, by `external_id` and English name. */
const REGIONS_GROUP_EXTERNAL_ID = `${CONTESTANT_NOMINATIONS_PREFIX}cg-regions`;
const REGIONS_GROUP_NAME = '[CG-REGIONS] Regions';
const NATION_GROUP_EXTERNAL_ID = `${CONTESTANT_NOMINATIONS_PREFIX}cg-nation`;

/** The confirmed parties of the dataset: the ones a candidate's card lists. */
const CONFIRMED_PARTIES: ReadonlyArray<NominationEntityTarget> = [
  EDIT_ORGANIZATION_EDITOR.grant,
  GREEN_ORGANIZATION,
  LONG_ORGANIZATION,
  NEW_ORGANIZATION_EDITOR.grant
];

/** The nominated candidate's second nomination in the closed-list election, in the southern region. */
const SECOND_LIST_NOMINATION_EXTERNAL_ID = `${CONTESTANT_NOMINATIONS_PREFIX}nom-ca-edit-list-south-scan`;

/** The lines of a card whose nomination is new. */
const NEW_NOTES = Object.freeze({ confirmed: false, new: true, removed: false, previousConstituency: null });

/**
 * Load the editor's entry address as the unnominated candidate's editor and go on to the details step with the closed-list election in its northern region and the open election chosen.
 * @param editor - The editor's fixture.
 */
async function candidateToNewCards(editor: ContestantNominationEditorFixture): Promise<void> {
  await editor.open(NEW_CANDIDATE_EDITOR.grant);
  await editor.expectStep('elections');
  await editor.setElection(LIST_ELECTION_NAME.en, true);
  await editor.setElection(OPEN_ELECTION_NAME.en, true);
  await editor.continueFromElections();
  await editor.expectStep('constituencies');
  await editor.chooseConstituency(NORTH_CONSTITUENCY_NAME.en);
  await editor.continueFromConstituencies();
  await editor.expectStep('details');
  await editor.expectCards([NEW_LIST_CARD, NEW_OPEN_CARD]);
}

/**
 * Put back what the reach of a scan may have changed, whether or not the scan passed: first every request the reach held is let go of, a held save aborted, and then the contestant-editing setting, the setting that chooses a constituency first, the nomination shape and the constituency groups of each election an entry changes, the confirmation of the parties, and the answers and the nominations of the entity scanned.
 * @param page - The page the scan read.
 * @param entity - The entity the session's user edits.
 * @param nominations - The nominations the dataset seeds the entity with.
 */
async function restoreAfterScan(page: Page, entity: EntityGrantTarget, nominations: NominationsState): Promise<void> {
  await contestantNominationsPagesOf(page).contestantNominationEditor.releaseHeldRequests();
  await restoreConstituencyFirst(null);
  await setElectionHeldInGroup(OPEN_ELECTION_EXTERNAL_ID, REGIONS_GROUP_EXTERNAL_ID, false);
  for (const party of CONFIRMED_PARTIES) await setEntityConfirmed(party, true);
  // The seeded shapes go back first, since a shape an entry changed can refuse a seeded nomination.
  for (const election of ELECTIONS_THAT_ADMIT_A_PARTY)
    await setNominationShape(election, SEEDED_NOMINATION_SHAPES[election]);
  await setAnswers(entity, NOTHING_ANSWERED);
  await startFrom(entity, nominations);
}

test.afterAll(async () => {
  await clearWrittenNominations();
});

/**
 * The states of the editor that are scanned under the session of the candidate with no nomination. Every entry's `reach` writes the state it reads and then loads the editor's entry address as a new document.
 */
const NEW_CANDIDATE_SCANS: ReadonlyArray<ContestantAxeRoute> = [
  {
    // The election step with nothing checked: the group of every election that admits a candidate, one of them with a name longer than a phone is wide, the sentence that one must be selected, Continue disabled and described by that sentence, and Cancel.
    // Anchor on the list, which stands in the loading indicator's place once the elections are on the page.
    // Marker: the sentence under the group, which the step renders only while no election is checked.
    name: 'nomination-elections',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.electionsList,
    postLoginTestId: testIds.contestant.nominationEditor.electionsHint,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      await startFrom(NEW_CANDIDATE_EDITOR.grant, 'none');
      await contestantNominationEditor.open(NEW_CANDIDATE_EDITOR.grant);
      await contestantNominationEditor.expectStep('elections');
      await contestantNominationEditor.expectElections(ELECTIONS_THAT_ADMIT_A_CANDIDATE);
      await contestantNominationEditor.expectChecked([]);
      await contestantNominationEditor.expectElectionsContinue(false);
      await contestantNominationEditor.expectElectionsHint(true);
    }
  },
  {
    // The constituency step with a constituency chosen: the picker of the one chosen election that is held in several constituencies, showing the region chosen, Continue enabled, and Cancel.
    // Anchor and marker: the picker, which stands in the loading indicator's place once the elections are on the page. The reach reads from the picker that a constituency is chosen and from Continue that it can be pressed.
    name: 'nomination-constituencies',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.constituenciesList,
    postLoginTestId: testIds.contestant.nominationEditor.constituenciesList,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      await startFrom(NEW_CANDIDATE_EDITOR.grant, 'none');
      await contestantNominationEditor.open(NEW_CANDIDATE_EDITOR.grant);
      await contestantNominationEditor.expectStep('elections');
      await contestantNominationEditor.setElection(LIST_ELECTION_NAME.en, true);
      await contestantNominationEditor.setElection(OPEN_ELECTION_NAME.en, true);
      await contestantNominationEditor.continueFromElections();
      await contestantNominationEditor.expectStep('constituencies');
      await contestantNominationEditor.expectConstituencyPickers([LIST_ELECTION_NAME.en]);
      await contestantNominationEditor.expectNoElectionSentence(false);
      await contestantNominationEditor.chooseConstituency(NORTH_CONSTITUENCY_NAME.en);
      await contestantNominationEditor.expectChosenConstituency(NORTH_CONSTITUENCY_NAME.en);
      await contestantNominationEditor.expectConstituenciesContinue(true);
    }
  },
  {
    // The details step with two new cards. One is of the election in which a candidate stands under a party: its group is required and nothing is chosen in it, so the legend carries the required mark, and it lists every confirmed party, the long-named one among them, two of them with the line that the party is not nominated there. The other is of the open election, with "Independent / no party" chosen. The main button says it saves and continues.
    // Anchor on a card, which stands in the loading indicator's place once the cards and their options are read.
    // Marker: the line under a party that is not nominated at the card's election and constituency, which the reach reads inside the card whose nomination is new.
    name: 'nomination-details-new',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.card,
    postLoginTestId: testIds.shared.entitySelector.optionHint,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      const listCard = { election: LIST_ELECTION_NAME.en };
      const openCard = { election: OPEN_ELECTION_NAME.en };
      await startFrom(NEW_CANDIDATE_EDITOR.grant, 'none');
      await setAnswers(NEW_CANDIDATE_EDITOR.grant, NOTHING_ANSWERED);
      await candidateToNewCards(contestantNominationEditor);
      await contestantNominationEditor.chooseParent(openCard, 'none');
      await contestantNominationEditor.expectParentGroup(openCard, {
        shown: true,
        required: true,
        chosen: 'none',
        options: OPEN_PARTY_OPTIONS
      });
      await contestantNominationEditor.expectParentGroup(listCard, {
        shown: true,
        required: true,
        chosen: null,
        options: LIST_PARTY_OPTIONS
      });
      await contestantNominationEditor.expectSubmit('continue', 'saveAndContinue');
      await contestantNominationEditor.expectNotes(listCard, NEW_NOTES);
      await contestantNominationEditor.expectParentHint(listCard, LONG_ORGANIZATION_NAME.en, false);
      await contestantNominationEditor.expectParentHint(listCard, NEW_ORGANIZATION_NAME.en, false);
    }
  },
  {
    // The details step after Continue was pressed with "Other" chosen and no name typed: the name field in error with its message, the message region saying that something is missing, and focus on the name field.
    // Anchor on the name field's message, which a card renders only while its name field is in error.
    // Marker: the message region, which holds nothing to see until a press of the main button stayed on the page. The reach reads from it that the outcome is a failed check.
    name: 'nomination-details-invalid',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.otherError,
    postLoginTestId: testIds.contestant.nominationEditor.saveMessage,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      const openCard = { election: OPEN_ELECTION_NAME.en };
      await startFrom(NEW_CANDIDATE_EDITOR.grant, 'none');
      await setAnswers(NEW_CANDIDATE_EDITOR.grant, NOTHING_ANSWERED);
      await candidateToOpenCard(contestantNominationEditor);
      await contestantNominationEditor.chooseParent(openCard, 'other');
      await contestantNominationEditor.expectOtherName(openCard, '');
      await contestantNominationEditor.submit();
      await contestantNominationEditor.expectStep('details');
      await contestantNominationEditor.expectError(openCard, 'otherName');
      await contestantNominationEditor.expectFocusOn({ on: 'otherName', card: openCard });
      await contestantNominationEditor.expectSaveMessage('invalid');
    }
  },
  {
    // The election step with an election checked: the group with the closed-list election checked, no sentence under it, and Continue enabled.
    // Anchor on the list. Marker: Continue, from which the reach reads that it can be pressed.
    name: 'nomination-elections-checked',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.electionsList,
    postLoginTestId: testIds.contestant.nominationEditor.electionsContinue,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      await startFrom(NEW_CANDIDATE_EDITOR.grant, 'none');
      await contestantNominationEditor.open(NEW_CANDIDATE_EDITOR.grant);
      await contestantNominationEditor.expectStep('elections');
      await contestantNominationEditor.setElection(LIST_ELECTION_NAME.en, true);
      await contestantNominationEditor.expectChecked([LIST_ELECTION_NAME.en]);
      await contestantNominationEditor.expectElectionsHint(false);
      await contestantNominationEditor.expectElectionsContinue(true);
    }
  },
  {
    // The election step while a constituency is chosen first: the elections held in the whole country, the constituency the address names.
    // Anchor and marker: the list.
    name: 'nomination-elections-from-constituency',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.electionsList,
    postLoginTestId: testIds.contestant.nominationEditor.electionsList,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      await startFrom(NEW_CANDIDATE_EDITOR.grant, 'none');
      await chooseConstituencyFirst(NATION_GROUP_EXTERNAL_ID);
      await contestantNominationEditor.openStep(NEW_CANDIDATE_EDITOR.grant, 'elections', {
        constituencies: [NATION_CONSTITUENCY_EXTERNAL_ID]
      });
      await contestantNominationEditor.expectStep('elections');
      await contestantNominationEditor.expectElections([OPEN_ELECTION_NAME.en, CANDIDATE_ONLY_ELECTION_NAME.en]);
    }
  },
  {
    // The constituency step with two pickers, each under its election's heading: the open election is held over the regions too for this scan, so both chosen elections ask for a constituency.
    // Anchor and marker: the pickers' list.
    name: 'nomination-constituencies-several-pickers',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.constituenciesList,
    postLoginTestId: testIds.contestant.nominationEditor.constituenciesList,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      await startFrom(NEW_CANDIDATE_EDITOR.grant, 'none');
      await setElectionHeldInGroup(OPEN_ELECTION_EXTERNAL_ID, REGIONS_GROUP_EXTERNAL_ID, true);
      await contestantNominationEditor.open(NEW_CANDIDATE_EDITOR.grant);
      await contestantNominationEditor.expectStep('elections');
      await contestantNominationEditor.setElection(LIST_ELECTION_NAME.en, true);
      await contestantNominationEditor.setElection(OPEN_ELECTION_NAME.en, true);
      await contestantNominationEditor.continueFromElections();
      await contestantNominationEditor.expectStep('constituencies');
      await contestantNominationEditor.expectConstituencyPickers([LIST_ELECTION_NAME.en, OPEN_ELECTION_NAME.en]);
    }
  },
  {
    // The constituency step while a constituency is chosen first: one picker under no heading, over the group of the regions.
    // Anchor and marker: the picker.
    name: 'nomination-constituencies-group',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.constituenciesList,
    postLoginTestId: testIds.contestant.nominationEditor.constituenciesList,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      await startFrom(NEW_CANDIDATE_EDITOR.grant, 'none');
      await chooseConstituencyFirst(REGIONS_GROUP_EXTERNAL_ID);
      await contestantNominationEditor.openStep(NEW_CANDIDATE_EDITOR.grant, 'constituencies');
      await contestantNominationEditor.expectStep('constituencies');
      await contestantNominationEditor.expectGroupPicker(REGIONS_GROUP_NAME);
    }
  },
  {
    // The constituency step while a constituency is chosen first, with a region chosen in which no election the candidate can stand in is held: the sentence that says so, describing the disabled Continue.
    // Anchor on the picker. Marker: the sentence.
    name: 'nomination-constituencies-no-election',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.constituenciesList,
    postLoginTestId: testIds.contestant.nominationEditor.constituenciesNoElection,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      await startFrom(NEW_CANDIDATE_EDITOR.grant, 'none');
      // The closed-list election, the only one held in the regions, admits no candidate.
      await setNominationShape(LIST_ELECTION_EXTERNAL_ID, 'organization_only');
      await chooseConstituencyFirst(REGIONS_GROUP_EXTERNAL_ID);
      await contestantNominationEditor.openStep(NEW_CANDIDATE_EDITOR.grant, 'constituencies');
      await contestantNominationEditor.expectStep('constituencies');
      await contestantNominationEditor.chooseConstituency(NORTH_CONSTITUENCY_NAME.en);
      await contestantNominationEditor.expectNoElectionSentence(true);
      await contestantNominationEditor.expectConstituenciesContinue(false);
    }
  },
  {
    // The details step with a card whose party group lists no entity: no party is confirmed, so the group holds the line that none is listed, "Other" and "Independent / no party".
    // Anchor on the card. Marker: the group.
    name: 'nomination-details-empty-group',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.card,
    postLoginTestId: testIds.contestant.nominationEditor.parent,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      const openCard = { election: OPEN_ELECTION_NAME.en };
      await startFrom(NEW_CANDIDATE_EDITOR.grant, 'none');
      for (const party of CONFIRMED_PARTIES) await setEntityConfirmed(party, false);
      await candidateToOpenCard(contestantNominationEditor);
      await contestantNominationEditor.expectParentEmptyLine(openCard, true);
    }
  },
  {
    // The details step with "Other" chosen and a long party name typed into its field.
    // Anchor on the card. Marker: the name field.
    name: 'nomination-details-other-named',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.card,
    postLoginTestId: testIds.contestant.nominationEditor.otherInput,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      const openCard = { election: OPEN_ELECTION_NAME.en };
      await startFrom(NEW_CANDIDATE_EDITOR.grant, 'none');
      await setAnswers(NEW_CANDIDATE_EDITOR.grant, NOTHING_ANSWERED);
      await candidateToOpenCard(contestantNominationEditor);
      await contestantNominationEditor.chooseParent(openCard, 'other');
      await contestantNominationEditor.typeOtherName(openCard, LONG_ORGANIZATION_NAME.en);
      await contestantNominationEditor.expectOtherName(openCard, LONG_ORGANIZATION_NAME.en);
      await contestantNominationEditor.expectSubmit('continue', 'saveAndContinue');
    }
  },
  {
    // The details step after Continue was pressed with the required party group of the closed-list card left empty: the group in error with its message, and the message region saying that something is missing.
    // Anchor on the card. Marker: the message region, from which the reach reads that the outcome is a failed check.
    name: 'nomination-details-required-error',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.card,
    postLoginTestId: testIds.contestant.nominationEditor.saveMessage,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      const listCard = { election: LIST_ELECTION_NAME.en };
      const openCard = { election: OPEN_ELECTION_NAME.en };
      await startFrom(NEW_CANDIDATE_EDITOR.grant, 'none');
      await setAnswers(NEW_CANDIDATE_EDITOR.grant, NOTHING_ANSWERED);
      await candidateToNewCards(contestantNominationEditor);
      await contestantNominationEditor.chooseParent(openCard, 'none');
      await contestantNominationEditor.submit();
      await contestantNominationEditor.expectStep('details');
      await contestantNominationEditor.expectError(listCard, 'parent');
      await contestantNominationEditor.expectSaveMessage('invalid');
    }
  },
  {
    // The details step when the entities a nomination can stand under cannot be read: the error message in the cards' place, and no main button.
    // Anchor on the page. Marker: the error message.
    name: 'nomination-details-options-error',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.detailsPage,
    postLoginTestId: testIds.shared.errorMessage,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      await startFrom(NEW_CANDIDATE_EDITOR.grant, 'none');
      await contestantNominationEditor.failParentOptions();
      await contestantNominationEditor.openStep(NEW_CANDIDATE_EDITOR.grant, 'details', {
        elections: [OPEN_ELECTION_EXTERNAL_ID]
      });
      await contestantNominationEditor.expectStep('details');
      await contestantNominationEditor.expectOptionsError();
      await contestantNominationEditor.expectNoSubmit();
    }
  },
  {
    // The details step while its save is under way: the card and the main button in its saving form. The write is held in the browser and aborted after the scan.
    // Anchor on the card. Marker: the main button.
    name: 'nomination-details-saving',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.card,
    postLoginTestId: testIds.contestant.nominationEditor.submit,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      const openCard = { election: OPEN_ELECTION_NAME.en };
      await startFrom(NEW_CANDIDATE_EDITOR.grant, 'none');
      await setAnswers(NEW_CANDIDATE_EDITOR.grant, NOTHING_ANSWERED);
      await candidateToOpenCard(contestantNominationEditor);
      await contestantNominationEditor.chooseParent(openCard, 'none');
      await contestantNominationEditor.holdNextSave();
      await contestantNominationEditor.submit();
      await contestantNominationEditor.expectEditorState('saving');
    }
  },
  {
    // The details step while the entities a nomination can stand under are being read: the loading indicator in the cards' place and the main button in its loading form. The read is held in the browser and let through after the scan.
    // Anchor and marker: the page.
    name: 'nomination-details-loading',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.detailsPage,
    postLoginTestId: testIds.contestant.nominationEditor.detailsPage,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      await startFrom(NEW_CANDIDATE_EDITOR.grant, 'none');
      await contestantNominationEditor.holdParentOptions();
      await contestantNominationEditor.openStep(NEW_CANDIDATE_EDITOR.grant, 'details', {
        elections: [OPEN_ELECTION_EXTERNAL_ID]
      });
      await contestantNominationEditor.expectStep('details');
      await contestantNominationEditor.expectEditorState('loading');
    }
  }
];

/**
 * The states of the editor and of the nominations view that are scanned under the session of the party with two confirmed nominations. Every entry's `reach` writes the state it reads and then loads its page as a new document.
 */
const EDIT_ORGANIZATION_SCANS: ReadonlyArray<ContestantAxeRoute> = [
  {
    // The constituency step as a party sees it: the regions of the closed-list election, each with a checkbox, in a group named for the constituency group, the region the party stands in checked, Continue enabled, and Cancel.
    // Anchor and marker: the list, which stands in the loading indicator's place once the elections are on the page.
    name: 'nomination-constituencies-several',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.constituenciesList,
    postLoginTestId: testIds.contestant.nominationEditor.constituenciesList,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      await startFrom(EDIT_ORGANIZATION_EDITOR.grant, 'seeded');
      await setAnswers(EDIT_ORGANIZATION_EDITOR.grant, NOTHING_ANSWERED);
      await contestantNominationEditor.open(EDIT_ORGANIZATION_EDITOR.grant);
      await contestantNominationEditor.expectStep('elections');
      await contestantNominationEditor.continueFromElections();
      await contestantNominationEditor.expectStep('constituencies');
      await contestantNominationEditor.expectConstituencyLists([LIST_ELECTION_NAME.en]);
      await contestantNominationEditor.expectCheckedConstituencies([NORTH_CONSTITUENCY_NAME.en]);
      await contestantNominationEditor.expectConstituenciesContinue(true);
    }
  },
  {
    // The details step of a party with two confirmed nominations, nothing changed: on each card the status row, the line that a change must be confirmed again, the symbol field — filled on one card — the alliance group with "None" chosen and both alliances listed, and Remove; above the cards the link back to the selection. The main button says Continue.
    // Anchor on a card. Marker: the line that a change must be confirmed again, which a card shows only for a confirmed nomination that is kept.
    name: 'nomination-details-existing',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.card,
    postLoginTestId: testIds.contestant.nominationEditor.confirmedNote,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      const openCard = { election: OPEN_ELECTION_NAME.en };
      await startFrom(EDIT_ORGANIZATION_EDITOR.grant, 'seeded');
      await setAnswers(EDIT_ORGANIZATION_EDITOR.grant, NOTHING_ANSWERED);
      await continueToDetails(contestantNominationEditor, EDIT_ORGANIZATION_EDITOR.grant);
      await contestantNominationEditor.expectCards([EDIT_ORGANIZATION_LIST_CARD, EDIT_ORGANIZATION_OPEN_CARD]);
      await contestantNominationEditor.expectChangeSelection(true);
      await contestantNominationEditor.expectStatus(openCard, 'confirmed');
      await contestantNominationEditor.expectSymbol(openCard, EDIT_ORGANIZATION_ELECTION_SYMBOL);
      await contestantNominationEditor.expectParentGroup(openCard, {
        shown: true,
        required: false,
        chosen: 'none',
        options: ALLIANCE_OPTIONS
      });
      await contestantNominationEditor.expectSubmit('continue', 'continue');
      await contestantNominationEditor.expectNotes(openCard, CONFIRMED_KEPT_NOTES);
    }
  },
  {
    // The details step with both of the party's cards removed: each shows the warning line that its nomination will be removed and Keep, and no field. With no nomination left, the main button says it saves and returns.
    // Anchor on Keep, which a card shows only while its nomination is about to be removed. Marker: the warning line of a removed card.
    name: 'nomination-details-removed',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.keep,
    postLoginTestId: testIds.contestant.nominationEditor.removedNote,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      const listCard = { election: LIST_ELECTION_NAME.en };
      const openCard = { election: OPEN_ELECTION_NAME.en };
      await startFrom(EDIT_ORGANIZATION_EDITOR.grant, 'seeded');
      await setAnswers(EDIT_ORGANIZATION_EDITOR.grant, NOTHING_ANSWERED);
      await continueToDetails(contestantNominationEditor, EDIT_ORGANIZATION_EDITOR.grant);
      await contestantNominationEditor.expectCards([EDIT_ORGANIZATION_LIST_CARD, EDIT_ORGANIZATION_OPEN_CARD]);
      await contestantNominationEditor.remove(listCard);
      await contestantNominationEditor.remove(openCard);
      await contestantNominationEditor.expectCards([
        { ...EDIT_ORGANIZATION_LIST_CARD, state: 'removed' },
        { ...EDIT_ORGANIZATION_OPEN_CARD, state: 'removed' }
      ]);
      await contestantNominationEditor.expectParentGroup(openCard, { shown: false });
      await contestantNominationEditor.expectSubmit('return', 'saveAndReturn');
      await contestantNominationEditor.expectFocusOn({ on: 'keep', card: openCard });
      await contestantNominationEditor.expectNotes(listCard, REMOVED_NOTES);
      await contestantNominationEditor.expectNotes(openCard, REMOVED_NOTES);
    }
  },
  {
    // The details step after a save the database refused because candidates are listed under the nomination that was to be removed: the message region with that message, the removed card still about to be removed, the other card kept, and focus on the main button, which says it saves and continues.
    // Anchor on the warning line of the removed card. Marker: the message region, from which the reach reads why the save was refused.
    name: 'nomination-details-has-candidates',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.removedNote,
    postLoginTestId: testIds.contestant.nominationEditor.saveMessage,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      const listCard = { election: LIST_ELECTION_NAME.en };
      await startFrom(EDIT_ORGANIZATION_EDITOR.grant, 'seeded');
      await setAnswers(EDIT_ORGANIZATION_EDITOR.grant, NOTHING_ANSWERED);
      // A candidate is listed under the party's nomination in the closed-list election.
      await setNominations(CHILD_CANDIDATE, 'seeded');
      await continueToDetails(contestantNominationEditor, EDIT_ORGANIZATION_EDITOR.grant);
      await contestantNominationEditor.expectCards([EDIT_ORGANIZATION_LIST_CARD, EDIT_ORGANIZATION_OPEN_CARD]);
      await contestantNominationEditor.remove(listCard);
      await contestantNominationEditor.submit();
      await contestantNominationEditor.expectStep('details');
      await contestantNominationEditor.expectCards([
        { ...EDIT_ORGANIZATION_LIST_CARD, state: 'removed' },
        EDIT_ORGANIZATION_OPEN_CARD
      ]);
      await contestantNominationEditor.expectSubmit('continue', 'saveAndContinue');
      await contestantNominationEditor.expectFocusOn({ on: 'submit' });
      await contestantNominationEditor.expectSaveMessage('hasCandidates');
    }
  },
  {
    // The nominations view of a party whose nominations are listed while no election admits a party: the sentence that says where the party is nominated, the two cards, and no link to the editor.
    // Anchor on a card. Marker: the list, of which the reach reads from the view's container that no entry to the editor is offered and no lock is on, and from the view that it holds no control but its main button.
    name: 'nominations-listed-no-election',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominations.card,
    postLoginTestId: testIds.contestant.nominations.list,
    reach: async (page) => {
      const { contestantNominationsPage } = contestantNominationsPagesOf(page);
      await startFrom(EDIT_ORGANIZATION_EDITOR.grant, 'seeded');
      for (const election of ELECTIONS_THAT_ADMIT_A_PARTY) await setNominationShape(election, 'candidate_only');
      // A full page load: an election's nomination shape is read when a page is loaded.
      await contestantNominationsPage.open(EDIT_ORGANIZATION_EDITOR.grant);
      await contestantNominationsPage.expectShown(EDIT_ORGANIZATION_EDITOR.grant);
      await contestantNominationsPage.expectCardCount(2);
      await contestantNominationsPage.expectLockedNote(false);
      await contestantNominationsPage.expectDescription(VIEW_SENTENCE.listed.organization);
      await contestantNominationsPage.expectNoEditAction();
      await contestantNominationsPage.expectState({ state: 'listed', locked: false, editable: false });
    }
  }
];

/**
 * The states of the editor and of the nominations view that are scanned under the session of the candidate nominated under a party. Every entry's `reach` writes the state it reads and then loads its page as a new document.
 */
const EDIT_CANDIDATE_SCANS: ReadonlyArray<ContestantAxeRoute> = [
  {
    // The nominations view while answers are locked and nominations are not: the note that says nominations cannot be edited because answers are locked, with its one support button, above the candidate's card, and no link to the editor.
    // Anchor on the card. Marker: the note, from which the reach reads that its reason is the answers lock.
    name: 'nominations-answers-locked',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominations.card,
    postLoginTestId: testIds.contestant.nominations.lockedNote,
    reach: async (page) => {
      const { contestantNominationsPage } = contestantNominationsPagesOf(page);
      await startFrom(EDIT_CANDIDATE_EDITOR.grant, 'seeded');
      await setContestantEditing('locked');
      // A full page load: the lock is a setting, read when a page is loaded.
      await contestantNominationsPage.open(EDIT_CANDIDATE_EDITOR.grant);
      await contestantNominationsPage.expectShown(EDIT_CANDIDATE_EDITOR.grant);
      await contestantNominationsPage.expectState({ state: 'listed', locked: true, editable: false });
      await contestantNominationsPage.expectCardCount(1);
      await contestantNominationsPage.expectSupportButtons(1);
      await contestantNominationsPage.expectNoEditAction();
      await contestantNominationsPage.expectLockedNote(true, 'nominationsAnswersLocked');
    }
  },
  {
    // The nominations view listing a nomination under a party the candidate typed: its parent row shows the typed name and, under it, the line that the party was requested; the candidate's other card names its party as a listed one. The view offers Return after its main button.
    // Anchor on a card. Marker: the row of the typed name, which a card renders only for a nomination that names a party by a typed name.
    name: 'nominations-requested-parent',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominations.card,
    postLoginTestId: testIds.contestant.nominations.requestedParent,
    reach: async (page) => {
      const { contestantNominationsPage } = contestantNominationsPagesOf(page);
      await startFrom(EDIT_CANDIDATE_EDITOR.grant, 'seeded');
      await addNomination(EDIT_CANDIDATE_EDITOR.grant, OPEN_NATION_CONTEST, {
        externalId: EDIT_CANDIDATE_TYPED_PARTY_NOMINATION_EXTERNAL_ID,
        parent: { kind: 'other', name: TYPED_PARTY_NAME }
      });
      await contestantNominationsPage.open(EDIT_CANDIDATE_EDITOR.grant);
      await contestantNominationsPage.expectShown(EDIT_CANDIDATE_EDITOR.grant);
      await contestantNominationsPage.expectState({ state: 'listed', locked: false, editable: true });
      await contestantNominationsPage.expectCardCount(2);
      await contestantNominationsPage.expectReturnAction();
      await contestantNominationsPage.expectCardOf({
        election: OPEN_ELECTION_NAME.en,
        constituency: NATION_CONSTITUENCY_NAME.en,
        symbol: null,
        parent: null,
        confirmed: false,
        requestedParent: TYPED_PARTY_NAME
      });
    }
  },
  {
    // The details step of a candidate with its stored party chosen and nothing left to do: one kept, confirmed card whose required group shows the party's row as the chosen one, and a main button that says Return.
    // Anchor on the card. Marker: the line that a change must be confirmed again. The reach reads from the group that a listed party is chosen and from the main button what it says.
    name: 'nomination-details-chosen-party',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.card,
    postLoginTestId: testIds.contestant.nominationEditor.confirmedNote,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      const listCard = { election: LIST_ELECTION_NAME.en };
      await startFrom(EDIT_CANDIDATE_EDITOR.grant, 'seeded');
      await setAnswers(EDIT_CANDIDATE_EDITOR.grant, EVERYTHING_ANSWERED);
      await continueToDetails(contestantNominationEditor, EDIT_CANDIDATE_EDITOR.grant);
      await contestantNominationEditor.expectCards([EDIT_CANDIDATE_LIST_CARD]);
      await contestantNominationEditor.expectNotes(listCard, CONFIRMED_KEPT_NOTES);
      await contestantNominationEditor.expectSymbol(listCard, EDIT_CANDIDATE_ELECTION_SYMBOL);
      await contestantNominationEditor.expectParentGroup(listCard, {
        shown: true,
        required: true,
        chosen: 'entity',
        options: LIST_PARTY_OPTIONS
      });
      await contestantNominationEditor.expectSubmit('return', 'return');
    }
  },
  {
    // The details step after a save that was not stored because the nominations had been changed elsewhere: the message region with that message, the cards as the nominations now are — one new card, with nothing of what was typed — and focus on the main button.
    // Anchor on the card. Marker: the message region, from which the reach reads that the nominations were changed.
    name: 'nomination-details-changed',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.card,
    postLoginTestId: testIds.contestant.nominationEditor.saveMessage,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      const listCard = { election: LIST_ELECTION_NAME.en };
      await startFrom(EDIT_CANDIDATE_EDITOR.grant, 'seeded');
      await setAnswers(EDIT_CANDIDATE_EDITOR.grant, NOTHING_ANSWERED);
      await continueToDetails(contestantNominationEditor, EDIT_CANDIDATE_EDITOR.grant);
      await contestantNominationEditor.expectCards([EDIT_CANDIDATE_LIST_CARD]);
      await contestantNominationEditor.typeSymbol(listCard, CHANGED_SYMBOL);
      // While the editor is open, an administrator removes the nomination the card was built on.
      await setNominations(EDIT_CANDIDATE_EDITOR.grant, 'none');
      await contestantNominationEditor.submit();
      await contestantNominationEditor.expectStep('details');
      await contestantNominationEditor.expectCards([{ ...EDIT_CANDIDATE_LIST_CARD, state: 'new', confirmed: false }]);
      await contestantNominationEditor.expectSymbol(listCard, '');
      await contestantNominationEditor.expectSubmit('continue', 'saveAndContinue');
      await contestantNominationEditor.expectFocusOn({ on: 'submit' });
      await contestantNominationEditor.expectSaveMessage('changed');
    }
  },
  {
    // The logout modal in its unsaved-changes state over the details step, after the symbol of the candidate's card was changed and left, so the editor holds an unsaved change; every question is answered, so the entity has no task left and the modal says only that the changes will be lost.
    // The dialog carries no test id, so the anchor is the header's Log out under it, and the reach's last steps wait for the dialog to be open and read what it says; the scan reads the document with the dialog in it. Marker: the card, which the details step alone renders.
    // The page's clock is held still before the press, so the count never ends: its end would sign out the session every scan of this describe reads. The sign-out request is answered with a failure before the press, so a press that logs out at once, as it does when no unsaved change is registered, never reaches the server and the reach fails at the dialog.
    // Nothing is submitted: the change lives only in this test's browser context.
    name: 'nomination-details-unsaved-logout',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.shared.header.logout,
    postLoginTestId: testIds.contestant.nominationEditor.card,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      await startFrom(EDIT_CANDIDATE_EDITOR.grant, 'seeded');
      await setAnswers(EDIT_CANDIDATE_EDITOR.grant, EVERYTHING_ANSWERED);
      await continueToDetails(contestantNominationEditor, EDIT_CANDIDATE_EDITOR.grant);
      await contestantNominationEditor.expectCards([EDIT_CANDIDATE_LIST_CARD]);
      const headerLogout = createHeaderLogout(page);
      await contestantNominationEditor.typeSymbol({ election: LIST_ELECTION_NAME.en }, CHANGED_SYMBOL);
      await headerLogout.holdClockStill();
      await headerLogout.failSignOut();
      await headerLogout.pressExpectingDialog();
      await headerLogout.expectModalSaysUnsavedAlone();
      await headerLogout.expectNoSignOutRequest();
    }
  },
  {
    // The constituency step with the section that stands in for a picker: the candidate stands in the closed-list election twice, so that election is kept as stored, beside the picker of the open election, which the test holds over the regions too.
    // Anchor and marker: the section.
    name: 'nomination-constituencies-kept',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.constituenciesKept,
    postLoginTestId: testIds.contestant.nominationEditor.constituenciesKept,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      await startFrom(EDIT_CANDIDATE_EDITOR.grant, 'seeded');
      await addNomination(EDIT_CANDIDATE_EDITOR.grant, LIST_SOUTH_CONTEST, {
        externalId: SECOND_LIST_NOMINATION_EXTERNAL_ID,
        parent: { kind: 'other', name: TYPED_PARTY_NAME }
      });
      await setElectionHeldInGroup(OPEN_ELECTION_EXTERNAL_ID, REGIONS_GROUP_EXTERNAL_ID, true);
      await contestantNominationEditor.open(EDIT_CANDIDATE_EDITOR.grant);
      await contestantNominationEditor.expectStep('elections');
      await contestantNominationEditor.setElection(OPEN_ELECTION_NAME.en, true);
      await contestantNominationEditor.continueFromElections();
      await contestantNominationEditor.expectStep('constituencies');
      await contestantNominationEditor.expectKept(LIST_ELECTION_NAME.en);
    }
  },
  {
    // The details step with a moved card: the candidate's nomination in the northern region, with the southern one chosen, is one card at the southern region that names the northern one.
    // Anchor on the card. Marker: the line that names the previous constituency.
    name: 'nomination-details-moved',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.card,
    postLoginTestId: testIds.contestant.nominationEditor.cardPreviousConstituency,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      const listCard = { election: LIST_ELECTION_NAME.en };
      await startFrom(EDIT_CANDIDATE_EDITOR.grant, 'seeded');
      await setAnswers(EDIT_CANDIDATE_EDITOR.grant, NOTHING_ANSWERED);
      await contestantNominationEditor.open(EDIT_CANDIDATE_EDITOR.grant);
      await contestantNominationEditor.expectStep('elections');
      await contestantNominationEditor.continueFromElections();
      await contestantNominationEditor.expectStep('constituencies');
      await contestantNominationEditor.chooseConstituency(SOUTH_CONSTITUENCY_NAME.en);
      await contestantNominationEditor.continueFromConstituencies();
      await contestantNominationEditor.expectStep('details');
      await contestantNominationEditor.expectCards([
        { ...EDIT_CANDIDATE_LIST_CARD, constituency: SOUTH_CONSTITUENCY_NAME.en, moved: true }
      ]);
      await contestantNominationEditor.expectNotes(listCard, {
        ...CONFIRMED_KEPT_NOTES,
        previousConstituency: NORTH_CONSTITUENCY_NAME.en
      });
    }
  },
  {
    // The details step with a card whose party is no longer listed: the party is unconfirmed, so it is the group's first option, chosen, with its line.
    // Anchor on the card. Marker: the group.
    name: 'nomination-details-unlisted-parent',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.card,
    postLoginTestId: testIds.contestant.nominationEditor.parent,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      const listCard = { election: LIST_ELECTION_NAME.en };
      await startFrom(EDIT_CANDIDATE_EDITOR.grant, 'seeded');
      await setEntityConfirmed(GREEN_ORGANIZATION, false);
      await continueToDetails(contestantNominationEditor, EDIT_CANDIDATE_EDITOR.grant);
      await contestantNominationEditor.expectCards([EDIT_CANDIDATE_LIST_CARD]);
      expect(await contestantNominationEditor.parentOptionKinds(listCard)).toEqual([
        'unlisted',
        'entity',
        'entity',
        'entity',
        'other'
      ]);
      await contestantNominationEditor.expectParentHint(listCard, GREEN_ORGANIZATION_NAME.en, true);
    }
  },
  {
    // The details step of the candidate with its one card removed: the line that its confirmed nomination will be removed, and Keep. The candidate counterpart of the party's removed cards.
    // Anchor on Keep. Marker: the line of the removed card.
    name: 'nomination-details-removed-candidate',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.keep,
    postLoginTestId: testIds.contestant.nominationEditor.removedNote,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      const listCard = { election: LIST_ELECTION_NAME.en };
      await startFrom(EDIT_CANDIDATE_EDITOR.grant, 'seeded');
      await setAnswers(EDIT_CANDIDATE_EDITOR.grant, NOTHING_ANSWERED);
      await continueToDetails(contestantNominationEditor, EDIT_CANDIDATE_EDITOR.grant);
      await contestantNominationEditor.remove(listCard);
      await contestantNominationEditor.expectCards([{ ...EDIT_CANDIDATE_LIST_CARD, state: 'removed' }]);
      await contestantNominationEditor.expectSubmit('return', 'saveAndReturn');
      await contestantNominationEditor.expectNotes(listCard, REMOVED_NOTES);
    }
  }
];

/**
 * The state of the nominations view that is scanned under the session of the party with no nomination. Its `reach` writes the state it reads and then loads the view as a new document.
 */
const NEW_ORGANIZATION_SCANS: ReadonlyArray<ContestantAxeRoute> = [
  {
    // The nominations view of a party with no nomination while no election admits a party: the sentence that says so, one support button, and a main button that returns to the home.
    // Anchor and marker: the sentence in place of the nominations, from which the reach reads that it is the one for no election to stand in.
    name: 'nominations-no-election',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominations.empty,
    postLoginTestId: testIds.contestant.nominations.empty,
    reach: async (page) => {
      const { contestantNominationsPage } = contestantNominationsPagesOf(page);
      await startFrom(NEW_ORGANIZATION_EDITOR.grant, 'none');
      for (const election of ELECTIONS_THAT_ADMIT_A_PARTY) await setNominationShape(election, 'candidate_only');
      // A full page load: an election's nomination shape is read when a page is loaded.
      await contestantNominationsPage.open(NEW_ORGANIZATION_EDITOR.grant);
      await contestantNominationsPage.expectShown(NEW_ORGANIZATION_EDITOR.grant);
      await contestantNominationsPage.expectState({ state: 'empty', locked: false, editable: false });
      await contestantNominationsPage.expectLockedNote(false);
      await contestantNominationsPage.expectSupportButtons(1);
      await contestantNominationsPage.expectButton('return');
      await contestantNominationsPage.expectEmptySentence(VIEW_SENTENCE.emptyNoElection.organization, 'noElection');
    }
  },
  {
    // The details step of the party with no nomination after Continue was pressed with "Other" chosen and no alliance name typed: the name field in error and the message region saying that something is missing. The party counterpart of the candidate's failed check.
    // Anchor on the name field's message. Marker: the message region.
    name: 'nomination-details-invalid-organization',
    fixture: 'raw',
    routeId: 'ContestantAppNominations',
    contentTestId: testIds.contestant.nominationEditor.otherError,
    postLoginTestId: testIds.contestant.nominationEditor.saveMessage,
    reach: async (page) => {
      const { contestantNominationEditor } = contestantNominationsPagesOf(page);
      const openCard = { election: OPEN_ELECTION_NAME.en };
      await startFrom(NEW_ORGANIZATION_EDITOR.grant, 'none');
      await setAnswers(NEW_ORGANIZATION_EDITOR.grant, NOTHING_ANSWERED);
      await contestantNominationEditor.openStep(NEW_ORGANIZATION_EDITOR.grant, 'details', {
        elections: [OPEN_ELECTION_EXTERNAL_ID]
      });
      await contestantNominationEditor.expectStep('details');
      await contestantNominationEditor.chooseParent(openCard, 'other');
      await contestantNominationEditor.submit();
      await contestantNominationEditor.expectStep('details');
      await contestantNominationEditor.expectError(openCard, 'otherName');
      await contestantNominationEditor.expectSaveMessage('invalid');
    }
  }
];

test.describe('contestant-nominations: the accessibility scans', () => {
  test.describe("as the unnominated candidate's editor", () => {
    test.use({ storageState: NEW_CANDIDATE_EDITOR.storageStatePath });

    test.afterEach(async ({ page }) => {
      await restoreAfterScan(page, NEW_CANDIDATE_EDITOR.grant, 'none');
    });

    for (const entry of NEW_CANDIDATE_SCANS) {
      declareScans(entry);
    }
  });

  test.describe("as the nominated party's editor", () => {
    test.use({ storageState: EDIT_ORGANIZATION_EDITOR.storageStatePath });

    test.afterEach(async ({ page }) => {
      await restoreAfterScan(page, EDIT_ORGANIZATION_EDITOR.grant, 'seeded');
    });

    for (const entry of EDIT_ORGANIZATION_SCANS) {
      declareScans(entry);
    }
  });

  test.describe("as the nominated candidate's editor", () => {
    test.use({ storageState: EDIT_CANDIDATE_EDITOR.storageStatePath });

    test.afterEach(async ({ page }) => {
      await restoreAfterScan(page, EDIT_CANDIDATE_EDITOR.grant, 'seeded');
    });

    for (const entry of EDIT_CANDIDATE_SCANS) {
      declareScans(entry);
    }
  });

  test.describe("as the unnominated party's editor", () => {
    test.use({ storageState: NEW_ORGANIZATION_EDITOR.storageStatePath });

    test.afterEach(async ({ page }) => {
      await restoreAfterScan(page, NEW_ORGANIZATION_EDITOR.grant, 'none');
    });

    for (const entry of NEW_ORGANIZATION_SCANS) {
      declareScans(entry);
    }
  });
});
