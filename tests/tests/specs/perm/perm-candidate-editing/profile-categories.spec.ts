/**
 * @file profile-categories.spec.ts — perm-chain spec of the candidate-editing dataset.
 *
 * The profile of a candidate whose editable info questions span two categories, against the `perm-candidate-editing` dataset (seeded by the data-setup-perm-candidate-editing project): the questions are grouped under their categories' headings, and a save from the grouped page stores what it holds.
 *
 * Session: the file runs under the stored session of the dataset's candidate's editor, which is this dataset's own: its setup writes it and nothing else reads it, so a test may edit and save under it.
 *
 * Order and state: the tests run in file order in one worker, and no test depends on a test before it. Every test begins by clearing the candidate's answers with a state step, before it opens a page.
 *
 * Titles carry the prefix of the surface they are about. `dataset:` is the dataset and its identity; `profile:` is the profile. The scans carry the titles the scan helper gives them, `axe accessibility scan — <entry>` and its dark twin.
 *
 * Scans: the grouped profile, in the light and the dark theme, declared through `declareScans` of `tests/tests/utils/contestantAxeScan.ts` and so through the one shared gate.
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
  INFO_CATEGORY_NAMES,
  INFO_QUESTION_EXTERNAL_IDS,
  INFO_QUESTION_LABELS
} from '../../../utils/permCandidateEditingData';
import { testIds } from '../../../utils/testIds';

/** The editable info questions under their categories, in the order the profile shows them. */
const GROUPS = [
  { name: INFO_CATEGORY_NAMES.background, questions: [INFO_QUESTION_LABELS.required, INFO_QUESTION_LABELS.biography] },
  { name: INFO_CATEGORY_NAMES.contact, questions: [INFO_QUESTION_LABELS.languages, INFO_QUESTION_LABELS.site] }
];

test.describe('perm-candidate-editing: the profile under its categories', () => {
  test.use({ storageState: CANDIDATE_EDITOR.storageStatePath });

  test("dataset: the editor signs in to the candidate's home", async ({ contestantEntityHomePage }) => {
    await setAnswers({});
    await contestantEntityHomePage.open();
    await contestantEntityHomePage.expectLanded(CANDIDATE_EDITOR.grant);
  });

  test('profile: the info questions are grouped under their categories, in order', async ({
    contestantProfilePage
  }) => {
    await setAnswers({});
    await contestantProfilePage.open();
    await contestantProfilePage.expectInfoCategoryGroups(GROUPS);
  });

  test('profile: a save from the grouped profile stores its answers', async ({ contestantProfilePage }) => {
    await setAnswers({});
    await contestantProfilePage.open();
    await contestantProfilePage.expectInfoCategoryGroups(GROUPS);
    await contestantProfilePage.commitQuestion(INFO_QUESTION_LABELS.required, 'A short introduction.');
    await contestantProfilePage.commitQuestion(INFO_QUESTION_LABELS.site, 'example.org');
    await contestantProfilePage.save({ expect: 'navigation' });

    const stored = await readStoredAnswers();
    expect(JSON.stringify(stored[INFO_QUESTION_EXTERNAL_IDS.required]?.value)).toContain('A short introduction.');
    expect(JSON.stringify(stored[INFO_QUESTION_EXTERNAL_IDS.site]?.value)).toContain('example.org');
  });

  declareScans({
    // The profile of a candidate with no answer, its editable info questions under two category headings.
    // Anchor on a category section, which the profile renders only for two or more categories. Marker: the identity section.
    name: 'cand-editing-profile-grouped',
    fixture: 'raw',
    routeId: 'ContestantAppProfile',
    contentTestId: testIds.contestant.profile.infoCategory,
    postLoginTestId: testIds.contestant.profile.identity,
    reach: async (page) => {
      const { contestantProfilePage } = candidateEditingPagesOf(page);
      await setAnswers({});
      await contestantProfilePage.open();
      await contestantProfilePage.expectInfoCategoryGroups(GROUPS);
    }
  });
});
