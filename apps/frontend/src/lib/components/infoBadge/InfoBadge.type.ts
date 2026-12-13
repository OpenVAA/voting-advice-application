import type { SvelteHTMLElements } from 'svelte/elements';

export type InfoBadgeProps = SvelteHTMLElements['span'] & {
  /**
   * Text to be displayed in the badge
   */
  text: string | number;
};
