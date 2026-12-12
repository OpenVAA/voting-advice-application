/**
 * @file act-as-locks.spec.ts — perm-chain spec of the candidate-editing dataset.
 *
 * A project admin acting as the dataset's candidate in the Contestant App while the candidate's own users are locked out, against the `perm-candidate-editing` dataset (seeded by the data-setup-perm-candidate-editing project): with the answers lock, with the nominations lock and with the Contestant App closed, the admin saves an opinion answer, an info answer and a nomination detail, and with the answers lock and the closed app a portrait too; each save is stored and adds one audit row by the admin. The banner names the lock that holds, and the candidate's own session stays locked out.
 *
 * Sessions: the file runs under the stored session of the act-as admin, a project admin of the suite's project with no editor grant, signed in through the Admin App. The candidate's own session, stored for its editor, is opened in a browser context of its own to read what the candidate is shown.
 *
 * Order and state: the tests run in file order in one worker, and no test depends on a test before it. Each test clears the candidate's answers and image and reads its nomination before it opens a page, sets the lock it is about, and in a `finally` opens the lock again, clears the answers and the image with every stored object again, and puts back the nomination's symbol and confirmation. The seeded portrait is not put back: a replaced portrait's object is deleted by the storage cleanup trigger, and no other spec of the folder reads the image. The settings row is the project's, so a lock left on would reach every later test.
 *
 * Determinism of the audit counts: each save makes exactly one change, and the count is read once, after the page shows the save as made and the stored value is read back; no count is read while a write may still be pending.
 *
 * Titles carry the prefix of the surface they are about: `dataset:` is the dataset and its identity; `act-as:` is an admin's writes as the candidate under a lock.
 *
 * Rigidity contract: every assertion is hard, with no soft assertion, no try/catch around an assertion and no fallback on an assertion-bearing locator. Every locator sits behind a fixture.
 */

import path from 'path';
import {
  actAsAdminGrants,
  actAsAdminId,
  auditRowsOf,
  clearImage,
  expect,
  lockedCandidateViewsOf,
  readImage,
  readNomination,
  readStoredAnswers,
  restoreNomination,
  setAnswers,
  setContestantAppOpen,
  setContestantEditing,
  test
} from '../../../fixtures/contestant/perm-candidate-editing';
import {
  ACT_AS_ADMIN,
  CANDIDATE_EDITOR,
  CANDIDATE_FIRST_NAME,
  CONSTITUENCY_EXTERNAL_ID,
  ELECTION_EXTERNAL_ID,
  ELECTION_NAME,
  INFO_QUESTION_EXTERNAL_IDS,
  INFO_QUESTION_LABELS,
  OPINION_QUESTION_EXTERNAL_IDS
} from '../../../utils/permCandidateEditingData';
import { E2E_PROJECT_ID } from '../../../utils/supabaseAdminClient';
import { TESTS_DIR } from '../../../utils/testsDir';
import type { Browser } from '@playwright/test';
import type { ContestantActAsBannerFixture } from '../../../fixtures/contestant/contestantActAsBanner.fixture';
import type { ContestantEntityPagesFixture } from '../../../fixtures/contestant/contestantEntityPages.fixture';
import type { ContestantNominationEditorFixture } from '../../../fixtures/contestant/contestantNominationEditor.fixture';
import type { ContestantProfilePageFixture } from '../../../fixtures/contestant/contestantProfilePage.fixture';
import type { ContestantQuestionPageFixture } from '../../../fixtures/contestant/contestantQuestionPage.fixture';
import type { AuditRow, NominationSnapshot } from '../../../fixtures/contestant/perm-candidate-editing';

const CANDIDATE = CANDIDATE_EDITOR.grant;
const BIOGRAPHY = INFO_QUESTION_LABELS.biography;
const PORTRAIT_PATH = path.join(TESTS_DIR, 'data/assets/test-poster.jpg');

/** The one key typed into the biography: one keystroke, so one autosave. */
const TYPED_KEY = 'Q';

/** The election symbol the admin saves in place of the seeded one. */
const CHANGED_SYMBOL = '8';

/** The pages the admin acts through. */
type ActAsPages = {
  contestantActAsBanner: ContestantActAsBannerFixture;
  contestantEntityPages: ContestantEntityPagesFixture;
  contestantNominationEditor: ContestantNominationEditorFixture;
  contestantProfilePage: ContestantProfilePageFixture;
  contestantQuestionPage: ContestantQuestionPageFixture;
};

/** The rows of `action` among `rows`. */
function rowsOf(rows: ReadonlyArray<AuditRow>, action: string): Array<AuditRow> {
  return rows.filter((row) => row.action === action);
}

