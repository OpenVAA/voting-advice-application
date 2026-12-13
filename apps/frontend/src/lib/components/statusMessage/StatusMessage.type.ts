import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';

export type StatusMessageProps = SvelteHTMLElements['div'] & {
  /**
   * Whether the message reports an error or a success, which sets its colour and emoji.
   */
  kind: 'error' | 'success';
  /**
   * Whether to show an inline version of the message. By default the message tries to center itself in the available area and displays a large emoji. @default false
   */
  inline?: boolean;
  /**
   * The message to display.
   */
  message: string;
  /**
   * Content shown below the message in the default, non-inline layout.
   */
  content?: Snippet;
};
