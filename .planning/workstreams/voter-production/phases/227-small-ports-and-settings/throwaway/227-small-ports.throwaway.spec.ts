/**
 * @file 227-small-ports.throwaway.spec.ts — a throwaway browser proof of the small ports on the `e2e/base` dataset, run once and parked for Phase 229 to adopt or discard.
 *
 * Runs under `voter-alliance` through an uncommitted widening of that project's `testMatch`, with `fullyParallel: false` and `workers: 1`: this file and `voter-alliance.spec.ts` share the project's one settings row. Each test writes the settings with the service client, merged over the seeded row, and restores the row `beforeAll` read in `finally`; a test that writes a question's `custom_data` restores that too. Each test has a fresh browser context.
 *
 * The answered walk is the shared 'max' walk of `voter-journey.fixture.ts`. The election it lands on is the first in the address, whose election ids are sorted, so the spec then opens the Regional election's candidate list itself. There, in CO-Reg-N, `[ca-aa-1] Generic AA One` answers the generic, middle-of-the-scale template, so its score lies between 0 % and 100 % and depends on how the per-question distances are combined.
 *
 * What it proves:
 * 1. Nothing changes by default: no question number beside the category tag, no pros and cons in the basic info, no range labels on the ranking question or in the drawer, no few-candidates warning in the results.
 * 2. `matching.distanceMetric: 'euclidean'` gives an intermediate candidate a different score than the default after the same answers. Both scores are logged and attached.
 * 3. A stored `'directional'` metric falls back to Manhattan: the score equals the default's.
 * 4. With `fewNominationsWarning: { thresholds: { candidate: 1000 }, showIn: ['results'] }` the results warn on the candidate tab and not on the organization tab; axe passes with the warning shown.
 * 5. With `showIn: ['picker']` the constituency picker's status region exists before a pick and holds a line after it, axe passes with the line shown, and the results show no warning; with `showIn: []` neither place shows one.
 * 6. `questions.showQuestionNumber` puts the overall number after the category tag, and the tag loses its in-category suffix.
 * 7. `questions.showArgumentsInBasicInfo`, with interactive info off, shows the question's pros and cons in the Read more expander, pros before cons.
 * 8. `rangeLabels` on the ranking question frame the list in answer mode and in the drawer's comparison; axe passes on the question page with the labels.
 *
 * Rigidity contract: every assertion is HARD.
 */

import { expect, test } from '@playwright/test';
import { createEntityDetails } from '../../fixtures/voter/entityDetails.fixture';
import { createResultsPage } from '../../fixtures/voter/resultsPage.fixture';
import { answerAndAdvanceToResults, walkUntilQuestionsIntro } from '../../fixtures/voter/voter-journey.fixture';
import { assertAxeScan } from '../../utils/axeScan';
import { buildRoute } from '../../utils/buildRoute';
import { expandDisclosure } from '../../utils/disclosure';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import { walkVoterStages } from '../../utils/voterNavigation';
import type { Browser, Locator, Page, TestInfo } from '@playwright/test';
import type { FixtureAxeRoute } from '../../utils/axeScan';

const P = 'test-e2e-base-';
const REGIONAL = `${P}el-reg`;
const INFO_QUESTION = `${P}qu-opin-base-1-likert5`;
const RANKING_QUESTION = `${P}qu-opin-base-9-ranking`;
const INTERMEDIATE = /Generic AA One/;
const FEW_RESULTS = 'voter-results-few-nominations-warning';
const FEW_PICKER = 'voter-constituencies-few-nominations';
const FEW_PICKER_LINE = 'voter-constituencies-few-nominations-warning';
const NUMBER = 'question-heading-number';
const ARGUMENTS = 'question-basic-info-arguments';
const RANGE_TOP = 'ranking-range-top';
const RANGE_BOTTOM = 'ranking-range-bottom';
const COMPARE_TOP = 'ranking-compare-range-top';
const COMPARE_BOTTOM = 'ranking-compare-range-bottom';
const LABEL_TOP = 'Most important';
const LABEL_BOTTOM = 'Least important';
const FEW = { thresholds: { candidate: 1000 } };

const RESULTS_SCAN: FixtureAxeRoute = {
  name: '227-results-few-nominations',
  fixture: 'answered',
  contentTestId: FEW_RESULTS
};
const PICKER_SCAN: FixtureAxeRoute = {
  name: '227-constituencies-few-nominations',
  fixture: 'located',
  contentTestId: FEW_PICKER_LINE
};
const RANKING_SCAN: FixtureAxeRoute = {
  name: '227-ranking-range-labels',
  fixture: 'answered',
  contentTestId: RANGE_TOP
};