/** Open the candidate's home as the admin and assert the banner names the candidate and the lock. */
async function expectBannerOnHome(pages: ActAsPages, lock: 'locked' | 'nominationsLocked' | 'closed'): Promise<void> {
  await pages.contestantEntityPages.requestHome(CANDIDATE);
  await pages.contestantActAsBanner.expectBanner(CANDIDATE_FIRST_NAME);
  await pages.contestantActAsBanner.expectLock(lock);
}

/** Answer an opinion question by its page's Save, read the answer back, and assert one new `answers.write` row by the admin. */
async function saveOpinionAnswer(pages: ActAsPages, adminId: string): Promise<void> {
  const before = rowsOf(await auditRowsOf(adminId), 'answers.write').length;
  await pages.contestantEntityPages.openQuestion(CANDIDATE, { externalId: OPINION_QUESTION_EXTERNAL_IDS.a2 });
  await pages.contestantQuestionPage.selectChoice(0);
  await pages.contestantQuestionPage.saveAndLeave();
  await expect
    .poll(async () => (await readStoredAnswers())[OPINION_QUESTION_EXTERNAL_IDS.a2]?.value ?? null)
    .not.toBeNull();
  expect(rowsOf(await auditRowsOf(adminId), 'answers.write')).toHaveLength(before + 1);
}

/** Type one key into the biography on the profile, wait for its autosave, read the answer back, and assert one new `answers.write` row by the admin. */
async function saveInfoAnswer(pages: ActAsPages, adminId: string): Promise<void> {
  const before = rowsOf(await auditRowsOf(adminId), 'answers.write').length;
  await pages.contestantEntityPages.request(CANDIDATE, 'profile');
  await pages.contestantEntityPages.expectOnProfile(CANDIDATE);
  await pages.contestantProfilePage.expectLoaded();
  await pages.contestantProfilePage.typeIntoQuestion(BIOGRAPHY, TYPED_KEY);
  await pages.contestantProfilePage.expectAutosaveStatus(BIOGRAPHY, 'saved');
  expect(JSON.stringify((await readStoredAnswers())[INFO_QUESTION_EXTERNAL_IDS.biography]?.value ?? null)).toContain(
    `"${TYPED_KEY}"`
  );
  expect(rowsOf(await auditRowsOf(adminId), 'answers.write')).toHaveLength(before + 1);
}

/** Upload a portrait on the profile and save it, read the image back, and assert one new `profile.write` row by the admin that names `image`. */
async function savePortrait(pages: ActAsPages, adminId: string): Promise<void> {
  expect(await readImage()).toBeNull();
  const before = rowsOf(await auditRowsOf(adminId), 'profile.write').length;
  await pages.contestantEntityPages.request(CANDIDATE, 'profile');
  await pages.contestantEntityPages.expectOnProfile(CANDIDATE);
  await pages.contestantProfilePage.expectLoaded();
  await pages.contestantProfilePage.uploadPortrait({ path: PORTRAIT_PATH });
  await pages.contestantProfilePage.expectLogo();
  await pages.contestantProfilePage.save({ expect: 'navigation' });
  expect(await readImage()).not.toBeNull();
  const rows = rowsOf(await auditRowsOf(adminId), 'profile.write');
  expect(rows).toHaveLength(before + 1);
  expect(rows[rows.length - 1].fields).toContain('image');
}

/** Change the nomination's symbol in the nomination-detail editor and save it, read it back, and assert one new `nominations.write` row by the admin. */
async function saveNominationDetail(pages: ActAsPages, adminId: string): Promise<void> {
  const before = rowsOf(await auditRowsOf(adminId), 'nominations.write').length;
  await pages.contestantNominationEditor.openStep(CANDIDATE, 'details', {
    elections: [ELECTION_EXTERNAL_ID],
    constituencies: [CONSTITUENCY_EXTERNAL_ID]
  });
  await pages.contestantNominationEditor.expectStep('details');
  await pages.contestantNominationEditor.typeSymbol({ election: ELECTION_NAME }, CHANGED_SYMBOL);
  await pages.contestantNominationEditor.submit();
  await pages.contestantNominationEditor.expectNoStep();
  expect((await readNomination()).electionSymbol).toBe(CHANGED_SYMBOL);
  expect(rowsOf(await auditRowsOf(adminId), 'nominations.write')).toHaveLength(before + 1);
}

/**
 * Open a browser context holding the candidate's own session, hand its locked-out views to `check`, and close the context.
 */
