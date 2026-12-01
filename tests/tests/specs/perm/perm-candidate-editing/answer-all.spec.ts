/**
 * @file answer-all.spec.ts — perm-chain spec of the candidate-editing dataset.
 *
 * The page of every opinion question, against the `perm-candidate-editing` dataset (seeded by the data-setup-perm-candidate-editing project): the candidate answers all four opinion questions in one view, under their two categories, and one Save stores them.
 *
 * Session: the file runs under the stored session of the dataset's candidate's editor, which is this dataset's own, so a test may edit and save under it.
 *
 * Order and state: the tests run in file order in one worker, and no test depends on a test before it. Every test begins by writing the candidate's answers and opening contestant editing with state steps, before it opens a page; editing is opened again after every test, because one test locks it for the whole project.
 *
 * Titles carry the prefix of the surface they are about: `all:` is the page of every opinion question. The scans carry the titles the scan helper gives them, `axe accessibility scan — <entry>` and its dark twin.
 *
 * Scans: the page with no answer and with every question answered, in the light and the dark theme, declared through `declareScans` of `tests/tests/utils/contestantAxeScan.ts` and so through the one shared gate.
 *
 * Rigidity contract: every assertion is hard, with no soft assertion, no try/catch around an assertion and no fallback on an assertion-bearing locator. Every locator sits behind a fixture.
 */

import {
  candidateEditingPagesOf,
  expect,
  readStoredAnswers,
  setAnswers,
  setContestantEditing,
  test
} from '../../../fixtures/contestant/perm-candidate-editing';
import { declareScans } from '../../../utils/contestantAxeScan';
import {
  CANDIDATE_EDITOR,
  OPINION_CATEGORY_NAMES,
  OPINION_QUESTION_EXTERNAL_IDS,
  OPINION_QUESTION_LABELS,
  POLICY_CHOICES
} from '../../../utils/permCandidateEditingData';
import { testIds } from '../../../utils/testIds';

/** The opinion questions under their categories, in the order the page shows them. */
const GROUPS = [
  { name: OPINION_CATEGORY_NAMES.economy, questions: [OPINION_QUESTION_LABELS.a1, OPINION_QUESTION_LABELS.a2] },
  { name: OPINION_CATEGORY_NAMES.environment, questions: [OPINION_QUESTION_LABELS.b1, OPINION_QUESTION_LABELS.b2] }
];

/** Every opinion question answered, as the stored answers hold them. */
const EVERY_ANSWER = {
  [OPINION_QUESTION_EXTERNAL_IDS.a1]: { value: '1' },
  [OPINION_QUESTION_EXTERNAL_IDS.a2]: { value: '2' },
  [OPINION_QUESTION_EXTERNAL_IDS.b1]: { value: '4' },
  [OPINION_QUESTION_EXTERNAL_IDS.b2]: { value: ['pol-a'] }
};

