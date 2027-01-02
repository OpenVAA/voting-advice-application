/**
 * Topology: 2 elections × 2 disjoint CGs × 2 COs each.
 *
 * The 6 not-located-redirect contracts against the minimal 2E×2disjointCG×2CO dataset:
 *   1. /results → bounces twice → resumes /results
 *   2. /results?foo=bar → bounces twice → resumes /results?foo=bar
 *   3. /results?electionId=<uuid> → single-bounce → resumes /results, the election kept for the visit
 *   4. localStorage.clear() + reload → resumes /results
 *   5. external next= → whitelist rejects → lands on /(questions|results)
 *   6. ids that name nothing in the project → dropped, and the voter chooses and reaches /results
 *
 * Rigidity contract: every assertion is HARD.
 */

import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { expectLandedOn, iterateSelectOptions, settleNetworkIdle, TIMEOUTS } from '../../helpers';
import { keptSelection } from '../../utils/keptSelection';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import type { Page } from '@playwright/test';

// Ensure unauthenticated voter context — no carryover from other chains.
test.use({ storageState: { cookies: [], origins: [] } });

/** Per-test budget for the bounce tests: half the per-test ceiling, so 45 s locally and 90 s on GitHub Actions. */
const BOUNCE_TEST_MAX = TIMEOUTS.testMax / 2;

/**
 * Pick the first option in every constituency `<Select>` rendered on the /constituencies page. ConstituencySelector renders one combobox per applicable-elections group (NOT a radiogroup) — iterate the combobox locator. Hoisted to module scope for playwright/no-conditional-in-test.
 */
async function fillAllConstituencies(page: Page): Promise<void> {
  const constituenciesList = page.getByTestId(testIds.voter.constituencies.list);
  await expect(constituenciesList).toBeVisible({ timeout: 10000 });
  await iterateSelectOptions(page, constituenciesList.getByRole('combobox'));
}

test.describe.configure({ mode: 'serial' });

