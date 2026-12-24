import type { SvelteHTMLElements } from 'svelte/elements';

export type TextDividerProps = SvelteHTMLElements['div'] & {
  /**
   * The text shown between the two lines.
   */
  text: string;
};
