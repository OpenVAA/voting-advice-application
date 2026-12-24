/**
 * @file perm-question-weights.spec.ts — the voter's question weights and the keyboard model of the answer choices.
 *
 * Runs on `perm-question-weights`, whose setup seeds the `perm-question-weights` template: two Likert-5 opinion questions in one category and two candidates who both answer the median `3`, with weights off. With the voter at Q1 = 3 and Q2 = 5 a candidate matches 75 % at default weights, 67 % with Q2 at 2× and 83 % with Q2 at 0.5×, and its one category submatch equals the overall score.
 *
 * What it pins:
 * - With weights off the answer choices are a radiogroup named by the question; ArrowRight checks the next choice and saves it without leaving the question, and the focused choice shows an outline; Enter then advances.
 * - With `half-normal-double` the intro lists the importance step; the weight control is a group named Importance whose radios are `0.5×`, `1×` and `2×`, each described by its weight; ArrowRight changes the weight without leaving the question, and the chosen weight is filled and passes axe with the pointer on it. Neither a click, Enter nor ArrowRight on a choice advances, ArrowRight still saves the choice it checks, and Next advances.
 * - The candidate's overall score and its category submatch follow Q2's weight: 75 %, 67 %, 83 %.
 * - The entity page shows `2×` under Q2 and no weight under Q1.
 * - Deleting Q2's answer resets its weight to 1×; clearing the answers from the menu clears every weight.
 * - A tampered stored weight 3 is shown as 1× and scored as the default.
 * - With `questions.autoAdvance: true` a click on a choice advances even with weights on.
 * - axe finds no WCAG 2.1 AA violation on a question with a weight chosen, in light and in dark.
 * - At 320 px a stored list of five labelled weights wraps onto several rows: nothing scrolls sideways or is cut, and each option and its tooltip stay on screen.
 * - At a desktop width on which the five labelled weights wrap, the tooltip of a weight in the last row covers no other weight: with it shown, a weight in the first row can be clicked.
 * - Five weights with short labels: at every phone width hovering a weight shows its tooltip and the tooltip stays on screen, that of the outermost weight included.
 * - At 320 px neither the question with the weight control nor the entity's opinions with the weight line scrolls sideways or cuts a text, and each weight's tooltip stays on screen. At every phone width no word of the five answer labels is split.
 * - A scale of seven answers is a column at every phone width and a row from 576 px up, on the question and in the entity's opinions, with whole words, the line through the choices and each display label at its choice. In the column the arrow keys check and save the next choice, and axe finds no violation.
 *
 * Restore: a test that writes the settings puts back, in `finally`, the whole row `beforeAll` read. `beforeAll` writes nothing, so a worker started after a failure reads the same state. Each test has a fresh browser context, so its `localStorage` starts empty.
 *
 * Rigidity contract: every assertion is HARD — no soft expectations, no try/catch wrapping an expectation, no catch fallbacks on a promise.
 *
 * Every test is declared through one test type, so the tests run in the order they are declared, in one worker until a test fails.
 */

import { PERM_QUESTION_WEIGHTS_PREFIX } from '@openvaa/dev-seed';
import { expect, test } from '@playwright/test';
import { createNavMenu } from '../../fixtures/shared/navMenu.fixture';
import { createPageGeometry } from '../../fixtures/shared/pageGeometry.fixture';
import { createEntityDetails } from '../../fixtures/voter/entityDetails.fixture';
import { createResultsPage } from '../../fixtures/voter/resultsPage.fixture';
import { assertAxeScan } from '../../utils/axeScan';
import { buildRoute } from '../../utils/buildRoute';
import { expectFocusOutline } from '../../utils/keyboardWalk';
import { messageOf } from '../../utils/messages';
import { attachFullPage } from '../../utils/pageScreenshot';
import { NARROW_PHONE, PHONE_WIDTHS, phoneUse } from '../../utils/phoneViewports';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import { declareLightAndDarkScans } from '../../utils/themedAxeScans';
import { answerChoices, navigateToFirstQuestion } from '../../utils/voterNavigation';
import type { Locator, Page } from '@playwright/test';
import type { RawAxeRoute } from '../../utils/axeScan';

