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
   * The id of that sentence, which a button disabled for want of a selection takes as its `disabledReasonId`.
   */
  countId?: string;
  /**
   * The `data-testid` of the group. The sentence has it with `-count`.
   */
  testId?: string;
  /**
   * The actions on the selected rows, and any field they read.
   */
  children: Snippet;
};
