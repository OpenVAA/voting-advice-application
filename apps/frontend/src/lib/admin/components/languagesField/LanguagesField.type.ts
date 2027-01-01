export type LanguagesFieldProps = {
  /**
   * The field's label.
   */
  label: string;
  /**
   * A sentence that helps to choose, shown with the field.
   */
  info?: string;
  /**
   * Every language that can be chosen, with its name.
   */
  pool: ReadonlyArray<{ code: string; name: string }>;
  /**
   * Bindable: the codes of the chosen languages, in the pool's order.
   */
  locales: Array<string>;
  /**
   * Bindable: the code of the default language, one of `locales`, or an empty string while none is chosen.
   */
  defaultLocale: string;
  /**
   * Called after a change of either value.
   */
  onChange?: (value: { locales: Array<string>; defaultLocale: string }) => void;
  /**
   * The field's error.
   */
  error?: string;
  /**
   * The id of the combobox the languages are added from.
   */
  id?: string;
  /**
   * The test id of the combobox. A language's Default radio has it with `-default-{code}`.
   */
  testId?: string;
  /**
   * Whether the field is on a shaded background. @default false
   */
  onShadedBg?: boolean;
};
