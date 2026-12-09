/**
 * @file concurrent.spec.ts — perm-chain spec, one surface of the `perm-contestant-nominations` project.
 *
 * `concurrent:` is an administrator's write made while an entity's editor has the details step open: each test makes the write between two page steps, as a state step, and then presses the main button. The save is refused, the page says the nominations have changed and shows them as they now are, the administrator's nomination is never removed, moved or written over, and a second press writes nothing of the old draft. Each test puts the entity's seeded nominations back in `finally`.
 *
 * The dataset, the sessions, the order of the tests and the rigidity contract every spec of this folder keeps are described in `helpers.ts`.
 */

import {
  CHANGED_SYMBOL,
  continueToDetails,
  EDIT_CANDIDATE_LIST_CARD,
  EDIT_CANDIDATE_SEEDED_NOMINATION,
  NEW_LIST_CARD,
  NOTHING_ANSWERED,
  TYPED_PARTY_NAME
} from './helpers';
import {
  addNomination,
  changeNomination,
  clearWrittenNominations,
  expect,
  nominationsOf,
  setAnswers,
  setNominations,
  startFrom,
  test
} from '../../../fixtures/contestant/perm-contestant-nominations';
import {
  CONTESTANT_NOMINATIONS_PREFIX,
  EDIT_CANDIDATE_EDITOR,
  EDIT_CANDIDATE_ELECTION_SYMBOL,
  EDIT_CANDIDATE_NOMINATION_EXTERNAL_ID,
  GREEN_ORGANIZATION_NAME,
  LIST_ELECTION_NAME,
  LIST_SOUTH_CONTEST,
  NATION_CONSTITUENCY_NAME,
  NEW_CANDIDATE_EDITOR,
  NORTH_CONSTITUENCY_NAME,
  OPEN_ELECTION_NAME,
  OPEN_NATION_CONTEST,
  SOUTH_CONSTITUENCY_NAME
} from '../../../utils/permContestantNominationsData';

/** The nomination an administrator adds for the nominated candidate in the open election, which its editor did not choose. */
const ADDED_OPEN_NOMINATION_EXTERNAL_ID = `${CONTESTANT_NOMINATIONS_PREFIX}nom-ca-edit-open-concurrent`;

/** The nomination an administrator adds for the unnominated candidate in the closed-list election's southern region, while its editor chose the northern one. */
const ADDED_SOUTH_NOMINATION_EXTERNAL_ID = `${CONTESTANT_NOMINATIONS_PREFIX}nom-ca-new-list-south-concurrent`;

test.afterAll(async () => {
  await clearWrittenNominations();
});

