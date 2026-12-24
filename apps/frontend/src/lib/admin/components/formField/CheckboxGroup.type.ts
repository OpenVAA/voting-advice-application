import type { SvelteHTMLElements } from 'svelte/elements';

/**
 * One option of a `CheckboxGroup`.
 */
export type CheckboxGroupOption = {
  /**
   * The value the checkbox posts and the id it is listed by in `selected`.
   */
  value: string;
  /**
   * The text beside the box.
   */
  label: string;
  /**
   * Whether the option cannot be toggled. @default false
   */
  disabled?: boolean;
  /**
   * The `id` of the option's checkbox, for a caller that moves focus to it.
   */
  id?: string;
  /**
   * The `data-testid` of the option's checkbox.
   */
  testId?: string;
  /**
   * The `data-testid` of the option's row, the label that holds the checkbox and its text.
   */
  rowTestId?: string;
};

/**
 * The row of a `CheckboxGroup` that checks or clears every option.
 */
export type CheckboxGroupSelectAll = {
  /**
   * The text beside the box.
   */
  label: string;
  /**
   * The `data-testid` of the select-all checkbox.
   */
  testId?: string;
};

export type CheckboxGroupProps = Omit<SvelteHTMLElements['fieldset'], 'id' | 'children'> & {
  /**
   * The text of the group's legend.
   */
  legend: string;
  /**
   * The options, in the order they are shown.
   */
  options: ReadonlyArray<CheckboxGroupOption>;
  /**
   * The values of the checked options, bindable. @default []
   */
  selected?: Array<string>;
  /**
   * The `name` of every checkbox, so a form posts the checked values under it.
   */
  name?: string;
  /**
   * A first row that checks or clears every option that is not disabled. It is indeterminate while only some of them are checked.
   */
  selectAll?: CheckboxGroupSelectAll;
  /**
   * Whether the options scroll in a keyboard-focusable region capped at half the viewport's height. The select-all row stays above it. @default false
   */
  scrollable?: boolean;
  /**
   * A sentence that helps to choose, shown below the legend and tied to the group by `aria-describedby`.
   */
  hint?: string;
  /**
   * The group's error, shown below the legend as an alert and tied to the group by `aria-describedby`.
   */
  error?: string;
  /**
   * The id the legend's, hint's and error's ids are derived from. @default $props.id()
   */
  id?: string;
  /**
   * Called with the new values after every change.
   */
  onChange?: (selected: Array<string>) => void;
  /**
   * Classes of the legend, merged after the default ones.
   */
  legendClass?: string;
};
