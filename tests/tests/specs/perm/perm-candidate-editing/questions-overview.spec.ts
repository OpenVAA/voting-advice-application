/**
 * @file questions-overview.spec.ts — perm-chain spec of the candidate-editing dataset.
 *
 * The questions list answered in place, against the `perm-candidate-editing` dataset (seeded by the data-setup-perm-candidate-editing project): the candidate answers all four opinion questions on the list, under their two categories, and each answer is stored as soon as it is chosen, with no Save; a multiple-choice selection is stored only inside its limits, which describe its group of checkboxes and turn the warning colour outside them; the open answer's field is a single row until something is typed into it, then grows into the full field with focus kept, and the text is stored as it is typed; while answers are locked the list shows the answers without inputs.
 *
 * Session: the file runs under the stored session of the dataset's candidate's editor, which is this dataset's own, so a test may edit and save under it.
 *
 * Order and state: the tests run in file order in one worker, and no test depends on a test before it. Every test begins by writing the candidate's answers and opening contestant editing with state steps, before it opens a page; editing is opened again after every test, because one test locks it for the whole project.
 *
 * Titles carry the prefix of the surface they are about: `overview:` is the questions list. The scans carry the titles the scan helper gives them, `axe accessibility scan — <entry>` and its dark twin.
 *
 * Scans: the list with no answer, with its single-row open-answer field and its unmet constraint, and with every question answered and the open answer's full field, in the light and the dark theme, declared through `declareScans` of `tests/tests/utils/contestantAxeScan.ts` and so through the one shared gate.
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
  OPINION_QUESTION_EXTERNAL_IDS,
  OPINION_QUESTION_LABELS,
  POLICY_CHOICES
} from '../../../utils/permCandidateEditingData';
import { testIds } from '../../../utils/testIds';

/** Every opinion question answered, as the stored answers hold them. */
const EVERY_ANSWER = {
  [OPINION_QUESTION_EXTERNAL_IDS.a1]: { value: '1' },
  [OPINION_QUESTION_EXTERNAL_IDS.a2]: { value: '2' },
  [OPINION_QUESTION_EXTERNAL_IDS.b1]: { value: '4' },
  [OPINION_QUESTION_EXTERNAL_IDS.b2]: { value: ['pol-a'] }
};

/** The stored answer of the opinion question that takes an open answer. */
async function storedOpenAnswerQuestion(): Promise<{ value: unknown; info?: unknown } | undefined> {
  return (await readStoredAnswers())[OPINION_QUESTION_EXTERNAL_IDS.a1];
}

