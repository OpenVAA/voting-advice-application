import type { SvelteHTMLElements } from 'svelte/elements';
import type { AnswerTotal } from '#lib/api/adminWriter.ts';
import type { SemanticChange, WordingField } from '../semanticDiff';

export type SemanticChangesProps = SvelteHTMLElements['ul'] & {
  /**
   * The changes that alter what a question's stored answers mean, in the order they are listed.
   */
  changes: ReadonlyArray<SemanticChange>;
  /**
   * The reworded texts of the question, listed before the changes.
   *
   * @defaultValue []
   */
  wording?: ReadonlyArray<WordingField>;
  /**
   * The question's answer counts, stated in a paragraph before the list; `null` when they could not be read. Without it no paragraph is shown.
   */
  counts?: AnswerTotal | null;
  /**
   * How many questions the change goes to, which `counts` are of together.
   *
   * @defaultValue 1
   */
  questions?: number;
  /**
   * The sentence that introduces the list, shown after the counts paragraph. Without it no paragraph is shown.
   */
  intro?: string;
};
