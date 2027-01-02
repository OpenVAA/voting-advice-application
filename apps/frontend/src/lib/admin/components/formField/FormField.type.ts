import type { Snippet } from 'svelte';
import type { HTMLAttributes, HTMLInputAttributes, SvelteHTMLElements } from 'svelte/elements';

/**
 * The control a `FormField` renders.
 */
export type FormFieldType =
  'text' | 'email' | 'url' | 'search' | 'date' | 'number' | 'select' | 'textarea' | 'file' | 'checkbox';

/**
 * The element a `FormField` renders as its control.
 */
export type FormFieldControlElement = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/**
 * The attributes a `FormField` passes on to its control: the global attributes and event handlers, `data-*` included, and the form attributes its controls share.
 */
export type FormFieldControlAttributes = HTMLAttributes<FormFieldControlElement> &
  Pick<
    HTMLInputAttributes,
    | 'name'
    | 'form'
    | 'disabled'
    | 'readonly'
    | 'maxlength'
    | 'minlength'
    | 'min'
    | 'max'
    | 'step'
    | 'pattern'
    | 'placeholder'
    | 'accept'
    | 'multiple'
    | 'autocomplete'
  >;

export type FormFieldProps = Omit<
  FormFieldControlAttributes,
  'id' | 'children' | 'aria-describedby' | 'aria-invalid' | 'aria-required' | 'required' | 'value' | 'checked'
> & {
  /**
   * The control to render.
   */
  type: FormFieldType;
  /**
   * The text of the field's visible label. For `checkbox`, the text beside the box.
   */
  label: string;
  /**
   * A sentence that helps to fill the field, shown below the control and tied to it by `aria-describedby`.
   */
  hint?: string;
  /**
   * The field's error. While it is non-empty it is shown below the control, tied to it by `aria-describedby`, and the control has `aria-invalid="true"`.
   */
  error?: string;
  /**
   * Whether the control is marked invalid, for a field whose error is shown elsewhere and named in `aria-describedby`. @default whether there is an `error`
   */
  invalid?: boolean;
  /**
   * Whether the field must be filled. The control gets the native `required`, and the label a visible marker while the field is empty. @default false
   */
  required?: boolean;
  /**
   * The id of the control. The hint's and error's ids are derived from it. @default $props.id()
   */
  id?: string;
  /**
   * The value of a text-like control, a `select` or a `textarea`, bindable. A `number` control binds a number. Not used by `file` or `checkbox`.
   */
  value?: string | number | null;
  /**
   * Whether a `checkbox` is checked, bindable.
   */
  checked?: boolean;
  /**
   * Whether the control's text is selected when it takes focus, as for a read-only field whose text is to be copied. @default false
   */
  selectOnFocus?: boolean;
  /**
   * The height of a `textarea`, in lines of text. @default 3
   */
  rows?: number;
  /**
   * A fixed ending shown greyed out right after what is typed, as the rest of an address. For the text-like types but `number`. The value does not include it.
   */
  suffix?: string;
  /**
   * Classes of the label, merged after the default ones.
   */
  labelClass?: string;
  /**
   * The ids of further descriptions of the control, listed before the hint's and the error's.
   */
  'aria-describedby'?: string | null;
  /**
   * Attributes of the wrapping `<div>`, its `class` merged with the default classes.
   */
  containerProps?: SvelteHTMLElements['div'];
  /**
   * The `<option>`s of a `select`.
   */
  children?: Snippet;
};
