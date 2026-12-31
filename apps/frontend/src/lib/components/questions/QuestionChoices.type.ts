import type { Id } from '@openvaa/core';
import type {
  BooleanQuestion,
  Choice,
  MultipleChoiceCategoricalQuestion,
  SingleChoiceCategoricalQuestion,
  SingleChoiceOrdinalQuestion
} from '@openvaa/data';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { Answerer } from './answerer';

export type QuestionChoicesProps = SvelteHTMLElements['fieldset'] & {
  /**
   * The `ChoiceQuestion` object. `BooleanQuestion` is also accepted when an explicit `choices` prop is supplied to synthesize the Yes/No pseudo-choices.
   * `MultipleChoiceCategoricalQuestion` activates checkbox multi-select mode.
   */
  question:
    SingleChoiceCategoricalQuestion | SingleChoiceOrdinalQuestion | BooleanQuestion | MultipleChoiceCategoricalQuestion;
  /**
   * Explicit choices to render. When provided, overrides `question.choices`.
   * Required for `BooleanQuestion` (which has no native `choices`); synthesized by the caller (e.g. `OpinionQuestionInput.svelte` boolean branch). @default undefined
   */
  choices?: Array<Choice>;
  /**
   * Whether to disable all the buttons. @default false
   */
  disabled?: boolean;
  /**
   * The same component can be used both for answering the questions and displaying answers. @default 'answer'
   */
  mode?: 'answer' | 'display';
  /**
   * The `Id` of the initially selected `Choice`. @default undefined
   */
  selectedId?: Id | null;
  /**
   * The `Id`s of the initially selected `Choice`s in checkbox multi-select mode (`MultipleChoiceCategoricalQuestion`). The multi-mode counterpart of `selectedId`. @default undefined
   */
  selectedIds?: Array<Id> | null;
  /**
   * The answers of others to mark on the choices, in either mode. @default undefined
   */
  compare?: Array<Answerer & { selectedIds: Array<Id> }>;
  /**
   * The size of the texts and of the choices nobody picked. The layout is set by `variant`. @default 'default'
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
   * Whether to show a line connecting the choices. @default true for ordinal questions, and false for categorical questions.
   */
  showLine?: boolean;
  /**
   * Defines the layout variant of the buttons. The `vertical` variant can be used for questions with longer labels. @default 'horizontal' for ordinal questions, and 'vertical' for categorical questions.
   */
  variant?: 'horizontal' | 'vertical';
  /**
   * Whether the sentence stating how many choices a multiple-choice question takes is drawn in the warning colour while the number chosen is outside it. @default false
   */
  warnUnmetConstraint?: boolean;
  /**
   * Triggered when user has clicked on the same radio button that was initially selected.
   */
  onReselect?: (details: ChoiceEventData) => void;
  /**
   * Triggered when the user has clicked on a different radio button than which was initially selected or there was no selected value initially.
   */
  onChange?: (details: ChoiceEventData) => void;
  /**
   * Triggered after a pointer selection and when Enter or Space is pressed on a choice; arrow keys select without confirming.
   */
  onConfirm?: (details: ChoiceEventData) => void;
};

/**
 * The event detail of the events fired by the radio buttons.
 */
type ChoiceEventData = {
  /**
   * The `Question` in question.
   */
  question: QuestionChoicesProps['question'];
  /**
   * The `Id` of the selected `Choice` (single-choice/boolean mode), the array of selected `Id`s (checkbox multi-select mode), or `undefined`/`null` if none is selected. An empty array in multi-select mode signals zero selections
   * (unanswered).
   */
  value?: Id | Array<Id> | null;
};
