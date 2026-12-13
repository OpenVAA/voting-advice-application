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
   * The URL of a page. When given, Previous and Next are links.
   */
  href?: (page: number) => string;
  /**
   * Called with the page to go to when Previous or Next is pressed. Used when `href` is not given, and then Previous and Next are buttons.
   */
  onPage?: (page: number) => void;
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
