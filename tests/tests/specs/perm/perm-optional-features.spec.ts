/**
 * @file perm-optional-features.spec.ts — the voter app's small optional features: the distance metric, the few-nominations warnings, the question number, the arguments in the basic info and a ranking question's range labels.
 *
 * Runs on `perm-optional-features`, whose setup seeds the `perm-optional-features` template: one election with two constituencies, one Likert-5 and one ranking question in one category, and two candidates nominated in both constituencies. Every feature is at its default there.
 *
 * The answered walk is the shared 'max' walk: `5` on the Likert question and a above b on the ranking. `[CA1A]` answers `4` and b above a, so its score depends on how the distances of the two questions are combined: 79 % by Manhattan and 66 % by Euclidean distance. The template's docblock derives both, and the 75 % the directional metric would give.
 *
 * What it pins:
 * - By default there is no few-nominations warning in the results, no question number beside the category tag, no arguments in the basic info although the question has some, and no range labels on the ranking question or in the drawer.
 * - `matching.distanceMetric: 'euclidean'` changes the score from 79 % to 66 %, and a stored `'directional'` gives the default's 79 %.
 * - `elections.fewNominationsWarning` in the results warns on the candidate tab and not on the organization tab; axe passes with the warning shown.
 * - In the picker its status region exists before a pick and holds a line after it, and axe passes with the line shown; the results then show no warning. With no place listed neither page warns.
 * - `questions.showQuestionNumber` puts the overall number after the category tag, which loses its in-category suffix.
 * - `questions.showArgumentsInBasicInfo` shows the question's arguments in the Read more expander, pros before cons.
 * - `rangeLabels` frame the ranking list and the drawer's comparison; axe passes on the question page with the labels.
 * - In a dark context at 320 px the picker with its line, the results with their warning and the ranking question with its range labels each pass axe, do not scroll sideways and cut no text, and no word of a ranked choice is split.
 *
 * Restore: a test that writes the settings or a question's custom data puts back, in `finally`, the whole values `beforeAll` read. `beforeAll` writes nothing, so a worker started after a failure reads the same state. Each test has a fresh browser context.
 *
 * Rigidity contract: every assertion is HARD — no soft expectations, no try/catch wrapping an expectation, no catch fallbacks on a promise.
 *
 * Every test is declared through one test type, so the tests run in the order they are declared, in one worker until a test fails.
 */

import { PERM_OPTIONAL_FEATURES_PREFIX } from '@openvaa/dev-seed';
import { expect, test } from '@playwright/test';
import { createPageGeometry } from '../../fixtures/shared/pageGeometry.fixture';
import { createEntityDetails } from '../../fixtures/voter/entityDetails.fixture';
import { createResultsPage } from '../../fixtures/voter/resultsPage.fixture';
import { answerAndAdvanceToResults, walkUntilQuestionsIntro } from '../../fixtures/voter/voter-journey.fixture';
import { assertAxeScan, assertDarkThemeApplied } from '../../utils/axeScan';
import { buildRoute } from '../../utils/buildRoute';
import { expandDisclosure } from '../../utils/disclosure';
import { attachFullPage } from '../../utils/pageScreenshot';
import { NARROW_PHONE, phoneUse } from '../../utils/phoneViewports';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import { walkVoterStages } from '../../utils/voterNavigation';
import type { Browser, Locator, Page, TestInfo } from '@playwright/test';
import type { RawAxeRoute } from '../../utils/axeScan';

const P = PERM_OPTIONAL_FEATURES_PREFIX;
const INFO_QUESTION = `${P}qu-opin-l5-1`;
const RANKING_QUESTION = `${P}qu-opin-ranking`;
/** The candidate whose answers lie between full agreement and full disagreement with the voter's. */
const INTERMEDIATE = /\[CA1A\]/;
const MANHATTAN_SCORE = '79%';
const EUCLIDEAN_SCORE = '66%';
const LABEL_TOP = 'Most important';
const LABEL_BOTTOM = 'Least important';
/** A threshold neither constituency reaches. */
const FEW = { thresholds: { candidate: 1000 } };
const ARGUMENTS = {
  en: [
    { type: 'likertCons', arguments: [{ id: 'con-1', content: '[CON-1] A reason against.' }] },
    { type: 'likertPros', arguments: [{ id: 'pro-1', content: '[PRO-1] A reason for.' }] }
  ]
};

