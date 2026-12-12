import type { SvelteHTMLElements } from 'svelte/elements';

export type AdminPagerProps = SvelteHTMLElements['nav'] & {
  /** The current page, counted from 1. */
  page: number;
  /** The number of pages. */
  pageCount: number;
  /** The address of a page of the list. */
  href: (page: number) => string;
  /** The prefix of the test ids: the pager carries it with `-pager`, its links with `-previous` and `-next`. */
  testIdPrefix: string;
};
