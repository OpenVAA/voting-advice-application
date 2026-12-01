/**
 * @file states.spec.ts — perm-chain spec, one surface of the `perm-contestant-nominations` project.
 *
 * `states:` is a state of the editor that only a request the server cannot answer, a limit, a second nomination in one election, a setting or a refused save's re-read brings about: a save that fails, the limit on parties waiting for confirmation, parent options that cannot be read, the constituency step's section for an election the entity stands in several times, the two lines of a card about to be removed, the details step when a constituency is chosen first, and a refused save whose re-read forwards to another step. A request is made to fail by a step of the editor's fixture, which lets it through again in `finally`; every other state is written by a state step and put back in `finally`.
 *
 * The dataset, the sessions, the order of the tests and the rigidity contract every spec of this folder keeps are described in `helpers.ts`.
 */

import {
  CHANGED_SYMBOL,
  continueToDetails,
  EDIT_CANDIDATE_LIST_CARD,
  EDIT_CANDIDATE_SEEDED_NOMINATION,
  NOTHING_ANSWERED,
  TYPED_PARTY_NAME
} from './helpers';
import {
  addNomination,
  chooseConstituencyFirst,
  clearOriginatedPendingParents,
  clearWrittenNominations,
  expect,
  nominationsOf,
  restoreConstituencyFirst,
  setAnswers,
  setElectionHeldInGroup,
  setNominations,
  setNominationShape,
  setOriginatedPendingParents,
  startFrom,
  test
} from '../../../fixtures/contestant/perm-contestant-nominations';
import {
  CONTESTANT_NOMINATIONS_PREFIX,
  EDIT_CANDIDATE_EDITOR,
  EDIT_CANDIDATE_ELECTION_SYMBOL,
  LIST_ELECTION_EXTERNAL_ID,
  LIST_ELECTION_NAME,
  LIST_SOUTH_CONTEST,
  LONG_ORGANIZATION_NAME,
  NEW_CANDIDATE_EDITOR,
  NORTH_CONSTITUENCY_EXTERNAL_ID,
  OPEN_ELECTION_EXTERNAL_ID,
  OPEN_ELECTION_NAME,
  OPEN_NATION_CONTEST,
  SEEDED_NOMINATION_SHAPES,
  SOUTH_CONSTITUENCY_NAME
} from '../../../utils/permContestantNominationsData';

/** The dataset's group of the two regions, over which the closed-list election is held. */
const REGIONS_GROUP_EXTERNAL_ID = `${CONTESTANT_NOMINATIONS_PREFIX}cg-regions`;

/** The limit on party nominations a user may originate that wait for confirmation. */
const PENDING_PARENT_LIMIT = 10;

/** The nominated candidate's second nomination in the closed-list election, in the southern region. */
const SECOND_LIST_NOMINATION_EXTERNAL_ID = `${CONTESTANT_NOMINATIONS_PREFIX}nom-ca-edit-list-south-states`;

/** An unconfirmed nomination of the nominated candidate in the open election. */
const UNCONFIRMED_OPEN_NOMINATION_EXTERNAL_ID = `${CONTESTANT_NOMINATIONS_PREFIX}nom-ca-edit-open-states`;

/** The selection of the nominated candidate's one seeded nomination. */
const EDIT_CANDIDATE_SELECTION = Object.freeze({
  elections: [LIST_ELECTION_EXTERNAL_ID],
  constituencies: [NORTH_CONSTITUENCY_EXTERNAL_ID]
});

test.afterAll(async () => {
  await clearWrittenNominations();
});

