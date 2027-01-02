import type { SvelteHTMLElements } from 'svelte/elements';

export type WaitingProps = SvelteHTMLElements['div'] & {
  /**
   * Whether the area waits for its data.
   */
  waiting: boolean;
};
