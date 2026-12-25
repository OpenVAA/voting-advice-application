export type FieldMessagesProps = {
  /**
   * The id of the control. The hint is rendered as `<id>-hint` and the error as `<id>-error`, for the control's `aria-describedby`.
   */
  id: string;
  /**
   * A sentence that helps to fill the field.
   */
  hint?: string;
  /**
   * The field's error.
   */
  error?: string;
};
