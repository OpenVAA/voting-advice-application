import type { SvelteHTMLElements } from 'svelte/elements';

/**
 * One option of a `Picker`.
 */
export type PickerOption = {
  /**
   * The value posted and listed in the picker's `value`. Unique and not empty.
   */
  value: string;
  /**
   * The option's text, which the search reads.
   */
  label: string;
  /**
   * A second line that tells options of the same label apart, such as a constituency. The search reads it too.
   */
  description?: string;
  /**
   * Whether the option cannot be chosen. @default false
   */
  disabled?: boolean;
};

type PickerBaseProps = Omit<SvelteHTMLElements['div'], 'id' | 'children'> & {
  /**
   * The text of the field's visible label.
   */
  label: string;
  /**
   * The options, in the order they are listed. Thousands are fine: the list renders them as it is scrolled.
   */
  options: ReadonlyArray<PickerOption>;
  /**
   * The name each chosen value is posted under.
   */
  name?: string;
  /**
   * The text of the empty text box. @default t('adminApp.components.picker.placeholder')
   */
  placeholder?: string;
  /**
   * A sentence that helps to choose, shown below the control and tied to it by `aria-describedby`.
   */
  hint?: string;
  /**
   * The field's error, shown below the control and tied to it by `aria-describedby`. The control has `aria-invalid="true"` while it is non-empty.
   */
  error?: string;
  /**
   * Whether something must be chosen. A required single picker cannot be cleared. @default false
   */
  required?: boolean;
  /**
   * Whether the picker cannot be used. A disabled picker posts nothing. @default false
   */
  disabled?: boolean;
  /**
   * The id of the text box. The hint's and error's ids are derived from it. @default $props.id()
   */
  id?: string;
  /**
   * The `data-testid` of the text box.
   */
  inputTestId?: string;
};

export type PickerProps = PickerBaseProps &
  (
    | {
        /**
         * Whether one or several options can be chosen. @default 'single'
         */
        type?: 'single';
        /**
         * The chosen value, or an empty string, bindable.
         */
        value?: string;
        /**
         * Called with the new value after every change.
         */
        onChange?: (value: string) => void;
      }
    | {
        type: 'multiple';
        /**
         * The chosen values, bindable.
         */
        value?: Array<string>;
        /**
         * Called with the new values after every change.
         */
        onChange?: (value: Array<string>) => void;
      }
  );
