import type { NumberQuestion } from '@openvaa/data';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { Answerer } from './answerer';

export type NumberScaleInputProps = SvelteHTMLElements['div'] & {
  /**
   * The `NumberQuestion` whose value to input or display. The component assumes a valid range (`question.min` and `question.max` both defined and non-equal); the caller (`OpinionQuestionInput`) gates on `question.isMatchable` so a rangeless number question never reaches this component. Not reactive.
   */
  question: NumberQuestion;
  /**
   * The same component can be used both for answering the question (`'answer'`) and displaying answers read-only (`'display'`). @default 'answer'
   */
  mode?: 'answer' | 'display';
  /**
   * The voter's current numeric answer, or `null`/`undefined` when unanswered. @default undefined
   */
  value?: number | null;
  /**
   * The answers of others to mark on the scale, in either mode. @default undefined
   */
  compare?: Array<Answerer & { value: number }>;
  /**
   * `'compact'` draws the slider's track as the thin line of the display mode. A comparison does so in either size. @default 'default'
   */
  size?: 'default' | 'compact';
  /**
   * The colour of the background the component stands on. @default 'base-100'
   */
  background?: 'base-100' | 'base-200' | 'base-300';
  /**
   * Triggered when the voter releases the slider or steps it with the keyboard — fired on the `change` event only, never per drag pixel. The `value` is routed through `question.ensureValue`.
   */
  onChange?: (details: { question: NumberQuestion; value: number }) => void;
};
