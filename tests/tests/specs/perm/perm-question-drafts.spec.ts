/**
 * Draft questions never reach a voter or a candidate, while their published siblings do, and an Admin App publish and unpublish reaches the voter.
 *
 * The dataset is `perm-question-drafts`: one candidate who answers all six questions, every row seeded published, after which the setup turns `qu-draft-1`, `qu-info-draft` and the category `qc-draft` into drafts. `qu-in-draft-cat` stays published and is hidden by its category alone. Every absence asserted here follows, in the same view, the presence of a published sibling, so a page that renders no question fails rather than passes.
 *
 * - voter, with no session: the question walk visits exactly the two published opinion questions; on the results page the candidate's drawer lists those two among its opinions and the published info question, with no draft, although the candidate answered every question.
 * - candidate, under its editor's session: the questions overview lists exactly the two published opinion questions, and the profile asks the published info question and not the draft one.
 * - admin, under a project admin's session: the voter app shows the admin the same two questions it shows a voter. Publishing the draft question, and then the draft category, in the Admin App's question list makes each appear to a fresh anonymous voter, and unpublishing it hides it again.
 *
 * What it writes: the two publish tests change `draft` on `qu-draft-1` and on `qc-draft` through the Admin App, and each restores the seeded draft state in a `finally` with the service role and asserts it. The other tests write nothing. They run in order in one worker, the two writing tests last.
 *
 * Rigidity contract: hard assertions only; no soft assertion and no catch around an expectation.
 */

import { expect, test } from '@playwright/test';
import { FIRST_QUESTION_ID } from '../../../../apps/frontend/src/lib/routes/route';
import { createAdminQuestionsList, selectedMessageOf } from '../../fixtures/admin/adminQuestions.fixture';
import { createContestantProfilePage } from '../../fixtures/contestant/contestantProfilePage.fixture';
import { createContestantQuestionsOverviewPage } from '../../fixtures/contestant/contestantQuestionsOverviewPage.fixture';
import { TIMEOUTS } from '../../helpers';
import { LIST_TEST_IDS } from '../../utils/adminQuestionsData';
import { fillMessage, messageOf } from '../../utils/messages';
import {
  CANDIDATE_EDITOR,
  CANDIDATE_FIRST_NAME,
  DRAFTS_ADMIN,
  DRAFTS_CATEGORIES,
  DRAFTS_QUESTIONS,
  expectedStoredDrafts,
  readStoredDrafts,
  SEEDED_DRAFT_STATE,
  setDraftState
} from '../../utils/permQuestionDraftsData';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import { navigateToFirstQuestion, STAGE_BUDGET } from '../../utils/voterNavigation';
import type { Browser, Page } from '@playwright/test';

/** The catalogue file of the Admin App's question pages. */
const MESSAGES = 'adminApp.questions';

/** The bracketed marker every question name of the dataset opens with, such as `qu-pub-1`. */
const MARKER = /\[(qu-[a-z0-9-]+)\]/;

/** The marker of a question name of the dataset. */
function markerOf(name: string): string {
  const match = MARKER.exec(name);
  if (!match) throw new Error(`perm-question-drafts: the name "${name}" carries no marker`);
  return match[1];
}

const PUB_1 = markerOf(DRAFTS_QUESTIONS.pub1.name);
const PUB_2 = markerOf(DRAFTS_QUESTIONS.pub2.name);
const DRAFT = markerOf(DRAFTS_QUESTIONS.draft.name);
const IN_DRAFT_CATEGORY = markerOf(DRAFTS_QUESTIONS.inDraftCategory.name);
const INFO_PUB = markerOf(DRAFTS_QUESTIONS.infoPub.name);
const INFO_DRAFT = markerOf(DRAFTS_QUESTIONS.infoDraft.name);

/** The opinion questions a voter is shown while the seeded draft state holds, in their order. */
const PUBLISHED_WALK = [PUB_1, PUB_2];

/**
 * Walk the voter's questions from the first to the results page, answering each with its last choice, and return the marker of every question shown, in order. It ends on the results page with the list rendered.
 *
 * @param page - A page of a context that has not answered any question.
 */