/** A fresh page in a context of its own, with the project's base URL and viewport. */
async function freshPage(browser: Browser, testInfo: TestInfo): Promise<Page> {
  const { baseURL, viewport } = testInfo.project.use;
  const context = await browser.newContext({ baseURL, viewport });
  return context.newPage();
}

/** Open the candidate list of the election `electionId` in the scope the page is located in. */
async function gotoCandidates(page: Page, electionId: string): Promise<void> {
  await page.goto(`/results/${electionId}/candidates${new URL(page.url()).search}`);
  await expect(page.getByTestId(testIds.voter.results.list)).toBeVisible();
  await expect(page.getByTestId(testIds.voter.results.candidateSection)).toBeVisible();
}

/** Walk the voter flow with every opinion question answered at its maximum, and open the candidate list of the election `electionId`. */
async function walkToResults(page: Page, electionId: string): Promise<void> {
  await walkUntilQuestionsIntro(page);
  await answerAndAdvanceToResults(page, 'max');
  await gotoCandidates(page, electionId);
}

/** Walk the voter flow from Home to the constituency picker and stop there. */
async function walkToConstituencies(page: Page): Promise<void> {
  const consentGrant = page.getByRole('dialog').getByRole('button', { name: /agree to share my data/i });
  await page.addLocatorHandler(consentGrant, async () => {
    await consentGrant.click();
  });
  await page.goto(buildRoute({ route: 'Home', locale: 'en' }));
  await walkVoterStages(page, ['constituencies']);
}

/** Pick the first constituency in each of the picker's comboboxes, without continuing. */
async function pickConstituencies(page: Page): Promise<void> {
  const comboboxes = page.getByTestId(testIds.voter.constituencies.list).getByRole('combobox');
  const count = await comboboxes.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    await comboboxes.nth(i).click();
    const listbox = page.getByRole('listbox');
    await expect(listbox).toBeVisible();
    await listbox.getByRole('option').first().click();
    await expect(listbox).toBeHidden();
  }
}

/** Leave the constituency picker and answer through to the candidate list of the election `electionId`. */
async function continueToResults(page: Page, electionId: string): Promise<void> {
  await walkVoterStages(page, ['questions-intro', 'category-intro', 'question']);
  await answerAndAdvanceToResults(page, 'max');
  await gotoCandidates(page, electionId);
}

/** Open the question `questionId` in the scope the page is located in. */
async function gotoQuestion(page: Page, questionId: string): Promise<void> {
  await page.goto(`/questions/${questionId}${new URL(page.url()).search}`);
  await expect(page.getByTestId(testIds.voter.questions.heading)).toBeVisible();
}

/** The score shown on the intermediate candidate's card, as a whole percentage. */
async function intermediateScore(page: Page): Promise<number> {
  const card = await createResultsPage(page).getEntityCard(INTERMEDIATE);
  const callout = card.getByTestId(testIds.voter.results.matchScore).first();
  await expect(callout).toHaveText(/\d+\s*%/);
  const text = (await callout.textContent()) ?? '';
  return Number((text.match(/(\d+)\s*%/) as RegExpMatchArray)[1]);
}

