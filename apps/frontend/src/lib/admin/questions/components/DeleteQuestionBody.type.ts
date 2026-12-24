import type { SvelteHTMLElements } from 'svelte/elements';

export type DeleteQuestionBodyProps = SvelteHTMLElements['div'] & {
  /**
   * How many candidates and parties have answered the question, or null when the counts could not be read.
   */
  counts: { candidates: number; organizations: number } | null;
  /**
   * Whether the question itself is a draft, so voters already do not see it.
   */
  isDraft: boolean;
  /**
   * The id of the sentence saying the counts could not be read.
   */
  reasonId: string;
  /**
   * Called by Unpublish instead.
   */
  onUnpublishInstead: () => void;
  /**
   * Whether the unpublish is in progress, which disables Unpublish instead. @default false
   */
  pending?: boolean;
  /**
   * Whether Unpublish instead is rendered here; `false` for a dialog that places it in its own action row. @default true
   */
  showUnpublishButton?: boolean;
};