const WEIGHTS_KEY = 'VoterContext-questionWeights';
const ANSWERS_KEY = 'VoterContext-answerStore';
const Q1_NAME = /\[QU-OPIN-L5-1\]/;
const Q2_NAME = /\[QU-OPIN-L5-2\]/;
const WEIGHTS_STEP = messageOf('dynamic', 'intro.list.questionWeights');
const WEIGHTS_ON = { matching: { questionWeights: 'half-normal-double' } };
/** A list of weights whose labels do not fit one row of a phone. */
const LABELLED_WEIGHTS = {
  matching: {
    questionWeights: [
      { weight: 0.25, label: { en: 'Not important' } },
      { weight: 0.5, label: { en: 'Only slightly important' } },
      { weight: 1, label: { en: 'Important' } },
      { weight: 2, label: { en: 'Quite important' } },
      { weight: 4, label: { en: 'Very important' } }
    ]
  }
};
/** Five weights whose labels are short, so that on a phone they fill a row or nearly so and the outermost option is narrow. */
const SHORT_LABELLED_WEIGHTS = {
  matching: {
    questionWeights: [
      { weight: 0.25, label: { en: 'No' } },
      { weight: 0.5, label: { en: 'Little' } },
      { weight: 1, label: { en: 'Some' } },
      { weight: 2, label: { en: 'Quite' } },
      { weight: 4, label: { en: 'Very much' } }
    ]
  }
};
/** The narrowest screen on which a scale of seven answers stands in a row. */
const ROW_WIDTH = 576;

/** Seven answers with the longest words such a scale usually has: the English ones, and the Finnish 'Jokseenkin'. The ids of the first five are those of the dataset's own scale. */
const SEVEN_CHOICES = [
  'Strongly disagree',
  'Disagree',
  'Somewhat disagree',
  'Neutral',
  'Jokseenkin samaa',
  'Agree',
  'Strongly agree'
].map((label, index) => ({ id: String(index + 1), label: { en: label }, normalizableValue: index + 1 }));

/** A question whose seven answers are a column, one of them chosen. */
const SEVEN_ANSWERS_SCAN: RawAxeRoute = {
  name: 'question-seven-answers',
  fixture: 'raw',
  routeId: 'Question',
  contentTestId: testIds.voter.questions.answerInput
};

const TRANSPARENT = 'rgba(0, 0, 0, 0)';

/** The question page as it stands, with a weight chosen and the pointer on it. */
const HOVERED_WEIGHT_SCAN: RawAxeRoute = {
  name: 'question-weights-hovered',
  fixture: 'raw',
  routeId: 'Question',
  contentTestId: testIds.voter.questions.weight
};

/** The answer radiogroup of the question named `name`. */
function answerGroup(page: Page, name: RegExp): Locator {
  return page.getByRole('radiogroup', { name });
}

/** The weight control of the current question. */
function importance(page: Page): Locator {
  return page.getByRole('group', { name: messageOf('questions', 'weights.legend') });
}

/** The weight radio labelled `label`. */
function weightRadio(page: Page, label: string): Locator {
  return importance(page).getByRole('radio', { name: label, exact: true });
}

/** The visible button of the weight labelled `label`: the `<label>` that wraps its visually hidden radio. */
function weightButton(page: Page, label: string): Locator {
  // eslint-disable-next-line playwright/no-restricted-locators
  return importance(page).getByText(label, { exact: true });
}

/** The box of `locator` on the page. */
async function boxOf(locator: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('perm-question-weights: the element has no box');
  return box;
}

/** Pick a weight with the pointer. */
async function pickWeight(page: Page, label: string): Promise<void> {
  await weightButton(page, label).click();
  await expect(weightRadio(page, label)).toBeChecked();
}

/** Assert that the explanation of each of the `count` weights lies between the viewport's left and right edges, shown or not, and that hovering the weight shows it. */
async function expectTooltipsOnScreen(page: Page, count: number): Promise<void> {
  const geometry = createPageGeometry(page);
  // The same sentence also describes the radio, in a visually hidden element, so the tooltip is read by its class.
  // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
  const tooltips = importance(page).locator('.tooltip-content');
  // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
  const buttons = importance(page).locator('label');
  await expect(tooltips).toHaveCount(count);
  for (let index = 0; index < count; index++) {
    await buttons.nth(index).hover();
    await expect(tooltips.nth(index)).toHaveCSS('opacity', '1');
    await geometry.expectWithinViewportWidth(tooltips.nth(index), `the tooltip of weight ${index + 1}`);
  }
}

