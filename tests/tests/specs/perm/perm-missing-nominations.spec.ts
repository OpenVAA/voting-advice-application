/**
 * Topology: 3 elections, 1 shared CG/CO, 1 candidate nominated in el-1 and el-3 only; el-2 has no nominations. el-1 has an info text.
 *
 * What it proves (see phase 227):
 * 1. The steps list of the intro names the election step. The election picker lists every election in data order, shows el-2 disabled with its "No candidates yet" note (the checkbox described by the note) and selects el-1 and el-3; axe finds no WCAG 2.1 AA violation on the picker; Continue reaches the questions with el-1 and el-3 and no missing-nominations modal.
 * 2. A deep link to the results that names el-1 and el-2 bypasses the picker and shows the missing-nominations modal's 'some' variant with el-2 "not available"; once it is closed, the results show el-1's name, info text and list with no election picker.
 * 3. With el-3's nominations unconfirmed, el-1 is the only election with nominations: the steps list of the intro names no election step, and Start goes past the election picker with `electionId` holding el-1 alone, no missing-nominations modal opens, and the results show el-1's name, info text and list with no election picker.
 * 4. With `elections.fewNominationsWarning: { thresholds: { candidate: 2 }, showIn: ['picker'] }`, el-1 and el-3 (one candidate each) carry the few-nominations warning on the election picker and el-2 does not; axe finds no WCAG 2.1 AA violation there.
 * 5. In a dark context at 320 px, that election picker and the results with el-1's name and info text each pass axe, do not scroll sideways and cut no text.
 *
 * 6. With `questions.resultsPreview.electionId` naming el-3, the results preview on a question lists el-3's match although el-1 is selected first: the drawer of its chip names el-3.
 *
 * Tests 3 to 6 change the shared dataset and restore it in `finally`; the file's tests run one after the other.
 *
 * Rigidity contract: every assertion is HARD — no expect.soft, no try/catch wrapping expect(), no .catch fallbacks.
 *
 * Navigation shape: test 1 walks the voter flow from the front page: Start, the intro, the election picker, then the single CG/CO, which the constituency step passes without a choice, to the first question. Test 2 opens the results directly with `electionId` and `constituencyId` in the URL, so neither picker runs. Test 3 walks to the first question and then opens the results with the selection the flow put in the URL. Test 4 walks to the picker. Test 5 does the same and then opens the results with el-1 alone in the URL. Test 6 opens the first question directly with el-1 and el-3 in the URL. The modal opens on the first entry to the `(located)` routes for a selection that lacks nominations.
 */

import { FIRST_QUESTION_ID } from '../../../../apps/frontend/src/lib/routes/route';
import { escapeRegExp } from '../../../../apps/frontend/src/lib/utils/regexp';
import { createPageGeometry } from '../../fixtures/shared/pageGeometry.fixture';
import { expect, test } from '../../fixtures/voter/views';
import { expectLandedOn } from '../../helpers';
import { assertAxeScan, assertDarkThemeApplied } from '../../utils/axeScan';
import { buildRoute } from '../../utils/buildRoute';
import { stepTexts } from '../../utils/frontPage';
import { localePath } from '../../utils/localePath';
import { messageOf } from '../../utils/messages';
import { attachFullPage } from '../../utils/pageScreenshot';
import { NARROW_PHONE, phoneUse } from '../../utils/phoneViewports';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import type { Page } from '@playwright/test';
import type { RawAxeRoute } from '../../utils/axeScan';

const P = 'e2e-perm-missnoms-';

/** The note of an election with no candidates, and the warning of one with few. */
const NO_CANDIDATES = messageOf('elections', 'noNominations.candidate');
const FEW_CANDIDATES = messageOf('elections', 'fewNominations.candidate');

/** What the missing-nominations modal says of an election with no nominations, as a pattern's source. */
const NOT_AVAILABLE = escapeRegExp(messageOf('results', 'missingNominations.noNominationsForElection'));

/** The step of the intro's list that names the election choice. */
const ELECTIONS_STEP = messageOf('dynamic', 'intro.list.elections');

const ELECTIONS_SCAN: RawAxeRoute = {
  name: 'perm-missing-nominations-elections',
  fixture: 'raw',
  routeId: 'Elections',
  contentTestId: testIds.voter.elections.optionUnavailable
};

const FEW_WARNING_SCAN: RawAxeRoute = {
  name: 'perm-missing-nominations-elections-few-candidates',
  fixture: 'raw',
  routeId: 'Elections',
  contentTestId: testIds.voter.elections.optionWarning
};

