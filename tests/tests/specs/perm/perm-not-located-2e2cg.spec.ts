/**
 * Topology: 2 elections × 2 disjoint CGs × 2 COs each.
 *
 * What an address that needs the selection shows while the selection is not made, against the minimal 2E×2disjointCG×2CO dataset. The steps are shown at the asked address, and the asked view follows there:
 *   1. /results → both steps, then the results; the first step is in the server's response, and the choice outlives a reload without local storage
 *   2. /results?foo=bar → the same, the parameter kept
 *   3. /results?electionId=<uuid> → only the constituencies' step, the election kept for the visit
 *   4. ids that name nothing in the project → dropped, and the voter chooses and reaches /results
 *   5. /elections?next=<external> → the parameter leads nowhere, and the steps lead on to the questions
 *   6. a link to a candidate, with nothing chosen → a notice offers its constituency, which opens the candidate
 *   7. the same link with another constituency chosen → a notice offers to switch, or to stay in the results
 *
 * Rigidity contract: every assertion is HARD.
 */

import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { expectLandedOn, iterateSelectOptions, TIMEOUTS } from '../../helpers';
import { keptSelection } from '../../utils/keptSelection';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import type { Page } from '@playwright/test';

// Ensure unauthenticated voter context — no carryover from other chains.
test.use({ storageState: { cookies: [], origins: [] } });

/** Per-test budget: half the per-test ceiling, so 45 s locally and 90 s on GitHub Actions. */
const STEPS_TEST_MAX = TIMEOUTS.testMax / 2;

/** The results' address, in any locale, with or without a place within them. */
const RESULTS = /\/results(\/|\?|$)/;

/**
 * Pick the first option in every constituency `<Select>` rendered on the /constituencies page. ConstituencySelector renders one combobox per applicable-elections group (NOT a radiogroup) — iterate the combobox locator. Hoisted to module scope for playwright/no-conditional-in-test.
 */
async function fillAllConstituencies(page: Page): Promise<void> {
  const constituenciesList = page.getByTestId(testIds.voter.constituencies.list);
  await expect(constituenciesList).toBeVisible({ timeout: 10000 });
  await iterateSelectOptions(page, constituenciesList.getByRole('combobox'));
}

/**
 * Takes the steps of the selection shown in place of the results, and asserts that the address stays the results' meanwhile.
 * @param withElections - Whether the elections are still to be chosen.
 */
async function chooseInPlace(page: Page, { withElections = true } = {}): Promise<void> {
  if (withElections) {
    const electionsContinue = page.getByTestId(testIds.voter.elections.continue);
    await expect(electionsContinue).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await expect(page).toHaveURL(RESULTS);
    await electionsContinue.click();
  }
  await expect(page.getByTestId(testIds.voter.constituencies.list)).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await expect(page).toHaveURL(RESULTS);
  await fillAllConstituencies(page);
  await page.getByTestId(testIds.voter.constituencies.continue).click();
  await expect(page.getByTestId(testIds.voter.results.ingress)).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await expect(page).toHaveURL(RESULTS);
}

test.describe.configure({ mode: 'serial' });

