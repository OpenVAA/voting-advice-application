import type { QuestionWeightOption } from '@openvaa/app-shared';
import type { HTMLAttributes } from 'svelte/elements';

/**
 * The type extends `HTMLAttributes<HTMLElement>` because the rest props are spread onto a `<fieldset>` in answer mode and a `<div>` in display mode.
 */
export type QuestionWeightInputProps = HTMLAttributes<HTMLElement> & {
  /**
   * The weight options the voter can pick from, one of which has the default weight 1.
   */
  options: ReadonlyArray<QuestionWeightOption>;
  /**
   * The weight currently chosen. The control follows this value: the option with this weight is shown as chosen.
   */
  selected: number;
  /**
   * Whether to let the voter pick a weight or to show the chosen weight as one line of text. @default 'answer'
   */
  mode?: 'answer' | 'display';
  /**
   * The name the radios share, which must be unique on the page, e.g. `questionWeight-${question.id}`.
   */
  name: string;
  /**
   * Called with the weight of the option the voter picks, by pointer, Space, Enter or the arrow, Home and End keys.
   */
  onChange?: (weight: number) => void;
};