async function walkQuestions(page: Page): Promise<Array<string>> {
  await navigateToFirstQuestion(page);
  const heading = page.getByTestId(testIds.voter.questions.heading);
  const shown = new Array<string>();
  for (let step = 0; step < 10 && !/\/results/.test(new URL(page.url()).pathname); step++) {
    const previous = shown.at(-1);
    // A question page is reused across questions, so the heading is read once it names a question other than the one answered before.
    await expect
      .poll(async () => MARKER.exec(await heading.innerText())?.[1] ?? null, {
        message: `the question after ${previous ?? 'the start'} is shown`,
        timeout: STAGE_BUDGET
      })
      .not.toBe(previous ?? null);
    const marker = MARKER.exec(await heading.innerText())?.[1];
    if (!marker) throw new Error('perm-question-drafts: the question heading carries no marker');
    shown.push(marker);

    let questionId = new URL(page.url()).pathname.replace(/\/+$/, '').split('/').pop() ?? '';
    if (questionId === FIRST_QUESTION_ID) {
      const name = await page.getByTestId(testIds.voter.questions.answerOption).first().getAttribute('name');
      questionId = name?.replace(/^questionChoices-/, '') ?? '';
    }
    // reason: the choices of the outgoing and the incoming question can be mounted at once; their `name` holds the question id, which no test id or role carries.
    // eslint-disable-next-line playwright/no-restricted-locators
    const choices = page.locator(`[data-testid="question-choice"][name="questionChoices-${questionId}"]`);
    await expect(choices.last()).toBeVisible({ timeout: STAGE_BUDGET });
    const urlBefore = page.url();
    await choices.last().click();
    await page.waitForURL((url) => url.toString() !== urlBefore, { timeout: STAGE_BUDGET });
  }
  await expect(page).toHaveURL(/\/results/);
  await expect(page.getByTestId(testIds.voter.results.list)).toBeVisible({ timeout: STAGE_BUDGET });
  return shown;
}

/**
 * Walk the voter's questions in a fresh context with no session and return the markers shown.
 *
 * @param browser - The browser to open the context in.
 * @param baseURL - The suite's base URL.
 */
async function walkAsFreshVoter(browser: Browser, baseURL: string | undefined): Promise<Array<string>> {
  const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  try {
    return await walkQuestions(await context.newPage());
  } finally {
    await context.close();
  }
}

/** Restore the seeded draft state with the service role and assert it. */
async function restoreSeededDrafts(): Promise<void> {
  const client = new SupabaseAdminClient();
  await setDraftState(SEEDED_DRAFT_STATE, client);
  expect(await readStoredDrafts(client)).toEqual(expectedStoredDrafts(SEEDED_DRAFT_STATE));
}

/** The id of a category of the dataset, read with the service role. */
async function categoryId(externalId: string): Promise<string> {
  const { data, error } = await new SupabaseAdminClient().query('question_categories').eq('external_id', externalId);
  if (error) throw new Error(`perm-question-drafts: reading the category ${externalId} failed: ${error.message}`);
  const rows = (data ?? []) as Array<{ id: string }>;
  expect(rows, `one category ${externalId}`).toHaveLength(1);
  return rows[0].id;
}

test.describe('perm-question-drafts (voter, no session)', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('questions: the walk shows the published opinion questions and neither the draft nor the question in the draft category', async ({
    page
  }) => {
    const shown = await walkQuestions(page);
    expect(shown).toEqual(PUBLISHED_WALK);
    expect(shown).not.toContain(DRAFT);
    expect(shown).not.toContain(IN_DRAFT_CATEGORY);
  });

  test("results: the candidate's opinions hold the published questions only, and its info the published info question only", async ({
    page
  }) => {
    await walkQuestions(page);
    const card = page.getByTestId(testIds.voter.results.card).filter({ hasText: CANDIDATE_FIRST_NAME });
    await expect(card).toHaveCount(1);
    await card.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: TIMEOUTS.page });

    const info = dialog.getByTestId(testIds.voter.entityDetail.infoTab);
    await expect(info.getByTestId('info-item').filter({ hasText: `[${INFO_PUB}]` })).toHaveCount(1);
    await expect(info).toContainText(`[${INFO_PUB} answer]`);
    await expect(info.getByTestId('info-item').filter({ hasText: `[${INFO_DRAFT}]` })).toHaveCount(0);
    await expect(info).not.toContainText(`[${INFO_DRAFT} answer]`);

    await dialog.getByRole('tab', { name: /opinions/i }).click();
    const opinions = dialog.getByTestId(testIds.voter.entityDetail.opinionsTab);
    const blocks = opinions.getByTestId(testIds.voter.entityDetail.opinionQuestion);
    await expect(blocks).toHaveCount(PUBLISHED_WALK.length);
    await expect(blocks.nth(0)).toContainText(`[${PUB_1}]`);
    await expect(blocks.nth(1)).toContainText(`[${PUB_2}]`);
    await expect(opinions).not.toContainText(`[${DRAFT}]`);
    await expect(opinions).not.toContainText(`[${IN_DRAFT_CATEGORY}]`);
  });
});

