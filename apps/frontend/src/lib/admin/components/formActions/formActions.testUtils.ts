/**
 * Whether the row of a form's save and cancel buttons is shown.
 * @param row - The row, or an element in it.
 */
export function isActionsRowShown(row: Element): boolean {
  return !row.closest('.invisible');
}