const NAMED_ELECTION_SCAN: RawAxeRoute = {
  name: 'perm-missing-nominations-results-one-election',
  fixture: 'raw',
  routeId: 'Results',
  contentTestId: testIds.voter.results.electionInfo
};

/** The id of the dataset's row of `collection` with the external id `${P}${suffix}`. */
async function idOf(client: SupabaseAdminClient, collection: string, suffix: string): Promise<string> {
  const result = await client.findData(collection, { externalId: { $eq: `${P}${suffix}` } });
  expect(result.type, `perm-missing-nominations requires ${P}${suffix} in ${collection}`).toBe('success');
  const id = result.data?.[0]?.id as string | undefined;
  expect(id, `perm-missing-nominations requires an id for ${P}${suffix}`).toBeTruthy();
  return id as string;
}

/** Assert that the results page names el-1, with its info text, in plain text and shows no election picker. */
async function expectFirstElectionNamed(page: Page): Promise<void> {
  await expect(page.getByTestId(testIds.voter.results.electionName)).toHaveText('[EL1] Election 1');
  await expect(page.getByTestId(testIds.voter.results.electionInfo)).toHaveText('About election 1.');
  await expect(page.getByTestId(testIds.voter.results.electionAccordion)).toHaveCount(0);
}

/** The `electionId` values of the page's URL, sorted: one value is written `electionId=`, several `electionId[i]=`. */
function electionIdsInUrl(url: string): Array<string> {
  return [...new URL(url).searchParams]
    .filter(([key]) => /^electionId(\[\d+\])?$/.test(key))
    .map(([, value]) => value)
    .sort();
}

