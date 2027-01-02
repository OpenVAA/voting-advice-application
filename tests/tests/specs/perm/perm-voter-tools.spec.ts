/**
 * @file perm-voter-tools.spec.ts — what a voter can do with the results: change answers beside or above the list, bookmark and compare entities, and come back to them later.
 *
 * Runs in the project `perm-org-matching`, on the dataset its setup seeds, beside `perm-org-matching.spec.ts`. The files of the project write its one settings row, so it runs with one worker.
 *
 * The dataset has four Likert-5 questions and two candidates: `[CA1A]` answers 5, 1, 5, 5 and `[CA2A]` answers 3 everywhere. With the voter at Q1 = 5 they match 100 % and 50 %; with Q2 = 5 and Q3 = 1 as well `[CA2A]` leads with 50 % against 33 %.
 *
 * What it pins:
 * - On a screen of 900 px or more, a candidate, the answers and the filters open in a column beside the list, which stays in use; below 900 px they open in a modal drawer.
 * - The answers open at the left and a candidate at the right, and one takes the place of the other.
 * - Focus goes to the column and returns to what opened it; Escape and Back close it, also after another candidate has taken its place.
 * - A press on the card of the open candidate closes the column, and focus stays on the card.
 * - The answers are searched by the question, narrowed to the unanswered while there are any, and cleared after a question.
 * - An answer changed beside the list re-ranks the list, and one changed in the drawer re-ranks the best matches above the questions.
 * - An open column becomes a drawer, and a column again, as the window changes size.
 * - An answer edited in a candidate's opinions, a pinned question and bookmarks last over a reload.
 * - The questions of a candidate's opinions are searched, and ordered by disagreement for the next candidate too.
 * - Without bookmarks the bookmarks page offers to add some, from a dialog that also adds to the comparison, an entity leaves the list with its bookmark, and clearing them empties the list.
 * - The bookmarks are copied as a text whose one link leads to the app, and cleared with the answers when the voter asks for it.
 * - In the comparison an answer changes the scores, and a pinned question comes first when the voter comes back.
 * - The choice whether to save the answers is asked once: it holds in a new tab and after the answers are cleared, and the menu changes it.
 * - The popup asks the same beside the first question, which stays usable, and answers saved on the device are gone once they have expired.
 * - With the settings off, nothing of this is offered, in the menu either, and the bookmarks page leads to the results. With the comparison alone off, the bookmarks page stays without the way to compare, and the comparison leads to the results.
 * - The menu leads to the bookmarks page, which lists what was bookmarked, and the comparison compares it.
 * - In the comparison on a phone, the rankings of four candidates beside the voter's scroll sideways by the wheel, and a press on them opens the question.
 * - A returning voter is told of the saved answers in a dialog, once.
 * - axe finds no WCAG 2.1 AA violation in these states:
 *   - in light: a column open at either side, a question open for editing in a candidate's opinions, their open order menu and empty search, the bookmarks list, the comparison, the sharing menu, the dialog of the saved answers and the one for adding bookmarks;
 *   - in light in the drawer of a phone: the answers, one question of them and a candidate;
 *   - in dark: the answers, the open order menu of the opinions, a question open for editing, the bookmarks list and the comparison.
 *
 * Restore: `afterAll` puts back the whole settings row that `beforeAll` read, and a test that writes the settings puts back those of `beforeAll`. The test of the rankings adds a question and four candidates and removes them. Each test has a fresh browser context, so its storage starts empty.
 */

