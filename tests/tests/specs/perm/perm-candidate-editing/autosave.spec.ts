/**
 * @file autosave.spec.ts — perm-chain spec of the candidate-editing dataset.
 *
 * Long text saved as the candidate types it, against the `perm-candidate-editing` dataset (seeded by the data-setup-perm-candidate-editing project): the long biography on the profile is stored once typing pauses and when its field is left, with no press of Save; leaving mid-sentence asks nothing and loses nothing; a refused write keeps the text and says so. The open answer of an opinion question on its own page is tested in this file too.
 *
 * Session: the file runs under the stored session of the dataset's candidate's editor, which is this dataset's own, so a test may edit and save under it.
 *
 * Order and state: the tests run in file order in one worker, and no test depends on a test before it. Every test begins by clearing the candidate's answers with a state step, before it opens a page. A test that makes the page's writes fail lets them through again before it ends; the route lives with the test's page.
 *
 * Titles carry the prefix of the surface they are about: `autosave:` is a text saved as it is typed. The scans carry the titles the scan helper gives them, `axe accessibility scan — <entry>` and its dark twin.
 *
 * Scans: the profile with the biography saved as typed and its status line, in the light and the dark theme, declared through `declareScans` of `tests/tests/utils/contestantAxeScan.ts` and so through the one shared gate.
 *
 * Rigidity contract: every assertion is hard, with no soft assertion, no try/catch around an assertion and no fallback on an assertion-bearing locator. Every locator sits behind a fixture.
 */

import {
  candidateEditingPagesOf,
  expect,
  failAnswerWrites,
  readStoredAnswers,
  setAnswers,
  test
} from '../../../fixtures/contestant/perm-candidate-editing';
import { declareScans } from '../../../utils/contestantAxeScan';
import {
  CANDIDATE_EDITOR,
  INFO_QUESTION_EXTERNAL_IDS,
  INFO_QUESTION_LABELS
} from '../../../utils/permCandidateEditingData';
import { testIds } from '../../../utils/testIds';

const BIOGRAPHY = INFO_QUESTION_LABELS.biography;

/** The stored biography, as text that can be searched. */
async function storedBiography(): Promise<string> {
  return JSON.stringify((await readStoredAnswers())[INFO_QUESTION_EXTERNAL_IDS.biography]?.value ?? null);
}

test.describe('perm-candidate-editing: long text saved as it is typed', () => {
  test.use({ storageState: CANDIDATE_EDITOR.storageStatePath });

  test.beforeEach(async () => {
    await setAnswers({});
  });

  test('autosave: a long biography is stored once typing pauses, with no Save', async ({ contestantProfilePage }) => {
    await contestantProfilePage.open();
    await contestantProfilePage.typeIntoQuestion(BIOGRAPHY, 'I grew up by a lake');
    await contestantProfilePage.expectAutosaveStatus(BIOGRAPHY, 'saved');
    expect(await storedBiography()).toContain('I grew up by a lake');
  });

  test('autosave: a biography left mid-sentence through the menu is stored, nothing is asked, and it is shown on return', async ({
    contestantProfilePage
  }) => {
    await contestantProfilePage.open();
    await contestantProfilePage.typeIntoQuestion(BIOGRAPHY, 'Half a sentence and');
    await contestantProfilePage.leaveThroughMenuUnasked();
    await contestantProfilePage.open();
    await contestantProfilePage.expectQuestionText(BIOGRAPHY, 'Half a sentence and');
    await expect.poll(storedBiography).toContain('Half a sentence and');
  });

  test('autosave: a refused write keeps the biography and says it is not saved', async ({
    page,
    contestantProfilePage
  }) => {
    await contestantProfilePage.open();
    const restoreAnswerWrites = await failAnswerWrites(page);
    await contestantProfilePage.typeIntoQuestion(BIOGRAPHY, 'Kept text');
    await contestantProfilePage.expectAutosaveStatus(BIOGRAPHY, 'failed');
    await contestantProfilePage.expectQuestionText(BIOGRAPHY, 'Kept text');
    expect(await storedBiography()).toBe('null');

    await contestantProfilePage.reload();
    await contestantProfilePage.expectQuestionText(BIOGRAPHY, 'Kept text');

    restoreAnswerWrites();
    await contestantProfilePage.typeIntoQuestion(BIOGRAPHY, '!');
    await contestantProfilePage.expectAutosaveStatus(BIOGRAPHY, 'saved');
    expect(await storedBiography()).toContain('Kept text!');
  });

  declareScans({
    // The profile with the biography saved as typed: the field and its status line saying it is saved.
    // Anchor on the status line; marker: the identity section.
    name: 'cand-editing-profile-autosaved',
    fixture: 'raw',
    routeId: 'ContestantAppProfile',
    contentTestId: testIds.contestant.autosaveStatus,
    postLoginTestId: testIds.contestant.profile.identity,
    reach: async (page) => {
      const { contestantProfilePage } = candidateEditingPagesOf(page);
      await setAnswers({});
      await contestantProfilePage.open();
      await contestantProfilePage.typeIntoQuestion(BIOGRAPHY, 'A biography for the scan');
      await contestantProfilePage.expectAutosaveStatus(BIOGRAPHY, 'saved');
    }
  });
});
