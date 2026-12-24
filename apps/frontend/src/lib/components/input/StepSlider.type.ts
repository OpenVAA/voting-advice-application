import type { HTMLAttributes } from 'svelte/elements';

/** One step of a `StepSlider`: its value and the label shown and spoken for it. */
export type StepSliderOption<TValue extends string> = {
  value: TValue;
  label: string;
};

export type StepSliderProps<TValue extends string> = HTMLAttributes<HTMLDivElement> & {
  /** The visible label of the slider, which is also its accessible name. */
  label: string;
  /** The steps in order, from the slider's start to its end. At least two. */
  options: ReadonlyArray<StepSliderOption<TValue>>;
  /** The value of the chosen step. */
  selected: TValue;
  /** Called with a step's value as soon as the slider is moved onto it, by pointer or by keyboard. */
  onchoose: (value: TValue) => void;
  /** The `name` of the range input. */
  name?: string;
  /** The `id` of the range input. Generated when absent. */
  id?: string;
};
