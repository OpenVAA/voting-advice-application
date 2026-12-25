import type { SvelteHTMLElements } from 'svelte/elements';

export type DateFieldProps = Omit<SvelteHTMLElements['div'], 'id' | 'children'> & {
  /**
   * The text of the field's visible label.
   */
  label: string;
  /**
   * The date as `YYYY-MM-DD`, or an empty string, bindable. It stays empty until day, month and year are all filled.
   */
  value?: string;
  /**
   * The name the date is posted under.
   */
  name?: string;
  /**
   * The first and last date that can be chosen, as `YYYY-MM-DD`.
   */
  min?: string;
  max?: string;
  /**
   * A sentence that helps to fill the field, shown below the control and tied to it by `aria-describedby`.
   */
  hint?: string;
  /**
   * The field's error, shown below the control and tied to it by `aria-describedby`.
   */
  error?: string;
  /**
   * Whether the field must be filled. A required field cannot be cleared by its button. @default false
   */
  required?: boolean;
  /**
   * Whether the field cannot be used. A disabled field posts nothing. @default false
   */
  disabled?: boolean;
  /**
   * The id of the first editable part, for a link that moves focus to the field. The hint's and error's ids are derived from it. @default $props.id()
   */
  id?: string;
  /**
   * Called with the new date after every change.
   */
  onChange?: (value: string) => void;
};