test.describe('perm-question-drafts (candidate)', () => {
  test.use({ storageState: CANDIDATE_EDITOR.storageStatePath });

  test('questions overview: lists the published opinion questions and neither the draft nor the question in the draft category', async ({
    page
  }) => {
    const overview = createContestantQuestionsOverviewPage(page);
    await overview.goToPage();
    await overview.expectQuestionsListed([`[${PUB_1}]`, `[${PUB_2}]`]);
    const cards = page.getByTestId(testIds.contestant.questions.card);
    await expect(cards.filter({ hasText: `[${DRAFT}]` })).toHaveCount(0);
    await expect(cards.filter({ hasText: `[${IN_DRAFT_CATEGORY}]` })).toHaveCount(0);
  });

  test('profile: asks the published info question and not the draft one', async ({ page }) => {
    const profile = createContestantProfilePage(page);
    await profile.open();
    await profile.expectQuestionsVisible([`[${INFO_PUB}]`]);
    await profile.expectQuestionNotAsked(`[${INFO_DRAFT}]`);
  });
});

test.describe('perm-question-drafts (admin)', () => {
  test.use({ storageState: DRAFTS_ADMIN.storageStatePath });

  test('voter preview: the voter app shows a project admin the same questions it shows a voter', async ({ page }) => {
    const shown = await walkQuestions(page);
    expect(shown).toEqual(PUBLISHED_WALK);
  });

  test('publish question: publishing the draft question shows it to a fresh voter, and unpublishing it hides it again', async ({
    page,
    browser,
    baseURL
  }) => {
    const name = DRAFTS_QUESTIONS.draft.name;
    const list = createAdminQuestionsList(page);
    try {
      await list.goto();
      await list.expectLoaded();
      await expect(list.rowsNamed(DRAFTS_QUESTIONS.pub1.name)).toHaveCount(1);
      await expect(list.questionToggle(name)).toHaveAccessibleName(messageOf(MESSAGES, 'publish.question'));

      await list.toggleQuestion(name);
      await expect(list.banner()).toContainText(
        fillMessage(messageOf(MESSAGES, 'publish.questionDone'), { question: name }),
        {
          timeout: TIMEOUTS.page
        }
      );
      expect(await readStoredDrafts()).toEqual(expectedStoredDrafts({ ...SEEDED_DRAFT_STATE, question: false }));
      expect(await walkAsFreshVoter(browser, baseURL)).toEqual([PUB_1, PUB_2, DRAFT]);

      await list.toggleQuestion(name);
      await expect(list.banner()).toContainText(
        fillMessage(messageOf(MESSAGES, 'unpublish.questionDone'), { question: name }),
        { timeout: TIMEOUTS.page }
      );
      expect(await readStoredDrafts()).toEqual(expectedStoredDrafts(SEEDED_DRAFT_STATE));
      const shown = await walkAsFreshVoter(browser, baseURL);
      expect(shown).toEqual(PUBLISHED_WALK);
    } finally {
      await restoreSeededDrafts();
    }
  });

  test('publish category: publishing the draft category shows its question to a fresh voter, and unpublishing it hides it again', async ({
    page,
    browser,
    baseURL
  }) => {
    const id = await categoryId(DRAFTS_CATEGORIES.draft.externalId);
    const categoryName = DRAFTS_CATEGORIES.draft.name;
    const list = createAdminQuestionsList(page);
    try {
      await list.goto();
      await list.expectLoaded();
      await expect(list.rowsNamed(DRAFTS_QUESTIONS.inDraftCategory.name)).toHaveCount(1);
      await expect(list.categoryToggle(id)).toHaveAccessibleName(messageOf(MESSAGES, 'category.publish'));

      const publishDialog = await list.toggleCategory(id);
      await expect(publishDialog).toContainText(selectedMessageOf(MESSAGES, 'publish.categoryBody', { count: 1 }));
      await publishDialog.getByTestId(LIST_TEST_IDS.publishCategoryConfirm).click();
      await expect(publishDialog).toHaveCount(0, { timeout: TIMEOUTS.page });
      await expect(list.banner()).toContainText(
        selectedMessageOf(MESSAGES, 'publish.categoryDone', { count: 1, category: categoryName })
      );
      expect(await readStoredDrafts()).toEqual(expectedStoredDrafts({ ...SEEDED_DRAFT_STATE, category: false }));
      expect(await walkAsFreshVoter(browser, baseURL)).toEqual([PUB_1, PUB_2, IN_DRAFT_CATEGORY]);

      const unpublishDialog = await list.toggleCategory(id);
      await unpublishDialog.getByTestId(LIST_TEST_IDS.unpublishCategoryConfirm).click();
      await expect(unpublishDialog).toHaveCount(0, { timeout: TIMEOUTS.page });
      await expect(list.banner()).toContainText(
        fillMessage(messageOf(MESSAGES, 'unpublish.categoryDone'), { category: categoryName })
      );
      expect(await readStoredDrafts()).toEqual(expectedStoredDrafts(SEEDED_DRAFT_STATE));
      const shown = await walkAsFreshVoter(browser, baseURL);
      expect(shown).toEqual(PUBLISHED_WALK);
    } finally {
      await restoreSeededDrafts();
    }
  });
});