test.describe('perm-not-located-2e2cg', () => {
  let adminClient: SupabaseAdminClient;
  let electionUuid: string | undefined;

  test.beforeAll(async () => {
    adminClient = new SupabaseAdminClient();
    const electionResult = await adminClient.findData('elections', {
      externalId: { $eq: 'e2e-perm-notloc-el-1' }
    });
    expect(electionResult.type, 'perm-not-located-2e2cg requires e2e-perm-notloc-el-1 to be present in the seed').toBe(
      'success'
    );
    electionUuid = electionResult.data?.[0]?.id as string | undefined;
    expect(electionUuid, 'perm-not-located-2e2cg requires a discoverable EL-1 UUID').toBeTruthy();
  });

  test('direct /results with no election picked bounces twice and resumes /results', async ({ page }) => {
    test.setTimeout(BOUNCE_TEST_MAX);

    // reason: locale-less redirect-bounce probe — deliberately tests the deferred-target routing (asserts a bounce to /elections then /constituencies, NOT a clean /results load). A goToPage that asserts results visibility would defeat the bounce assertion; kept as a raw goto.
    await page.goto('/results');
    await settleNetworkIdle(page, { waitUntil: 'domcontentloaded' });

    // Belt-and-suspenders: clear any storage leakage from prior runs.
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });

    await expectLandedOn(page, /\/elections\b.*[&?]next=%2Fresults/);
    await page.getByTestId(testIds.voter.elections.continue).click();
    await expectLandedOn(page, /\/constituencies\b.*[&?]next=%2Fresults/);
    await fillAllConstituencies(page);
    await page.getByTestId(testIds.voter.constituencies.continue).click();
    await expectLandedOn(page, /\/results(\/|\?|$)/);
  });

  test('multi-bounce preserves arbitrary query params (foo=bar)', async ({ page }) => {
    test.setTimeout(BOUNCE_TEST_MAX);

    const deferredTarget = '/results?foo=bar';
    // reason: dynamic deferred-target redirect-bounce probe (freeform URL, asserts query-param preservation through the bounce) — not a named-ROUTE navigation; kept as a raw goto.
    await page.goto(deferredTarget);

    await expectLandedOn(page, /\/elections\b.*[&?]next=/);
    await page.getByTestId(testIds.voter.elections.continue).click();
    await expectLandedOn(page, /\/constituencies\b.*[&?]next=/);
    await fillAllConstituencies(page);
    await page.getByTestId(testIds.voter.constituencies.continue).click();
    await expectLandedOn(page, /\/results\b.*[&?]foo=bar/);
  });

  test('election pre-selected via URL bounces only to constituency selector', async ({ page }) => {
    test.setTimeout(BOUNCE_TEST_MAX);

    expect(electionUuid, 'electionUuid must be discovered in beforeAll').toBeTruthy();
    const deferredTarget = `/results?electionId=${electionUuid}`;
    // reason: dynamic deferred-target redirect-bounce probe (runtime-discovered electionUuid in the URL, asserts single-bounce-to-constituencies) — not a named-ROUTE navigation; kept as a raw goto.
    await page.goto(deferredTarget);

    // Single-bounce to constituencies — must NOT visit /elections.
    await expectLandedOn(page, /\/constituencies\b.*[&?]next=/);
    await expect(page).not.toHaveURL(/\/election(\/|\?|$)/);

    await fillAllConstituencies(page);
    await page.getByTestId(testIds.voter.constituencies.continue).click();
    await expectLandedOn(page, /\/results(\/|\?|$)/);
    // The election the link named is kept for the visit, and the address no longer names it.
    await expect(page).not.toHaveURL(/[&?]electionId/);
    expect((await keptSelection(page)).electionId).toEqual([electionUuid]);
  });

  test('unknown election and constituency ids are dropped, and the voter chooses and reaches the results', async ({
    page
  }) => {
    test.setTimeout(BOUNCE_TEST_MAX);

    const [unknownElection, unknownConstituency] = [randomUUID(), randomUUID()];
    // reason: a link of an earlier election, whose ids the project does not hold — not a named-ROUTE navigation; kept as a raw goto.
    await page.goto(
      `/results/${unknownElection}/candidates?electionId=${unknownElection}&constituencyId=${unknownConstituency}`
    );

    await expectLandedOn(page, /\/elections\b.*[&?]next=%2Fresults/);
    expect(page.url()).not.toContain(unknownElection);
    await page.getByTestId(testIds.voter.elections.continue).click();
    await expectLandedOn(page, /\/constituencies\b.*[&?]next=%2Fresults/);
    await fillAllConstituencies(page);
    await page.getByTestId(testIds.voter.constituencies.continue).click();
    await expectLandedOn(page, /\/results(\/|\?|$)/);
    expect(page.url()).not.toContain(unknownConstituency);
    await page.getByTestId(testIds.voter.results.electionAccordion).getByRole('button').first().click();
    await expect(page.getByTestId(testIds.voter.results.list)).toBeVisible({ timeout: TIMEOUTS.slowPage });
  });

  test('refresh after localStorage clear mid-session resumes deferred target', async ({ page }) => {
    test.setTimeout(BOUNCE_TEST_MAX);

    // Step 1: complete the selector chain.
    // reason: locale-less redirect-bounce probe (asserts bounce through /elections + /constituencies, then deferred-target resume after a mid-session storage clear) — not a clean named-page load; kept as a raw goto.
    await page.goto('/results');
    await expectLandedOn(page, /\/elections\b.*[&?]next=/);
    await page.getByTestId(testIds.voter.elections.continue).click();
    await expectLandedOn(page, /\/constituencies\b.*[&?]next=/);
    await fillAllConstituencies(page);
    await page.getByTestId(testIds.voter.constituencies.continue).click();
    await expectLandedOn(page, /\/results(\/|\?|$)/);
    const resumedUrl = page.url();

    // Step 2: simulate mid-session storage clear; URL params allow direct re-entry.
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();
    await expectLandedOn(page, new RegExp(resumedUrl.replace(/^https?:\/\/[^/]+/, '').replace(/[?].*$/, '')), {
      timeoutMs: 15000
    });
  });

  test('open-redirect attempt to external URL is rejected by whitelist (defense-in-depth)', async ({ page }) => {
    test.setTimeout(BOUNCE_TEST_MAX);

    const evilTarget = 'https://evil.example/phish';
    const encoded = encodeURIComponent(evilTarget);
    // reason: open-redirect-whitelist defense-in-depth probe — a freeform `/elections?next=<external-url>` URL testing that the whitelist rejects the evil target. Not a named-ROUTE navigation; kept as a raw goto.
    await page.goto(`/elections?next=${encoded}`);

    await page.getByTestId(testIds.voter.elections.continue).click();
    await expectLandedOn(
      page,
      new RegExp(`/constituencies\\?.*next=${encoded.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&')}`),
      { timeoutMs: 15000 }
    );

    await fillAllConstituencies(page);
    await page.getByTestId(testIds.voter.constituencies.continue).click();

    // Whitelist rejects external URL; voter lands on internal route (/(questions|results) — internal landing route).
    await expect(page).not.toHaveURL(/^https?:\/\/evil\.example/, { timeout: 10000 });
    await expectLandedOn(page, /\/(questions|results)/);
  });
});
