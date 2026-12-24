import { expect } from '@playwright/test';
import { TIMEOUTS } from '../helpers';
import type { Page } from '@playwright/test';

/**
 * Wait until the document says it is in a locale other than the base one: its root element's `lang` equals the locale. For the base locale, `en`, the step waits for nothing, so a step opened in it behaves as one that takes no locale, including against a deployed instance whose base locale may be another.
 *
 * @param page - The page that was opened.
 * @param locale - The locale the page was opened in.
 */
export async function expectDocumentLocale(page: Page, locale: string): Promise<void> {
  if (locale === 'en') return;
  await expect.poll(() => page.evaluate(() => document.documentElement.lang), { timeout: TIMEOUTS.page }).toBe(locale);
}