import { expect, test } from '@playwright/test';
import { createNavMenu } from '../../fixtures/shared/navMenu.fixture';
import { createPageGeometry } from '../../fixtures/shared/pageGeometry.fixture';
import { assertAxeScan, assertDarkThemeApplied } from '../../utils/axeScan';
import { rankedLabels, rankingPoolButtons } from '../../utils/ranking';
import { resolveE2eProjectId, SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import { answerChoices, navigateToFirstQuestion, walkVoterStages } from '../../utils/voterNavigation';
import type { Locator, Page, TestInfo } from '@playwright/test';

const CA1 = /\[CA1A\]/;
const CA2 = /\[CA2A\]/;
const Q1 = /\[QU1\]/;
const Q2 = /\[QU2\]/;
const Q3 = /\[QU3\]/;

const WIDE = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

/** The permissions each browser knows for reading and writing the clipboard. */
const CLIPBOARD_PERMISSIONS = {
  chromium: ['clipboard-read', 'clipboard-write'],
  webkit: ['clipboard-read'],
  firefox: []
};

const DATASET_PREFIX = 'e2e-perm-orgmatch-';
/** The external ids of the rows the test of the rankings adds, inside the prefix the project's teardown deletes. */
const RANKING_PREFIX = `${DATASET_PREFIX}ranking-`;
const RANKING = /\[QU-RANKING\]/;
const RANKERS = [1, 2, 3, 4].map((number) => ({
  externalId: `${RANKING_PREFIX}ca-${number}`,
  firstName: `[CAR${number}]`,
  name: new RegExp(`\\[CAR${number}\\]`)
}));

const { answerSaving, bookmarks, entityDetail, nav, questions, results, savedAnswers, voterTools } = testIds.voter;

const cards = (page: Page): Locator => page.getByTestId(results.list).getByTestId(results.card);
const card = (page: Page, name: RegExp): Locator => cards(page).filter({ hasText: name });
/** The bookmark button of a card, which stands beside the card's link. */
const bookmarkButton = (page: Page, name: RegExp): Locator =>
  page.getByTestId(results.list).getByTestId(bookmarks.button).and(page.getByRole('button', { name }));
/** The drawer, over the page or in a column. */
const drawer = (page: Page): Locator => page.getByRole('dialog');

/** The answer choices of the question of that name in `root`. */
const choices = (root: Locator, name: RegExp): Locator =>
  root.getByTestId(entityDetail.opinionQuestion).filter({ hasText: name }).getByTestId(questions.answerOption);

async function openCandidate(page: Page, name: RegExp): Promise<void> {
  await page.getByTestId(results.list).getByTestId(results.cardAction).filter({ hasText: name }).click();
  await expect(page.getByRole('dialog', { name })).toBeVisible();
  // A column of the other side slides out first.
  await expect(drawer(page)).toHaveCount(1);
}

/** Answer 5 to the question in view. */
async function answerHighest(page: Page): Promise<void> {
  await answerChoices(page).nth(4).click();
  await expect(answerChoices(page).nth(4)).toBeChecked();
}

/** Clear the answers from the menu, where a voter without bookmarks is not asked. */
async function clearAnswersFromMenu(page: Page): Promise<void> {
  const menu = createNavMenu(page);
  await menu.openMobileNav();
  await menu.menu.getByRole('button', { name: 'Clear your answers' }).click();
}

/** Show the opinions of the candidate in the drawer. */
async function openOpinions(page: Page): Promise<void> {
  await drawer(page)
    .getByRole('tab', { name: /Opinions/ })
    .click();
}

async function openAnswers(page: Page): Promise<Locator> {
  await page.getByTestId(results.editAnswers).click();
  const editor = page.getByTestId(voterTools.answerEditor);
  await expect(editor).toBeVisible();
  return editor;
}

/** Answer 5 to the first question and go to the results. */
async function answerAndOpenResults(page: Page): Promise<void> {
  await navigateToFirstQuestion(page);
  await answerHighest(page);
  await page.getByTestId(testIds.voter.banner.results).click();
}

/** Answer 5 to the first question and land on the results, where `[CA1A]` leads. */
async function reachResults(page: Page): Promise<void> {
  await answerAndOpenResults(page);
  await expect(cards(page)).toHaveText([CA1, CA2]);
}

/** Give the second question 5 and the third 1, which puts `[CA2A]` first. */
async function changeTheOrder(editor: Locator): Promise<void> {
  await choices(editor, Q2).last().click();
  await choices(editor, Q3).first().click();
}

async function expectColumn(page: Page, side: 'start' | 'end'): Promise<void> {
  await expect(drawer(page)).toHaveAttribute('data-side', side);
  await expect(drawer(page)).not.toHaveAttribute('aria-modal');
  await expect
    .poll(async () => {
      const column = await drawer(page).boundingBox();
      const main = await page.getByRole('main').boundingBox();
      if (!column || !main) return 'not laid out';
      if (column.x + column.width <= main.x + 1) return 'start';
      return main.x + main.width <= column.x + 1 ? 'end' : 'overlapping';
    }, 'the column and the page should stand beside each other')
    .toBe(side);
}

async function expectModal(page: Page): Promise<void> {
  await expect(drawer(page)).toHaveAttribute('aria-modal', 'true');
}

function scan(page: Page, name: string, contentTestId: string, testInfo: TestInfo): Promise<void> {
  return assertAxeScan(page, { name, fixture: 'answered', contentTestId }, testInfo, name);
}

/** Scan a page of a context created dark, under a name that ends in `-dark`. */
async function scanDark(page: Page, name: string, contentTestId: string, testInfo: TestInfo): Promise<void> {
  await assertDarkThemeApplied(page);
  await scan(page, `${name}-dark`, contentTestId, testInfo);
}

/** Add a ranking question and four candidates of no party who have answered it alone. */
async function addRankers(client: SupabaseAdminClient): Promise<void> {
  const project_id = resolveE2eProjectId();
  const question = `${RANKING_PREFIX}qu`;
  const candidates = RANKERS.map(({ externalId, firstName }) => ({
    external_id: externalId,
    project_id,
    first_name: firstName,
    last_name: 'Ranker',
    answersByExternalId: { [question]: { value: ['c', 'b', 'a'] } }
  }));
  await client.bulkImport({
    questions: [
      {
        external_id: question,
        project_id,
        type: 'preferenceOrder',
        name: { en: '[QU-RANKING] Rank these in your order of preference.' },
        choices: ['a', 'b', 'c'].map((id) => ({ id, label: { en: `Rank option ${id.toUpperCase()}` } })),
        category: { external_id: `${DATASET_PREFIX}qc-opin` },
        custom_data: { minSelections: 2, maxSelections: 3 },
        allow_open: false,
        required: false,
        sort_order: 4
      }
    ],
    candidates,
    nominations: RANKERS.map(({ externalId }) => ({
      external_id: `${externalId}-nom`,
      project_id,
      candidate: { external_id: externalId },
      election: { external_id: `${DATASET_PREFIX}el-1` },
      constituency: { external_id: `${DATASET_PREFIX}co-1a` },
      election_round: 1
    }))
  });
  await client.importAnswers({ candidates });
}

/** Remove what `addRankers` added. */
async function removeRankers(client: SupabaseAdminClient): Promise<void> {
  for (const table of ['nominations', 'candidates', 'questions'])
    await client.bulkDelete({ [table]: { prefix: RANKING_PREFIX } });
}

test.describe('perm-org-matching: changing answers, bookmarks and the comparison', () => {
  let client: SupabaseAdminClient;
  let seededSettings: Record<string, unknown>;

  test.beforeAll(async () => {
    client = new SupabaseAdminClient();
    seededSettings = await client.requireAppSettings();
    await client.updateAppSettings({
      answerEditing: { inResults: true, showResultsPreview: true, inEntityDetails: true, inComparison: true },
      bookmarks: { enabled: true, comparison: true },
      questions: { allowPinning: true, autoAdvance: false }
    });
  });

  test.afterAll(async () => {
    if (seededSettings) await client.replaceAppSettings(seededSettings);
  });

  test.describe('on a wide screen', () => {
    test.use({ viewport: WIDE });

    test('a candidate opens beside the list, another takes its place, and Escape and Back close it', async ({
      page
    }, testInfo) => {
      await reachResults(page);
      await openCandidate(page, CA1);
      await expectColumn(page, 'end');
      await expect(drawer(page)).toBeFocused();
      await expect(page.getByTestId(results.list).getByRole('link', { name: CA1 })).toBeVisible();
      await scan(page, 'results-candidate-column', results.entityDetails, testInfo);

      await openCandidate(page, CA2);
      await expect(drawer(page)).toHaveCount(1);
      await page.keyboard.press('Escape');
      await expect(drawer(page)).toHaveCount(0);
      await expect(
        page.getByTestId(results.list).getByTestId(results.cardAction).filter({ hasText: CA2 })
      ).toBeFocused();

      await openCandidate(page, CA1);
      await openCandidate(page, CA2);
      await page.goBack();
      await expect(drawer(page)).toHaveCount(0);
      await expect(cards(page)).toHaveCount(2);
    });

    test('the answers open at the left, re-rank the list and give way to a candidate at the right', async ({
      page
    }, testInfo) => {
      await reachResults(page);
      const editor = await openAnswers(page);
      await expectColumn(page, 'start');
      await expect(page.getByTestId(voterTools.topMatches)).toHaveCount(0);
      await scan(page, 'results-answers-column', entityDetail.opinionQuestion, testInfo);

      await changeTheOrder(editor);
      await expect(cards(page)).toHaveText([CA2, CA1]);
      await expect(card(page, CA2).getByTestId(results.matchScore)).toHaveText(/^50%/);

      await expect(editor.getByTestId(voterTools.unansweredOnly)).toBeEnabled();
      await choices(editor, /\[QU4\]/)
        .first()
        .click();
      await expect(editor.getByTestId(voterTools.unansweredOnly)).toBeDisabled();

      await openCandidate(page, CA2);
      await expectColumn(page, 'end');
      await expect(editor).toHaveCount(0);
    });

    test('a press on the card of the open candidate closes the column', async ({ page }) => {
      await reachResults(page);
      await openCandidate(page, CA1);
      await expect(card(page, CA1).getByTestId(results.matchScore)).toBeVisible();
      const action = page.getByTestId(results.list).getByTestId(results.cardAction).filter({ hasText: CA1 });
      await action.click();
      await expect(drawer(page)).toHaveCount(0);
      await expect(action).toBeFocused();
      await openCandidate(page, CA1);
    });

    test('the answers are searched, narrowed to the unanswered and cleared', async ({ page }) => {
      await reachResults(page);
      await page.getByTestId(results.editAnswers).click();
      const editor = page.getByTestId(voterTools.answerEditor);
      const listed = editor.getByTestId(entityDetail.opinionQuestion);
      await expect(listed).toHaveCount(4);
      await editor.getByTestId(voterTools.unansweredOnly).check();
      await expect(listed).toHaveCount(3);
      await editor.getByTestId(voterTools.searchQuestions).getByRole('textbox').fill('qu2');
      await expect(listed).toHaveText([Q2]);
      await editor.getByTestId(voterTools.searchQuestions).getByRole('textbox').fill('');
      await editor.getByTestId(voterTools.unansweredOnly).uncheck();
      await expect(listed).toHaveCount(4);

      await editor.getByTestId(voterTools.clearAnswers).click();
      // The menu has the same question, which is not open.
      await page.getByTestId(voterTools.clearAnswersConfirm).filter({ visible: true }).click();
      await expect(choices(editor, /\[QU1\]/).last()).not.toBeChecked();
      await expect(card(page, CA1).getByTestId(results.matchScore)).toHaveCount(0);
    });

    test('the filters open over a candidate and lead back to it', async ({ page }) => {
      await reachResults(page);
      await openCandidate(page, CA1);
      await page.getByTestId(results.filterButton).click();
      await expect(drawer(page)).toHaveAccessibleName('Filters');
      await expectColumn(page, 'end');
      await page.keyboard.press('Escape');
      await expect(drawer(page)).toHaveAccessibleName(CA1);
    });

    test('an open column becomes a drawer below 900 px, and a column again', async ({ page }) => {
      await reachResults(page);
      await openCandidate(page, CA1);
      await page.setViewportSize({ width: 899, height: 800 });
      await expectModal(page);
      await expect(drawer(page)).toHaveAccessibleName(CA1);
      await page.setViewportSize({ width: 900, height: 800 });
      await expectColumn(page, 'end');
      await createPageGeometry(page).expectNoHorizontalOverflow();
    });
  });

  test.describe('on a phone', () => {
    test.use({ viewport: PHONE });

    test('the answers open in a drawer, with the best matches following each change', async ({ page }, testInfo) => {
      await reachResults(page);
      const editor = await openAnswers(page);
      await expectModal(page);
      await scan(page, 'answers-drawer', entityDetail.opinionQuestion, testInfo);

      const grip = editor.getByTestId(voterTools.grip);
      await grip.click();
      await expect(editor.getByTestId(entityDetail.opinionQuestion)).toHaveCount(1);
      await scan(page, 'answers-drawer-one', entityDetail.opinionQuestion, testInfo);
      await grip.click();
      await expect(editor.getByTestId(entityDetail.opinionQuestion)).toHaveCount(4);

      const matches = page.getByTestId(voterTools.topMatches);
      await expect(matches.getByTestId(questions.previewChip).first()).toHaveAccessibleName(CA1);
      await changeTheOrder(editor);
      await expect(matches.getByTestId(questions.previewChip).first()).toHaveAccessibleName(CA2);
      await page.keyboard.press('Escape');
      await expect(drawer(page)).toHaveCount(0);
      await expect(cards(page)).toHaveText([CA2, CA1]);

      await openCandidate(page, CA2);
      await expectModal(page);
      await scan(page, 'candidate-drawer', results.entityDetails, testInfo);
    });

    test('the rankings of four candidates scroll by the wheel in the comparison, and a press opens the question', async ({
      page
    }) => {
      try {
        await addRankers(client);
        await answerAndOpenResults(page);
        for (const { name } of RANKERS) {
          await bookmarkButton(page, name).click();
          await expect(bookmarkButton(page, name)).toHaveAttribute('aria-pressed', 'true');
        }
        await page.getByTestId(bookmarks.resultsLink).click();
        await page.getByTestId(bookmarks.compareLink).click();
        await expect(page.getByTestId(bookmarks.compareEntity)).toHaveCount(RANKERS.length);

        // The columns are too wide for the screen once the voter's own ranking is among them.
        const question = page.getByTestId(entityDetail.opinionQuestion).filter({ hasText: RANKING });
        await question.getByTestId(voterTools.questionEdit).click({ position: { x: 4, y: 4 } });
        for (const numRanked of [1, 2]) {
          await rankingPoolButtons(question).first().click();
          await expect(rankedLabels(question)).toHaveCount(numRanked);
        }
        await question.getByTestId(voterTools.questionDone).click();

        const table = question.getByRole('region');
        await table.hover();
        await page.mouse.wheel(200, 0);
        await expect.poll(() => table.evaluate(({ scrollLeft }) => scrollLeft)).toBeGreaterThan(0);

        await table.click();
        await expect(question.getByTestId(voterTools.questionDone)).toBeVisible();
      } finally {
        await removeRankers(client);
      }
    });
  });

  test.describe('in a context created dark', () => {
    test.use({ colorScheme: 'dark' });

    test('axe accessibility scans — the answers, the order menu, an opened question, the bookmarks and the comparison, dark', async ({
      page
    }, testInfo) => {
      await reachResults(page);
      for (const name of [CA1, CA2]) await bookmarkButton(page, name).click();
      await openAnswers(page);
      await scanDark(page, 'results-answers', entityDetail.opinionQuestion, testInfo);

      await openCandidate(page, CA1);
      await openOpinions(page);
      await drawer(page).getByTestId(voterTools.questionOrder).click();
      await scanDark(page, 'opinions-order-menu', voterTools.orderByDistance, testInfo);
      // The scan hides elements for a moment, which takes the focus out of the menu.
      await page.getByTestId(voterTools.orderByDistance).press('Escape');
      await expect(page.getByTestId(voterTools.orderByDistance)).toBeHidden();
      await drawer(page)
        .getByTestId(entityDetail.opinionQuestion)
        .filter({ hasText: Q2 })
        .getByTestId(voterTools.questionEdit)
        .click();
      await scanDark(page, 'opinions-question-open', voterTools.questionDone, testInfo);
      await page.keyboard.press('Escape');
      await expect(drawer(page)).toHaveCount(0);

      await page.getByTestId(bookmarks.link).click();
      await expect(page.getByTestId(bookmarks.list).getByTestId(results.card)).toHaveCount(2);
      await scanDark(page, 'bookmarks-list', bookmarks.list, testInfo);
      await page.getByTestId(bookmarks.compareLink).click();
      await expect(page.getByTestId(bookmarks.compareEntity)).toHaveCount(2);
      await scanDark(page, 'bookmarks-compare', bookmarks.compareEntity, testInfo);
    });
  });

  test('bookmarks are listed, compared and kept, and a returning voter is told of the answers once', async ({
    page
  }, testInfo) => {
    await reachResults(page);
    for (const name of [CA1, CA2]) {
      const button = bookmarkButton(page, name);
      await button.click();
      await expect(button).toHaveAttribute('aria-pressed', 'true');
    }
    const menu = createNavMenu(page);
    await menu.openMobileNav();
    await expect(menu.menu.getByTestId(nav.bookmarksLink)).toBeVisible();
    await menu.closeNav();
    await page.getByTestId(bookmarks.link).click();
    await expect(page.getByTestId(bookmarks.list).getByTestId(results.card)).toHaveCount(2);

    await scan(page, 'bookmarks-list', bookmarks.list, testInfo);

    await page.getByTestId(bookmarks.compareLink).click();
    await expect(page).toHaveURL(/\/bookmarks\/compare\?/);
    await expect(page.getByTestId(bookmarks.compareClose)).toBeFocused();
    const compared = page.getByTestId(bookmarks.compareEntity);
    await expect(compared).toHaveCount(2);
    await scan(page, 'bookmarks-compare', bookmarks.compareEntity, testInfo);
    const scores = page.getByTestId(bookmarks.compareScores);
    await expect(scores).toContainText(/%[^]*%/);

    // One can be compared with the voter alone, none cannot.
    await compared.filter({ hasText: CA2 }).getByRole('checkbox').uncheck();
    await expect(scores).not.toContainText(/%[^]*%/);
    await expect(page.getByTestId(entityDetail.opinionQuestion)).toHaveCount(4);
    await compared.filter({ hasText: CA1 }).getByRole('checkbox').uncheck();
    await expect(page.getByTestId(entityDetail.opinionQuestion)).toHaveCount(0);
    await compared.filter({ hasText: CA1 }).getByRole('checkbox').check();
    await compared.filter({ hasText: CA2 }).getByRole('checkbox').check();
    await expect(page.getByTestId(entityDetail.opinionQuestion)).toHaveCount(4);

    await page.getByTestId(voterTools.questionOrder).click();
    await page.getByRole('menuitemradio').nth(1).click();
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect(page.getByTestId(voterTools.questionOrder)).toBeFocused();

    await compared.filter({ hasText: CA1 }).getByRole('button').click();
    await expect(drawer(page).getByRole('heading', { name: CA1 })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(drawer(page)).toHaveCount(0);

    await page.getByTestId(bookmarks.compareClose).click();
    await expect(page.getByTestId(bookmarks.compareLink)).toBeFocused();

    // On a phone the ways to take the list are in one menu.
    await page.setViewportSize(PHONE);
    await page.getByTestId(bookmarks.exportOpen).click();
    await expect(page.getByRole('menuitem').first()).toBeFocused();
    await scan(page, 'bookmarks-share-menu', bookmarks.exportOpen, testInfo);

    // A new tab of the same browser, as for a voter who comes back.
    const later = await page.context().newPage();
    await later.goto('/');
    const dialog = later.getByTestId(savedAnswers.dialog);
    await expect(dialog).toBeVisible();
    await scan(later, 'saved-answers', savedAnswers.results, testInfo);
    await dialog.getByTestId(savedAnswers.results).click();
    await expect(cards(later)).toHaveText([CA1, CA2]);
    await expect(bookmarkButton(later, CA1)).toHaveAttribute('aria-pressed', 'true');
    await later.goto('/');
    await expect(later.getByTestId(testIds.voter.home.startButton)).toBeVisible();
    await expect(later.getByRole('dialog')).toHaveCount(0);
  });

  test('bookmarks are added from their own page and its comparison, and cleared', async ({ page }, testInfo) => {
    await reachResults(page);
    await expect(page.getByTestId(results.bookmarkHint)).toBeVisible();
    await page.getByTestId(bookmarks.resultsLink).click();
    const list = page.getByTestId(bookmarks.list);
    await expect(list.getByRole('tab').first()).toHaveText(/0$/);
    await expect(page.getByTestId(bookmarks.compareLink)).toHaveCount(0);
    await expect(page.getByTestId(bookmarks.clear)).toHaveCount(0);

    await page.getByTestId(bookmarks.addOpen).click();
    const dialog = page.getByTestId(bookmarks.addDialog);
    await expect(dialog.getByTestId(bookmarks.addStatus)).toBeFocused();
    await expect(dialog.getByTestId(results.card)).toHaveCount(2);
    await scan(page, 'bookmarks-add', bookmarks.addDialog, testInfo);
    await dialog.getByRole('button', { name: CA1 }).click();
    await expect(dialog.getByTestId(results.card)).toHaveText([CA2]);
    await expect(dialog.getByRole('button', { name: CA2 })).toBeFocused();
    await dialog.getByTestId(bookmarks.addDone).click();
    await expect(page.getByTestId(bookmarks.addOpen)).toBeFocused();
    await expect(list.getByTestId(results.card)).toHaveText([CA1]);

    await page.getByTestId(bookmarks.compareLink).click();
    await page.getByTestId(bookmarks.compareAdd).click();
    await dialog.getByRole('button', { name: CA2 }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId(bookmarks.compareEntity)).toHaveText([CA1, CA2]);
    await expect(page.getByTestId(bookmarks.compareAdd)).toHaveCount(0);

    await page.getByTestId(bookmarks.compareClose).click();
    await list.getByTestId(bookmarks.button).first().click();
    await expect(list.getByTestId(results.card)).toHaveText([CA2]);
    await expect(list.getByTestId(bookmarks.button)).toBeFocused();

    await list.getByTestId(results.cardAction).click();
    await drawer(page).getByTestId(bookmarks.button).click();
    await expect(list.getByTestId(results.card)).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(drawer(page)).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();

    await page.getByTestId(bookmarks.addOpen).click();
    await dialog.getByRole('button', { name: CA1 }).click();
    await dialog.getByTestId(bookmarks.addDone).click();
    await page.getByTestId(bookmarks.clear).click();
    await page.getByTestId(bookmarks.clearConfirm).click();
    await expect(list.getByTestId(results.card)).toHaveCount(0);
    await expect(page.getByTestId(bookmarks.addOpen)).toBeVisible();
  });

  test('bookmarks are copied with a link to the app, and cleared with the answers', async ({
    browserName,
    context,
    page
  }) => {
    await context.grantPermissions(CLIPBOARD_PERMISSIONS[browserName]);
    await reachResults(page);
    await bookmarkButton(page, CA1).click();
    await page.getByTestId(bookmarks.link).click();
    await page.getByTestId(bookmarks.copy).click();
    await expect(page.getByTestId(bookmarks.exportStatus)).toHaveText('List copied');
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text).toMatch(CA1);
    expect(text).not.toMatch(CA2);
    expect(text).toMatch(/\d+% match/);
    const links = text.match(/https?:\/\/\S+/g) ?? [];
    expect(links.map((link) => new URL(link).pathname)).toEqual(['/']);

    await clearAnswersFromMenu(page);
    await page.getByTestId(bookmarks.clearWithAnswers).check();
    await page.getByTestId(voterTools.clearAnswersConfirm).click();
    await expect(page.getByTestId(bookmarks.list).getByTestId(results.card)).toHaveCount(0);
    await page.getByTestId(testIds.voter.banner.results).click();
    await expect(cards(page)).toHaveCount(2);
    await expect(cards(page).getByTestId(results.matchScore)).toHaveCount(0);
  });

  test('an answer changes the scores in the comparison, and a pinned question comes first there', async ({ page }) => {
    await reachResults(page);
    for (const name of [CA1, CA2]) await bookmarkButton(page, name).click();
    await page.getByTestId(bookmarks.link).click();
    await page.getByTestId(bookmarks.compareLink).click();
    const scores = page.getByTestId(bookmarks.compareScores);
    await expect(scores).toContainText('100%');

    const question = page.getByTestId(entityDetail.opinionQuestion).filter({ hasText: Q2 });
    // At its corner, clear of the candidates' avatars, which open their details.
    await question.getByTestId(voterTools.questionEdit).click({ position: { x: 4, y: 4 } });
    await question.getByTestId(questions.answerOption).last().click();
    await question.getByTestId(voterTools.questionDone).click();
    await expect(scores).toContainText(/50%[^]*50%/);
    await expect(scores).not.toContainText('100%');

    await page
      .getByTestId(entityDetail.opinionQuestion)
      .filter({ hasText: Q3 })
      .getByTestId(voterTools.questionPin)
      .click();
    await page.reload();
    await expect(page.getByTestId(entityDetail.opinionQuestion).first()).toContainText(Q3);
    await expect(scores).toContainText(/50%[^]*50%/);
  });

  test('the choice whether to save the answers is asked once, and the menu changes it', async ({ browser }) => {
    await client.updateAppSettings({ answerSaving: { prompt: 'beforeQuestions', saveByDefault: false } });
    try {
      for (const { choice, isSaved } of [
        { choice: answerSaving.save, isSaved: true },
        { choice: answerSaving.dontSave, isSaved: false }
      ]) {
        const context = await browser.newContext();
        const page = await context.newPage();
        await page.goto('/');
        await walkVoterStages(page, ['answer-saving']);
        await page.getByTestId(choice).click();
        await walkVoterStages(page, ['question']);
        await answerHighest(page);

        // Not asked again in a new tab, where only a saved answer is found.
        const later = await context.newPage();
        await later.goto(page.url());
        await expect(answerChoices(later).nth(4)).toBeChecked({ checked: isSaved });
        await expect(later.getByTestId(answerSaving.save)).toHaveCount(0);
        await later.close();

        await clearAnswersFromMenu(page);
        await expect(answerChoices(page).nth(4)).not.toBeChecked();
        await page.reload();
        await expect(answerChoices(page).nth(4)).not.toBeChecked();
        await expect(page.getByTestId(answerSaving.save)).toHaveCount(0);

        await createNavMenu(page).openMobileNav();
        const saving = page.getByTestId(nav.answerSaving);
        await expect(saving).toBeChecked({ checked: isSaved });
        await saving.click();
        await expect(saving).toBeChecked({ checked: !isSaved });
        await context.close();
      }
    } finally {
      await client.updateAppSettings({ answerSaving: { prompt: 'never', saveByDefault: true } });
    }
  });

  test('the popup asks beside the first question, and saved answers go when they expire', async ({ page }) => {
    const { answerSaving: stored } = await client.requireAppSettings();
    await client.updateAppSettings({
      answerSaving: { prompt: 'popup', saveByDefault: true, expireFrom: 'lastChange', expireAfterDays: 7 }
    });
    try {
      await page.goto('/');
      await walkVoterStages(page, ['answer-saving']);
      const popup = page.getByTestId(answerSaving.popup);
      await expect(popup).toBeVisible();
      await answerHighest(page);
      await popup.getByTestId(answerSaving.save).click();
      await expect(popup).toHaveCount(0);
      await page.reload();
      await expect(answerChoices(page).nth(4)).toBeChecked();
      await expect(popup).toHaveCount(0);

      await page.evaluate((key) => {
        const stored = JSON.parse(localStorage.getItem(key) ?? '{}');
        localStorage.setItem(
          key,
          JSON.stringify(stored, (name, value) => (/At$/.test(name) ? 1 : value))
        );
      }, 'VoterContext-answersChangedAt');
      await page.reload();
      await expect(answerChoices(page).first()).toBeVisible();
      await expect(answerChoices(page).nth(4)).not.toBeChecked();
    } finally {
      await client.updateAppSettings({ answerSaving: stored });
    }
  });

  test('with the settings off, bookmarks and editing are not offered', async ({ page }) => {
    await client.updateAppSettings({
      answerEditing: { inResults: false, inEntityDetails: false },
      bookmarks: { enabled: false },
      questions: { allowPinning: false }
    });
    try {
      await reachResults(page);
      await expect(page.getByTestId(results.clearAnswers)).toBeVisible();
      for (const id of [
        bookmarks.button,
        bookmarks.link,
        bookmarks.resultsLink,
        results.bookmarkHint,
        results.editAnswers
      ])
        await expect(page.getByTestId(id)).toHaveCount(0);
      const menu = createNavMenu(page);
      await menu.openMobileNav();
      await expect(menu.menu.getByTestId(nav.resultsLink)).toBeVisible();
      await expect(menu.menu.getByTestId(nav.bookmarksLink)).toHaveCount(0);
      await menu.closeNav();
      const resultsUrl = page.url();
      await openCandidate(page, CA1);
      await openOpinions(page);
      await expect(drawer(page).getByTestId(entityDetail.opinionQuestion)).toHaveCount(4);
      for (const id of [bookmarks.button, voterTools.questionEdit, voterTools.questionPin])
        await expect(drawer(page).getByTestId(id)).toHaveCount(0);
      await page.goto('/bookmarks');
      await expect(page).toHaveURL(/\/results/);

      await client.updateAppSettings({ bookmarks: { enabled: true, comparison: false } });
      const { search } = new URL(resultsUrl);
      await page.goto(resultsUrl);
      await bookmarkButton(page, CA1).click();
      await expect(bookmarkButton(page, CA1)).toHaveAttribute('aria-pressed', 'true');
      await page.goto(`/bookmarks${search}`);
      await expect(page.getByTestId(bookmarks.list).getByTestId(results.card)).toHaveText([CA1]);
      expect(new URL(page.url()).pathname).toMatch(/\/bookmarks$/);
      await expect(page.getByTestId(bookmarks.compareLink)).toHaveCount(0);
      await page.goto(`/bookmarks/compare${search}`);
      await expect(page).toHaveURL(/\/results/);
      expect(new URL(page.url()).search).toBe(search);
    } finally {
      await client.updateAppSettings({
        answerEditing: { inResults: true, inEntityDetails: true },
        bookmarks: { enabled: true, comparison: true },
        questions: { allowPinning: true }
      });
    }
  });

  test('the questions of a candidate’s opinions are searched, and ordered by disagreement for the next one too', async ({
    page
  }, testInfo) => {
    await reachResults(page);
    await openCandidate(page, CA1);
    await openOpinions(page);
    const listed = drawer(page).getByTestId(entityDetail.opinionQuestion);
    const search = drawer(page).getByTestId(entityDetail.opinionsSearch).getByRole('textbox');
    await search.fill('[qu3]');
    await expect(listed).toHaveCount(1);
    await expect(listed).toContainText(Q3);
    await search.fill('no such question');
    await expect(listed).toHaveCount(0);
    await expect(drawer(page).getByTestId(entityDetail.opinionsStatus)).toBeVisible();
    await scan(page, 'opinions-none-listed', entityDetail.opinionsStatus, testInfo);
    await search.fill('');
    await expect(listed).toHaveCount(4);

    // With these answers the second question is the one both candidates are furthest from the voter on.
    for (const [question, choice] of [
      [Q1, 3],
      [Q2, 4]
    ] as const) {
      const item = listed.filter({ hasText: question });
      await item.getByTestId(voterTools.questionEdit).click();
      await item.getByTestId(questions.answerOption).nth(choice).click();
      await item.getByTestId(voterTools.questionDone).click();
    }
    await expect(listed.first()).not.toContainText(Q2);
    await drawer(page).getByTestId(voterTools.questionOrder).click();
    // WebKit rounds the ratio of an item shown whole to just under 1.
    await expect(page.getByTestId(voterTools.orderByDistance)).toBeInViewport({ ratio: 0.99 });
    await scan(page, 'opinions-order-menu', voterTools.orderByDistance, testInfo);
    await page.getByTestId(voterTools.orderByDistance).click();
    await expect(drawer(page).getByTestId(voterTools.questionOrder)).toBeFocused();
    await expect(listed.first()).toContainText(Q2);

    await openCandidate(page, CA2);
    await openOpinions(page);
    await expect(listed.first()).toContainText(Q2);
  });

  test('an answer edited in a candidate’s opinions and a pinned question last over a reload', async ({
    page
  }, testInfo) => {
    await reachResults(page);
    await openCandidate(page, CA1);
    await openOpinions(page);
    const question = drawer(page).getByTestId(entityDetail.opinionQuestion).filter({ hasText: Q3 });
    await question.getByTestId(voterTools.questionEdit).click();
    await scan(page, 'opinions-question-open', voterTools.questionDone, testInfo);
    // The candidate's mark covers the choice it stands at, and a press on it picks that choice.
    await question.getByTestId(entityDetail.entitySelectedAnswer).click();
    await expect(question.getByTestId(questions.answerOption).last()).toBeChecked();
    await question.getByTestId(voterTools.questionDone).click();
    await question.getByTestId(voterTools.questionPin).click();
    await expect(question.getByTestId(voterTools.questionPin)).toHaveAttribute('aria-pressed', 'true');

    await page.reload();
    await openOpinions(page);
    await expect(question.getByTestId(questions.answerOption).last()).toBeChecked();
    await expect(question.getByTestId(voterTools.questionPin)).toHaveAttribute('aria-pressed', 'true');
  });
});