const RESULTS_SCAN: RawAxeRoute = {
  name: 'results-few-nominations',
  fixture: 'raw',
  routeId: 'Results',
  contentTestId: testIds.voter.results.fewNominationsWarning
};
const PICKER_SCAN: RawAxeRoute = {
  name: 'constituencies-few-nominations',
  fixture: 'raw',
  routeId: 'Constituencies',
  contentTestId: testIds.voter.constituencies.fewNominationsWarning
};
const RANKING_SCAN: RawAxeRoute = {
  name: 'ranking-range-labels',
  fixture: 'raw',
  routeId: 'Question',
  contentTestId: testIds.shared.ranking.rangeTop
};

/** A fresh page in a context of its own, with the project's base URL and viewport. */
async function freshPage(browser: Browser, testInfo: TestInfo): Promise<Page> {
  const { baseURL, viewport } = testInfo.project.use;
  const context = await browser.newContext({ baseURL, viewport });
  return context.newPage();
}

/** Assert that the results show the candidate list. */
async function expectCandidateList(page: Page): Promise<void> {
  await expect(page.getByTestId(testIds.voter.results.list)).toBeVisible();
  await expect(page.getByTestId(testIds.voter.results.candidateSection)).toBeVisible();
}

/** Walk the voter flow with every opinion question answered at its maximum, to the candidate list. */
async function walkToResults(page: Page): Promise<void> {
  await walkUntilQuestionsIntro(page);
  await answerAndAdvanceToResults(page, 'max');
  await expectCandidateList(page);
}

/** Walk the voter flow from Home to the constituency picker and stop there. */
async function walkToConstituencies(page: Page): Promise<void> {
  await page.goto(buildRoute({ route: 'Home', locale: 'en' }));
  await walkVoterStages(page, ['constituencies']);
}

/** Pick the first constituency in the picker's combobox, without continuing. */
async function pickConstituency(page: Page): Promise<void> {
  const combobox = page.getByTestId(testIds.voter.constituencies.list).getByRole('combobox');
  await expect(combobox).toHaveCount(1);
  await combobox.click();
  const listbox = page.getByRole('listbox');
  await expect(listbox).toBeVisible();
  await listbox.getByRole('option').first().click();
  await expect(listbox).toBeHidden();
}

/** Leave the constituency picker and answer through to the candidate list. */
async function continueToResults(page: Page): Promise<void> {
  await walkVoterStages(page, ['questions-intro', 'category-intro', 'question']);
  await answerAndAdvanceToResults(page, 'max');
  await expectCandidateList(page);
}

/** Open the question `questionId` in the scope the page is located in. */
async function gotoQuestion(page: Page, questionId: string): Promise<void> {
  await page.goto(`/questions/${questionId}${new URL(page.url()).search}`);
  await expect(page.getByTestId(testIds.voter.questions.heading)).toBeVisible();
}

/** Assert the score shown on the intermediate candidate's card. */
async function expectIntermediateScore(page: Page, score: string): Promise<void> {
  const card = await createResultsPage(page).getEntityCard(INTERMEDIATE);
  await expect(card.getByTestId(testIds.voter.results.matchScore).first()).toHaveText(score);
}

/** Reload the results and wait for the candidate list. */
async function reloadResults(page: Page): Promise<void> {
  await page.reload();
  await expectCandidateList(page);
}

/** Open the intermediate candidate's drawer on its opinions tab and wait for the ranking comparison. */
async function openOpinions(page: Page): Promise<Locator> {
  await createResultsPage(page).openEntityDetailsForCard(INTERMEDIATE);
  await createEntityDetails(page).selectTab('opinions');
  const drawer = page.getByTestId(testIds.voter.results.entityDetails);
  await expect(drawer.getByTestId(testIds.shared.ranking.compare)).toBeVisible();
  return drawer;
}

