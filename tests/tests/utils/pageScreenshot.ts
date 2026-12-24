import { awaitAnimationsSettled } from './axeScan';
import type { Page, TestInfo } from '@playwright/test';

/**
 * Attach a full-page PNG of the page to the test, once its animations have ended, for a person to look at.
 *
 * @param page - The page to capture.
 * @param testInfo - The running test.
 * @param name - The attachment's name, without an extension.
 */
export async function attachFullPage(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  await awaitAnimationsSettled(page);
  await testInfo.attach(`${name}.png`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
}
