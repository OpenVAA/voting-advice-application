import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { IconName } from '#lib/components/icon/index.ts';
import type { ActionItem } from '../actionMenu';

/**
 * An action of the page beside its main ones.
 */
export type PageAction = ActionItem & {
  icon: IconName;
  /**
   * Whether the button shows its label, not the icon alone. @default false
   */
  showLabel?: boolean;
};

export type AdminPageProps = Omit<SvelteHTMLElements['div'], 'title' | 'children'> & {
  /**
   * The page's title, shown as its `h1` and registered as the document and route title.
   */
  title: string;
  /**
   * The icon before the title. `null` for none. @default the icon of the section the page's route belongs to
   */
  icon?: IconName | null;
  /**
   * The page above this one, as a link above the title. `null` for none. @default Home for a section's own page, the section for a page below it
   */
  back?: { href: string; label: string; testId?: string } | null;
  /**
   * Optional prose below the title, such as the page's description or introduction, shown at reading width.
   */
  ingress?: Snippet;
  /**
   * Optional main actions of the page, below its title.
   */
  actions?: Snippet;
  /**
   * Further actions of the page, after `actions`: buttons where the page is wide, else a “…” menu.
   */
  secondaryActions?: ReadonlyArray<PageAction>;
  /**
   * The page's content. An element marked `page-wide`, such as a table, spans the page; everything else keeps the reading width.
   */
  children?: Snippet;
};
