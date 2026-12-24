/**
 * @file Measurements of an Admin App page's layout against the window, for the layout tests of `specs/admin/admin-access.spec.ts`.
 *
 * Surface:
 *  - `ADMIN_PAGE_TEST_IDS` — the test ids of the Admin page layout's content column and ingress.
 *  - `measureAdminPageLayout(page)` — the widths the layout tests compare, as {@link AdminPageLayout}.
 */

import type { Page } from '@playwright/test';

/** The test ids of the Admin page layout. */
export const ADMIN_PAGE_TEST_IDS = Object.freeze({
  content: 'admin-page-content',
  ingress: 'admin-page-ingress'
});

/** An Admin page's layout as measured, every width in CSS pixels; an element the page lacks measures 0. */
export interface AdminPageLayout {
  /** The document's client width. */
  readonly clientWidth: number;
  /** The document's scroll width. */
  readonly scrollWidth: number;
  readonly header: number;
  readonly main: number;
  /** The horizontal padding of the frame around the content column, `NaN` on a page without the column. */
  readonly padding: number;
  /** The root font size. */
  readonly rem: number;
  readonly content: number;
  readonly ingress: number;
  /** The width of the block holding the page's level-1 heading. */
  readonly title: number;
}

/**
 * Measure the page's layout against the window.
 *
 * @param page - A rendered Admin App page.
 */
export function measureAdminPageLayout(page: Page): Promise<AdminPageLayout> {
  return page.evaluate((testIds) => {
    const root = document.documentElement;
    const width = (element: Element | null | undefined) => element?.getBoundingClientRect().width ?? 0;
    const column = document.querySelector(`[data-testid="${testIds.content}"]`);
    const frame = column?.closest('main > div');
    const style = frame ? getComputedStyle(frame) : undefined;
    return {
      clientWidth: root.clientWidth,
      scrollWidth: root.scrollWidth,
      header: width(document.querySelector('header')),
      main: width(document.querySelector('main')),
      padding: style ? parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) : Number.NaN,
      rem: parseFloat(getComputedStyle(root).fontSize),
      content: width(column),
      ingress: width(document.querySelector(`[data-testid="${testIds.ingress}"]`)),
      title: width(document.querySelector('main h1')?.parentElement)
    };
  }, ADMIN_PAGE_TEST_IDS);
}
