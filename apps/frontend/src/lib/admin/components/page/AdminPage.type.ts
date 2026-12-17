import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';

/**
 * The attributes are those `MainContent` takes for its outer element, which it types as a `main` element's.
 */
export type AdminPageProps = SvelteHTMLElements['main'] & {
  /**
   * The page's title, shown as its `h1` unless `heading` replaces it, and registered as the document and route title.
   */
  title: string;
  /**
   * Optional prose below the title, such as the page's description or introduction, shown at reading width.
   */
  ingress?: Snippet;
  /**
   * Optional content for the title block, replacing the default `h1`. The block then has no width cap, so a heading with title actions keeps its room.
   */
  heading?: Snippet;
  /**
   * Optional primary actions shown at the bottom of the page.
   */
  primaryActions?: Snippet;
  /**
   * The page's content, in a column as wide as the page.
   */
  children?: Snippet;
};
