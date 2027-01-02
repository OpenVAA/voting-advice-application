import type { AnyQuestionVariant } from '@openvaa/data';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { AnswerState, PinnedQuestionState, QuestionWeightState } from '#lib/contexts/voter/index.ts';
import type { QuestionOrder } from '#lib/utils/questions/index.ts';
import type { EntityDetailsProps } from './EntityDetails.type';

export type EntityOpinionsProps = SvelteHTMLElements['div'] & {
  /**
   * A possibly wrapped entity, e.g. a candidate or a party, or its `Match`.
   */
  entity: EntityDetailsProps['entity'];
  /**
   * An array of `opinion` questions.
   */
  questions: Array<AnyQuestionVariant>;
  /**
   * An optional `AnswerState` with the Voter's answers to the questions.
   */
  answers?: AnswerState;
  /**
   * The voter's optional question weights. A question's weight is shown when weights are enabled and the weight is not the default.
   */
  questionWeights?: QuestionWeightState;
  /**
   * The voter's optional pinned questions, which stand first.
   */
  pinnedQuestions?: PinnedQuestionState;
  /**
   * Whether the voter can change their answers and weights here. @default false
   */
  editable?: boolean;
  /**
   * The order the voter has picked for the questions. @default 'category'
   */
  pickedOrder?: QuestionOrder;
  /**
   * Callback for when the voter chooses an order.
   */
  onOrder?: (order: QuestionOrder) => void;
};
