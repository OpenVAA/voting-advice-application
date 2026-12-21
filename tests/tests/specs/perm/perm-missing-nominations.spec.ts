/**
 * Topology: 3 elections, 1 shared CG/CO, 1 candidate nominated in el-1 and el-3 only; el-2 has no nominations.
 *
 * What it proves (see phase 227):
 * 1. The election picker lists every election in data order, shows el-2 disabled with its "No candidates yet" note (the checkbox described by the note) and selects el-1 and el-3; axe finds no WCAG 2.1 AA violation on the picker; Continue reaches the questions with el-1 and el-3 and no missing-nominations modal.
 * 2. A deep link to the results that names el-1 and el-2 bypasses the picker and shows the missing-nominations modal's 'some' variant with el-2 "not available"; once it is closed, the results show el-1's list with no election picker.
 *
 * Rigidity contract: every assertion is HARD — no expect.soft, no try/catch wrapping expect(), no .catch fallbacks.
 *
 * Navigation shape: test 1 walks the voter flow from the front page: Start, the intro, the election picker, then the single CG/CO, which the constituency step passes without a choice, to the first question. Test 2 opens the results directly with `electionId` and `constituencyId` in the URL, so neither picker runs. The modal opens on the first entry to the `(located)` routes for a selection that lacks nominations.
 */

import { expect, test } from '../../fixtures/voter/views';
import { expectLandedOn } from '../../helpers';
import { assertAxeScan } from '../../utils/axeScan';
import { buildRoute } from '../../utils/buildRoute';
import { localePath } from '../../utils/localePath';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import type { RawAxeRoute } from '../../utils/axeScan';

const P = 'e2e-perm-missnoms-';

const ELECTIONS_SCAN: RawAxeRoute = {
  name: 'perm-missing-nominations-elections',
  fixture: 'raw',
  routeId: 'Elections',
  contentTestId: testIds.voter.elections.optionUnavailable
};

/** The id of the dataset's row of `collection` with the external id `${P}${suffix}`. */
async function idOf(client: SupabaseAdminClient, collection: string, suffix: string): Promise<string> {
  const result = await client.findData(collection, { externalId: { $eq: `${P}${suffix}` } });
  expect(result.type, `perm-missing-nominations requires ${P}${suffix} in ${collection}`).toBe('success');
  const id = result.data?.[0]?.id as string | undefined;
  expect(id, `perm-missing-nominations requires an id for ${P}${suffix}`).toBeTruthy();
  return id as string;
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
    await page.getByTestId(testIds.voter.intro.startButton).click();

    // The picker lists all three elections in data order.
    const selector = page.getByTestId(testIds.voter.elections.list);
    await expect(selector.getByTestId(testIds.voter.elections.label)).toHaveText([/\[EL1\]/, /\[EL2\]/, /\[EL3\]/]);
    const options = selector.getByTestId(testIds.voter.elections.option);

    // el-2 is disabled, unselected and described by its note; the others are selected.
    await expect(options.nth(1)).toBeDisabled();
    const note = selector.getByTestId(testIds.voter.elections.optionUnavailable);
    await expect(note).toHaveCount(1);
    await expect(note).toHaveText('No candidates yet');
    await expect(options.nth(1)).toHaveAccessibleDescription('No candidates yet');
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
    await expect(modal).toContainText(/\[EL2\][^[]*\(not available\)/);
    await expect(modal).not.toContainText(/\[EL1\][^[]*not available/);
    await expect(modal).not.toContainText(/\[EL3\]/);

    await modal.getByRole('button', { name: 'Continue' }).click();
    await expect(modal).toBeHidden();

    // The results fall back to el-1, the only selected election with nominations, without an election picker.
    await expect(page.getByTestId(testIds.voter.results.ingress)).toBeVisible();
    await expect(page.getByTestId(testIds.voter.results.electionAccordion)).toHaveCount(0);
    await expect(page.getByTestId(testIds.voter.results.list)).toBeVisible();
    await expect(page.getByTestId(testIds.voter.results.card).first()).toBeVisible();
  });
});
