import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { IconName } from '#lib/components/icon/index.ts';

export type EmptyStateProps = Omit<SvelteHTMLElements['div'], 'children' | 'role'> & {
  /**
   * The sentence saying the list is empty or that nothing matched.
   */
  message: string;
  /**
   * An icon shown above the message.
   */
  icon?: IconName;
  /**
   * One action below the message, usually a `Button`.
   */
  action?: Snippet;
};
