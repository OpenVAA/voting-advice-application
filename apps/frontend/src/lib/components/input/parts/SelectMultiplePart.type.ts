import type { Id } from '@openvaa/core';
import type { AnyChoice } from '@openvaa/data';
import type { HTMLAttributes } from 'svelte/elements';

/**
 * Props for the `SelectMultiplePart` component — the options dropdown and the selected-chips region `Input` renders for its `select-multiple` kind.
 *
 * The part renders the branch and reports intent; the value, and the derivation of the selected and unselected option lists from it, stay with `Input`.
 */
export type SelectMultiplePartProps = {
  /**
   * The id of the owning `Input`, used as the `select` element's id and the label's `for`.
   */
  id: string;
  /**
   * The label shown inside the dropdown row, and read out with the Add button and each chosen option's buttons.
   */
  label: string;
  /**
   * The prompt shown as the dropdown's first option, which has an empty value and adds nothing. Falls back to a selection-state dependent translated string. @default undefined
   */
  placeholder?: string | null;
  /**
   * Whether the dropdown is disabled. @default false
   */
  disabled?: boolean;
  /**
   * If `locked`, a lock badge is shown and the per-option delete buttons are withheld. @default false
   */
  locked?: boolean;
  /**
   * Whether to show the required badge. @default false
   */
  showRequired?: boolean;
  /**
   * Whether the input is required, which marks the dropdown `aria-required` whether or not the badge is showing. @default false
   */
  required?: boolean;
  /**
   * The ids of the elements that describe the input — the info line and the inline error `Input` renders, and any the caller passed — set as the dropdown's `aria-describedby`. @default undefined
   */
  describedBy?: string;
  /**
   * Whether `Input` is showing an error, which marks every field `aria-invalid`. @default false
   */
  invalid?: boolean;
  /**
   * Every selectable option. An empty or absent list renders the general error message instead of the dropdown. @default undefined
   */
  options?: ReadonlyArray<AnyChoice>;
  /**
   * The currently selected options, in the order `Input` derived them.
   */
  selectedOptions: ReadonlyArray<AnyChoice>;
  /**
   * The options not yet selected, which are the ones the dropdown offers.
   */
  unselectedOptions: ReadonlyArray<AnyChoice>;
  /**
   * Whether the chosen options can be moved: each chosen row gets a Move up and a Move down button while two or more are chosen and the input is neither locked nor disabled. @default false
   */
  ordered?: boolean;
  /**
   * Any remaining attributes the caller passed to `Input`, spread onto the `select`. @default {}
   */
  restProps?: HTMLAttributes<HTMLElement>;
  /**
   * Event handler triggered when the option the dropdown shows is to be added: at once when it was chosen with the pointer or in the platform's menu, and on Enter or the Add button when the user browsed to it with the keyboard.
   * @param event - An event-like object whose `currentTarget` is the dropdown, showing the option to add.
   */
  onChange?: (event: { currentTarget: HTMLSelectElement }) => void;
  /**
   * Event handler triggered when a selected option's delete button is pressed.
   * @param id - The id of the option to remove.
   */
  onDeleteOption?: (id: Id) => void;
  /**
   * Event handler triggered when a chosen option's Move up or Move down button is pressed.
   * @param id - The id of the option to move.
   * @param direction - Which way to move it.
   */
  onMoveOption?: (id: Id, direction: 'up' | 'down') => void;
};
