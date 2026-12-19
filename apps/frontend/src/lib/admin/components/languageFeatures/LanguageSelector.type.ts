import type { FormFieldProps } from '#lib/admin/components/formField/FormField.type.ts';

export type LanguageSelectorProps = Omit<FormFieldProps, 'type' | 'label' | 'hint' | 'value' | 'children'> & {
  /**
   * The languages to offer. @default every supported locale
   */
  languages?: ReadonlyArray<string>;
  /**
   * The selected language, bindable. @default the current locale, or the first of `languages` when it is not among them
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