/** Whether `first` precedes `second` in document order. */
async function precedes(first: Locator, second: Locator): Promise<boolean> {
  const handle = await second.elementHandle();
  return first.evaluate(
    (a, b) => !!b && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
    handle
  );
}

test.describe('perm-optional-features: small optional features of the voter app', () => {
  let client: SupabaseAdminClient;
  let seededSettings: Record<string, unknown>;
  const questionIds: Record<string, string> = {};
  const seededCustomData: Record<string, Record<string, unknown> | null> = {};

  test.beforeAll(async () => {
    client = new SupabaseAdminClient();
    const settings = await client.getAppSettings();
    if (!settings) throw new Error('perm-optional-features: the project has no settings row');
    seededSettings = settings;
    for (const externalId of [INFO_QUESTION, RANKING_QUESTION]) {
      const found = await client.findData('questions', { external_id: { $eq: externalId } });
      const rows = found.type === 'success' ? (found.data ?? []) : [];
      if (rows.length !== 1) throw new Error(`perm-optional-features: the question ${externalId} was not found once`);
      questionIds[externalId] = rows[0].id as string;
      seededCustomData[externalId] = rows[0].custom_data as Record<string, unknown> | null;
    }
  });

  /** Put back the settings and the question custom data `beforeAll` read. */
  async function restore(): Promise<void> {
    await client.replaceAppSettings(seededSettings);
    for (const [externalId, customData] of Object.entries(seededCustomData)) {
      await client.update('questions', questionIds[externalId], { custom_data: customData });
    }
  }

  /** Merge `extra` into the stored custom data of the question `externalId`. */
  async function writeCustomData(externalId: string, extra: Record<string, unknown>): Promise<void> {
    await client.update('questions', questionIds[externalId], {
      custom_data: { ...seededCustomData[externalId], ...extra }
    });
  }

  test('nothing changes by default', async ({ page }) => {
    try {
      await writeCustomData(INFO_QUESTION, { arguments: ARGUMENTS });
      await walkToResults(page);
      await expect(page.getByTestId(testIds.voter.results.fewNominationsWarning)).toHaveCount(0);
      const drawer = await openOpinions(page);
      await expect(drawer.getByTestId(testIds.shared.ranking.compareRangeTop)).toHaveCount(0);
      await expect(drawer.getByTestId(testIds.shared.ranking.compareRangeBottom)).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(drawer).toBeHidden();

      await gotoQuestion(page, questionIds[INFO_QUESTION]);
      const heading = page.getByTestId(testIds.voter.questions.heading);
      await expect(heading.getByTestId(testIds.shared.categoryTag)).toHaveText(/\d+\/\d+/);
      await expect(heading.getByTestId(testIds.voter.questions.headingNumber)).toHaveCount(0);
      const info = page.getByTestId(testIds.voter.questions.infoButton);
      await expandDisclosure(info);
      await expect(info).toContainText('[QU-OPIN-L5-1-INFO]');
      await expect(page.getByTestId(testIds.voter.questions.basicInfoArguments)).toHaveCount(0);

      await gotoQuestion(page, questionIds[RANKING_QUESTION]);
      await expect(page.getByTestId(testIds.shared.ranking.list)).toBeVisible();
      await expect(page.getByTestId(testIds.shared.ranking.rangeTop)).toHaveCount(0);
      await expect(page.getByTestId(testIds.shared.ranking.rangeBottom)).toHaveCount(0);
    } finally {
      await restore();
    }
  });

  test('the euclidean metric changes an intermediate score', async ({ page }) => {
    try {
      await walkToResults(page);
      await expectIntermediateScore(page, MANHATTAN_SCORE);

      await client.updateAppSettings({ matching: { distanceMetric: 'euclidean' } });
      await reloadResults(page);
      await expectIntermediateScore(page, EUCLIDEAN_SCORE);
    } finally {
      await restore();
    }
  });

  test('a stored directional metric falls back to manhattan', async ({ page }) => {
    try {
      await client.updateAppSettings({ matching: { distanceMetric: 'directional' } });
      await walkToResults(page);
      await expectIntermediateScore(page, MANHATTAN_SCORE);

      await client.replaceAppSettings(seededSettings);
      await reloadResults(page);
      await expectIntermediateScore(page, MANHATTAN_SCORE);
    } finally {
      await restore();
    }
  });

  test('the results warn of few candidates on the candidate tab only', async ({ page }, testInfo) => {
    try {
      await client.updateAppSettings({ elections: { fewNominationsWarning: { ...FEW, showIn: ['results'] } } });
      await walkToResults(page);
      const warning = page.getByTestId(testIds.voter.results.fewNominationsWarning);
      await expect(warning).toHaveCount(1);
      await expect(warning).toBeVisible();
      await expect(warning).toContainText(/candidates/i);
      await assertAxeScan(page, RESULTS_SCAN, testInfo, RESULTS_SCAN.name);

      await createResultsPage(page).selectEntityTab('orgs');
      await expect(page.getByTestId(testIds.voter.results.card).first()).toBeVisible();
      await expect(warning).toHaveCount(0);
    } finally {
      await restore();
    }
  });

  test('the constituency picker announces few candidates', async ({ page, browser }, testInfo) => {
    try {
      await client.updateAppSettings({ elections: { fewNominationsWarning: { ...FEW, showIn: ['picker'] } } });
      await walkToConstituencies(page);
      const region = page.getByTestId(testIds.voter.constituencies.fewNominations);
      const line = region.getByTestId(testIds.voter.constituencies.fewNominationsWarning);
      await expect(region).toHaveCount(1);
      await expect(region).toHaveAttribute('role', 'status');
      await expect(line).toHaveCount(0);
      await pickConstituency(page);
      await expect(line.first()).toBeVisible();
      await expect(line.first()).toContainText(/candidates/i);
      await assertAxeScan(page, PICKER_SCAN, testInfo, PICKER_SCAN.name);
      await continueToResults(page);
      await expect(page.getByTestId(testIds.voter.results.fewNominationsWarning)).toHaveCount(0);

      await client.updateAppSettings({ elections: { fewNominationsWarning: { ...FEW, showIn: [] } } });
      const second = await freshPage(browser, testInfo);
      try {
        await walkToConstituencies(second);
        await expect(second.getByTestId(testIds.voter.constituencies.list)).toBeVisible();
        await expect(second.getByTestId(testIds.voter.constituencies.fewNominations)).toHaveCount(0);
        await pickConstituency(second);
        await expect(second.getByTestId(testIds.voter.constituencies.fewNominations)).toHaveCount(0);
        await expect(second.getByTestId(testIds.voter.constituencies.fewNominationsWarning)).toHaveCount(0);
        await continueToResults(second);
        await expect(second.getByTestId(testIds.voter.results.fewNominationsWarning)).toHaveCount(0);
      } finally {
        await second.context().close();
      }
    } finally {
      await restore();
    }
  });

  test('the question number follows the category tag', async ({ page }) => {
    try {
      await client.updateAppSettings({ questions: { showQuestionNumber: true } });
      await walkUntilQuestionsIntro(page);
      await gotoQuestion(page, questionIds[INFO_QUESTION]);
      const heading = page.getByTestId(testIds.voter.questions.heading);
      const tag = heading.getByTestId(testIds.shared.categoryTag);
      const number = heading.getByTestId(testIds.voter.questions.headingNumber);
      await expect(number).toHaveText(/^\d+\/\d+$/);
      await expect(tag).toBeVisible();
      await expect(tag).not.toHaveText(/\d+\/\d+/);
      expect(await precedes(tag, number)).toBe(true);
    } finally {
      await restore();
    }
  });

  test('the basic info shows the arguments, pros before cons', async ({ page }) => {
    try {
      await client.updateAppSettings({
        questions: { showArgumentsInBasicInfo: true, interactiveInfo: { enabled: false } }
      });
      await writeCustomData(INFO_QUESTION, { arguments: ARGUMENTS });
      await walkUntilQuestionsIntro(page);
      await gotoQuestion(page, questionIds[INFO_QUESTION]);
      const info = page.getByTestId(testIds.voter.questions.infoButton);
      await expandDisclosure(info);
      const args = info.getByTestId(testIds.voter.questions.basicInfoArguments);
      await expect(args).toBeVisible();
      const pros = args.getByTestId(`${testIds.voter.questions.argumentGroup}-likertPros`);
      const cons = args.getByTestId(`${testIds.voter.questions.argumentGroup}-likertCons`);
      await expect(pros).toContainText('[PRO-1]');
      await expect(cons).toContainText('[CON-1]');
      expect(await precedes(pros, cons)).toBe(true);
    } finally {
      await restore();
    }
  });

  test('range labels frame the ranking list and the comparison', async ({ page }, testInfo) => {
    try {
      await writeCustomData(RANKING_QUESTION, {
        rangeLabels: { top: { en: LABEL_TOP }, bottom: { en: LABEL_BOTTOM } }
      });
      await walkToResults(page);
      const drawer = await openOpinions(page);
      await expect(drawer.getByTestId(testIds.shared.ranking.compareRangeTop)).toContainText(LABEL_TOP);
      await expect(drawer.getByTestId(testIds.shared.ranking.compareRangeBottom)).toContainText(LABEL_BOTTOM);
      await page.keyboard.press('Escape');
      await expect(drawer).toBeHidden();

      await gotoQuestion(page, questionIds[RANKING_QUESTION]);
      const top = page.getByTestId(testIds.shared.ranking.rangeTop);
      const list = page.getByTestId(testIds.voter.questions.answerInput).getByTestId(testIds.shared.ranking.list);
      const bottom = page.getByTestId(testIds.shared.ranking.rangeBottom);
      await expect(top).toHaveText(LABEL_TOP);
      await expect(bottom).toHaveText(LABEL_BOTTOM);
      expect(await precedes(top, list)).toBe(true);
      expect(await precedes(list, bottom)).toBe(true);
      await assertAxeScan(page, RANKING_SCAN, testInfo, RANKING_SCAN.name);
    } finally {
      await restore();
    }
  });

  test.describe('in a context created dark, on a phone 320 px wide', () => {
    test.use({ ...phoneUse(NARROW_PHONE), colorScheme: 'dark' });

    test('dark, 320 px: the picker line, the results warning and the range labels pass axe and fit the screen', async ({
      page
    }, testInfo) => {
      const geometry = createPageGeometry(page);

      /** Scan the page as it stands, in dark, and measure it. */
      async function scanAndMeasure(entry: RawAxeRoute): Promise<void> {
        await assertDarkThemeApplied(page);
        await attachFullPage(page, testInfo, `${entry.name}-dark-320`);
        await assertAxeScan(page, entry, testInfo, `${entry.name}-dark-320`);
        await geometry.expectNoHorizontalOverflow();
        await geometry.expectNothingClipped();
      }

      try {
        await client.updateAppSettings({
          elections: { fewNominationsWarning: { ...FEW, showIn: ['picker', 'results'] } }
        });
        await writeCustomData(RANKING_QUESTION, {
          rangeLabels: { top: { en: LABEL_TOP }, bottom: { en: LABEL_BOTTOM } }
        });

        await walkToConstituencies(page);
        await pickConstituency(page);
        await expect(page.getByTestId(testIds.voter.constituencies.fewNominationsWarning).first()).toBeVisible();
        await scanAndMeasure(PICKER_SCAN);

        await continueToResults(page);
        await expect(page.getByTestId(testIds.voter.results.fewNominationsWarning)).toBeVisible();
        await scanAndMeasure(RESULTS_SCAN);
        await geometry.expectContentsWithinViewport(
          page.getByTestId(testIds.voter.results.listContainer),
          'the results list'
        );

        await gotoQuestion(page, questionIds[RANKING_QUESTION]);
        await expect(page.getByTestId(testIds.shared.ranking.rangeTop)).toHaveText(LABEL_TOP);
        await expect(page.getByTestId(testIds.shared.ranking.rangeBottom)).toHaveText(LABEL_BOTTOM);
        await scanAndMeasure(RANKING_SCAN);
        await geometry.expectWordsUnbroken(page.getByTestId(testIds.shared.ranking.list), 'the ranked choices');
      } finally {
        await restore();
      }
    });
  });
});
