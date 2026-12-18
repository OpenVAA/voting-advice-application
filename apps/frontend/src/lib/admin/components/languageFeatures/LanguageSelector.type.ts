import type { FormFieldProps } from '#lib/admin/components/formField/FormField.type.ts';

export type LanguageSelectorProps = Omit<FormFieldProps, 'type' | 'label' | 'hint' | 'value' | 'children'> & {
  /**
   * The selected language, bindable. @default the current locale
   */
  selected?: string;
  /**
   * The name of the form element. @default 'language'
   */
  name?: string;
  /**
   * The id of the select element. @default the field's `$props.id()`
   */
  id?: string;
};