test.describe('contestant-nominations: an administrator writes while the editor is open', () => {
  test.describe("as the nominated candidate's editor", () => {
    test.use({ storageState: EDIT_CANDIDATE_EDITOR.storageStatePath });

    test(
      'concurrent: a nomination an administrator adds in another election while the editor is open is kept, shown and survives the next save',
      { tag: '@nomination-definition' },
      async ({ contestantNominationEditor, contestantNominationsPage }) => {
        const listCard = { election: LIST_ELECTION_NAME.en };
        const added = {
          externalId: ADDED_OPEN_NOMINATION_EXTERNAL_ID,
          contest: OPEN_NATION_CONTEST,
          electionSymbol: '7',
          confirmed: true,
          parentEntityExternalId: null,
          requestedParent: null
        };
        await startFrom(EDIT_CANDIDATE_EDITOR.grant, 'seeded');
        await setAnswers(EDIT_CANDIDATE_EDITOR.grant, NOTHING_ANSWERED);
        try {
          await continueToDetails(contestantNominationEditor, EDIT_CANDIDATE_EDITOR.grant);
          await contestantNominationEditor.expectCards([EDIT_CANDIDATE_LIST_CARD]);
          await contestantNominationEditor.typeSymbol(listCard, CHANGED_SYMBOL);

          // While the editor is open, an administrator adds a confirmed nomination in the open election, which the editor did not choose.
          await addNomination(EDIT_CANDIDATE_EDITOR.grant, OPEN_NATION_CONTEST, {
            externalId: ADDED_OPEN_NOMINATION_EXTERNAL_ID,
            confirmed: true,
            electionSymbol: added.electionSymbol
          });
          await contestantNominationEditor.submit();

          // Nothing was stored. The cards are built from what is stored: the list card as it was, and the administrator's nomination kept, not about to be removed.
          await contestantNominationEditor.expectSaveMessage('changed');
          await contestantNominationEditor.expectStep('details');
          await contestantNominationEditor.expectCards([
            EDIT_CANDIDATE_LIST_CARD,
            {
              election: OPEN_ELECTION_NAME.en,
              constituency: NATION_CONSTITUENCY_NAME.en,
              state: 'kept',
              confirmed: true,
              moved: false
            }
          ]);
          await contestantNominationEditor.expectSymbol(listCard, EDIT_CANDIDATE_ELECTION_SYMBOL);
          await contestantNominationEditor.expectFocusOn({ on: 'submit' });
          await contestantNominationEditor.expectSubmit('continue', 'continue');

          // The rebuilt draft holds nothing to write, so a second press leads to the nominations view, which lists both.
          await contestantNominationEditor.submit();
          await contestantNominationsPage.expectShown(EDIT_CANDIDATE_EDITOR.grant);
          await contestantNominationsPage.expectCardCount(2);
          const stored = await nominationsOf(EDIT_CANDIDATE_EDITOR.grant);
          expect(stored).toHaveLength(2);
          expect(stored).toEqual(expect.arrayContaining([EDIT_CANDIDATE_SEEDED_NOMINATION, added]));
          await contestantNominationEditor.expectNoDialog();
        } finally {
          await setNominations(EDIT_CANDIDATE_EDITOR.grant, 'seeded');
        }
      }
    );

    test(
      'concurrent: a symbol an administrator changes while the editor is open is not written over, and the card shows it',
      { tag: '@nomination-definition' },
      async ({ contestantNominationEditor }) => {
        const listCard = { election: LIST_ELECTION_NAME.en };
        await startFrom(EDIT_CANDIDATE_EDITOR.grant, 'seeded');
        await setAnswers(EDIT_CANDIDATE_EDITOR.grant, NOTHING_ANSWERED);
        try {
          await continueToDetails(contestantNominationEditor, EDIT_CANDIDATE_EDITOR.grant);
          await contestantNominationEditor.expectCards([EDIT_CANDIDATE_LIST_CARD]);
          await contestantNominationEditor.typeSymbol(listCard, CHANGED_SYMBOL);

          // While the editor is open, an administrator changes the symbol of the nomination the card was built on.
          await changeNomination(EDIT_CANDIDATE_EDITOR.grant, EDIT_CANDIDATE_NOMINATION_EXTERNAL_ID, {
            electionSymbol: '42'
          });
          await contestantNominationEditor.submit();

          // Nothing was stored. The card shows the administrator's symbol, and what was typed is dropped.
          await contestantNominationEditor.expectSaveMessage('changed');
          await contestantNominationEditor.expectStep('details');
          await contestantNominationEditor.expectCards([EDIT_CANDIDATE_LIST_CARD]);
          await contestantNominationEditor.expectSymbol(listCard, '42');
          await contestantNominationEditor.expectFocusOn({ on: 'submit' });
          expect(await nominationsOf(EDIT_CANDIDATE_EDITOR.grant)).toEqual([
            { ...EDIT_CANDIDATE_SEEDED_NOMINATION, electionSymbol: '42' }
          ]);
          await contestantNominationEditor.expectNoDialog();
        } finally {
          await setNominations(EDIT_CANDIDATE_EDITOR.grant, 'seeded');
        }
      }
    );
  });

  test.describe("as the unnominated candidate's editor", () => {
    test.use({ storageState: NEW_CANDIDATE_EDITOR.storageStatePath });

    test(
      'concurrent: a nomination an administrator adds at another constituency of a chosen election is kept where it is and survives the next save',
      { tag: '@nomination-definition' },
      async ({ contestantNominationEditor, contestantNominationsPage }) => {
        const listCard = { election: LIST_ELECTION_NAME.en };
        // The closed-list election requires a party, and none is nominated in the southern region, so the administrator's row names a typed one and is unconfirmed.
        const added = {
          externalId: ADDED_SOUTH_NOMINATION_EXTERNAL_ID,
          contest: LIST_SOUTH_CONTEST,
          electionSymbol: '8',
          confirmed: false,
          parentEntityExternalId: null,
          requestedParent: TYPED_PARTY_NAME
        };
        await startFrom(NEW_CANDIDATE_EDITOR.grant, 'none');
        await setAnswers(NEW_CANDIDATE_EDITOR.grant, NOTHING_ANSWERED);
        try {
          // The closed-list election in its northern region, with a party chosen, so the press reaches the write.
          await contestantNominationEditor.open(NEW_CANDIDATE_EDITOR.grant);
          await contestantNominationEditor.expectStep('elections');
          await contestantNominationEditor.setElection(LIST_ELECTION_NAME.en, true);
          await contestantNominationEditor.continueFromElections();
          await contestantNominationEditor.expectStep('constituencies');
          await contestantNominationEditor.chooseConstituency(NORTH_CONSTITUENCY_NAME.en);
          await contestantNominationEditor.continueFromConstituencies();
          await contestantNominationEditor.expectStep('details');
          await contestantNominationEditor.expectCards([NEW_LIST_CARD]);
          await contestantNominationEditor.chooseParent(listCard, 'entity', GREEN_ORGANIZATION_NAME.en);

          // While the editor is open, an administrator adds a nomination in the same election, in its southern region.
          await addNomination(NEW_CANDIDATE_EDITOR.grant, LIST_SOUTH_CONTEST, {
            externalId: ADDED_SOUTH_NOMINATION_EXTERNAL_ID,
            electionSymbol: added.electionSymbol,
            parent: { kind: 'other', name: TYPED_PARTY_NAME }
          });
          await contestantNominationEditor.submit();

          // Nothing was stored. The one card is the administrator's nomination, kept in the southern region: it does not move to the northern one, and no new card stands beside it.
          await contestantNominationEditor.expectSaveMessage('changed');
          await contestantNominationEditor.expectStep('details');
          await contestantNominationEditor.expectCards([
            {
              election: LIST_ELECTION_NAME.en,
              constituency: SOUTH_CONSTITUENCY_NAME.en,
              state: 'kept',
              confirmed: false,
              moved: false
            }
          ]);
          await contestantNominationEditor.expectSymbol(listCard, added.electionSymbol);
          await contestantNominationEditor.expectFocusOn({ on: 'submit' });
          await contestantNominationEditor.expectSubmit('continue', 'continue');

          // A second press writes nothing: the administrator's row stands, under its own id, where it was added.
          await contestantNominationEditor.submit();
          await contestantNominationsPage.expectShown(NEW_CANDIDATE_EDITOR.grant);
          await contestantNominationsPage.expectCardCount(1);
          expect(await nominationsOf(NEW_CANDIDATE_EDITOR.grant)).toEqual([added]);
          await contestantNominationEditor.expectNoDialog();
        } finally {
          await setNominations(NEW_CANDIDATE_EDITOR.grant, 'none');
        }
      }
    );
  });
});