/** The voter's stored weights, or `null` when nothing is stored. */
function storedWeights(page: Page): Promise<Record<string, unknown> | null> {
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw).data as Record<string, unknown>) : null;
  }, WEIGHTS_KEY);
}

/** The voter's stored answers by question id. */
function storedAnswers(page: Page): Promise<Record<string, { value?: unknown }>> {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').data ?? {}, ANSWERS_KEY);
}

/** The ids of the questions the voter has answered. */
async function answeredIds(page: Page): Promise<Array<string>> {
  return Object.keys(await storedAnswers(page));
}

/** The question id at the end of a question URL. The first question's URL carries a placeholder instead, so read its id from storage. */
function questionIdOf(url: string): string {
  const id = new URL(url).pathname.split('/').pop();
  if (!id) throw new Error(`perm-question-weights: no question id in ${url}`);
  return id;
}

/**
 * Assert that `act`, the key press or click that must not advance, schedules no move to the next question.
 *
 * The page's clock stands still while `act` runs. The layout disables its buttons at once when it schedules an advance and enables them on the next question, so with the clock still an advance leaves Next disabled.
 */
async function expectNoAdvance(page: Page, act: () => Promise<void>): Promise<void> {
  const url = page.url();
  await page.clock.install();
  // The clock can only be paused ahead of its own time, and it runs on between the two calls: the minute leaves room for a slow host.
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 60_000);
  await act();
  await expect(page.getByTestId(testIds.voter.questions.nextButton)).toBeEnabled();
  expect(page.url()).toBe(url);
  await page.clock.resume();
}

/** Wait until the question named `name` is shown. */
async function expectOnQuestion(page: Page, name: RegExp): Promise<void> {
  await expect(answerGroup(page, name)).toBeVisible();
}

/**
 * With weights on, answer Q1 = 3 and Q2 = 5 through Next, calling `onQ2` on Q2 before it is answered, and land on the results. Returns the URLs of both questions and of the results.
 */
async function answerToResults(
  page: Page,
  onQ2: () => Promise<void> = async () => {}
): Promise<{ q1Url: string; q2Url: string; resultsUrl: string }> {
  await navigateToFirstQuestion(page);
  await expectOnQuestion(page, Q1_NAME);
  const q1Url = page.url();
  await answerChoices(page).nth(2).click();
  await expect(answerChoices(page).nth(2)).toBeChecked();
  await page.getByTestId(testIds.voter.questions.nextButton).click();
  await expectOnQuestion(page, Q2_NAME);
  const q2Url = page.url();
  await onQ2();
  await answerChoices(page).nth(4).click();
  await expect(answerChoices(page).nth(4)).toBeChecked();
  await page.getByTestId(testIds.voter.questions.nextButton).click();
  await expect(page.getByTestId(testIds.voter.results.list)).toBeVisible();
  return { q1Url, q2Url, resultsUrl: page.url() };
}

/** Assert the first candidate's overall score and its one category submatch. */
async function expectCandidateScore(page: Page, score: number): Promise<void> {
  await createResultsPage(page).selectEntityTab('cands');
  const card = page.getByTestId(testIds.voter.results.candidateSection).getByTestId(testIds.voter.results.card).first();
  await expect(card.getByTestId(testIds.voter.results.matchScore)).toHaveText(`${score}%`);
  const meters = card.getByTestId(testIds.voter.results.subMatches).getByRole('meter');
  await expect(meters).toHaveCount(1);
  await expect(meters).toHaveAttribute('aria-valuenow', String(score));
}

