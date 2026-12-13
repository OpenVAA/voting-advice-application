import type { HTMLAttributes } from 'svelte/elements';

/**
 * The type extends HTMLAttributes<HTMLElement> because restProps are spread onto different element types (div, input, select) depending on the number of options and autocomplete mode.
 */
export type SelectProps = HTMLAttributes<HTMLElement> & {
  /**
   * The list of selectable options. You can provide an array of objects with `id` and `label` properties, or an array of strings in which case the ids will be the same as the labels. @default []
   */
  options: Array<{ id: string; label: string }> | Array<string>;
  /**
   * Controls autocomplete behavior; supported values: `on` or `off`. @default `off`
   */
  autocomplete?: 'on' | 'off';
  /**
   * Whether a single option is chosen automatically and shown as text instead of a control. With `false`, a single option is offered like any number of options. @default true
   */
  autoSelectSingle?: boolean;
  /**
   * Whether the control is disabled. A disabled combobox cannot be focused and opens no list. @default false
   */
  disabled?: boolean;
  /**
   * The optional name for the form element (possibly hidden) holding the select value.
   */
  name?: string;
  /**
   * The accessible name of the control, given as its `aria-label` unless `aria-labelledby` names it. Default `t('components.select.placeholder')`.
   */
  label?: string;
  /**
   * The prompt the control shows while nothing is chosen. @default `label`
   */
  placeholder?: string;
  /**
   * Set to `true` if using the component on a dark (`base-300`) background. @default false
   */
  onShadedBg?: boolean;
  /**
   * Bindable value for the id of the selected item.
   */
  selected?: string;
  /**
   * Callback triggered when the selection changes.
   */
  onChange?: (selected: string | undefined) => void;
};
