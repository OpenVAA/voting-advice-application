/**
 * @file voter-pageview-only.spec.ts.
 *
 * With `analytics.trackEvents` off the voter app sends nothing to the relay and shows no consent prompt, because there is nothing to consent to. The pageview is counted by the server as it answers the page request, so the browser has nothing to send.
 *
 * ## Dataset
 *
 * The base dataset, read only. Its stored settings hold no `analytics` member, so `trackEvents` takes the shipped default, off. The spec writes nothing to the database. It runs in its own leaf project on `data-setup-base`, which the first perm setup waits for, so no perm setup replaces the settings row while it runs.
 *
 * ## The journey
 *
 * A document load, two client navigations (to the front page's start and on to the first question), two more (an answer and a skip), and then, on the same document, the tab becoming hidden and page hide. Each of these is a point where the root layout would flush. After the last, `expectNoRelayRequest` asserts that no request reached the relay path.
 *
 * Rigidity contract (project E2E Hard Rule): every assertion is hard — no soft assertion, no try/catch around expect(), no .catch fallback.
 */

import { expect, test } from '@playwright/test';
import { RELAY_PATH } from '../../../../apps/frontend/src/lib/analytics/constants';
import {
  CONSENT_PROMPT,
  createRelayCapture,
  expectNoRelayRequest,
  GRANTED_BUTTON
} from '../../fixtures/shared/relayCapture.fixture';
import { TIMEOUTS } from '../../helpers';
import { testIds } from '../../utils/testIds';
import { navigateToFirstQuestion } from '../../utils/voterNavigation';
import type { Page } from '@playwright/test';

/** Assert that no consent prompt and no control that grants consent is on the page. */
async function expectNoConsentPrompt(page: Page): Promise<void> {
  await expect(page.getByRole('dialog', { name: CONSENT_PROMPT }), 'a consent prompt is shown').toHaveCount(0);
  await expect(
    page.getByRole('button', { name: GRANTED_BUTTON }),
    'a control that grants consent is shown'
  ).toHaveCount(0);
}

/**
 * Take an action that must change the URL, and wait until it has.
 * @param page - The page whose URL must change.
 * @param action - The action, for example a click.
 */
async function navigateBy(page: Page, action: () => Promise<void>): Promise<void> {
  const before = page.url();
  await action();
  await page.waitForURL((url) => url.toString() !== before, { timeout: TIMEOUTS.slowPage });
}

test.describe('with trackEvents off', () => {
  test('the browser sends nothing to the relay, and no consent prompt appears', async ({ context, page }) => {
    const capture = createRelayCapture(context);

    // The front page and the walk to the first question: a document load and client navigations, each a flush point.
    await navigateToFirstQuestion(page);
    await expectNoConsentPrompt(page);

    // Answer the question; a single-choice answer moves on to the next page by itself.
    await navigateBy(page, () => page.getByTestId(testIds.voter.questions.answerOption).last().click());
    await expectNoConsentPrompt(page);

    // One page more, by skipping its question.
    await navigateBy(page, () => page.getByTestId(testIds.voter.questions.nextButton).click());
    await expectNoConsentPrompt(page);

    // The page has hydrated (its controls navigated), so the tab becoming hidden and page hide reach the layout.
    await expectNoRelayRequest(page, capture, `a request reached the relay path ${RELAY_PATH} with trackEvents off`);
  });
});
