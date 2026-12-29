import type { Id } from '@openvaa/core';
import type { AnyChoice } from '@openvaa/data';
import type { HTMLAttributes } from 'svelte/elements';

/**
 * Props for the `SelectMultiplePart` component — the options combobox and the selected-chips region `Input` renders for its `select-multiple` kind.
 *
 * The part renders the branch and reports intent; the value, and the derivation of the selected and unselected option lists from it, stay with `Input`.
 */
export type SelectMultiplePartProps = {
  /**
   * The id of the owning `Input`, used as the combobox's id and the label's `for`. The label has the id `{id}-label`.
   */
  id: string;
  /**
   * The label shown inside the combobox row, which names the combobox, and read out with each selected option's buttons.
   */
  label: string;
  /**
   * The combobox's placeholder. Falls back to a selection-state dependent translated string. @default undefined
   */
  placeholder?: string | null;
  /**
   * Whether the combobox is disabled. @default false
   */
  disabled?: boolean;
  /**
   * If `locked`, the per-option Remove buttons are withheld; `Input` shows the lock badge beside its label. @default false
   */
  locked?: boolean;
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
   * The currently selected options, in the order `Input` derived them.
   */
  selectedOptions: ReadonlyArray<AnyChoice>;
  /**
   * The options not yet selected, which are the ones the combobox offers.
   */
  unselectedOptions: ReadonlyArray<AnyChoice>;
  /**
   * The sentence saying that no more options can be selected, set while that is so. It is shown below the selected options, describes the combobox and is announced when an option is refused. @default undefined
   */
  limitText?: string;
  /**
   * Whether the selected options can be moved: each selected row gets a Move up and a Move down button while two or more are selected and the input is neither locked nor disabled. @default false
   */
  ordered?: boolean;
  /**
   * Any remaining attributes the caller passed to `Input`, spread onto the combobox's text input. @default {}
   */
  restProps?: HTMLAttributes<HTMLElement>;
  /**
   * Set to `true` if the input is on a dark (`base-300`) background, which the combobox's list of options matches. @default false
   */
  onShadedBg?: boolean;
  /**
   * Event handler triggered when an option is selected in the combobox, to be added to the selection.
   * @param id - The id of the option to add.
   */
  onAddOption?: (id: Id) => void;
  /**
   * Event handler triggered when a selected option's Remove button is pressed.
   * @param id - The id of the option to remove.
   */
  onRemoveOption?: (id: Id) => void;
  /**
   * Event handler triggered when a selected option's Move up or Move down button is pressed.
   * @param id - The id of the option to move.
   * @param direction - Which way to move it.
   */
  onMoveOption?: (id: Id, direction: 'up' | 'down') => void;
  onMoveOptionTo?: (id: string, index: number) => void;
};