/** Reload the results and wait for the candidate list. */
async function reloadResults(page: Page): Promise<void> {
  await page.reload();
  await expect(page.getByTestId(testIds.voter.results.list)).toBeVisible();
  await expect(page.getByTestId(testIds.voter.results.candidateSection)).toBeVisible();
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

test.describe('227 throwaway: small ports on the base dataset', () => {
  let client: SupabaseAdminClient;
  let seededSettings: Record<string, unknown>;
  const questionIds: Record<string, string> = {};
  let regionalId: string;
  const seededCustomData: Record<string, Record<string, unknown>> = {};

  test.beforeAll(async () => {
    client = new SupabaseAdminClient();
    const settings = await client.getAppSettings();
    if (!settings) throw new Error('227 throwaway: the project has no settings row');
    seededSettings = settings;
    const elections = await client.findData('elections', { external_id: { $eq: REGIONAL } });
    const electionRows = elections.type === 'success' ? (elections.data ?? []) : [];
    if (electionRows.length !== 1) throw new Error(`227 throwaway: the election ${REGIONAL} was not found once`);
    regionalId = electionRows[0].id as string;
    for (const externalId of [INFO_QUESTION, RANKING_QUESTION]) {
      const found = await client.findData('questions', { external_id: { $eq: externalId } });
      const rows = found.type === 'success' ? (found.data ?? []) : [];
      if (rows.length !== 1) throw new Error(`227 throwaway: the question ${externalId} was not found once`);
      questionIds[externalId] = rows[0].id as string;
      seededCustomData[externalId] = (rows[0].custom_data as Record<string, unknown> | null) ?? {};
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

  test('1. nothing changes by default', async ({ page }) => {
    try {
      await walkToResults(page, regionalId);
      await expect(page.getByTestId(testIds.voter.results.list)).toBeVisible();
      await expect(page.getByTestId(FEW_RESULTS)).toHaveCount(0);
      const drawer = await openOpinions(page);
      await expect(drawer.getByTestId(COMPARE_TOP)).toHaveCount(0);
      await expect(drawer.getByTestId(COMPARE_BOTTOM)).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(drawer).toBeHidden();

      await gotoQuestion(page, questionIds[INFO_QUESTION]);
      const heading = page.getByTestId(testIds.voter.questions.heading);
      await expect(heading.getByTestId('category-tag')).toHaveText(/\d+\/\d+/);
      await expect(heading.getByTestId(NUMBER)).toHaveCount(0);
      const info = page.getByTestId(testIds.voter.questions.infoButton);
      await expandDisclosure(info);
      await expect(info).toContainText('[qu-opin-base-1-info]');
      await expect(page.getByTestId(ARGUMENTS)).toHaveCount(0);

      await gotoQuestion(page, questionIds[RANKING_QUESTION]);
      await expect(page.getByTestId(testIds.shared.ranking.list)).toBeVisible();
      await expect(page.getByTestId(RANGE_TOP)).toHaveCount(0);
      await expect(page.getByTestId(RANGE_BOTTOM)).toHaveCount(0);
    } finally {
      await restore();
    }
  });

  test('2. euclidean changes an intermediate score', async ({ page }, testInfo) => {
    try {
      await walkToResults(page, regionalId);
      const manhattan = await intermediateScore(page);
      expect(manhattan).toBeGreaterThan(0);
      expect(manhattan).toBeLessThan(100);

      await client.updateAppSettings({ matching: { distanceMetric: 'euclidean' } });
      await reloadResults(page);
      await expect.poll(() => intermediateScore(page)).not.toBe(manhattan);
      const euclidean = await intermediateScore(page);

      const scores = { candidate: 'Generic AA One', manhattan, euclidean };
      console.log(`227 throwaway scores: ${JSON.stringify(scores)}`);
      await testInfo.attach('scores.json', { body: JSON.stringify(scores, null, 2), contentType: 'application/json' });
    } finally {
      await restore();
    }
  });

  test('3. a stored directional metric falls back to manhattan', async ({ page }, testInfo) => {
    try {
      await client.updateAppSettings({ matching: { distanceMetric: 'directional' } });
      await walkToResults(page, regionalId);
      const directional = await intermediateScore(page);

      await client.replaceAppSettings(seededSettings);
      await reloadResults(page);
      const manhattan = await intermediateScore(page);
      expect(directional).toBe(manhattan);

      const scores = { candidate: 'Generic AA One', directional, manhattan };
      console.log(`227 throwaway scores: ${JSON.stringify(scores)}`);
      await testInfo.attach('scores.json', { body: JSON.stringify(scores, null, 2), contentType: 'application/json' });
    } finally {
      await restore();
    }
  });

  test('4. the results warn on the candidate tab only', async ({ page }, testInfo) => {
    try {
      await client.updateAppSettings({ elections: { fewNominationsWarning: { ...FEW, showIn: ['results'] } } });
      await walkToResults(page, regionalId);
      const warning = page.getByTestId(FEW_RESULTS);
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

  test('5. the constituency picker announces few candidates', async ({ page, browser }, testInfo) => {
    try {
      await client.updateAppSettings({ elections: { fewNominationsWarning: { ...FEW, showIn: ['picker'] } } });
      await walkToConstituencies(page);
      const region = page.getByTestId(FEW_PICKER);
      await expect(region).toHaveCount(1);
      await expect(region).toHaveAttribute('role', 'status');
      await expect(region.getByTestId(FEW_PICKER_LINE)).toHaveCount(0);
      await pickConstituencies(page);
      await expect(region.getByTestId(FEW_PICKER_LINE).first()).toBeVisible();
      await expect(region.getByTestId(FEW_PICKER_LINE).first()).toContainText(/candidates/i);
      await assertAxeScan(page, PICKER_SCAN, testInfo, PICKER_SCAN.name);
      await continueToResults(page, regionalId);
      await expect(page.getByTestId(testIds.voter.results.list)).toBeVisible();
      await expect(page.getByTestId(FEW_RESULTS)).toHaveCount(0);

      await client.updateAppSettings({ elections: { fewNominationsWarning: { ...FEW, showIn: [] } } });
      const second = await freshPage(browser, testInfo);
      try {
        await walkToConstituencies(second);
        await expect(second.getByTestId(testIds.voter.constituencies.list)).toBeVisible();
        await expect(second.getByTestId(FEW_PICKER)).toHaveCount(0);
        await pickConstituencies(second);
        await expect(second.getByTestId(FEW_PICKER)).toHaveCount(0);
        await expect(second.getByTestId(FEW_PICKER_LINE)).toHaveCount(0);
        await continueToResults(second, regionalId);
        await expect(second.getByTestId(testIds.voter.results.list)).toBeVisible();
        await expect(second.getByTestId(FEW_RESULTS)).toHaveCount(0);
      } finally {
        await second.context().close();
      }
    } finally {
      await restore();
    }
  });

  test('6. the question number follows the category tag', async ({ page }) => {
    try {
      await client.updateAppSettings({ questions: { showQuestionNumber: true } });
      await walkUntilQuestionsIntro(page);
      await gotoQuestion(page, questionIds[INFO_QUESTION]);
      const heading = page.getByTestId(testIds.voter.questions.heading);
      const tag = heading.getByTestId('category-tag');
      const number = heading.getByTestId(NUMBER);
      await expect(number).toHaveText(/^\d+\/\d+$/);
      await expect(tag).toBeVisible();
      await expect(tag).not.toHaveText(/\d+\/\d+/);
      expect(await precedes(tag, number)).toBe(true);
    } finally {
      await restore();
    }
  });

  test('7. pros and cons show in the basic info', async ({ page }) => {
    try {
      await client.updateAppSettings({
        questions: { showArgumentsInBasicInfo: true, interactiveInfo: { enabled: false } }
      });
      await writeCustomData(INFO_QUESTION, {
        arguments: {
          en: [
            { type: 'likertCons', arguments: [{ id: 't227-con-1', content: '[227-CON-1] A reason against.' }] },
            { type: 'likertPros', arguments: [{ id: 't227-pro-1', content: '[227-PRO-1] A reason for.' }] }
          ]
        }
      });
      await walkUntilQuestionsIntro(page);
      await gotoQuestion(page, questionIds[INFO_QUESTION]);
      const info = page.getByTestId(testIds.voter.questions.infoButton);
      await expandDisclosure(info);
      const args = info.getByTestId(ARGUMENTS);
      await expect(args).toBeVisible();
      const pros = args.getByTestId(`${testIds.voter.questions.argumentGroup}-likertPros`);
      const cons = args.getByTestId(`${testIds.voter.questions.argumentGroup}-likertCons`);
      await expect(pros).toContainText('[227-PRO-1]');
      await expect(cons).toContainText('[227-CON-1]');
      expect(await precedes(pros, cons)).toBe(true);
    } finally {
      await restore();
    }
  });

  test('8. range labels frame the ranking list', async ({ page }, testInfo) => {
    try {
      await writeCustomData(RANKING_QUESTION, {
        rangeLabels: { top: { en: LABEL_TOP }, bottom: { en: LABEL_BOTTOM } }
      });
      await walkToResults(page, regionalId);
      const drawer = await openOpinions(page);
      await expect(drawer.getByTestId(COMPARE_TOP)).toContainText(LABEL_TOP);
      await expect(drawer.getByTestId(COMPARE_BOTTOM)).toContainText(LABEL_BOTTOM);
      await page.keyboard.press('Escape');
      await expect(drawer).toBeHidden();

      await gotoQuestion(page, questionIds[RANKING_QUESTION]);
      const top = page.getByTestId(RANGE_TOP);
      const list = page.getByTestId(testIds.voter.questions.answerInput).getByTestId(testIds.shared.ranking.list);
      const bottom = page.getByTestId(RANGE_BOTTOM);
      await expect(top).toHaveText(LABEL_TOP);
      await expect(bottom).toHaveText(LABEL_BOTTOM);
      expect(await precedes(top, list)).toBe(true);
      expect(await precedes(list, bottom)).toBe(true);
      await assertAxeScan(page, RANKING_SCAN, testInfo, RANKING_SCAN.name);
    } finally {
      await restore();
    }
  });
});
