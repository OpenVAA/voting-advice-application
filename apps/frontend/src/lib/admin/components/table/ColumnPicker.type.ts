export type ColumnPickerProps = {
  /**
   * The columns that can be chosen, and whether each is shown now.
   */
  columns: ReadonlyArray<{ id: string; header: string; on: boolean }>;
  /**
   * How many columns are shown or hidden against the table's own choice.
   */
  changes: number;
  /**
   * Called when a column is ticked or unticked.
   */
  onPick: (id: string, on: boolean) => void;
  /**
   * Called to go back to the table's own choice.
   */
  onReset: () => void;
  /**
   * The `data-testid` of the button. The badge has it with `-badge`, the checkboxes with `-{id}` and the way back with `-reset`.
   */
  testId?: string;
};