async function asCandidate(
  browser: Browser,
  baseURL: string | undefined,
  check: (views: ReturnType<typeof lockedCandidateViewsOf>) => Promise<void>
): Promise<void> {
  const context = await browser.newContext({ baseURL, storageState: CANDIDATE_EDITOR.storageStatePath });
  try {
    await check(lockedCandidateViewsOf(await context.newPage()));
  } finally {
    await context.close();
  }
}

/** Put the candidate back in the state the tests start from: no answers, no image, and the nomination as read before. */
async function restoreCandidate(nomination: NominationSnapshot): Promise<void> {
  await setAnswers({});
  await restoreNomination(nomination);
  await clearImage();
}

test.describe('perm-candidate-editing: an administrator acting as the candidate while it is locked out', () => {
  test.use({ storageState: ACT_AS_ADMIN.storageStatePath });

  test('dataset: the act-as admin persona exists', async () => {
    expect(await actAsAdminGrants()).toEqual([
      { scope: 'project', target_type: null, target_id: E2E_PROJECT_ID, role: 'admin' }
    ]);
  });

  test('act-as: under the answers lock the admin saves answers, a nomination detail and a portrait, and the candidate stays locked', async ({
    browser,
    baseURL,
    contestantActAsBanner,
    contestantEntityPages,
    contestantNominationEditor,
    contestantProfilePage,
    contestantQuestionPage
  }) => {
    const pages = {
      contestantActAsBanner,
      contestantEntityPages,
      contestantNominationEditor,
      contestantProfilePage,
      contestantQuestionPage
    };
    const adminId = await actAsAdminId();
    await setAnswers({});
    await clearImage();
    const nomination = await readNomination();
    try {
      await setContestantEditing('locked');
      await expectBannerOnHome(pages, 'locked');
      await saveOpinionAnswer(pages, adminId);
      await saveInfoAnswer(pages, adminId);
      await savePortrait(pages, adminId);
      await saveNominationDetail(pages, adminId);

      await asCandidate(browser, baseURL, async ({ contestantEntityPages: own, notEditableNote }) => {
        await own.requestHome(CANDIDATE);
        await notEditableNote.expectNote('answersLocked');
      });
    } finally {
      await setContestantEditing('open');
      await restoreCandidate(nomination);
    }
  });

  test('act-as: under the nominations lock the admin saves answers and a nomination detail, and the candidate stays locked', async ({
    browser,
    baseURL,
    contestantActAsBanner,
    contestantEntityPages,
    contestantNominationEditor,
    contestantProfilePage,
    contestantQuestionPage
  }) => {
    const pages = {
      contestantActAsBanner,
      contestantEntityPages,
      contestantNominationEditor,
      contestantProfilePage,
      contestantQuestionPage
    };
    const adminId = await actAsAdminId();
    await setAnswers({});
    await clearImage();
    const nomination = await readNomination();
    try {
      await setContestantEditing('nominationsLocked');
      await expectBannerOnHome(pages, 'nominationsLocked');
      await saveOpinionAnswer(pages, adminId);
      await saveInfoAnswer(pages, adminId);
      await saveNominationDetail(pages, adminId);

      await asCandidate(browser, baseURL, async ({ contestantNominationsPage }) => {
        await contestantNominationsPage.open(CANDIDATE);
        await contestantNominationsPage.expectLockedNote(true, 'nominationsLocked');
      });
    } finally {
      await setContestantEditing('open');
      await restoreCandidate(nomination);
    }
  });

  test('act-as: with the Contestant App closed the admin saves answers, a nomination detail and a portrait, and the candidate sees the maintenance page', async ({
    browser,
    baseURL,
    contestantActAsBanner,
    contestantEntityPages,
    contestantNominationEditor,
    contestantProfilePage,
    contestantQuestionPage
  }) => {
    const pages = {
      contestantActAsBanner,
      contestantEntityPages,
      contestantNominationEditor,
      contestantProfilePage,
      contestantQuestionPage
    };
    const adminId = await actAsAdminId();
    await setAnswers({});
    await clearImage();
    const nomination = await readNomination();
    try {
      await setContestantAppOpen(false);
      await expectBannerOnHome(pages, 'closed');
      await saveOpinionAnswer(pages, adminId);
      await saveInfoAnswer(pages, adminId);
      await savePortrait(pages, adminId);
      await saveNominationDetail(pages, adminId);

      await asCandidate(browser, baseURL, async ({ contestantEntityPages: own, expectAppClosed }) => {
        await own.requestHome(CANDIDATE);
        await expectAppClosed();
      });
    } finally {
      await setContestantAppOpen(true);
      await restoreCandidate(nomination);
    }
  });
});