test.describe('perm-candidate-editing: every opinion question on one page', () => {
  test.use({ storageState: CANDIDATE_EDITOR.storageStatePath });

  test.beforeEach(async () => {
    await setAnswers({});
    await setContestantEditing('open');
  });

  test.afterEach(async () => {
    await setContestantEditing('open');
  });

  test('all: every opinion question is answered in one view and one Save stores them', async ({
    contestantQuestionsOverviewPage,
    contestantQuestionsAllPage
  }) => {
    await contestantQuestionsOverviewPage.goToPage();
    await contestantQuestionsOverviewPage.clickAnswerAll();
    await contestantQuestionsAllPage.expectCategories(GROUPS);

    await contestantQuestionsAllPage.selectChoice(OPINION_QUESTION_LABELS.a1, 0);
    await contestantQuestionsAllPage.selectChoice(OPINION_QUESTION_LABELS.a2, 1);
    await contestantQuestionsAllPage.selectChoice(OPINION_QUESTION_LABELS.b1, 3);
    await contestantQuestionsAllPage.toggleChoice(OPINION_QUESTION_LABELS.b2, POLICY_CHOICES['pol-a']);
    await contestantQuestionsAllPage.toggleChoice(OPINION_QUESTION_LABELS.b2, POLICY_CHOICES['pol-b']);
    await contestantQuestionsAllPage.save();

    await contestantQuestionsOverviewPage.expectProgress({ answered: 4, total: 4 });
    const stored = await readStoredAnswers();
    expect(stored[OPINION_QUESTION_EXTERNAL_IDS.a1]?.value).toBe('1');
    expect(stored[OPINION_QUESTION_EXTERNAL_IDS.a2]?.value).toBe('2');
    expect(stored[OPINION_QUESTION_EXTERNAL_IDS.b1]?.value).toBe('4');
    expect(stored[OPINION_QUESTION_EXTERNAL_IDS.b2]?.value).toEqual(['pol-a', 'pol-b']);
  });

  test('all: Save waits for a multiple-choice selection inside its limits', async ({ contestantQuestionsAllPage }) => {
    await contestantQuestionsAllPage.open();
    await contestantQuestionsAllPage.toggleChoice(OPINION_QUESTION_LABELS.b2, POLICY_CHOICES['pol-a']);
    await contestantQuestionsAllPage.toggleChoice(OPINION_QUESTION_LABELS.b2, POLICY_CHOICES['pol-b']);
    await contestantQuestionsAllPage.toggleChoice(OPINION_QUESTION_LABELS.b2, POLICY_CHOICES['pol-c']);
    await contestantQuestionsAllPage.expectSaveEnabled(false);
    await contestantQuestionsAllPage.toggleChoice(OPINION_QUESTION_LABELS.b2, POLICY_CHOICES['pol-c']);
    await contestantQuestionsAllPage.expectSaveEnabled(true);
  });

  test('all: leaving with unsaved answers asks first, and Cancel discards them', async ({
    contestantQuestionsAllPage
  }) => {
    await contestantQuestionsAllPage.open();
    await contestantQuestionsAllPage.selectChoice(OPINION_QUESTION_LABELS.a1, 2);
    await contestantQuestionsAllPage.leaveThroughMenu({ answer: 'stay' });
    await contestantQuestionsAllPage.expectChosen(OPINION_QUESTION_LABELS.a1, 2);

    await contestantQuestionsAllPage.cancel();
    expect(await readStoredAnswers()).toEqual({});
  });

  test('all: while answers are locked the view shows the answers without inputs', async ({
    contestantQuestionsAllPage,
    contestantQuestionsOverviewPage
  }) => {
    await setAnswers(EVERY_ANSWER);
    await setContestantEditing('locked');
    await contestantQuestionsAllPage.open();
    await contestantQuestionsAllPage.expectReadOnly();
    await contestantQuestionsOverviewPage.goToPage();
    await contestantQuestionsOverviewPage.expectAnswerAll(false);
  });

  declareScans({
    // The page with no answer: every question under its category, each with its answering input.
    // Anchor on a card; marker: a category section, which only this page renders.
    name: 'cand-editing-questions-all',
    fixture: 'raw',
    routeId: 'ContestantAppQuestionsAll',
    contentTestId: testIds.contestant.questions.allCard,
    postLoginTestId: testIds.contestant.questions.allCategory,
    reach: async (page) => {
      const { contestantQuestionsAllPage } = candidateEditingPagesOf(page);
      await setAnswers({});
      await setContestantEditing('open');
      await contestantQuestionsAllPage.open();
      await contestantQuestionsAllPage.expectCategories(GROUPS);
    }
  });

  declareScans({
    // The page with every question answered, each answer chosen in its input.
    // Anchor on a card; marker: a category section, which only this page renders.
    name: 'cand-editing-questions-all-answered',
    fixture: 'raw',
    routeId: 'ContestantAppQuestionsAll',
    contentTestId: testIds.contestant.questions.allCard,
    postLoginTestId: testIds.contestant.questions.allCategory,
    reach: async (page) => {
      const { contestantQuestionsAllPage } = candidateEditingPagesOf(page);
      await setAnswers(EVERY_ANSWER);
      await setContestantEditing('open');
      await contestantQuestionsAllPage.open();
      await contestantQuestionsAllPage.expectChosen(OPINION_QUESTION_LABELS.a1, 0);
    }
  });
});
