/**
 * @file ordered-choices.spec.ts — perm-chain spec of the candidate-editing dataset.
 *
 * The chosen values of an ordered multiple-choice answer on the profile, against the `perm-candidate-editing` dataset (seeded by the data-setup-perm-candidate-editing project): the languages question is ordered, and each chosen language can be moved up or down by a click or from the keyboard; the profile's Save stores the new order.
 *
 * Session: the file runs under the stored session of the dataset's candidate's editor, which is this dataset's own, so a test may edit and save under it.
 *
 * Order and state: the tests run in file order in one worker, and no test depends on a test before it. Every test begins by writing the candidate's answers with a state step, before it opens a page.
 *
 * Titles carry the prefix of the surface they are about: `ordered:` is the ordered choice. The scans carry the titles the scan helper gives them, `axe accessibility scan — <entry>` and its dark twin.
 *
 * Scans: the profile with three languages chosen and their move buttons shown, in the light and the dark theme, declared through `declareScans` of `tests/tests/utils/contestantAxeScan.ts` and so through the one shared gate.
 *
 * Widths: the `ordered: at 320 px` test runs at the narrowest supported phone width, in English, and measures the chosen rows through the steps of `fixtures/shared/pageGeometry.fixture.ts`.
 *
 * Rigidity contract: every assertion is hard, with no soft assertion, no try/catch around an assertion and no fallback on an assertion-bearing locator. Every locator sits behind a fixture.
 */

import {
  candidateEditingPagesOf,
  expect,
  readStoredAnswers,
  setAnswers,
  test
} from '../../../fixtures/contestant/perm-candidate-editing';
import { declareScans } from '../../../utils/contestantAxeScan';
import {
  CANDIDATE_EDITOR,
  INFO_QUESTION_EXTERNAL_IDS,
  INFO_QUESTION_LABELS,
  LANGUAGE_CHOICES
} from '../../../utils/permCandidateEditingData';
import { NARROW_PHONE, phoneUse } from '../../../utils/phoneViewports';
import { testIds } from '../../../utils/testIds';

const LANGUAGES = INFO_QUESTION_LABELS.languages;
const { 'lang-fi': FINNISH, 'lang-sv': SWEDISH, 'lang-en': ENGLISH, 'lang-se': SAMI } = LANGUAGE_CHOICES;

test.describe('perm-candidate-editing: the ordered choices of the profile', () => {
  test.use({ storageState: CANDIDATE_EDITOR.storageStatePath });

  test('ordered: chosen languages are reordered by pointer, and the order is saved', async ({
    contestantProfilePage
  }) => {
    await setAnswers({});
    await contestantProfilePage.open();
    await contestantProfilePage.selectOptions(LANGUAGES, [FINNISH, SWEDISH, ENGLISH]);
    await contestantProfilePage.expectSelectedOrder(LANGUAGES, [FINNISH, SWEDISH, ENGLISH]);

    await contestantProfilePage.moveOption(LANGUAGES, ENGLISH, 'up', { by: 'pointer' });
    await contestantProfilePage.moveOption(LANGUAGES, ENGLISH, 'up', { by: 'pointer' });
    await contestantProfilePage.expectSelectedOrder(LANGUAGES, [ENGLISH, FINNISH, SWEDISH]);
    await contestantProfilePage.expectMoveAnnounced(LANGUAGES, `${ENGLISH} moved to position 1 of 3`);

    await contestantProfilePage.save({ expect: 'navigation' });
    const stored = await readStoredAnswers();
    expect(stored[INFO_QUESTION_EXTERNAL_IDS.languages]?.value).toEqual(['lang-en', 'lang-fi', 'lang-sv']);

    await contestantProfilePage.open();
    await contestantProfilePage.expectSelectedOrder(LANGUAGES, [ENGLISH, FINNISH, SWEDISH]);
  });

  test('ordered: chosen languages are reordered by keyboard, with focus kept on the moved value', async ({
    contestantProfilePage
  }) => {
    await setAnswers({});
    await contestantProfilePage.open();
    await contestantProfilePage.selectOptions(LANGUAGES, [FINNISH, SWEDISH, ENGLISH]);

    await contestantProfilePage.moveOption(LANGUAGES, FINNISH, 'down', { by: 'keyboard' });
    await contestantProfilePage.expectSelectedOrder(LANGUAGES, [SWEDISH, FINNISH, ENGLISH]);
    await contestantProfilePage.expectMoveFocused(LANGUAGES, FINNISH, 'down');
    await contestantProfilePage.expectMoveAnnounced(LANGUAGES, `${FINNISH} moved to position 2 of 3`);

    // At the end of the list the pressed button is disabled, so focus passes to the value's other button.
    await contestantProfilePage.moveOption(LANGUAGES, FINNISH, 'down', { by: 'keyboard' });
    await contestantProfilePage.expectSelectedOrder(LANGUAGES, [SWEDISH, ENGLISH, FINNISH]);
    await contestantProfilePage.expectMoveFocused(LANGUAGES, FINNISH, 'up');

    await contestantProfilePage.save({ expect: 'navigation' });
    const stored = await readStoredAnswers();
    expect(stored[INFO_QUESTION_EXTERNAL_IDS.languages]?.value).toEqual(['lang-sv', 'lang-en', 'lang-fi']);
  });

  test('ordered: a single chosen language shows no move buttons', async ({ contestantProfilePage }) => {
    await setAnswers({ [INFO_QUESTION_EXTERNAL_IDS.languages]: { value: ['lang-fi'] } });
    await contestantProfilePage.open();
    await contestantProfilePage.expectSelectedOrder(LANGUAGES, [FINNISH]);
    await contestantProfilePage.expectNoMoveButtons(LANGUAGES);
  });

  declareScans({
    // The profile with three languages chosen, each with its Move up and Move down buttons.
    // Anchor on a Move up button, which the input renders only for two or more chosen values of an ordered choice. Marker: the identity section.
    name: 'cand-editing-profile-reorder',
    fixture: 'raw',
    routeId: 'ContestantAppProfile',
    contentTestId: testIds.shared.inputOptionMoveUp,
    postLoginTestId: testIds.contestant.profile.identity,
    reach: async (page) => {
      const { contestantProfilePage } = candidateEditingPagesOf(page);
      await setAnswers({ [INFO_QUESTION_EXTERNAL_IDS.languages]: { value: ['lang-fi', 'lang-sv', 'lang-en'] } });
      await contestantProfilePage.open();
      await contestantProfilePage.expectSelectedOrder(LANGUAGES, [FINNISH, SWEDISH, ENGLISH]);
    }
  });
});

test.describe(`perm-candidate-editing: the ordered choices at ${NARROW_PHONE.width}px wide`, () => {
  test.use(phoneUse(NARROW_PHONE));
  test.use({ storageState: CANDIDATE_EDITOR.storageStatePath });

  test(`ordered: at ${NARROW_PHONE.width} px wide the chosen rows and their move buttons fit`, async ({
    contestantProfilePage
  }) => {
    await setAnswers({});
    await contestantProfilePage.open();
    await contestantProfilePage.selectOptions(LANGUAGES, [FINNISH, SWEDISH, ENGLISH, SAMI]);
    await contestantProfilePage.expectSelectedRowsFit(LANGUAGES);
  });
});
