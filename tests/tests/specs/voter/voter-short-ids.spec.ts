/**
 * voter-short-ids: the Voter App's addresses hold short ids, and are read back as a person types them. Read-only on the base dataset.
 */

import { expect, test } from '../../fixtures/voter/views';
import { answerAndAdvanceToResults, walkUntilQuestionsIntro } from '../../fixtures/voter/voter-journey.fixture';
import { TIMEOUTS } from '../../helpers';
import { idOfAddress, lastSegment } from '../../utils/addressId';
import { testIds } from '../../utils/testIds';
import type { Locator, Page } from '@playwright/test';

const SHORT_ID = /^[1-9b-hj-km-np-tv-z]{3,6}$/;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-/i;

/** The address with its last segment replaced. */
function endingIn(url: string, segment: string): string {
  const address = new URL(url);
  address.pathname = address.pathname.replace(/[^/]+$/, segment);
  return address.href;
}

/** The same short id with its first two characters swapped or, when they are alike, its last character changed: what the check character refuses. */
function mistyped(shortId: string): string {
  const [first, second, ...rest] = shortId;
  if (first !== second) return [second, first, ...rest].join('');
  return `${shortId.slice(0, -1)}${shortId.endsWith('z') ? 'y' : 'z'}`;
}

/** The name of the entity whose details are open. */
function detailsHeading(page: Page): Locator {
  return page.getByTestId(testIds.voter.results.entityDetails).getByRole('heading').first();
}

/** Opens an address in a tab that has read nothing yet. */
async function openAfresh(page: Page, url: string): Promise<Page> {
  const tab = await page.context().newPage();
  await tab.goto(url);
  return tab;
}

test('an entity is opened at an address of short ids, which a new tab reads', async ({ page, resultsPage }) => {
  test.setTimeout(TIMEOUTS.testMax);
  await walkUntilQuestionsIntro(page);
  await answerAndAdvanceToResults(page, 'max');
  await resultsPage.openEntityDetailsForCard(() => 0, { timeout: TIMEOUTS.slowPage });
  const name = (await detailsHeading(page).textContent())!.trim();

  const url = page.url();
  expect(url).not.toMatch(UUID);
  expect(lastSegment(url)).toMatch(SHORT_ID);
  expect(new URL(url).searchParams.get('nominationId')).toMatch(SHORT_ID);

  const id = await idOfAddress(page);
  expect(id).toMatch(UUID);
  for (const typed of [url, endingIn(url, lastSegment(url).toUpperCase()), endingIn(url, id)]) {
    const tab = await openAfresh(page, typed);
    await expect(detailsHeading(tab), typed).toHaveText(name, { timeout: TIMEOUTS.slowPage });
    await tab.close();
  }
});

test('a question is opened by its short id, and a mistyped one is not found', async ({ page }) => {
  test.setTimeout(TIMEOUTS.testMax);
  await walkUntilQuestionsIntro(page);
  await page.goto('/questions/__first__');
  const heading = page.getByTestId(testIds.voter.questions.heading);
  await expect(heading).toBeVisible({ timeout: TIMEOUTS.slowPage });
  const first = (await heading.textContent())!;
  await page.getByTestId(testIds.voter.questions.nextButton).click();
  await expect(heading).not.toHaveText(first, { timeout: TIMEOUTS.slowPage });
  await expect(page).toHaveURL((url) => SHORT_ID.test(lastSegment(url.href)), { timeout: TIMEOUTS.slowPage });
  const url = page.url();
  const text = (await heading.textContent())!;

  const tab = await openAfresh(page, url);
  await expect(tab.getByTestId(testIds.voter.questions.heading)).toHaveText(text, { timeout: TIMEOUTS.slowPage });

  await tab.goto(endingIn(url, mistyped(lastSegment(url))));
  await expect(tab.getByTestId(testIds.voter.questions.heading)).toHaveCount(0);
  await expect(tab.getByTestId(testIds.shared.support.errorPage)).toBeVisible({ timeout: TIMEOUTS.slowPage });
});
