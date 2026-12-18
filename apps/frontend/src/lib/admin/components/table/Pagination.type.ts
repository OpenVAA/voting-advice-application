import type { SvelteHTMLElements } from 'svelte/elements';

export type PaginationProps = SvelteHTMLElements['nav'] & {
  /**
   * The current page, counted from 1. It may lie past the last page, and then Previous still leads back.
   */
  page: number;
  /**
   * The number of pages.
   */
  pageCount: number;
  /**
   * The URL of a page, which Previous and Next link to.
   */
  href: (page: number) => string;
  /**
   * The `data-testid` of the `<nav>`.
   */
  navTestId?: string;
  /**
   * The `data-testid` of Previous.
   */
  previousTestId?: string;
  /**
   * The `data-testid` of Next.
   */
  nextTestId?: string;
};