test.describe('perm-missing-nominations', () => {
  test('the empty election is listed disabled with its note and Continue opens no modal', async ({
    page,
    voterHomePage
  }, testInfo) => {
    const client = new SupabaseAdminClient();
    const el1 = await idOf(client, 'elections', 'el-1');
    const el3 = await idOf(client, 'elections', 'el-3');

    await voterHomePage.goToPage('en');
    await page.getByTestId(testIds.voter.home.startButton).click();
    await expect(page.getByTestId(testIds.voter.intro.steps)).toBeVisible();
    expect(await stepTexts(page, testIds.voter.intro.steps)).toContain(ELECTIONS_STEP);
    await page.getByTestId(testIds.voter.intro.startButton).click();

    // The picker lists all three elections in data order.
    const selector = page.getByTestId(testIds.voter.elections.list);
    await expect(selector.getByTestId(testIds.voter.elections.label)).toHaveText([/\[EL1\]/, /\[EL2\]/, /\[EL3\]/]);
    const options = selector.getByTestId(testIds.voter.elections.option);

    // el-2 is disabled, unselected and described by its note; the others are selected.
    await expect(options.nth(1)).toBeDisabled();
    const note = selector.getByTestId(testIds.voter.elections.optionUnavailable);
    await expect(note).toHaveCount(1);
    await expect(note).toHaveText(NO_CANDIDATES);
    await expect(options.nth(1)).toHaveAccessibleDescription(NO_CANDIDATES);
    await expect(options.nth(1)).not.toBeChecked();
    await expect(options.nth(0)).toBeChecked();
    await expect(options.nth(2)).toBeChecked();

    await assertAxeScan(page, ELECTIONS_SCAN, testInfo, ELECTIONS_SCAN.name);

    await page.getByTestId(testIds.voter.elections.continue).click();
    await expectLandedOn(page, /\/questions/);
    // The heading renders once the nomination check has settled, which is when the modal would open.
    await expect(page.getByTestId(testIds.voter.questions.heading)).toBeVisible();
    await expect(page.getByTestId(testIds.voter.missingNominationsModal)).toHaveCount(0);
    expect(electionIdsInUrl(page.url())).toEqual([el1, el3].sort());
  });

  test('a deep link with the empty election shows the some-variant modal and no election tabs', async ({ page }) => {
    const client = new SupabaseAdminClient();
    const el1 = await idOf(client, 'elections', 'el-1');
    const el2 = await idOf(client, 'elections', 'el-2');
    const co = await idOf(client, 'constituencies', 'co-1a');

    const search = new URLSearchParams([
      ['electionId', el1],
      ['electionId', el2],
      ['constituencyId', co]
    ]);
    // reason: a deep link with runtime-discovered ids in the query, which bypasses both pickers on purpose.
    await page.goto(`${localePath('en')}${buildRoute({ route: 'Results', locale: 'en' })}?${search}`);

    // The 'some' variant: both elections listed, el-2 alone marked "not available".
    const modal = page.getByTestId(testIds.voter.missingNominationsModal);
    await expect(modal).toBeVisible();
    await expect(modal).toContainText(/\[EL1\]/);
    await expect(modal).toContainText(new RegExp(`\\[EL2\\][^[]*\\(${NOT_AVAILABLE}\\)`));
    await expect(modal).not.toContainText(new RegExp(`\\[EL1\\][^[]*${NOT_AVAILABLE}`));
    await expect(modal).not.toContainText(/\[EL3\]/);

    await modal.getByRole('button', { name: messageOf('common', 'continue') }).click();
    await expect(modal).toBeHidden();

    // The results fall back to el-1, the only selected election with nominations, without an election picker.
    await expect(page.getByTestId(testIds.voter.results.ingress)).toBeVisible();
    await expectFirstElectionNamed(page);
    await expect(page.getByTestId(testIds.voter.results.list)).toBeVisible();
    await expect(page.getByTestId(testIds.voter.results.card).first()).toBeVisible();
  });

  test('with one election nominated the election picker is skipped and the results name that election', async ({
    page,
    voterHomePage
  }) => {
    const client = new SupabaseAdminClient();
    const el1 = await idOf(client, 'elections', 'el-1');
    const el3 = await idOf(client, 'elections', 'el-3');
    const found = await client.findData('nominations', { election_id: { $eq: el3 } });
    expect(found.type).toBe('success');
    // Those under no other come first, since a nomination is confirmed only under a confirmed one.
    const el3Nominations = [...(found.data ?? [])]
      .sort((a, b) => Number(!!a.parent_nomination_id) - Number(!!b.parent_nomination_id))
      .map((row) => row.id as string);
    expect(el3Nominations.length).toBeGreaterThan(0);
    try {
      for (const id of el3Nominations) await client.update('nominations', id, { confirmed: false });

      await voterHomePage.goToPage('en');
      await page.getByTestId(testIds.voter.home.startButton).click();
      await expect(page.getByTestId(testIds.voter.intro.steps)).toBeVisible();
      const steps = await stepTexts(page, testIds.voter.intro.steps);
      expect(steps.length).toBeGreaterThan(0);
      expect(steps).not.toContain(ELECTIONS_STEP);
      await page.getByTestId(testIds.voter.intro.startButton).click();
      await expectLandedOn(page, /\/questions/);
      await expect(page.getByTestId(testIds.voter.questions.heading)).toBeVisible();
      await expect(page.getByTestId(testIds.voter.missingNominationsModal)).toHaveCount(0);
      const search = new URL(page.url()).searchParams;
      // One value is written `electionId=`, several `electionId[i]=`.
      expect([...search].filter(([key]) => key.startsWith('electionId'))).toEqual([['electionId', el1]]);

      // reason: the results under the selection the flow put in the URL.
      await page.goto(`${localePath('en')}${buildRoute({ route: 'Results', locale: 'en' })}?${search}`);
      await expect(page.getByTestId(testIds.voter.results.ingress)).toBeVisible();
      await expectFirstElectionNamed(page);
      await expect(page.getByTestId(testIds.voter.results.list)).toBeVisible();
      await expect(page.getByTestId(testIds.voter.missingNominationsModal)).toHaveCount(0);
    } finally {
      for (const id of el3Nominations) await client.update('nominations', id, { confirmed: true });
    }
  });

  test('the election picker warns of few candidates on the elections below the threshold', async ({
    page,
    voterHomePage
  }, testInfo) => {
    const client = new SupabaseAdminClient();
    const seeded = await client.requireAppSettings();
    try {
      await client.updateAppSettings({
        elections: { fewNominationsWarning: { thresholds: { candidate: 2 }, showIn: ['picker'] } }
      });

      await voterHomePage.goToPage('en');
      await page.getByTestId(testIds.voter.home.startButton).click();
      await page.getByTestId(testIds.voter.intro.startButton).click();

      const selector = page.getByTestId(testIds.voter.elections.list);
      const rows = selector.getByTestId(testIds.voter.elections.optionRow);
      const warnings = selector.getByTestId(testIds.voter.elections.optionWarning);
      await expect(selector.getByTestId(testIds.voter.elections.label)).toHaveText([/\[EL1\]/, /\[EL2\]/, /\[EL3\]/]);
      await expect(warnings).toHaveCount(2);
      for (const name of [/\[EL1\]/, /\[EL3\]/]) {
        const warning = rows.filter({ hasText: name }).getByTestId(testIds.voter.elections.optionWarning);
        await expect(warning).toHaveCount(1);
        await expect(warning).toContainText(FEW_CANDIDATES);
      }
      await expect(rows.filter({ hasText: /\[EL2\]/ }).getByTestId(testIds.voter.elections.optionWarning)).toHaveCount(
        0
      );

      // The checkboxes of el-1 and el-3 are described by their warnings.
      const options = selector.getByTestId(testIds.voter.elections.option);
      await expect(options.nth(0)).toHaveAccessibleDescription(FEW_CANDIDATES);
      await expect(options.nth(2)).toHaveAccessibleDescription(FEW_CANDIDATES);

      await assertAxeScan(page, FEW_WARNING_SCAN, testInfo, FEW_WARNING_SCAN.name);
    } finally {
      await client.replaceAppSettings(seeded);
    }
  });

  test('the results preview shows the matches of the election the setting names', async ({ page }) => {
    const client = new SupabaseAdminClient();
    const seeded = await client.requireAppSettings();
    const el1 = await idOf(client, 'elections', 'el-1');
    const el3 = await idOf(client, 'elections', 'el-3');
    const co = await idOf(client, 'constituencies', 'co-1a');
    try {
      await client.updateAppSettings({
        questions: { autoAdvance: false, resultsPreview: { enabled: true, initiallyOpen: false, electionId: el3 } }
      });

      const search = new URLSearchParams([
        ['electionId', el1],
        ['electionId', el3],
        ['constituencyId', co]
      ]);
      const question = buildRoute({ route: 'Question', locale: 'en', params: { questionId: FIRST_QUESTION_ID } });
      // reason: a deep link with runtime-discovered ids in the query, which puts el-1 before el-3 whatever their ids are.
      await page.goto(`${localePath('en')}${question}?${search}`);
      const option = page.getByTestId(testIds.voter.questions.answerOption).first();
      await option.click();
      await expect(option).toBeChecked();
      await page.getByTestId(testIds.voter.questions.previewToggle).click();

      // The one candidate is nominated in both elections, so the election its drawer names tells whose list this is.
      await page.getByTestId(testIds.voter.questions.previewChip).first().click();
      const drawer = page.getByTestId(testIds.voter.questions.previewDrawer);
      await expect(drawer).toBeVisible();
      await expect(drawer).toContainText('[EL3] Election 3');
      await expect(drawer).not.toContainText('[EL1]');
    } finally {
      await client.replaceAppSettings(seeded);
    }
  });

  test.describe('in a context created dark, on a phone 320 px wide', () => {
    test.use({ ...phoneUse(NARROW_PHONE), colorScheme: 'dark' });

    test('dark, 320 px: the election picker with its notes and the results with the name of one election pass axe and fit the screen', async ({
      page,
      voterHomePage
    }, testInfo) => {
      const client = new SupabaseAdminClient();
      const geometry = createPageGeometry(page);
      const seeded = await client.requireAppSettings();
      const el1 = await idOf(client, 'elections', 'el-1');
      const co = await idOf(client, 'constituencies', 'co-1a');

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
          elections: { fewNominationsWarning: { thresholds: { candidate: 2 }, showIn: ['picker'] } }
        });
        await voterHomePage.goToPage('en');
        await page.getByTestId(testIds.voter.home.startButton).click();
        await page.getByTestId(testIds.voter.intro.startButton).click();
        const selector = page.getByTestId(testIds.voter.elections.list);
        await expect(selector.getByTestId(testIds.voter.elections.optionWarning)).toHaveCount(2);
        await expect(selector.getByTestId(testIds.voter.elections.optionUnavailable)).toHaveCount(1);
        await scanAndMeasure(FEW_WARNING_SCAN);

        const search = new URLSearchParams([
          ['electionId', el1],
          ['constituencyId', co]
        ]);
        // reason: a deep link with runtime-discovered ids in the query, which bypasses both pickers on purpose.
        await page.goto(`${localePath('en')}${buildRoute({ route: 'Results', locale: 'en' })}?${search}`);
        await expectFirstElectionNamed(page);
        await expect(page.getByTestId(testIds.voter.results.card).first()).toBeVisible();
        await scanAndMeasure(NAMED_ELECTION_SCAN);
        await geometry.expectContentsWithinViewport(
          page.getByTestId(testIds.voter.results.listContainer),
          'the results list'
        );
      } finally {
        await client.replaceAppSettings(seeded);
      }
    });
  });
});