test.describe('perm-candidate-editing: the questions list answered in place', () => {
  test.use({ storageState: CANDIDATE_EDITOR.storageStatePath });

  test.beforeEach(async () => {
    await setAnswers({});
    await setContestantEditing('open');
  });

  test.afterEach(async () => {
    await setContestantEditing('open');
  });

  test('overview: each answer is stored as soon as it is chosen, and is chosen again after a reload', async ({
    contestantQuestionsOverviewPage
  }) => {
    await contestantQuestionsOverviewPage.goToPage();
    await contestantQuestionsOverviewPage.expectQuestionsListed([
      '[qu-opin-a-1]',
      '[qu-opin-a-2]',
      '[qu-opin-b-1]',
      '[qu-opin-b-2]'
    ]);

    await contestantQuestionsOverviewPage.selectChoice(OPINION_QUESTION_LABELS.a1, 0);
    await contestantQuestionsOverviewPage.expectAutosaveStatus(OPINION_QUESTION_LABELS.a1, 'saved');
    await contestantQuestionsOverviewPage.selectChoice(OPINION_QUESTION_LABELS.a2, 1);
    await contestantQuestionsOverviewPage.expectAutosaveStatus(OPINION_QUESTION_LABELS.a2, 'saved');
    await contestantQuestionsOverviewPage.selectChoice(OPINION_QUESTION_LABELS.b1, 3);
    await contestantQuestionsOverviewPage.expectAutosaveStatus(OPINION_QUESTION_LABELS.b1, 'saved');
    await contestantQuestionsOverviewPage.toggleChoice(OPINION_QUESTION_LABELS.b2, POLICY_CHOICES['pol-a']);
    await contestantQuestionsOverviewPage.toggleChoice(OPINION_QUESTION_LABELS.b2, POLICY_CHOICES['pol-b']);
    await contestantQuestionsOverviewPage.expectAutosaveStatus(OPINION_QUESTION_LABELS.b2, 'saved');

    await contestantQuestionsOverviewPage.expectProgress({ answered: 4, total: 4 });
    await expect
      .poll(async () => (await readStoredAnswers())[OPINION_QUESTION_EXTERNAL_IDS.b2]?.value)
      .toEqual(['pol-a', 'pol-b']);
    const stored = await readStoredAnswers();
    expect(stored[OPINION_QUESTION_EXTERNAL_IDS.a1]?.value).toBe('1');
    expect(stored[OPINION_QUESTION_EXTERNAL_IDS.a2]?.value).toBe('2');
    expect(stored[OPINION_QUESTION_EXTERNAL_IDS.b1]?.value).toBe('4');

    await contestantQuestionsOverviewPage.goToPage();
    await contestantQuestionsOverviewPage.expandAllCategories();
    await contestantQuestionsOverviewPage.expectChosen(OPINION_QUESTION_LABELS.a1, 0);
    await contestantQuestionsOverviewPage.expectChosen(OPINION_QUESTION_LABELS.b1, 3);
  });

  test('overview: a multiple-choice selection is stored only inside its limits, which describe its group and turn the warning colour outside them', async ({
    contestantQuestionsOverviewPage
  }) => {
    await contestantQuestionsOverviewPage.goToPage();
    await contestantQuestionsOverviewPage.expectConstraint(OPINION_QUESTION_LABELS.b2, { unmet: true });

    await contestantQuestionsOverviewPage.toggleChoice(OPINION_QUESTION_LABELS.b2, POLICY_CHOICES['pol-a']);
    await contestantQuestionsOverviewPage.expectConstraint(OPINION_QUESTION_LABELS.b2, { unmet: false });
    await contestantQuestionsOverviewPage.expectAutosaveStatus(OPINION_QUESTION_LABELS.b2, 'saved');

    await contestantQuestionsOverviewPage.toggleChoice(OPINION_QUESTION_LABELS.b2, POLICY_CHOICES['pol-b']);
    await contestantQuestionsOverviewPage.expectConstraint(OPINION_QUESTION_LABELS.b2, { unmet: false });
    await expect
      .poll(async () => (await readStoredAnswers())[OPINION_QUESTION_EXTERNAL_IDS.b2]?.value)
      .toEqual(['pol-a', 'pol-b']);

    await contestantQuestionsOverviewPage.toggleChoice(OPINION_QUESTION_LABELS.b2, POLICY_CHOICES['pol-c']);
    await contestantQuestionsOverviewPage.expectConstraint(OPINION_QUESTION_LABELS.b2, { unmet: true });
    await contestantQuestionsOverviewPage.expectAutosaveStatus(OPINION_QUESTION_LABELS.b2, 'saved');
    expect((await readStoredAnswers())[OPINION_QUESTION_EXTERNAL_IDS.b2]?.value).toEqual(['pol-a', 'pol-b']);
  });

  test('overview: the open answer is one row until typed into, then grows into the full field with focus kept, and is stored as it is typed', async ({
    contestantQuestionsOverviewPage
  }) => {
    await setAnswers({ [OPINION_QUESTION_EXTERNAL_IDS.a1]: { value: '3' } });
    await contestantQuestionsOverviewPage.goToPage();
    await contestantQuestionsOverviewPage.expandAllCategories();
    await contestantQuestionsOverviewPage.expectCompactOpenAnswer(OPINION_QUESTION_LABELS.a1);

    await contestantQuestionsOverviewPage.typeOpenAnswer(OPINION_QUESTION_LABELS.a1, 'Because of the lake');
    await contestantQuestionsOverviewPage.expectOpenAnswerFocused(OPINION_QUESTION_LABELS.a1, 'Because of the lake');
    await contestantQuestionsOverviewPage.expectAutosaveStatus(OPINION_QUESTION_LABELS.a1, 'saved');
    await expect
      .poll(async () => JSON.stringify((await storedOpenAnswerQuestion())?.info ?? null))
      .toContain('Because of the lake');
    expect((await storedOpenAnswerQuestion())?.value).toBe('3');

    await contestantQuestionsOverviewPage.goToPage();
    await contestantQuestionsOverviewPage.expectOpenAnswerText(OPINION_QUESTION_LABELS.a1, 'Because of the lake');
  });

  test('overview: an open answer written before an answer is chosen is stored with the answer', async ({
    contestantQuestionsOverviewPage
  }) => {
    await contestantQuestionsOverviewPage.goToPage();
    await contestantQuestionsOverviewPage.typeOpenAnswer(OPINION_QUESTION_LABELS.a1, 'First the reason');
    await contestantQuestionsOverviewPage.expectOpenAnswerFocused(OPINION_QUESTION_LABELS.a1, 'First the reason');
    await contestantQuestionsOverviewPage.selectChoice(OPINION_QUESTION_LABELS.a1, 1);
    await contestantQuestionsOverviewPage.expectAutosaveStatus(OPINION_QUESTION_LABELS.a1, 'saved');
    await expect
      .poll(async () => JSON.stringify((await storedOpenAnswerQuestion())?.info ?? null))
      .toContain('First the reason');
    expect((await storedOpenAnswerQuestion())?.value).toBe('2');
  });

  test('overview: while answers are locked the list shows the answers without inputs', async ({
    contestantQuestionsOverviewPage
  }) => {
    await setAnswers(EVERY_ANSWER);
    await setContestantEditing('locked');
    await contestantQuestionsOverviewPage.goToPage();
    await contestantQuestionsOverviewPage.expectReadOnly();
  });

  declareScans({
    // The list with no answer: every question with its answering input, the single-row open-answer field and the multiple choice's constraint in the warning colour.
    // Anchor on the single-row open-answer field; marker: the list.
    name: 'cand-editing-questions-overview',
    fixture: 'raw',
    routeId: 'ContestantAppQuestions',
    contentTestId: testIds.contestant.questions.commentCompact,
    postLoginTestId: testIds.contestant.questions.list,
    reach: async (page) => {
      const { contestantQuestionsOverviewPage } = candidateEditingPagesOf(page);
      await setAnswers({});
      await setContestantEditing('open');
      await contestantQuestionsOverviewPage.goToPage();
      await contestantQuestionsOverviewPage.expectCompactOpenAnswer(OPINION_QUESTION_LABELS.a1);
    }
  });

  declareScans({
    // The list with every question answered, each answer chosen in its input, and an open answer in the full field.
    // Anchor on the full open-answer field; marker: the list.
    name: 'cand-editing-questions-overview-answered',
    fixture: 'raw',
    routeId: 'ContestantAppQuestions',
    contentTestId: testIds.contestant.questions.commentInput,
    postLoginTestId: testIds.contestant.questions.list,
    reach: async (page) => {
      const { contestantQuestionsOverviewPage } = candidateEditingPagesOf(page);
      await setAnswers({
        ...EVERY_ANSWER,
        [OPINION_QUESTION_EXTERNAL_IDS.a1]: { value: '1', info: { en: 'An open answer for the scan' } }
      });
      await setContestantEditing('open');
      await contestantQuestionsOverviewPage.goToPage();
      await contestantQuestionsOverviewPage.expandAllCategories();
      await contestantQuestionsOverviewPage.expectChosen(OPINION_QUESTION_LABELS.a1, 0);
    }
  });
});
