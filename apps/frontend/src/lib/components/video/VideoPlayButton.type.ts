import type { SvelteHTMLElements } from 'svelte/elements';

export type VideoPlayButtonProps = SvelteHTMLElements['button'] & {
  /**
   * The button's accessible name and tooltip, such as "Play video".
   */
  text: string;
  /**
   * Called when the button is pressed.
   */
  onclick: () => void;
};
