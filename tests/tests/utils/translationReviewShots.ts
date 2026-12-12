/**
 * Screenshots for the native speakers' translation review, taken only when a run asks for them.
 *
 * A run asks by setting `PLAYWRIGHT_TRANSLATION_REVIEW_SHOTS`. Without it {@link captureForTranslationReview} does nothing, so a spec may call it beside its own steps without writing anything or changing what it asserts.
 */

import type { Page, TestInfo } from '@playwright/test';

/** Whether this run takes the review's screenshots: `PLAYWRIGHT_TRANSLATION_REVIEW_SHOTS` is set to a non-empty value. */
export const TRANSLATION_REVIEW_SHOTS_ENABLED = !!process.env.PLAYWRIGHT_TRANSLATION_REVIEW_SHOTS;

/** How long a screen may take to finish loading and animating before its screenshot, in milliseconds. */
const SETTLE_TIMEOUT = 15_000;

/**
 * Write a full-page screenshot of the page to the test's output directory, when the run takes the review's screenshots, and otherwise return at once. The screenshot waits until no loading indicator is shown and every finite animation, a view transition's among them, has ended, so that the reviewer sees the screen's text and not a cross-fade or a spinner.
 *
 * @param page - The page to capture.
 * @param testInfo - The running test, whose output directory receives the file.
 * @param name - The file's path under that directory without `.png`, such as `fi/01-login`.
 */
export async function captureForTranslationReview(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  if (!TRANSLATION_REVIEW_SHOTS_ENABLED) return;
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('[data-testid="loading-indicator"]')].every(
        (indicator) => indicator.getClientRects().length === 0
      ),
    undefined,
    { timeout: SETTLE_TIMEOUT }
  );
  await page.evaluate(
    (timeout) =>
      Promise.race([
        Promise.all(
          document
            .getAnimations()
            .filter((animation) => animation.effect?.getTiming().iterations !== Infinity)
            .map((animation) =>
              animation.finished.then(
                () => undefined,
                () => undefined
              )
            )
        ),
        new Promise((resolve) => setTimeout(resolve, timeout))
      ]),
    SETTLE_TIMEOUT
  );
  await page.screenshot({ path: testInfo.outputPath(`${name}.png`), fullPage: true, animations: 'disabled' });
}
