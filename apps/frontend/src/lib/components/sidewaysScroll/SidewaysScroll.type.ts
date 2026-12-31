import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';

export type SidewaysScrollProps = SvelteHTMLElements['div'] & {
  /**
   * The name of the region the box becomes while it scrolls.
   */
  label: string;
  /**
   * The content, which may be wider than the box.
   */
  children: Snippet;
};
