import type { AnyChoice } from '@openvaa/data';
import type { Snippet } from 'svelte';
import type { HTMLAttributes } from 'svelte/elements';
import type { MultiSelection } from '#lib/utils/multiSelection.svelte.ts';

/**
 * Props for the `SelectMultiplePart` component — the options combobox and the selected rows `Input` renders for its `select-multiple` kind.
 *
 * The value stays with `Input`, which the `selection` reads and writes.
 */
export type SelectMultiplePartProps = {
  /**
   * The id of the owning `Input`, used as the combobox's id and the label's `for`. The label has the id `{id}-label`.
   */
  id: string;
  /**
   * The input's label, read out with each selected option's buttons.
   */
  label: string;
  /**
   * The combobox's placeholder. Falls back to a selection-state dependent translated string. @default undefined
   */
  placeholder?: string | null;
  /**
   * Whether the input is disabled or locked: only the selected options are shown, or an empty combobox when there are none. @default false
   */
  disabled?: boolean;
  /**
   * Whether the input is required, which marks the combobox `aria-required` whether or not `Input` shows the badge. @default false
   */
  required?: boolean;
  /**
   * The ids of the elements that describe the input — the info line and the inline error `Input` renders, and any the caller passed — set as the combobox's `aria-describedby` after the current selection. @default undefined
   */
  describedBy?: string;
  /**
   * Whether `Input` is showing an error, which marks every field `aria-invalid`. @default false
   */
  invalid?: boolean;
  /**
   * Every selectable option. An empty or absent list renders the general error message instead of the combobox. @default undefined
   */
  options?: ReadonlyArray<AnyChoice>;
  /**
   * The selected and the remaining options, through which every change is made.
   */
  selection: MultiSelection<AnyChoice>;
  /**
   * The sentence saying that no more options can be selected, set while that is so. It is shown below the selected options in the combobox's place. @default undefined
   */
  limitText?: string;
  /**
   * Any remaining attributes the caller passed to `Input`, spread onto the combobox's text input. @default {}
   */
  restProps?: HTMLAttributes<HTMLElement>;
  /**
   * A control at the end of each selected row, before the row's own buttons, given the row's option. @default undefined
   */
  optionAction?: Snippet<[option: AnyChoice]>;
  /**
   * Set to `true` if the input is on a dark (`base-300`) background, which the combobox's list of options matches. @default false
   */
  onShadedBg?: boolean;
};
