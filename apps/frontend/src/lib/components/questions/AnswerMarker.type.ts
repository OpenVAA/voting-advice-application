import type { SvelteHTMLElements } from 'svelte/elements';
import type { Answerer } from './answerer';

export type AnswerMarkerProps = SvelteHTMLElements['span'] & {
  /**
   * Whose answer the marker stands for.
   */
  answerer: Answerer;
};
