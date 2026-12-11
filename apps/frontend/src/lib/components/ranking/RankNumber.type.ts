import type { SvelteHTMLElements } from 'svelte/elements';

export type RankNumberProps = SvelteHTMLElements['span'] & {
  /**
   * The rank to show. Without it the cell is empty but keeps its width. @default undefined
   */
  rank?: number;
  /**
   * The largest rank in the column, which sets the cell's width.
   */
  max: number;
};