test.describe('perm-question-weights: question weights and answering by keyboard', () => {
  let client: SupabaseAdminClient;
  let seededSettings: Record<string, unknown>;

  test.beforeAll(async () => {
    client = new SupabaseAdminClient();
    seededSettings = await client.requireAppSettings();
  });

  test.beforeEach(async ({ page }) => {
    page.on('dialog', (dialog) => {
      throw new Error(`a dialog opened: ${dialog.message()}`);
    });
  });

  /** Put back the settings `beforeAll` read. */
  async function restore(): Promise<void> {
    await client.replaceAppSettings(seededSettings);
  }

  test('with weights off an arrow key selects and saves an answer, and Enter advances', async ({ page }) => {
    await navigateToFirstQuestion(page);
    const group = answerGroup(page, Q1_NAME);
    await expect(group).toBeVisible();
    await expect(page.getByTestId(testIds.voter.questions.weight)).toHaveCount(0);
    const q1Url = page.url();
    const radios = group.getByRole('radio');

    await radios.first().focus();
    await expectNoAdvance(page, () => page.keyboard.press('ArrowRight'));
    await expect(radios.nth(1)).toBeChecked();
    await expect(radios.nth(1)).toBeFocused();
    await expectFocusOutline(radios.nth(1), 'the focused choice');

    await page.reload();
    await expect(radios.nth(1)).toBeChecked();
    await expect(radios.first()).not.toBeChecked();

    await radios.nth(1).focus();
    await page.keyboard.press('Enter');
    await expectOnQuestion(page, Q2_NAME);
    expect(page.url()).not.toBe(q1Url);
  });

  test('with weights on the intro names the step, Importance sets a weight and answering does not advance', async ({
    page
  }, testInfo) => {
    try {
      await client.updateAppSettings(WEIGHTS_ON);
      await page.goto(buildRoute({ route: 'Intro', locale: 'en' }));
      await expect(page.getByTestId(testIds.voter.intro.steps)).toContainText(WEIGHTS_STEP);

      await navigateToFirstQuestion(page);
      await expectOnQuestion(page, Q1_NAME);
      await expect(importance(page)).toHaveAttribute('data-testid', testIds.voter.questions.weight);
      const weightRadios = importance(page).getByRole('radio');
      await expect(weightRadios).toHaveCount(3);
      for (const [i, label] of ['0.5×', '1×', '2×'].entries()) {
        await expect(weightRadios.nth(i)).toHaveAccessibleName(label);
      }
      await expect(weightRadio(page, '1×')).toBeChecked();
      await expect(weightRadio(page, '2×')).toHaveAccessibleDescription(/Weight 2\b/);
      await expect(weightRadio(page, '0.5×')).toHaveAccessibleDescription(/Weight 0\.5\b/);

      await weightRadio(page, '1×').focus();
      await expectNoAdvance(page, () => page.keyboard.press('ArrowRight'));
      await expect(weightRadio(page, '2×')).toBeChecked();
      const afterArrow = await storedWeights(page);
      expect(Object.values(afterArrow ?? {})).toEqual([2]);

      // The chosen weight is marked by its fill, not by its text colour alone, and stays legible under the pointer.
      await expect(weightButton(page, '2×')).not.toHaveCSS('background-color', TRANSPARENT);
      await expect(weightButton(page, '1×')).toHaveCSS('background-color', TRANSPARENT);
      await weightButton(page, '2×').hover();
      await assertAxeScan(page, HOVERED_WEIGHT_SCAN, testInfo, HOVERED_WEIGHT_SCAN.name);

      await expectNoAdvance(page, () => answerChoices(page).nth(2).click());
      await expect(answerChoices(page).nth(2)).toBeChecked();
      expect(Object.keys(afterArrow ?? {})).toEqual(await answeredIds(page));

      await answerChoices(page).nth(2).focus();
      await expectNoAdvance(page, () => page.keyboard.press('Enter'));

      const nextChoice = answerChoices(page).nth(3);
      await expectNoAdvance(page, () => page.keyboard.press('ArrowRight'));
      await expect(nextChoice).toBeChecked();
      await expect(nextChoice).toBeFocused();
      expect(Object.values(await storedAnswers(page)).map(({ value }) => value)).toEqual([
        await nextChoice.getAttribute('value')
      ]);

      await page.getByTestId(testIds.voter.questions.nextButton).click();
      await expectOnQuestion(page, Q2_NAME);
    } finally {
      await restore();
    }
  });

  test('the overall score and the category submatch follow the weight', async ({ page }) => {
    try {
      await client.updateAppSettings(WEIGHTS_ON);
      const { q2Url, resultsUrl } = await answerToResults(page);
      await expectCandidateScore(page, 75);

      await page.goto(q2Url);
      await expectOnQuestion(page, Q2_NAME);
      await pickWeight(page, '2×');
      await page.goto(resultsUrl);
      await expectCandidateScore(page, 67);

      await page.goto(q2Url);
      await expectOnQuestion(page, Q2_NAME);
      await pickWeight(page, '0.5×');
      await page.goto(resultsUrl);
      await expectCandidateScore(page, 83);
    } finally {
      await restore();
    }
  });

  test('the entity page shows the non-default weight only', async ({ page }) => {
    try {
      await client.updateAppSettings(WEIGHTS_ON);
      await answerToResults(page, () => pickWeight(page, '2×'));
      const results = createResultsPage(page);
      await results.selectEntityTab('cands');
      await results.openEntityDetailsForCard(() => 0);
      await createEntityDetails(page).selectTab('opinions');

      const opinions = page.getByTestId(testIds.voter.entityDetail.opinionsTab);
      await expect(opinions.getByTestId(testIds.voter.entityDetail.opinionWeight)).toHaveCount(1);
      const blocks = opinions.getByTestId(testIds.voter.entityDetail.opinionQuestion);
      await expect(blocks).toHaveCount(2);
      await expect(blocks.nth(0)).toContainText(Q1_NAME);
      await expect(blocks.nth(0).getByTestId(testIds.voter.entityDetail.opinionWeight)).toHaveCount(0);
      await expect(blocks.nth(1)).toContainText(Q2_NAME);
      await expect(blocks.nth(1).getByTestId(testIds.voter.entityDetail.opinionWeight)).toContainText('2×');
    } finally {
      await restore();
    }
  });

  test('deleting an answer resets its weight, clearing the answers clears every weight', async ({ page }) => {
    try {
      await client.updateAppSettings(WEIGHTS_ON);
      await navigateToFirstQuestion(page);
      await expectOnQuestion(page, Q1_NAME);
      const q1Url = page.url();
      await page.getByTestId(testIds.voter.questions.nextButton).click();
      await expectOnQuestion(page, Q2_NAME);
      const q2Id = questionIdOf(page.url());

      await pickWeight(page, '2×');
      await answerChoices(page).nth(4).click();
      await expect(answerChoices(page).nth(4)).toBeChecked();
      expect(await storedWeights(page)).toEqual({ [q2Id]: 2 });
      await page.getByTestId(testIds.shared.questionDelete).click();
      await expect(weightRadio(page, '1×')).toBeChecked();
      await expect(answerChoices(page).nth(4)).not.toBeChecked();
      expect(await storedWeights(page)).toEqual({});

      await page.goto(q1Url);
      await expectOnQuestion(page, Q1_NAME);
      await pickWeight(page, '2×');
      const q1Weights = await storedWeights(page);
      expect(Object.values(q1Weights ?? {})).toEqual([2]);
      expect(Object.keys(q1Weights ?? {})).not.toContain(q2Id);

      const navMenu = createNavMenu(page);
      await navMenu.openMobileNav();
      await navMenu
        .items()
        .filter({ hasText: messageOf('common', 'resetAnswers') })
        .click();
      await expect.poll(() => storedWeights(page)).toEqual({});

      await page.goto(q1Url);
      await expectOnQuestion(page, Q1_NAME);
      await expect(weightRadio(page, '1×')).toBeChecked();
    } finally {
      await restore();
    }
  });

  test('a tampered stored weight is shown as the default and scored as the default', async ({ page }) => {
    try {
      await client.updateAppSettings(WEIGHTS_ON);
      const { q1Url, q2Url, resultsUrl } = await answerToResults(page);
      await expectCandidateScore(page, 75);
      const q1Ids = (await answeredIds(page)).filter((id) => id !== questionIdOf(q2Url));
      expect(q1Ids).toHaveLength(1);
      await page.evaluate(
        ({ answersKey, weightsKey, questionId }) => {
          const version = JSON.parse(localStorage.getItem(answersKey) ?? '{}').version;
          if (typeof version !== 'number') throw new Error('no stored answers version');
          localStorage.setItem(weightsKey, JSON.stringify({ version, data: { [questionId]: 3 } }));
        },
        { answersKey: ANSWERS_KEY, weightsKey: WEIGHTS_KEY, questionId: q1Ids[0] }
      );

      await page.goto(resultsUrl);
      await expectCandidateScore(page, 75);
      await page.goto(q1Url);
      await expectOnQuestion(page, Q1_NAME);
      await expect(weightRadio(page, '1×')).toBeChecked();
      await expect(importance(page).getByRole('radio', { checked: true })).toHaveCount(1);
    } finally {
      await restore();
    }
  });

  test('questions.autoAdvance advances on a click even with weights on', async ({ page }) => {
    try {
      await client.updateAppSettings({ ...WEIGHTS_ON, questions: { autoAdvance: true } });
      await navigateToFirstQuestion(page);
      await expectOnQuestion(page, Q1_NAME);
      await expect(importance(page)).toBeVisible();
      await answerChoices(page).nth(2).click();
      await expectOnQuestion(page, Q2_NAME);
    } finally {
      await restore();
    }
  });

  test.describe('with weights on and one chosen', () => {
    test.beforeEach(async () => {
      await client.updateAppSettings(WEIGHTS_ON);
    });

    test.afterEach(restore);

    declareLightAndDarkScans(
      {
        name: 'a question with a weight chosen',
        routeId: 'Question',
        contentTestId: testIds.voter.questions.weight,
        reach: async (page) => {
          await navigateToFirstQuestion(page);
          await expectOnQuestion(page, Q1_NAME);
          await answerChoices(page).nth(2).click();
          await pickWeight(page, '2×');
        },
        proveReach: async (page) => {
          await expect(answerChoices(page).nth(2)).toBeChecked();
          await expect(weightButton(page, '2×')).not.toHaveCSS('background-color', TRANSPARENT);
          await attachFullPage(page, test.info(), 'weights-question');
        }
      },
      test
    );

    test('the tooltip of a weight in the last row leaves the first row clickable', async ({ page }) => {
      await client.updateAppSettings(LABELLED_WEIGHTS);
      await page.setViewportSize({ width: 640, height: 800 });
      await navigateToFirstQuestion(page);
      await expectOnQuestion(page, Q1_NAME);
      const firstBox = await boxOf(weightButton(page, 'Not important'));
      const lastBox = await boxOf(weightButton(page, 'Very important'));
      expect(lastBox.y, 'the last weight stands below the first row').toBeGreaterThanOrEqual(
        firstBox.y + firstBox.height
      );

      await weightButton(page, 'Very important').hover();
      // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
      await expect(importance(page).locator('.tooltip-content').last()).toHaveCSS('opacity', '1');
      await pickWeight(page, 'Not important');
    });

    test.describe('on a phone 320 px wide', () => {
      test.use(phoneUse(NARROW_PHONE));

      test("320 px: the weight control and the entity's weight line fit the screen", async ({ page }, testInfo) => {
        const geometry = createPageGeometry(page);
        await answerToResults(page, async () => {
          await pickWeight(page, '2×');
          await attachFullPage(page, testInfo, 'weights-question-320');
          await geometry.expectNoHorizontalOverflow();
          await geometry.expectNothingClipped();
          // The control holds the tooltips of all three weights, shown or not.
          await geometry.expectContentsWithinViewport(importance(page), 'the weight control and its tooltips');

          for (const width of PHONE_WIDTHS) {
            await page.setViewportSize({ width, height: NARROW_PHONE.height });
            await geometry.expectWordsUnbroken(
              page.getByTestId(testIds.voter.questions.answerInput),
              `the five answer labels at ${width} px`
            );
          }
          await page.setViewportSize(NARROW_PHONE);
        });

        await createResultsPage(page).selectEntityTab('cands');
        await createResultsPage(page).openEntityDetailsForCard(() => 0);
        await createEntityDetails(page).selectTab('opinions');
        const line = page.getByTestId(testIds.voter.entityDetail.opinionWeight);
        await expect(line).toContainText('2×');
        await line.scrollIntoViewIfNeeded();
        await attachFullPage(page, testInfo, 'weights-entity-320');
        await geometry.expectNoHorizontalOverflow();
        await geometry.expectNothingClipped();
        await geometry.expectContentsWithinViewport(
          page.getByTestId(testIds.voter.results.entityDetails),
          "the entity's details"
        );
      });

      test('320 px: five labelled weights wrap within the screen', async ({ page }, testInfo) => {
        await client.updateAppSettings(LABELLED_WEIGHTS);
        const geometry = createPageGeometry(page);
        await navigateToFirstQuestion(page);
        await expectOnQuestion(page, Q1_NAME);
        await expect(importance(page).getByRole('radio')).toHaveCount(5);
        await pickWeight(page, 'Very important');
        await attachFullPage(page, testInfo, 'weights-labelled-320');
        await geometry.expectNoHorizontalOverflow();
        await geometry.expectNothingClipped();
        await geometry.expectContentsWithinViewport(importance(page), 'the five labelled weights and their tooltips');
        await expectTooltipsOnScreen(page, 5);
      });

      test('320 px: the tooltip of every shortly labelled weight stays within the screen, at every phone width', async ({
        page
      }) => {
        await client.updateAppSettings(SHORT_LABELLED_WEIGHTS);
        const geometry = createPageGeometry(page);
        await navigateToFirstQuestion(page);
        await expectOnQuestion(page, Q1_NAME);
        for (const width of PHONE_WIDTHS) {
          await page.setViewportSize({ width, height: NARROW_PHONE.height });
          await geometry.expectNoHorizontalOverflow();
          await expectTooltipsOnScreen(page, 5);
        }
      });
    });
  });

  test.describe('with seven answers to the second question', () => {
    let question: { id: string; choices: unknown };

    test.beforeAll(async () => {
      const externalId = `${PERM_QUESTION_WEIGHTS_PREFIX}qu-opin-l5-2`;
      const row = (await client.findData('questions', { external_id: { $eq: externalId } })).data?.[0];
      if (!row) throw new Error(`perm-question-weights: the question ${externalId} was not found`);
      question = { id: String(row.id), choices: row.choices };
    });

    test.beforeEach(async () => {
      await client.updateAppSettings(WEIGHTS_ON);
      await client.update('questions', question.id, { choices: SEVEN_CHOICES });
    });

    test.afterEach(async () => {
      await client.update('questions', question.id, { choices: question.choices });
      await restore();
    });

    /** Assert the layout of the seven answers in the group `container`, and that its words are whole. */
    async function expectSevenAnswers(
      page: Page,
      container: Locator,
      direction: 'column' | 'row',
      what: string
    ): Promise<void> {
      const geometry = createPageGeometry(page);
      const answers = container.getByTestId(testIds.voter.questions.answerOption);
      await expect(answers).toHaveCount(SEVEN_CHOICES.length);
      await geometry.expectLinedUp(
        answers,
        container.getByTestId(testIds.voter.questions.answerLine),
        direction,
        `the seven answers ${what}`
      );
      await geometry.expectWordsUnbroken(container, `the seven answers ${what}`);
      await geometry.expectNoHorizontalOverflow();
    }

    /** Open the first candidate's opinions and return the choices shown for the second question. */
    async function openSecondOpinion(page: Page): Promise<Locator> {
      await createResultsPage(page).selectEntityTab('cands');
      await createResultsPage(page).openEntityDetailsForCard(() => 0);
      const details = createEntityDetails(page);
      await details.selectTab('opinions');
      await details.expectQuestionDisplay(Q2_NAME, { voterAnswer: 'Jokseenkin samaa', numSelected: 2 });
      return details
        .getQuestionDisplays()
        .filter({ hasText: Q2_NAME })
        .getByTestId(testIds.voter.questions.answerChoices);
    }

    /**
     * Assert that the two display labels, the entity's at the third answer and the voter's at the fifth, stand level with their answers in a column and above them in a row.
     */
    async function expectAnswererLabels(display: Locator, direction: 'column' | 'row'): Promise<void> {
      const labels = display.getByTestId(testIds.voter.questions.answererLabel);
      await expect(labels).toHaveCount(2);
      const answers = display.getByTestId(testIds.voter.questions.answerOption);
      for (const [index, answer] of [answers.nth(2), answers.nth(4)].entries()) {
        const labelBox = await labels.nth(index).boundingBox();
        const answerBox = await answer.boundingBox();
        if (!labelBox || !answerBox) throw new Error('perm-question-weights: a display label or its answer has no box');
        const [labelCentre, answerCentre] =
          direction === 'column'
            ? [labelBox.y + labelBox.height / 2, answerBox.y + answerBox.height / 2]
            : [labelBox.x + labelBox.width / 2, answerBox.x + answerBox.width / 2];
        expect(Math.abs(labelCentre - answerCentre), `display label ${index + 1} is at its answer`).toBeLessThanOrEqual(
          1
        );
        const [labelEnd, answerStart] =
          direction === 'column'
            ? [labelBox.x + labelBox.width, answerBox.x]
            : [labelBox.y + labelBox.height, answerBox.y];
        expect(labelEnd, `display label ${index + 1} is clear of its answer`).toBeLessThanOrEqual(answerStart);
      }
    }

    test('seven answers stand in a row from 576 px up, on the question and in the opinions', async ({
      page
    }, testInfo) => {
      const input = page.getByTestId(testIds.voter.questions.answerInput);
      await answerToResults(page, async () => {
        await expectSevenAnswers(page, input, 'row', 'at 1280 px');
        await attachFullPage(page, testInfo, 'seven-answers-question-1280');
        await page.setViewportSize({ width: ROW_WIDTH, height: 720 });
        await expectSevenAnswers(page, input, 'row', `at ${ROW_WIDTH} px`);
        await page.setViewportSize({ width: ROW_WIDTH - 1, height: 720 });
        await expectSevenAnswers(page, input, 'column', `at ${ROW_WIDTH - 1} px`);
        await page.setViewportSize({ width: 1280, height: 720 });
      });
      const display = await openSecondOpinion(page);
      await expectSevenAnswers(page, display, 'row', 'in the opinions at 1280 px');
      await expectAnswererLabels(display, 'row');
      await attachFullPage(page, testInfo, 'seven-answers-opinions-1280');
      await page.setViewportSize({ width: ROW_WIDTH, height: 720 });
      await expectSevenAnswers(page, display, 'row', `in the opinions at ${ROW_WIDTH} px`);
      await expectAnswererLabels(display, 'row');
    });

    test.describe('on a phone', () => {
      test.use(phoneUse(NARROW_PHONE));

      test('seven answers are a column on every phone, answered with the arrow keys', async ({ page }, testInfo) => {
        const input = page.getByTestId(testIds.voter.questions.answerInput);
        await answerToResults(page, async () => {
          for (const width of PHONE_WIDTHS) {
            await page.setViewportSize({ width, height: NARROW_PHONE.height });
            await expectSevenAnswers(page, input, 'column', `at ${width} px`);
          }
          await page.setViewportSize(NARROW_PHONE);
          await createPageGeometry(page).expectNothingClipped();

          const url = page.url();
          await answerChoices(page).nth(0).focus();
          await page.keyboard.press('ArrowDown');
          await expect(answerChoices(page).nth(1)).toBeChecked();
          await expect(answerChoices(page).nth(1)).toBeFocused();
          await expectFocusOutline(answerChoices(page).nth(1), 'the focused answer');
          await expect.poll(async () => (await storedAnswers(page))[questionIdOf(url)]?.value).toBe('2');
          await expectNoAdvance(page, () => page.keyboard.press('ArrowUp'));
          await expect(answerChoices(page).nth(0)).toBeChecked();

          await assertAxeScan(page, SEVEN_ANSWERS_SCAN, testInfo, SEVEN_ANSWERS_SCAN.name);
          await attachFullPage(page, testInfo, 'seven-answers-question-320');
        });
        const display = await openSecondOpinion(page);
        for (const width of PHONE_WIDTHS) {
          await page.setViewportSize({ width, height: NARROW_PHONE.height });
          await expectSevenAnswers(page, display, 'column', `in the opinions at ${width} px`);
          await expectAnswererLabels(display, 'column');
        }
        await display.scrollIntoViewIfNeeded();
        await attachFullPage(page, testInfo, 'seven-answers-opinions-430');
      });
    });
  });
});
