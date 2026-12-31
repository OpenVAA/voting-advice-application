import type { QuestionWeightOption } from '@openvaa/app-shared';
import type { AnyQuestionVariant } from '@openvaa/data';

export type OpinionQuestionToolsProps = {
  /**
   * The question the controls are for.
   */
  question: AnyQuestionVariant;
  /**
   * `'compact'` is a row of small buttons. `'open'` has the importance of an open question above its three buttons.
   */
  variant: 'compact' | 'open';
  /**
   * The question's weight.
   */
  weight: number;
  /**
   * The weights the user can give the question.
   */
  weightOptions: ReadonlyArray<QuestionWeightOption>;
  /**
   * Whether the user can choose the weight.
   */
  hasWeight: boolean;
  /**
   * Whether there is something to delete.
   */
  canDelete: boolean;
  /**
   * Called when the user wants to read more. Without it there is no button for that. @default undefined
   */
  onInfo?: () => void;
  /**
   * Called with the weight the user picks.
   */
  onWeight?: (weight: number) => void;
  /**
   * Called when the user deletes their answer.
   */
  onDelete: () => void;
  /**
   * Called when the user is done with editing, in the `'open'` variant.
   */
  onDone: () => void;
};