test.describe('perm-not-located-2e2cg', () => {
  let adminClient: SupabaseAdminClient;
  let electionUuid: string | undefined;
  /** The results' address of a candidate nominated in `[CO1B] Region South` alone. */
  let candidateLink: string;
  /** The results' address with the first election and `[CO1A] Region North` chosen. */
  let otherConstituencyLink: string;

  /** The id of a row of the dataset. */
  async function idOf(collection: string, externalId: string): Promise<string> {
    const result = await adminClient.findData(collection, { externalId: { $eq: externalId } });
    const id = result.data?.[0]?.id as string | undefined;
    expect(id, `the dataset holds ${externalId}`).toBeTruthy();
    return id!;
  }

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
    const candidateId = await idOf('candidates', 'e2e-perm-notloc-ca-1-1b');
    candidateLink = `/results/${electionUuid}/candidates/candidate/${candidateId}`;
    const constituencyId = await idOf('constituencies', 'e2e-perm-notloc-co-1a');
    otherConstituencyLink = `/results?electionId=${electionUuid}&constituencyId=${constituencyId}`;
  });

  test('/results shows the steps of the selection in its place, and then itself', async ({ page }) => {
    test.setTimeout(STEPS_TEST_MAX);

    const response = await page.goto('/results');
    expect(response!.request().redirectedFrom(), 'the address is not left for a step').toBeNull();
    expect(await response!.text(), 'the step is in the first response').toContain(testIds.voter.elections.continue);
    await chooseInPlace(page);

    // The selection is kept in a session cookie, so a reload without local storage shows the results at once.
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.getByTestId(testIds.voter.results.ingress)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await expect(page).toHaveURL(RESULTS);
  });

  test('an unrelated parameter of the address is kept through the steps', async ({ page }) => {
    test.setTimeout(STEPS_TEST_MAX);

    await page.goto('/results?foo=bar');
    await chooseInPlace(page);
    await expect(page).toHaveURL(/\/results\b.*[&?]foo=bar/);
  });

  test('an election named by the address leaves only the constituencies to choose', async ({ page }) => {
    test.setTimeout(STEPS_TEST_MAX);

    await page.goto(`/results?electionId=${electionUuid}`);
    await expect(page.getByTestId(testIds.voter.constituencies.list)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await expect(page.getByTestId(testIds.voter.elections.list)).toHaveCount(0);
    await chooseInPlace(page, { withElections: false });
    // The election the link named is kept for the visit, and the address no longer names it.
    await expect(page).not.toHaveURL(/[&?]electionId/);
    expect((await keptSelection(page)).electionId).toEqual([electionUuid]);
  });

  test('unknown election and constituency ids are dropped, and the voter chooses and reaches the results', async ({
    page
  }) => {
    test.setTimeout(STEPS_TEST_MAX);

    const [unknownElection, unknownConstituency] = [randomUUID(), randomUUID()];
    // A link of an earlier election, whose ids the project does not hold.
    await page.goto(
      `/results/${unknownElection}/candidates?electionId=${unknownElection}&constituencyId=${unknownConstituency}`
    );
    await chooseInPlace(page);
    expect(page.url()).not.toContain(unknownElection);
    expect(page.url()).not.toContain(unknownConstituency);
    await page.getByTestId(testIds.voter.results.electionAccordion).getByRole('button').first().click();
    await expect(page.getByTestId(testIds.voter.results.list)).toBeVisible({ timeout: TIMEOUTS.slowPage });
  });

  test('a `next` parameter on a step leads nowhere', async ({ page }) => {
    test.setTimeout(STEPS_TEST_MAX);

    await page.goto(`/elections?next=${encodeURIComponent('https://evil.example/phish')}`);
    await page.getByTestId(testIds.voter.elections.continue).click();
    await expectLandedOn(page, /\/constituencies\b/);
    await fillAllConstituencies(page);
    await page.getByTestId(testIds.voter.constituencies.continue).click();
    await expectLandedOn(page, /^http:\/\/[^/]+(\/[a-z]{2})?\/questions\b/);
  });

  test('a link to a candidate, with nothing chosen, offers its constituency and opens it', async ({ page }) => {
    test.setTimeout(STEPS_TEST_MAX);

    await page.goto(candidateLink);
    const notice = page.getByTestId(testIds.voter.linkedEntity.notice);
    await expect(notice).toContainText('[CO1B] Region South', { timeout: TIMEOUTS.slowPage });
    await notice.getByTestId(testIds.voter.linkedEntity.choose).click();
    await expect(page.getByTestId(testIds.voter.results.entityDetails)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    expect((await keptSelection(page)).electionId).toEqual([electionUuid]);
  });

  test('a link to a candidate of another constituency offers to switch there or to stay', async ({ page }) => {
    test.setTimeout(STEPS_TEST_MAX);

    const notice = page.getByTestId(testIds.voter.linkedEntity.notice);
    const details = page.getByTestId(testIds.voter.results.entityDetails);
    await page.goto(otherConstituencyLink);
    await expect(page.getByTestId(testIds.voter.results.ingress)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    const kept = await keptSelection(page);

    await page.goto(candidateLink);
    await expect(notice).toContainText('[CO1A] Region North', { timeout: TIMEOUTS.slowPage });
    await notice.getByTestId(testIds.voter.linkedEntity.leave).click();
    await expect(notice).toHaveCount(0);
    await expect(page.getByTestId(testIds.voter.results.list)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await expect(details).toHaveCount(0);
    expect(await keptSelection(page)).toEqual(kept);

    await page.goto(candidateLink);
    await notice.getByTestId(testIds.voter.linkedEntity.choose).click({ timeout: TIMEOUTS.slowPage });
    await expect(details).toBeVisible({ timeout: TIMEOUTS.slowPage });
    expect((await keptSelection(page)).constituencyId).not.toEqual(kept.constituencyId);
  });
});