test.describe('contestant-nominations: states a request, a limit, a setting or a re-read brings about', () => {
  test.describe("as the nominated candidate's editor", () => {
    test.use({ storageState: EDIT_CANDIDATE_EDITOR.storageStatePath });

    test(
      'states: a save the server cannot complete says so, keeps the draft, and a second press stores it',
      { tag: '@nomination-definition' },
      async ({ contestantNominationEditor, contestantNominationsPage }) => {
        const listCard = { election: LIST_ELECTION_NAME.en };
        await startFrom(EDIT_CANDIDATE_EDITOR.grant, 'seeded');
        await setAnswers(EDIT_CANDIDATE_EDITOR.grant, NOTHING_ANSWERED);
        try {
          await continueToDetails(contestantNominationEditor, EDIT_CANDIDATE_EDITOR.grant);
          await contestantNominationEditor.typeSymbol(listCard, CHANGED_SYMBOL);
          await contestantNominationEditor.failNextSave();
          await contestantNominationEditor.submit();

          // Nothing was stored. The page says so in its own words, and the card and what was typed stay.
          await contestantNominationEditor.expectSaveMessage('failed');
          await contestantNominationEditor.expectStep('details');
          await contestantNominationEditor.expectCards([EDIT_CANDIDATE_LIST_CARD]);
          await contestantNominationEditor.expectSymbol(listCard, CHANGED_SYMBOL);
          await contestantNominationEditor.expectFocusOn({ on: 'submit' });
          await contestantNominationEditor.expectSubmit('continue', 'saveAndContinue');
          expect(await nominationsOf(EDIT_CANDIDATE_EDITOR.grant)).toEqual([EDIT_CANDIDATE_SEEDED_NOMINATION]);

          // Once the server answers again, a second press stores the draft.
          await contestantNominationEditor.liftRequestStubs();
          await contestantNominationEditor.submit();
          await contestantNominationsPage.expectShown(EDIT_CANDIDATE_EDITOR.grant);
          expect(await nominationsOf(EDIT_CANDIDATE_EDITOR.grant)).toEqual([
            { ...EDIT_CANDIDATE_SEEDED_NOMINATION, electionSymbol: CHANGED_SYMBOL, confirmed: false }
          ]);
          await contestantNominationEditor.expectNoDialog();
        } finally {
          await contestantNominationEditor.liftRequestStubs();
          await setNominations(EDIT_CANDIDATE_EDITOR.grant, 'seeded');
        }
      }
    );

    test(
      'states: parent options that cannot be read show the error in place of the cards and no main button',
      { tag: '@nomination-definition' },
      async ({ contestantNominationEditor }) => {
        await startFrom(EDIT_CANDIDATE_EDITOR.grant, 'seeded');
        try {
          await contestantNominationEditor.failParentOptions();
          await continueToDetails(contestantNominationEditor, EDIT_CANDIDATE_EDITOR.grant);
          await contestantNominationEditor.expectOptionsError();
          await contestantNominationEditor.expectNoSubmit();
          expect(await nominationsOf(EDIT_CANDIDATE_EDITOR.grant)).toEqual([EDIT_CANDIDATE_SEEDED_NOMINATION]);
          await contestantNominationEditor.expectNoDialog();
        } finally {
          await contestantNominationEditor.liftRequestStubs();
        }
      }
    );

    test(
      'states: an election the entity stands in several times is listed as kept on the constituency step',
      { tag: '@nomination-definition' },
      async ({ contestantNominationEditor }) => {
        await startFrom(EDIT_CANDIDATE_EDITOR.grant, 'seeded');
        // A second nomination in the closed-list election, and the open election held over the regions too, so that the constituency step has a choice to ask beside the kept section.
        await addNomination(EDIT_CANDIDATE_EDITOR.grant, LIST_SOUTH_CONTEST, {
          externalId: SECOND_LIST_NOMINATION_EXTERNAL_ID,
          parent: { kind: 'other', name: TYPED_PARTY_NAME }
        });
        await setElectionHeldInGroup(OPEN_ELECTION_EXTERNAL_ID, REGIONS_GROUP_EXTERNAL_ID, true);
        try {
          await contestantNominationEditor.open(EDIT_CANDIDATE_EDITOR.grant);
          await contestantNominationEditor.expectStep('elections');
          await contestantNominationEditor.setElection(OPEN_ELECTION_NAME.en, true);
          await contestantNominationEditor.continueFromElections();
          await contestantNominationEditor.expectStep('constituencies');
          await contestantNominationEditor.expectKept(LIST_ELECTION_NAME.en);
          await contestantNominationEditor.expectNoDialog();
        } finally {
          await setElectionHeldInGroup(OPEN_ELECTION_EXTERNAL_ID, REGIONS_GROUP_EXTERNAL_ID, false);
          await setNominations(EDIT_CANDIDATE_EDITOR.grant, 'seeded');
        }
      }
    );

    test(
      'states: a card unchecked on the election step and a card removed with its button each say how it was removed',
      { tag: '@nomination-definition' },
      async ({ contestantNominationEditor, contestantNominationsPage }) => {
        const listCard = { election: LIST_ELECTION_NAME.en };
        const openCard = { election: OPEN_ELECTION_NAME.en };
        await startFrom(EDIT_CANDIDATE_EDITOR.grant, 'seeded');
        await addNomination(EDIT_CANDIDATE_EDITOR.grant, OPEN_NATION_CONTEST, {
          externalId: UNCONFIRMED_OPEN_NOMINATION_EXTERNAL_ID
        });
        try {
          // The open election is unchecked on the election step: its unconfirmed card is about to be removed.
          await contestantNominationEditor.open(EDIT_CANDIDATE_EDITOR.grant);
          await contestantNominationEditor.expectStep('elections');
          await contestantNominationEditor.setElection(OPEN_ELECTION_NAME.en, false);
          await contestantNominationEditor.continueFromElections();
          await contestantNominationEditor.expectStep('constituencies');
          await contestantNominationEditor.continueFromConstituencies();
          await contestantNominationEditor.expectStep('details');
          await contestantNominationEditor.expectRemovalLine(openCard, 'unconfirmed');

          // The confirmed list card is removed with its own button, and says that a new nomination would have to be confirmed again.
          await contestantNominationEditor.remove(listCard);
          await contestantNominationEditor.expectRemovalLine(listCard, 'confirmed');

          await contestantNominationEditor.cancel();
          await contestantNominationsPage.expectShown(EDIT_CANDIDATE_EDITOR.grant);
          expect(await nominationsOf(EDIT_CANDIDATE_EDITOR.grant)).toHaveLength(2);
          await contestantNominationEditor.expectNoDialog();
        } finally {
          await setNominations(EDIT_CANDIDATE_EDITOR.grant, 'seeded');
        }
      }
    );

    test(
      'states: start from the constituency with nominations starts the cards from the stored nominations',
      { tag: '@nomination-definition' },
      async ({ contestantNominationEditor }) => {
        const listCard = { election: LIST_ELECTION_NAME.en };
        await startFrom(EDIT_CANDIDATE_EDITOR.grant, 'seeded');
        const prior = await chooseConstituencyFirst(REGIONS_GROUP_EXTERNAL_ID);
        try {
          await contestantNominationEditor.openStep(EDIT_CANDIDATE_EDITOR.grant, 'details', EDIT_CANDIDATE_SELECTION);
          await contestantNominationEditor.expectStep('details');
          await contestantNominationEditor.expectCards([EDIT_CANDIDATE_LIST_CARD]);
          await contestantNominationEditor.expectSymbol(listCard, EDIT_CANDIDATE_ELECTION_SYMBOL);
          await contestantNominationEditor.expectSubmit('continue', 'continue');
          await contestantNominationEditor.expectNoDialog();
        } finally {
          await restoreConstituencyFirst(prior);
        }
      }
    );

    test(
      'states: a refused save whose re-read leads to another step tells the user what happened',
      { tag: '@nomination-definition' },
      async ({ contestantNominationEditor }) => {
        const listCard = { election: LIST_ELECTION_NAME.en };
        await startFrom(EDIT_CANDIDATE_EDITOR.grant, 'seeded');
        await setAnswers(EDIT_CANDIDATE_EDITOR.grant, NOTHING_ANSWERED);
        try {
          await continueToDetails(contestantNominationEditor, EDIT_CANDIDATE_EDITOR.grant);
          await contestantNominationEditor.typeSymbol(listCard, CHANGED_SYMBOL);

          // While the editor is open, the closed-list election stops admitting candidates: the address's election can no longer be served.
          await setNominationShape(LIST_ELECTION_EXTERNAL_ID, 'organization_only');
          await contestantNominationEditor.submit();

          // The re-read forwards to the election step, which says that the nominations have changed.
          await contestantNominationEditor.expectStep('elections');
          await contestantNominationEditor.expectForwardedMessage('elections', true);
          expect(await nominationsOf(EDIT_CANDIDATE_EDITOR.grant)).toEqual([EDIT_CANDIDATE_SEEDED_NOMINATION]);
          await contestantNominationEditor.expectNoDialog();
        } finally {
          await setNominationShape(LIST_ELECTION_EXTERNAL_ID, SEEDED_NOMINATION_SHAPES[LIST_ELECTION_EXTERNAL_ID]);
          await setNominations(EDIT_CANDIDATE_EDITOR.grant, 'seeded');
        }
      }
    );
  });

  test.describe("as the unnominated candidate's editor", () => {
    test.use({ storageState: NEW_CANDIDATE_EDITOR.storageStatePath });

    test(
      'states: one party waiting for confirmation more than the limit refuses the save and keeps the draft',
      { tag: '@nomination-definition' },
      async ({ contestantNominationEditor }) => {
        const listCard = { election: LIST_ELECTION_NAME.en };
        await startFrom(NEW_CANDIDATE_EDITOR.grant, 'none');
        await setAnswers(NEW_CANDIDATE_EDITOR.grant, NOTHING_ANSWERED);
        await setOriginatedPendingParents(NEW_CANDIDATE_EDITOR, PENDING_PARENT_LIMIT);
        try {
          // The closed-list election in its southern region, under a party that is not nominated there: the save would originate one party nomination more.
          await contestantNominationEditor.open(NEW_CANDIDATE_EDITOR.grant);
          await contestantNominationEditor.expectStep('elections');
          await contestantNominationEditor.setElection(LIST_ELECTION_NAME.en, true);
          await contestantNominationEditor.continueFromElections();
          await contestantNominationEditor.expectStep('constituencies');
          await contestantNominationEditor.chooseConstituency(SOUTH_CONSTITUENCY_NAME.en);
          await contestantNominationEditor.continueFromConstituencies();
          await contestantNominationEditor.expectStep('details');
          await contestantNominationEditor.chooseParent(listCard, 'entity', LONG_ORGANIZATION_NAME.en);
          await contestantNominationEditor.submit();

          // Nothing was stored, and the draft stays.
          await contestantNominationEditor.expectSaveMessage('tooManyPending');
          await contestantNominationEditor.expectStep('details');
          await contestantNominationEditor.expectCards([
            {
              election: LIST_ELECTION_NAME.en,
              constituency: SOUTH_CONSTITUENCY_NAME.en,
              state: 'new',
              confirmed: false,
              moved: false
            }
          ]);
          await contestantNominationEditor.expectFocusOn({ on: 'submit' });
          await contestantNominationEditor.expectSubmit('continue', 'saveAndContinue');
          expect(await nominationsOf(NEW_CANDIDATE_EDITOR.grant)).toEqual([]);
          await contestantNominationEditor.expectNoDialog();
        } finally {
          await clearOriginatedPendingParents();
          await clearWrittenNominations();
          await setNominations(NEW_CANDIDATE_EDITOR.grant, 'none');
        }
      }
    );
  });
});
