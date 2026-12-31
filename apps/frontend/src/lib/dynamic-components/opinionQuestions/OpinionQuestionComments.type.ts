import type { AnyQuestionVariant } from '@openvaa/data';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { Answerer } from '#lib/components/questions/index.ts';

export type OpinionQuestionCommentsProps = Omit<SvelteHTMLElements['div'], 'children'> & {
  /**
   * The comments, each with whose it is.
   */
  comments: Array<{ answerer: Answerer; text: string }>;
  /**
   * The question the comments are on.
   */
  question: AnyQuestionVariant;
  /**
   * Bindable. Whether the comments are shown. @default false
   */
  open?: boolean;
};
