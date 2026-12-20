import type { AnyQuestionVariant } from '@openvaa/data';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { AnswerState, QuestionWeightState } from '#lib/contexts/voter/index.ts';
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
   * An optional `AnswerStore` with the Voter's answers to the questions.
   */
  answers?: AnswerState;
  /**
   * The voter's optional question weights. A question's weight is shown under its heading when weights are enabled and the weight is not the default.
   */
  questionWeights?: QuestionWeightState;
};
