import type { SvelteHTMLElements } from 'svelte/elements';

export type MarkdownProps = SvelteHTMLElements['div'] & {
  /**
   * The Markdown text to render. Nothing is rendered inside the `div` when it is missing or empty.
   */
  text?: string;
};
