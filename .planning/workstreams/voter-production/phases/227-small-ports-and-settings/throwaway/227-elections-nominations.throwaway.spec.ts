/**
 * @file 227-elections-nominations.throwaway.spec.ts — a throwaway browser proof of the election picker's nomination awareness, run once on the `perm-missing-nominations` dataset and parked for Phase 229 to adopt or discard.
 *
 * Runs under `perm-missing-nominations` through an uncommitted widening of that project's `specMatch`, with `workers: 1` on its chain entry: this file and `perm-missing-nominations.spec.ts` share the project's settings row and nominations. Each test restores what it wrote in `finally`. Each test has a fresh browser context.
 *
 * The dataset has three elections over one CG/CO and one candidate of one party, nominated in el-1 and el-3; el-2 has no nominations. Each election has a single constituency, so its constituency is known on the picker.
 *
 * What it proves:
 * 1. With el-3's nominations unconfirmed, el-1 is the only election with nominations: Start goes past the election picker with `electionId` holding el-1 alone, no missing-nominations modal opens, and the results show el-1's list with no election picker.
 * 2. With `elections.fewNominationsWarning: { thresholds: { candidate: 2 }, showIn: ['picker'] }`, el-1 and el-3 (one candidate each) carry the few-candidates warning on the election picker and el-2 does not; axe finds no WCAG 2.1 AA violation there.
 *
 * Rigidity contract: every assertion is HARD.
 */

import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '../../fixtures/voter/views';
import { expectLandedOn } from '../../helpers';
import { assertAxeGates, awaitAnimationsSettled, WCAG_TAGS } from '../../utils/axeScan';
import { buildRoute } from '../../utils/buildRoute';
import { localePath } from '../../utils/localePath';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';

const P = 'e2e-perm-missnoms-';
const ROW = 'election-selector-option-row';
const FEW_WARNING = 'election-selector-option-few-warning';

/** The id of the dataset's row of `collection` with the external id `${P}${suffix}`. */
async function idOf(client: SupabaseAdminClient, collection: string, suffix: string): Promise<string> {
  const result = await client.findData(collection, { externalId: { $eq: `${P}${suffix}` } });
  expect(result.type).toBe('success');
  const id = result.data?.[0]?.id as string | undefined;
  expect(id, `227 throwaway: no id for ${P}${suffix}`).toBeTruthy();
  return id as string;
}

test.describe('227 throwaway: elections with nominations', () => {
  test('227 throwaway: with one election nominated the election picker is skipped', async ({ page, voterHomePage }) => {
    const client = new SupabaseAdminClient();
    const el1 = await idOf(client, 'elections', 'el-1');
    const el3 = await idOf(client, 'elections', 'el-3');
    const found = await client.findData('nominations', { election_id: { $eq: el3 } });
    expect(found.type).toBe('success');
    const el3Nominations = (found.data ?? []).map((row) => row.id as string);
    expect(el3Nominations.length).toBeGreaterThan(0);
    try {
      for (const id of el3Nominations) await client.update('nominations', id, { confirmed: false });

      await voterHomePage.goToPage('en');
      await page.getByTestId(testIds.voter.home.startButton).click();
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
      await expect(page.getByTestId(testIds.voter.results.electionAccordion)).toHaveCount(0);
      await expect(page.getByTestId(testIds.voter.results.list)).toBeVisible();
      await expect(page.getByTestId(testIds.voter.missingNominationsModal)).toHaveCount(0);
    } finally {
      for (const id of el3Nominations) await client.update('nominations', id, { confirmed: true });
    }
  });

  test('227 throwaway: the election picker shows the few-candidates note', async ({
    page,
    voterHomePage
  }, testInfo) => {
    const client = new SupabaseAdminClient();
    const seeded = (await client.getAppSettings()) as Record<string, unknown>;
    expect(seeded, '227 throwaway: the project has no settings row').toBeTruthy();
    try {
      await client.updateAppSettings({
        elections: { fewNominationsWarning: { thresholds: { candidate: 2 }, showIn: ['picker'] } }
      });

      await voterHomePage.goToPage('en');
      await page.getByTestId(testIds.voter.home.startButton).click();
      await page.getByTestId(testIds.voter.intro.startButton).click();

      const selector = page.getByTestId(testIds.voter.elections.list);
      await expect(selector.getByTestId(testIds.voter.elections.label)).toHaveText([/\[EL1\]/, /\[EL2\]/, /\[EL3\]/]);
      await expect(selector.getByTestId(FEW_WARNING)).toHaveCount(2);
      for (const name of [/\[EL1\]/, /\[EL3\]/]) {
        const warning = selector.getByTestId(ROW).filter({ hasText: name }).getByTestId(FEW_WARNING);
        await expect(warning).toHaveCount(1);
        await expect(warning).toContainText('Only a few candidates are standing.');
      }
      await expect(
        selector
          .getByTestId(ROW)
          .filter({ hasText: /\[EL2\]/ })
          .getByTestId(FEW_WARNING)
      ).toHaveCount(0);

      // The checkboxes of el-1 and el-3 are described by their warnings.
      const options = selector.getByTestId(testIds.voter.elections.option);
      await expect(options.nth(0)).toHaveAccessibleDescription('Only a few candidates are standing.');
      await expect(options.nth(2)).toHaveAccessibleDescription('Only a few candidates are standing.');

      await awaitAnimationsSettled(page);
      const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      await assertAxeGates(results, testInfo, '227-elections-few-warning');
    } finally {
      await client.replaceAppSettings(seeded);
    }
  });
});
