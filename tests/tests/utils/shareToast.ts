/**
 * @file The visible toast `ShareAction` shows under the share button, marked `data-share-toast` while it is shown. Its text is announced by a separate live region, `header-share-status`.
 */

import type { Page } from '@playwright/test';

/**
 * Whether the share toast is what is painted, and so not covered, just inside the middle of its bottom edge.
 *
 * @param page - The page to read.
 * @returns `undefined` while no toast is shown.
 */
export async function shareToastOnTop(page: Page): Promise<boolean | undefined> {
  return page.evaluate(() => {
    const toast = document.querySelector('[data-share-toast]');
    if (!toast) return undefined;
    const { left, width, bottom } = toast.getBoundingClientRect();
    return document.elementFromPoint(left + width / 2, bottom - 2) === toast;
  });
}
