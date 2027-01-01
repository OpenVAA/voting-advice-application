import type { MaybeWrappedEntity } from '@openvaa/core';
import type { AnyEntityVariant, AnyQuestionVariant } from '@openvaa/data';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { AnswerState, PinnedQuestionState, QuestionWeightState } from '#lib/contexts/voter/index.ts';

export type OpinionQuestionListProps = Omit<SvelteHTMLElements['div'], 'children'> & {
  /**
   * The opinion questions, in the order to show them.
   */
  questions: Array<AnyQuestionVariant>;
  /**
   * The entities whose answers to show with the user's, each possibly wrapped. @default []
   */
  entities?: Array<MaybeWrappedEntity<AnyEntityVariant>>;
  /**
   * The user's own answers. Without them, only the entities' answers are shown and nothing can be edited. @default undefined
   */
  answers?: AnswerState;
  /**
   * The user's question weights. @default undefined
   */
  questionWeights?: QuestionWeightState;
  /**
   * The user's pinned questions, which stand first. Without them, or with pinning off, no question can be pinned. @default undefined
   */
  pinnedQuestions?: PinnedQuestionState;
  /**
   * `'default'` opens one question at a time for editing. `'compact'` has all of them open. @default 'default'
   */
  variant?: 'default' | 'compact';
  /**
   * Whether the user can edit their answers and weights here. @default false
   */
  editable?: boolean;
  /**
   * How the questions show their categories. `'none'` leaves them out. With `'headings'` the questions stand under the names of their categories, which fold them, and the pinned ones, which stand before them, have the tags of theirs. With `'tags'` each question has the tag of its category, for an order that goes across them. @default 'none'
   */
  categories?: 'none' | 'headings' | 'tags';
};
