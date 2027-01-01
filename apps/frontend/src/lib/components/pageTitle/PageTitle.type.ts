import type { SvelteHTMLElements } from 'svelte/elements';
import type { IconName } from '#lib/components/icon/index.ts';

export type PageTitleProps = Omit<SvelteHTMLElements['h1'], 'title' | 'children'> & {
  /**
   * The page's title.
   */
  title: string;
  /**
   * The icon of the page's section, drawn before the title.
   */
  icon?: IconName | null;
};
