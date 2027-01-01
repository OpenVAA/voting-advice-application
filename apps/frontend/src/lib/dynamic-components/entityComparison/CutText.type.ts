import type { Snippet } from 'svelte';

export type CutTextProps = {
  /**
   * The accessible name of the button that opens the whole text. It has to contain the text the button shows, `common.showMore`.
   */
  label: string;
  /**
   * Called when the user asks for the whole text.
   */
  onOpen: () => void;
  /**
   * The text.
   */
  children: Snippet;
};
