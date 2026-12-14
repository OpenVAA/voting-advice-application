import type { SvelteHTMLElements } from 'svelte/elements';
import type { SemanticChange } from '../semanticDiff';

export type SemanticChangesProps = SvelteHTMLElements['ul'] & {
  /**
   * The changes that alter what a question's stored answers mean, in the order they are listed.
   */
  changes: ReadonlyArray<SemanticChange>;
};
