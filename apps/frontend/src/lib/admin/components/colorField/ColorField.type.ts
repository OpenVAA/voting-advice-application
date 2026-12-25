export type ColorFieldProps = {
  /**
   * The text of the field's visible label.
   */
  label: string;
  /**
   * The name the colours are posted under, as `<name>.normal` and `<name>.dark`.
   */
  name: string;
  /**
   * The colours the field is filled with.
   */
  value?: { normal?: string; dark?: string } | null;
  /**
   * A sentence that helps to choose, shown below the first control.
   */
  hint?: string;
  /**
   * The error of the first control, and of the one for dark mode.
   */
  error?: string;
  darkError?: string;
  /**
   * The id of the first control. The one for dark mode has the id `<id>-dark`.
   */
  id?: string;
  'data-testid'?: string;
};
