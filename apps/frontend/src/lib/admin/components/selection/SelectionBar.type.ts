import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';

export type SelectionBarProps = Omit<SvelteHTMLElements['div'], 'children' | 'role' | 'aria-label'> & {
  /**
   * The accessible name of the group of actions.
   */
  label: string;
  /**
   * The sentence that says how many rows are selected.
   */
  count: string;
  /**
   * Called to clear the selection. Without it, the bar has no button for it.
   */
  onClear?: () => void;
  /**
   * The `data-testid` of the group. The sentence has it with `-count` and the button that clears with `-clear`.
   */
  testId?: string;
  /**
   * The actions on the selected rows, and any field they read.
   */
  children: Snippet;
};
