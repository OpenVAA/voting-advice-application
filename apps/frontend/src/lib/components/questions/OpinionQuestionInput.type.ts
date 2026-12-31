import type { Answer, AnyQuestionVariant } from '@openvaa/data';
import type { QuestionInputProps } from '../input';
import type { Answerer } from './answerer';

/**
 * Someone's answer to compare with the voter's.
 */
export type AnswerComparison = Answerer & { answer?: Answer | null };

export type OpinionQuestionInputProps = Omit<QuestionInputProps, 'onShadedBg'> & {
  /**
   * The opinion `Question` whose input to show. Not reactive.
   */
  question: AnyQuestionVariant;
  /**
   * The `Answer` object to the question. Not reactive.
   */
  answer?: Answer | null;
  /**
   * The same component can be used both for answering the questions and displaying answers. @default 'answer'
   */
  mode?: 'answer' | 'display';
  /**
   * The answers of others to show with this one, in either mode. An answer the question does not accept counts as none. The ranking of a single other is shown in `display` mode alone. @default undefined
   */
  compare?: Array<AnswerComparison>;
  /**
   * The size of the texts and of the choices nobody picked. @default 'default'
   */
  size?: 'default' | 'compact';
  /**
   * Whether the choices of a side-by-side scale are named. Without them, only assistive technology hears the names. @default true
   */
  showNames?: boolean;
  /**
   * The colour of the background the component stands on. @default 'base-100'
   */
  background?: 'base-100' | 'base-200' | 'base-300';
  /**
   * Bindable. `true` when the current selection constitutes a saveable answer.
   * The multi-choice and ranking branches compute it by delegating to `isMultiChoiceCountValid` from `@openvaa/app-shared`, which checks the number chosen against the question's `effectiveMinSelections` and `effectiveMaxSelections`, so zero selections is always invalid-as-unanswered; all other branches leave it `true`. Callers use it to gate Save (candidate) or keep the action button as Skip (voter) — the component itself never disables anything. Both branches assign it SYNCHRONOUSLY before the bubbled `onChange`, so a caller reading it inside the same onChange stack sees fresh validity.
   * @default true
   */
  valid?: boolean;
  /**
   * Whether the sentence stating how many choices a multiple-choice question takes, or how many choices a ranking question asks to rank, is drawn in the warning colour while the number chosen is outside it. @default false
   */
  warnUnmetConstraint?: boolean;
  /**
   * Event handler triggered when the value changes.
   * @param value - The new value of the input. NB. The type of `value` is guaranteed to be correct for the question type or a `LocalizedString` in case localizable questions but we cannot type it.
   * @param question - The `Question` to which the answer is.
   */
  onChange?: (details: { value: unknown; question: AnyQuestionVariant }) => void;
  /**
   * Event handler triggered when a single-choice or boolean answer is confirmed by a pointer selection, Enter or Space. It is never fired by the arrow keys or by the other input types.
   * @param question - The `Question` whose answer was confirmed.
   */
  onConfirm?: (details: { question: AnyQuestionVariant }) => void;
  /**
   * Instructions for filling in the answer, shown below the input in answer mode only, where they describe the control or the group. Pass it only where a contestant answers. @default undefined
   */
  fillingInfo?: string;
};
