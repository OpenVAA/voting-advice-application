/**
 * Screenshots for the native speakers' translation review, taken only when a run asks for them.
 *
 * A run asks by setting `PLAYWRIGHT_REVIEW_SHOTS`. Without it {@link captureForReview} does nothing, so a spec may call it beside its own steps without writing anything or changing what it asserts.
 */

import type { Page, TestInfo } from '@playwright/test';

/** Whether this run takes the review's screenshots: `PLAYWRIGHT_REVIEW_SHOTS` is set to a non-empty value. */
export const REVIEW_SHOTS_ENABLED = !!process.env.PLAYWRIGHT_REVIEW_SHOTS;

/**
 * Write a full-page screenshot of the page as it is now to the test's output directory, when the run takes the review's screenshots, and otherwise return at once.
 *
 * @param page - The page to capture.
 * @param testInfo - The running test, whose output directory receives the file.
 * @param name - The file's path under that directory without `.png`, such as `fi/01-login`.
 */
export async function captureForReview(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  if (!REVIEW_SHOTS_ENABLED) return;
  await page.screenshot({ path: testInfo.outputPath(`${name}.png`), fullPage: true });
}
