/**
 * @file version-guard.spec.ts — perm-chain spec of the candidate-editing dataset.
 *
 * A write over an entity row that was changed elsewhere, against the `perm-candidate-editing` dataset (seeded by the data-setup-perm-candidate-editing project): every write of the candidate's editor carries the version of the row it was made from, and a write made from a version that is no longer the row's stores nothing. The autosaved biography then says that the data changed elsewhere, keeps the text and saves it with one press; a profile save says so above its button, keeps the draft and stores it with the next press. The editor's own writes, one after another, are never refused.
 *
 * Session: the file runs under the stored session of the dataset's candidate's editor, which is this dataset's own, so a test may edit and save under it.
 *
 * Order and state: the tests run in file order in one worker, and no test depends on a test before it. Every test begins by clearing the candidate's answers with a state step, before it opens a page. The change made elsewhere is a state step that writes the candidate's row as an administrator would, changing no value, after the page has been opened.
 *
 * Titles carry the prefix of the surface they are about: `dataset:` is the dataset and its identity; `version:` is a write over a row changed elsewhere, or a run of the editor's own writes.
 *
 * Rigidity contract: every assertion is hard, with no soft assertion, no try/catch around an assertion and no fallback on an assertion-bearing locator. Every locator sits behind a fixture.
 */

import {
  bumpEntityVersion,
  expect,
  readStoredAnswers,
  setAnswers,
  test
} from '../../../fixtures/contestant/perm-candidate-editing';
import {
  CANDIDATE_EDITOR,
  INFO_QUESTION_EXTERNAL_IDS,
  INFO_QUESTION_LABELS
} from '../../../utils/permCandidateEditingData';

const BIOGRAPHY = INFO_QUESTION_LABELS.biography;
const SITE = INFO_QUESTION_LABELS.site;

/** The stored answer of an info question, as text that can be searched. */
async function storedValue(externalId: string): Promise<string> {
  return JSON.stringify((await readStoredAnswers())[externalId]?.value ?? null);
}

test.describe('perm-candidate-editing: writes over a row changed elsewhere', () => {
  test.use({ storageState: CANDIDATE_EDITOR.storageStatePath });

  test.beforeEach(async () => {
    await setAnswers({});
  });

  test("dataset: the editor signs in to the candidate's home", async ({ contestantEntityHomePage }) => {
    await contestantEntityHomePage.open();
    await contestantEntityHomePage.expectLanded(CANDIDATE_EDITOR.grant);
  });

  test('version: an autosave over a newer entity row shows the changed state, keeps the text and saves on the second press', async ({
    contestantProfilePage
  }) => {
    await contestantProfilePage.open();
    await bumpEntityVersion();

    await contestantProfilePage.typeIntoQuestion(BIOGRAPHY, 'Written while it changed');
    await contestantProfilePage.expectAutosaveStatus(BIOGRAPHY, 'changed');
    await contestantProfilePage.expectQuestionText(BIOGRAPHY, 'Written while it changed');
    expect(await storedValue(INFO_QUESTION_EXTERNAL_IDS.biography)).toBe('null');

    await contestantProfilePage.saveAutosaveAgain(BIOGRAPHY);
    await contestantProfilePage.expectAutosaveStatus(BIOGRAPHY, 'saved');
    expect(await storedValue(INFO_QUESTION_EXTERNAL_IDS.biography)).toContain('Written while it changed');
  });

  test('version: a profile save over a newer row says so, keeps the draft, and the next save stores it', async ({
    contestantProfilePage
  }) => {
    await contestantProfilePage.open();
    await contestantProfilePage.commitQuestion(SITE, 'example.org');
    await bumpEntityVersion();

    await contestantProfilePage.save({ expect: 'message' });
    await contestantProfilePage.expectSaveMessage('changed');
    await contestantProfilePage.expectSaveFocused();
    await contestantProfilePage.expectQuestionValue(SITE, 'example.org');
    expect(await storedValue(INFO_QUESTION_EXTERNAL_IDS.site)).toBe('null');

    await contestantProfilePage.save({ expect: 'navigation' });
    expect(await storedValue(INFO_QUESTION_EXTERNAL_IDS.site)).toContain('example.org');
  });

  test("version: the contestant's own consecutive autosaves are all stored", async ({ contestantProfilePage }) => {
    await contestantProfilePage.open();

    await contestantProfilePage.typeIntoQuestion(BIOGRAPHY, 'First part.');
    await contestantProfilePage.expectAutosaveStatus(BIOGRAPHY, 'saved');
    expect(await storedValue(INFO_QUESTION_EXTERNAL_IDS.biography)).toContain('First part.');

    await contestantProfilePage.typeIntoQuestion(BIOGRAPHY, ' Second part.');
    await expect.poll(() => storedValue(INFO_QUESTION_EXTERNAL_IDS.biography)).toContain('First part. Second part.');
    await contestantProfilePage.expectAutosaveStatus(BIOGRAPHY, 'saved');
  });
});
